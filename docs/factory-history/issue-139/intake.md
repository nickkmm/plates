DECISION: ACCEPT
RISK: high
SURFACES: security
RESCOPED: yes

## Summary
- Accepted: read-only JSON-API download endpoints for declaration files under `/api/declarations/{id}/...`, mirroring today's Jinja routes.
- #138 (production orders API) is merged, so the dependency is met.
- Narrowed one point: production staff keep exactly the files they can open today (cédula photos and card photos of a linked declaration). The signature, the notarized PDF, the generated PDF and the photos zip stay `declarations.review` only.
- Rated high risk because these endpoints serve personal documents (ID photos, signatures), so the access checks are the whole change.

## Scope
Build four `GET` endpoints in a new `app/declarations/api.py` (an `APIBlueprint`, registered in the OpenAPI contract):

- `GET /api/declarations/{id}/files/{kind}`, with kinds `signature`, `notarized_pdf`, `id_front`, `id_back` (the same `FILE_KINDS` as `app/declarations/routes.py`).
- `GET /api/declarations/{id}/cards/{card_id}/photos/{side}`, with sides `front`, `back`, `used_plates` (`CARD_PHOTO_SIDES`). The card must belong to the declaration.
- `GET /api/declarations/{id}/pdf`: the same generated PDF and file name (`declaracion-{id}.pdf`) as `/declaraciones/<id>/pdf`.
- `GET /api/declarations/{id}/photos.zip`: the same entries, entry names, compression and file name (`declaracion-{id}-fotos.zip`) as `/declaraciones/<id>/photos.zip`. Reuse its entry-building logic; don't copy it.

Access, checked from the access token:
- `declarations.review`: every endpoint, every kind and side.
- `production.view` without `declarations.review`: only `files/id_front`, `files/id_back` and the card photos, and only when `declarations.production_order_id` is set. These are the files the `/produccion/<order_id>/declarations/...` routes serve today (`ID_PHOTO_KINDS` in `app/production/routes.py`, whose comment says the signature and the notarized PDF are never served to production). For an unlinked declaration, or for a kind or endpoint outside that set, answer `404` so production staff can't tell which declarations exist.
- No token: `401`. A token with neither permission: `403`.
- An unknown declaration, card, kind or side, a card from another declaration, or a missing stored file: `404`. Errors use the `{"error": {"code", "message"}}` shape with Spanish messages.

Files are read through `app/shared/uploads.py`, with the same content types as today and `Cache-Control: no-store`. Shared logic (the kind and side tables, the zip entries, the PDF build) goes into `app/declarations/service.py` so the Jinja routes and the API share it. The Jinja routes stay and keep working. Regenerate `openapi.json` and the frontend client, add API tests in `tests/api/` covering acceptance criterion 1 (including a production user asking for `signature`, `notarized_pdf`, `pdf` and `photos.zip` on a linked declaration and getting `404`) and criterion 2 (the zip matches the Jinja route), and document the endpoints in `docs/`.

Left out: storage changes (phase 5), switching the Next screens to these links, and removing the Jinja routes.

## Why
The request is clear and comes from the existing routes (`declaration_file`, `declaration_card_photo`, `declaration_photos_zip` and `declaration_pdf` in `app/declarations/routes.py`, and the linked-declaration routes in `app/production/routes.py`). `permission_required(*codes)` and `has_permission` in `app/shared/auth.py` already support the either-permission check, so this fits in one pull request. The issue asks for "the same behavior as today's routes", but read literally it would also give production staff the signature, the notarized PDF, the generated PDF and the zip, which `app/production/routes.py` deliberately withholds today. I kept today's access. If production staff should get those files, that is a separate decision for INGSE and a small follow-up.
