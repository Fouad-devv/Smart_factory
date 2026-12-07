-- Keep the truck's existing primary key and reading history.
UPDATE cold_unit SET unit_code='T-03', name='Camion T-03', target_temp=5
WHERE unit_code='UNIT-007' AND unit_type='vehicle';
UPDATE reporting.dim_unit d SET unit_code=c.unit_code, name=c.name, target_temp=c.target_temp
FROM cold_unit c WHERE d.unit_id=c.id AND c.unit_code='T-03';

CREATE TABLE shipment_monitor (
    unit_id bigint PRIMARY KEY REFERENCES cold_unit(id),
    cargo jsonb NOT NULL DEFAULT '[]',
    exposure_cargo jsonb,
    last_ts timestamptz,
    outside_since timestamptz,
    peak double precision,
    trough double precision,
    compressor_fault boolean NOT NULL DEFAULT false,
    predictive_alert boolean NOT NULL DEFAULT false,
    excursion_id bigint REFERENCES excursion(id)
);
ALTER TABLE prediction ADD COLUMN breach_probability double precision;
ALTER TABLE prediction ADD COLUMN eta_breach timestamptz;
ALTER TABLE push_token ADD COLUMN quality_manager boolean NOT NULL DEFAULT false;
ALTER TABLE push_token ADD COLUMN assigned_units text[] NOT NULL DEFAULT '{}';
CREATE TABLE alert_delivery (
    alert_id bigint REFERENCES alert(id),
    token_id bigint REFERENCES push_token(id),
    delivered boolean NOT NULL DEFAULT false,
    PRIMARY KEY(alert_id, token_id)
);

