ALTER TABLE alert ADD COLUMN IF NOT EXISTS unit_code   VARCHAR(50);
ALTER TABLE alert ADD COLUMN IF NOT EXISTS action_taken TEXT;

-- Back-fill unit_code from cold_unit for existing rows
UPDATE alert a
SET    unit_code = u.unit_code
FROM   cold_unit u
WHERE  a.unit_id = u.id
AND    a.unit_code IS NULL;
