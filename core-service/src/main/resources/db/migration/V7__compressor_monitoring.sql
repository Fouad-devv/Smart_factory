ALTER TABLE unit_sample ADD COLUMN compressor_on boolean,
    ADD COLUMN door_open boolean, ADD COLUMN ambient_temp double precision;

ALTER TABLE shipment_monitor ADD COLUMN compressor_alert_active boolean NOT NULL DEFAULT false,
    ADD COLUMN compressor_assessed_at timestamptz;
