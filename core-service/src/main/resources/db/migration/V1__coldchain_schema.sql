-- ============================================================
-- Cold Chain Monitoring — TimescaleDB schema
-- Flyway migration V1
-- ============================================================

-- Enable TimescaleDB extension (must be done in init-db.sql beforehand)
CREATE EXTENSION IF NOT EXISTS timescaledb;

-- ── Reference / Master data ───────────────────────────────────────────────────

CREATE TABLE site (
    id          BIGSERIAL PRIMARY KEY,
    code        VARCHAR(50)  NOT NULL UNIQUE,
    name        VARCHAR(255) NOT NULL,
    timezone    VARCHAR(100) NOT NULL DEFAULT 'Africa/Casablanca'
);

CREATE TABLE cold_unit (
    id          BIGSERIAL PRIMARY KEY,
    unit_code   VARCHAR(50)  NOT NULL UNIQUE,
    name        VARCHAR(255) NOT NULL,
    unit_type   VARCHAR(50)  NOT NULL DEFAULT 'refrigerator',  -- refrigerator | freezer | controlled_room | vehicle
    target_temp DOUBLE PRECISION NOT NULL DEFAULT 4.0,
    status      VARCHAR(20)  NOT NULL DEFAULT 'ok',            -- ok | excursion | offline | maintenance
    site_id     BIGINT REFERENCES site(id)
);

CREATE TABLE sensor (
    id          BIGSERIAL PRIMARY KEY,
    sensor_code VARCHAR(50)  NOT NULL UNIQUE,
    sensor_type VARCHAR(50)  NOT NULL DEFAULT 'temperature',
    unit_id     BIGINT REFERENCES cold_unit(id)
);

CREATE TABLE threshold_profile (
    id           BIGSERIAL PRIMARY KEY,
    product_id   BIGINT  NOT NULL UNIQUE,
    product_name VARCHAR(255) NOT NULL,
    temp_min     DOUBLE PRECISION NOT NULL,
    temp_max     DOUBLE PRECISION NOT NULL,
    q10_factor   DOUBLE PRECISION NOT NULL DEFAULT 2.0
);

-- ── Time-series data ──────────────────────────────────────────────────────────

CREATE TABLE reading (
    sensor_id   BIGINT  NOT NULL REFERENCES sensor(id),
    ts          TIMESTAMPTZ NOT NULL,
    temperature DOUBLE PRECISION NOT NULL,
    humidity    DOUBLE PRECISION,
    PRIMARY KEY (sensor_id, ts)
);

-- Convert to hypertable partitioned by time (1-week chunks)
SELECT create_hypertable('reading', 'ts', chunk_time_interval => INTERVAL '1 week');

-- Index for fast per-sensor lookups
CREATE INDEX idx_reading_sensor_ts ON reading (sensor_id, ts DESC);

-- Continuous aggregate: 5-minute averages
CREATE MATERIALIZED VIEW reading_5min
WITH (timescaledb.continuous) AS
    SELECT
        sensor_id,
        time_bucket('5 minutes', ts) AS bucket,
        AVG(temperature)             AS avg_temp,
        MIN(temperature)             AS min_temp,
        MAX(temperature)             AS max_temp,
        AVG(humidity)                AS avg_humidity,
        COUNT(*)                     AS sample_count
    FROM reading
    GROUP BY sensor_id, bucket
WITH NO DATA;

-- Refresh policy: keep last 90 days hot
SELECT add_continuous_aggregate_policy('reading_5min',
    start_offset => INTERVAL '90 days',
    end_offset   => INTERVAL '1 minute',
    schedule_interval => INTERVAL '5 minutes');

-- Retention policy: drop raw readings older than 90 days
SELECT add_retention_policy('reading', INTERVAL '90 days');

-- ── Events ────────────────────────────────────────────────────────────────────

CREATE TABLE excursion (
    id               BIGSERIAL PRIMARY KEY,
    unit_id          BIGINT NOT NULL REFERENCES cold_unit(id),
    start_ts         TIMESTAMPTZ NOT NULL,
    end_ts           TIMESTAMPTZ,
    min_temp         DOUBLE PRECISION,
    max_temp         DOUBLE PRECISION,
    duration_min     INTEGER,
    status           VARCHAR(20)  NOT NULL DEFAULT 'open',  -- open | closed
    odoo_excursion_id INTEGER
);

CREATE INDEX idx_excursion_unit_status ON excursion (unit_id, status);

