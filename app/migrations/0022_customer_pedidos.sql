-- The pedidos the customers build and send from the portal, and their lines
-- (issue #174, docs/CUSTOMER_PORTAL.md). At most one open pedido per user
-- (the partial unique index) and one pedido per production order.
-- "Attended" is not a status: it is a submitted pedido with a production
-- order. ON DELETE SET NULL: deleting or replacing that order makes the
-- pedido submitted again, like a declaration (0010). Also adds the
-- customer_pedidos.review permission, for admin and point_of_sale.
-- See docs/DATABASE.md and app/portal/repository.py.
--
-- Safe to re-run: CREATE ... IF NOT EXISTS and INSERT ... ON CONFLICT DO
-- NOTHING. Same end schema as init.sql.

CREATE TABLE IF NOT EXISTS customer_pedidos (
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
CREATE UNIQUE INDEX IF NOT EXISTS customer_pedidos_open_user_idx
    ON customer_pedidos (created_by) WHERE status = 'open';
CREATE INDEX IF NOT EXISTS customer_pedidos_customer_id_idx ON customer_pedidos (customer_id);
CREATE SEQUENCE IF NOT EXISTS customer_pedido_number_seq OWNED BY customer_pedidos.number;

CREATE TABLE IF NOT EXISTS customer_pedido_lines (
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
CREATE INDEX IF NOT EXISTS customer_pedido_lines_customer_pedido_id_idx
    ON customer_pedido_lines (customer_pedido_id);

INSERT INTO permissions (code, label, sort_order) VALUES
    ('customer_pedidos.review', 'Revisar pedidos de clientes', 15)
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role, permission) VALUES
    ('admin', 'customer_pedidos.review'),
    ('point_of_sale', 'customer_pedidos.review')
ON CONFLICT DO NOTHING;
