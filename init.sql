-- Schema for INGSE plate production tracking.
-- Runs automatically only on first initialization of an empty data volume.

CREATE TABLE production_orders (
    id SERIAL PRIMARY KEY,
    -- TEXT, not INTEGER: real order numbers are sometimes non-numeric (e.g. "NT 895").
    order_number TEXT NOT NULL,
    order_date DATE NOT NULL,
    requested_by TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT now()
);

-- Fase 1b: the 7 granular plate TYPES (normalize.PLATE_TYPES), now a real
-- lookup table instead of a text convention -- see docs/DATABASE.md rarezas.
-- Defined here, before `plates`, so plates.plate_type can reference it
-- directly.
CREATE TABLE plate_types (
    plate_type TEXT PRIMARY KEY
);

INSERT INTO plate_types (plate_type) VALUES
    ('MOTO PARTICULAR'),
    ('CARRO PARTICULAR'),
    ('MOTO CARRO PARTICULAR'),
    ('MOTO CARRO PÚBLICO'),
    ('CARRO PÚBLICO'),
    ('REMOLQUE'),
    ('ORNAMENTAL');

CREATE TABLE plates (
    id SERIAL PRIMARY KEY,
    order_id INTEGER REFERENCES production_orders(id),
    plate_type TEXT NOT NULL REFERENCES plate_types(plate_type),
    plate_number TEXT,              -- single plate, or the START of a range
    plate_to TEXT,                  -- END of a range (NULL for single plates / reposición)
    is_batch_replacement BOOLEAN DEFAULT false,
    is_voided BOOLEAN DEFAULT false,           -- order annulled: NOT consumed
    is_plate_annulled BOOLEAN DEFAULT false,   -- plate annulled but blank lost: IS consumed, just flagged
    quantity INTEGER NOT NULL DEFAULT 1,
    material TEXT,
    prepared_by TEXT,
    is_possible_duplicate BOOLEAN DEFAULT false,
    -- City is a property of the PLATE, not the order: one order can ship plates
    -- to several cities. Types other than CARRO PARTICULAR/PÚBLICO are implicitly
    -- COLOMBIA (see core.normalize._CITY_SPECIFIC_TYPES).
    city TEXT,
    created_at TIMESTAMP DEFAULT now()
);

CREATE TABLE inventory_categories (
    category TEXT PRIMARY KEY,
    initial_stock INTEGER DEFAULT 0,  -- "alistado" baseline when the DB started (fixed)
    prepared INTEGER DEFAULT 0,       -- sum of ongoing blank_preparations
    consumed INTEGER DEFAULT 0        -- sum of plates made (excl. order-annulled)
    -- available (initial_stock + prepared - consumed) is computed in the view.
);

-- Seeded with the 3 fixed materials (normalize.INVENTORY_CATEGORIES) from
-- birth -- Fase 1b: blank_preparations.category below is now a real FK to
-- this table, so the row must already exist the first time ALISTAMIENTO is
-- ever recorded, before db.recalc_inventory() gets a chance to create it.
INSERT INTO inventory_categories (category) VALUES
    ('CARRO PARTICULAR'),
    ('MOTO PARTICULAR'),
    ('PÚBLICO');

-- Blank-preparation ("alistamiento") events: blanks cut/prepared in advance,
-- and new material intake. Recorded in the ledger as ALISTAMIENTO rows. These
-- are NOT plates; they feed inventory_categories.prepared.
CREATE TABLE blank_preparations (
    id SERIAL PRIMARY KEY,
    prep_date DATE,
    category TEXT NOT NULL REFERENCES inventory_categories(category),
    quantity INTEGER NOT NULL DEFAULT 0,
    prepared_by TEXT,
    created_at TIMESTAMP DEFAULT now()
);

-- POS (point-of-sale) order capture -- added alongside production tracking.
-- See docs/DATABASE.md for the full column reference and the "rarezas" this
-- introduces (requested_by stays a denormalized copy of customers.name).

