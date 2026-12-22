CREATE TABLE IF NOT EXISTS customer_aliases (
    name TEXT PRIMARY KEY,
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    created_at TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS customer_aliases_customer_id_idx ON customer_aliases (customer_id);

INSERT INTO customer_aliases (name, customer_id)
SELECT merged.old_value::jsonb ->> 'name', c.id
FROM data_normalization_changes merged
JOIN customers c ON c.id::text = merged.new_value
WHERE merged.table_name = 'customers' AND merged.column_name = 'merged_into'
ON CONFLICT (name) DO NOTHING;
