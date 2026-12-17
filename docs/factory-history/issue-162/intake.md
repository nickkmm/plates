DECISION: ACCEPT
RISK: medium
SURFACES: ui, security
RESCOPED: yes

## Summary
- Accepted: the public declaration stepper in Next, with the *Datos* and *Vehículos* steps, per-field errors and progress that survives a reload.
- The API it needs (#161) is already in the code, so this is front-end work only.
- One change from the issue: there is no "gestor" option. Today's form offers only Propietario and Poseedor, and the server rejects a gestor.
- The form token, the consent choices and any photo or signature stay out of `localStorage`, which will hold personal data on the customer's phone.
- Customers see no change yet: `/declaracion` keeps serving today's form.

## Scope
Build the public route `/declaration` in the Next.js front end, with no login and no app shell, using the INGSE header with the company details and title of today's page.

- **Stepper:** mobile-first, with a progress indicator for datos, vehículos, fotos, firma and confirmación. Only the first two steps are built. "Siguiente" validates the current step and "Atrás" keeps what was typed. After *Vehículos*, the flow ends in a plain, honest placeholder that does not suggest anything was sent.
- **Form options:** read from `GET /api/public/declaration-form` (document types, reasons, vehicle types, maximum plates per type, maximum cards, data-policy and marketing text). Cover loading, network error with retry, and the 503 "no disponible" state.
- **Datos:** Propietario or Poseedor (`acting_as`, which is also the "relation" the issue mentions); name, document type and number, address, neighborhood, municipality, phone and email; the data-policy authorization; and the marketing SÍ/NO choice with nothing preselected. Show the legal text exactly as the API returns it.
- **Vehículos:** one or more ownership cards, up to the API's maximum, with add and remove (never below one). Each has plate (`PlateInput`), transit license, engine, chassis, vehicle type, registered in, brand, reason and plate quantity. Keep today's behaviour: the quantity limit and default depend on the vehicle type, the notary note shows for PÉRDIDA, and the total number of plates is visible.
- **Validation:** client rules mirror the server's, including required and optional fields and repeated plates or transit licenses. Errors appear under the field, in "tú". Include the mapping from server `fields` keys (such as `card_2_plate_number`, whose card indices can skip numbers) to the right step and card, tested without a real submission.
- **Saved progress:** `DeclarationFormProvider` holds the state across steps. The typed and selected values of the declarant and the cards are saved to `localStorage` and restored after a reload. Never save the form token, Turnstile data, consents, photos or signature. Consents are asked again after a reload. Damaged or outdated saved data must not break the page. Provide the clear function the submission task will call, and a visible way to erase the saved data, since phones and counter devices can be shared.
- **Checks:** the issue's acceptance criteria, front-end rules and review checklist apply. Update `docs/FRONTEND.md` for this screen.

Left out:
- The gestor option.
- Cédula, card and used-plates photos, with the "Perdí mis placas" checkbox that controls the last one.
- The legal notice and its acceptance (`accept_terms`), which belong next to the signature. **The next task must include them.**
- Signature, Turnstile widget, honeypot and submission.
- Any change to the API, the legal text, the Jinja form or the nginx routing.

## Why
The fields and rules are settled by `app/web/templates/declaration.html` and `app/declarations/service.py`, and `app/declarations/public_api.py` already serves the options, so no business decision is missing. `app/declarations/submission.py` says the form is only for people declaring for themselves and refuses a gestor, so offering that choice would lead customers to a dead end. Risk is medium because this is a public screen that keeps personal data in the browser, but it submits nothing and is not yet linked to customers.

## Questions
None.
