"""Tests for app.shared.uploads (no DB; writes only under tmp_path)."""

from __future__ import annotations

import base64
import io
import re
import struct
import zlib

import pytest
from werkzeug.datastructures import FileStorage

from app.shared import uploads
from app.shared.uploads import UploadError

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32


@pytest.fixture(autouse=True)
def upload_root(tmp_path, monkeypatch):
    root = tmp_path / "uploads"
    monkeypatch.setenv("UPLOADS_DIR", str(root))
    return root


def _fs(content: bytes, filename: str = "x.pdf") -> FileStorage:
    return FileStorage(stream=io.BytesIO(content), filename=filename)


def _data_url(raw: bytes) -> str:
    return "data:image/png;base64," + base64.b64encode(raw).decode()


def test_uploads_dir_created_on_demand(upload_root):
    assert not upload_root.exists()
    assert uploads.uploads_dir() == upload_root
    assert upload_root.is_dir()


def test_save_pdf_ok_and_name_random(upload_root):
    name = uploads.save_pdf(_fs(b"%PDF-1.7 hello", filename="../../evil.exe"))
    assert re.fullmatch(r"[0-9a-f]{32}\.pdf", name)
    assert "evil" not in name
    assert (upload_root / name).read_bytes() == b"%PDF-1.7 hello"
    assert uploads.save_pdf(_fs(b"%PDF-1.4")) != name


def test_save_pdf_none():
    with pytest.raises(UploadError):
        uploads.save_pdf(None)


def test_save_pdf_empty():
    with pytest.raises(UploadError, match="vacío"):
        uploads.save_pdf(_fs(b""))


def test_save_pdf_not_a_pdf_even_with_pdf_extension():
    with pytest.raises(UploadError, match="PDF válido"):
        uploads.save_pdf(_fs(b"<html>nope</html>", filename="doc.pdf"))


def test_save_pdf_too_big(upload_root):
    with pytest.raises(UploadError, match="10 MB"):
        uploads.save_pdf(_fs(b"%PDF-" + b"0" * uploads.MAX_PDF_BYTES))
    assert not upload_root.exists()  # nothing stored (dir is created lazily)


def test_save_pdf_exactly_max_ok():
    name = uploads.save_pdf(_fs(b"%PDF-" + b"0" * (uploads.MAX_PDF_BYTES - 5)))
    assert name.endswith(".pdf")


def test_save_signature_ok(upload_root):
    name = uploads.save_signature_png(_data_url(PNG))
    assert re.fullmatch(r"[0-9a-f]{32}\.png", name)
    assert (upload_root / name).read_bytes() == PNG


@pytest.mark.parametrize("value", [None, "", "hello", "data:image/jpeg;base64,AAAA", "data:image/png,AAAA"])
def test_save_signature_bad_prefix(value):
    with pytest.raises(UploadError):
        uploads.save_signature_png(value)  # type: ignore[arg-type]


def test_save_signature_bad_base64():
    with pytest.raises(UploadError, match="formato"):
        uploads.save_signature_png("data:image/png;base64,@@@not-base64@@@")


def test_save_signature_empty_payload():
    with pytest.raises(UploadError):
        uploads.save_signature_png("data:image/png;base64,")


def test_save_signature_wrong_magic():
    with pytest.raises(UploadError, match="PNG"):
        uploads.save_signature_png(_data_url(b"GIF89a" + b"\x00" * 20))


def test_save_signature_too_big(upload_root):
    with pytest.raises(UploadError, match="grande"):
        uploads.save_signature_png(_data_url(PNG + b"\x00" * uploads.MAX_SIGNATURE_BYTES))
    assert not upload_root.exists()


def test_resolve_roundtrip(upload_root):
    name = uploads.save_pdf(_fs(b"%PDF-1"))
    assert uploads.resolve_upload_path(name) == upload_root / name


