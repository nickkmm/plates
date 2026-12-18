# Per-screen routes to the Next.js front end

`plates-proxy` (`deploy/nginx/nginx.conf`) sends every path to Flask
(`plates-web`) except `/_next/`. A screen goes to Next (`plates-front`) only
once it has been migrated (`docs/MIGRATION_PLAN.md`, "Phase 3"), and this
folder is where that switch lives.

- One `<screen>.conf` file per migrated screen, holding the `location`
  blocks for its paths, each with `proxy_pass $front;`.
- The files are included inside the `server` block
  (`include /etc/nginx/routes/*.conf;`, before the default `location /`),
  so they can use the `$front` and `$web` variables.
- They must not set `proxy_set_header`: a `location` that sets one drops
  the headers set once at `server` level (`Host`, `X-Real-IP`,
  `X-Forwarded-For`, `X-Forwarded-Proto`), and the public form's anti-spam
  check needs `X-Real-IP`.
- Adding the file switches the screen to Next; removing it switches the
  screen back to Flask. It ships as a normal PR, and the `nginx` job in
  `.github/workflows/test.yml` runs `nginx -t` on it. The deploy restarts
  `plates-proxy` after `docker compose up`, so the new file takes effect
  on the next deploy (nginx reads its config only at start).

- `login.conf`, the first routed screen: it sends `/login` (exact match,
  query string included) to Next, and Flask no longer serves that path.
- `shell.conf`: it sends exactly `/` to Next, the home dashboard (*Inicio*)
  inside the app shell (Flask's `index` is no
  longer reached through the proxy).
- `customers.conf`, the first migrated domain screen (the phase-4 pilot): it
  sends `/customers` and everything under `/customers/` to Next, where
  `/customers/<id>` redirects to `/customers?customer=<id>`
  (`frontend/next.config.ts`). Flask no longer serves those paths.
- `prices.conf`: it sends exactly `/prices` to Next and answers the old
  Spanish URL `/precios` with a 301 to `/prices`. Flask no longer serves
  either path.
- `production.conf`: it sends exactly `/production` (the board) to Next and
  answers the old Spanish URLs with a 301: `/produccion` to `/production`
  and the old order detail `/produccion/<id>` to `/production?order=<id>`
  (the order panel). Nothing else under `/produccion/` is routed: the old
  declaration photo URLs reach Flask and answer 404.
- `declarations.conf`: it sends exactly `/declarations` (the review inbox)
  to Next and answers the old Spanish URLs with a 301: `/declaraciones` to
  `/declarations` and the old detail `/declaraciones/<id>` to
  `/declarations?declaration=<id>` (the open declaration). Nothing else
  under `/declaraciones/` is routed: the old file URLs reach Flask and
  answer 404, the `/api/declarations` downloads replace them.
- `cash-summary.conf`: it sends exactly `/cash-summary` to Next and answers
  the old Spanish URLs with a 301 that keeps the range: `/cuadre` to
  `/cash-summary?from=<desde>&to=<hasta>` and `/cuadre/pdf` to
  `/api/cash-summary/pdf?from=<desde>&to=<hasta>` (an absent `desde` or
  `hasta` arrives blank, which means today). Flask no longer serves either
  path.
- `inventory.conf`: it sends exactly `/inventory` to Next. Flask no longer
  serves `/inventory` or `/inventory/alistado`, and neither gets a redirect.
- `users.conf`: it sends exactly `/users` to Next and answers the old
  Spanish URLs with a 301: `/usuarios` to `/users`, `/usuarios/nuevo` to
  `/users?user=new` and `/usuarios/<id>` to `/users?user=<id>` (a regex
  location on digits only).
- `orders.conf`: it sends exactly `/orders` to Next and answers the old
  list `/records` with a 301 to `/orders` (the query string kept) and
  `/records/<id>` and the old edit page `/records/<id>/edit` with a 301 to
  `/orders?order=<id>` (one regex location on digits only), where the order
  is edited and deleted now. The old search by file `/records/search-pdf`
  answers a 301 to `/orders?lookup=1`, the *Buscar por archivo* panel.
- `duplicates.conf`: it sends exactly `/orders/duplicates` (the duplicates
  review) to Next and answers the old `/review` with a 301 to it. The old
  `POST /review/*` URLs get no redirect: they reach Flask and answer 404.
- `pos.conf`: it sends exactly `/orders/new` (the point of sale) to Next and
  answers the old capture page `/ingest` with a 301 to `/orders/new` (the
  query string kept, so `?declaration_id=<id>` still opens the prefilled
  form) and its upload page `/ingest/pdf` with a 301 to `/orders/new`.
  Flask no longer serves either path.
- `roles.conf`: it sends exactly `/users/roles` to Next and answers the old
  Spanish URLs with a 301: `/usuarios/roles` to `/users/roles`,
  `/usuarios/roles/nuevo` to `/users/roles?role=new` and
  `/usuarios/roles/<name>` to `/users/roles?role=<name>` (a regex location on
  letters, digits and `_`, which covers the seeded names and
  `custom_<hex>`). Flask no longer serves any of them.

- `public-declaration.conf`: it sends exactly `/declaracion` to Next, where
  `next.config.ts` rewrites it to the route `/declaration`. Flask no longer
  serves `/declaracion`; `/declaration` itself is not routed.

Every other path stays with Flask.

A screen with sub-paths needs two blocks, as `customers.conf` does:

```nginx
location = /customers {
    proxy_pass $front;
}

location /customers/ {
    proxy_pass $front;
}
```

`proxy_pass` takes the variable with no URI part, so the original request URI
reaches Next unchanged.

A screen whose old URL was Spanish keeps that URL working with a permanent
redirect in the same file, as `prices.conf` does:

```nginx
location = /precios {
    absolute_redirect off;
    return 301 /prices;
}
```

`absolute_redirect off` makes the `Location` header the bare path. Without
it nginx writes `http://<host>:8000/prices` from its own listen port, which
is wrong behind the edge proxy that serves the site over HTTPS.
