-- ============================================================
-- Migration: Add BEHAVIOR_TAG column to AGENT_NUDGE_AUDIT
-- Run once on Oracle Cloud (SQL Developer / SQL*Plus)
-- Safe to re-run: wrapped in BEGIN/EXCEPTION to skip if exists
-- ============================================================
-- NOTE: This migration is also executed automatically on API
-- startup via the run_startup_migrations() function in main.py.
-- This script is kept as a manual backup / reference only.
-- ============================================================

BEGIN
    EXECUTE IMMEDIATE 'ALTER TABLE AGENT_NUDGE_AUDIT ADD (BEHAVIOR_TAG VARCHAR2(50))';
    DBMS_OUTPUT.PUT_LINE('BEHAVIOR_TAG column added to AGENT_NUDGE_AUDIT.');
EXCEPTION
    WHEN OTHERS THEN
        IF SQLCODE = -1430 THEN
            DBMS_OUTPUT.PUT_LINE('BEHAVIOR_TAG column already exists — skipped.');
        ELSE
            RAISE;
        END IF;
END;
/

-- Verify
SELECT COLUMN_NAME, DATA_TYPE, DATA_LENGTH
FROM USER_TAB_COLUMNS
WHERE TABLE_NAME = 'AGENT_NUDGE_AUDIT' AND COLUMN_NAME = 'BEHAVIOR_TAG';
