"""/api/declarations -- the declaration file downloads: the stored files, the
card photos, the generated PDF and the photos ZIP, answered like the Jinja
downloads of app/declarations/routes.py (same service.py helpers).

Every route needs declarations.review or production.view, then
service.may_download decides: declarations.review opens everything;
production.view alone opens only the cédula and card photos of a declaration
linked to a production order. Anything else answers the same 404 not_found as
an unknown declaration, so production staff can't probe which declarations
exist. Every response is `Cache-Control: no-store`.

All four are GET, so a plain link works (no X-Requested-With). The blueprint
is exempt from Flask-WTF CSRF (app/web/app.py). See docs/WEB.md, "API",
"Declaration file endpoints".
"""

from __future__ import annotations

import io
from typing import Any

from flask import Response, send_file
from flask_openapi3 import APIBlueprint, Tag

from app.declarations import repository as declarations_repository
from app.declarations import service
from app.declarations.pdf import build_declaration_pdf
from app.declarations.repository import STATUS_APPROVED
from app.declarations.schemas import DeclarationCardPhotoPath, DeclarationFilePath, DeclarationPath
from app.shared import db
from app.shared.api import ErrorResponse, error_response, http_error_response
from app.shared.auth import has_permission, permission_required
from app.shared.uploads import PHOTO_MIMETYPES, send_stored_file

bp = APIBlueprint(
    "declarations_api", __name__, url_prefix="/api/declarations", abp_tags=[Tag(name="declarations")],
)

PERMISSIONS = (service.REVIEW_PERMISSION, service.PRODUCTION_VIEW_PERMISSION)
MSG_PDF_NOT_AVAILABLE = "El PDF solo está disponible para declaraciones aprobadas."


def _file(*mimetypes: str) -> dict[str, Any]:
    """The 200 of a binary download with these content types (a fresh dict:
    flask-openapi3 writes into it)."""
    binary = {"schema": {"type": "string", "format": "binary"}}
    return {"description": "The file", "content": {mimetype: dict(binary) for mimetype in mimetypes}}


@bp.after_request
def _no_store(response: Response) -> Response:
    response.headers["Cache-Control"] = "no-store"
    return response


def _may(declaration: declarations_repository.DeclarationRecord, download: str) -> bool:
    return service.may_download(
        can_review=has_permission(service.REVIEW_PERMISSION),
        can_view_production=has_permission(service.PRODUCTION_VIEW_PERMISSION),
        linked=declaration.production_order_id is not None, download=download,
    )


def _attachment(content: bytes, mimetype: str, name: str) -> Response:
    response = send_file(io.BytesIO(content), mimetype=mimetype, as_attachment=True, download_name=name)
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


@bp.get(
    "/<int:declaration_id>/files/<kind>",
    summary="A stored file of a declaration: the signature, the notarized PDF or a cédula photo",
    responses={200: _file("image/png", "application/pdf", *sorted(set(PHOTO_MIMETYPES.values()))), 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse},
)
@permission_required(*PERMISSIONS)
def get_declaration_file(path: DeclarationFilePath) -> Response:
    spec = service.FILE_KINDS.get(path.kind)
    if spec is None:
        return http_error_response(404)
    attribute, mimetype = spec
    with db.get_conn() as conn:
        declaration = declarations_repository.get_declaration(conn, path.declaration_id)
    if declaration is None or not _may(declaration, path.kind):
        return http_error_response(404)
    return send_stored_file(getattr(declaration, attribute), mimetype)


@bp.get(
    "/<int:declaration_id>/cards/<int:card_id>/photos/<side>",
    summary="A photo of one ownership card of a declaration: front, back or used plates",
    responses={200: _file(*sorted(set(PHOTO_MIMETYPES.values()))), 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse},
)
@permission_required(*PERMISSIONS)
def get_declaration_card_photo(path: DeclarationCardPhotoPath) -> Response:
    attribute = service.CARD_PHOTO_SIDES.get(path.side)
    if attribute is None:
        return http_error_response(404)
    with db.get_conn() as conn:
        declaration = declarations_repository.get_declaration(conn, path.declaration_id)
        if declaration is None or not _may(declaration, service.DOWNLOAD_CARD_PHOTO):
            return http_error_response(404)
        cards = declarations_repository.list_declaration_cards(conn, path.declaration_id)
    card = next((c for c in cards if c.id == path.card_id), None)
    if card is None:
        return http_error_response(404)
    return send_stored_file(getattr(card, attribute), None)


@bp.get(
    "/<int:declaration_id>/pdf",
    summary="The sworn declaration as a PDF, for an approved declaration",
    responses={200: _file("application/pdf"), 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse},
)
@permission_required(*PERMISSIONS)
def get_declaration_pdf(path: DeclarationPath) -> Response:
    with db.get_conn() as conn:
        declaration = declarations_repository.get_declaration(conn, path.declaration_id)
        if declaration is None or not _may(declaration, service.DOWNLOAD_PDF):
            return http_error_response(404)
        cards = declarations_repository.list_declaration_cards(conn, path.declaration_id)
    if declaration.status != STATUS_APPROVED:
        return error_response(404, "pdf_not_available", MSG_PDF_NOT_AVAILABLE)
    pdf = service.build_pdf(declaration, cards, build_declaration_pdf)
    return _attachment(pdf, "application/pdf", f"declaracion-{path.declaration_id}.pdf")


@bp.get(
    "/<int:declaration_id>/photos.zip",
    summary="Every photo of a declaration (cédula and ownership cards) in one ZIP",
    responses={200: _file("application/zip"), 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse},
)
@permission_required(*PERMISSIONS)
def get_declaration_photos_zip(path: DeclarationPath) -> Response:
    with db.get_conn() as conn:
        declaration = declarations_repository.get_declaration(conn, path.declaration_id)
        if declaration is None or not _may(declaration, service.DOWNLOAD_PHOTOS_ZIP):
            return http_error_response(404)
        cards = declarations_repository.list_declaration_cards(conn, path.declaration_id)
    archive = service.build_photos_zip(declaration, cards)
    if archive is None:
        return http_error_response(404)
    return _attachment(archive, "application/zip", f"declaracion-{path.declaration_id}-fotos.zip")
