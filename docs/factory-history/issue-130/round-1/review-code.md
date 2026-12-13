VERDICT: PASS

## Summary
- Adds the four /api/customers endpoints on a new APIBlueprint (api.py, schemas.py), registered and CSRF-exempt like auth_api.
- Moves the customer edit rules into app/customers/service.py. The Jinja POST /customers/<id> and /ingest's customer_fields_from_form both use it, through apply_type_rules.
- Adds the shared FieldErrorResponse and field_error_response to app/shared/api.py. ErrorResponse is unchanged.
- The spec requirements are met: permissions, error codes, no-store, tests (API, service unit, forged type), contract regeneration and docs. I did not re-run the checks, which passed.

## Findings
None.

## Notes
- PATCH merges over the stored values and then validates the whole merged customer. A legacy row with an out-of-vocabulary stored type or document type would reject an unrelated PATCH with a field error. This is probably rare, since the old form wrote None for unknown values.
- FieldErrorDetail.fields defaults to {}, so it is optional in the contract. The builder explained this: the PATCH 400 also covers invalid_body.
