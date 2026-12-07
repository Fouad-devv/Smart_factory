ALTER TABLE sensor ADD COLUMN lot_breach_starts jsonb NOT NULL DEFAULT '{}';
CREATE TABLE excursion_lot (
    excursion_id bigint REFERENCES excursion(id),
    lot_id bigint NOT NULL,
    PRIMARY KEY (excursion_id,lot_id)
);
-- V7 could qualify a shipment for ERP delivery only with a single manifest entry.
INSERT INTO excursion_lot(excursion_id,lot_id)
SELECT excursion_id,(exposure_cargo->0->>'lot_id')::bigint FROM shipment_monitor
WHERE excursion_id IS NOT NULL AND jsonb_array_length(exposure_cargo)=1;
INSERT INTO excursion_lot(excursion_id,lot_id)
SELECT e.id,(entry->>'lot_id')::bigint FROM pending_odoo_action a
JOIN excursion e ON e.id::text=a.payload->>'excursion_id'
CROSS JOIN LATERAL jsonb_array_elements(a.payload->'cargo') entry
WHERE a.action_type='SHIPMENT_EXPOSURE' ON CONFLICT DO NOTHING;
