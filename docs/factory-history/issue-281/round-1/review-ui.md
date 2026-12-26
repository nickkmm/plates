VERDICT: PASS

## Summary
- Both public pages reuse the login's `BrandFrame`, type sizes and form components; the panel reuses the existing box, rows and `StatusBadge`.
- Only existing tokens are used: no hard-coded colour, no one-off CSS, no new decoration.
- One yellow primary action at most per public page; the warning tint appears only when the email failed.
- Long emails and links are handled in the code for 375 px: `break-all` and `break-words` on text, `min-w-0` on the link field, wrapping button rows.

## Findings
None.

## Notes
- Judged from the code: the factory has no browser. Unproven: screenshots at 375 and 1280 px in light and dark, real page overflow, and the 60-30-10 balance.
- anti-slop, typography and spacing: no hard-rule fail in the code. icon-buttons: n/a, no icon button added. Hit targets reach 44 px (`h-11`, `min-h-11`, and the extended area of the `sm` button).
- The structure matches the kind of references spec.md names (one-field reset form, two-field password form, invite form with pending rows). They were not opened again.
