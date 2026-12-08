-- Commit assignment requests with their unit, then deliver them to Keycloak.
CREATE TABLE pending_unit_assignment (
    id BIGSERIAL PRIMARY KEY,
    user_id TEXT NOT NULL,
    role TEXT NOT NULL,
    unit_code VARCHAR(50) NOT NULL REFERENCES cold_unit(unit_code),
    UNIQUE (user_id, unit_code)
);
