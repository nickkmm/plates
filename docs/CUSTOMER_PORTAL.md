# Customer portal

Status: **in progress**, decisions taken with the owner in November 2026 (see
"Decisions"). The tables (`customer_pedidos`, `customer_pedido_lines`,
`customer_pedido_line_photos`), the
permission `customer_pedidos.review` and the domain base (`app/portal/`: SQL
and state rules) exist, and so does the account base: `users.customer_id`,
`users.must_change_password`, the `account_tokens` and `login_attempts`
tables, the `customer` role, the `portal.pedidos` permission, the `cid`
token claim with `@portal_required`, the forced password change and the login
limits (migration `0023`, see [`WEB.md`](WEB.md), "Roles and permissions").
The customer API of the open pedido exists too (`app/portal/api.py`: read
it, add, edit and delete lines, import an Excel and send it; see
[`WEB.md`](WEB.md), "Portal endpoints"). Staff invite portal users
by email or create them with a temporary password, and turn them on or off,
in the customer panel (*Acceso al portal*),
a user with a pending change is kept on the forced `/account/password`
page, and a portal user lands on `/portal`, where they build their open
pedido and send it (see [`FRONTEND.md`](FRONTEND.md), "Portal"). They
follow their sent pedidos and fix the returned ones in `/portal/sent` (see
[`FRONTEND.md`](FRONTEND.md), "Sent pedidos"). Staff review the pedidos in
`/customer-pedidos` and turn them into orders with *Crear pedido* (see
[`FRONTEND.md`](FRONTEND.md), "Customer pedidos"). A portal user signs in
with their email and can reset a forgotten password by email.

## Problem

Recurring customers (*tramitadores* / gestores, companies, transit offices)
send their plates to INGSE by email, on INGSE's fixed-format *pedido* form
(PDF or Excel). That form is the reason the point of sale can read pedido
files: `app/orders/pdf_extract.py` and `app/orders/xlsx_extract.py` exist only
to turn those emails into an order. Staff still download each attachment,
upload it, check it and save it, and the customer has no way to see where
an order is.

## The idea in one paragraph

Each recurring customer gets a user in the platform. Instead of filling the
pedido form and emailing it, the customer keeps an **open pedido** in the
portal and **adds plates to it whenever they come in** during the week (or
whatever period they choose). When the batch is complete, they press
**Enviar a INGSE**. The sent pedido arrives to INGSE **the same way a
sworn declaration does**: it shows up in a review list, staff check it and
either press **Crear pedido**, which opens the point of sale prefilled with
those plates (saving the order marks the customer's pedido as attended and
links it to the production order), or **return it to the customer** with a
comment so they fix it and send it again. From then on the customer sees its
progress.

The public sworn-declaration form (`/declaracion`) does not change: it is
for the walk-in, one-to-one customer.

## Customer side

### Accounts

- A portal account belongs to one `customers` row (types `GESTOR`,
  `EMPRESA`, `TRÁNSITO`). A customer can have several users. Each user
  builds their own open pedido; the sent pedidos of every user of the
  customer are visible to all of them.
- Accounts are created by INGSE staff from the customer screen, in either
  of two ways: **an email invitation** (single-use link, expires, the person
  sets their password) or **directly** (staff set a temporary
  password and hand them over; the user must change it on first login). No
  public sign-up. A customer needs a document type and number before
  getting access, because billing finds the customer in Siigo by document
  number.
- **A portal user's email is their username** (`users.username`, trimmed and
  lowercase; there is no email column). At login a username with an `@` is
  lowercased, so capitals don't matter. Portal users created before this
  keep their plain username.
- Implemented: both ways, the list of a customer's portal users (with
  their last login) and turning one on or off
  (`/api/customers/{id}/users`, `app/customers/portal_users_api.py`, see
  [`WEB.md`](WEB.md), "Customer portal users endpoints"), with its staff
  screen: the *Acceso al portal* section of the customer panel in
  `/customers`, which shows the invitation link, or the temporary password,
  once. An invited user sets their password at `/set-password` and signs in.
  With a temporary password, on first login the user lands on `/account/password` and can
  open nothing else until the password is changed; then on `/portal`, the
  open pedido screen (see [`FRONTEND.md`](FRONTEND.md),
  "Password change", "Password by link" and "Portal").
- Links (`app/auth/account_links.py`): an invitation lasts 7 days and a
  password reset 1 hour; each works once, and a new link ends the user's
  earlier ones. Turning a user off ends their links too. A user is *pending*
  until they use an invitation; a pending user can be invited again and gets
  no reset email.

### Open pedido (the batch)

