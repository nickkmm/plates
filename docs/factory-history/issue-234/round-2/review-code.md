VERDICT: PASS

## Summary
- Round 1 had no findings; round 2 only adds commit e254445 (tu wording, autofocus), prompted by the UX review.
- The three /ingest messages and the help text now use tu, matching the customer-edit message. The code, template, docs/WEB.md and tests agree.
- The first invalid control gets autofocus: the type select, or the number input when only the number is missing. The template logic is correct.
- checks.md for this round shows the full suite passing (1984 passed).

## Findings
None.

## Notes
- The autofocus rule is covered by the existing refusal test, as the builder says.
