# Lens: ui

Visual consistency, judged from the code until the factory has a browser (say
so in Notes).

- Run `ux-audit` on the visual skills: `anti-slop`, `colour-palette`,
  `typography`, `spacing`, `viewports`, `icon-buttons`. A hard-rule fail is
  a finding.
- Check against the `frontend-design` "generic tells", `.ux-profile.md` and
  `docs/FRONTEND.md`, which wins over the skills.
- Compare with the 21st.dev references in spec.md and build.md
  (`mcp__21st__find`, text queries only, when a clearer pattern likely
  exists).
- Findings: hard-coded colours, sizes or one-off CSS where a token or an
  existing component exists; anything that overflows at 375 px.