-- requested_by (the intermediary -- PTO.V, MUVA, etc.) and the sale "customer"
-- are the same entity: the name already tracked in production_orders becomes
-- a real client row with new attributes. name is the ONLY UNIQUE constraint
-- in this schema besides primary keys -- see docs/DATABASE.md for why.
-- Table/columns named in English from birth -- Fase 1 originally shipped
-- this as `clientes`/`nombre`/`tipo`/etc.; Fase 1c renamed it in production
-- (see app/migrations/0003_rename_to_english.sql).
CREATE TABLE customers (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,     -- canonical form: normalize.normalize_requested_by(valor)
    type TEXT,                     -- one of normalize.CUSTOMER_TYPES (TRÁNSITO/EMPRESA/GESTOR/CLIENTE)
    document_type TEXT,            -- one of normalize.DOCUMENT_TYPES
    document_number TEXT,          -- TEXT always: NIT carries check digits/dashes
    document_relation TEXT,        -- only meaningful when type = CLIENTE
    phone TEXT,
    email TEXT,
    address TEXT,                  -- only meaningful when type = GESTOR or CLIENTE
    neighborhood TEXT,             -- only meaningful when type = GESTOR or CLIENTE
    municipality TEXT,             -- only meaningful when type = GESTOR or CLIENTE
    created_at TIMESTAMP DEFAULT now(),
    parent_customer_id INTEGER REFERENCES customers(id)
);
CREATE INDEX customers_parent_customer_id_idx ON customers (parent_customer_id);

-- Roles and their permissions (see app/migrations/0015_roles_and_permissions.sql
-- and docs/DATABASE.md). name is the English identifier stored in
-- user_roles.role; label is the Spanish display name. `permissions` mirrors
-- the catalog in app/core/permissions.py (same codes, labels and order; see
-- app/migrations/0017_permissions.sql), and role_permissions.permission is a
-- FK to permissions(code): codes are validated in Python first and enforced
-- by the FK. Created before `users` and `user_roles` so user_roles.role can
-- reference roles(name) directly.
CREATE TABLE roles (
    name TEXT PRIMARY KEY,
    label TEXT NOT NULL UNIQUE,
    is_system BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMP DEFAULT now()
);

CREATE TABLE permissions (
    code TEXT PRIMARY KEY,
    label TEXT NOT NULL UNIQUE,
    sort_order INTEGER NOT NULL
);

INSERT INTO permissions (code, label, sort_order) VALUES
    ('orders.capture', 'Registrar y editar órdenes', 1),
    ('cash_summary.view', 'Ver el cuadre de caja', 2),
    ('declarations.review', 'Revisar declaraciones', 3),
    ('production.view', 'Ver el tablero de producción', 4),
    ('production.manage', 'Cambiar el estado de producción', 5),
    ('production.deliver', 'Marcar órdenes como entregadas', 6),
    ('records.view', 'Consultar registros', 7),
    ('records.delete', 'Eliminar órdenes', 8),
    ('duplicates.review', 'Revisar posibles duplicados', 9),
    ('inventory.manage', 'Gestionar inventario', 10),
    ('pricing.manage', 'Editar precios', 11),
    ('customers.manage', 'Gestionar clientes', 12),
    ('users.manage', 'Gestionar usuarios y roles', 13),
    ('portal.pedidos', 'Crear y enviar pedidos desde el portal', 14),
    ('customer_pedidos.review', 'Revisar pedidos de clientes', 15)
ON CONFLICT DO NOTHING;

CREATE TABLE role_permissions (
    role TEXT NOT NULL REFERENCES roles(name) ON DELETE CASCADE ON UPDATE CASCADE,
    permission TEXT NOT NULL CONSTRAINT role_permissions_permission_fkey
        REFERENCES permissions(code) ON DELETE CASCADE ON UPDATE CASCADE,
    PRIMARY KEY (role, permission)
);

