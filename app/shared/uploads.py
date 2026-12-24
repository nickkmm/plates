"""Validation and storage of files uploaded through the public declaration
form and of the recipient's signature of a delivery (save_signature_file).

Each file is validated here, named with a random uuid4 (never the client's
filename) and saved through `get_storage()` (app/shared/storage.py, the local
folder or the S3 bucket) under that name, which is its key. Files are never
served by a public URL: code that reads or deletes one checks its stored name
with `stored_key` first, and the authenticated download routes serve it with
`send_stored_file` (shared by the /api/declarations and /api/production-orders
downloads), which streams it from the storage.
"""

from __future__ import annotations

import base64
import binascii
import re
import struct
import uuid
import zlib
from collections.abc import Iterable
from pathlib import Path
from typing import Any

from botocore.exceptions import BotoCoreError, ClientError
from flask import Response, abort, current_app, send_file

from app.shared.storage import get_storage, local_root

MAX_PDF_BYTES = 10 * 1024 * 1024
MAX_SIGNATURE_BYTES = 200 * 1024
MAX_PHOTO_BYTES = 5 * 1024 * 1024
PDF_MAGIC = b"%PDF-"
PNG_MAGIC = b"\x89PNG\r\n\x1a\n"
PNG_DATA_URL_PREFIX = "data:image/png;base64,"
# Photo formats a phone produces, by magic number -> stored extension.
_PHOTO_MAGICS = ((b"\xff\xd8\xff", "jpg"), (PNG_MAGIC, "png"))
PHOTO_MIMETYPES = {"jpg": "image/jpeg", "png": "image/png", "webp": "image/webp"}
_STORED_NAME_RE = re.compile(r"[0-9a-f]{32}\.(pdf|png|jpg|webp)")


class UploadError(ValueError):
    """Validation failure; the message is Spanish and safe to show the user."""


def uploads_dir() -> Path:
    """The folder of the local backend, created when needed. A local-disk
    helper: no application code may use it for I/O (go through get_storage)."""
    path = local_root()
    path.mkdir(parents=True, exist_ok=True)
    return path


def _store(content: bytes, extension: str) -> str:
    name = f"{uuid.uuid4().hex}.{extension}"
    content_type = "application/pdf" if extension == "pdf" else PHOTO_MIMETYPES[extension]
    get_storage().save(name, content, content_type)
    return name


def save_pdf(file_storage: Any) -> str:
    if file_storage is None:
        raise UploadError("Debe adjuntar el PDF autenticado.")
    # Read at most one byte over the limit so a huge upload is not fully loaded.
    content = file_storage.stream.read(MAX_PDF_BYTES + 1)
    if not content:
        raise UploadError("El archivo PDF está vacío.")
    if len(content) > MAX_PDF_BYTES:
        raise UploadError("El PDF supera el tamaño máximo de 10 MB.")
    if not content.startswith(PDF_MAGIC):
        raise UploadError("El archivo adjunto no es un PDF válido.")
    return _store(content, "pdf")


def save_signature_png(data_url: str) -> str:
    if not data_url or not isinstance(data_url, str):
        raise UploadError("Falta la firma.")
    if not data_url.startswith(PNG_DATA_URL_PREFIX):
        raise UploadError("La firma no tiene un formato válido.")
    encoded = data_url[len(PNG_DATA_URL_PREFIX) :]
    # Reject oversize before decoding (base64 inflates by 4/3).
    if len(encoded) > (MAX_SIGNATURE_BYTES * 4) // 3 + 8:
        raise UploadError("La firma es demasiado grande.")
    try:
        content = base64.b64decode(encoded, validate=True)
    except (binascii.Error, ValueError):
        raise UploadError("La firma no tiene un formato válido.") from None
    if not content:
        raise UploadError("Falta la firma.")
    if len(content) > MAX_SIGNATURE_BYTES:
        raise UploadError("La firma es demasiado grande.")
    if not content.startswith(PNG_MAGIC):
        raise UploadError("La firma no es una imagen PNG válida.")
    # Blank-canvas detection is intentionally skipped: it would require
    # decoding the PNG (no imaging dependency); the form enforces "signed" in JS.
    return _store(content, "png")


# The PNGs save_signature_file decodes: 8-bit, non-interlaced, channels per
# colour type (0 grey, 2 RGB, 4 grey + alpha, 6 RGBA). A browser canvas always
# writes one of these; the size cap bounds the decompression.
_PNG_CHANNELS = {0: 1, 2: 3, 4: 2, 6: 4}
_MAX_SIGNATURE_SIDE = 2000
MSG_SIGNATURE_MISSING = "Falta la firma de quien recibe."
MSG_SIGNATURE_TOO_LARGE = "La firma supera el tamaño máximo de 200 KB. Pide que firme de nuevo."
MSG_SIGNATURE_INVALID = "La firma no es una imagen PNG válida. Pide que firme de nuevo."
MSG_SIGNATURE_BLANK = "La firma está en blanco. Pide a quien recibe que firme de nuevo."


