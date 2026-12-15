-- Migration 004: Add D1 persistent login rate limiting table
CREATE TABLE IF NOT EXISTS login_attempts (
    ip TEXT PRIMARY KEY,
    count INTEGER NOT NULL DEFAULT 0,
    reset_at INTEGER NOT NULL
);

INSERT OR REPLACE INTO configs (key, value) VALUES ('DB_SCHEMA_VERSION', '4');