@pytest.mark.parametrize(
    "name",
    [
        "../" + "a" * 32 + ".pdf",
        "/etc/passwd",
        "/" + "a" * 32 + ".pdf",
        "a" * 32 + ".pdf\x00.png",
        "a" * 32 + ".pdf\n",
        "a" * 32 + ".exe",
        "a" * 32 + ".PDF",
        "a" * 32 + ".pdf/../x",
        "A" * 32 + ".pdf",
        "a" * 31 + ".pdf",
        "a" * 33 + ".png",
        "..\\" + "a" * 32 + ".pdf",
        "",
        "a" * 32,
    ],
)
def test_resolve_rejects_bad_names(name):
    with pytest.raises(UploadError):
        uploads.resolve_upload_path(name)


def test_resolve_rejects_non_string():
    with pytest.raises(UploadError):
        uploads.resolve_upload_path(None)  # type: ignore[arg-type]


JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 32
WEBP = b"RIFF\x00\x00\x00\x00WEBPVP8 " + b"\x00" * 16


@pytest.mark.parametrize("content,extension", [(JPEG, ".jpg"), (PNG, ".png"), (WEBP, ".webp")])
def test_save_photo_sniffs_the_type_from_the_content(upload_root, content, extension):
    name = uploads.save_photo(_fs(content, "whatever.txt"), "Cédula (frente)")
    assert name.endswith(extension)
    assert (upload_root / name).read_bytes() == content
    assert uploads.resolve_upload_path(name) == upload_root / name


@pytest.mark.parametrize("storage", [None, FileStorage(stream=io.BytesIO(b""), filename="")])
def test_save_photo_missing(storage):
    with pytest.raises(UploadError, match="Falta la foto: Cédula"):
        uploads.save_photo(storage, "Cédula (frente)")


def test_save_photo_empty():
    with pytest.raises(UploadError, match="vacía"):
        uploads.save_photo(_fs(b"", "a.jpg"), "Cédula (frente)")


def test_save_photo_rejects_a_pdf_named_jpg():
    with pytest.raises(UploadError, match="no es una foto válida"):
        uploads.save_photo(_fs(b"%PDF-1.4 x", "a.jpg"), "Cédula (frente)")


def test_save_photo_too_big():
    with pytest.raises(UploadError, match="5 MB"):
        uploads.save_photo(_fs(JPEG + b"\x00" * uploads.MAX_PHOTO_BYTES, "a.jpg"), "Cédula (frente)")


# --- save_signature_file (the delivery signature, a multipart PNG) ---------


def _chunk(kind: bytes, data: bytes) -> bytes:
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))


def _filter(kind: int, line: bytes, previous: bytes, channels: int) -> bytes:
    """Encode one scanline with PNG filter `kind` (the inverse of the decoder)."""
    out = bytearray()
    for i, value in enumerate(line):
        left = line[i - channels] if i >= channels else 0
        up, up_left = previous[i], previous[i - channels] if i >= channels else 0
        if kind == 0:
            predictor = 0
        elif kind == 1:
            predictor = left
        elif kind == 2:
            predictor = up
        elif kind == 3:
            predictor = (left + up) >> 1
        else:
            estimate = left + up - up_left
            pa, pb, pc = abs(estimate - left), abs(estimate - up), abs(estimate - up_left)
            predictor = left if pa <= pb and pa <= pc else up if pb <= pc else up_left
        out.append((value - predictor) & 0xFF)
    return bytes(out)


def png_bytes(rows: list[list[tuple[int, ...]]], colour: int = 6, *, idat: bytes | None = None) -> bytes:
    """A real 8-bit PNG of `rows` (each a list of pixel tuples), row `y`
    filtered with type `y % 5` so every filter is exercised. `idat`
    replaces the compressed data (to corrupt it)."""
    channels = len(rows[0][0])
    previous = bytes(len(rows[0]) * channels)
    raw = bytearray()
    for y, row in enumerate(rows):
        line = bytes(value for pixel in row for value in pixel)
        raw += bytes([y % 5]) + _filter(y % 5, line, previous, channels)
        previous = line
    header = struct.pack(">IIBBBBB", len(rows[0]), len(rows), 8, colour, 0, 0, 0)
    data = zlib.compress(bytes(raw)) if idat is None else idat
    return uploads.PNG_MAGIC + _chunk(b"IHDR", header) + _chunk(b"IDAT", data) + _chunk(b"IEND", b"")


