-- ============================================================
-- Migration: Create AGENT_ONBOARDING table
-- Run once on Oracle Cloud (SQL Developer / SQL*Plus)
-- Safe to re-run: wrapped in BEGIN/EXCEPTION to skip if exists
-- ============================================================

BEGIN
    EXECUTE IMMEDIATE '
        CREATE TABLE AGENT_ONBOARDING (
            ID                  NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            AGENT_IDENTIFIER    VARCHAR2(100)  NOT NULL,
            AGENT_SOURCE        VARCHAR2(10)   DEFAULT ''db'' NOT NULL,
            AGENT_DB_ID         NUMBER(10),

            -- Q1: Barriers to healthy change (comma-separated codes)
            -- Codes: B_TIME | B_MOTIVATION | B_OVERWHELM | B_CONFUSION | B_DOUBT
            BARRIERS            VARCHAR2(500),

            -- Q2: Motivation code
            -- Codes: M_FEEL | M_PREVENT | M_RELATION | M_DATA | M_SUPPORT
            MOTIVATION_CODE     VARCHAR2(20),

            -- Q3: Personal primary goal (free text, <=500 chars)
            PERSONAL_GOAL_TEXT  VARCHAR2(500),

            -- Q4: Stress reaction code
            -- Codes: S_WITHDRAW | S_PUSH | S_AVOID | S_REACTIVE | S_SELFREG | S_UNCLEAR
            STRESS_CODE         VARCHAR2(20),

            -- Q5: Tone preference code
            -- Codes: T_DIRECT | T_SOFT | T_DATA | T_ENERG
            TONE_CODE           VARCHAR2(20),

            -- Q6: Routine style code
            -- Codes: R_STRONG | R_MOD | R_LOW | R_SUPPORT
            ROUTINE_CODE        VARCHAR2(20),

            -- Q7: Nudge support type code
            -- Codes: SUP_SHORT | SUP_DEEP | SUP_DATA | SUP_POS | SUP_RECOVER
            SUPPORT_CODE        VARCHAR2(20),

            -- Q8: 12-item personality survey raw scores (1-5)
            P_C1 NUMBER(2),  -- Conscientiousness item 1
            P_C2 NUMBER(2),  -- Conscientiousness item 2
            P_C3 NUMBER(2),  -- Conscientiousness item 3 (reverse)
            P_N1 NUMBER(2),  -- Neuroticism item 1
            P_N2 NUMBER(2),  -- Neuroticism item 2
            P_N3 NUMBER(2),  -- Neuroticism item 3 (reverse)
            P_A1 NUMBER(2),  -- Agreeableness item 1
            P_A2 NUMBER(2),  -- Agreeableness item 2 (reverse)
            P_E1 NUMBER(2),  -- Extraversion item 1
            P_E2 NUMBER(2),  -- Extraversion item 2 (reverse)
            P_O1 NUMBER(2),  -- Openness item 1
            P_O2 NUMBER(2),  -- Openness item 2 (reverse)

            -- Computed personality levels (LOW / MODERATE / HIGH)
            PERSONALITY_C_LEVEL VARCHAR2(10),
            PERSONALITY_N_LEVEL VARCHAR2(10),
            PERSONALITY_A_LEVEL VARCHAR2(10),
            PERSONALITY_E_LEVEL VARCHAR2(10),
            PERSONALITY_O_LEVEL VARCHAR2(10),

            CREATED_AT  TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
            UPDATED_AT  TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,

            CONSTRAINT UQ_AGENT_ONBOARDING UNIQUE (AGENT_IDENTIFIER)
        )
    ';
    DBMS_OUTPUT.PUT_LINE('AGENT_ONBOARDING table created successfully.');
EXCEPTION
    WHEN OTHERS THEN
        IF SQLCODE = -955 THEN
            DBMS_OUTPUT.PUT_LINE('AGENT_ONBOARDING table already exists — skipped.');
        ELSE
            RAISE;
        END IF;
END;
/

-- Verify
SELECT TABLE_NAME FROM USER_TABLES WHERE TABLE_NAME = 'AGENT_ONBOARDING';