INSERT INTO roles (name, label, is_system) VALUES
    ('admin', 'Administrador', true),
    ('point_of_sale', 'Punto de venta', true),
    ('production', 'Producción', true),
    ('customer', 'Cliente', true)
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role, permission) VALUES
    ('admin', 'orders.capture'),
    ('admin', 'cash_summary.view'),
    ('admin', 'declarations.review'),
    ('admin', 'production.view'),
    ('admin', 'production.manage'),
    ('admin', 'production.deliver'),
    ('admin', 'records.view'),
    ('admin', 'records.delete'),
    ('admin', 'duplicates.review'),
    ('admin', 'inventory.manage'),
    ('admin', 'pricing.manage'),
    ('admin', 'customers.manage'),
    ('admin', 'users.manage'),
    ('admin', 'customer_pedidos.review'),
    ('point_of_sale', 'orders.capture'),
    ('point_of_sale', 'cash_summary.view'),
    ('point_of_sale', 'declarations.review'),
    ('point_of_sale', 'records.view'),
    ('point_of_sale', 'production.view'),
    ('point_of_sale', 'production.deliver'),
    ('point_of_sale', 'customer_pedidos.review'),
    ('production', 'records.view'),
    ('production', 'production.view'),
    ('production', 'production.manage'),
    ('production', 'production.deliver'),
    ('customer', 'portal.pedidos')
ON CONFLICT DO NOTHING;

-- Real RBAC, replacing the AUTH_USERS/AUTH_ROLES env vars (see docs/WEB.md).
-- Table/columns named in English from birth -- Fase 1 originally shipped
-- this as `usuarios`/`rol`/`activo`; Fase 1c renamed it in production (see
-- app/migrations/0003_rename_to_english.sql). A user's roles live in
-- user_roles below, not on this table (see
-- app/migrations/0018_user_roles.sql). customer_id links a portal user to
-- its customer (NULL: staff); must_change_password blocks every protected
-- endpoint until the user changes the password (see
-- app/migrations/0023_portal_accounts.sql).
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,   -- same werkzeug format as AUTH_USERS today
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT now(),
    customer_id INTEGER REFERENCES customers(id),
    must_change_password BOOLEAN NOT NULL DEFAULT false
);
CREATE INDEX users_customer_id_idx ON users (customer_id);

-- A user holds several roles, one row each (see
-- app/migrations/0018_user_roles.sql and docs/DATABASE.md). Their
-- permissions are the union of those roles' role_permissions. role has no
-- ON DELETE: a role any user still holds can't be deleted. assigned_by is
-- NULL for rows backfilled from the old users.role column.
CREATE TABLE user_roles (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL REFERENCES roles(name) ON UPDATE CASCADE,
    assigned_at TIMESTAMP NOT NULL DEFAULT now(),
    assigned_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    PRIMARY KEY (user_id, role)
);
CREATE INDEX user_roles_role_idx ON user_roles (role);