- There is **at most one open pedido per user**, visible only to that user
  until sent. It is created on the first plate added. Every plate added or
  deleted is stored at once; an edit to a line is stored with *Guardar
  cambios* and dropped with *Cancelar*.
- A line is what a row of the paper form holds: **plate or range**
  (from-to), **plate type**, **quantity**, **city**. The plate format is
  validated as the point of sale does, and the city is required on every
  line, as in the point of sale.
- **The quantity of a range is never typed**: it is how many numbers the
  range holds, times 1 or 2 plates per car (the customer chooses) and 1 for
  every other type. Within the same ending letters a range may cross series:
  a moto series counts 99 numbers (`01` to `99`), the others every number
  from `000`. The API refuses any other quantity, in an Excel import too
  (`app/portal/plate_ranges.py`).
- Each line records when it was added.
- Lines can be edited or removed until the pedido is sent.
- **Ownership card photos** (implemented, `GET|PUT|DELETE
  .../lines/{line_id}/photos/{side}`): a line of one plate can carry a photo of
  the front and of the back of its card. They are optional and never block a
  send; a range has none. They can be added, replaced or removed while the
  pedido is open or returned, and are read-only once sent. Changing the plate
  keeps them (the screen asks to check them); turning the line into a range or
  deleting it deletes them for good.
- **Importar Excel**: the customer can still upload the Excel they use
  today; its lines are added to the open pedido (reusing
  `xlsx_extract`).
- **Duplicate warnings only within the customer's own data**: "Ya la
  enviaste en el P-0231". The portal never says that a plate exists in
  another customer's orders; that check happens on the staff side.
  Implemented: each line's plates (`plate_number`, and `plate_to` for a
  range; range interiors are not expanded) are matched exactly against the
  customer's sent pedidos (any of its users), "La placa <PLATE> ya la enviaste
  en el <P-number>.", and against the other lines of the user's own open
  pedido, "La placa <PLATE> ya está en otra línea de este pedido.". Never
  against other customers, other users' open pedidos or the staff `plates`
  table. Warnings never block a save.
- Of the paper form's header, the customer fills **only the payment
  method** (the point of sale's constant `PAYMENT_METHODS` of
  `app/shared/normalize.py`: `EFECTIVO`, `TRANSFERENCIA`, `CRÉDITO`,
  `OTROS`), asked for when sending. Everything else in the header (order
  number, delivery, tracking number, who dispatches and receives, payment
  date) is filled by INGSE in the point of sale.

### Sending

