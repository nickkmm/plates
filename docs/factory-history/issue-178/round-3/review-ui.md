VERDICT: CHANGES

## Summary

- Colours come from tokens, with one yellow primary in the main view and *Agregar placa* in ink; round 3 adds no new visual style.
- The list, the new-line form and the load error sit in bordered card surfaces; fields stack in one column on phones.
- *Editar* and *Eliminar* are icon-only buttons with a native `title` instead of the project's tooltip.
- No overflow risk at 375 px was found in the code.

## Findings

1. `frontend/src/features/portal/components/line-row.tsx:57-77` The *Editar* and *Eliminar* icon buttons use `title`. `icon-buttons` has this as a hard rule: `title` is not a tooltip, and it doesn't show on keyboard focus. The project already has the pattern for the same pencil button (`features/pricing/components/price-cell.tsx`, `Tooltip` + `TooltipContent`), and `PortalShell` already mounts `TooltipProvider`. Fix: wrap both buttons in `Tooltip`, keep the `aria-label`s and drop `title`. Rounds 1 and 2 missed this; the code has not changed since.

## Notes

- Judged from the code: the factory has no browser. Overflow at 375 and 1280 px, the 60-30-10 balance, computed type and dark mode are unproven here; build.md reports screenshots and clean axe runs that this review did not repeat.
- `max-w-[640px]` is still repeated in four portal files, and the import zone still shows a fixed 50 % progress bar.
- No further 21st.dev search was made; the structure follows the references in spec.md.