-- Opaque refresh tokens of the JWT authentication, stored only as their
-- SHA-256 hash (see app/migrations/0019_refresh_tokens.sql and
-- docs/DATABASE.md). A rotation keeps the family_id; reusing a revoked token
-- revokes its whole family.
CREATE TABLE refresh_tokens (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    family_id UUID NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    revoked_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX refresh_tokens_user_id_idx ON refresh_tokens (user_id);
CREATE INDEX refresh_tokens_family_id_idx ON refresh_tokens (family_id);

-- Invitation and password-reset tokens of the portal accounts, stored only as
-- their SHA-256 hash; kind (invitation / password_reset) is validated in
-- Python (see app/migrations/0023_portal_accounts.sql and docs/DATABASE.md).
CREATE TABLE account_tokens (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMP NOT NULL,
    used_at TIMESTAMP,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX account_tokens_user_id_idx ON account_tokens (user_id);

-- Every login attempt, for the per-username limit of
-- app/auth/login_limit.py (see app/migrations/0023_portal_accounts.sql).
CREATE TABLE login_attempts (
    id SERIAL PRIMARY KEY,
    username TEXT NOT NULL,
    ip TEXT,
    succeeded BOOLEAN NOT NULL,
    attempted_at TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX login_attempts_username_attempted_at_idx ON login_attempts (username, attempted_at);
CREATE INDEX login_attempts_ip_attempted_at_idx ON login_attempts (ip, attempted_at);

-- Colombian "tarjeta de propiedad", identified by its "licencia de tránsito"
-- (see app/migrations/0006_ownership_cards.sql and docs/DATABASE.md). Three
-- independent constraints, no composite key: the FK (one customer may own
-- several cards), UNIQUE(transit_license) and UNIQUE(plate_number).
CREATE TABLE ownership_cards (
    id SERIAL PRIMARY KEY,
    customer_id INTEGER NOT NULL REFERENCES customers(id),
    transit_license TEXT NOT NULL UNIQUE,   -- identifier: stripped + uppercased
    plate_number TEXT NOT NULL UNIQUE,      -- normalize.clean_plate form
    engine_number TEXT,
    chassis_number TEXT,
    vehicle_type TEXT,                      -- one of normalize.PLATE_TYPES (validated in code)
    registered_in TEXT,                     -- "matriculado en"
    vehicle_brand TEXT,
    created_at TIMESTAMP DEFAULT now()
);
CREATE INDEX ownership_cards_customer_id_idx ON ownership_cards (customer_id);

-- Sworn declarations submitted through the public form (see
-- app/migrations/0007_declarations.sql, 0009_declaration_cards.sql, 0010 and
-- docs/DATABASE.md). ONE declarant (who signs once) and many ownership cards
-- (declaration_cards below). While pending_review, gestor_id and the cards'
-- customer_id / ownership_card_id are NULL and submitted_data is the only copy.
CREATE TABLE declarations (
    id SERIAL PRIMARY KEY,
    created_at TIMESTAMP DEFAULT now(),
    acting_as TEXT NOT NULL,                -- normalize.ACTING_AS (PROPIETARIO / POSEEDOR / GESTOR)
    gestor_id INTEGER REFERENCES customers(id),              -- the declarant when acting_as is GESTOR; NULL otherwise or while pending
    status TEXT NOT NULL,                   -- pending_review / approved / rejected
    review_flags TEXT[] NOT NULL DEFAULT '{}',   -- union of the cards' flags
    reviewed_by INTEGER REFERENCES users(id),
    reviewed_at TIMESTAMP,
    review_note TEXT,
    submitted_data JSONB NOT NULL,          -- exact copy of what was declared (legal evidence)
    notarized_pdf_path TEXT,
    submitter_ip TEXT,
    user_agent TEXT,
    accepted_terms_at TIMESTAMP,
    declarant_signature_path TEXT,
    production_order_id INTEGER REFERENCES production_orders(id) ON DELETE SET NULL,  -- the order that attended it (0010); NULL = not attended yet
    notarized_received_at TIMESTAMP,        -- 0011: staff got the notarized copy back (PÉRDIDA declarations); NULL = not yet
    notarized_received_by INTEGER REFERENCES users(id),
    declarant_id_front_path TEXT,           -- 0012: cédula photos of the declarant (stored names); NULL on older declarations
    declarant_id_back_path TEXT,
    accepted_data_policy_at TIMESTAMP,      -- 0013: when the declarant accepted the personal-data authorization (Ley 1581); NULL on older declarations
    accepts_marketing BOOLEAN               -- 0013: TRUE = SÍ, FALSE = NO to commercial information; NULL on older declarations
);
CREATE INDEX declarations_production_order_id_idx ON declarations (production_order_id);
CREATE INDEX declarations_status_idx ON declarations (status);
CREATE INDEX declarations_submitter_ip_created_at_idx ON declarations (submitter_ip, created_at);

-- One row per ownership card of a declaration (see docs/DATABASE.md).
CREATE TABLE declaration_cards (
    id SERIAL PRIMARY KEY,
    declaration_id INTEGER NOT NULL REFERENCES declarations(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,              -- 0-based order inside the declaration
    reason TEXT NOT NULL,                   -- normalize.DECLARATION_REASONS (DETERIORO / PÉRDIDA)
    plate_quantity INTEGER NOT NULL,        -- 1..normalize.max_plates_per_card(vehicle_type)
    plate_number TEXT NOT NULL,
    transit_license TEXT NOT NULL,
    engine_number TEXT,
    chassis_number TEXT,
    vehicle_type TEXT,                      -- one of normalize.PLATE_TYPES
    registered_in TEXT,
    vehicle_brand TEXT,
    owner_relation TEXT,                    -- DUEÑO / POSEEDOR (normalize.DOCUMENT_RELATIONS)
    owner_data JSONB NOT NULL,              -- the card owner's person data (a copy of the declarant when not a gestor)
    customer_id INTEGER REFERENCES customers(id),            -- the card's owner (CLIENTE); NULL while pending
    ownership_card_id INTEGER REFERENCES ownership_cards(id),   -- NULL while pending
    review_flags TEXT[] NOT NULL DEFAULT '{}',
    card_front_path TEXT,                   -- 0012: photos of the ownership card (stored names); NULL on older declarations
    card_back_path TEXT,
    used_plates_photo_path TEXT,            -- 0014: photo of the used plates (stored name); NULL on older declarations
    UNIQUE (declaration_id, position)
);
-- UNIQUE (declaration_id, position) already indexes declaration_id lookups.
CREATE INDEX declaration_cards_ownership_card_id_idx ON declaration_cards (ownership_card_id);
CREATE INDEX declaration_cards_customer_id_idx ON declaration_cards (customer_id);

-- Suggested/default unit price per plate TYPE (the 7 normalize.PLATE_TYPES
-- values, NEVER the 3 inventory_categories materials -- see docs/DATABASE.md).
-- Starts empty on purpose: /precios shows one row per PLATE_TYPES entry
-- (read from the Python constant), marking the ones with no row yet as
-- "sin tarifa" instead of depending on seeded data.
CREATE TABLE plate_type_prices (
    plate_type TEXT PRIMARY KEY REFERENCES plate_types(plate_type),
    unit_price NUMERIC(12,2) NOT NULL,
    updated_at TIMESTAMP DEFAULT now(),
    updated_by TEXT
);

-- Bookkeeping for app/schema_migrate.py (python -m app.schema_migrate), which
-- applies app/migrations/*.sql to an already-initialized database. Included
-- here so a fresh database ends up with the exact same schema as an old one
-- that had the migrations applied.
CREATE TABLE schema_migrations (
    version TEXT PRIMARY KEY,
    applied_at TIMESTAMP DEFAULT now()
);

-- init.sql already contains the schema of every app/migrations/*.sql file,
-- so they are recorded as applied here and the runner never replays them on
-- a fresh database. Replaying them would fail: 0004 and 0015 read and write
-- users.role, which no longer exists. Every new migration must add its row
-- here too. The Python backfill versions (0002_backfill_clientes,
-- 0003_backfill_usuarios) are deliberately not listed, so backfill_users
-- still runs on a fresh database.
INSERT INTO schema_migrations (version) VALUES
    ('0001_pos_fields.sql'),
    ('0002_reference_integrity.sql'),
    ('0003_rename_to_english.sql'),
    ('0004_translate_role_values_to_english.sql'),
    ('0005_customer_types_and_person_fields.sql'),
    ('0006_ownership_cards.sql'),
    ('0007_declarations.sql'),
    ('0008_plates_ownership_card_id.sql'),
    ('0009_declaration_cards.sql'),
    ('0010_declarations_production_order.sql'),
    ('0011_declarations_notarized_received.sql'),
    ('0012_declaration_photos.sql'),
    ('0013_declaration_data_policy.sql'),
    ('0014_declaration_used_plates_photo.sql'),
    ('0015_roles_and_permissions.sql'),
    ('0016_production_status.sql'),
    ('0017_permissions.sql'),
    ('0018_user_roles.sql'),
    ('0019_refresh_tokens.sql'),
    ('0020_fill_customer_document_type.sql'),
    ('0021_order_deliveries.sql'),
    ('0022_customer_pedidos.sql'),
    ('0023_portal_accounts.sql'),
    ('0024_data_normalization_changes.sql'),
    ('0025_single_order_number.sql'),
    ('0026_customer_aliases.sql'),
    ('0027_customer_parent.sql'),
    ('0028_review_cases.sql'),
    ('0029_customer_pedido_photos.sql'),
    ('0030_order_number_counter.sql');

-- New production_orders columns for the full sale order (POS), all nullable
-- and additive -- no CHECK constraints, consistent with the rest of this
-- schema. customer_id is nullable: not every historical requested_by value
-- backfills to a clean client (see app/schema_migrate.py). Named in English
-- from birth -- Fase 1 originally shipped these as `comprobante_tipo`,
-- `comprobante_numero`, `cliente_id`, `forma_pago`, `guia_numero`,
-- `pedido_numero`, `fecha_entrega`, `fecha_transferencia_pago`,
-- `responsable_despacho`, `nombre_recibe`, `observaciones`, `creado_por`;
-- Fase 1c renamed them in production (see
-- app/migrations/0003_rename_to_english.sql).
ALTER TABLE production_orders ADD COLUMN receipt_type TEXT;
ALTER TABLE production_orders ADD COLUMN receipt_number TEXT;
ALTER TABLE production_orders ADD COLUMN customer_id INTEGER REFERENCES customers(id);
ALTER TABLE production_orders ADD COLUMN payment_method TEXT;
ALTER TABLE production_orders ADD COLUMN tracking_number TEXT;
ALTER TABLE production_orders ADD COLUMN client_order_number TEXT;
ALTER TABLE production_orders ADD COLUMN delivery_date DATE;
ALTER TABLE production_orders ADD COLUMN payment_date DATE;
ALTER TABLE production_orders ADD COLUMN dispatched_by TEXT;
ALTER TABLE production_orders ADD COLUMN received_by TEXT;
ALTER TABLE production_orders ADD COLUMN notes TEXT;
ALTER TABLE production_orders ADD COLUMN created_by INTEGER REFERENCES users(id);

-- New plates columns: per-vehicle/per-line data (reason/vehicle_brand) and
-- the price snapshot taken at insert/edit time (see docs/DATABASE.md).
-- reason/vehicle_brand named in English from birth -- Fase 1 originally
-- shipped these as `motivo`/`marca_vehiculo`; Fase 1c renamed them in
-- production (see app/migrations/0003_rename_to_english.sql).
ALTER TABLE plates ADD COLUMN unit_price NUMERIC(12,2);
ALTER TABLE plates ADD COLUMN reason TEXT;         -- DETERIORO / PÉRDIDA / OTROS
ALTER TABLE plates ADD COLUMN vehicle_brand TEXT;

-- Formal link fabricated plate -> its ownership card (see docs/DATABASE.md and
-- app/migrations/0008_plates_ownership_card_id.sql). Added here, after
-- ownership_cards exists, because `plates` is created before it. NULL for
-- ranges, voided/annulled/replacement plates, EMPRESA/TRÁNSITO orders and
-- every plate without a matching card.
ALTER TABLE plates ADD COLUMN ownership_card_id INTEGER REFERENCES ownership_cards(id);

-- First index in this schema besides primary keys / the customers.name
-- UNIQUE: /cuadre introduces the first real aggregate JOIN over all of
-- plates, joined on order_id.
CREATE INDEX plates_order_id_idx ON plates(order_id);
CREATE INDEX plates_ownership_card_id_idx ON plates(ownership_card_id);

-- Production status of every order and its history (see
-- app/migrations/0016_production_status.sql and docs/DATABASE.md). Added here,
-- after `users` exists, because production_order_events.user_id references it.
-- Values are English identifiers (pending / in_progress / ready / delivered);
-- the Spanish labels belong to the web layer.
ALTER TABLE production_orders ADD COLUMN production_status TEXT NOT NULL DEFAULT 'pending';
CREATE INDEX production_orders_production_status_idx ON production_orders (production_status);

CREATE TABLE production_order_events (
    id SERIAL PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
    from_status TEXT NOT NULL,
    to_status TEXT NOT NULL,
    user_id INTEGER REFERENCES users(id),   -- who moved it; NULL when unknown
    created_at TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX production_order_events_order_id_idx ON production_order_events (order_id);

-- The recipient's signature of each signed delivery (see
-- app/migrations/0021_order_deliveries.sql and docs/DATABASE.md). Undoing the
-- delivery voids the row and keeps the file; at most one non-voided row per
-- order. RESTRICT: an order with a delivery row can't be deleted.
CREATE TABLE order_deliveries (
    id SERIAL PRIMARY KEY,
    production_order_id INTEGER NOT NULL REFERENCES production_orders(id) ON DELETE RESTRICT,
    received_by_name TEXT NOT NULL,
    received_by_document TEXT,
    signature_key TEXT NOT NULL,
    delivered_by INTEGER REFERENCES users(id),
    delivered_at TIMESTAMP NOT NULL DEFAULT now(),
    voided_at TIMESTAMP,
    voided_by INTEGER REFERENCES users(id)
);
CREATE UNIQUE INDEX order_deliveries_active_order_idx
    ON order_deliveries (production_order_id) WHERE voided_at IS NULL;

-- The pedidos the customers build and send from the portal, and their lines
-- (see app/migrations/0022_customer_pedidos.sql, docs/DATABASE.md and
-- docs/CUSTOMER_PORTAL.md). At most one open pedido per user (the partial
-- unique index). "Attended" is not a status: it is a submitted pedido with a
-- production order, so deleting the order (SET NULL) makes it submitted again.
CREATE TABLE customer_pedidos (
    id SERIAL PRIMARY KEY,
    customer_id INTEGER NOT NULL REFERENCES customers(id),
    created_by INTEGER NOT NULL REFERENCES users(id),
    status TEXT NOT NULL,                   -- open / submitted / returned
    number TEXT UNIQUE,                     -- P-0001, given by the first submit
    payment_method TEXT,
    submitted_at TIMESTAMP,
    submitted_by INTEGER REFERENCES users(id),
    returned_at TIMESTAMP,
    returned_by INTEGER REFERENCES users(id),
    return_note TEXT,
    attended_at TIMESTAMP,
    attended_by INTEGER REFERENCES users(id),
    production_order_id INTEGER UNIQUE REFERENCES production_orders(id) ON DELETE SET NULL,
    created_at TIMESTAMP NOT NULL DEFAULT now(),
    updated_at TIMESTAMP NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX customer_pedidos_open_user_idx
    ON customer_pedidos (created_by) WHERE status = 'open';
CREATE INDEX customer_pedidos_customer_id_idx ON customer_pedidos (customer_id);
CREATE SEQUENCE customer_pedido_number_seq OWNED BY customer_pedidos.number;

CREATE TABLE customer_pedido_lines (
    id SERIAL PRIMARY KEY,
    customer_pedido_id INTEGER NOT NULL REFERENCES customer_pedidos(id) ON DELETE CASCADE,
    line_type TEXT NOT NULL,                -- placa / rango
    plate_type TEXT NOT NULL,               -- no FK: '' when the document marked none
    plate_number TEXT,
    plate_to TEXT,
    quantity INTEGER NOT NULL DEFAULT 1,
    city TEXT,
    added_at TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX customer_pedido_lines_customer_pedido_id_idx
    ON customer_pedido_lines (customer_pedido_id);

CREATE TABLE customer_pedido_line_photos (
    id SERIAL PRIMARY KEY,
    customer_pedido_line_id INTEGER NOT NULL REFERENCES customer_pedido_lines(id) ON DELETE CASCADE,
    side TEXT NOT NULL,
    file_name TEXT NOT NULL,
    uploaded_by INTEGER REFERENCES users(id),
    uploaded_at TIMESTAMP NOT NULL DEFAULT now(),
    UNIQUE (customer_pedido_line_id, side)
);

CREATE TABLE data_normalization_changes (
    id SERIAL PRIMARY KEY,
    table_name TEXT NOT NULL,
    row_id INTEGER NOT NULL,
    column_name TEXT NOT NULL,
    old_value TEXT,
    new_value TEXT,
    changed_at TIMESTAMP NOT NULL DEFAULT now(),
    changed_by INTEGER REFERENCES users(id)
);

CREATE TABLE review_decisions (
    case_key TEXT PRIMARY KEY,
    fingerprint TEXT NOT NULL,
    decision TEXT NOT NULL,
    decided_by INTEGER REFERENCES users(id),
    decided_at TIMESTAMP NOT NULL DEFAULT now()
);

CREATE TABLE review_hints (
    case_key TEXT PRIMARY KEY,
    hint TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT now()
);

CREATE TABLE order_number_counter (
    id BOOLEAN PRIMARY KEY DEFAULT true CHECK (id),
    last_number INTEGER NOT NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT now()
);

CREATE TABLE customer_aliases (
    name TEXT PRIMARY KEY,
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    created_at TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX customer_aliases_customer_id_idx ON customer_aliases (customer_id);
