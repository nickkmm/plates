DECISION: ACCEPT
RISK: medium
SURFACES: ui, security
RESCOPED: no

## Summary
- Accepted as asked: the *Inicio* dashboard at `/`, the read-only `GET /api/dashboard` behind it, and their docs.
- The data already exists (order and status timestamps, delivery dates, cash summary, stock, price changes), so no migration is needed.
- The board has no status or overdue filter in its URL today, so a small one is part of this job.
- Four readings of the request are written down below, including what a user sees when no block applies to them.
- Rated medium: it only reads, but it changes where everyone lands and shows money and other data by permission.

## Scope
**API.** `GET /api/dashboard`, for any signed-in staff user, with the blocks in the issue: `kpis`, `production`, `plates_by_day`, `attention`, `blanks` and `activity`.
- Each block, and each KPI inside `kpis`, is computed and returned only with its permission, and left out otherwise.
- The dashboard package has no SQL. Counts that don't exist yet are added to the domain that owns the data and reached through its service. The number of queries stays constant as orders grow.
- *Caja de hoy* reuses the cash summary rules, so its total equals `/cash-summary` for today. The order count follows the same exclusions (voided and annulled plates don't count).
- The low-stock threshold is a constant of 50 for each lámina category, as the issue says. The owner can confirm or change the number in the PR.

**Screen.** *Inicio* at `/` with the page head, KPI tiles, *Producción*, the 14-day chart with its table view, *Requiere atención*, *Láminas* and *Actividad reciente*, as described in the issue, including its refresh, layout, light and dark mode and accessibility rules.
- *Inicio* is the first entry in the sidebar and is in the command palette. Signing in without `next` lands there, and Flask's landing logic matches.
- The production board accepts a status filter and an overdue filter in its URL, only as much as the dashboard links need. Overdue means not delivered with a delivery date before today in Bogotá.
- Links to the other screens use the addresses current when this is built. The orders list and the declarations review are moving to Next in other open PRs.

**Readings where the issue leaves room**
1. *Placas registradas* counts plates by the day they were entered in the system, in Bogotá time, not by order date. Plate counts add up quantities and leave out voided and annulled plates.
2. Activity follows the permission of each source: orders `records.view`, status changes `production.view`, declarations `declarations.review`, prices `pricing.manage`. Only the latest change of each price is stored, so only that one can appear. Events without a known user are shown without inventing one.
3. A user with some permission but no dashboard block (for example, only `orders.capture`) sees the greeting and a clear link to the first screen they can open, never an empty page. A user with no permission still sees the no-permission page.
4. Since one request feeds every block, a failed request shows an error with a retry in each block and keeps the page head. A display error in one block doesn't affect the others.

**Docs.** The "Inicio" section in `docs/FRONTEND.md`, the endpoint in `docs/MIGRATION_PLAN.md`, and the regenerated contract and client.

**Left out**
- Everything in the issue's "Out of scope": customer pedidos and Siigo items, new tables, editable thresholds, other charts, and editing from the dashboard.
- Improvements beyond this screen and the board filter. They go in the PR description as follow-ups, to keep the PR reviewable.

## Why
The request is clear and fits the project: `/` only redirects today (`landing-redirect.tsx`, `landing_url()` in `app/web/navigation.py`), and the cash summary, inventory, production and pricing services already hold most of the rules it needs. It is large for one PR, but it is one screen with one read-only endpoint, and splitting it would leave an endpoint nobody uses. The issue already settles the permissions and the starting threshold, so no question blocks the work.
