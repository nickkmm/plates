-- The account base of the customer portal (issue #171,
-- docs/CUSTOMER_PORTAL.md). users.customer_id links a portal user to its
-- customer (null: staff); users.must_change_password makes every protected
-- endpoint refuse the user until PUT /api/auth/me/password succeeds.
-- account_tokens holds the hashes of invitation and password-reset tokens
-- (kind is validated in Python, not by a CHECK). login_attempts records every
-- login attempt, for the per-username limit of app/auth/login_limit.py. Also
-- adds the customer role and the portal.pedidos permission, granted to it.
-- See docs/DATABASE.md.
--
-- Safe to re-run: ADD COLUMN / CREATE ... IF NOT EXISTS and INSERT ... ON
-- CONFLICT DO NOTHING. Same end schema as init.sql.

ALTER TABLE users ADD COLUMN IF NOT EXISTS customer_id INTEGER REFERENCES customers(id);
ALTER TABLE users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS users_customer_id_idx ON users (customer_id);

CREATE TABLE IF NOT EXISTS account_tokens (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,                     -- invitation / password_reset
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMP NOT NULL,
    used_at TIMESTAMP,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS account_tokens_user_id_idx ON account_tokens (user_id);

CREATE TABLE IF NOT EXISTS login_attempts (
    id SERIAL PRIMARY KEY,
    username TEXT NOT NULL,
    ip TEXT,
    succeeded BOOLEAN NOT NULL,
    attempted_at TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS login_attempts_username_attempted_at_idx ON login_attempts (username, attempted_at);
CREATE INDEX IF NOT EXISTS login_attempts_ip_attempted_at_idx ON login_attempts (ip, attempted_at);

INSERT INTO roles (name, label, is_system) VALUES
    ('customer', 'Cliente', true)
ON CONFLICT DO NOTHING;

INSERT INTO permissions (code, label, sort_order) VALUES
    ('portal.pedidos', 'Crear y enviar pedidos desde el portal', 14)
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role, permission) VALUES
    ('customer', 'portal.pedidos')
ON CONFLICT DO NOTHING;
