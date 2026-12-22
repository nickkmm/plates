"""/api/declarations -- the declarations JSON API: the staff review list,
detail and update (approve, reject, notarized mark and undo) and the file
downloads (the stored files, the card photos, the generated PDF and the
photos ZIP).

Routes stay thin: read the input, call app/declarations/service.py (the
review rules, flag explanations and download helpers), return a schema from
app/declarations/schemas.py. The staff review screen is the Next.js
/declarations.

The review endpoints need declarations.review only: production.view alone
gets 403. A refused change (the service's ValueError) answers 409 with the
service's Spanish message and writes nothing.

The downloads need declarations.review or production.view, then
service.may_download decides: declarations.review opens everything;
production.view alone opens only the cédula and card photos of a declaration
linked to a production order. Anything else answers the same 404 not_found as
an unknown declaration, so production staff can't probe which declarations
exist. They are GET, so a plain link works (no X-Requested-With).

Every response is `Cache-Control: no-store`. The PATCH must send
`X-Requested-With: XMLHttpRequest`, the API's CSRF defence
(app/shared/api.py). See docs/WEB.md, "API",
"Declaration review endpoints" and "Declaration file endpoints".
"""

from __future__ import annotations

import io
from typing import Any

import psycopg
from flask import Response, current_app, jsonify, request, send_file
from flask_openapi3 import APIBlueprint, Schema, Tag
from psycopg.rows import DictRow
from pydantic import ValidationError

from app.auth import repository as auth_repository
from app.customers import repository as customers_repository
from app.declarations import repository as declarations_repository
from app.declarations import service
from app.declarations.pdf import build_declaration_pdf
from app.declarations.repository import (
    FLAG_CARD_OTHER_OWNER,
    STAGE_TO_REVIEW,
    STATUS_APPROVED,
    STATUS_PENDING_REVIEW,
    declaration_stage,
    requires_notarization,
)
from app.declarations.schemas import (
    AttendedOrderOut,
    CardPhotosOut,
    CardSummaryOut,
    CustomerRefOut,
    DeclarantSummaryOut,
    DeclarationApprove,
    DeclarationCardOut,
    DeclarationCardPhotoPath,
    DeclarationFilePath,
    DeclarationFilesOut,
    DeclarationList,
    DeclarationNotarized,
    DeclarationOut,
    DeclarationPath,
    DeclarationQuery,
    DeclarationReject,
    DeclarationSummaryOut,
    FlagDetailOut,
    NotarizationOut,
    OwnershipCardRefOut,
    PersonOut,
    ReasonCountOut,
    RepeatedDocumentCustomerOut,
    RepeatedDocumentDetail,
    RepeatedDocumentPersonOut,
    RepeatedDocumentResponse,
    StageCountsOut,
)
from app.production import repository as production_repository
from app.shared import db
from app.shared.api import (
    ErrorResponse,
    FieldErrorResponse,
    error_response,
    field_error_response,
    http_error_response,
)
from app.shared.auth import has_permission, permission_required, signed_in_user
from app.shared.uploads import PHOTO_MIMETYPES, send_stored_file

bp = APIBlueprint(
    "declarations_api", __name__, url_prefix="/api/declarations", abp_tags=[Tag(name="declarations")],
)

# The update bodies are declared for the contract only: the view validates
# them by hand, so every bad body answers invalid_body (flask-openapi3's own
# validation would answer its 422 body).
for _model in (DeclarationApprove, DeclarationReject, DeclarationNotarized, RepeatedDocumentResponse):
    _schema = _model.model_json_schema(ref_template="#/components/schemas/{model}")
    for _name, _definition in _schema.pop("$defs", {}).items():
        bp.components_schemas[_name] = Schema(**_definition)
    bp.components_schemas[_model.__name__] = Schema(**_schema)
_UPDATE_BODY = {
    "required": True,
    "content": {"application/json": {"schema": {"oneOf": [
        {"$ref": f"#/components/schemas/{name}"}
        for name in ("DeclarationApprove", "DeclarationReject", "DeclarationNotarized")
    ]}}},
}

