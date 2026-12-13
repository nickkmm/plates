-- Fill customers.document_type for the customers that have a document number
-- but no document type, so every stored number has its type (the customer
-- edit and POST /ingest now refuse a number without a type).
--
--   * Only rows whose document_type is NULL or blank AND whose
--     document_number is not blank are touched; document_number and every
--     other column stay as they are.
--   * The type comes from the number's format once dots and whitespace are
--     removed: a check digit after a dash (900123456-7) or 9 digits starting
--     with 8 or 9 (900123456) is a 'NIT'; anything else is a 'CÉDULA'.
--     Spelled exactly as normalize.DOCUMENT_TYPES.
--   * A type with no number is left alone (the owner wants those kept).
--
-- Applied to an ALREADY-INITIALIZED database by app/schema_migrate.py, same
-- as 0005. Naturally idempotent: a filled row no longer matches the WHERE,
-- so the second run updates zero rows.

UPDATE customers SET document_type = 'NIT'
WHERE (document_type IS NULL OR btrim(document_type) = '')
  AND btrim(coalesce(document_number, '')) <> ''
  AND (regexp_replace(document_number, '[.[:space:]]', '', 'g') ~ '^[0-9]+-[0-9]$'
       OR regexp_replace(document_number, '[.[:space:]]', '', 'g') ~ '^[89][0-9]{8}$');

UPDATE customers SET document_type = 'CÉDULA'
WHERE (document_type IS NULL OR btrim(document_type) = '')
  AND btrim(coalesce(document_number, '')) <> '';
