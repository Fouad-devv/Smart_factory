ALTER TABLE sensor ADD COLUMN simulator_managed boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX sensor_simulator_unit ON sensor(unit_id) WHERE simulator_managed;
