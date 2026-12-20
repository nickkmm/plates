VERDICT: PASS

## Summary
- Reviewed by reading the diff and components; I did not sign in (the screens need a session and the dev server may reach real services), so nothing was driven in a browser.
- Acceso al portal: it has loading, error with Reintentar, an empty state, the ineligibility reason with a way to fix it, and the temporary password shown once with focus moved to it.
- /account/password: it has three labelled fields, blur-first validation, a show/hide toggle, server errors placed under their fields and a double submit guard.
- /portal and the guard: portal users and users with a pending change never see the staff shell, and there is a skeleton and a retry state while the session loads.
- Spanish copy is short and verb-first (Crear usuario, Desactivar, Activar, Listo, Cambiar contraseña), with Deshacer on deactivation.

## Findings
None.

## Notes
- Copiar buttons use a visible label plus an aria-label, which is fine. The aria-label starts with the same word as the visible text, so label-in-name holds.
- The copy-failure toast tells the user to select the text by hand, and the fields are read-only inputs, so that works.
- Not verified at phone width in a browser. The row layout stacks below sm and the username wraps with break-all, which looks right in the code.
