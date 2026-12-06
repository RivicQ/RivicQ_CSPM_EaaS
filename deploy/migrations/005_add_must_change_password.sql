-- CryptoBOM SaaS - force password rotation for bootstrap/default credentials
-- PostgreSQL 15

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE;

-- Existing accounts that still authenticate with a password published in this
-- repository are marked at application startup, where bcrypt hashes can be
-- tested safely. New bootstrap admins are created with this flag set.