- **Enviar a INGSE** asks for confirmation ("Vas a enviar 11 placas.
  Después de enviarlo ya no puedes cambiarlo") and freezes the pedido. It
  gets a number (`P-0232`). The next plate added starts a new open pedido.

### History and tracking

- "Enviados": every sent pedido with its state:
  *Por revisar* → *Recibido · pedido 4123* → *En producción* → *Listo* →
  *Entregado* (with who received the plates and when; the delivery is
  signed on INGSE's tablet, see `MIGRATION_PLAN.md`, "Delivery
  signature"), or *Devuelto para corregir* with INGSE's comment.
- **Returned pedidos** are editable again (lines and payment method) and
  are resent with the same number. They are separate from the user's open
  pedido, so a returned pedido never mixes with plates added since.
- **No notifications** at first: the customer sees changes in the portal.
  A returned pedido is shown as a banner on the portal home.
- The states after *Recibido* come from the linked production order
  (`production_orders` and `production_order_events`), so the customer sees
  exactly what the production board shows.
- Search by plate across the customer's own pedidos.
- Implemented in the API (`GET /api/portal/pedidos`, see [`WEB.md`](WEB.md),
  "Portal endpoints"): each sent pedido carries a `state` with a stable code
  and its label: `pending_review` *Por revisar*, `returned` *Devuelto para
  corregir*, `received` *Recibido · pedido <n.º>*, `in_production` *En
  producción*, `ready` *Listo* and `delivered` *Entregado*. The production
  data is read through `app/orders/service.py::order_progress`; of a
  delivery only `received_by_name` and `delivered_at` reach the customer.

## INGSE side

- A new list, **Pedidos de clientes**, built like the declarations list:
  tabs *Por atender*, *Devueltos*, *Atendidos*, with a count in the
  sidebar. Point-of-sale staff and admins use it: a new permission
  `customer_pedidos.review`, seeded for `admin` and `point_of_sale` and
  assignable to any role.
- The detail shows the header data and the lines, each with the staff-side
  checks (plate already in another order, format), the photos of its ownership
  card, and the value estimated from the tariff.
- **Crear pedido** opens the point of sale prefilled with the lines and
  header, exactly as uploading a pedido PDF does today
  (`app.orders.drafts.draft_from_pedido`), carrying the portal pedido's id the way
  `declaration_id` is carried today. Saving the order sets the portal
  pedido's `production_order_id`: it becomes *Atendido*.
- **Devolver para corregir** asks what to fix; the pedido goes back to the
  customer as editable, and comes back to *Por atender* when resent.
- **One portal pedido always becomes one production order**, never split.
- Everything after that (prices, receipts, payment, production, Siigo) is
  the normal order flow; the portal adds no second path into production.

## Data model

The two pedido tables exist (migration `0022`; every column is in
[`DATABASE.md`](DATABASE.md)), and so does the photos table (migration `0029`). Migration `0023` added `users.customer_id`,
`users.must_change_password`, `account_tokens` (invitation and
password-reset hashes), `login_attempts`, the `customer` role and its
`portal.pedidos` permission.

| Table | Purpose | Key columns |
|---|---|---|
| `users` (existing) | `customer_id` (nullable FK). Null = staff, set = portal user | `customer_id`, `must_change_password` |
| `customer_pedidos` | One batch | `id`, `customer_id`, `created_by` (user), `status` (`open`, `submitted`, `returned`; *attended* = submitted with `production_order_id` set, as for declarations), `number`, `payment_method`, `submitted_at`, `submitted_by`, `returned_at`, `returned_by`, `return_note`, `attended_at`, `attended_by`, `production_order_id`, `created_at`, `updated_at` |
| `customer_pedido_lines` | Its lines | `id`, `customer_pedido_id`, `line_type` (`placa`/`rango`), `plate_type`, `plate_number`, `plate_to`, `quantity`, `city`, `added_at` |
| `customer_pedido_line_photos` | The ownership card photos of a line, one per side | `id`, `customer_pedido_line_id`, `side` (`front`/`back`), `file_name`, `uploaded_by`, `uploaded_at` |

A partial unique index enforces one `open` pedido per user (`created_by`). Line columns
match `ParsedLine` in `pdf_extract.py`, so the Excel import and the
point-of-sale prefill reuse the same shape.

Deleting or replacing the linked production order keeps the pedido: its
`production_order_id` becomes `NULL`, so it is *submitted* again and can be
attended by another order or returned, as for declarations. `attended_at` and
`attended_by` keep the last values. Portal users hold the system role
`customer` (`Cliente`), granted `portal.pedidos`.

## API (sketch)

- Customer, open pedido (implemented, `app/portal/api.py`; see
  [`WEB.md`](WEB.md), "Portal endpoints"): `GET /api/portal/cities`, `GET /api/portal/pedidos/open`,
  `POST /api/portal/pedidos/open/lines`,
  `PATCH|DELETE /api/portal/pedidos/open/lines/{id}`,
  `POST /api/portal/pedidos/open/import` (Excel), `POST /api/portal/pedidos/open/submit`.
- Customer, sent pedidos (implemented): `GET /api/portal/pedidos` (`?status=`,
  `?plate=`), `GET /api/portal/pedidos/{id}`.
- Staff (implemented, `app/portal/staff_api.py`; see [`WEB.md`](WEB.md),
  "Customer pedido staff endpoints"): `GET /api/customer-pedidos?status=`,
  `GET /api/customer-pedidos/{id}`, `PATCH /api/customer-pedidos/{id}`
  (`{"status": "returned", "return_note": "..."}`); `POST /api/order-drafts`
  with `customer_pedido_id` prefills the point of sale, and `POST /api/orders`
  with `customer_pedido_id` creates the order and attends the pedido in one
  transaction.
- Customer, returned pedidos (implemented): `PATCH /api/portal/pedidos/{id}`
  (payment method), `POST /api/portal/pedidos/{id}/lines`,
  `PATCH|DELETE /api/portal/pedidos/{id}/lines/{line_id}` and
  `POST /api/portal/pedidos/{id}/submit` (same number); 409
  `pedido_not_editable` unless the pedido is returned.
- Accounts (implemented): `GET /api/customers/{id}/users` (the list),
  `POST /api/customers/{id}/users` (direct creation) and
  `PATCH /api/customers/{id}/users/{user_id}` (`{"active": bool}`),
  `POST /api/customers/{id}/invitations`,
  `POST /api/customers/{id}/users/{user_id}/invitation` (send it again),
  `POST /api/auth/password-reset` and `POST /api/auth/password` (set the
  password from either kind of link).

## Security

- Every portal query filters by the `customer_id` in the access token,
  never by an id from the request; tests check that customer A gets `404`
  for customer B's pedidos.
- Portal tokens (with the `cid` claim) are rejected by every staff endpoint
  with 403 `portal_user`; portal endpoints use `@portal_required`.
- No cross-customer information leaks through duplicate checks (see above).
- The sent pedidos endpoints answer the same 404 for another customer's
  pedido, an unknown id and any open pedido. A delivered pedido shows only
  who received the plates and when: never the receiver's document, the
  signature or the staff user who delivered.
- Login limits (implemented): 15 failures in 15 minutes lock a username in
  the app (`app/auth/login_limit.py`, 429 `too_many_attempts`), and
  plates-proxy allows 10 login requests a minute per IP (burst 10).
- Line limit (implemented): a user may add 300 lines per hour, counted from
  `customer_pedido_lines.added_at` of the lines still stored in the pedidos
  they created; a line or an import past it answers 429 `too_many_lines` and
  adds nothing.
- Excel import limit (implemented): 5 MB, and only Excel content (400
  `file_too_large` / `invalid_file`); an import is all or nothing.
- Photos (implemented): JPG, PNG or WebP by content, 5 MB each, stored under a
  random name and served only through the authenticated endpoints: the
  customer's own (404 for anyone else's) and the staff one, which needs
  `customer_pedidos.review`.
- Duplicate warnings use only the customer's own data (see "Open pedido").
- Links (implemented): only the SHA-256 hash of the token is stored, and the
  token travels after the `#` of the URL, which browsers never send to a
  server, so no access log holds it. An unknown, used, expired or replaced
  link and an inactive user all get the same answer. `password-reset` always
  answers 204 and sends its email in the background, so it never tells
  whether an email has an account.
- Email limits (implemented): 30 invitations an hour per staff user (429
  `too_many_invitations`), 3 reset emails an hour per user (silently), and
  10 requests a minute per IP in plates-proxy for both public endpoints.
- Audit: who sent, returned and attended each pedido.

## Dependencies

JWT auth (phase 2), JSON API and front end (phases 3 and 4) from
[`MIGRATION_PLAN.md`](MIGRATION_PLAN.md). The ownership card photos go through
the uploads storage the declarations use (`app/shared/storage.py`). Planned
as phase 7. Siigo ([`SIIGO_INTEGRATION.md`](SIIGO_INTEGRATION.md)): nothing
portal-specific, and it comes after the portal (phase 8). *Crear pedido*
goes through the point of sale, so once Siigo is live the order gets the assigned number ("Recibido · pedido 4123" shows it), the automatic
transfer and the billing button like any other order. Showing the customer
their invoice (FV-3) in the portal is a later addition.

## Decisions

| Question | Decision |
|---|---|
| How accounts are created | Both: email invitation, or staff create the user directly |
| Open pedidos | One per user (not shared by the customer's users) |
| Who handles portal pedidos | Point of sale and admin (new permission `customer_pedidos.review`) |
| A pedido with problems | Returned to the customer to fix and resend (no partial acceptance) |
| Portal pedido → production orders | Always exactly one |
| Header fields the customer fills | Only the payment method |
| Notifications | None at first; the portal shows the state |
| Sent pedidos | Shared: every user of the customer sees all of the customer's sent pedidos (open pedidos stay personal) |
| Rejecting | No final reject: a pedido with problems is only returned to fix; one sent by mistake is returned and the customer removes its lines |
| Sending email | SMTP through INGSE's current mail hosting (a sender account such as `no-responder@ingse.co`) |

## Sending email

The portal sends very few emails: the invitation (once per user) and the
password reset. They go through **INGSE's existing mail hosting**, the same
one that serves the `@ingse.co` mailboxes today (its MX is `ingse.co` and
its SPF already authorizes the hosting's relay), from a dedicated account
such as `no-responder@ingse.co`.

- The code sends through plain SMTP (`smtplib`, TLS) behind a small
  `EmailSender` interface in `shared/`, configured by environment variables
  (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `MAIL_FROM`).
  Moving later to a dedicated service (Resend, Amazon SES) is a
  configuration change, since they also accept SMTP.
- Tests use a fake sender that records messages; nothing is sent in CI.
- Known limits, accepted given the volume: hosting send-rate limits and a
  higher chance of landing in spam. The invitation screen shows the link to
  staff too, so they can send it by WhatsApp if the email does not arrive.
- To check at deploy time: the VPS can reach the hosting's SMTP port (587
  or 465), and the account's credentials go in the `ENV_FILE_B64` secret.

The sender is `app/shared/email.py`, described in
[`DOMAINS.md`](DOMAINS.md), "`email.py` (sending email, `app/shared/email.py`)".
