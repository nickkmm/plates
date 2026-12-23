ALTER TABLE data_normalization_changes ADD COLUMN IF NOT EXISTS changed_by INTEGER REFERENCES users(id);

CREATE TABLE IF NOT EXISTS review_decisions (
    case_key TEXT PRIMARY KEY,
    fingerprint TEXT NOT NULL,
    decision TEXT NOT NULL,
    decided_by INTEGER REFERENCES users(id),
    decided_at TIMESTAMP NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS review_hints (
    case_key TEXT PRIMARY KEY,
    hint TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT now()
);
