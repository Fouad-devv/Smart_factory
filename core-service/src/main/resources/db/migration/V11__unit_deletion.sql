-- Retain the unit identity for monitoring history and late telemetry.
ALTER TABLE cold_unit ADD COLUMN deleted_at timestamptz;
