ALTER TABLE customers ADD COLUMN IF NOT EXISTS parent_customer_id INTEGER REFERENCES customers(id);
CREATE INDEX IF NOT EXISTS customers_parent_customer_id_idx ON customers (parent_customer_id);
