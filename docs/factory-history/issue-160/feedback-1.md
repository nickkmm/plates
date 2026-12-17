# Feedback 1

From @nickkmm after the job escalated.

The factory session told the user (nickkmm) that PR #257 is not ready because, per decision.md, the `A` shortcut can approve a declaration while a menu is open, which can't be undone, and asked: "¿quieres que mande el #255 y el #257 a otra ronda para corregir lo de la tabla?". The user answered: "si".

What this round covers (from decision.md, "Fix the shortcut guard first"):
1. Ignore the `A` and `R` shortcuts while focus is in an open dropdown or menu (listbox, menu, combobox), with a test that presses `a` in the open *Motivo* list.
2. Bring the branch up to date with origin/main (#256, #258 and #259 were merged since) and rerun the checks.

Everything else stays as it is: the user has not asked for a confirmation step on `A`.
