# Lens: ux

How staff use the change. Check flows through the API as the test user (see
the contracts) and the screens from the code.

- Load the VectorLab skills the change touches (`forms`, `labels`,
  `defaults`, `keyboard`, `surfaces`, `errors`, `verbs`, `empty-states`,
  `loaders`, `motion`, `transitions`, `reduced-motion`). A hard-rule fail is
  a finding.
- Copy is Spanish and follows `docs/FRONTEND.md`, "Writing the interface",
  which wins over the skills' English examples.
- Each role the change affects gets the path the app already uses for it
  (hidden or refused by permission, never a dead end).
- Findings only for problems a staff member or customer would hit inside the
  spec's scope.
