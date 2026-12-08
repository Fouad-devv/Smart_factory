-- Standardize cold_unit codes to the canonical set agreed with Odoo.
-- Old → New:  UNIT-003 → FZ-01, UNIT-004 → PT-01, UNIT-005 → CF-C, UNIT-006 → FZ-02
-- CF-A, CF-B, T-03 are already canonical — no change needed.

UPDATE cold_unit SET unit_code = 'FZ-01' WHERE unit_code = 'UNIT-003';
UPDATE cold_unit SET unit_code = 'PT-01' WHERE unit_code = 'UNIT-004';
UPDATE cold_unit SET unit_code = 'CF-C'  WHERE unit_code = 'UNIT-005';
UPDATE cold_unit SET unit_code = 'FZ-02' WHERE unit_code = 'UNIT-006';

-- Columns for Odoo cross-reference IDs (populated by seed script after seeding).
ALTER TABLE cold_unit
    ADD COLUMN IF NOT EXISTS odoo_location_id  BIGINT,
    ADD COLUMN IF NOT EXISTS odoo_equipment_id BIGINT,
    ADD COLUMN IF NOT EXISTS odoo_vehicle_id   BIGINT;