def signed_png(width: int = 12, height: int = 8) -> bytes:
    """A transparent RGBA canvas with a dark diagonal stroke: a real signature."""
    return png_bytes([
        [(20, 20, 20, 255) if abs(x - y) < 2 else (0, 0, 0, 0) for x in range(width)] for y in range(height)
    ])


def test_save_signature_file_stores_a_signed_png(upload_root):
    content = signed_png()
    name = uploads.save_signature_file(_fs(content, filename="../firma.exe"))
    assert re.fullmatch(r"[0-9a-f]{32}\.png", name)
    assert (upload_root / name).read_bytes() == content


@pytest.mark.parametrize("colour", [0, 2, 4, 6])
def test_png_rows_undoes_every_filter_for_every_colour_type(colour):
    channels = {0: 1, 2: 3, 4: 2, 6: 4}[colour]
    rows = [[tuple((x * 37 + y * 11 + c * 5) % 256 for c in range(channels)) for x in range(9)] for y in range(10)]
    decoded = uploads._png_rows(png_bytes(rows, colour))
    assert decoded is not None
    assert decoded == ([bytes(v for pixel in row for v in pixel) for row in rows], channels)


@pytest.mark.parametrize("storage", [None, _fs(b"", filename="firma.png")])
def test_save_signature_file_missing_or_empty(storage, upload_root):
    with pytest.raises(UploadError, match="Falta la firma"):
        uploads.save_signature_file(storage)
    assert not upload_root.exists() or not any(upload_root.iterdir())


def test_save_signature_file_too_big(upload_root):
    with pytest.raises(UploadError, match="200 KB"):
        uploads.save_signature_file(_fs(signed_png() + b"\x00" * uploads.MAX_SIGNATURE_BYTES))
    assert not upload_root.exists() or not any(upload_root.iterdir())


@pytest.mark.parametrize("content", [
    b"%PDF-1.7 nope",
    PNG,
    png_bytes([[(0, 0, 0, 255), (9, 9, 9, 255)]], idat=b"not zlib at all"),
    png_bytes([[(0, 0, 0, 255), (9, 9, 9, 255)]], idat=zlib.compress(b"\x00" * 3)),
    png_bytes([[(0, 0), (9, 9)]], colour=3),
], ids=["pdf", "magic-only", "corrupt-idat", "short-idat", "palette"])
def test_save_signature_file_rejects_what_is_not_a_real_png(content, upload_root):
    with pytest.raises(UploadError, match="PNG válida"):
        uploads.save_signature_file(_fs(content, filename="firma.png"))
    assert not upload_root.exists() or not any(upload_root.iterdir())


@pytest.mark.parametrize("rows", [
    [[(0, 0, 0, 0), (255, 255, 255, 0)], [(10, 10, 10, 0), (0, 0, 0, 0)]],
    [[(255, 255, 255, 255)] * 3] * 3,
    [[(255, 255, 255)] * 3] * 3,
    [[(128,)] * 4] * 2,
], ids=["all-transparent", "one-colour-rgba", "one-colour-rgb", "one-colour-grey"])
def test_save_signature_file_rejects_a_blank_png(rows, upload_root):
    colour = {1: 0, 3: 2, 4: 6}[len(rows[0][0])]
    with pytest.raises(UploadError, match="en blanco"):
        uploads.save_signature_file(_fs(png_bytes(rows, colour), filename="firma.png"))
    assert not upload_root.exists() or not any(upload_root.iterdir())


def test_save_signature_file_accepts_two_colours_without_alpha(upload_root):
    rows = [[(255, 255, 255), (0, 0, 0)], [(255, 255, 255), (255, 255, 255)]]
    assert uploads.save_signature_file(_fs(png_bytes(rows, 2), filename="firma.png")).endswith(".png")