_UPDATE_CONFLICT = {
    "description": "customer_document_exists, review_conflict or notarization_conflict",
    "content": {"application/json": {"schema": {"oneOf": [
        {"$ref": f"#/components/schemas/{name}"} for name in ("RepeatedDocumentResponse", "ErrorResponse")
    ]}}},
}

PERMISSIONS = (service.REVIEW_PERMISSION, service.PRODUCTION_VIEW_PERMISSION)
MSG_PDF_NOT_AVAILABLE = "El PDF solo está disponible para declaraciones aprobadas."
MSG_INVALID_FILTER = "El filtro de etapa o motivo no es válido. Elige uno de la lista."
MSG_INVALID_BODY = "No pudimos leer la revisión de la declaración. Recarga la página e intenta de nuevo."
MSG_NOTE_REQUIRED = "Escribe una nota explicando el rechazo."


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


def _json(body: DeclarationList | DeclarationOut | RepeatedDocumentResponse, status: int = 200) -> Response:
    # mode="json" writes the dates as ISO 8601 (Flask's jsonify would write
    # an RFC 822 date).
    response = jsonify(body.model_dump(mode="json"))
    response.status_code = status
    return response


def _person(data: dict[str, Any] | None) -> PersonOut:
    return PersonOut(**{key: str((data or {}).get(key) or "") for key in PersonOut.model_fields})


def _attended_order(ref: production_repository.ProductionOrderRef | None) -> AttendedOrderOut | None:
    if ref is None:
        return None
    return AttendedOrderOut(id=ref.id, order_number=ref.order_number, production_status=ref.production_status)


def _username(conn: psycopg.Connection[DictRow], user_id: int | None) -> str | None:
    user = auth_repository.get_user_by_id(conn, user_id) if user_id is not None else None
    return user.username if user else None


def _card_out(
    conn: psycopg.Connection[DictRow], declaration: declarations_repository.DeclarationRecord,
    card: declarations_repository.DeclarationCardRecord, cards: list[declarations_repository.DeclarationCardRecord],
) -> DeclarationCardOut:
    pending = declaration.status == STATUS_PENDING_REVIEW
    submitted_cards = declaration.submitted_data.get("cards") or []
    submitted = submitted_cards[card.position] if card.position < len(submitted_cards) else {}
    customer = customers_repository.get_customer(conn, card.customer_id) if card.customer_id else None
    ownership_card = (
        customers_repository.get_ownership_card(conn, card.ownership_card_id) if card.ownership_card_id else None
    )
    base = f"{bp.url_prefix}/{declaration.id}/cards/{card.id}/photos"
    return DeclarationCardOut(
        id=card.id, number=card.position + 1, reason=card.reason, plate_quantity=card.plate_quantity,
        plate_number=card.plate_number, transit_license=card.transit_license,
        engine_number=card.engine_number, chassis_number=card.chassis_number, vehicle_type=card.vehicle_type,
        registered_in=card.registered_in, vehicle_brand=card.vehicle_brand, owner_relation=card.owner_relation,
        owner=_person(card.owner_data), review_flags=card.review_flags,
        flag_details=[FlagDetailOut(**d) for d in service.flag_details(conn, declaration, card, cards)] if pending else [],
        # "Perdí mis placas": the client declared there are no used plates to photograph
        plates_lost=bool(submitted.get("plates_lost")) and not card.used_plates_photo_path,
        can_reassign=pending and FLAG_CARD_OTHER_OWNER in card.review_flags,
        customer=CustomerRefOut(id=customer.id, name=customer.name) if customer else None,
        ownership_card=OwnershipCardRefOut(
            id=ownership_card.id, plate_number=ownership_card.plate_number,
            transit_license=ownership_card.transit_license,
        ) if ownership_card else None,
        photos=CardPhotosOut(**{
            side: f"{base}/{side}" if getattr(card, attribute) else None
            for side, attribute in service.CARD_PHOTO_SIDES.items()
        }),
    )