def _png_rows(content: bytes) -> tuple[list[bytes], int] | None:
    """The unfiltered scanlines of a PNG save_signature_file accepts, and its
    channel count; None when it is not one (bad header, chunk or data)."""
    if not content.startswith(PNG_MAGIC):
        return None
    position, header, idat = len(PNG_MAGIC), None, bytearray()
    while position + 8 <= len(content):
        length, kind = struct.unpack(">I4s", content[position:position + 8])
        data = content[position + 8:position + 8 + length]
        if len(data) != length:
            return None
        if kind == b"IHDR":
            header = data
        elif kind == b"IDAT":
            idat += data
        elif kind == b"IEND":
            break
        position += 12 + length
    if header is None or len(header) != 13:
        return None
    width, height, depth, colour, _, _, interlace = struct.unpack(">IIBBBBB", header)
    channels = _PNG_CHANNELS.get(colour)
    if channels is None or depth != 8 or interlace != 0:
        return None
    if not (1 <= width <= _MAX_SIGNATURE_SIDE and 1 <= height <= _MAX_SIGNATURE_SIDE):
        return None
    stride = width * channels
    expected = height * (stride + 1)
    try:
        decompressor = zlib.decompressobj()
        raw = decompressor.decompress(bytes(idat), expected + 1)
    except zlib.error:
        return None
    if len(raw) != expected or decompressor.unconsumed_tail:
        return None
    rows: list[bytes] = []
    previous = bytearray(stride)
    for y in range(height):
        start = y * (stride + 1)
        kind, line = raw[start], bytearray(raw[start + 1:start + 1 + stride])
        if kind > 4:
            return None
        for i in range(stride):
            left = line[i - channels] if i >= channels else 0
            up, up_left = previous[i], previous[i - channels] if i >= channels else 0
            if kind == 1:
                line[i] = (line[i] + left) & 0xFF
            elif kind == 2:
                line[i] = (line[i] + up) & 0xFF
            elif kind == 3:
                line[i] = (line[i] + ((left + up) >> 1)) & 0xFF
            elif kind == 4:
                estimate = left + up - up_left
                pa, pb, pc = abs(estimate - left), abs(estimate - up), abs(estimate - up_left)
                predictor = left if pa <= pb and pa <= pc else up if pb <= pc else up_left
                line[i] = (line[i] + predictor) & 0xFF
        rows.append(bytes(line))
        previous = line
    return rows, channels


def _is_blank(rows: list[bytes], channels: int) -> bool:
    """Every pixel fully transparent, or every pixel the same value."""
    has_alpha = channels in (2, 4)
    first = rows[0][:channels]
    differs = visible = False
    for row in rows:
        for i in range(0, len(row), channels):
            pixel = row[i:i + channels]
            differs = differs or pixel != first
            visible = visible or not has_alpha or pixel[-1] != 0
            if differs and visible:
                return False
    return True


def save_signature_file(file_storage: Any) -> str:
    """Store the recipient's signature of a delivery, uploaded as a PNG file
    (multipart). Unlike save_signature_png, it decodes the image with the
    stdlib to refuse a blank one (UploadError, Spanish)."""
    if file_storage is None:
        raise UploadError(MSG_SIGNATURE_MISSING)
    content = file_storage.stream.read(MAX_SIGNATURE_BYTES + 1)
    if not content:
        raise UploadError(MSG_SIGNATURE_MISSING)
    if len(content) > MAX_SIGNATURE_BYTES:
        raise UploadError(MSG_SIGNATURE_TOO_LARGE)
    decoded = _png_rows(content)
    if decoded is None:
        raise UploadError(MSG_SIGNATURE_INVALID)
    if _is_blank(*decoded):
        raise UploadError(MSG_SIGNATURE_BLANK)
    return _store(content, "png")


def _photo_extension(content: bytes) -> str | None:
    for magic, extension in _PHOTO_MAGICS:
        if content.startswith(magic):
            return extension
    if content[:4] == b"RIFF" and content[8:12] == b"WEBP":
        return "webp"
    return None


def save_photo(file_storage: Any, label: str) -> str:
    """Store one identity photo (JPEG / PNG / WebP, sniffed by content, never
    by the client's filename or declared type). `label` names the photo in the
    Spanish error, e.g. "Cédula (frente)"."""
    if file_storage is None or not getattr(file_storage, "filename", ""):
        raise UploadError(f"Falta la foto: {label}.")
    content = file_storage.stream.read(MAX_PHOTO_BYTES + 1)
    if not content:
        raise UploadError(f"La foto está vacía: {label}.")
    if len(content) > MAX_PHOTO_BYTES:
        raise UploadError(f"La foto supera el tamaño máximo de 5 MB: {label}.")
    extension = _photo_extension(content)
    if extension is None:
        raise UploadError(f"El archivo no es una foto válida (JPG, PNG o WebP): {label}.")
    return _store(content, extension)


def stored_key(name: str) -> str:
    """The storage key of a stored name, rejecting anything not generated by us."""
    if not isinstance(name, str) or not _STORED_NAME_RE.fullmatch(name):
        raise UploadError("Archivo no encontrado.")
    return name


def delete_stored_files(names: Iterable[str]) -> None:
    for name in names:
        try:
            get_storage().delete(stored_key(name))
        except (UploadError, OSError, BotoCoreError, ClientError):
            current_app.logger.warning("could not delete orphan upload %s", name)


def resolve_upload_path(name: str) -> Path:
    """Map a stored name to its path under the local backend's folder. A
    local-disk helper: no application code may use it for I/O (go through
    get_storage)."""
    return uploads_dir() / stored_key(name)


def send_stored_file(stored_name: str | None, mimetype: str | None) -> Response:
    """Stream an upload from the storage by its stored name (never a
    client-supplied path): inline, `nosniff`, `no-store`; 404 when there is
    none or it is gone.
    `mimetype=None` means a photo, typed by the stored extension."""
    if not stored_name:
        abort(404)
    try:
        key = stored_key(stored_name)
    except UploadError:
        abort(404)
    if mimetype is None:
        mimetype = PHOTO_MIMETYPES.get(key.rsplit(".", 1)[1])
        if mimetype is None:
            abort(404)
    try:
        stream = get_storage().open(key)
    except FileNotFoundError:
        abort(404)
    response = send_file(stream, mimetype=mimetype, as_attachment=False)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Cache-Control"] = "no-store"
    return response
