-- The recipient's signature when a production order is delivered (issue
-- #140, docs/MIGRATION_PLAN.md, "Delivery signature"). One row per signed
-- delivery: who received it (name and optional document), the stored PNG
-- (signature_key, a random name in the uploads volume) and who delivered it.
-- Undoing the delivery voids the row (voided_at/voided_by) and keeps the
-- file; at most one non-voided row per order (the partial unique index).
-- ON DELETE RESTRICT: an order delivered with a signature can't be deleted.
-- See docs/DATABASE.md and app/production/repository.py.
--
-- Safe to re-run: CREATE TABLE/INDEX IF NOT EXISTS. Same end schema as
-- init.sql.

CREATE TABLE IF NOT EXISTS order_deliveries (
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
CREATE UNIQUE INDEX IF NOT EXISTS order_deliveries_active_order_idx
    ON order_deliveries (production_order_id) WHERE voided_at IS NULL;
