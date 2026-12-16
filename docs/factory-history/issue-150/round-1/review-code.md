VERDICT: PASS

## Summary
- Adds the /orders/new point-of-sale screen in Next, with its draft, save, conflict and replace flows, plus GET /api/orders/cities.
- Shared additions (Combobox error and reopen, toast link, ApiError.details) are small and backward compatible.
- The draft is tied to a user and version, and removed on logout from both the Next menu and the Jinja _nav form. A pending write can't bring it back.
- openapi.json and schema.d.ts were regenerated. Docs were updated. Tests cover the rules, draft, screen, API and nav logout. checks.md shows a full pass (2702 Python tests).

## Findings
None.

## Notes
- The Jinja logout handler hardcodes "orders.draft"; the test ties it to the TS constant, which is a good guard.
- The Storybook axe scan ran before the last Combobox change (build.md says so). That change touched no markup, so it is not blocking.
- A flaky 5 s limit in test/boundaries.test.ts is noted in build.md; it is a pre-existing test.
- The spec says PR #255 will conflict in features/orders/{index,schemas}.ts; resolve that at merge time.
