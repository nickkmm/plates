CREATE TABLE IF NOT EXISTS customer_pedido_line_photos (
    id SERIAL PRIMARY KEY,
    customer_pedido_line_id INTEGER NOT NULL REFERENCES customer_pedido_lines(id) ON DELETE CASCADE,
    side TEXT NOT NULL,
    file_name TEXT NOT NULL,
    uploaded_by INTEGER REFERENCES users(id),
    uploaded_at TIMESTAMP NOT NULL DEFAULT now(),
    UNIQUE (customer_pedido_line_id, side)
);
