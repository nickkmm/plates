VERDICT: PASS

## Summary
- The Jinja /inventory page and its form POST are replaced by two JSON endpoints in `app/inventory/api.py` and a Next screen. nginx routes `location = /inventory` to Next.
- Both endpoints use `@permission_required("inventory.manage")` and set `Cache-Control: no-store`. The blueprint is CSRF-exempt like the other `/api` blueprints, and the shared `X-Requested-With` check protects the POST instead. Tests cover 401, 403 and `missing_requested_with`.
- Input is validated by hand: the allowed keys, the category from a fixed list, an integer quantity capped at 100000, a real ISO date and a name of at most 100 characters. All SQL is parameterized.
- The front end renders values as React text only. There is no raw HTML, no user-built URLs, and no new dependencies, secrets or data files.

## Findings
None.

## Notes
- `app/inventory/repository.py`: the new `RETURNING` and `SELECT` statements are f-strings, but they interpolate only the module constant `_BLANK_PREPARATION_COLUMNS`. `LIMIT` and every value go through `%s` placeholders, so nothing from the user reaches the SQL text.
- This change hardens the old form. The deleted `POST /inventory/alistado` answered 500 on a non-numeric quantity and accepted any category or length. The new endpoint answers 400 with field errors.
- `prepared_by` holds a staff member's free-text name, not customer personal data. It is returned only to holders of `inventory.manage`, and the change never logs it.
- `frontend/src/app/(app)/inventory/error.tsx` logs the error with `console.error` and shows only a generic message, like the other screens.
