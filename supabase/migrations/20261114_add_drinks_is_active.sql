-- Add archive flag to drinks so discontinued drinks can be hidden without
-- deleting them (sale_line_items references drinks with ON DELETE RESTRICT).
-- Safe to run on production: existing rows default to active.
BEGIN;

ALTER TABLE drinks
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

COMMIT;
