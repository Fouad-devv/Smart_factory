-- Initialize the three databases for Cold Chain Monitoring
-- Each service owns its database exclusively

CREATE DATABASE coldchain_db;
CREATE DATABASE odoo_db;
CREATE DATABASE keycloak_db;

-- Enable TimescaleDB extension only on coldchain_db
\c coldchain_db;
CREATE EXTENSION IF NOT EXISTS timescaledb;