def _declaration_out(conn: psycopg.Connection[DictRow], declaration_id: int) -> DeclarationOut | None:
    """Everything the staff detail shows of a declaration, or None when it
    does not exist."""
    declaration = declarations_repository.get_declaration(conn, declaration_id)
    if declaration is None:
        return None
    cards = declarations_repository.list_declaration_cards(conn, declaration_id)
    gestor = customers_repository.get_customer(conn, declaration.gestor_id) if declaration.gestor_id else None
    order_id = declaration.production_order_id
    orders = production_repository.production_order_refs(conn, [order_id] if order_id is not None else [])
    base = f"{bp.url_prefix}/{declaration.id}"
    has_photos = bool(
        declaration.declarant_id_front_path or declaration.declarant_id_back_path
        or any(getattr(card, attribute) for card in cards for attribute in service.CARD_PHOTO_SIDES.values())
    )
    return DeclarationOut(
        id=declaration.id, status=declaration.status, stage=declaration_stage(declaration, cards),
        acting_as=declaration.acting_as, created_at=declaration.created_at, review_flags=declaration.review_flags,
        accepted_data_policy_at=declaration.accepted_data_policy_at, accepts_marketing=declaration.accepts_marketing,
        declarant=_person(service.declarant_data(declaration)),
        gestor=CustomerRefOut(id=gestor.id, name=gestor.name) if gestor else None,
        review_note=declaration.review_note, reviewed_at=declaration.reviewed_at,
        reviewed_by=_username(conn, declaration.reviewed_by),
        cards=[_card_out(conn, declaration, card, cards) for card in cards],
        files=DeclarationFilesOut(**{
            kind: f"{base}/files/{kind}" if getattr(declaration, attribute) else None
            for kind, (attribute, _mimetype) in service.FILE_KINDS.items()
        }),
        pdf_url=f"{base}/pdf" if declaration.status == STATUS_APPROVED else None,
        photos_zip_url=f"{base}/photos.zip" if has_photos else None,
        plate_total=sum(card.plate_quantity for card in cards),
        notarization=NotarizationOut(
            needed=declaration.status == STATUS_APPROVED and requires_notarization(cards),
            received=declaration.notarized_received_at is not None,
            received_at=declaration.notarized_received_at,
            received_by=_username(conn, declaration.notarized_received_by),
        ),
        attended_order=_attended_order(orders.get(order_id) if order_id is not None else None),
    )


@bp.get(
    "",
    summary="The staff review list: declarations filtered by stage, reason or search, with the stage counts",
    responses={200: DeclarationList, 400: ErrorResponse, 401: ErrorResponse, 403: ErrorResponse},
)
@permission_required(service.REVIEW_PERMISSION)
def list_declarations(query: DeclarationQuery) -> Response:
    stage = query.stage or STAGE_TO_REVIEW
    reason = service.parse_reason_filter(query.reason)
    if stage not in service.STAGE_FILTERS or reason is None:
        return error_response(400, "invalid_filter", MSG_INVALID_FILTER)
    with db.get_conn() as conn:
        records = declarations_repository.list_declarations(
            conn, stage=None if stage == service.STAGE_ALL else stage,
            query=(query.q or "").strip() or None, reason=service.REASON_FILTERS[reason],
        )
        counts = declarations_repository.count_declarations_by_stage(conn)
        cards_by_declaration = declarations_repository.list_cards_for_declarations(conn, [d.id for d in records])
        orders = production_repository.production_order_refs(
            conn, {d.production_order_id for d in records if d.production_order_id is not None},
        )
    items = []
    for record in records:
        cards = cards_by_declaration[record.id]
        summary = service.summarize_cards(cards)
        declarant = service.declarant_data(record)
        items.append(DeclarationSummaryOut(
            id=record.id, stage=declaration_stage(record, cards), status=record.status,
            acting_as=record.acting_as, created_at=record.created_at,
            declarant=DeclarantSummaryOut(**{
                key: str(declarant.get(key) or "") for key in DeclarantSummaryOut.model_fields
            }),
            review_flags=record.review_flags,
            cards=CardSummaryOut(
                card_count=summary.card_count, plate_total=summary.plate_total, plates=summary.plates,
                plate_types=summary.plate_types,
                reasons=[ReasonCountOut(reason=r.reason, count=r.count) for r in summary.reasons],
                has_loss=summary.has_loss, flagged_numbers=summary.flagged_numbers,
            ),
            attended_order=_attended_order(
                orders.get(record.production_order_id) if record.production_order_id is not None else None,
            ),
        ))
    return _json(DeclarationList(items=items, counts=StageCountsOut(**counts, all=sum(counts.values()))))


