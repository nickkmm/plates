DECISION: ACCEPT
RISK: medium
SURFACES: security
RESCOPED: no

## Summary
- Accepted as written: four `/api/customers` endpoints, the first domain API, which later phase-4 APIs will copy.
- The base from #129 is already on `main`: `app/shared/api.py` (JSON errors, the `X-Requested-With` check), `permission_required` from the token, and the `/api/auth` APIBlueprint with its tests.
- No schema change. The PATCH reuses today's rules from `/customers/<id>` (`customer_fields_from_form`, `normalize_requested_by`, unique name).
- Risk is medium: a new write endpoint on customer master data and a read endpoint that a second role can use.

## Scope
Build in `app/customers/` (schemas, service, a new `api.py` APIBlueprint):

- `GET /api/customers?q=&type=`: returns `{"items": [...]}` with id, name, type, document type/number, phone, email and municipality. `q` matches the name or the document number, ignoring case and accents. Today's list matches only the name, in upper case, so this widens it on purpose. `type` filters by one of `CUSTOMER_TYPES`, and an unknown value gets `400`. The endpoint accepts `customers.manage` or `orders.capture`.
- `GET /api/customers/{id}`: every customer column, with the same permissions. An unknown id gets `404`.
- `PATCH /api/customers/{id}`: needs `customers.manage` only. Omitted fields keep their stored values. The per-type rules then run on the merged result, as `customer_fields_from_form` does today: `document_relation` only for `CLIENTE`, address, neighborhood and municipality only for `GESTOR`/`CLIENTE`, everything else cleared. The name is required, not blank, and canonicalized with `normalize_requested_by`. A value outside `CUSTOMER_TYPES`, `DOCUMENT_TYPES` or `DOCUMENT_RELATIONS` gets `400` with a Spanish message for that field, in the form `{"error": {"code", "message", "fields": {...}}}`, and that shape is documented in the contract. A duplicate name gets `409` `customer_name_exists`. The validation moves into `service.py`, and the Jinja `POST /customers/<id>` uses it too, so its behaviour stays the same.
- `GET /api/customers/{id}/ownership-cards`: the cards that today's detail page shows, as `{"items": [...]}`. An unknown customer gets `404`.
- Tests in `tests/api/` for every endpoint: success, `401`, `403` for a production user, `404`, PATCH field errors, `409`, a point-of-sale user who can GET but gets `403` on PATCH, and a PATCH without `X-Requested-With` that gets `403`.
- Regenerate `openapi.json` and `frontend/src/lib/api/schema.d.ts`, and describe the pattern in `docs/WEB.md`, "API".

Left out, as the issue says: the Next.js screen, and creating customers through the API.

## Why
Everything this needs is already on `main`. `app/shared/api.py` provides the error envelope and the CSRF header check. `permission_required(*codes)` in `app/shared/auth.py` already accepts "any of" several codes. `orders.capture` and `customers.manage` already exist in `app/auth/permissions.py`. The business rules to reuse are in `app/customers/routes.py` and `app/web/helpers.py`. No new business rule is needed, so this fits in one PR.
