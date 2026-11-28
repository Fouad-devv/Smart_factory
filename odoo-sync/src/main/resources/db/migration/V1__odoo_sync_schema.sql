-- Odoo Sync service reads pending_odoo_action from coldchain-db (owned by Core)
-- This service does NOT create its own tables; it reads/updates the outbox.
-- Flyway is used only to verify the schema is compatible.

-- If running standalone (without Core's migration having run first),
-- create the outbox table here as a fallback.
CREATE TABLE IF NOT EXISTS pending_odoo_action (
    id          BIGSERIAL PRIMARY KEY,
    action_type VARCHAR(50)  NOT NULL,
    payload     JSONB        NOT NULL,
    status      VARCHAR(20)  NOT NULL DEFAULT 'pending',
    attempts    INTEGER      NOT NULL DEFAULT 0,
    next_retry  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    last_error  TEXT
);

CREATE INDEX IF NOT EXISTS idx_outbox_pending
    ON pending_odoo_action (status, next_retry)
    WHERE status IN ('pending', 'processing');