CREATE TABLE alert (
    id           BIGSERIAL PRIMARY KEY,
    unit_id      BIGINT NOT NULL REFERENCES cold_unit(id),
    alert_type   VARCHAR(50)  NOT NULL,  -- TEMPERATURE_EXCURSION | SENSOR_OFFLINE | COMPRESSOR_FAULT | DOOR_OPEN
    severity     VARCHAR(20)  NOT NULL DEFAULT 'MEDIUM',  -- LOW | MEDIUM | HIGH | CRITICAL
    message      TEXT NOT NULL,
    ts           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    acknowledged BOOLEAN NOT NULL DEFAULT FALSE,
    excursion_id BIGINT REFERENCES excursion(id)
);

CREATE INDEX idx_alert_unit_ts        ON alert (unit_id, ts DESC);
CREATE INDEX idx_alert_unacknowledged ON alert (acknowledged) WHERE acknowledged = FALSE;

CREATE TABLE acknowledgment (
    id         BIGSERIAL PRIMARY KEY,
    alert_id   BIGINT NOT NULL REFERENCES alert(id),
    user_id    VARCHAR(255) NOT NULL,
    comment    TEXT,
    acked_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── AI predictions ────────────────────────────────────────────────────────────

CREATE TABLE prediction (
    id               BIGSERIAL PRIMARY KEY,
    unit_id          BIGINT NOT NULL REFERENCES cold_unit(id),
    predicted_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    horizon          INTEGER NOT NULL,  -- minutes ahead
    predicted_temp   DOUBLE PRECISION NOT NULL,
    confidence       DOUBLE PRECISION NOT NULL DEFAULT 0.9
);

CREATE INDEX idx_prediction_unit ON prediction (unit_id, predicted_at DESC);

-- ── Push notifications ────────────────────────────────────────────────────────

CREATE TABLE push_token (
    id         BIGSERIAL PRIMARY KEY,
    user_id    VARCHAR(255) NOT NULL,
    token      VARCHAR(500) NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── Outbox (Odoo write-backs) ─────────────────────────────────────────────────

CREATE TABLE pending_odoo_action (
    id           BIGSERIAL PRIMARY KEY,
    action_type  VARCHAR(50)  NOT NULL,  -- record_excursion | quarantine_lots | update_expiration | quality_decision | create_maintenance
    payload      JSONB        NOT NULL,
    status       VARCHAR(20)  NOT NULL DEFAULT 'pending',  -- pending | processing | done | failed
    attempts     INTEGER      NOT NULL DEFAULT 0,
    next_retry   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    last_error   TEXT
);

CREATE INDEX idx_outbox_pending ON pending_odoo_action (status, next_retry) WHERE status IN ('pending', 'processing');

-- ============================================================
-- Reporting star schema (PowerBI / analytics)
-- ============================================================

CREATE SCHEMA IF NOT EXISTS reporting;

CREATE TABLE reporting.dim_date (
    date_id   INTEGER PRIMARY KEY,  -- YYYYMMDD
    full_date DATE    NOT NULL,
    year      SMALLINT NOT NULL,
    quarter   SMALLINT NOT NULL,
    month     SMALLINT NOT NULL,
    week      SMALLINT NOT NULL,
    day       SMALLINT NOT NULL,
    weekday   SMALLINT NOT NULL
);

CREATE TABLE reporting.dim_site (
    site_id   BIGINT PRIMARY KEY,
    code      VARCHAR(50),
    name      VARCHAR(255),
    timezone  VARCHAR(100)
);

CREATE TABLE reporting.dim_unit (
    unit_id     BIGINT PRIMARY KEY,
    unit_code   VARCHAR(50),
    name        VARCHAR(255),
    unit_type   VARCHAR(50),
    target_temp DOUBLE PRECISION,
    site_id     BIGINT REFERENCES reporting.dim_site(site_id)
);

CREATE TABLE reporting.dim_product (
    product_id   BIGINT PRIMARY KEY,
    product_name VARCHAR(255),
    temp_min     DOUBLE PRECISION,
    temp_max     DOUBLE PRECISION,
    q10_factor   DOUBLE PRECISION
);

CREATE TABLE reporting.fact_reading_hourly (
    id            BIGSERIAL PRIMARY KEY,
    date_id       INTEGER REFERENCES reporting.dim_date(date_id),
    hour          SMALLINT NOT NULL,
    unit_id       BIGINT   REFERENCES reporting.dim_unit(unit_id),
    avg_temp      DOUBLE PRECISION,
    min_temp      DOUBLE PRECISION,
    max_temp      DOUBLE PRECISION,
    avg_humidity  DOUBLE PRECISION,
    sample_count  INTEGER
);

CREATE INDEX idx_fact_reading_date_unit ON reporting.fact_reading_hourly (date_id, unit_id);

CREATE TABLE reporting.fact_excursion (
    id               BIGSERIAL PRIMARY KEY,
    date_id          INTEGER REFERENCES reporting.dim_date(date_id),
    unit_id          BIGINT  REFERENCES reporting.dim_unit(unit_id),
    excursion_id     BIGINT,
    start_ts         TIMESTAMPTZ,
    end_ts           TIMESTAMPTZ,
    duration_min     INTEGER,
    min_temp         DOUBLE PRECISION,
    max_temp         DOUBLE PRECISION,
    odoo_excursion_id INTEGER
);

CREATE TABLE reporting.fact_alert (
    id          BIGSERIAL PRIMARY KEY,
    date_id     INTEGER REFERENCES reporting.dim_date(date_id),
    unit_id     BIGINT  REFERENCES reporting.dim_unit(unit_id),
    alert_id    BIGINT,
    alert_type  VARCHAR(50),
    severity    VARCHAR(20),
    ts          TIMESTAMPTZ,
    acknowledged BOOLEAN,
    time_to_ack_minutes INTEGER
);

-- ── Seed data: 2 sites, 7 units ───────────────────────────────────────────────

INSERT INTO site (code, name, timezone) VALUES
    ('site-casablanca', 'Entrepôt Casablanca', 'Africa/Casablanca'),
    ('site-rabat',      'Entrepôt Rabat',      'Africa/Casablanca');

INSERT INTO cold_unit (unit_code, name, unit_type, target_temp, status, site_id) VALUES
    ('UNIT-001', 'Chambre froide A',    'refrigerator', 4.0,   'ok', (SELECT id FROM site WHERE code='site-casablanca')),
    ('UNIT-002', 'Chambre froide B',    'refrigerator', 4.0,   'ok', (SELECT id FROM site WHERE code='site-casablanca')),
    ('UNIT-003', 'Congélateur central', 'freezer',      -18.0, 'ok', (SELECT id FROM site WHERE code='site-casablanca')),
    ('UNIT-004', 'Pièce tempérée',      'controlled_room', 15.0, 'ok', (SELECT id FROM site WHERE code='site-casablanca')),
    ('UNIT-005', 'Chambre froide C',    'refrigerator', 4.0,   'ok', (SELECT id FROM site WHERE code='site-rabat')),
    ('UNIT-006', 'Congélateur Rabat',   'freezer',      -18.0, 'ok', (SELECT id FROM site WHERE code='site-rabat')),
    ('UNIT-007', 'Véhicule frigorifique', 'vehicle',    4.0,   'ok', (SELECT id FROM site WHERE code='site-rabat'));

-- One sensor per unit (simulator publishes as SEN-100..SEN-106)
INSERT INTO sensor (sensor_code, sensor_type, unit_id) VALUES
    ('SEN-100', 'temperature', (SELECT id FROM cold_unit WHERE unit_code='UNIT-001')),
    ('SEN-101', 'temperature', (SELECT id FROM cold_unit WHERE unit_code='UNIT-002')),
    ('SEN-102', 'temperature', (SELECT id FROM cold_unit WHERE unit_code='UNIT-003')),
    ('SEN-103', 'temperature', (SELECT id FROM cold_unit WHERE unit_code='UNIT-004')),
    ('SEN-104', 'temperature', (SELECT id FROM cold_unit WHERE unit_code='UNIT-005')),
    ('SEN-105', 'temperature', (SELECT id FROM cold_unit WHERE unit_code='UNIT-006')),
    ('SEN-106', 'temperature', (SELECT id FROM cold_unit WHERE unit_code='UNIT-007'));

-- Seed reporting dimensions from site/unit data
INSERT INTO reporting.dim_site
    SELECT id, code, name, timezone FROM site;

INSERT INTO reporting.dim_unit
    SELECT cu.id, cu.unit_code, cu.name, cu.unit_type, cu.target_temp, cu.site_id
    FROM cold_unit cu;

-- Seed dim_date for 2024-2027
INSERT INTO reporting.dim_date (date_id, full_date, year, quarter, month, week, day, weekday)
SELECT
    TO_CHAR(d, 'YYYYMMDD')::INTEGER,
    d::DATE,
    EXTRACT(YEAR FROM d)::SMALLINT,
    EXTRACT(QUARTER FROM d)::SMALLINT,
    EXTRACT(MONTH FROM d)::SMALLINT,
    EXTRACT(WEEK FROM d)::SMALLINT,
    EXTRACT(DAY FROM d)::SMALLINT,
    EXTRACT(ISODOW FROM d)::SMALLINT
FROM generate_series('2024-01-01'::date, '2027-12-31'::date, '1 day'::interval) AS d;
