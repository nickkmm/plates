CREATE TABLE IF NOT EXISTS order_number_counter (
    id BOOLEAN PRIMARY KEY DEFAULT true CHECK (id),
    last_number INTEGER NOT NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT now()
);
