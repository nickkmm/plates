WITH doubled AS (
    SELECT id, order_number, notes,
           substring(order_number FROM '^\s*(\d{1,6})\s*[-/]') AS first_number,
           substring(order_number FROM '[-/]\s*(\d{1,6})\s*/?\s*$') AS second_number
    FROM production_orders
    WHERE order_number ~ '^\s*\d{1,6}\s*[-/]\s*\d{1,6}\s*/?\s*$'
), logged AS (
    INSERT INTO data_normalization_changes (table_name, row_id, column_name, old_value, new_value)
    SELECT 'production_orders', id, 'order_number', order_number, first_number FROM doubled
)
UPDATE production_orders o
SET order_number = d.first_number,
    notes = concat_ws(E'\n', NULLIF(d.notes, ''), 'También usó el N.º de pedido ' || d.second_number || '.')
FROM doubled d
WHERE o.id = d.id;