@bp.get(
    "/<int:declaration_id>",
    summary="One declaration as the staff review screen shows it",
    responses={200: DeclarationOut, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse},
)
@permission_required(service.REVIEW_PERMISSION)
def get_declaration(path: DeclarationPath) -> Response:
    with db.get_conn() as conn:
        declaration = _declaration_out(conn, path.declaration_id)
    if declaration is None:
        return http_error_response(404)
    return _json(declaration)


UpdateBody = DeclarationApprove | DeclarationReject | DeclarationNotarized


def _update_body(data: dict[str, Any]) -> UpdateBody | None:
    """The body as one of the three shapes, or None when it is none of them.
    A missing or null rejection note is read as blank, so it answers
    invalid_fields like a blank one."""
    if ("status" in data) == ("notarized" in data):
        return None
    try:
        if "notarized" in data:
            return DeclarationNotarized.model_validate(data)
        if data["status"] == "approved":
            return DeclarationApprove.model_validate(data)
        if data["status"] == "rejected":
            return DeclarationReject.model_validate({**data, "note": "" if data.get("note") is None else data["note"]})
    except ValidationError:
        return None
    return None


@bp.patch(
    "/<int:declaration_id>",
    summary="Approve or reject a pending declaration, or mark or undo its notarized copy",
    responses={
        200: DeclarationOut, 400: FieldErrorResponse, 401: ErrorResponse, 403: ErrorResponse,
        404: ErrorResponse, 409: _UPDATE_CONFLICT,
    },
    openapi_extensions={"requestBody": _UPDATE_BODY},
)
@permission_required(service.REVIEW_PERMISSION)
def update_declaration(path: DeclarationPath) -> Response:
    data = request.get_json(silent=True)
    body = _update_body(data) if isinstance(data, dict) else None
    if body is None:
        return error_response(400, "invalid_body", MSG_INVALID_BODY)
    if isinstance(body, DeclarationReject) and not body.note.strip():
        return field_error_response({"note": MSG_NOTE_REQUIRED})
    with db.get_conn() as conn:
        if declarations_repository.get_declaration(conn, path.declaration_id) is None:
            return http_error_response(404)

    user = signed_in_user()
    changed = True
    try:
        with db.get_conn() as conn:
            if isinstance(body, DeclarationNotarized):
                changed = service.set_notarized(conn, path.declaration_id, user.user_id, received=body.notarized)
            elif isinstance(body, DeclarationApprove):
                service.approve_declaration(
                    conn, path.declaration_id, user.user_id, reassign_card_ids=body.reassign_card_ids,
                    note=(body.note or "").strip() or None,
                    customer_choices=[
                        service.CustomerChoice(choice.name, choice.document_number, choice.customer_name)
                        for choice in body.customer_choices
                    ],
                )
            else:
                service.reject_declaration(conn, path.declaration_id, user.user_id, body.note)
            conn.commit()
    except service.RepeatedDocumentError as exc:
        return _json(RepeatedDocumentResponse(error=RepeatedDocumentDetail(
            code="customer_document_exists", message=exc.message,
            person=RepeatedDocumentPersonOut(name=exc.person.name, document_number=exc.person.document_number),
            customers=[RepeatedDocumentCustomerOut(id=c.id, name=c.name) for c in exc.customers],
        )), 409)
    except ValueError as exc:
        code = "notarization_conflict" if isinstance(body, DeclarationNotarized) else "review_conflict"
        return error_response(409, code, str(exc))
    if isinstance(body, DeclarationNotarized):
        if changed:
            current_app.logger.info(
                "declaration notarized: user=%s declaration_id=%s received=%s",
                user.username, path.declaration_id, body.notarized,
            )
    else:
        current_app.logger.info(
            "declaration review: user=%s declaration_id=%s decision=%s",
            user.username, path.declaration_id, "approve" if isinstance(body, DeclarationApprove) else "reject",
        )
    with db.get_conn() as conn:
        declaration = _declaration_out(conn, path.declaration_id)
    if declaration is None:
        return http_error_response(404)
    return _json(declaration)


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
