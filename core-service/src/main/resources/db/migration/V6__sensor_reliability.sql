ALTER TABLE cold_unit ADD COLUMN profile_min double precision;
ALTER TABLE cold_unit ADD COLUMN profile_max double precision;
ALTER TABLE cold_unit ADD COLUMN tolerance_minutes integer NOT NULL DEFAULT 0 CHECK (tolerance_minutes >= 0);

UPDATE cold_unit SET unit_code=CASE unit_code WHEN 'UNIT-001' THEN 'CF-A' ELSE 'CF-B' END,
    target_temp=5, profile_min=2, profile_max=8, tolerance_minutes=15
WHERE unit_code IN ('UNIT-001','UNIT-002');
UPDATE reporting.dim_unit d SET unit_code=u.unit_code, target_temp=u.target_temp
FROM cold_unit u WHERE u.id=d.unit_id AND u.unit_code IN ('CF-A','CF-B');
INSERT INTO sensor(sensor_code, sensor_type, unit_id)
SELECT 'SEN-' || unit_code || '-2','TEMPERATURE_HUMIDITY',id FROM cold_unit WHERE unit_code IN ('CF-A','CF-B');

ALTER TABLE sensor
    ADD COLUMN calibration_offset double precision NOT NULL DEFAULT 0,
    ADD COLUMN health varchar(12) NOT NULL DEFAULT 'UNKNOWN',
    ADD COLUMN received_at timestamptz NOT NULL DEFAULT now(),
    ADD COLUMN last_event timestamptz,
    ADD COLUMN accepted_at timestamptz,
    ADD COLUMN last_temp double precision,
    ADD COLUMN last_humidity double precision,
    ADD COLUMN candidate_temp double precision,
    ADD COLUMN outside_since timestamptz,
    ADD COLUMN outside_min double precision,
    ADD COLUMN outside_max double precision;
ALTER TABLE alert ADD COLUMN sensor_id bigint REFERENCES sensor(id);

-- Adopt an existing active excursion and preserve its ID on upgrade.
INSERT INTO shipment_monitor(unit_id,excursion_id,outside_since,peak,trough)
SELECT DISTINCT ON (unit_id) unit_id,id,start_ts,max_temp,min_temp FROM excursion
WHERE status IN ('open','acknowledged') AND end_ts IS NULL ORDER BY unit_id,start_ts DESC,id DESC
ON CONFLICT(unit_id) DO UPDATE SET excursion_id=excluded.excursion_id,
    outside_since=excluded.outside_since,peak=excluded.peak,trough=excluded.trough
WHERE shipment_monitor.excursion_id IS NULL;

-- Seed the freshness baseline from the most recent historical observation per sensor.
WITH previous AS (
    SELECT s.id,r.ts,r.temperature,r.humidity FROM sensor s CROSS JOIN LATERAL
    (SELECT ts,temperature,humidity FROM reading WHERE sensor_id=s.id ORDER BY ts DESC LIMIT 1) r
)
UPDATE sensor s SET last_event=p.ts,accepted_at=p.ts,last_temp=p.temperature,last_humidity=coalesce(p.humidity,0),
    received_at=least(p.ts,now()),health='VALID'
FROM previous p WHERE s.id=p.id;

CREATE TABLE unit_sample (
    unit_id bigint NOT NULL REFERENCES cold_unit(id),
    ts timestamptz NOT NULL,
    temperature double precision NOT NULL,
    humidity double precision NOT NULL,
    valid_sensors integer NOT NULL,
    PRIMARY KEY(unit_id,ts)
);
SELECT create_hypertable('unit_sample','ts');
-- Older readings predate per-probe diagnostics. Keep their original values for history.
INSERT INTO unit_sample(unit_id,ts,temperature,humidity,valid_sensors)
SELECT s.unit_id,r.ts,avg(r.temperature),coalesce(avg(r.humidity),0),count(*)::int
FROM reading r JOIN sensor s ON s.id=r.sensor_id WHERE s.unit_id IS NOT NULL
GROUP BY s.unit_id,r.ts;

-- Carry a pending timer when exactly one probe has pre-upgrade observations.
UPDATE sensor s SET outside_since=m.outside_since, outside_min=coalesce(m.trough,s.last_temp),
    outside_max=coalesce(m.peak,s.last_temp)
FROM shipment_monitor m WHERE s.unit_id=m.unit_id AND m.outside_since IS NOT NULL
AND s.accepted_at>=m.outside_since AND (SELECT count(*) FROM sensor other WHERE other.unit_id=m.unit_id AND other.accepted_at IS NOT NULL)=1;
SELECT add_retention_policy('unit_sample', INTERVAL '90 days');
