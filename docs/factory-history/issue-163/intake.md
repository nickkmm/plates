DECISION: ACCEPT
RISK: high
SURFACES: ui, security
RESCOPED: yes

## Summary
- Accepted as one pull request: the last three steps of the form, the submission, and the switch of `/declaracion` to Next.
- The dependency (#162) is merged: the *Datos* and *Vehículos* steps, the shared signature pad and the public API already exist.
- One change: the received page shows no declaration number, because the API deliberately answers every submission the same way.
- Photos are kept in memory only, and can be taken or chosen from the gallery, as today.
- Risk is high: this is a public page that handles identity photos, and the old form is removed in the same merge.

## Scope
**Fotos**
- The declarant's cédula (front and back, required today although the issue doesn't list it), and for each ownership card its front, back and used plates.
- "Perdí mis placas" on a card removes the need for its used-plates photo, as today.
- Each photo has a preview, retake, shrinking in the browser as today, and a check of type (JPEG, PNG, WebP) and size (5 MB) before upload. The total must stay within the 40 MB request limit.
- The customer can use the camera or pick an existing photo. Today's form allows both, so `capture` must not be the only way in.
- Photos stay in memory: moving between steps, or adding or removing a card, never loses or mixes them up. They are not saved to the device.

**Firma**
- The legal notice with its `accept_terms` checkbox, and the signature with the shared `SignaturePad`.
- The legal text is carried over word for word from `declaration.html`. The copy rules do not apply to it.

**Confirmación and submission**
- A summary of everything, the Turnstile widget (none when there is no site key), the hidden honeypot field and *Enviar declaración* with upload progress. A double tap must not send twice.
- Server errors go to their step and field, including the photo, signature and terms errors. Handle an expired form token, a failed Turnstile check, 413, 429, 503 and a lost connection without losing what was entered; a retry uses a fresh token and Turnstile response where needed.
- On success, clear the saved draft and show the received page with the same information as `declaration_received.html`. The unavailable page matches `declaration_unavailable.html`.

**Switch to Next**
- `/declaracion` shows the Next form with the URL unchanged (rewrite, not redirect). An anonymous visitor there is never sent to `/login`; today that exception covers only `/declaration`.
- Delete the three Jinja templates, `public_routes.py` and their web tests. Checks that only those tests cover on the shared submission code move to the API tests.
- Keep the links back to `/declaracion` working, and update the docs that describe the old page.
- The acceptance criteria and the review checklist in the issue apply.

**Left out**
- A declaration number on the received page, and any other change to the API's answer.
- Saving photos in IndexedDB.
- Any change to the declaration rules, fields, legal text or anti-spam checks.

## Why
The request is clear and is the planned last step of this screen: `pending-step.tsx` is only a placeholder, and `POST /api/public/declarations` already runs the same pipeline as the old form (`submission.py`). Building the steps and switching the URL together is reasonable because nothing else depends on the Jinja page.

The number is left out because the issue asks for it and also for parity with `declaration_received.html`, which shows none. The API returns only `received: true`, so that nobody can tell an approved, a held and a spam submission apart. Photos are not stored because `docs/FRONTEND.md` says they are never saved, and the issue made it optional.

If you do want a number on that page, please say so on this issue: it would be a separate change to the API's privacy rule.
