-- Odoo Sync service reads pending_odoo_action from coldchain-db (owned by Core)
-- This service does NOT create its own tables; it reads/updates the outbox.
-- Flyway is used only to verify the schema is compatible.

-- If running standalone (without Core's migration having run first),
-- create the outbox table here as a fallback.
CREATE TABLE IF NOT EXISTS pending_odoo_action (
    id            BIGSERIAL PRIMARY KEY,
    type          VARCHAR(64)  NOT NULL,
    payload       JSONB        NOT NULL,
    status        VARCHAR(16)  NOT NULL DEFAULT 'PENDING',
    attempts      INT          NOT NULL DEFAULT 0,
    next_retry_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    processed_at  TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_pending_odoo_action_status_retry
    ON pending_odoo_action (status, next_retry_at)
    WHERE status = 'PENDING';
