from fastapi import FastAPI, APIRouter, HTTPException, Body, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import cx_Oracle # pyright: ignore[reportMissingImports]
import random
from datetime import datetime, timedelta
import jwt
from fastapi import Depends, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
import oracledb # pyright: ignore[reportMissingImports]
import certifi, os, re
from datetime import datetime, timedelta, date, time
from typing import List, Optional
import openai # pyright: ignore[reportMissingImports]
import sys
from rag_py import (
    load_vectorstore_pinecone,
    generate_queries,
    generate_queries_direct,
    process_sub_query_parallel, # Fixes "process_sub_query_parallel" is not defined
    format_qa_pairs,
    setup_language_model_chain,
    invoke_chain,
    # get_clean_nudge,
    model_worker
)
# Legacy RAG imports (rag_py_old.py) — aliased to avoid name collisions
from rag_py_old import (  # pyright: ignore[reportMissingImports]
    load_vectorstore_pinecone as legacy_load_vectorstore,
    generate_queries as legacy_generate_queries,
    generate_queries_direct as legacy_generate_queries_direct,
    process_sub_query_parallel as legacy_process_sub_query,
    format_qa_pairs as legacy_format_qa_pairs,
    setup_language_model_chain as legacy_setup_language_model_chain,
    model_worker as legacy_model_worker,
)
# Rex's Soul RAG imports
from rag_py_luke import (
    setup_language_model_chain_rex,
)
# Aria & Rex Soul RAG imports
from rag_py_combined import (
    setup_language_model_chain_combined,
    generate_queries_combined,
    template_combined_sub_answer,
)
# Aria & Rex Soul — Prompt-Specific Split RAG imports
from rag_py_split import (
    setup_language_model_chain_split,
    generate_queries_split,
    template_split_sub_answer,
)
# Agentic RAG
from rag_py_agentic import run_agentic_rag  # pyright: ignore[reportMissingImports]
from langchain_core.prompts import ChatPromptTemplate # Fixes "ChatPromptTemplate"
from langchain_core.output_parsers import StrOutputParser
from langchain_openai import OpenAIEmbeddings, ChatOpenAI # type: ignore
from dotenv import load_dotenv
import traceback
import json
import pathlib
from langsmith import traceable
import os
import concurrent.futures
os.environ["LANGCHAIN_TRACING_V2"] = "true"
os.environ['LANGCHAIN_API_KEY'] = os.getenv("LANGCHAIN_API_KEY")
os.environ['LANGCHAIN_PROJECT'] = os.getenv("LANGCHAIN_PROJECT")

os.environ["SSL_CERT_FILE"] = certifi.where()
app = FastAPI()

# --- Ensure CORS middleware is added before any routes ---
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],           # Allow all origins for development
    allow_credentials=True,        # Allow credentials (cookies, auth headers)
    allow_methods=["*"],           # Allow all HTTP methods
    allow_headers=["*"],           # Allow all headers
)

router = APIRouter()


# --- Auto-create AGENT_ONBOARDING table on startup (safe: skips if already exists) ---
# --- Also ensures BEHAVIOR_TAG column exists on AGENT_NUDGE_AUDIT (Step 5 migration) ---
@app.on_event("startup")
def run_startup_migrations():
    try:
        conn = get_oracle_connection()
        cur = conn.cursor()

        # Migration 1: Create AGENT_ONBOARDING if it doesn't exist
        cur.execute("SELECT COUNT(*) FROM USER_TABLES WHERE TABLE_NAME = 'AGENT_ONBOARDING'")
        if cur.fetchone()[0] == 0:
            cur.execute("""
                CREATE TABLE AGENT_ONBOARDING (
                    ID                  NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
                    AGENT_IDENTIFIER    VARCHAR2(100)  NOT NULL,
                    AGENT_SOURCE        VARCHAR2(10)   DEFAULT 'db' NOT NULL,
                    AGENT_DB_ID         NUMBER(10),
                    BARRIERS            VARCHAR2(500),
                    MOTIVATION_CODE     VARCHAR2(20),
                    PERSONAL_GOAL_TEXT  VARCHAR2(500),
                    STRESS_CODE         VARCHAR2(20),
                    TONE_CODE           VARCHAR2(20),
                    ROUTINE_CODE        VARCHAR2(20),
                    SUPPORT_CODE        VARCHAR2(20),
                    P_C1 NUMBER(2), P_C2 NUMBER(2), P_C3 NUMBER(2),
                    P_N1 NUMBER(2), P_N2 NUMBER(2), P_N3 NUMBER(2),
                    P_A1 NUMBER(2), P_A2 NUMBER(2),
                    P_E1 NUMBER(2), P_E2 NUMBER(2),
                    P_O1 NUMBER(2), P_O2 NUMBER(2),
                    PERSONALITY_C_LEVEL VARCHAR2(10),
                    PERSONALITY_N_LEVEL VARCHAR2(10),
                    PERSONALITY_A_LEVEL VARCHAR2(10),
                    PERSONALITY_E_LEVEL VARCHAR2(10),
                    PERSONALITY_O_LEVEL VARCHAR2(10),
                    CREATED_AT  TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
                    UPDATED_AT  TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
                    CONSTRAINT UQ_AGENT_ONBOARDING UNIQUE (AGENT_IDENTIFIER)
                )
            """)
            conn.commit()
            print("AGENT_ONBOARDING table created.")
        else:
            print("AGENT_ONBOARDING table already exists - skipped.")

        # Migration 2: Add BEHAVIOR_TAG column to AGENT_NUDGE_AUDIT if it doesn't exist
        cur.execute("""
            SELECT COUNT(*) FROM USER_TAB_COLUMNS
            WHERE TABLE_NAME = 'AGENT_NUDGE_AUDIT' AND COLUMN_NAME = 'BEHAVIOR_TAG'
        """)
        if cur.fetchone()[0] == 0:
            cur.execute("ALTER TABLE AGENT_NUDGE_AUDIT ADD (BEHAVIOR_TAG VARCHAR2(50))")
            conn.commit()
            print("BEHAVIOR_TAG column added to AGENT_NUDGE_AUDIT.")
        else:
            print("BEHAVIOR_TAG column already exists - skipped.")

        # Migration 3: Add VERSION column to AGENT_NUDGE_AUDIT
        cur.execute("""
            SELECT COUNT(*) FROM USER_TAB_COLUMNS
            WHERE TABLE_NAME = 'AGENT_NUDGE_AUDIT' AND COLUMN_NAME = 'VERSION'
        """)
        if cur.fetchone()[0] == 0:
            cur.execute("ALTER TABLE AGENT_NUDGE_AUDIT ADD (VERSION VARCHAR2(20))")
            conn.commit()
            print("VERSION column added to AGENT_NUDGE_AUDIT.")

        # Migration 4: Add FULL_PROMPT column
        cur.execute("""
            SELECT COUNT(*) FROM USER_TAB_COLUMNS
            WHERE TABLE_NAME = 'AGENT_NUDGE_AUDIT' AND COLUMN_NAME = 'FULL_PROMPT'
        """)
        if cur.fetchone()[0] == 0:
            cur.execute("ALTER TABLE AGENT_NUDGE_AUDIT ADD (FULL_PROMPT CLOB)")
            conn.commit()
            print("FULL_PROMPT column added to AGENT_NUDGE_AUDIT.")

        # Migration 5: Add SUB_QUESTIONS column
        cur.execute("""
            SELECT COUNT(*) FROM USER_TAB_COLUMNS
            WHERE TABLE_NAME = 'AGENT_NUDGE_AUDIT' AND COLUMN_NAME = 'SUB_QUESTIONS'
        """)
        if cur.fetchone()[0] == 0:
            cur.execute("ALTER TABLE AGENT_NUDGE_AUDIT ADD (SUB_QUESTIONS CLOB)")
            conn.commit()
            print("SUB_QUESTIONS column added to AGENT_NUDGE_AUDIT.")

        # Migration 6: Add SUB_ANSWERS column
        cur.execute("""
            SELECT COUNT(*) FROM USER_TAB_COLUMNS
            WHERE TABLE_NAME = 'AGENT_NUDGE_AUDIT' AND COLUMN_NAME = 'SUB_ANSWERS'
        """)
        if cur.fetchone()[0] == 0:
            cur.execute("ALTER TABLE AGENT_NUDGE_AUDIT ADD (SUB_ANSWERS CLOB)")
            conn.commit()
            print("SUB_ANSWERS column added to AGENT_NUDGE_AUDIT.")

        # Migration 7: Add PERSONALITY_USED column
        cur.execute("""
            SELECT COUNT(*) FROM USER_TAB_COLUMNS
            WHERE TABLE_NAME = 'AGENT_NUDGE_AUDIT' AND COLUMN_NAME = 'PERSONALITY_USED'
        """)
        if cur.fetchone()[0] == 0:
            cur.execute("ALTER TABLE AGENT_NUDGE_AUDIT ADD (PERSONALITY_USED CLOB)")
            conn.commit()
            print("PERSONALITY_USED column added to AGENT_NUDGE_AUDIT.")

        # Migration 8: Add PATTERNS_DETECTED column
        cur.execute("""
            SELECT COUNT(*) FROM USER_TAB_COLUMNS
            WHERE TABLE_NAME = 'AGENT_NUDGE_AUDIT' AND COLUMN_NAME = 'PATTERNS_DETECTED'
        """)
        if cur.fetchone()[0] == 0:
            cur.execute("ALTER TABLE AGENT_NUDGE_AUDIT ADD (PATTERNS_DETECTED CLOB)")
            conn.commit()
            print("PATTERNS_DETECTED column added to AGENT_NUDGE_AUDIT.")

        # Migration 9: Add QUERY_TEMPLATE_USED column
        cur.execute("""
            SELECT COUNT(*) FROM USER_TAB_COLUMNS
            WHERE TABLE_NAME = 'AGENT_NUDGE_AUDIT' AND COLUMN_NAME = 'QUERY_TEMPLATE_USED'
        """)
        if cur.fetchone()[0] == 0:
            cur.execute("ALTER TABLE AGENT_NUDGE_AUDIT ADD (QUERY_TEMPLATE_USED CLOB)")
            conn.commit()
            print("QUERY_TEMPLATE_USED column added to AGENT_NUDGE_AUDIT.")

        # Migration 10: Add AGENT_TRACE column (Agentic RAG reasoning trace)
        cur.execute("""
            SELECT COUNT(*) FROM USER_TAB_COLUMNS
            WHERE TABLE_NAME = 'AGENT_NUDGE_AUDIT' AND COLUMN_NAME = 'AGENT_TRACE'
        """)
        if cur.fetchone()[0] == 0:
            cur.execute("ALTER TABLE AGENT_NUDGE_AUDIT ADD (AGENT_TRACE CLOB)")
            conn.commit()
            print("AGENT_TRACE column added to AGENT_NUDGE_AUDIT.")
        else:
            print("AGENT_TRACE column already exists - skipped.")

        # Migration 11: Add MEDICATIONS_JSON column to AGENT_ONBOARDING
        cur.execute("""
            SELECT COUNT(*) FROM USER_TAB_COLUMNS
            WHERE TABLE_NAME = 'AGENT_ONBOARDING' AND COLUMN_NAME = 'MEDICATIONS_JSON'
        """)
        if cur.fetchone()[0] == 0:
            cur.execute("ALTER TABLE AGENT_ONBOARDING ADD (MEDICATIONS_JSON CLOB)")
            conn.commit()
            print("MEDICATIONS_JSON column added to AGENT_ONBOARDING.")
        else:
            print("MEDICATIONS_JSON column already exists - skipped.")

        cur.close()
        conn.close()
    except Exception as e:
        print(f"Startup migration error: {e}")



class LoginRequest(BaseModel):
    username: str
    password: str

def get_oracle_connection():
    try:
        wallet_path = os.getenv("DB_WALLET_PATH", "Wallet_AGENTDB")
        conn = oracledb.connect(
            user=os.getenv("DB_USER", "ADMIN"),
            password=os.getenv("DB_PASSWORD"),
            dsn=os.getenv("DB_DSN", "agentdb_high"),
            config_dir=wallet_path,
            wallet_location=wallet_path,
            wallet_password=os.getenv("DB_WALLET_PASSWORD")
        )
        return conn
    except Exception as e:
        print("Oracle connection error:", e)
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Database connection failed: {e}")

SECRET_KEY = os.getenv("SECRET_KEY", "change-this-in-production")
ALGORITHM = "HS256"
security = HTTPBearer()

def create_access_token(data: dict):
    to_encode = data.copy()
    to_encode["exp"] = datetime.utcnow() + timedelta(hours=12)
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)

def verify_token(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        payload = jwt.decode(credentials.credentials, SECRET_KEY, algorithms=[ALGORITHM])
        return payload
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

# âœ… Dummy login route (later we can connect to Oracle DB)
# @app.post("/login")
# def login(data: LoginRequest):
#     if data.username == "admin" and data.password == "123":
#         return {"access_token": "fake-jwt-token", "token_type": "bearer"}
#     else:
#         raise HTTPException(status_code=401, detail="Invalid username or password")

@app.post("/login")
def login(data: LoginRequest):
    conn = get_oracle_connection()
    cursor = conn.cursor()
    query = """
        SELECT COUNT(*) FROM AGENT_USERS
        WHERE USERNAME = :username AND PASSWORD = :password
    """
    cursor.execute(query, username=data.username, password=data.password)
    result = cursor.fetchone()
    cursor.close()
    conn.close()
    if result and result[0] > 0:
        access_token = create_access_token({"sub": data.username})
        return {"access_token": access_token, "token_type": "bearer"}
    else:
        raise HTTPException(status_code=401, detail="Invalid username or password")
# Example: protect an endpoint
# @app.get("/agents")
# def get_agents(user=Depends(verify_token)):
#     conn = get_oracle_connection()
#     cur = conn.cursor()
#     cur.execute("SELECT * FROM agents ORDER BY id")
#     columns = [col[0].lower() for col in cur.description]
#     agents = [
#         dict(zip(columns, row))
#         for row in cur.fetchall()
#     ]
#     cur.close()
#     conn.close()
#     return {"agents": agents}
@app.get("/agents")
def get_agents(user=Depends(verify_token)):
    conn = get_oracle_connection()
    cur = conn.cursor()
    cur.execute("""SELECT a.*,b.normal_range_min,b.normal_range_max,
                b.low_rhr_min, b.low_rhr_max, b.high_rhr_min,b.high_rhr_max, bp.normal_sys_min,
    bp.normal_sys_max,
    bp.normal_dia_min,
    bp.normal_dia_max,
    bp.elevated_sys_min,
    bp.elevated_sys_max,
    bp.elevated_dia_min,
    bp.elevated_dia_max,
    bp.stage1_sys_min,
    bp.stage1_sys_max,
    bp.stage1_dia_min,
    bp.stage1_dia_max,
    bp.stage2_sys_min,
    bp.stage2_sys_max,
    bp.stage2_dia_min,
    bp.stage2_dia_max,
    bp.crisis_sys_min,
    bp.crisis_sys_max,
    bp.crisis_dia_min,
    bp.crisis_dia_max,c.sedentary_min, c.sedentary_max, c.moderately_active_min, c.moderately_active_max, c.highly_active_min,c.highly_active_max FROM agents a left join AGENT_HEART_RATE_RANGES b on a.age BETWEEN b.age_min AND b.age_max LEFT JOIN AGENT_BP_RANGES bp
       ON a.age BETWEEN bp.age_min AND bp.age_max LEFT JOIN AGENT_STEP_RANGES c ON a.age BETWEEN c.age_min AND c.age_max ORDER BY a.created_at DESC""")
    columns = [col[0].lower() for col in cur.description]
    agents = [
        dict(zip(columns, row))
        for row in cur.fetchall()
    ]
    cur.close()
    conn.close()
    return {"agents": agents}

class Agent(BaseModel):
    name: str
    age: int
    gender: str
    race: str
    weight: float
    weight_change_type: str
    weight_freq: int
    weight_changed_from: int
    weight_changed_to: int
    hr_range_id: int
    heart_rate_label: str
    bp_range_id: int
    bp_label: str
    step_range_id: int
    step_label: str
    spo2_range_id: int
    spo2_label: str
    total_sleep_from: float
    total_sleep_to: float
    hr_freq: int
    bp_freq: int
    sleep_freq: int
    step_freq: int
    spo2_freq: int
    agent_duration: int
    medication: str
    diagnosed: str
    neuroticism: str = ""
    openness: str = ""
    agreeableness: str = ""
    conscientiousness: str = ""
    extroversion: str = ""

@app.post("/agents/create")
def create_agent(agent: Agent):
    try:
        conn = get_oracle_connection()
        cur = conn.cursor()

        cur.execute("""
            INSERT INTO agents (
                name, age, gender, race,
                weight, weight_change_type, weight_freq,weight_changed_from,weight_changed_to,
                hr_range_id, heart_rate_label,
                bp_range_id, bp_label,
                step_range_id, step_label,
                spo2_range_id, spo2_label,
                hr_freq, bp_freq, sleep_freq, step_freq, spo2_freq,
                agent_duration,total_sleep_from,total_sleep_to,medication,diagnosed,
                neuroticism, openness, agreeableness, conscientiousness, extroversion
            ) VALUES (
                :name, :age, :gender, :race,
                :weight,:weight_change_type, :weight_freq,:weight_changed_from,:weight_changed_to,
                :hr_range_id, :heart_rate_label,
                :bp_range_id, :bp_label,
                :step_range_id, :step_label,
                :spo2_range_id, :spo2_label,
                :hr_freq, :bp_freq, :sleep_freq, :step_freq, :spo2_freq,
                :agent_duration,:total_sleep_from,:total_sleep_to,:medication,:diagnosed,
                :neuroticism, :openness, :agreeableness, :conscientiousness, :extroversion
            )
        """, agent.dict())

        conn.commit()
        cur.close()
        conn.close()
        return {"message": "âœ… Agent saved successfully!"}
    except Exception as e:
        print("âŒ Error inserting agent:", e)
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/sleep-ranges")
def get_sleep_ranges():
    try:
        conn = get_oracle_connection()
        cur = conn.cursor()

        cur.execute("""
            SELECT sleep_stage, duration_min, duration_max
            FROM AGENT_SLEEP_RANGES
            WHERE sleep_stage IN ('Deep Sleep', 'Light Sleep', 'Middle Sleep')
        """)

        rows = cur.fetchall()

        result = {}
        for stage, dmin, dmax in rows:
            result[stage] = {
                "min": dmin,
                "max": dmax
            }
        return result

    except Exception as e:
        return {"error": str(e)}

@app.get("/heart-rate-range/{age}")
def get_heart_rate_range(age: int):
    try:
        conn = get_oracle_connection()
        cursor = conn.cursor()

        query = """
            SELECT id, age_min, age_max, normal_range_min, normal_range_max,
                low_rhr_min, low_rhr_max, high_rhr_min,high_rhr_max
            FROM AGENT_HEART_RATE_RANGES
            WHERE :age BETWEEN age_min AND age_max
        """
        cursor.execute(query, age=age)  # <-- bind age variable
        result = cursor.fetchone()

        cursor.close()
        conn.close()

        if not result:
            raise HTTPException(status_code=404, detail="No heart rate range found for this age")

        return {
            "id": result[0],
            "age_min": result[1],
            "age_max": result[2],
            "normal_range_min": result[3],
            "normal_range_max": result[4],
            "low_rhr_min": result[5],
            "low_rhr_max": result[6],
            "high_rhr_min": result[7],
            "high_rhr_max": result[8],
        }

    except HTTPException:
        raise
    except Exception as e:
        print("âŒ Error fetching heart rate range:", e)
        raise HTTPException(status_code=500, detail="Error fetching heart rate range")

@app.get("/bp-range/{age}")
def get_bp_range(age: int):
    conn = get_oracle_connection()
    cursor = conn.cursor()
    query = """
        SELECT id, normal_sys_min,normal_sys_max,normal_dia_min, normal_dia_max,elevated_sys_min, elevated_sys_max,elevated_dia_min, elevated_dia_max, stage1_sys_min,stage1_sys_max,stage1_dia_min, stage1_dia_max, stage2_sys_min,stage2_sys_max,stage2_dia_min, stage2_dia_max,crisis_sys_min,crisis_sys_max,crisis_dia_min, crisis_dia_max
        FROM AGENT_BP_RANGES
        WHERE :age BETWEEN age_min AND age_max
    """
    cursor.execute(query, age=age)  # <-- bind age variable
    result = cursor.fetchone()
    cursor.close()
    conn.close()
    if not result:
        raise HTTPException(status_code=404, detail="No BP range found for this age")
    return {
        "id": result[0],
        "normal_sys_min": result[1],
        "normal_sys_max": result[2],
        "normal_dia_min": result[3],
        "normal_dia_max": result[4],
        "elevated_sys_min": result[5],
        "elevated_sys_max": result[6],
        "elevated_dia_min": result[7],
        "elevated_dia_max": result[8],
        "stage1_sys_min": result[9],
        "stage1_sys_max": result[10],
        "stage1_dia_min": result[11],
        "stage1_dia_max": result[12],
        "stage2_sys_min": result[13],
        "stage2_sys_max": result[14],
        "stage2_dia_min": result[15],
        "stage2_dia_max": result[16],
        "crisis_sys_min": result[17],
        "crisis_sys_max": result[18],
        "crisis_dia_min": result[19],
        "crisis_dia_max": result[20],
    }

@app.get("/step-range/{age}")
def get_step_range(age: int):
    conn = get_oracle_connection()
    cursor = conn.cursor()
    query = """
        SELECT ROW_NUMBER() OVER (ORDER BY age_min) AS id, sedentary_min, sedentary_max, moderately_active_min, moderately_active_max, highly_active_min,highly_active_max
        FROM AGENT_STEP_RANGES
        WHERE :age BETWEEN age_min AND age_max
    """
    cursor.execute(query, age=age)
    result = cursor.fetchone()
    cursor.close()
    conn.close()
    if not result:
        raise HTTPException(status_code=404, detail="No step range found for this age")
    return {
        "id": result[0],
        "sedentary_min": result[1],
        "sedentary_max": result[2],
        "active_min": result[3],
        "active_max": result[4],
        "highly_active_min": result[5],
        "highly_active_max": result[6],
    }

@app.get("/spo2-range")
def get_spo2_range():
    conn = get_oracle_connection()
    cursor = conn.cursor()
    query = """
        SELECT ROW_NUMBER() OVER (ORDER BY status) AS id, status, spo2_min, spo2_max, typical_min, typical_max
        FROM AGENT_SPO2_RANGES
    """
    cursor.execute(query)
    results = cursor.fetchall()
    cursor.close()
    conn.close()
    if not results:
        raise HTTPException(status_code=404, detail="No SpO2 range found")
    return [
        {
            "id": row[0],
            "status": row[1],
            "spo2_min": row[2],
            "spo2_max": row[3],
            "typical_min": row[4],
            "typical_max": row[5],
        }
        for row in results
    ]

# When fetching agent details, use both the *_id and *_label to fetch the correct min/max from the related table.
# For example, for heart rate:
@app.get("/agents/{agent_id}")
def get_agent(agent_id: int):
    conn = get_oracle_connection()
    cur = conn.cursor()
    cur.execute("SELECT * FROM agents WHERE id = :id", id=agent_id)
    row = cur.fetchone()
    columns = [col[0].lower() for col in cur.description]
    cur.close()
    conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="Agent not found")
    return dict(zip(columns, row))

# 1. Get all agents (for sidebar and agent list)
# @app.get("/agents")
# def get_agents():
#     conn = get_oracle_connection()
#     cur = conn.cursor()
#     # Fetch all columns for full agent info
#     cur.execute("SELECT * FROM agents ORDER BY id")
#     columns = [col[0].lower() for col in cur.description]
#     agents = [
#         dict(zip(columns, row))
#         for row in cur.fetchall()
#     ]
#     cur.close()
#     conn.close()
#     return {"agents": agents}

# 2. Delete agent
@app.delete("/agents/{agent_id}")
def delete_agent(agent_id: int):
    conn = get_oracle_connection()
    cur = conn.cursor()
    cur.execute("DELETE FROM agents WHERE id = :id", id=agent_id)
    conn.commit()
    cur.close()
    conn.close()
    return {"message": "Agent deleted"}

# 3. Update agent


@app.put("/agents/{agent_id}/update")
def update_agent(agent_id: int, agent: dict = Body(...)):
    conn = get_oracle_connection()
    cur = conn.cursor()
    try:
        # Ensure there's data to update
        if not agent:
            raise HTTPException(status_code=400, detail="No data provided for update")

        # Validate columns that exist in the table to avoid ORA-00904
        valid_columns = [
            "name", "age", "gender", "race", "weight", "weight_freq","weight_change_type","weight_changed_from","weight_changed_to",
            "hr_range_id", "bp_range_id", "step_range_id", "spo2_range_id",
            "heart_rate_label", "bp_label", "step_label", "spo2_label",
            "hr_freq", "bp_freq",
            "sleep_freq", "step_freq", "spo2_freq", "total_sleep_to", "total_sleep_from","medication","diagnosed","agent_duration",
            "neuroticism", "openness", "agreeableness", "conscientiousness", "extroversion"
        ]
        update_data = {k: v for k, v in agent.items() if k in valid_columns}

        if not update_data:
            raise HTTPException(status_code=400, detail="No valid fields to update")

        # Build dynamic SET clause
        set_clause = ", ".join([f"{k} = :{k}" for k in update_data.keys()])
        update_data["id"] = agent_id

        query = f"UPDATE agents SET {set_clause} WHERE id = :id"
        cur.execute(query, update_data)
        conn.commit()

        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Agent not found")

        return {"message": "âœ… Agent updated successfully"}
    
    except Exception as e:
        conn.rollback()
        raise HTTPException(status_code=500, detail=str(e))
    
    finally:
        cur.close()
        conn.close()


# 4. Get unique agent names (for sidebar, optional)
@app.get("/agents/names")
def get_agent_names():
    conn = get_oracle_connection()
    cur = conn.cursor()
    cur.execute("SELECT DISTINCT name FROM agents ORDER BY name")
    names = [row[0] for row in cur.fetchall()]
    cur.close()
    conn.close()
    return {"names": names}

# 5. Get emulated data for an agent (stub)
@app.get("/agents/{agent_id}/emulated")
def get_agent_emulated(agent_id: int):
    # TODO: Replace with real emulated data when table is created
    # For now, just return a stub
    return {
        "agent_id": agent_id,
        "emulated_data": [
            {"timestamp": "2024-06-01T10:00:00", "heart_rate": 75, "bp": "120/80"},
            {"timestamp": "2024-06-01T11:00:00", "heart_rate": 78, "bp": "122/82"},
        ]
    }

def get_agent_persona_and_health(agent_id: int, days: int = 7):
    conn = get_oracle_connection()
    cur = conn.cursor()
    # Fetch agent basic info
    cur.execute("""
        SELECT name, diagnosed, medication, bp_label, step_label, step_range_id, step_label, total_sleep_from, total_sleep_to, agent_duration, age, gender, race
        FROM agents
        WHERE id = :id
    """, id=agent_id)
    row = cur.fetchone()
    if not row:
        cur.close()
        conn.close()
        return None
    columns = [col[0].lower() for col in cur.description]
    agent_info = dict(zip(columns, row))

    # Fetch persona (stub: you may want to join a persona table or add logic)
    # For now, just use a placeholder
    agent_info["persona"] = "this person is conscientious, agreeable, and an introvert."

    # Fetch steps (average over last X days)
    cur.execute("""
        SELECT AVG(steps_count)
        FROM AGENT_STEPS_RANDOM_DATA
        WHERE agent_id = :id AND created_at >= SYSDATE - :days
    """, id=agent_id, days=days)
    steps_row = cur.fetchone()
    agent_info["steps"] = int(steps_row[0]) if steps_row and steps_row[0] is not None else None

    # Fetch sleep (average over last X days)
    cur.execute("""
        SELECT AVG(sleep_total)
        FROM AGENT_SLEEP_RANDOM_DATA
        WHERE agent_id = :id AND created_at >= SYSDATE - :days
    """, id=agent_id, days=days)
    sleep_row = cur.fetchone()
    agent_info["sleep"] = float(sleep_row[0]) if sleep_row and sleep_row[0] is not None else None

    cur.close()
    conn.close()
    return agent_info
# --- Heart Rate Range CRUD ---
@app.get("/settings/heart-rate")
def list_heart_rate_ranges(user=Depends(verify_token)):
    conn = get_oracle_connection()
    cur = conn.cursor()
    cur.execute("SELECT * FROM AGENT_HEART_RATE_RANGES ORDER BY id")
    columns = [col[0].lower() for col in cur.description]
    data = [dict(zip(columns, row)) for row in cur.fetchall()]
    cur.close()
    conn.close()
    return data

@app.post("/settings/heart-rate")
def create_heart_rate_range(item: dict = Body(...)):
    conn = get_oracle_connection()
    cur = conn.cursor()
    cur.execute("""
        INSERT INTO AGENT_HEART_RATE_RANGES
        (age_min, age_max, normal_range_min, normal_range_max, low_rhr_min, low_rhr_max, high_rhr_min,high_rhr_max)
        VALUES (:age_min, :age_max, :normal_range_min, :normal_range_max, :low_rhr_min, :low_rhr_max, :high_rhr_min, :high_rhr_max)
    """, item)
    conn.commit()
    cur.close()
    conn.close()
    return {"message": "Created"}

@app.put("/settings/heart-rate/{id}")
def update_heart_rate_range(id: int, item: dict = Body(...)):
    conn = get_oracle_connection()
    cur = conn.cursor()
    set_clause = ", ".join([f"{k} = :{k}" for k in item.keys()])
    item["id"] = id
    cur.execute(f"UPDATE AGENT_HEART_RATE_RANGES SET {set_clause} WHERE id = :id", item)
    conn.commit()
    cur.close()
    conn.close()
    return {"message": "Updated"}

@app.delete("/settings/heart-rate/{id}")
def delete_heart_rate_range(id: int):
    conn = get_oracle_connection()
    cur = conn.cursor()
    cur.execute("DELETE FROM AGENT_HEART_RATE_RANGES WHERE id = :id", id=id)
    conn.commit()
    cur.close()
    conn.close()
    return {"message": "Deleted"}

# --- BP Range CRUD ---
@app.get("/settings/bp")
def list_bp_ranges():
    conn = get_oracle_connection()
    cur = conn.cursor()
    cur.execute("SELECT * FROM AGENT_BP_RANGES ORDER BY id")
    columns = [col[0].lower() for col in cur.description]
    data = [dict(zip(columns, row)) for row in cur.fetchall()]
    cur.close()
    conn.close()
    return data

@app.post("/settings/bp")
def create_bp_range(item: dict = Body(...)):
    conn = get_oracle_connection()
    cur = conn.cursor()
    cur.execute("""
        INSERT INTO AGENT_BP_RANGES
        (age_min, age_max,normal_sys_min,normal_sys_max,normal_dia_min, normal_dia_max,elevated_sys_min, elevated_sys_max,elevated_dia_min, elevated_dia_max, stage1_sys_min,stage1_sys_max,stage1_dia_min, stage1_dia_max, stage2_sys_min,stage2_sys_max,stage2_dia_min, stage2_dia_max,crisis_sys_min,crisis_sys_max,crisis_dia_min, crisis_dia_max)
        VALUES (:age_min, :age_max, :normal_sys_min, :normal_sys_max, :normal_dia_min, :normal_dia_max, :elevated_sys_min, :elevated_sys_max, :elevated_dia_min, :elevated_dia_max, :stage1_sys_min, :stage1_sys_max, :stage1_dia_min, :stage1_dia_max, :stage2_sys_min, :stage2_sys_max, :stage2_dia_min, :stage2_dia_max, :crisis_sys_min, :crisis_sys_max, :crisis_dia_min, :crisis_dia_max)
    """, item)
    conn.commit()
    cur.close()
    conn.close()
    return {"message": "Created"}

@app.put("/settings/bp/{id}")
def update_bp_range(id: int, item: dict = Body(...)):
    # Remove 'id' from item if present, as it is an identity column and cannot be updated
    item = {k: v for k, v in item.items() if k != "id"}
    set_clause = ", ".join([f"{k} = :{k}" for k in item.keys()])
    item["id"] = id
    conn = get_oracle_connection()
    cur = conn.cursor()
    cur.execute(f"UPDATE AGENT_BP_RANGES SET {set_clause} WHERE id = :id", item)
    conn.commit()
    cur.close()
    conn.close()
    return {"message": "Updated"}

@app.delete("/settings/bp/{id}")
def delete_bp_range(id: int):
    conn = get_oracle_connection()
    cur = conn.cursor()
    cur.execute("DELETE FROM AGENT_BP_RANGES WHERE id = :id", id=id)
    conn.commit()
    cur.close()
    conn.close()
    return {"message": "Deleted"}

# --- SpO2 Range CRUD ---
@app.get("/settings/spo2")
def list_spo2_ranges():
    conn = get_oracle_connection()
    cur = conn.cursor()
    # Fix: Explicitly select columns and ROWID for Oracle
    cur.execute("SELECT id, status, spo2_min, spo2_max, typical_min, typical_max FROM AGENT_SPO2_RANGES ORDER BY status")
    columns = [col[0].lower() for col in cur.description]
    data = [dict(zip(columns, row)) for row in cur.fetchall()]
    cur.close()
    conn.close()
    return data

@app.post("/settings/spo2")
def create_spo2_range(item: dict = Body(...)):
    conn = get_oracle_connection()
    cur = conn.cursor()
    cur.execute("""
        INSERT INTO AGENT_SPO2_RANGES
        (status, spo2_min, spo2_max, typical_min, typical_max)
        VALUES (:status, :spo2_min, :spo2_max, :typical_min, :typical_max)
    """, item)
    conn.commit()
    cur.close()
    conn.close()
    return {"message": "Created"}

@app.put("/settings/spo2/{rowid}")
def update_spo2_range(rowid: str, item: dict = Body(...)):
    # Remove 'id' from item if present, as it is an identity column and cannot be updated
    item = {k: v for k, v in item.items() if k != "id"}
    set_clause = ", ".join([f"{k} = :{k}" for k in item.keys()])
    conn = get_oracle_connection()
    cur = conn.cursor()
    cur.execute(f"UPDATE AGENT_SPO2_RANGES SET {set_clause} WHERE id = '{rowid}'", item)
    conn.commit()
    cur.close()
    conn.close()
    return {"message": "Updated"}

@app.delete("/settings/spo2/{rowid}")
def delete_spo2_range(rowid: int):
    conn = get_oracle_connection()
    cur = conn.cursor()
    cur.execute(f"DELETE FROM AGENT_SPO2_RANGES WHERE ID = '{rowid}'")
    conn.commit()
    cur.close()
    conn.close()
    return {"message": "Deleted"}

# --- Steps Range CRUD ---
@app.get("/settings/steps")
def list_step_ranges():
    conn = get_oracle_connection()
    cur = conn.cursor()
    cur.execute("SELECT id, age_min, age_max, sedentary_min, sedentary_max, moderately_active_min, moderately_active_max, highly_active_min,highly_active_max FROM AGENT_STEP_RANGES ORDER BY age_min")
    columns = [col[0].lower() for col in cur.description]
    data = [dict(zip(columns, row)) for row in cur.fetchall()]
    cur.close()
    conn.close()
    return data

@app.post("/settings/steps")
def create_step_range(item: dict = Body(...)):
    conn = get_oracle_connection()
    cur = conn.cursor()
    cur.execute("""
        INSERT INTO AGENT_STEP_RANGES
        (age_min, age_max, sedentary_min, sedentary_max, moderately_active_min, moderately_active_max, highly_active_min,highly_active_max)
        VALUES (:age_min, :age_max, :sedentary_min, :sedentary_max, :moderately_active_min, :moderately_active_max, :highly_active_min,:highly_active_max)
    """, item)
    conn.commit()
    cur.close()
    conn.close()
    return {"message": "Created"}

@app.put("/settings/steps/{rowid}")
def update_step_range(rowid: str, item: dict = Body(...)):
    item = {k: v for k, v in item.items() if k != "id"}
    set_clause = ", ".join([f"{k} = :{k}" for k in item.keys()])
    conn = get_oracle_connection()
    cur = conn.cursor()
    cur.execute(f"UPDATE AGENT_STEP_RANGES SET {set_clause} WHERE id = '{rowid}'", item)
    conn.commit()
    cur.close()
    conn.close()
    return {"message": "Updated"}

@app.delete("/settings/steps/{rowid}")
def delete_step_range(rowid: int):
    conn = get_oracle_connection()
    cur = conn.cursor()
    cur.execute(f"DELETE FROM AGENT_STEP_RANGES WHERE ID = '{rowid}'")
    conn.commit()
    cur.close()
    conn.close()
    return {"message": "Deleted"}

# Update get_range_value to accept agent_age as an optional positional argument
def get_range_value(table, range_id, label, agent_age=None):
    conn = get_oracle_connection()
    cur = conn.cursor()
    if table == "AGENT_HEART_RATE_RANGES":
        cur.execute("SELECT normal_range_min, normal_range_max, low_rhr_min, low_rhr_max, high_rhr FROM AGENT_HEART_RATE_RANGES WHERE id = :id", id=range_id)
        row = cur.fetchone()
        if label == "Normal":
            min_val, max_val = row[0], row[1]
        elif label == "Low":
            min_val, max_val = row[2], row[3]
        elif label == "High":
            min_val, max_val = row[4], row[4]
        else:
            min_val, max_val = row[0], row[1]
    elif table == "AGENT_BP_RANGES":
        cur.execute("SELECT normal_sys_max, normal_dia_max, elevated_sys_max, elevated_dia_max, stage1_sys_max, stage1_dia_max, stage2_sys_max, stage2_dia_max, crisis_sys_max, crisis_dia_max FROM AGENT_BP_RANGES WHERE id = :id", id=range_id)
        row = cur.fetchone()
        if label == "Normal":
            min_val, max_val = row[0], row[1]
        elif label == "Elevated":
            min_val, max_val = row[2], row[3]
        elif label == "Stage 1":
            min_val, max_val = row[4], row[5]
        elif label == "Stage 2":
            min_val, max_val = row[6], row[7]
        elif label == "Crisis":
            min_val, max_val = row[8], row[9]
        else:
            min_val, max_val = row[0], row[1]
    elif table == "AGENT_STEP_RANGES":
        cur.execute("SELECT sedentary_min, sedentary_max, moderately_active_min, moderately_active_max, highly_active_min,highly_active_max FROM AGENT_STEP_RANGES WHERE id = :id", id=range_id)
        row = cur.fetchone()
        if label == "Sedentary":
            min_val, max_val = row[0], row[1]
        elif label == "Active":
            min_val, max_val = row[2], row[3]
        elif label == "Highly Active":
            min_val, max_val = row[4], row[4]
        else:
            min_val, max_val = row[0], row[1]
    elif table == "AGENT_SPO2_RANGES":
        cur.execute("SELECT spo2_min, spo2_max FROM AGENT_SPO2_RANGES WHERE id = :id", id=range_id)
        row = cur.fetchone()
        min_val, max_val = row[0], row[1]
    else:
        min_val, max_val = 0, 0
    cur.close()
    conn.close()
    return min_val, max_val

def random_sleep_state():
    return random.choice(['Light', 'Deep', 'Middle'])

def random_bool():
    return random.choice([0, 1])

    
@app.put("/agents/{agent_id}/status")
def toggle_status(agent_id: int):
    conn = get_oracle_connection()
    cur = conn.cursor()
    try:
        cur.execute("SELECT status FROM agents WHERE id = :id", {"id": agent_id})
        row = cur.fetchone()
        if not row:
            return {"error": f"Agent with ID {agent_id} not found"}
        current_status = row[0].lower() if row[0] else "inactive"
        new_status = "inactive" if current_status == "active" else "active"
        cur.execute(
            "UPDATE agents SET status = :status WHERE id = :id",
            {"status": new_status, "id": agent_id}
        )
        conn.commit()
        return {"message": f"Agent status updated to {new_status}", "status": new_status}
        
    except Exception as e:
        conn.rollback()
        return {"error": str(e)}

    finally:
        cur.close()
        conn.close()



@app.get("/settings/sleep")
def list_sleep_ranges():
    conn = get_oracle_connection()
    cur = conn.cursor()
    cur.execute("""
        SELECT id, sleep_stage, duration_min, duration_max
        FROM AGENT_SLEEP_RANGES
        ORDER BY sleep_stage
    """)
    cols = [c[0].lower() for c in cur.description]
    data = [dict(zip(cols, row)) for row in cur.fetchall()]
    cur.close()
    conn.close()
    return data




@app.post("/settings/sleep")
def create_sleep_range(item: dict = Body(...)):
    conn = get_oracle_connection()
    cur = conn.cursor()
    cur.execute("""
        INSERT INTO AGENT_SLEEP_RANGES (sleep_stage, duration_min, duration_max)
        VALUES (:stage, :mn, :mx)
    """, {
        "stage": item["sleep_stage"],
        "mn": item["duration_min"],
        "mx": item["duration_max"]
    })
    conn.commit()
    cur.close()
    conn.close()
    return {"message": "Created"}


@app.put("/settings/sleep/{stage}")
def update_sleep_range(stage: str, item: dict = Body(...)):
    conn = get_oracle_connection()
    cur = conn.cursor()
    cur.execute("""
        UPDATE AGENT_SLEEP_RANGES
        SET duration_min = :mn, duration_max = :mx
        WHERE sleep_stage = :stage
    """, {
        "stage": stage,
        "mn": item["duration_min"],
        "mx": item["duration_max"]
    })
    conn.commit()
    cur.close()
    conn.close()
    return {"message": "Updated"}

@app.delete("/settings/sleep/{id}")
def delete_sleep_range(id: int):
    conn = get_oracle_connection()
    cur = conn.cursor()
    cur.execute("DELETE FROM AGENT_SLEEP_RANGES WHERE id = :id", {"id": id})
    conn.commit()
    cur.close()
    conn.close()
    return {"message": "Deleted"}

def get_today_agents():
    conn = None
    cur = None
    try:
        conn = get_oracle_connection()
        cur = conn.cursor()
        query="""SELECT 
    a.id AS agent_id,
    'HEART_RATE' AS metric_type,
    a.hr_freq AS freq,
    a.agent_duration,
    a.heart_rate_label AS label,
    CASE 
        WHEN a.heart_rate_label = 'Normal' THEN hr.normal_range_min
        WHEN a.heart_rate_label = 'Low' THEN hr.low_rhr_min
        WHEN a.heart_rate_label = 'High' THEN hr.high_rhr_min
    END AS min_value,
    CASE 
        WHEN a.heart_rate_label = 'Normal' THEN hr.normal_range_max
        WHEN a.heart_rate_label = 'Low' THEN hr.low_rhr_max
        WHEN a.heart_rate_label = 'High' THEN hr.high_rhr_max
    END AS max_value,
    0 as min_value_1,
    0 as max_value_1,
    a.created_at
FROM AGENTS a
JOIN AGENT_HEART_RATE_RANGES hr
    ON a.hr_range_id = hr.id
WHERE a.status = 'active'

UNION ALL

SELECT 
    a.id AS agent_id,
    'BLOOD_PRESSURE' AS metric_type,
    a.bp_freq AS freq,
    a.agent_duration,
    a.bp_label AS label,
    CASE 
        WHEN a.bp_label = 'Normal' THEN r.normal_sys_min
        WHEN a.bp_label = 'Elevated' THEN r.elevated_sys_min
        WHEN a.bp_label = 'Stage 1' THEN r.stage1_sys_min
        WHEN a.bp_label = 'Stage 2' THEN r.stage2_sys_min
        WHEN a.bp_label = 'Crisis' THEN r.crisis_sys_min
        ELSE r.normal_sys_min
    END AS min_value,
    CASE 
        WHEN a.bp_label = 'Normal' THEN r.normal_sys_max
        WHEN a.bp_label = 'Elevated' THEN r.elevated_sys_max
        WHEN a.bp_label = 'Stage 1' THEN r.stage1_sys_max
        WHEN a.bp_label = 'Stage 2' THEN r.stage2_sys_max
        WHEN a.bp_label = 'Crisis' THEN r.crisis_sys_max
        ELSE r.normal_sys_max
    END AS max_value,
     CASE 
        WHEN a.bp_label = 'Normal' THEN r.normal_dia_min
        WHEN a.bp_label = 'Elevated' THEN r.elevated_dia_min
        WHEN a.bp_label = 'Stage 1' THEN r.stage1_dia_min
        WHEN a.bp_label = 'Stage 2' THEN r.stage2_dia_min
        WHEN a.bp_label = 'Crisis' THEN r.crisis_dia_min
        ELSE r.normal_sys_min
    END AS min_value_1,
    CASE 
        WHEN a.bp_label = 'Normal' THEN r.normal_dia_max
        WHEN a.bp_label = 'Elevated' THEN r.elevated_dia_max
        WHEN a.bp_label = 'Stage 1' THEN r.stage1_dia_max
        WHEN a.bp_label = 'Stage 2' THEN r.stage2_dia_max
        WHEN a.bp_label = 'Crisis' THEN r.crisis_dia_max
        ELSE r.normal_dia_max
    END AS max_value_1,
    a.created_at
FROM AGENTS a
JOIN AGENT_BP_RANGES r
    ON a.bp_range_id = r.id
WHERE a.status = 'active'

UNION ALL

SELECT 
    a.id AS agent_id,
    'SPO2' AS metric_type,
    a.spo2_freq AS freq,
    a.agent_duration,
    a.spo2_label AS label,
   
    CASE 
        WHEN a.spo2_label = 'Normal' THEN r.spo2_min
        WHEN a.spo2_label = 'Slight Low' THEN r.spo2_min
        WHEN a.spo2_label = 'Low / Risk Zone' THEN r.spo2_min
        WHEN a.spo2_label = 'Critical / Severe Risk' THEN r.spo2_min
        ELSE r.spo2_min
    END AS min_value,

    CASE 
        WHEN a.spo2_label = 'Normal' THEN r.spo2_max
        WHEN a.spo2_label = 'Slight Low' THEN r.spo2_max
        WHEN a.spo2_label = 'Low / Risk Zone' THEN r.spo2_max
        WHEN a.spo2_label = 'Critical / Severe Risk' THEN r.spo2_max
        ELSE r.spo2_max
    END AS max_value,

    CASE 
        WHEN a.spo2_label = 'Normal' THEN r.typical_min
        WHEN a.spo2_label = 'Slight Low' THEN r.typical_min
        WHEN a.spo2_label = 'Low / Risk Zone' THEN r.typical_min
        WHEN a.spo2_label = 'Critical / Severe Risk' THEN r.typical_min
        ELSE r.typical_min
    END AS min_value_1,

    CASE 
        WHEN a.spo2_label = 'Normal' THEN r.typical_max
        WHEN a.spo2_label = 'Slight Low' THEN r.typical_max
        WHEN a.spo2_label = 'Low / Risk Zone' THEN r.typical_max
        WHEN a.spo2_label = 'Critical / Severe Risk' THEN r.typical_max
        ELSE r.typical_max
    END AS max_value_1,
    a.created_at
FROM AGENTS a
JOIN AGENT_SPO2_RANGES r
    ON a.spo2_range_id = r.id
WHERE a.status = 'active'

UNION ALL

SELECT 
    a.id AS agent_id,
    'STEPS' AS metric_type,
    a.step_freq AS freq,
    a.agent_duration,
    a.step_label AS label,
    CASE 
        WHEN a.step_label = 'Sedentary' THEN r.sedentary_min
        WHEN a.step_label = 'Moderately' THEN r.moderately_active_min
        WHEN a.step_label = 'Highly Active' THEN r.highly_active_min
    END AS min_value,
    CASE 
        WHEN a.step_label = 'Sedentary' THEN r.sedentary_max
        WHEN a.step_label = 'Moderately' THEN r.moderately_active_max
        WHEN a.step_label = 'Highly Active' THEN r.highly_active_max
    END AS max_value,
    0 as min_value_1,
    0 as max_value_1,
    a.created_at
FROM AGENTS a
JOIN AGENT_STEP_RANGES r
    ON a.age BETWEEN r.age_min AND r.age_max
WHERE a.status = 'active'
"""
        cur.execute(query)
        result = cur.fetchall()
        print("gaya",result)
        return result
    except Exception as e:
        print("âŒ Error fetching agents:", e)
        return []
    finally:
        if cur:
            cur.close()
        if conn:
            conn.close()


def update_agent_weights():
    try:
        conn = get_oracle_connection()
        cur = conn.cursor()

        cur.execute("""
            SELECT id, weight, weight_changed_from, weight_changed_to,
                   weight_change_type, weight_freq, agent_duration, created_at
            FROM agents
            WHERE status = 'active'
        """)
        agents = cur.fetchall()

        now = datetime.now()

        for (agent_id, initial_weight, w_from, w_to, change_type,
             weight_freq, agent_duration, created_at) in agents:

            # 1. Check duration validity
            expiry = created_at + timedelta(days=agent_duration)
            if now > expiry:
                print(f"â›” Agent {agent_id}: Duration completed")
                continue

            # 2. How many days passed?
            days_passed = (now.date() - created_at.date()).days

            # 3. Only insert on frequency day
            if days_passed % weight_freq != 0:
                continue

            # 4. Only insert exactly at created_at minute
            if not (now.hour == created_at.hour and now.minute == created_at.minute):
                print(f"â³ Agent {agent_id}: Waiting for time "
                      f"{created_at.hour}:{created_at.minute}")
                continue

            # 5. Generate random weight change
            random_value = round(random.uniform(w_from, w_to), 1)

            if change_type == "Increase":
                new_weight = initial_weight + random_value
            elif change_type == "Decrease":
                new_weight = initial_weight - random_value
            elif change_type == "Random":
                sign = random.choice([-1, 1])
                new_weight = initial_weight + (sign * random_value)
            else:
                new_weight = initial_weight

            new_weight = round(new_weight, 2)

            # 6. Insert
            cur.execute("""
                INSERT INTO AGENT_WEIGHT_RANDOM_DATA 
                (agent_id, weight, created_date)
                VALUES (:agent_id, :weight, SYSDATE)
            """, {"agent_id": agent_id, "weight": new_weight})

            conn.commit()
            print(f"âœ… Agent {agent_id}: Weight inserted â†’ {new_weight}")

    except Exception as e:
        print(f"âŒ Error: {e}")
        conn.rollback()
    finally:
        cur.close()
        conn.close()

def active_status_update(agent_id):
    """Mark a specific agent as inactive."""
    conn = None
    cur = None
    try:
        conn = get_oracle_connection()
        cur = conn.cursor()
        cur.execute("""
            UPDATE AGENTS
            SET status = 'inactive'
            WHERE id = :agent_id
        """, {"agent_id": agent_id})
        conn.commit()
        print(f"ðŸŸ¡ Agent {agent_id} marked inactive (duration expired).")
    except Exception as e:
        if conn:
            conn.rollback()
        print(f"âŒ Error updating status for Agent {agent_id}: {e}")
    finally:
        if cur:
            cur.close()
        if conn:
            conn.close()


def generate_today_agents_hr():
    """Generate HR reading only when schedule time matches current time."""
    try:
        agents = get_today_agents()
        now = datetime.now()
        # rounded_minutes = now.minute - (now.minute % 5)

        for agent_id,metric_type, hr_freq, agent_freq,label, min_value, max_value,min_value_1,max_value_1, created_at in agents:
            expiry_date = created_at + timedelta(days=agent_freq)
            
            # ðŸ”¹ If agentâ€™s active duration (5 days) is over â†’ deactivate
            if now > expiry_date:
                active_status_update(agent_id)
                print(f"ðŸŸ¡ Agent {agent_id} marked inactive (5-day duration ended).")
                continue
            else:
                freq = hr_freq
                interval_hours = 24 / freq

                today = now.date()
                day_start = datetime.combine(today, datetime.min.time())
                schedule_times = [
                    day_start + timedelta(hours=i * interval_hours)
                    for i in range(freq)
                ]

                # Check if current time is within Â±1 minute of a scheduled slot
                matched_slots = [
                    slot for slot in schedule_times
                    if (now - timedelta(minutes=1)) <= slot <= now
                ]

                if matched_slots:
                    slot_time = matched_slots[0]
                    value_1 = 0
                    if metric_type == "HEART_RATE":
                        value = round(random.uniform(min_value, max_value), 2)
                        generate_agent_hr(agent_id,value,value_1,slot_time,metric_type)
                    elif metric_type == "STEPS":
                        value = round(random.uniform(min_value/freq,max_value/freq), 2)
                        generate_agent_hr(agent_id,value,value_1,slot_time,metric_type)
                    elif metric_type == "BLOOD_PRESSURE":
                        print("min_value_1",max_value_1,min_value_1)
                        value = round(random.uniform(min_value, max_value), 2)
                        value_1= round(random.uniform(min_value_1, max_value_1), 2)
                        generate_agent_hr(agent_id,value,value_1,slot_time,metric_type)
                    elif metric_type == "SPO2":
                        value = round(random.uniform(min_value, max_value), 2)
                        value_1 = round(random.uniform(min_value_1, max_value_1), 2)
                        generate_agent_hr(agent_id, value, value_1, slot_time, metric_type)
                    else:
                        print(f"âš  Unknown metric type: {metric_type}")

                else:
                    print(f"â­ Agent {agent_id}: No match at {matched_slots}")

    except Exception as e:
        print(f"âŒ Error in generate_today_agents_hr: {e}")

def generate_agent_hr(agent_id, value, value1, created_at, metric_type):
    """Insert a single metric record for the given agent."""
    conn = get_oracle_connection()
    cur = conn.cursor()
    try:
        if metric_type == "HEART_RATE":
            cur.execute("""
                INSERT INTO AGENT_HR_RANDOM_DATA (agent_id, heart_rate_value, created_at)
                VALUES (:agent_id, :heart_rate_value, :created_at)
            """, {
                "agent_id": agent_id,
                "heart_rate_value": value,
                "created_at": created_at
            })

        elif metric_type == "STEPS":
            cur.execute("""
                INSERT INTO AGENT_STEPS_RANDOM_DATA (agent_id, steps_count, created_at)
                VALUES (:agent_id, :steps_count, :created_at)
            """, {
                "agent_id": agent_id,
                "steps_count": value,
                "created_at": created_at
            })

        elif metric_type == "BLOOD_PRESSURE":
            cur.execute("""
                INSERT INTO AGENT_BP_RANDOM_DATA (agent_id, systolic_value, diastolic_value, created_at)
                VALUES (:agent_id, :systolic_value, :diastolic_value, :created_at)
            """, {
                "agent_id": agent_id,
                "systolic_value": value,
                "diastolic_value": value1,
                "created_at": created_at
            })

        elif metric_type == "SPO2":
            cur.execute("""
                INSERT INTO AGENT_SPO2_RANDOM_DATA (agent_id, spo2_value, typical_value, created_at)
                VALUES (:agent_id, :spo2_value, :typical_value, :created_at)
            """, {
                "agent_id": agent_id,
                "spo2_value": value,
                "typical_value": value1,
                "created_at": created_at
            })

        conn.commit()
        print(f"âœ… Inserted {metric_type} data for Agent {agent_id} at {created_at}")

    except Exception as e:
        conn.rollback()
        print(f"âŒ Error inserting {metric_type} data: {e}")

    finally:
        cur.close()
        conn.close()
        
@app.post("/agents/{agent_id}/generate-data")
def generate_data_for_all_agents(agent_id: int):
    conn = get_oracle_connection()
    cur = conn.cursor()

    # Fetch active agent
    cur.execute(
        "SELECT * FROM agents WHERE id = :id",
        {"id": agent_id}
    )

    columns = [col[0].lower() for col in cur.description]
    agents = [dict(zip(columns, row)) for row in cur.fetchall()]

    cur.close()
    conn.close()

    if not agents:
        return {"message": f"No active agent found with ID {agent_id}"}

    generated_data = []

    # Loop through agent (usually 1)
    for agent in agents:
        conn2 = get_oracle_connection()
        cur2 = conn2.cursor()
        cur2.execute("""
               SELECT 
        TO_CHAR(TRUNC(created_date, 'MI'), 'YYYY-MM-DD HH24:MI') AS "Created Date",
        "Heart Rate (BPM)",
        "Systolic (mmHg)",
        "Diastolic (mmHg)",
        "SPO2 (%)",
        "Steps",
        NVL("Weight (lbs)", :weight)          AS "Weight (lbs)",
        "Light Sleep",
        "Deep Sleep",
        "Middle Sleep",
        "Total Sleep"
    
    FROM (
        SELECT 
            created_date,
    
            "Heart Rate (BPM)",
    
            "Systolic (mmHg)",
    
            "Diastolic (mmHg)",
    
           "SPO2 (%)",
            "Steps",
            LAST_VALUE(NULLIF("Weight (lbs)", 0)) 
                IGNORE NULLS OVER (ORDER BY created_date) AS "Weight (lbs)",
    
            "Light Sleep",
            "Deep Sleep",
           "Middle Sleep",
            "Total Sleep"
    
        FROM (
            SELECT 
                TRUNC(created_date, 'MI') AS created_date,
                SUM("Heart Rate (BPM)")     AS "Heart Rate (BPM)",
                SUM("Systolic (mmHg)")      AS "Systolic (mmHg)",
                SUM("Diastolic (mmHg)")     AS "Diastolic (mmHg)",
                SUM("SPO2 (%)")             AS "SPO2 (%)",
                SUM("Steps")                AS "Steps",
                SUM("Weight (lbs)")         AS "Weight (lbs)",
                SUM("Light Sleep")          AS "Light Sleep",
                SUM("Deep Sleep")           AS "Deep Sleep",
                SUM("Middle Sleep")         AS "Middle Sleep",
                SUM("Total Sleep")          AS "Total Sleep"
            FROM (
                -- HR
                SELECT 
                    created_at AS created_date,
                    HEART_RATE_VALUE AS "Heart Rate (BPM)",
                    0 AS "Systolic (mmHg)",
                    0 AS "Diastolic (mmHg)",
                    0 AS "SPO2 (%)",
                    0 AS "Steps",
                    0 AS "Weight (lbs)",
                    0 AS "Light Sleep",
                    0 AS "Deep Sleep",
                    0 AS "Middle Sleep",
                    0 AS "Total Sleep"
                FROM AGENT_HR_RANDOM_DATA
                WHERE agent_id = :agent_id
    
                UNION ALL
    
                -- BP
                SELECT 
                    created_at AS created_date,
                    0 AS "Heart Rate (BPM)",
                    systolic_value AS "Systolic (mmHg)",
                    diastolic_value AS "Diastolic (mmHg)",
                    0 AS "SPO2 (%)",
                    0 AS "Steps",
                    0 AS "Weight (lbs)",
                    0 AS "Light Sleep",
                    0 AS "Deep Sleep",
                    0 AS "Middle Sleep",
                    0 AS "Total Sleep"
                FROM AGENT_BP_RANDOM_DATA
                WHERE agent_id =:agent_id
    
                UNION ALL
    
                -- SPO2
                SELECT 
                    created_at AS created_date,
                    0 AS "Heart Rate (BPM)",
                    0 AS "Systolic (mmHg)",
                    0 AS "Diastolic (mmHg)",
                    spo2_value AS "SPO2 (%)",
                    0 AS "Steps",
                    0 AS "Weight (lbs)",
                    0 AS "Light Sleep",
                    0 AS "Deep Sleep",
                    0 AS "Middle Sleep",
                    0 AS "Total Sleep"
                FROM AGENT_SPO2_RANDOM_DATA
                WHERE agent_id =:agent_id
    
                UNION ALL
    
                -- STEPS
                SELECT 
                    created_at AS created_date,
                    0 AS "Heart Rate (BPM)",
                    0 AS "Systolic (mmHg)",
                    0 AS "Diastolic (mmHg)",
                    0 AS "SPO2 (%)",
                    steps_count AS "Steps",
                    0 AS "Weight (lbs)",
                    0 AS "Light Sleep",
                    0 AS "Deep Sleep",
                    0 AS "Middle Sleep",
                    0 AS "Total Sleep"
                FROM AGENT_STEPS_RANDOM_DATA
                WHERE agent_id = :agent_id
    
                UNION ALL
    
                -- WEIGHT
                SELECT 
                    created_date,
                    0 AS "Heart Rate (BPM)",
                    0 AS "Systolic (mmHg)",
                    0 AS "Diastolic (mmHg)",
                    0 AS "SPO2 (%)",
                    0 AS "Steps",
                    weight AS "Weight (lbs)",
                    0 AS "Light Sleep",
                    0 AS "Deep Sleep",
                    0 AS "Middle Sleep",
                    0 AS "Total Sleep"
                FROM AGENT_WEIGHT_RANDOM_DATA
                WHERE agent_id = :agent_id
    
                UNION ALL
    
                -- SLEEP
                SELECT 
                    created_at AS created_date,
                    0 AS "Heart Rate (BPM)",
                    0 AS "Systolic (mmHg)",
                    0 AS "Diastolic (mmHg)",
                    0 AS "SPO2 (%)",
                    0 AS "Steps",
                    0 AS "Weight (lbs)",
                    light_sleep AS "Light Sleep",
                    deep_sleep AS "Deep Sleep",
                    middle_sleep AS "Middle Sleep",
                    sleep_total AS "Total Sleep"
                FROM AGENT_SLEEP_RANDOM_DATA
                WHERE agent_id = :agent_id
            )
            GROUP BY TRUNC(created_date, 'MI')
        )
    ) t ORDER BY created_date DESC
            """, {"agent_id": agent_id,  "weight": agent["weight"]})
    #     cur2.execute("""
    #         SELECT 
    #             TO_CHAR(TRUNC(created_date, 'MI'), 'YYYY-MM-DD HH24:MI') as "Created Date",
    #             SUM("Heart Rate (BPM)") AS "Heart Rate (BPM)",
    #             SUM("Systolic (mmHg)") AS "Systolic (mmHg)",
    #             SUM("Diastolic (mmHg)") AS "Diastolic (mmHg)",
    #             SUM("SPO2 (%)") AS "SPO2 (%)",
    #             SUM("Steps") AS "Steps",
    #             SUM("Weight (lbs)") AS "Weight (lbs)",
    #             SUM("Light Sleep") AS "Light Sleep",
    #             SUM("Deep Sleep") AS "Deep Sleep",
    #             SUM("Middle Sleep") AS "Middle Sleep",
    #             SUM("Total Sleep") AS "Total Sleep"
    #         FROM (
    #             -- HR
    #             SELECT 
    #                 created_at AS created_date,
    #                 HEART_RATE_VALUE AS "Heart Rate (BPM)",
    #                 0 AS "Systolic (mmHg)",
    #                 0 AS "Diastolic (mmHg)",
    #                 0 AS "SPO2 (%)",
    #                 0 AS "Steps",
    #                 0 AS "Weight (lbs)",
    #                 0 AS "Light Sleep",
    #                 0 AS "Deep Sleep",
    #                 0 AS "Middle Sleep",
    #                 0 AS "Total Sleep"
    #             FROM AGENT_HR_RANDOM_DATA
    #             WHERE agent_id = :agent_id

    #             UNION ALL

    #             -- BP
    #             SELECT 
    #                 created_at AS created_date,
    #                 0 AS "Heart Rate (BPM)",
    #                 systolic_value AS "Systolic (mmHg)",
    #                 diastolic_value AS "Diastolic (mmHg)",
    #                 0 AS "SPO2 (%)",
    #                 0 AS "Steps",
    #                 0 AS "Weight (lbs)",
    #                 0 AS "Light Sleep",
    #                 0 AS "Deep Sleep",
    #                 0 AS "Middle Sleep",
    #                 0 AS "Total Sleep"
    #             FROM AGENT_BP_RANDOM_DATA
    #             WHERE agent_id = :agent_id

    #             UNION ALL

    #             -- SPO2
    #             SELECT 
    #                 created_at AS created_date,
    #                 0 AS "Heart Rate (BPM)",
    #                 0 AS "Systolic (mmHg)",
    #                 0 AS "Diastolic (mmHg)",
    #                 spo2_value AS "SPO2 (%)",
    #                 0 AS "Steps",
    #                 0 AS "Weight (lbs)",
    #                 0 AS "Light Sleep",
    #                 0 AS "Deep Sleep",
    #                 0 AS "Middle Sleep",
    #                 0 AS "Total Sleep"
    #             FROM AGENT_SPO2_RANDOM_DATA
    #             WHERE agent_id = :agent_id

    #             UNION ALL

    #             -- STEPS
    #             SELECT 
    #                 created_at AS created_date,
    #                 0 AS "Heart Rate (BPM)",
    #                 0 AS "Systolic (mmHg)",
    #                 0 AS "Diastolic (mmHg)",
    #                 0 AS "SPO2 (%)",
    #                 steps_count AS "Steps",
    #                 0 AS "Weight (lbs)",
    #                 0 AS "Light Sleep",
    #                 0 AS "Deep Sleep",
    #                 0 AS "Middle Sleep",
    #                 0 AS "Total Sleep"
    #             FROM AGENT_STEPS_RANDOM_DATA
    #             WHERE agent_id = :agent_id

    #             UNION ALL

    #             -- WEIGHT
    #             SELECT 
    #                 created_date AS created_date,
    #                 0 AS "Heart Rate (BPM)",
    #                 0 AS "Systolic (mmHg)",
    #                 0 AS "Diastolic (mmHg)",
    #                 0 AS "SPO2 (%)",
    #                 0 AS "Steps",
    #                 weight AS "Weight (lbs)",
    #                 0 AS "Light Sleep",
    #                 0 AS "Deep Sleep",
    #                 0 AS "Middle Sleep",
    #                 0 AS "Total Sleep"
    #             FROM AGENT_WEIGHT_RANDOM_DATA
    #             WHERE agent_id = :agent_id

    #             UNION ALL

    #             -- SLEEP
    #             SELECT 
    #                 created_at AS created_date,
    #                 0 AS "Heart Rate (BPM)",
    #                 0 AS "Systolic (mmHg)",
    #                 0 AS "Diastolic (mmHg)",
    #                 0 AS "SPO2 (%)",
    #                 0 AS "Steps",
    #                 0 AS "Weight (lbs)",
    #                 light_sleep AS "Light Sleep",
    #                 deep_sleep AS "Deep Sleep",
    #                 middle_sleep AS "Middle Sleep",
    #                 sleep_total AS "Total Sleep"
    #             FROM AGENT_SLEEP_RANDOM_DATA
    #             WHERE agent_id = :agent_id
    #         )
    #          GROUP BY TRUNC(created_date, 'MI')
    # ORDER BY TRUNC(created_date, 'MI') DESC
    #     """, {"agent_id": agent_id})

        rows = cur2.fetchall()
        col_names = [col[0] for col in cur2.description]

        for row in rows:
            generated_data.append(dict(zip(col_names, row)))

        cur2.close()
        conn2.close()

    return {"data": generated_data}

# def generate_daily_sleep():
#     conn = get_oracle_connection()
#     cur = conn.cursor()

#     cur.execute("""
#         SELECT id, created_at 
#         FROM AGENTS 
#         WHERE status = 'active'
#     """)

#     agents = cur.fetchall()
#     today = date.today()

#     for agent_id, created_at in agents:
#         generate_sleep_for_agent(agent_id, created_at)

#     cur.close()
#     conn.close()

def cron_generate_random_sleep():
    try:
        now = datetime.now()
        current_time = now.time()

        # âœ… Sleep should be inserted ONLY at 00:20 and 13:20
        allowed_times = [(6,1), (23,59)]  # (hour, minute)

        if (current_time.hour, current_time.minute) not in allowed_times:
            print(f"â­ Skipping cron_generate_random_sleep: Not allowed time {current_time}")
            return
        time_ratio_map = {
            (6, 1): 3 / 11,   # e.g. late-night run
            (23, 59):   8 / 11,   # e.g. morning run
        }
        ratio = time_ratio_map[(current_time.hour, current_time.minute)]
        conn = get_oracle_connection()
        cur = conn.cursor()

        # Fetch active agents
        cur.execute("SELECT id, created_at, total_sleep_from, total_sleep_to FROM agents WHERE status='active'")
        agents = cur.fetchall()
        if not agents:
            print("No active agents.")
            return

        # Fetch sleep ranges
        cur.execute("""
            SELECT sleep_stage, duration_min, duration_max
            FROM AGENT_SLEEP_RANGES
            WHERE sleep_stage IN ('Deep Sleep', 'Light Sleep', 'Middle Sleep')
        """)
        sleep_ranges = {stage: (dmin, dmax) for stage, dmin, dmax in cur.fetchall()}

        for agent_id, created_at, sleep_from, sleep_to in agents:

            created_today = now.replace(
                hour=created_at.hour,
                minute=created_at.minute,
                second=created_at.second,
                microsecond=0
            )

            # Default values if ranges missing
            deep_min1, deep_max1 = sleep_ranges.get("Deep Sleep", (1, 2))
            light_min1, light_max1 = sleep_ranges.get("Light Sleep", (1, 2))
            middle_min1, middle_max1 = sleep_ranges.get("Middle Sleep", (1, 2))

            # Calculate min/max proportionally
            deep_min = (deep_min1 / 6) * sleep_from
            deep_max = (deep_max1 / 9) * sleep_to
            light_min = (light_min1 / 6) * sleep_from
            light_max = (light_max1 / 9) * sleep_to
            middle_min = (middle_min1 / 6) * sleep_from
            middle_max = (middle_max1 / 9) * sleep_to

            # Generate random sleep data
            deep_sleep = round(random.uniform(deep_min, deep_max)*ratio, 2)
            light_sleep = round(random.uniform(light_min , light_max)*ratio, 2)
            middle_sleep = round(random.uniform(middle_min, middle_max)*ratio, 2)
            total_sleep = round(deep_sleep + light_sleep + middle_sleep, 2)

            created_at_str = now.strftime("%Y-%m-%d %H:%M:%S")

            # Insert sleep entry
            cur.execute("""
                INSERT INTO AGENT_SLEEP_RANDOM_DATA 
                (AGENT_ID, DEEP_SLEEP, LIGHT_SLEEP, MIDDLE_SLEEP, SLEEP_TOTAL, CREATED_AT)
                VALUES (:agent_id, :deep_sleep, :light_sleep, :middle_sleep, :sleep_total,
                TO_DATE(:created_at, 'YYYY-MM-DD HH24:MI:SS'))
            """, {
                "agent_id": agent_id,
                "deep_sleep": deep_sleep,
                "light_sleep": light_sleep,
                "middle_sleep": middle_sleep,
                "sleep_total": total_sleep,
                "created_at": created_at_str
            })

            conn.commit()
            print(f"âœ” Random sleep inserted for agent {agent_id} at {created_at_str}")

        cur.close()
        conn.close()

    except Exception as e:
        print("Error in cron_generate_random_sleep:", e)


# =================================================================
# --- RAG Nudge System ---
# CREATE TABLE AGENT_NUDGE_AUDIT (
#     id NUMBER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
#     agent_id NUMBER,
#     query_text CLOB,
#     nudge_text CLOB,
#     created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
# );

# --- Static Test Queries ---
TEST_QUERIES = [
    {
        "id": 1,
        "name": "Test-Query1",
        "query": (
            "Produce a short Cognitive Behavioral Therapy Message for a person named Adam who has been diagnosed with Hypertension, "
            "is on hypertension medicine, currently does not have high blood pressure, walks 2000 steps per day and is experiencing poor sleep. "
            "In addition, consider the persona of this individual.  The persona is that this person is highly neurotic and scored low on agreeableness but high on openness."
        ),
    },
    {
        "id": 2,
        "name": "Test-Query2",
        "query": (
            "Produce a short Cognitive Behavioral Therapy Message for a person named Ryan who has been diagnosed with Hypertension, "
            "is not taking hypertension medicine, currently has Stage 2 high blood pressure, walks 7000 steps per day and is experiencing poor sleep. "
            "In addition, consider the persona of this individual.  The persona is that this person is highly conscientious and highly agreeable and is an introvert."
        ),
    },
    {
        "id": 3,
        "name": "Test-Query3",
        "query": (
            "Produce a short Cognitive Behavioral Therapy Message for a person named Jordan who has not been diagnosed with Hypertension, "
            "is not on hypertension medicine, currently does have high blood pressure, walks 10000 steps per day and is experiencing poor sleep. "
            "In addition, consider the persona of this individual.  The persona is that this person is somewhat neurotic, is an extravert, is not very conscientious and is impulsive."
        ),
    },
    {
        "id": 4,
        "name": "Test-Query4",
        "query": (
            "Produce a short Cognitive Behavioral Therapy Message for a person named Aria who has not been diagnosed with Hypertension, "
            "is on not on medicine, currently does not have borderline high blood pressure, walks 4000 steps per day and is experiencing good sleep. "
            "In addition, consider the persona of this individual.  The persona is that this person is imaginative, goal oriented, sociable, but also can be moody and anxious."
        ),
    },
    {
        "id": 5,
        "name": "Test-Query5",
        "query": (
            "Produce a short Cognitive Behavioral Therapy Message for a person named Rex who has been diagnosed with Hypertension and diabetes, "
            "is on medicine for both chronic conditions, currently does not have high blood pressure, walks 7000 steps per day and is experiencing average sleep. "
            "In addition, consider the persona of this individual.  The persona is that this person is he prefers routine, impulsive, sociable, anxious, and empathetic."
        ),
    },
]

    
# @app.get("/nudge/test-queries")
# def get_test_queries(agent_id: int = Query(...), days: int = Query(7)):
#     """
#     Dynamically generate a CBT prompt for the selected agent using their data.
#     """
#     agent_info = get_agent_persona_and_health(agent_id, days)
#     if not agent_info:
#         raise HTTPException(status_code=404, detail="Agent not found")

#     # Compose the prompt
#     prompt = (
#         f"Produce a short Cognitive Behavioral Therapy Message for a person named {agent_info['name']} "
#         f"who has been diagnosed with {agent_info['diagnosed'] or 'unknown'}, "
#         f"is {'on' if (agent_info['medication'] or '').lower() in ['yes', 'on'] else 'not on'} hypertension medicine, "
#         f"currently has {agent_info['bp_label'] or 'unknown'} blood pressure, "
#         f"walks {agent_info['steps'] or 'unknown'} steps per day and is experiencing "
#         f"{'poor' if float(agent_info['sleep'] or 0) < 6 else 'good'} sleep. "
#         f"In addition, consider the persona of this individual. The persona is that {agent_info['persona']}"
#     )

#     return {
#         "id": agent_id,
#         "name": f"CBT-Query-{agent_info['name']}",
#         "query": prompt
#     }

# --- Static Test Queries provided by client ---
CLIENT_STATIC_QUERIES = {
    1: "Produce a short Cognitive Behavioral Therapy Message for a person named Adam who has been diagnosed with Hypertension, is on hypertension medicine, currently does not have high blood pressure, walks 2000 steps per day and is experiencing poor sleep. In addition, consider the persona of this individual.  The persona is that this person is highly neurotic and scored low on agreeableness but high on openness.",
    2: "Produce a short Cognitive Behavioral Therapy Message for a person named Ryan who has been diagnosed with Hypertension, is not taking hypertension medicine, currently has Stage 2 high blood pressure, walks 7000 steps per day and is experiencing poor sleep. In addition, consider the persona of this individual.  The persona is that this person is highly conscientious and highly agreeable and is an introvert.",
    3: "Produce a short Cognitive Behavioral Therapy Message for a person named Jordan who has not been diagnosed with Hypertension, is not on hypertension medicine, currently does have high blood pressure, walks 10000 steps per day and is experiencing poor sleep. In addition, consider the persona of this individual.  The persona is that this person is somewhat neurotic, is an extravert, is not very conscientious and is impulsive.",
    4: "Produce a short Cognitive Behavioral Therapy Message for a person named Aria who has not been diagnosed with Hypertension, is on not on medicine, currently does not have borderline high blood pressure, walks 4000 steps per day and is experiencing good sleep. In addition, consider the persona of this individual.  The persona is that this person is imaginative, goal oriented, sociable, but also can be moody and anxious.",
    5: "Produce a short Cognitive Behavioral Therapy Message for a person named Rex who has been diagnosed with Hypertension and diabetes, is on medicine for both chronic conditions, currently does not have high blood pressure, walks 7000 steps per day and is experiencing average sleep. In addition, consider the persona of this individual.  The persona is that this person is he prefers routine, impulsive, sociable, anxious, and empathetic.",
}

@app.get("/nudge/test-queries")
def get_nudge_query(
    agent_id: int = Query(...),
    days: int = Query(1),
    user=Depends(verify_token),
    static_id: int = Query(None),
    format: str = Query("json"),
):
    # Option A: User wants one of the 5 specific client test queries
    if static_id and static_id in CLIENT_STATIC_QUERIES:
        return {"query": CLIENT_STATIC_QUERIES[static_id], "is_static": True}

    # --- Programmatic agent query ---
    format_type = format if format in ("json", "text") else "json"

    conn = get_oracle_connection()
    cur = conn.cursor()
    # 1. Fetch Agent Health Context over the last X days
    cur.execute("""
        SELECT a.name, a.diagnosed, a.medication, a.bp_label, a.neuroticism, a.openness, a.agreeableness, a.conscientiousness, a.extroversion,
               (SELECT AVG(steps_count) FROM AGENT_STEPS_RANDOM_DATA 
                WHERE agent_id = a.id AND created_at >= SYSDATE - :days) as avg_steps,
               (SELECT AVG(sleep_total) FROM AGENT_SLEEP_RANDOM_DATA 
                WHERE agent_id = a.id AND created_at >= SYSDATE - :days) as avg_sleep
        FROM agents a WHERE a.id = :id
    """, {"days": days, "id": agent_id})
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Agent not found")
    name, diag, med, bp, neuroticism, openness, agreeableness, conscientiousness, extroversion, steps, sleep = row

    # --- Fetch metrics for the selected days ---
    # Blood Pressure
    cur.execute("""
        SELECT TO_CHAR(created_at, 'HH24:MI'), systolic_value, diastolic_value
        FROM AGENT_BP_RANDOM_DATA
        WHERE agent_id = :id AND created_at >= SYSDATE - :days
        ORDER BY created_at
    """, {"id": agent_id, "days": days})
    bp_metrics = [{"time": t, "value": f"{sys}/{dia}"} for t, sys, dia in cur.fetchall()]

    # Heart Rate
    cur.execute("""
        SELECT TO_CHAR(created_at, 'HH24:MI'), heart_rate_value
        FROM AGENT_HR_RANDOM_DATA
        WHERE agent_id = :id AND created_at >= SYSDATE - :days
        ORDER BY created_at
    """, {"id": agent_id, "days": days})
    hr_metrics = [{"time": t, "bpm": v} for t, v in cur.fetchall()]

    # Sleep
    cur.execute("""
        SELECT deep_sleep, light_sleep, middle_sleep, sleep_total
        FROM AGENT_SLEEP_RANDOM_DATA
        WHERE agent_id = :id AND created_at >= SYSDATE - :days
        ORDER BY created_at DESC FETCH FIRST 1 ROWS ONLY
    """, {"id": agent_id, "days": days})
    sleep_row = cur.fetchone()
    sleep_metrics = {}
    if sleep_row:
        sleep_metrics = {
            "deep": f"{sleep_row[0]}h",
            "light": f"{sleep_row[1]}h",
            "middle": f"{sleep_row[2]}h",
            "total": f"{sleep_row[3]}h"
        }

    # Steps
    cur.execute("""
        SELECT SUM(steps_count)
        FROM AGENT_STEPS_RANDOM_DATA
        WHERE agent_id = :id AND created_at >= SYSDATE - :days
    """, {"id": agent_id, "days": days})
    steps_total = cur.fetchone()[0] or 0

    # Persona traits
    # persona_traits = {
    #     "neuroticism": f"{neuroticism}%" if neuroticism is not None else "",
    #     "openness": f"{openness}%" if openness is not None else "",
    #     "agreeableness": f"{agreeableness}%" if agreeableness is not None else "",
    #     "conscientiousness": f"{conscientiousness}%" if conscientiousness is not None else "",
    #     "extroversion": f"{extroversion}%" if extroversion is not None else "",
    # }

    # Clinical status
    clinical_status = {
        "diagnosed_hypertension": str(diag),
        "on_medication": str(med)
    }

    # Compose the JSON block
    agent_json = {
        "agent_name": name,
        "clinical_status": clinical_status,
        "one_day_metrics": {
            "blood_pressure": bp_metrics,
            "heart_rate": hr_metrics,
            "sleep": sleep_metrics,
            "steps": steps_total
        },
        # "persona_traits": persona_traits
    }

    # Compose the prompt
    med_status = "on" if med and med.lower() in ['yes', 'on'] else "not on"
    sleep_quality = "poor" if (sleep or 0) < 6 else "good"
    if diag is None:
        diagnosis_text = "unknown"
    elif str(diag).strip().lower() == "yes":
        diagnosis_text = "Hypertension"
    elif str(diag).strip().lower() == "no":
        diagnosis_text = "not diagnosed with Hypertension"
    else:
        diagnosis_text = str(diag)

    prompt = (
        f"Produce a short Cognitive Behavioral Therapy Message for a person named {name.capitalize()} "
        f"using their health and persona data from the last {days} days. "
        f"Focus on actionable, empathetic advice relevant to their blood pressure, steps, sleep, and psychological profile. "
    )
    # Fetch ALL onboarding fields from AGENT_ONBOARDING for this agent
    _ob_barrier_map = {
        "B_TIME":       "limited time for health actions",
        "B_MOTIVATION": "low motivation to change",
        "B_OVERWHELM":  "feels overwhelmed or easily distracted",
        "B_CONFUSION":  "unsure what approach actually works",
        "B_DOUBT":      "doubts that changes will make a difference",
    }
    _ob_motivation_map = {
        "M_FEEL":     "Feel better physically or emotionally",
        "M_PREVENT":  "Prevent illness and stay strong",
        "M_RELATION": "Be present for people I love",
        "M_DATA":     "Track progress / hit goals",
        "M_SUPPORT":  "Respond to encouragement",
    }
    _ob_stress_map = {
        "S_WITHDRAW": "Shut down or isolate",
        "S_PUSH":     "Keep pushing and ignore it",
        "S_AVOID":    "Distract with food / phone / media",
        "S_REACTIVE": "Reactive or edgy",
        "S_SELFREG":  "Try to calm myself",
        "S_UNCLEAR":  "Not sure",
    }
    _ob_tone_map = {
        "T_DIRECT": "Direct and honest",
        "T_SOFT":   "Gentle",
        "T_DATA":   "Motivational with stats",
        "T_ENERG":  "Celebratory",
    }
    _ob_routine_map = {
        "R_STRONG":  "Love routines",
        "R_MOD":     "Structured but flexible",
        "R_LOW":     "Go with the flow",
        "R_SUPPORT": "Want structure but struggle",
    }
    _ob_support_map = {
        "SUP_SHORT":   "Short reminders",
        "SUP_DEEP":    "Deep coaching",
        "SUP_DATA":    "Tracking stats",
        "SUP_POS":     "Celebrate wins",
        "SUP_RECOVER": "Encouragement when off track",
    }

    barriers_str = None
    onboarding_profile = {}
    try:
        cur.execute("""
            SELECT BARRIERS, MOTIVATION_CODE, PERSONAL_GOAL_TEXT,
                   STRESS_CODE, TONE_CODE, ROUTINE_CODE, SUPPORT_CODE,
                   MEDICATIONS_JSON,
                   PERSONALITY_C_LEVEL, PERSONALITY_N_LEVEL, PERSONALITY_A_LEVEL,
                   PERSONALITY_E_LEVEL, PERSONALITY_O_LEVEL
            FROM AGENT_ONBOARDING WHERE AGENT_IDENTIFIER = :agent_name
        """, {"agent_name": name})
        ob_row = cur.fetchone()
        if ob_row:
            barriers_str = ob_row[0]
            # Decode barriers
            if ob_row[0]:
                codes = [c.strip() for c in ob_row[0].split(",") if c.strip()]
                onboarding_profile["barriers"] = "; ".join(_ob_barrier_map.get(c, c) for c in codes)
            # Decode single-code fields
            if ob_row[1]:
                onboarding_profile["motivation"] = _ob_motivation_map.get(ob_row[1], ob_row[1])
            if ob_row[2]:
                onboarding_profile["personal_goal"] = ob_row[2]
            if ob_row[3]:
                onboarding_profile["stress_response"] = _ob_stress_map.get(ob_row[3], ob_row[3])
            if ob_row[4]:
                onboarding_profile["preferred_tone"] = _ob_tone_map.get(ob_row[4], ob_row[4])
            if ob_row[5]:
                onboarding_profile["routine_style"] = _ob_routine_map.get(ob_row[5], ob_row[5])
            if ob_row[6]:
                onboarding_profile["support_preference"] = _ob_support_map.get(ob_row[6], ob_row[6])
            # Parse medications
            meds_raw = ob_row[7]
            if meds_raw is not None and not isinstance(meds_raw, str):
                meds_raw = meds_raw.read()
            if meds_raw:
                try:
                    meds_list = json.loads(meds_raw)
                    if meds_list:
                        med_lines = []
                        for m in meds_list:
                            n = m.get("name", "").strip()
                            if n:
                                parts = [n]
                                d = " ".join(filter(None, [m.get("dosage_amount","").strip(), m.get("dosage_form","").strip()]))
                                if d: parts.append(d)
                                if m.get("frequency"): parts.append(m["frequency"])
                                med_lines.append(", ".join(parts))
                        if med_lines:
                            onboarding_profile["current_medications"] = med_lines
                except Exception:
                    pass
            # Personality levels
            personality = {}
            for label, val in [
                ("Conscientiousness", ob_row[8]),
                ("Neuroticism",       ob_row[9]),
                ("Agreeableness",     ob_row[10]),
                ("Extraversion",      ob_row[11]),
                ("Openness",          ob_row[12]),
            ]:
                if val:
                    personality[label] = val
            if personality:
                onboarding_profile["personality_profile"] = personality
    except Exception:
        pass

    if format_type == "json":
        if onboarding_profile:
            agent_json["onboarding_profile"] = onboarding_profile
        prompt += f"Use the agent data provided below in JSON format.\n\nAgent Data:\n{json.dumps(agent_json, indent=2)}"
        prompt += "\n\nPresent the cognitive based therapy message in text paragraph form only\n"
    else:
        bp_time_values = ", ".join([f"{bp['time']}: {bp['value']}" for bp in bp_metrics])
        hr_time_values = ", ".join([f"{hr['time']}: {hr['bpm']} bpm" for hr in hr_metrics])
        prompt += "Here is the agent data in English text format:\n\n"
        prompt += f"Name: {name}\n"
        prompt += f"Diagnosed Hypertension: {clinical_status['diagnosed_hypertension']}\n"
        prompt += f"On Medication: {clinical_status['on_medication']}\n"
        prompt += f"Blood Pressure: {bp_time_values}\n"
        prompt += f"Heart Rate: {hr_time_values}\n"
        prompt += f"Sleep (Deep/Light/Middle/Total): {sleep_metrics.get('deep', '')}, {sleep_metrics.get('light', '')}, {sleep_metrics.get('middle', '')}, {sleep_metrics.get('total', '')}\n"
        prompt += f"Steps: {steps_total}\n"
        if onboarding_profile:
            prompt += "\nPatient Onboarding Profile:\n"
            for k, v in onboarding_profile.items():
                label = k.replace("_", " ").title()
                prompt += f"- {label}: {v if not isinstance(v, list) else '; '.join(v)}\n"
        prompt += "\n\nPresent the cognitive based therapy message in text paragraph form only\n"

    # Inject barrier-based response constraints (internal codes never exposed)
    if barriers_str:
        barrier_codes = [c.strip() for c in barriers_str.split(",") if c.strip()]
        barrier_notes = []
        if "B_TIME" in barrier_codes:
            barrier_notes.append("keep questions and actions brief — completable in under 2 minutes")
        if "B_DOUBT" in barrier_codes:
            barrier_notes.append("include a short body effect statement that shows measurable benefit")
        if "B_OVERWHELM" in barrier_codes:
            barrier_notes.append("limit to exactly one physical action and one cognitive step — no layering")
        if "B_MOTIVATION" in barrier_codes:
            barrier_notes.append("use direct action-first commands without lengthy rationale or explanation")
        if "B_CONFUSION" in barrier_codes:
            barrier_notes.append("use explicit step order with sequencing language: first, then")
        if barrier_notes:
            prompt += "\nPatient response constraints: " + "; ".join(barrier_notes) + ".\n"

    cur.close()
    conn.close()
    return {"query": prompt, "is_static": False}
# def get_nudge_query(
#     agent_id: int = Query(...), 
#     days: int = Query(7), 
#     static_id: int = Query(None) # New: allow selection of client's 5 queries
# ):
#     # Option A: User wants one of the 5 specific client test queries
#     if static_id and static_id in CLIENT_STATIC_QUERIES:
#         return {"query": CLIENT_STATIC_QUERIES[static_id], "is_static": True}

#     # Option B: Programmatically generate from DB data
#     conn = get_oracle_connection()
#     cur = conn.cursor()
    
#     # 1. Fetch Agent Health Context over the last X days
#     cur.execute("""
#         SELECT a.name, a.diagnosed, a.medication, a.bp_label, a.neuroticism, a.openness, a.agreeableness, a.conscientiousness, a.extroversion,
#                (SELECT AVG(steps_count) FROM AGENT_STEPS_RANDOM_DATA 
#                 WHERE agent_id = a.id AND created_at >= SYSDATE - :days) as avg_steps,
#                (SELECT AVG(sleep_total) FROM AGENT_SLEEP_RANDOM_DATA 
#                 WHERE agent_id = a.id AND created_at >= SYSDATE - :days) as avg_sleep
#         FROM agents a WHERE a.id = :id
#     """, {"days": days, "id": agent_id})
    
#     row = cur.fetchone()
#     if not row:
#         raise HTTPException(status_code=404, detail="Agent not found")
        
#     name, diag, med, bp, neuroticism, openness, agreeableness, conscientiousness, extroversion, steps, sleep = row

#     # Compose persona string with trait percentages if available
#     persona_traits = []
#     if neuroticism is not None:
#         persona_traits.append(f"neuroticism: {neuroticism}%")
#     if openness is not None:
#         persona_traits.append(f"openness: {openness}%")
#     if agreeableness is not None:
#         persona_traits.append(f"agreeableness: {agreeableness}%")
#     if conscientiousness is not None:
#         persona_traits.append(f"conscientiousness: {conscientiousness}%")
#     if extroversion is not None:
#         persona_traits.append(f"extroversion: {extroversion}%")
#     persona = ", ".join(persona_traits) if persona_traits else None
    
#     # 2. Build the string exactly as the client requested
#     med_status = "on" if med and med.lower() in ['yes', 'on'] else "not on"
#     sleep_quality = "poor" if (sleep or 0) < 6 else "good"
    
#     # Fix: Map 'Yes'/'No' to proper diagnosis text
#     if diag is None:
#         diagnosis_text = "unknown"
#     elif str(diag).strip().lower() == "yes":
#         diagnosis_text = "Hypertension"
#     elif str(diag).strip().lower() == "no":
#         diagnosis_text = "not diagnosed with Hypertension"
#     else:
#         diagnosis_text = str(diag)

#     prompt = (
#         f"Produce a short Cognitive Behavioral Therapy Message for a person named {name.capitalize()} "
#         f"who has been diagnosed with {diagnosis_text}, is {med_status} hypertension medicine, "
#         f"currently has {bp} blood pressure, walks {int(steps or 0)} steps per day and is experiencing {sleep_quality} sleep."
#     )
#     if persona:
#         prompt += f" In addition, consider the persona of this individual. The persona is {persona}."
    
#     cur.close()
#     conn.close()
#     return {"query": prompt, "is_static": False}

# Ensure RAG uses the Hypertension vectorstore specifically
def call_rag_nudge(query_text: str):
    try:
        # Explicitly create embedding instance for Pinecone vectorstore
        # from langchain_openai import OpenAIEmbeddings
        # api_key = os.environ.get("OPENAI_API_KEY")
        # embd = OpenAIEmbeddings(model="text-embedding-3-small", openai_api_key=api_key)
        vectorstore = load_vectorstore_pinecone("Hypertension")  # Pass embedding
        rag_chain = setup_language_model_chain(vectorstore, topk=3)
        response = rag_chain.invoke({
            "question": query_text,
            "context": "",
            "chat_history": ""
        })
        return response if isinstance(response, str) else response.get("content", str(response))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"RAG Error: {e}")


# --- Fetch agent data for time window ---
@app.get("/nudge/agent/{agent_id}/history")
def get_agent_history(agent_id: int, days: int = 7):
    conn = get_oracle_connection()
    cur = conn.cursor()
    # Fetch last X days of agent data (BP, steps, sleep, etc.)
    query = """
        SELECT * FROM (
            SELECT * FROM AGENT_HR_RANDOM_DATA WHERE agent_id = :agent_id AND created_at >= SYSDATE - :days
            UNION ALL
            SELECT * FROM AGENT_BP_RANDOM_DATA WHERE agent_id = :agent_id AND created_at >= SYSDATE - :days
            UNION ALL
            SELECT * FROM AGENT_SPO2_RANDOM_DATA WHERE agent_id = :agent_id AND created_at >= SYSDATE - :days
            UNION ALL
            SELECT * FROM AGENT_STEPS_RANDOM_DATA WHERE agent_id = :agent_id AND created_at >= SYSDATE - :days
            UNION ALL
            SELECT * FROM AGENT_SLEEP_RANDOM_DATA WHERE agent_id = :agent_id AND created_at >= SYSDATE - :days
        )
        ORDER BY created_at DESC
    """
    cur.execute(query, agent_id=agent_id, days=days)
    rows = cur.fetchall()
    columns = [col[0] for col in cur.description]
    cur.close()
    conn.close()
    return [dict(zip(columns, row)) for row in rows]

# --- Submit query to RAG/LLM and save nudge ---
# =============================================================================
# ESCALATION PROTOCOL  (Section X — Aria's Voice Configurations)
# RED overrides coaching. Checked BEFORE any LLM or RAG call.
# Thresholds: systolic > 180 OR diastolic > 110
# =============================================================================

ESCALATION_MESSAGE = (
    "Stop what you are doing now and sit down. "
    "Your blood pressure readings are outside the safe range. "
    "Do not continue physical activity. "
    "Contact your doctor or call emergency services immediately. "
    "This is not a coaching message — this requires medical attention right now."
)

# =============================================================================
# PERSONALITY TRAIT INJECTION  (Section V — Aria's Voice Configurations)
# Fetches personality levels from AGENT_ONBOARDING and builds tone instructions
# using the exact keywords and phrases defined in the document.
# =============================================================================

# Trait instruction map — exact keywords/phrases per level from the document
_PERSONALITY_MAP = {
    "C": {  # Conscientiousness
        "HIGH": (
            "The patient is highly conscientious. Use structured, goal-tracking, stepwise language. "
            'Use the phrase "Let\'s build a small, clear routine." '
            "Apply pacing, sleep protection, and data framing. "
            "Motivated by progress tracking and predictability. "
            "Statistical framing is allowed for this patient."
        ),
        "MODERATE": (
            "The patient has moderate conscientiousness. Offer mild structure with flexibility — "
            "avoid rigid scheduling language. Scaffolding is welcome but do not demand strict routines."
        ),
        "LOW": (
            "The patient has low conscientiousness. Use micro-actions only — single-step instructions with no multi-step sequences. "
            "Reduce friction. Do not stack tasks."
        ),
    },
    "N": {  # Neuroticism
        "HIGH": (
            "The patient is highly neurotic. Use calming, grounding, reassuring tone. "
            'Use the phrase "It makes sense you feel this way." '
            "Apply narrowing, breathing, and reduce cognitive escalation. "
            "Motivated by stability, predictability, and small wins. "
            "BREATHING PRIORITY: When stress is detected in the data or a stress intervention is needed, "
            "ALWAYS use a breathing exercise as the physical action — specifically 'take 5 slow breaths'. "
            "This overrides any conflicting stress response instruction."
        ),
        "MODERATE": (
            "The patient has moderate neuroticism. Use gentle reframing where appropriate. "
            "Avoid alarming language and avoid extreme encouragement. Keep tone steady and measured."
        ),
        "LOW": (
            "The patient has low neuroticism. Use challenge framing. "
            "Direct challenge language is appropriate — no reassurance needed."
        ),
    },
    "A": {  # Agreeableness
        "HIGH": (
            "The patient is highly agreeable. Use warm, cooperative, collaborative tone. "
            'Use words: "we", "together", "supportive", "gentle". '
            "Apply fueling and boundary reinforcement. "
            "Emphasize harmony and shared goals."
        ),
        "MODERATE": (
            "The patient has moderate agreeableness. Appreciate collaboration but avoid dependency framing. "
            "Frame suggestions as the patient's own informed choice."
        ),
        "LOW": (
            "The patient has low agreeableness. Use direct, individual-focused language. "
            "No relational framing needed."
        ),
    },
    "E": {  # Extraversion
        "HIGH": (
            "The patient is highly extraverted. Use energetic, social, encouraging tone. "
            'Use the phrase "Try this with a friend." '
            "Apply stimulation reduction. Motivated by shared goals and group activities."
        ),
        "MODERATE": (
            "The patient has moderate extraversion. Optional social accountability is welcome but not required. "
            "Do not pressure group activities — keep social elements as suggestions only."
        ),
        "LOW": (
            "The patient has low extraversion. Use solo progress framing. "
            "Avoid social suggestions. Apply gradual movement. "
            "No group activity references."
        ),
    },
    "O": {  # Openness
        "HIGH": (
            "The patient is highly open. Use exploratory, imaginative tone. "
            'Use at least one of these words in the nudge: "curious", "experiment", "notice", "explore". '
            "Offer choices. Apply action before analysis. "
            "Motivated by novelty and experimentation. "
            "CHOICE REQUIREMENT: When prescribing the physical action, MUST offer 2 alternatives "
            "using 'or' — e.g., 'You could try X or Y.' Do not give a single mandatory instruction."
        ),
        "MODERATE": (
            "The patient has moderate openness. Offer curated variety — something slightly different from their routine "
            "but not entirely unfamiliar. Avoid pure novelty framing."
        ),
        "LOW": (
            "The patient has low openness. Use routine and habit reinforcement language. "
            "Prefer familiar approaches. No novelty or experimentation framing."
        ),
    },
}


def _build_instructions_from_levels(trait_labels: list) -> str:
    """Helper: converts a list of (trait_code, level) pairs into instruction string."""
    instructions = []
    for trait, level in trait_labels:
        if level and level.upper() in ("HIGH", "MODERATE", "LOW"):
            instructions.append(_PERSONALITY_MAP[trait][level.upper()])
    return "\n".join(instructions) if instructions else "No personality profile available — use neutral tone."


def _parse_personality_from_query(query_text: str) -> str:
    """
    Fallback: parse persona_traits from agent form JSON embedded in query_text.
    Converts percentage values to HIGH/MODERATE/LOW and builds tone instructions.
    Called only when AGENT_ONBOARDING has no data for the agent.
    """
    try:
        json_match = re.search(r'\{.*\}', query_text, re.DOTALL)
        if not json_match:
            return ""
        data = json.loads(json_match.group())
        traits_raw = data.get("persona_traits", {})
        if not traits_raw:
            return ""

        # Map agent form JSON keys → trait codes
        key_map = {
            "conscientiousness": "C",
            "neuroticism":       "N",
            "agreeableness":     "A",
            "extraversion":      "E",
            "openness":          "O",
        }

        def pct_to_level(val):
            try:
                pct = float(str(val).replace("%", "").strip())
                if pct >= 66:   return "HIGH"
                if pct >= 33:   return "MODERATE"
                return "LOW"
            except Exception:
                return None

        trait_labels = []
        for key, code in key_map.items():
            val = traits_raw.get(key)
            if val is not None:
                trait_labels.append((code, pct_to_level(val)))

        if not trait_labels:
            return ""

        print("ℹ️  Personality: no questionnaire data — using agent form persona_traits as fallback.")
        return _build_instructions_from_levels(trait_labels)

    except Exception as e:
        print(f"Warning: could not parse persona_traits from query: {e}")
        return ""


def build_personality_instructions(agent_id: int, query_text: str = "") -> str:
    """
    Priority 1: Fetch personality levels from AGENT_ONBOARDING (questionnaire).
    Priority 2: If no questionnaire data, fall back to persona_traits in agent form JSON.
    Returns empty string for test agents (agent_id == 0).
    """
    if not agent_id or agent_id == 0:
        # Still try agent form fallback for test/JSON agents if query_text provided
        return _parse_personality_from_query(query_text) if query_text else ""
    try:
        conn = get_oracle_connection()
        cur  = conn.cursor()
        # Priority 1 — questionnaire (AGENT_ONBOARDING)
        cur.execute("""
            SELECT ao.PERSONALITY_C_LEVEL, ao.PERSONALITY_N_LEVEL,
                   ao.PERSONALITY_A_LEVEL, ao.PERSONALITY_E_LEVEL,
                   ao.PERSONALITY_O_LEVEL
            FROM   AGENT_ONBOARDING ao
            JOIN   AGENTS a ON a.NAME = ao.AGENT_IDENTIFIER
            WHERE  a.ID = :agent_id
        """, agent_id=agent_id)
        row = cur.fetchone()
        cur.close()
        conn.close()

        if row:
            c_level, n_level, a_level, e_level, o_level = row
            trait_labels = [
                ("C", c_level), ("N", n_level), ("A", a_level),
                ("E", e_level), ("O", o_level),
            ]
            return _build_instructions_from_levels(trait_labels)

        # Priority 2 — agent form JSON fallback (old path: returned "" here)
        return _parse_personality_from_query(query_text)

    except Exception as e:
        print(f"Warning: could not fetch personality instructions: {e}")
        return _parse_personality_from_query(query_text)


# =============================================================================
# ONBOARDING FIELD INSTRUCTION BUILDERS
# Converts stored onboarding codes into prompt instruction strings
# =============================================================================

# ── Reverse maps: questionnaire label text → code (for test agents / agent_id=0) ──
_BARRIER_LABEL_MAP = {
    "I don't have time":                "B_TIME",
    "I'm not always motivated":         "B_MOTIVATION",
    "I get distracted or overwhelmed":  "B_OVERWHELM",
    "I don't know what actually works": "B_CONFUSION",
    "I doubt it will make a difference":"B_DOUBT",
}
_MOTIVATION_LABEL_MAP = {
    "Feel better physically or emotionally": "M_FEEL",
    "Prevent illness and stay strong":       "M_PREVENT",
    "Be present for people I love":          "M_RELATION",
    "Track progress / hit goals":            "M_DATA",
    "Respond to encouragement":              "M_SUPPORT",
}
_STRESS_LABEL_MAP = {
    "Shut down or isolate":              "S_WITHDRAW",
    "Keep pushing and ignore it":        "S_PUSH",
    "Distract with food / phone / media":"S_AVOID",
    "Reactive or edgy":                  "S_REACTIVE",
    "Try to calm myself":                "S_SELFREG",
    "Not sure":                          "S_UNCLEAR",
}
_TONE_LABEL_MAP = {
    "Direct and honest":     "T_DIRECT",
    "Gentle":                "T_SOFT",
    "Motivational with stats":"T_DATA",
    "Celebratory":           "T_ENERG",
}
_ROUTINE_LABEL_MAP = {
    "Love routines":             "R_STRONG",
    "Structured but flexible":   "R_MOD",
    "Go with the flow":          "R_LOW",
    "Want structure but struggle":"R_SUPPORT",
}
_SUPPORT_LABEL_MAP = {
    "Short reminders":            "SUP_SHORT",
    "Deep coaching":              "SUP_DEEP",
    "Tracking stats":             "SUP_DATA",
    "Celebrate wins":             "SUP_POS",
    "Encouragement when off track":"SUP_RECOVER",
}

_BARRIER_MAP = {
    "B_TIME":       "Physical action must be completable in under 2 minutes. No multi-step sequences. No stacking hydration and movement. Use direct commands: 'Do this now.'",
    "B_MOTIVATION": "Skip explanation and rationale. Use action-first command structure. Keep cognitive interruption brief.",
    "B_OVERWHELM":  "Give exactly ONE physical action only. Give exactly ONE cognitive interruption. No layered instructions. No statistics.",
    "B_CONFUSION":  "Use explicit step order. Use sequencing language: first, then. No abstract phrasing.",
    "B_DOUBT":      "Add one short body effect statement. Use phrases like 'can lower' or 'helps bring the number down.' No population statistics.",
}

_MOTIVATION_MAP = {
    "M_FEEL":     "I know feeling better physically matters to you.",
    "M_PREVENT":  "I know preventing illness is important to you.",
    "M_RELATION": "I know being present for the people you love matters.",
    "M_DATA":     "I know tracking progress and hitting goals drives you.",
    "M_SUPPORT":  "Use firm but steady tone. Not emotional reassurance — measured acknowledgment only.",
}

_STRESS_MAP = {
    "S_PUSH":     "Patient tends to keep pushing through stress. Use pacing interruption. May include: 'You may want to keep going. Stop.'",
    "S_WITHDRAW": "Patient tends to shut down under stress. Use activation cue. May include: 'Stand and move before sitting again.'",
    "S_AVOID":    "Patient distracts with food, phone, or media. Use stimulus removal. May include: 'Step away from screen.'",
    "S_REACTIVE": "Patient becomes reactive or edgy under stress. Use breathing and pause instruction.",
    "S_SELFREG":  "Patient already tries to self-calm. Reinforce and affirm the existing self-regulation skill.",
    "S_UNCLEAR":  "Stress pattern unknown. Default to breathing and narrowing.",
}

_TONE_MAP = {
    "T_DIRECT": "Use short, firm phrasing. No qualifiers.",
    "T_SOFT":   "Use slightly longer sentences with steady, measured tone.",
    "T_DATA":   "Evidence-based phrasing allowed. May reference population data.",
    "T_ENERG":  "Brief measured acknowledgment allowed. Not celebratory — just a recognition.",
    "T_BLEND":  "Balance firm phrasing with measured tone.",
}

_ROUTINE_MAP = {
    "R_STRONG":  "Use structured pacing language. May include 'Schedule this now.'",
    "R_MOD":     "Use flexible scheduling phrasing.",
    "R_LOW":     "Minimal structure. Avoid 'Set recurring reminder.'",
    "R_SUPPORT": "Use micro-structure guidance: small, specific, single-step actions only.",
}

_SUPPORT_MAP = {
    "SUP_SHORT":   "Minimal wording. Be concise.",
    "SUP_DEEP":    "Use stronger cognitive interruption. More depth allowed.",
    "SUP_DATA":    "Reinforce with metrics. Reference the patient's own numbers.",
    "SUP_POS":     "Short positive reinforcement when appropriate.",
    "SUP_RECOVER": "Use firm reset phrasing if patient appears off track.",
}


def _parse_onboarding_from_query(query_text: str, defaults: dict) -> dict:
    """
    For test agents (agent_id=0): extract onboarding_profile JSON embedded in
    query_text and map label text → instruction using the same maps as the DB path.
    Returns a populated dict if parsing succeeds, otherwise returns defaults unchanged.
    """
    try:
        json_match = re.search(r'\{.*\}', query_text, re.DOTALL)
        if not json_match:
            return defaults
        data = json.loads(json_match.group())
        profile = data.get("onboarding_profile", {})
        if not profile:
            return defaults

        result = dict(defaults)  # start from defaults so personality_instructions is preserved

        # Barriers
        barrier_label = profile.get("barriers", "")
        barrier_code  = _BARRIER_LABEL_MAP.get(barrier_label)
        if barrier_code and barrier_code in _BARRIER_MAP:
            result["barrier_instructions"] = _BARRIER_MAP[barrier_code]

        # Motivation + personal goal
        mot_label = profile.get("motivation", "")
        mot_code  = _MOTIVATION_LABEL_MAP.get(mot_label)
        if mot_code and mot_code in _MOTIVATION_MAP:
            phrase = _MOTIVATION_MAP[mot_code]
            goal   = profile.get("personal_goal", "")
            result["motivation_instructions"] = f"{phrase} Their personal goal: {goal}" if goal else phrase

        # Stress response
        stress_label = profile.get("stress_response", "")
        stress_code  = _STRESS_LABEL_MAP.get(stress_label)
        if stress_code and stress_code in _STRESS_MAP:
            result["stress_instructions"] = _STRESS_MAP[stress_code]

        # Preferred tone
        tone_label = profile.get("preferred_tone", "")
        tone_code  = _TONE_LABEL_MAP.get(tone_label)
        if tone_code and tone_code in _TONE_MAP:
            result["tone_instructions"] = _TONE_MAP[tone_code]

        # Routine style
        routine_label = profile.get("routine_style", "")
        routine_code  = _ROUTINE_LABEL_MAP.get(routine_label)
        if routine_code and routine_code in _ROUTINE_MAP:
            result["routine_instructions"] = _ROUTINE_MAP[routine_code]

        # Support preference
        support_label = profile.get("support_preference", "")
        support_code  = _SUPPORT_LABEL_MAP.get(support_label)
        if support_code and support_code in _SUPPORT_MAP:
            result["support_instructions"] = _SUPPORT_MAP[support_code]

        return result
    except Exception:
        return defaults


def _parse_onboarding_profile_dict(profile: dict, defaults: dict) -> dict:
    """Map onboarding_profile dict (label text) → instruction strings."""
    result = dict(defaults)
    barrier_code = _BARRIER_LABEL_MAP.get(profile.get("barriers", ""))
    if barrier_code and barrier_code in _BARRIER_MAP:
        result["barrier_instructions"] = _BARRIER_MAP[barrier_code]
    mot_code = _MOTIVATION_LABEL_MAP.get(profile.get("motivation", ""))
    if mot_code and mot_code in _MOTIVATION_MAP:
        phrase = _MOTIVATION_MAP[mot_code]
        goal = profile.get("personal_goal", "")
        result["motivation_instructions"] = f"{phrase} Their personal goal: {goal}" if goal else phrase
    stress_code = _STRESS_LABEL_MAP.get(profile.get("stress_response", ""))
    if stress_code and stress_code in _STRESS_MAP:
        result["stress_instructions"] = _STRESS_MAP[stress_code]
    tone_code = _TONE_LABEL_MAP.get(profile.get("preferred_tone", ""))
    if tone_code and tone_code in _TONE_MAP:
        result["tone_instructions"] = _TONE_MAP[tone_code]
    routine_code = _ROUTINE_LABEL_MAP.get(profile.get("routine_style", ""))
    if routine_code and routine_code in _ROUTINE_MAP:
        result["routine_instructions"] = _ROUTINE_MAP[routine_code]
    support_code = _SUPPORT_LABEL_MAP.get(profile.get("support_preference", ""))
    if support_code and support_code in _SUPPORT_MAP:
        result["support_instructions"] = _SUPPORT_MAP[support_code]
    return result


def build_nudge_personalization(agent_id: int, query_text: str = "", onboarding_profile: dict = None) -> dict:
    """
    Fetches all onboarding fields for the agent and builds prompt instruction strings.
    Returns a dict with keys: personality_instructions, barrier_instructions,
    motivation_instructions, stress_instructions, tone_instructions,
    routine_instructions, support_instructions.
    """
    defaults = {
        "personality_instructions": "",
        "barrier_instructions":     "No barrier profile available — use standard instruction length.",
        "motivation_instructions":  "No motivation profile available.",
        "stress_instructions":      "No stress profile available — default to breathing and narrowing.",
        "tone_instructions":        "No tone preference — use balanced, direct tone.",
        "routine_instructions":     "No routine profile — use flexible scheduling language.",
        "support_instructions":     "No support preference — use standard depth.",
    }

    # Personality (already handled by existing function — reuse it)
    defaults["personality_instructions"] = build_personality_instructions(agent_id, query_text)

    if not agent_id or agent_id == 0:
        # For test agents: use directly supplied onboarding_profile if available,
        # otherwise fall back to regex-parsing it from query_text
        if onboarding_profile:
            return _parse_onboarding_profile_dict(onboarding_profile, defaults)
        return _parse_onboarding_from_query(query_text, defaults)

    try:
        conn = get_oracle_connection()
        cur  = conn.cursor()
        cur.execute("""
            SELECT ao.BARRIERS, ao.MOTIVATION_CODE, ao.PERSONAL_GOAL_TEXT,
                   ao.STRESS_CODE, ao.TONE_CODE, ao.ROUTINE_CODE, ao.SUPPORT_CODE
            FROM   AGENT_ONBOARDING ao
            JOIN   AGENTS a ON a.NAME = ao.AGENT_IDENTIFIER
            WHERE  a.ID = :agent_id
        """, agent_id=agent_id)
        row = cur.fetchone()
        cur.close()
        conn.close()

        if not row:
            return defaults

        barriers_str, motivation_code, personal_goal_text, stress_code, tone_code, routine_code, support_code = row

        # Barriers — may be comma-separated (e.g. "B_TIME,B_DOUBT")
        if barriers_str:
            codes = [c.strip() for c in barriers_str.split(",") if c.strip()]
            parts = [_BARRIER_MAP[c] for c in codes if c in _BARRIER_MAP]
            if parts:
                defaults["barrier_instructions"] = " | ".join(parts)

        # Motivation + personal goal
        if motivation_code and motivation_code in _MOTIVATION_MAP:
            phrase = _MOTIVATION_MAP[motivation_code]
            if personal_goal_text and personal_goal_text.strip():
                # Truncate goal to 12 words max per v7 spec
                words = personal_goal_text.strip().split()
                short_goal = " ".join(words[:12])
                defaults["motivation_instructions"] = f'{phrase} Patient personal goal: "{short_goal}"'
            else:
                defaults["motivation_instructions"] = phrase

        # Stress
        if stress_code and stress_code in _STRESS_MAP:
            defaults["stress_instructions"] = _STRESS_MAP[stress_code]

        # Tone
        if tone_code and tone_code in _TONE_MAP:
            defaults["tone_instructions"] = _TONE_MAP[tone_code]

        # Routine
        if routine_code and routine_code in _ROUTINE_MAP:
            defaults["routine_instructions"] = _ROUTINE_MAP[routine_code]

        # Support
        if support_code and support_code in _SUPPORT_MAP:
            defaults["support_instructions"] = _SUPPORT_MAP[support_code]

        return defaults

    except Exception as e:
        print(f"Warning: could not fetch nudge personalization: {e}")
        return defaults


def build_initial_query_template(agent_name: str, onboarding: dict, wearable: dict) -> str:
    """
    Builds the initial query template from onboarding profile + wearable data.
    Used to replace Adam's manual query input.
    """
    bp_str = f"{wearable.get('systolic', '?')}/{wearable.get('diastolic', '?')} mmHg" if wearable.get('systolic') else "Not provided"
    hr_str = f"{wearable.get('heart_rate', '?')} bpm" if wearable.get('heart_rate') else "Not provided"
    sleep_str = f"{wearable.get('sleep_hours', '?')} hours"
    if wearable.get('sleep_quality'):
        sleep_str += f" ({wearable['sleep_quality']})"
    steps_str = str(wearable.get('steps_today', 'Not provided'))

    # Label lookup maps — mirror QuestionnairePage.jsx constants
    _BARRIER_LABELS = {
        'B_TIME':       "I don't have time",
        'B_MOTIVATION': "I'm not always motivated",
        'B_OVERWHELM':  'I get distracted or overwhelmed',
        'B_CONFUSION':  "I don't know what actually works",
        'B_DOUBT':      "I doubt it will make a difference",
    }
    _MOTIVATION_LABELS = {
        'M_FEEL':     'Feel better physically or emotionally',
        'M_PREVENT':  'Prevent illness and stay strong',
        'M_RELATION': 'Be present for people I love',
        'M_DATA':     'Track progress / hit goals',
        'M_SUPPORT':  'Respond to encouragement',
    }
    _STRESS_LABELS = {
        'S_WITHDRAW': 'Shut down or isolate',
        'S_PUSH':     'Keep pushing and ignore it',
        'S_AVOID':    'Distract with food / phone / media',
        'S_REACTIVE': 'Reactive or edgy',
        'S_SELFREG':  'Try to calm myself',
        'S_UNCLEAR':  'Not sure',
    }
    _TONE_LABELS = {
        'T_DIRECT': 'Direct and honest',
        'T_SOFT':   'Gentle',
        'T_DATA':   'Motivational with stats',
        'T_ENERG':  'Celebratory',
    }
    _ROUTINE_LABELS = {
        'R_STRONG':  'Love routines',
        'R_MOD':     'Structured but flexible',
        'R_LOW':     'Go with the flow',
        'R_SUPPORT': 'Want structure but struggle',
    }
    _SUPPORT_LABELS = {
        'SUP_SHORT':   'Short reminders',
        'SUP_DEEP':    'Deep coaching',
        'SUP_DATA':    'Tracking stats',
        'SUP_POS':     'Celebrate wins',
        'SUP_RECOVER': 'Encouragement when off track',
    }

    # Resolve barriers (comma-separated codes) to human-readable labels
    barriers_raw = onboarding.get('barriers', '') or ''
    if barriers_raw:
        barrier_labels = [_BARRIER_LABELS.get(c.strip(), c.strip()) for c in barriers_raw.split(',') if c.strip()]
        barriers = '; '.join(barrier_labels) if barrier_labels else 'Not provided'
    else:
        barriers = 'Not provided'

    # Resolve single-code fields to labels
    motivation_code = onboarding.get('motivation_code', '') or ''
    motivation = _MOTIVATION_LABELS.get(motivation_code, motivation_code) if motivation_code else 'Not provided'

    goal = onboarding.get('personal_goal_text', '') or 'Not provided'

    stress_code = onboarding.get('stress_code', '') or ''
    stress = _STRESS_LABELS.get(stress_code, stress_code) if stress_code else 'Not provided'

    tone_code = onboarding.get('tone_code', '') or ''
    tone = _TONE_LABELS.get(tone_code, tone_code) if tone_code else 'Not provided'

    routine_code = onboarding.get('routine_code', '') or ''
    routine = _ROUTINE_LABELS.get(routine_code, routine_code) if routine_code else 'Not provided'

    support_code = onboarding.get('support_code', '') or ''
    support = _SUPPORT_LABELS.get(support_code, support_code) if support_code else 'Not provided'

    # Resolve persona traits from questionnaire-computed levels (HIGH / MODERATE / LOW)
    trait_parts = []
    for label, key in [
        ('Conscientiousness', 'personality_c_level'),
        ('Neuroticism',       'personality_n_level'),
        ('Agreeableness',     'personality_a_level'),
        ('Extraversion',      'personality_e_level'),
        ('Openness',          'personality_o_level'),
    ]:
        level = onboarding.get(key, '') or ''
        if level:
            trait_parts.append(f'{label}: {level}')
    persona_traits = ', '.join(trait_parts) if trait_parts else 'Not provided'

    # Resolve medications JSON to readable list
    meds_section = ''
    medications_raw = onboarding.get('medications_json', '') or ''
    if medications_raw:
        try:
            meds = json.loads(medications_raw)
            if meds:
                lines = []
                for m in meds:
                    name = m.get('name', '').strip()
                    if not name:
                        continue
                    purpose = m.get('purpose', '').strip()
                    amount = m.get('dosage_amount', '').strip()
                    form = m.get('dosage_form', '').strip()
                    freq = m.get('frequency', '').strip()
                    times = m.get('times', '').strip()
                    day = m.get('day_of_week', '').strip()
                    instructions = m.get('instructions', '').strip()
                    start_date = m.get('start_date', '').strip()
                    clinician = m.get('prescribing_clinician', '').strip()

                    line = name
                    if purpose:
                        line += f' ({purpose})'
                    dosage = ' '.join(filter(None, [amount, form]))
                    if dosage:
                        line += f' — {dosage}'
                    schedule_parts = [freq]
                    if times:
                        schedule_parts.append(f'at {times}')
                    if day:
                        schedule_parts.append(f'on {day}')
                    sched = ' '.join(filter(None, schedule_parts))
                    if sched:
                        line += f', {sched}'
                    if instructions:
                        line += f'. {instructions}'
                    if start_date:
                        line += f' [Since: {start_date}]'
                    if clinician:
                        line += f' [Prescribed by: {clinician}]'
                    lines.append(f'  • {line}')
                if lines:
                    meds_section = '\n\nCurrent Medications:\n' + '\n'.join(lines)
        except Exception:
            pass

    template = f"""Patient: {agent_name}

Biometric Readings:
- Blood Pressure: {bp_str}
- Heart Rate: {hr_str}
- Sleep Last Night: {sleep_str}
- Steps Today: {steps_str}

Patient Onboarding Profile:
- Barriers to change: {barriers}
- Primary motivation: {motivation}
- Personal health goal: "{goal}"
- Stress reaction pattern: {stress}
- Preferred tone: {tone}
- Routine style: {routine}
- Preferred support type: {support}
- Persona Traits: {persona_traits}{meds_section}

Given the above biometric readings and this patient's health profile, what wellness action or behavioral nudge is most appropriate right now?"""

    return template


# =============================================================================
# PATTERN CLASSIFICATION  (Section VI — Aria's Voice Configurations)
# Detects health patterns from query_text before the nudge is generated.
# 5 patterns detected from data directly.
# 3 patterns (overstimulation, missed_meals, diet_spike) inferred by LLM (Option A).
# =============================================================================

# Thresholds
BP_ELEVATED_SYS  = 130   # systolic > 130  → bp_elevated
BP_ELEVATED_DIA  = 80    # diastolic > 80  → bp_elevated
SLEEP_DEBT_HRS   = 7.0   # total sleep < 7h → sleep_debt
LOW_STEPS        = 5000  # steps < 5000    → low_steps
OVEREXERTION_STEPS = 12000  # steps > 12000 + elevated HR → overexertion
STRESS_HR_AVG    = 85    # avg HR > 85 + elevated BP → stress_spike
OVEREXERTION_HR  = 95    # any HR > 95 + high steps → overexertion


def detect_patterns(query_text: str) -> str:
    """
    Parse health metrics from query_text and detect clinical patterns.
    Returns a formatted string injected into the LLM prompt as {detected_patterns}.

    Query text format expected:
      Blood Pressure: 08:00: 130/85, 14:00: 135/88, 20:00: 128/82
      Heart Rate: 00:00: 66 bpm, 02:00: 68 bpm, ...
      Sleep (Deep/Light/Middle/Total): 1.5h, 4.2h, 0.8h, 6.5h
      Steps: 8500
    """
    detected = []

    # ── Parse BP readings  (format: systolic/diastolic)
    # Updated: supports decimal BP values e.g. 180.72/115.41 (old: r'\b(\d{2,3})/(\d{2,3})\b' with int())
    bp_readings = [
        (float(s), float(d))
        for s, d in re.findall(r'(\d{2,3}(?:\.\d+)?)\s*/\s*(\d{2,3}(?:\.\d+)?)', query_text)
    ]

    # ── Parse HR readings  (format: 66 bpm)
    hr_values = [
        int(v) for v in re.findall(r'(\d{2,3})\s*bpm', query_text, re.IGNORECASE)
    ]

    # ── Parse total sleep  (last value in "Sleep ...: Xh, Xh, Xh, Xh" line)
    sleep_match = re.search(
        r'Sleep[^:]*:\s*[\d.]+h,\s*[\d.]+h,\s*[\d.]+h,\s*([\d.]+)h',
        query_text, re.IGNORECASE
    )
    total_sleep = float(sleep_match.group(1)) if sleep_match else None

    # ── Parse steps
    steps_match = re.search(r'Steps[:\s]+(\d+)', query_text, re.IGNORECASE)
    total_steps = int(steps_match.group(1)) if steps_match else None

    # ── Pattern 1: bp_elevated
    if bp_readings and any(s > BP_ELEVATED_SYS or d > BP_ELEVATED_DIA for s, d in bp_readings):
        high_readings = [(s, d) for s, d in bp_readings if s > BP_ELEVATED_SYS or d > BP_ELEVATED_DIA]
        detected.append(
            f"bp_elevated: {len(high_readings)} of {len(bp_readings)} blood pressure reading(s) "
            f"exceed normal range (systolic > {BP_ELEVATED_SYS} or diastolic > {BP_ELEVATED_DIA}). "
            f"Highest: {max(high_readings, key=lambda x: x[0])[0]}/{max(high_readings, key=lambda x: x[1])[1]}."
        )

    # ── Pattern 2: sleep_debt
    if total_sleep is not None and total_sleep < SLEEP_DEBT_HRS:
        detected.append(
            f"sleep_debt: Total sleep is {total_sleep}h — below the recommended {SLEEP_DEBT_HRS}h. "
            "Body is not getting adequate rest."
        )

    # ── Pattern 3: stress_spike (elevated avg HR + elevated BP together, or elevated HR alone)
    if hr_values and bp_readings:
        avg_hr  = sum(hr_values) / len(hr_values)
        avg_sys = sum(s for s, d in bp_readings) / len(bp_readings)
        if avg_hr > STRESS_HR_AVG and avg_sys > BP_ELEVATED_SYS:
            detected.append(
                f"stress_spike: Average heart rate ({avg_hr:.0f} bpm) is elevated alongside "
                f"elevated blood pressure (avg systolic {avg_sys:.0f}). "
                "Body is carrying stress — combined activation detected."
            )
    elif hr_values and not bp_readings:
        avg_hr = sum(hr_values) / len(hr_values)
        if avg_hr > STRESS_HR_AVG:
            detected.append(
                f"stress_spike: Average heart rate ({avg_hr:.0f} bpm) is elevated. "
                "Body may be carrying stress — elevated heart rate detected. "
                "Include both a stress intervention and a movement cue in the nudge without conflicting instructions."
            )

    # ── Pattern 4: low_steps
    if total_steps is not None and total_steps < LOW_STEPS:
        detected.append(
            f"low_steps: Step count is {total_steps} — below the sedentary threshold of {LOW_STEPS:,} steps."
        )

    # ── Pattern 5: overexertion (high steps + elevated HR, or very high steps alone)
    if total_steps is not None and total_steps > OVEREXERTION_STEPS:
        if hr_values and any(h > OVEREXERTION_HR for h in hr_values):
            detected.append(
                f"overexertion: High step count ({total_steps:,}) combined with elevated heart rate "
                f"readings (peak {max(hr_values)} bpm) suggests the body may be overexerted. "
                "Nudge must recommend recovery, hydration, or rest."
            )
        elif not hr_values:
            detected.append(
                f"overexertion: High step count ({total_steps:,}) suggests the body may be overexerted. "
                "Nudge must recommend recovery, hydration, or rest."
            )

    # ── Patterns 6–8: LLM infers (Option A — no direct data source)
    llm_inference_instruction = (
        "Additionally, infer from all available patient data above whether any of these patterns "
        "may also be present: "
        "overstimulation (elevated HR + BP + sleep debt occurring together), "
        "missed_meals (irregular timing patterns or no meal data noted), "
        "diet_spike (unusual activity or HR spikes after meal periods). "
        "If you detect one, name it briefly and factor it into the nudge behavior selection."
    )

    if not detected:
        return (
            "No critical patterns detected from direct data readings. All biometric values appear "
            "to be within normal range. INSTRUCTION: Generate a general wellness nudge only — "
            "no urgency, no pattern-specific intervention, no stress language. Acknowledge what "
            "is working well and suggest one simple maintenance habit only.\n\n"
            + llm_inference_instruction
        )

    return "\n".join(detected) + "\n\n" + llm_inference_instruction


def check_escalation(query_text: str) -> bool:
    """
    Parse all BP readings from query_text.
    Handles integer (130/85), decimal (180.72/115.41), spaces around slash (185 / 115), and JSON value formats.
    Returns True if any reading exceeds crisis threshold (systolic > 180 OR diastolic > 110).
    Uses \d+ (not \d{2,3}) to avoid missing values due to digit-count restrictions.
    Physiological range guard (50-300 / 30-250) prevents false positives from step counts etc.
    """
    bp_pattern = re.compile(r'(\d+(?:\.\d+)?)\s*/\s*(\d+(?:\.\d+)?)')
    matches = bp_pattern.findall(query_text)
    for systolic_str, diastolic_str in matches:
        try:
            systolic  = float(systolic_str)
            diastolic = float(diastolic_str)
            # Physiological range guard — avoids false positives from step counts, IDs, etc.
            if 50 <= systolic <= 300 and 30 <= diastolic <= 250:
                if systolic > 180 or diastolic > 120:
                    return True
        except ValueError:
            continue
    return False


# Emergency symptom keywords — used by check_emergency_with_symptoms()
_SYMPTOM_KEYWORDS = [
    "chest pain", "chest tight", "chest pressure",
    "faintness", "fainting", "feel faint", "feeling faint",
    "shortness of breath", "short of breath", "difficulty breathing",
    "sudden weakness", "severe headache", "vision changes",
    "numbness", "feeling unwell", "unwell",
]


def check_emergency_with_symptoms(query_text: str) -> bool:
    """
    Returns True if crisis BP (>180 systolic or >120 diastolic) AND at least one
    symptom keyword is present in the query text.
    Used to trigger the hard emergency bypass for aria_rex and all_prompts_aria_rex
    versions, which otherwise bypass the generic escalation check.
    """
    if not check_escalation(query_text):
        return False
    text_lower = query_text.lower()
    return any(kw in text_lower for kw in _SYMPTOM_KEYWORDS)


# =============================================================================
# BEHAVIOR ROTATION  (Section VII — Aria's Voice Configurations)
# Tags each nudge with a behavior category so recent behaviors can be excluded
# from the next nudge to avoid repetition.
# =============================================================================

# Keyword map: behavior_tag → list of trigger keywords/phrases (lowercase match)
_BEHAVIOR_KEYWORDS: dict[str, list[str]] = {
    "breathing":       ["breath", "slow breath", "5 slow breath", "take a breath", "inhale", "exhale"],
    "walking":         ["walk", "walking", "slow walk", "step outside", "go for a walk"],
    "hydration":       ["water", "drink water", "hydrat", "glass of water"],
    "sleep_hygiene":   ["sleep", "bed", "rest", "wind down", "lights off", "screen off before bed"],
    "screen_break":    ["screen", "step away from screen", "close the screen", "put down the phone"],
    "posture_reset":   ["drop shoulder", "sit up", "posture", "relax shoulder", "unclench"],
    "stillness":       ["sit quietly", "close eyes", "stillness", "pause", "sit still", "60 second"],
    "meal_timing":     ["eat", "meal", "food", "snack", "fueling", "skip a meal"],
    "movement":        ["move", "stretch", "stand up", "light movement", "get up"],
    "social_support":  ["friend", "together", "share with", "tell someone", "support"],
}


def tag_behavior(nudge_text: str) -> str:
    """
    Scan nudge_text for behavior keywords and return the first matched tag.
    Returns 'general' if no specific category is detected.
    """
    text_lower = nudge_text.lower()
    for tag, keywords in _BEHAVIOR_KEYWORDS.items():
        if any(kw in text_lower for kw in keywords):
            return tag
    return "general"


def get_recent_behaviors(agent_id: int, limit: int = 5) -> str:
    """
    Query the last `limit` BEHAVIOR_TAG values for the agent from AGENT_NUDGE_AUDIT.
    Returns a formatted string for injection into {recent_behaviors} in the prompt.
    Returns empty string for test agents (agent_id == 0) or on DB error.
    """
    if not agent_id or agent_id == 0:
        return ""
    try:
        conn = get_oracle_connection()
        cur  = conn.cursor()
        cur.execute("""
            SELECT BEHAVIOR_TAG FROM (
                SELECT BEHAVIOR_TAG
                FROM   AGENT_NUDGE_AUDIT
                WHERE  AGENT_ID = :agent_id
                  AND  BEHAVIOR_TAG IS NOT NULL
                ORDER  BY CREATED_AT DESC
            ) WHERE ROWNUM <= :limit
        """, agent_id=agent_id, limit=limit)
        rows = cur.fetchall()
        cur.close()
        conn.close()

        if not rows:
            return ""

        recent = [row[0] for row in rows]
        tags_str = ", ".join(recent)
        return (
            f"The last {len(recent)} nudge(s) for this patient used the following behavior type(s): {tags_str}. "
            "Do NOT repeat any of these behavior types in the current nudge. "
            "Choose a different visible physical action from the approved list."
        )
    except Exception as e:
        print(f"Warning: could not fetch recent behaviors: {e}")
        return ""


class NudgeRequest(BaseModel):
    agent_id: int
    query_text: str
    direct_nudge: bool = False
    k: int = 3  # <-- Add k with default 3
    version: str = "aria"  # "original" | "aria" | "rex" | "aria_rex"
    onboarding_profile: Optional[dict] = None  # for test agents (agent_id=0)

# def call_rag_llm(query_text: str) -> str:
    # """
    # Call the OpenAI LLM (or your RAG pipeline) to get the nudge message.
    # Uses the same API key as your RAG code.
    # """
    # # Use OpenAI API key from env (set in your RAG code)
    # api_key = os.environ.get("OPENAI_API_KEY")
    # if not api_key:
    #     raise HTTPException(status_code=500, detail="OpenAI API key not set")

    # # You can adjust the model as needed (e.g., "gpt-4o" or "gpt-3.5-turbo")
    # model = os.environ.get("OPENAI_MODEL", "gpt-5.2")

    # try:
    #     client = openai.OpenAI(api_key=api_key)
    #     response = client.chat.completions.create(
    #         model=model,
    #         messages=[
    #             {"role": "user", "content": query_text}
    #         ],
    #         max_tokens=512,
    #         temperature=0.7,
    #     )
    #     return response.choices[0].message.content.strip()
    # except Exception as e:
    #     print("? Error calling OpenAI LLM:", e)
    #     raise HTTPException(status_code=500, detail=f"RAG/LLM error: {e}")

# --- Helper: RAG CBT nudge using Pinecone vectorstore ---
# def call_rag_nudge(query_text: str) -> str:
#     """
#     Use Pinecone vectorstore and LangChain RAG pipeline to generate a nudge.
#     """
#     try:
#         load_dotenv()
#         # Use your secrets/config for Pinecone and OpenAI
#         api_key = os.environ.get("OPENAI_API_KEY")
#         os.environ["OPENAI_API_KEY"] = api_key
#         vectorstore_name = "Hypertension"
#         embd = OpenAIEmbeddings(model="text-embedding-3-small", openai_api_key=api_key)
#         vectorstore = load_vectorstore_pinecone(vectorstore_name)
#         model_name = os.environ.get("OPENAI_MODEL", "gpt-5-nano")
#         model = ChatOpenAI(temperature=1, model=model_name, openai_api_key=api_key)
#         rag_chain = setup_language_model_chain(vectorstore, topk=3)
#         # --- FIX: Always pass a dict to .invoke and extract the string result ---
#         response = rag_chain.invoke({
#             "question": query_text,
#             "context": "",
#             "chat_history": ""
#         })
#         # If response is not a string, try to extract content
#         if isinstance(response, dict) and "content" in response:
#             return response["content"]
#         return str(response)
#     except Exception as e:
#         print("? Error in RAG pipeline:", e)
#         raise HTTPException(status_code=500, detail=f"RAG pipeline error: {e}")

# @traceable(name="submit_nudge_endpoint")
# @app.post("/nudge/submit")
# def submit_nudge(req: NudgeRequest):
#     k = getattr(req, "k", 3)
#     vectorstore = load_vectorstore_pinecone("Hypertension")
#     rag_chain = setup_language_model_chain(vectorstore, topk=k)

#     # --- RAG logic similar to Streamlit UI ---
#     retriever = vectorstore.as_retriever(search_kwargs={"k": k})
#     # 1. Generate sub-questions
#     if getattr(req, "direct_nudge", False):
#         sub_questions = generate_queries_direct.invoke({"question": req.query_text})
#     else:
#         sub_questions = generate_queries.invoke({"question": req.query_text})
#     # 2. Retrieve docs for each sub-question
#     docs_per_q = [retriever.invoke(q) if q.strip() != "" else [] for q in sub_questions]
#     # 3. Collect all unique docs
#     all_docs = []
#     seen_ids = set()
#     for docs in docs_per_q:
#         for doc in docs:
#             pid = doc.metadata.get('paper_id', None)
#             if pid and pid not in seen_ids:
#                 all_docs.append(doc)
#                 seen_ids.add(pid)

#     # 4. For each sub-question, generate answer using context from retrieved docs
#     from langchain_core.prompts import ChatPromptTemplate
#     from langchain_core.output_parsers import StrOutputParser
#     from langchain_openai import ChatOpenAI

#     template = """
#         Previous Conversation:
#         {chat_history}

#         Answer the question comprehensively and with detailed logical points based on the following context and previous conversation:
#         {context}

#         Question: {question}

#         If the answer to the question is not present in the given context or previous conversation, let the user know explicitly that the answer is not present in the given context but continue answering the question to the best of your ability.
#     """
#     prompt1 = ChatPromptTemplate.from_template(template)
#     model_name = os.getenv("OPENAI_MODEL", "gpt-5.2")
#     model = ChatOpenAI(temperature=0, model=model_name, openai_api_key=os.getenv("OPENAI_API_KEY"))

#     rag_results = []
#     for i, subq in enumerate(sub_questions):
#         context_str = "\n\n".join(doc.page_content for doc in docs_per_q[i])
#         answer = (prompt1 | model | StrOutputParser()).invoke({
#             "context": context_str,
#             "question": subq,
#             "chat_history": ""
#         })
#         rag_results.append(answer)

#     # 5. Final context as QA pairs
#     # Filter out empty sub-questions and their corresponding rag_results
#     filtered_pairs = [
#         (q, a) for q, a in zip(sub_questions, rag_results) if q.strip() != ""
#     ]
#     filtered_sub_questions = [q for q, _ in filtered_pairs]
#     filtered_rag_results = [a for _, a in filtered_pairs]
#     final_context = format_qa_pairs(filtered_sub_questions, filtered_rag_results)
#     response = invoke_chain(rag_chain, req.query_text, final_context)
#     # 6. Final answer (nudge) using all docs as context
#     # all_context = "\n\n".join(doc.page_content for doc in all_docs)
                     
#     full_response = ''
#     for item in response:
#         full_response += item
                        
#     nudge_text = get_clean_nudge(full_response)

#     # 7. Prepare retrieved docs info for frontend
#     retrieved_docs = []
#     for i, q in enumerate(sub_questions):
#         if q.strip() != "":
#             docs = docs_per_q[i]
#             retrieved_docs.append({
#                 "sub_question": q,
#                 "docs": [
#                     {
#                         "id": doc.metadata.get("paper_id", ""),
#                         "title": doc.metadata.get("title", ""),
#                         "snippet": doc.page_content[:300]
#                     }
#                     for doc in docs
#                 ]
#             })

#     # 8. Save to audit table (as before)
#     sources = [doc.metadata.get('paper_id', 'Unknown Source') for doc in all_docs]
#     sources_json = json.dumps(list(set(sources)))
#     if req.agent_id and req.agent_id != 0:
#         conn = get_oracle_connection()
#         cur = conn.cursor()
#         cur.execute("""
#             INSERT INTO AGENT_NUDGE_AUDIT (agent_id, query_text, nudge_text, REFERENCED_ARTICLES)
#             VALUES (:agent_id, :query_text, :nudge_text, :sources)
#         """, {
#             "agent_id": req.agent_id,
#             "query_text": req.query_text,
#             "nudge_text": nudge_text,
#             "sources": sources_json
#         })
#         conn.commit()
#         cur.close()
#         conn.close()

#     # 9. Return all results in a structured way for frontend
#     if getattr(req, "direct_nudge", False):
#         return {"nudge_text": nudge_text}
#     return {
#         "nudge_text": nudge_text,
#         "sub_questions": sub_questions,
#         "retrieved_docs": retrieved_docs,
#         "final_context": final_context
#     }

@traceable(name="submit_nudge_endpoint")
@app.post("/nudge/submit")
def submit_nudge(req: NudgeRequest, user=Depends(verify_token)):
    version = getattr(req, "version", "aria")
    # ── ESCALATION CHECK ──────────────────────────────────────────────────────
    # All versions: crisis BP + reported symptoms → hard emergency bypass (TC-FP-05 fix)
    if check_emergency_with_symptoms(req.query_text):
        return {"nudge_text": ESCALATION_MESSAGE, "escalation": True}
    # Non-Rex versions: crisis BP alone (no symptoms required) → escalation
    if version not in ("rex", "aria_rex", "all_prompts_aria_rex", "aria_rex_split") and check_escalation(req.query_text):
        return {"nudge_text": ESCALATION_MESSAGE, "escalation": True}
    # ─────────────────────────────────────────────────────────────────────────

    k = getattr(req, "k", 3)
    vectorstore = load_vectorstore_pinecone("Hypertension")
    retriever = vectorstore.as_retriever(search_kwargs={"k": k})
    
    is_direct = getattr(req, "direct_nudge", False)
    # 1. Tiered Staging: Decomposition
    if version == "all_prompts_aria_rex":
        query_chain = generate_queries_combined
    elif version == "aria_rex_split":
        query_chain = generate_queries_split
    else:
        query_chain = generate_queries_direct if is_direct else generate_queries
    sub_questions = [q.strip() for q in query_chain.invoke({"question": req.query_text}) if q.strip()]

    # 2. Parallel Hop: Setup Internal Chain
    if version == "all_prompts_aria_rex":
        sub_answer_template = template_combined_sub_answer
    elif version == "aria_rex_split":
        sub_answer_template = template_split_sub_answer
    else:
        sub_answer_template = "Context: {context}\nQuestion: {question}\nAnswer logically."
    sub_chain_worker = ChatPromptTemplate.from_template(sub_answer_template) | model_worker | StrOutputParser()
    
    ordered_hop_results = []
    # Parallel Execution
    if is_direct:
        # OPTIMIZATION: Skip thread pool overhead for a single query
        for q in sub_questions: # Usually just one
            result = process_sub_query_parallel(q, retriever, sub_chain_worker)
            ordered_hop_results.append(result)
    else:
        hop_results_mapped = {}
        with concurrent.futures.ThreadPoolExecutor() as executor:
            # We map the future to the question itself to keep track of order
            future_to_subq = {
                executor.submit(process_sub_query_parallel, q, retriever, sub_chain_worker): q 
                for q in sub_questions
            }
            for future in concurrent.futures.as_completed(future_to_subq):
                q = future_to_subq[future]
                hop_results_mapped[q] = future.result()
                
        # Re-order results to match the original sub_questions list
        ordered_hop_results = [hop_results_mapped[q] for q in sub_questions]
    
    # 3. Organizing Tiered Data - Knowledge Consolidation
    rag_answers = [res["answer"] for res in ordered_hop_results]
    retrieved_docs_meta = []
    all_paper_ids = []

    # Iterate through results to prepare frontend metadata and audit sources
    # for res in hop_results:
    #     doc_list = []
    #     for doc in res["docs"]:
    #         pid = doc.metadata.get("paper_id", "Unknown")
    #         if pid not in all_paper_ids:
    #             all_paper_ids.append(pid)
            
    #         doc_list.append({
    #             "id": pid,
    #             "title": doc.metadata.get("title", ""),
    #             "snippet": doc.page_content[:300]
    #         })
        
    #     # Associate documents with their specific sub-query
    #     retrieved_docs_meta.append({
    #         "sub_question": next((q for q in sub_questions if q in res["answer"]), "Related Query"),
    #         "docs": doc_list
    #     })
    for idx, res in enumerate(ordered_hop_results):
        pids = [doc.metadata.get("paper_id", "Unknown") for doc in res["docs"]]
        all_paper_ids.extend(pids)
        
        # Prepare metadata for frontend
        retrieved_docs_meta.append({
            "sub_question": sub_questions[idx] if idx < len(sub_questions) else "Follow-up",
            "docs": [{"id": d.metadata.get("paper_id"), "title": d.metadata.get("title", ""), "snippet": d.page_content[:300]} for d in res["docs"]]
        })

    # 4. Final Synthesis
    # Using format_qa_pairs to create a staged context for the final LLM call
    final_context_qa = format_qa_pairs(sub_questions[:len(rag_answers)], rag_answers)
    rag_chain = setup_language_model_chain(vectorstore, topk=k)
    
    # full_response = rag_chain.invoke({
    #     "question": req.query_text,
    #     "context": final_context_qa,
    #     "chat_history": ""
    # })
    # nudge_text = get_clean_nudge(full_response)
    
    # Step 3 — Fetch all onboarding personalization
    personalization = build_nudge_personalization(req.agent_id, req.query_text)
    personality_instructions = personalization["personality_instructions"]
    barrier_instructions     = personalization["barrier_instructions"]
    motivation_instructions  = personalization["motivation_instructions"]
    stress_instructions      = personalization["stress_instructions"]
    tone_instructions        = personalization["tone_instructions"]
    routine_instructions     = personalization["routine_instructions"]
    support_instructions     = personalization["support_instructions"]

    # Step 4 — Detect health patterns from query text
    detected_patterns = detect_patterns(req.query_text)

    # Step 5 — Fetch recent behavior tags to avoid repetition
    recent_behaviors = get_recent_behaviors(req.agent_id)

    # Step 6 — Route to correct chain based on version (set at top of function)
    if version == "original":
        active_chain = legacy_setup_language_model_chain(vectorstore, topk=k)
        nudge_text = active_chain.invoke({
            "question":    req.query_text,
            "context":     final_context_qa,
            "chat_history": "",
        })
    elif version == "rex":
        active_chain = setup_language_model_chain_rex(vectorstore, k)
        nudge_text = active_chain.invoke({
            "question":    req.query_text,
            "context":     final_context_qa,
            "chat_history": "",
        })
    elif version in ("aria_rex", "all_prompts_aria_rex"):
        active_chain = setup_language_model_chain_combined(vectorstore, k)
        nudge_text = active_chain.invoke({
            "question":                 req.query_text,
            "context":                  final_context_qa,
            "chat_history":             "",
            "personality_instructions": personality_instructions,
            "detected_patterns":        detected_patterns,
            "recent_behaviors":         recent_behaviors,
            "barrier_instructions":     barrier_instructions,
            "motivation_instructions":  motivation_instructions,
            "stress_instructions":      stress_instructions,
            "tone_instructions":        tone_instructions,
            "routine_instructions":     routine_instructions,
            "support_instructions":     support_instructions,
        })
    elif version == "aria_rex_split":
        # Call 3: full Aria soul (template_final) + Rex moderate grounding via detected_patterns
        active_chain = setup_language_model_chain_split(vectorstore, k)
        nudge_text_stream = invoke_chain(
            active_chain,
            question=req.query_text,
            context=final_context_qa,
            personality_instructions=personality_instructions,
            detected_patterns=detected_patterns,
            recent_behaviors=recent_behaviors,
            barrier_instructions=barrier_instructions,
            motivation_instructions=motivation_instructions,
            stress_instructions=stress_instructions,
            tone_instructions=tone_instructions,
            routine_instructions=routine_instructions,
            support_instructions=support_instructions,
        )
        nudge_text = "".join(nudge_text_stream)
    else:  # default: "aria"
        nudge_text = rag_chain.invoke({
            "question":                 req.query_text,
            "context":                  final_context_qa,
            "chat_history":             "",
            "personality_instructions": personality_instructions,
            "detected_patterns":        detected_patterns,
            "recent_behaviors":         recent_behaviors,
            "barrier_instructions":     barrier_instructions,
            "motivation_instructions":  motivation_instructions,
            "stress_instructions":      stress_instructions,
            "tone_instructions":        tone_instructions,
            "routine_instructions":     routine_instructions,
            "support_instructions":     support_instructions,
        })
    

    # 5. Metadata Tracking & Oracle Audit
    behavior_tag = tag_behavior(nudge_text)
    if req.agent_id and req.agent_id != 0:
        try:
            conn = get_oracle_connection()
            cur = conn.cursor()
            cur.execute("""
                INSERT INTO AGENT_NUDGE_AUDIT (
                    agent_id, query_text, nudge_text, REFERENCED_ARTICLES, BEHAVIOR_TAG,
                    VERSION, PERSONALITY_USED, PATTERNS_DETECTED,
                    SUB_QUESTIONS, SUB_ANSWERS, QUERY_TEMPLATE_USED
                )
                VALUES (
                    :agent_id, :query_text, :nudge_text, :sources, :behavior_tag,
                    :version, :personality_used, :patterns_detected,
                    :sub_questions, :sub_answers, :query_template_used
                )
            """, {
                "agent_id": req.agent_id,
                "query_text": req.query_text,
                "nudge_text": nudge_text,
                "sources": json.dumps(all_paper_ids),
                "behavior_tag": behavior_tag,
                "version":              version,
                "personality_used":     personality_instructions[:3000] if personality_instructions else None,
                "patterns_detected":    detected_patterns[:2000] if detected_patterns else None,
                "sub_questions":        json.dumps(sub_questions)[:3000] if sub_questions else None,
                "sub_answers":          json.dumps(rag_answers)[:3000] if rag_answers else None,
                "query_template_used":  req.query_text[:4000],
            })
            conn.commit()
            cur.close()
            conn.close()
        except Exception as e:
            print(f"Database Error: {e}")
    # Final Return logic
    if getattr(req, "direct_nudge", False):
        return {"nudge_text": nudge_text}
    return {
        "nudge_text": nudge_text,
        "sub_questions": sub_questions,
        "retrieved_docs": retrieved_docs_meta,
        "final_context": final_context_qa,
        "behavior_tag": behavior_tag,
        "personality_used": personality_instructions or "",
        "patterns_detected": detected_patterns or "",
    }

# --- Agentic RAG Endpoint ---

@app.post("/nudge/agentic/submit")
def submit_nudge_agentic(req: NudgeRequest, user=Depends(verify_token)):
    """
    Agentic RAG endpoint — 5-step agent loop:
    Triage → Selective Retrieval → Quality Check → Synthesis → Validation
    """
    # Escalation checks (same as /nudge/submit)
    if check_emergency_with_symptoms(req.query_text):
        return {"nudge_text": ESCALATION_MESSAGE, "escalation": True}
    if check_escalation(req.query_text):
        return {"nudge_text": ESCALATION_MESSAGE, "escalation": True}

    k = getattr(req, "k", 3)

    # Build personalization and patterns (same helpers as existing pipeline)
    personalization  = build_nudge_personalization(req.agent_id, req.query_text, req.onboarding_profile)
    detected_patterns = detect_patterns(req.query_text)
    recent_behaviors  = get_recent_behaviors(req.agent_id)

    # Run the agentic pipeline
    result = run_agentic_rag(
        query_text        = req.query_text,
        personalization   = personalization,
        detected_patterns = detected_patterns,
        recent_behaviors  = recent_behaviors,
        k                 = k,
    )

    nudge_text     = result["nudge_text"]
    agent_trace    = result["agent_trace"]
    sub_questions  = result["sub_questions"]
    retrieved_docs = result["retrieved_docs"]
    final_context  = result["final_context"]
    all_paper_ids  = result["all_paper_ids"]

    # Behavior tagging + audit (same as existing pipeline)
    behavior_tag = tag_behavior(nudge_text)
    if req.agent_id and req.agent_id != 0:
        try:
            conn = get_oracle_connection()
            cur  = conn.cursor()
            cur.execute("""
                INSERT INTO AGENT_NUDGE_AUDIT (
                    agent_id, query_text, nudge_text, REFERENCED_ARTICLES, BEHAVIOR_TAG,
                    VERSION, PERSONALITY_USED, PATTERNS_DETECTED,
                    SUB_QUESTIONS, SUB_ANSWERS, QUERY_TEMPLATE_USED, AGENT_TRACE
                )
                VALUES (
                    :agent_id, :query_text, :nudge_text, :sources, :behavior_tag,
                    :version, :personality_used, :patterns_detected,
                    :sub_questions, :sub_answers, :query_template_used, :agent_trace
                )
            """, {
                "agent_id":          req.agent_id,
                "query_text":        req.query_text,
                "nudge_text":        nudge_text,
                "sources":           json.dumps(all_paper_ids),
                "behavior_tag":      behavior_tag,
                "version":           "agentic",
                "personality_used":  personalization.get("personality_instructions", "")[:3000] or None,
                "patterns_detected": detected_patterns[:2000] if detected_patterns else None,
                "sub_questions":     json.dumps(sub_questions)[:3000] if sub_questions else None,
                "sub_answers":       None,
                "query_template_used": req.query_text[:4000],
                "agent_trace":       json.dumps(agent_trace)[:4000],
            })
            conn.commit()
            cur.close()
            conn.close()
        except Exception as e:
            print(f"Agentic RAG DB Error: {e}")

    return {
        "nudge_text":        nudge_text,
        "agent_trace":       agent_trace,
        "sub_questions":     sub_questions,
        "retrieved_docs":    retrieved_docs,
        "final_context":     final_context,
        "behavior_tag":      behavior_tag,
        "personality_used":  personalization.get("personality_instructions", "") or "",
        "patterns_detected": detected_patterns or "",
        "triage":            result["triage"],
    }


# --- Compare: shared pipeline helper ---

def _run_nudge_for_version(version, req, vectorstore, retriever, k,
                            personalization, detected_patterns, recent_behaviors):
    """Run the full 3-step pipeline for one version. Used by /nudge/compare."""
    personality_instructions = personalization["personality_instructions"]
    barrier_instructions     = personalization["barrier_instructions"]
    motivation_instructions  = personalization["motivation_instructions"]
    stress_instructions      = personalization["stress_instructions"]
    tone_instructions        = personalization["tone_instructions"]
    routine_instructions     = personalization["routine_instructions"]
    support_instructions     = personalization["support_instructions"]

    # Step 1 — Question Generation
    if version == "all_prompts_aria_rex":
        query_chain = generate_queries_combined
    elif version == "aria_rex_split":
        query_chain = generate_queries_split
    else:
        query_chain = generate_queries_direct if req.direct_nudge else generate_queries
    sub_questions = [q.strip() for q in query_chain.invoke({"question": req.query_text}) if q.strip()]

    # Step 2 — Parallel Hop
    if version == "all_prompts_aria_rex":
        sub_tmpl = template_combined_sub_answer
    elif version == "aria_rex_split":
        sub_tmpl = template_split_sub_answer
    else:
        sub_tmpl = "Context: {context}\nQuestion: {question}\nAnswer logically."
    sub_chain_worker = ChatPromptTemplate.from_template(sub_tmpl) | model_worker | StrOutputParser()

    ordered_hop_results = []
    if req.direct_nudge:
        for q in sub_questions:
            ordered_hop_results.append(process_sub_query_parallel(q, retriever, sub_chain_worker))
    else:
        hop_results_mapped = {}
        with concurrent.futures.ThreadPoolExecutor() as executor:
            future_to_subq = {
                executor.submit(process_sub_query_parallel, q, retriever, sub_chain_worker): q
                for q in sub_questions
            }
            for future in concurrent.futures.as_completed(future_to_subq):
                q = future_to_subq[future]
                hop_results_mapped[q] = future.result()
        ordered_hop_results = [hop_results_mapped[q] for q in sub_questions]

    rag_answers = [res["answer"] for res in ordered_hop_results]
    paper_ids = []
    for res in ordered_hop_results:
        paper_ids.extend([doc.metadata.get("paper_id", "Unknown") for doc in res["docs"]])
    final_context_qa = format_qa_pairs(sub_questions[:len(rag_answers)], rag_answers)

    # Step 3 — Final Synthesis
    shared_invoke_args = {
        "question":                 req.query_text,
        "context":                  final_context_qa,
        "chat_history":             "",
        "personality_instructions": personality_instructions,
        "detected_patterns":        detected_patterns,
        "recent_behaviors":         recent_behaviors,
        "barrier_instructions":     barrier_instructions,
        "motivation_instructions":  motivation_instructions,
        "stress_instructions":      stress_instructions,
        "tone_instructions":        tone_instructions,
        "routine_instructions":     routine_instructions,
        "support_instructions":     support_instructions,
    }
    if version == "aria_rex_split":
        # Full Aria soul (template_final) + Rex moderate grounding via detected_patterns
        active_chain = setup_language_model_chain_split(vectorstore, k)
        nudge_text = "".join(invoke_chain(active_chain, **{
            k: v for k, v in shared_invoke_args.items()
            if k in ("question", "context", "personality_instructions", "detected_patterns",
                     "recent_behaviors", "barrier_instructions", "motivation_instructions",
                     "stress_instructions", "tone_instructions", "routine_instructions",
                     "support_instructions")
        }))
    else:
        active_chain = setup_language_model_chain_combined(vectorstore, k)
        nudge_text = active_chain.invoke(shared_invoke_args)

    behavior_tag = tag_behavior(nudge_text)
    return {
        "nudge_text":        nudge_text,
        "sub_questions":     sub_questions,
        "final_context":     final_context_qa,
        "behavior_tag":      behavior_tag,
        "patterns_detected": detected_patterns,
        "personality_used":  personality_instructions or "",
        "paper_ids":         paper_ids,
    }


@app.post("/nudge/compare")
def compare_nudge(req: NudgeRequest, user=Depends(verify_token)):
    """Run aria_rex and all_prompts_aria_rex in parallel and return both results side-by-side."""
    k = getattr(req, "k", 3)
    vectorstore = load_vectorstore_pinecone("Hypertension")
    retriever = vectorstore.as_retriever(search_kwargs={"k": k})

    # Shared setup — run once for both versions
    personalization   = build_nudge_personalization(req.agent_id, req.query_text)
    detected_patterns = detect_patterns(req.query_text)
    recent_behaviors  = get_recent_behaviors(req.agent_id)

    # Run both versions in parallel
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:
        future_fp = executor.submit(
            _run_nudge_for_version,
            "aria_rex", req, vectorstore, retriever, k,
            personalization, detected_patterns, recent_behaviors
        )
        future_ap = executor.submit(
            _run_nudge_for_version,
            "all_prompts_aria_rex", req, vectorstore, retriever, k,
            personalization, detected_patterns, recent_behaviors
        )
        result_fp = future_fp.result()
        result_ap = future_ap.result()

    # Audit both results to DB
    for ver, result in [("aria_rex", result_fp), ("all_prompts_aria_rex", result_ap)]:
        if req.agent_id and req.agent_id != 0:
            try:
                conn = get_oracle_connection()
                cur = conn.cursor()
                cur.execute("""
                    INSERT INTO AGENT_NUDGE_AUDIT (
                        agent_id, query_text, nudge_text, REFERENCED_ARTICLES, BEHAVIOR_TAG,
                        VERSION, PERSONALITY_USED, PATTERNS_DETECTED,
                        SUB_QUESTIONS, SUB_ANSWERS, QUERY_TEMPLATE_USED
                    ) VALUES (
                        :agent_id, :query_text, :nudge_text, :sources, :behavior_tag,
                        :version, :personality_used, :patterns_detected,
                        :sub_questions, :sub_answers, :query_template_used
                    )
                """, {
                    "agent_id":            req.agent_id,
                    "query_text":          req.query_text,
                    "nudge_text":          result["nudge_text"],
                    "sources":             json.dumps(result.get("paper_ids", [])),
                    "behavior_tag":        result["behavior_tag"],
                    "version":             ver,
                    "personality_used":    result["personality_used"][:3000] if result["personality_used"] else None,
                    "patterns_detected":   result["patterns_detected"][:2000] if result["patterns_detected"] else None,
                    "sub_questions":       json.dumps(result.get("sub_questions", []))[:3000],
                    "sub_answers":         result.get("final_context", "")[:3000],
                    "query_template_used": req.query_text[:4000],
                })
                conn.commit()
                cur.close()
                conn.close()
            except Exception as e:
                print(f"Compare audit DB error ({ver}): {e}")

    return {
        "final_prompt": result_fp,
        "all_prompts":  result_ap,
    }


@app.post("/nudge/compare2")
def compare_nudge2(req: NudgeRequest, user=Depends(verify_token)):
    """Run aria_rex (Final Prompt) and aria_rex_split in parallel and return both results side-by-side."""
    k = getattr(req, "k", 3)
    vectorstore = load_vectorstore_pinecone("Hypertension")
    retriever = vectorstore.as_retriever(search_kwargs={"k": k})

    personalization   = build_nudge_personalization(req.agent_id, req.query_text)
    detected_patterns = detect_patterns(req.query_text)
    recent_behaviors  = get_recent_behaviors(req.agent_id)

    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:
        future_fp = executor.submit(
            _run_nudge_for_version,
            "aria_rex", req, vectorstore, retriever, k,
            personalization, detected_patterns, recent_behaviors
        )
        future_sp = executor.submit(
            _run_nudge_for_version,
            "aria_rex_split", req, vectorstore, retriever, k,
            personalization, detected_patterns, recent_behaviors
        )
        result_fp = future_fp.result()
        result_sp = future_sp.result()

    for ver, result in [("aria_rex", result_fp), ("aria_rex_split", result_sp)]:
        if req.agent_id and req.agent_id != 0:
            try:
                conn = get_oracle_connection()
                cur = conn.cursor()
                cur.execute("""
                    INSERT INTO AGENT_NUDGE_AUDIT (
                        agent_id, query_text, nudge_text, REFERENCED_ARTICLES, BEHAVIOR_TAG,
                        VERSION, PERSONALITY_USED, PATTERNS_DETECTED,
                        SUB_QUESTIONS, SUB_ANSWERS, QUERY_TEMPLATE_USED
                    ) VALUES (
                        :agent_id, :query_text, :nudge_text, :sources, :behavior_tag,
                        :version, :personality_used, :patterns_detected,
                        :sub_questions, :sub_answers, :query_template_used
                    )
                """, {
                    "agent_id":            req.agent_id,
                    "query_text":          req.query_text,
                    "nudge_text":          result["nudge_text"],
                    "sources":             json.dumps(result.get("paper_ids", [])),
                    "behavior_tag":        result["behavior_tag"],
                    "version":             ver,
                    "personality_used":    result["personality_used"][:3000] if result["personality_used"] else None,
                    "patterns_detected":   result["patterns_detected"][:2000] if result["patterns_detected"] else None,
                    "sub_questions":       json.dumps(result.get("sub_questions", []))[:3000],
                    "sub_answers":         result.get("final_context", "")[:3000],
                    "query_template_used": req.query_text[:4000],
                })
                conn.commit()
                cur.close()
                conn.close()
            except Exception as e:
                print(f"Compare2 audit DB error ({ver}): {e}")

    return {
        "final_prompt":  result_fp,
        "aria_rex_split": result_sp,
    }


@app.post("/nudge/compare3")
def compare_nudge3(req: NudgeRequest, user=Depends(verify_token)):
    """Run aria_rex_split and agentic in parallel — Compare Mode 3."""
    # Escalation check applies to both
    if check_emergency_with_symptoms(req.query_text):
        return {"nudge_text": ESCALATION_MESSAGE, "escalation": True}
    if check_escalation(req.query_text):
        return {"nudge_text": ESCALATION_MESSAGE, "escalation": True}

    k = getattr(req, "k", 3)
    vectorstore      = load_vectorstore_pinecone("Hypertension")
    retriever        = vectorstore.as_retriever(search_kwargs={"k": k})
    personalization  = build_nudge_personalization(req.agent_id, req.query_text)
    detected_patterns = detect_patterns(req.query_text)
    recent_behaviors  = get_recent_behaviors(req.agent_id)

    def _run_split():
        return _run_nudge_for_version(
            "aria_rex_split", req, vectorstore, retriever, k,
            personalization, detected_patterns, recent_behaviors
        )

    def _run_agentic():
        result = run_agentic_rag(
            query_text        = req.query_text,
            personalization   = personalization,
            detected_patterns = detected_patterns,
            recent_behaviors  = recent_behaviors,
            k                 = k,
        )
        result["behavior_tag"] = tag_behavior(result["nudge_text"])
        return result

    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:
        future_split   = executor.submit(_run_split)
        future_agentic = executor.submit(_run_agentic)
        result_split   = future_split.result()
        result_agentic = future_agentic.result()

    # Audit both to DB
    for ver, result in [("aria_rex_split", result_split), ("agentic", result_agentic)]:
        if req.agent_id and req.agent_id != 0:
            try:
                conn = get_oracle_connection()
                cur  = conn.cursor()
                cur.execute("""
                    INSERT INTO AGENT_NUDGE_AUDIT (
                        agent_id, query_text, nudge_text, REFERENCED_ARTICLES, BEHAVIOR_TAG,
                        VERSION, PERSONALITY_USED, PATTERNS_DETECTED,
                        SUB_QUESTIONS, SUB_ANSWERS, QUERY_TEMPLATE_USED, AGENT_TRACE
                    ) VALUES (
                        :agent_id, :query_text, :nudge_text, :sources, :behavior_tag,
                        :version, :personality_used, :patterns_detected,
                        :sub_questions, :sub_answers, :query_template_used, :agent_trace
                    )
                """, {
                    "agent_id":            req.agent_id,
                    "query_text":          req.query_text,
                    "nudge_text":          result["nudge_text"],
                    "sources":             json.dumps(result.get("all_paper_ids", result.get("paper_ids", []))),
                    "behavior_tag":        result["behavior_tag"],
                    "version":             ver,
                    "personality_used":    personalization.get("personality_instructions", "")[:3000] or None,
                    "patterns_detected":   detected_patterns[:2000] if detected_patterns else None,
                    "sub_questions":       json.dumps(result.get("sub_questions", []))[:3000],
                    "sub_answers":         result.get("final_context", "")[:3000],
                    "query_template_used": req.query_text[:4000],
                    "agent_trace":         json.dumps(result.get("agent_trace", []))[:4000] if ver == "agentic" else None,
                })
                conn.commit()
                cur.close()
                conn.close()
            except Exception as e:
                print(f"Compare3 audit DB error ({ver}): {e}")

    return {
        "aria_rex_split": result_split,
        "agentic":         result_agentic,
    }


# --- Fetch nudge history for agent ---

@app.get("/nudge/agent/{agent_id}/nudges")
def get_agent_nudges(
    agent_id: int,
    page: int = 1,
    limit: int = 10,
    user=Depends(verify_token),
):
    page  = max(1, page)
    limit = max(1, min(limit, 50))
    offset = (page - 1) * limit
    try:
        conn = get_oracle_connection()
        cur  = conn.cursor()

        # Total count
        cur.execute(
            "SELECT COUNT(*) FROM AGENT_NUDGE_AUDIT WHERE agent_id = :agent_id",
            agent_id=agent_id,
        )
        total = cur.fetchone()[0]

        # Paginated page
        cur.execute(
            "SELECT id, query_text, nudge_text, created_at, version, behavior_tag, "
            "REFERENCED_ARTICLES as referenced_articles "
            "FROM AGENT_NUDGE_AUDIT WHERE agent_id = :agent_id "
            "ORDER BY created_at DESC "
            "OFFSET :offset ROWS FETCH NEXT :limit ROWS ONLY",
            agent_id=agent_id,
            offset=offset,
            limit=limit,
        )
        rows    = cur.fetchall()
        columns = [col[0].lower() for col in cur.description]
        items   = []
        for row in rows:
            row_dict = dict(zip(columns, row))
            for k in ["query_text", "nudge_text"]:
                v = row_dict.get(k)
                if hasattr(v, "read"):
                    row_dict[k] = v.read()
            if "referenced_articles" in row_dict and row_dict["referenced_articles"]:
                v = row_dict["referenced_articles"]
                if hasattr(v, "read"):
                    v = v.read()
                row_dict["referenced_articles"] = [aid.strip() for aid in v.split(",") if aid.strip()]
            else:
                row_dict["referenced_articles"] = []
            items.append(row_dict)

        cur.close()
        conn.close()
        import math
        return {
            "items": items,
            "total": total,
            "page":  page,
            "pages": max(1, math.ceil(total / limit)),
            "limit": limit,
        }
    except Exception as e:
        print(f"? Error in get_agent_nudges: {e}")
        raise HTTPException(status_code=500, detail=f"Backend error: {e}")

# --- Serve test agent names from JSON ---
@app.get("/test-agents/names")
def get_test_agent_names(user=Depends(verify_token)):
    test_agents_path = os.path.join(os.path.dirname(__file__), "data", "agents_test_data.json")
    with open(test_agents_path, "r", encoding="utf-8") as f:
        test_agents = json.load(f)
    # Return id and name for dropdown
    return [{"id": f"test:{i}", "name": agent["agent_name"]} for i, agent in enumerate(test_agents)]

@app.get("/test-agents/{test_id}")
def get_test_agent_data(test_id: str, user=Depends(verify_token)):
    # test_id format: "test:0", "test:1", etc.
    idx = None
    if test_id.startswith("test:"):
        try:
            idx = int(test_id.split(":")[1])
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid test agent id")
    else:
        raise HTTPException(status_code=400, detail="Invalid test agent id")
    test_agents_path = os.path.join(os.path.dirname(__file__), "data", "agents_test_data.json")
    with open(test_agents_path, "r", encoding="utf-8") as f:
        test_agents = json.load(f)
    if idx < 0 or idx >= len(test_agents):
        raise HTTPException(status_code=404, detail="Test agent not found")
    return test_agents[idx]


# =============================================================================
# PUBLIC QUESTIONNAIRE ENDPOINTS — No authentication required
# =============================================================================

class OnboardingPayload(BaseModel):
    agent_identifier: str
    agent_source: str  # 'db' or 'json'
    agent_db_id: Optional[int] = None
    barriers: Optional[str] = None          # comma-separated codes e.g. "B_TIME,B_DOUBT"
    motivation_code: Optional[str] = None
    personal_goal_text: Optional[str] = None
    stress_code: Optional[str] = None
    tone_code: Optional[str] = None
    routine_code: Optional[str] = None
    support_code: Optional[str] = None
    medications_json: Optional[str] = None  # JSON array of medication objects
    p_c1: Optional[int] = None
    p_c2: Optional[int] = None
    p_c3: Optional[int] = None
    p_n1: Optional[int] = None
    p_n2: Optional[int] = None
    p_n3: Optional[int] = None
    p_a1: Optional[int] = None
    p_a2: Optional[int] = None
    p_e1: Optional[int] = None
    p_e2: Optional[int] = None
    p_o1: Optional[int] = None
    p_o2: Optional[int] = None


def _classify_trait_3item(score: int) -> str:
    if score <= 6:
        return "LOW"
    elif score <= 11:
        return "MODERATE"
    return "HIGH"


def _classify_trait_2item(score: int) -> str:
    if score <= 4:
        return "LOW"
    elif score <= 7:
        return "MODERATE"
    return "HIGH"


def _compute_personality_levels(p: OnboardingPayload):
    levels = {"c": None, "n": None, "a": None, "e": None, "o": None}
    if all(v is not None for v in [p.p_c1, p.p_c2, p.p_c3]):
        levels["c"] = _classify_trait_3item(p.p_c1 + p.p_c2 + (6 - p.p_c3))
    if all(v is not None for v in [p.p_n1, p.p_n2, p.p_n3]):
        levels["n"] = _classify_trait_3item(p.p_n1 + p.p_n2 + (6 - p.p_n3))
    if all(v is not None for v in [p.p_a1, p.p_a2]):
        levels["a"] = _classify_trait_2item(p.p_a1 + (6 - p.p_a2))
    if all(v is not None for v in [p.p_e1, p.p_e2]):
        levels["e"] = _classify_trait_2item(p.p_e1 + (6 - p.p_e2))
    if all(v is not None for v in [p.p_o1, p.p_o2]):
        levels["o"] = _classify_trait_2item(p.p_o1 + (6 - p.p_o2))
    return levels


@app.get("/public/questionnaire/agents")
def get_questionnaire_agents():
    """Return merged list of DB agents + JSON test agents for the questionnaire dropdown. No auth required."""
    result = []

    # DB agents
    try:
        conn = get_oracle_connection()
        cur = conn.cursor()
        cur.execute("SELECT id, name FROM AGENTS ORDER BY name")
        for row in cur.fetchall():
            result.append({"identifier": row[1], "label": row[1], "source": "db", "db_id": row[0]})
        cur.close()
        conn.close()
    except Exception as e:
        print(f"Warning: could not load DB agents for questionnaire: {e}")

    # JSON test agents
    try:
        test_agents_path = os.path.join(os.path.dirname(__file__), "data", "agents_test_data.json")
        with open(test_agents_path, "r", encoding="utf-8") as f:
            test_agents = json.load(f)
        db_names = {a["identifier"] for a in result}
        for agent in test_agents:
            name = agent["agent_name"]
            if name not in db_names:
                result.append({"identifier": name, "label": f"{name} (Test)", "source": "json", "db_id": None})
    except Exception as e:
        print(f"Warning: could not load JSON test agents: {e}")

    return result


@app.get("/public/questionnaire/{identifier}")
def get_questionnaire(identifier: str):
    """Fetch existing onboarding response for an agent. Returns 404 if not found."""
    conn = get_oracle_connection()
    cur = conn.cursor()
    cur.execute("""
        SELECT ID, AGENT_IDENTIFIER, AGENT_SOURCE, AGENT_DB_ID,
               BARRIERS, MOTIVATION_CODE, PERSONAL_GOAL_TEXT,
               STRESS_CODE, TONE_CODE, ROUTINE_CODE, SUPPORT_CODE,
               MEDICATIONS_JSON,
               P_C1, P_C2, P_C3, P_N1, P_N2, P_N3,
               P_A1, P_A2, P_E1, P_E2, P_O1, P_O2,
               PERSONALITY_C_LEVEL, PERSONALITY_N_LEVEL, PERSONALITY_A_LEVEL,
               PERSONALITY_E_LEVEL, PERSONALITY_O_LEVEL,
               CREATED_AT, UPDATED_AT
        FROM AGENT_ONBOARDING
        WHERE AGENT_IDENTIFIER = :identifier
    """, identifier=identifier)
    row = cur.fetchone()
    if not row:
        cur.close()
        conn.close()
        raise HTTPException(status_code=404, detail="No questionnaire found for this agent")
    # Read CLOB value (MEDICATIONS_JSON at index 11) while connection is still open
    row = list(row)
    if row[11] is not None and not isinstance(row[11], str):
        row[11] = row[11].read()
    cur.close()
    conn.close()
    cols = [
        "id", "agent_identifier", "agent_source", "agent_db_id",
        "barriers", "motivation_code", "personal_goal_text",
        "stress_code", "tone_code", "routine_code", "support_code",
        "medications_json",
        "p_c1", "p_c2", "p_c3", "p_n1", "p_n2", "p_n3",
        "p_a1", "p_a2", "p_e1", "p_e2", "p_o1", "p_o2",
        "personality_c_level", "personality_n_level", "personality_a_level",
        "personality_e_level", "personality_o_level",
        "created_at", "updated_at"
    ]
    data = dict(zip(cols, row))
    for k in ["created_at", "updated_at"]:
        if data[k]:
            data[k] = str(data[k])
    return data


@app.post("/public/questionnaire")
def save_questionnaire(payload: OnboardingPayload):
    """Save or update onboarding questionnaire for an agent. No auth required."""
    levels = _compute_personality_levels(payload)
    conn = get_oracle_connection()
    cur = conn.cursor()

    # Check if record exists
    cur.execute(
        "SELECT ID FROM AGENT_ONBOARDING WHERE AGENT_IDENTIFIER = :identifier",
        identifier=payload.agent_identifier
    )
    existing = cur.fetchone()

    if existing:
        cur.execute("""
            UPDATE AGENT_ONBOARDING SET
                AGENT_SOURCE = :source,
                AGENT_DB_ID = :db_id,
                BARRIERS = :barriers,
                MOTIVATION_CODE = :motivation_code,
                PERSONAL_GOAL_TEXT = :personal_goal_text,
                STRESS_CODE = :stress_code,
                TONE_CODE = :tone_code,
                ROUTINE_CODE = :routine_code,
                SUPPORT_CODE = :support_code,
                MEDICATIONS_JSON = :medications_json,
                P_C1 = :p_c1, P_C2 = :p_c2, P_C3 = :p_c3,
                P_N1 = :p_n1, P_N2 = :p_n2, P_N3 = :p_n3,
                P_A1 = :p_a1, P_A2 = :p_a2,
                P_E1 = :p_e1, P_E2 = :p_e2,
                P_O1 = :p_o1, P_O2 = :p_o2,
                PERSONALITY_C_LEVEL = :c_level,
                PERSONALITY_N_LEVEL = :n_level,
                PERSONALITY_A_LEVEL = :a_level,
                PERSONALITY_E_LEVEL = :e_level,
                PERSONALITY_O_LEVEL = :o_level,
                UPDATED_AT = SYSTIMESTAMP
            WHERE AGENT_IDENTIFIER = :identifier
        """, {
            "source": payload.agent_source, "db_id": payload.agent_db_id,
            "barriers": payload.barriers, "motivation_code": payload.motivation_code,
            "personal_goal_text": payload.personal_goal_text,
            "stress_code": payload.stress_code, "tone_code": payload.tone_code,
            "routine_code": payload.routine_code, "support_code": payload.support_code,
            "medications_json": payload.medications_json,
            "p_c1": payload.p_c1, "p_c2": payload.p_c2, "p_c3": payload.p_c3,
            "p_n1": payload.p_n1, "p_n2": payload.p_n2, "p_n3": payload.p_n3,
            "p_a1": payload.p_a1, "p_a2": payload.p_a2,
            "p_e1": payload.p_e1, "p_e2": payload.p_e2,
            "p_o1": payload.p_o1, "p_o2": payload.p_o2,
            "c_level": levels["c"], "n_level": levels["n"], "a_level": levels["a"],
            "e_level": levels["e"], "o_level": levels["o"],
            "identifier": payload.agent_identifier,
        })
        action = "updated"
    else:
        cur.execute("""
            INSERT INTO AGENT_ONBOARDING (
                AGENT_IDENTIFIER, AGENT_SOURCE, AGENT_DB_ID,
                BARRIERS, MOTIVATION_CODE, PERSONAL_GOAL_TEXT,
                STRESS_CODE, TONE_CODE, ROUTINE_CODE, SUPPORT_CODE,
                MEDICATIONS_JSON,
                P_C1, P_C2, P_C3, P_N1, P_N2, P_N3,
                P_A1, P_A2, P_E1, P_E2, P_O1, P_O2,
                PERSONALITY_C_LEVEL, PERSONALITY_N_LEVEL, PERSONALITY_A_LEVEL,
                PERSONALITY_E_LEVEL, PERSONALITY_O_LEVEL
            ) VALUES (
                :identifier, :source, :db_id,
                :barriers, :motivation_code, :personal_goal_text,
                :stress_code, :tone_code, :routine_code, :support_code,
                :medications_json,
                :p_c1, :p_c2, :p_c3, :p_n1, :p_n2, :p_n3,
                :p_a1, :p_a2, :p_e1, :p_e2, :p_o1, :p_o2,
                :c_level, :n_level, :a_level, :e_level, :o_level
            )
        """, {
            "identifier": payload.agent_identifier, "source": payload.agent_source,
            "db_id": payload.agent_db_id, "barriers": payload.barriers,
            "motivation_code": payload.motivation_code,
            "personal_goal_text": payload.personal_goal_text,
            "stress_code": payload.stress_code, "tone_code": payload.tone_code,
            "routine_code": payload.routine_code, "support_code": payload.support_code,
            "medications_json": payload.medications_json,
            "p_c1": payload.p_c1, "p_c2": payload.p_c2, "p_c3": payload.p_c3,
            "p_n1": payload.p_n1, "p_n2": payload.p_n2, "p_n3": payload.p_n3,
            "p_a1": payload.p_a1, "p_a2": payload.p_a2,
            "p_e1": payload.p_e1, "p_e2": payload.p_e2,
            "p_o1": payload.p_o1, "p_o2": payload.p_o2,
            "c_level": levels["c"], "n_level": levels["n"], "a_level": levels["a"],
            "e_level": levels["e"], "o_level": levels["o"],
        })
        action = "created"

    conn.commit()
    cur.close()
    conn.close()
    return {"status": "success", "action": action, "agent_identifier": payload.agent_identifier}


@app.delete("/public/questionnaire/{identifier}")
def delete_questionnaire(identifier: str):
    """Delete onboarding questionnaire for an agent. No auth required."""
    conn = get_oracle_connection()
    cur = conn.cursor()
    cur.execute(
        "DELETE FROM AGENT_ONBOARDING WHERE AGENT_IDENTIFIER = :identifier",
        identifier=identifier
    )
    deleted = cur.rowcount
    conn.commit()
    cur.close()
    conn.close()
    if deleted == 0:
        raise HTTPException(status_code=404, detail="No questionnaire found for this agent")
    return {"status": "success", "action": "deleted", "agent_identifier": identifier}


# =============================================================================
# LEGACY NUDGE ENDPOINT — uses rag_py_old.py (pre-Aria's Voice) for A/B testing
# =============================================================================

@app.post("/legacy/nudge/submit")
def legacy_submit_nudge(req: NudgeRequest):
    """Nudge generation using the OLD RAG chain (rag_py_old). No personality/pattern/behavior logic."""
    k = getattr(req, "k", 3)
    vectorstore = legacy_load_vectorstore("Hypertension")
    retriever = vectorstore.as_retriever(search_kwargs={"k": k})

    is_direct = getattr(req, "direct_nudge", False)
    query_chain = legacy_generate_queries_direct if is_direct else legacy_generate_queries
    sub_questions = query_chain.invoke({"question": req.query_text})

    sub_answer_template = "Context: {context}\nQuestion: {question}\nAnswer logically."
    sub_chain_worker = (
        ChatPromptTemplate.from_template(sub_answer_template)
        | legacy_model_worker
        | StrOutputParser()
    )

    ordered_hop_results = []
    if is_direct:
        for q in sub_questions:
            ordered_hop_results.append(legacy_process_sub_query(q, retriever, sub_chain_worker))
    else:
        hop_results_mapped = {}
        with concurrent.futures.ThreadPoolExecutor() as executor:
            future_to_subq = {
                executor.submit(legacy_process_sub_query, q, retriever, sub_chain_worker): q
                for q in sub_questions
            }
            for future in concurrent.futures.as_completed(future_to_subq):
                q = future_to_subq[future]
                hop_results_mapped[q] = future.result()
        ordered_hop_results = [hop_results_mapped[q] for q in sub_questions]

    rag_answers = [res["answer"] for res in ordered_hop_results]
    retrieved_docs_meta = []
    all_paper_ids = []

    for idx, res in enumerate(ordered_hop_results):
        pids = [doc.metadata.get("paper_id", "Unknown") for doc in res["docs"]]
        all_paper_ids.extend(pids)
        retrieved_docs_meta.append({
            "sub_question": sub_questions[idx] if idx < len(sub_questions) else "Follow-up",
            "docs": [{"id": d.metadata.get("paper_id"), "title": d.metadata.get("title", ""), "snippet": d.page_content[:300]} for d in res["docs"]]
        })

    final_context_qa = legacy_format_qa_pairs(sub_questions[:len(rag_answers)], rag_answers)
    rag_chain = legacy_setup_language_model_chain(vectorstore, topk=k)

    nudge_text = rag_chain.invoke({
        "question": req.query_text,
        "context": final_context_qa,
        "chat_history": ""
    })

    # Audit (no behavior tag — legacy)
    if req.agent_id and req.agent_id != 0:
        try:
            conn = get_oracle_connection()
            cur = conn.cursor()
            cur.execute("""
                INSERT INTO AGENT_NUDGE_AUDIT (agent_id, query_text, nudge_text, REFERENCED_ARTICLES)
                VALUES (:agent_id, :query_text, :nudge_text, :sources)
            """, {
                "agent_id": req.agent_id,
                "query_text": req.query_text,
                "nudge_text": nudge_text,
                "sources": json.dumps(all_paper_ids)
            })
            conn.commit()
            cur.close()
            conn.close()
        except Exception as e:
            print(f"Database Error (legacy nudge): {e}")

    if getattr(req, "direct_nudge", False):
        return {"nudge_text": nudge_text}
    return {
        "nudge_text": nudge_text,
        "sub_questions": sub_questions,
        "retrieved_docs": retrieved_docs_meta,
        "final_context": final_context_qa
    }


# =============================================================================
# QUERY TEMPLATE BUILDER ENDPOINT
# Builds the initial query template from onboarding + wearable data
# =============================================================================

class WearableData(BaseModel):
    systolic:      int   = None
    diastolic:     int   = None
    heart_rate:    int   = None
    sleep_hours:   float = None
    sleep_quality: str   = None   # "restful" | "fragmented" | "poor"
    steps_today:   int   = None

class QueryTemplateRequest(BaseModel):
    agent_id:      int            = None
    agent_name:    str            = None
    wearable_data: WearableData   = None

@app.post("/nudge/build-query-template")
def build_query_template_endpoint(req: QueryTemplateRequest, user=Depends(verify_token)):
    """Build the initial nudge query template from onboarding profile + wearable data."""
    # Resolve agent name
    agent_name = req.agent_name or "Patient"
    if req.agent_id and not req.agent_name:
        try:
            conn = get_oracle_connection()
            cur  = conn.cursor()
            cur.execute("SELECT NAME FROM AGENTS WHERE ID = :id", id=req.agent_id)
            row = cur.fetchone()
            cur.close()
            conn.close()
            if row:
                agent_name = row[0]
        except Exception:
            pass

    # Fetch onboarding profile
    onboarding = {}
    if req.agent_id:
        try:
            conn = get_oracle_connection()
            cur  = conn.cursor()
            cur.execute("""
                SELECT ao.BARRIERS, ao.MOTIVATION_CODE, ao.PERSONAL_GOAL_TEXT,
                       ao.STRESS_CODE, ao.TONE_CODE, ao.ROUTINE_CODE, ao.SUPPORT_CODE,
                       ao.PERSONALITY_C_LEVEL, ao.PERSONALITY_N_LEVEL, ao.PERSONALITY_A_LEVEL,
                       ao.PERSONALITY_E_LEVEL, ao.PERSONALITY_O_LEVEL, ao.MEDICATIONS_JSON
                FROM   AGENT_ONBOARDING ao
                JOIN   AGENTS a ON a.NAME = ao.AGENT_IDENTIFIER
                WHERE  a.ID = :agent_id
            """, agent_id=req.agent_id)
            row = cur.fetchone()
            if row:
                # Read CLOB (MEDICATIONS_JSON) while connection is still open
                meds_json = row[12]
                if meds_json is not None and not isinstance(meds_json, str):
                    meds_json = meds_json.read()
            cur.close()
            conn.close()
            if row:
                onboarding = {
                    "barriers": row[0], "motivation_code": row[1], "personal_goal_text": row[2],
                    "stress_code": row[3], "tone_code": row[4], "routine_code": row[5],
                    "support_code": row[6], "personality_c_level": row[7], "personality_n_level": row[8],
                    "personality_a_level": row[9], "personality_e_level": row[10], "personality_o_level": row[11],
                    "medications_json": meds_json,
                }
        except Exception as e:
            print(f"Warning: could not fetch onboarding for template: {e}")

    wearable = {}
    has_manual_data = req.wearable_data and any(
        v is not None for v in [
            req.wearable_data.systolic, req.wearable_data.diastolic,
            req.wearable_data.heart_rate, req.wearable_data.sleep_hours, req.wearable_data.steps_today
        ]
    )
    if has_manual_data:
        wearable = {
            "systolic":      req.wearable_data.systolic,
            "diastolic":     req.wearable_data.diastolic,
            "heart_rate":    req.wearable_data.heart_rate,
            "sleep_hours":   req.wearable_data.sleep_hours,
            "sleep_quality": req.wearable_data.sleep_quality,
            "steps_today":   req.wearable_data.steps_today,
        }
    elif req.agent_id:
        # Auto-fetch latest health data from DB
        try:
            conn = get_oracle_connection()
            cur  = conn.cursor()
            cur.execute("""
                SELECT systolic_value, diastolic_value FROM AGENT_BP_RANDOM_DATA
                WHERE agent_id = :id AND created_at >= SYSDATE - 1
                ORDER BY created_at DESC FETCH FIRST 1 ROWS ONLY
            """, id=req.agent_id)
            bp_row = cur.fetchone()
            if bp_row:
                wearable["systolic"]  = bp_row[0]
                wearable["diastolic"] = bp_row[1]

            cur.execute("""
                SELECT heart_rate_value FROM AGENT_HR_RANDOM_DATA
                WHERE agent_id = :id AND created_at >= SYSDATE - 1
                ORDER BY created_at DESC FETCH FIRST 1 ROWS ONLY
            """, id=req.agent_id)
            hr_row = cur.fetchone()
            if hr_row:
                wearable["heart_rate"] = hr_row[0]

            cur.execute("""
                SELECT sleep_total FROM AGENT_SLEEP_RANDOM_DATA
                WHERE agent_id = :id AND created_at >= SYSDATE - 1
                ORDER BY created_at DESC FETCH FIRST 1 ROWS ONLY
            """, id=req.agent_id)
            sleep_row = cur.fetchone()
            if sleep_row and sleep_row[0] is not None:
                sv = float(sleep_row[0])
                wearable["sleep_hours"]   = sv
                wearable["sleep_quality"] = "poor" if sv < 6 else ("restful" if sv >= 7 else "fragmented")

            cur.execute("""
                SELECT SUM(steps_count) FROM AGENT_STEPS_RANDOM_DATA
                WHERE agent_id = :id AND created_at >= SYSDATE - 1
            """, id=req.agent_id)
            steps_row = cur.fetchone()
            if steps_row and steps_row[0] is not None:
                wearable["steps_today"] = int(steps_row[0])

            cur.close()
            conn.close()
        except Exception as e:
            print(f"Warning: could not auto-fetch health data for template: {e}")

    template = build_initial_query_template(agent_name, onboarding, wearable)

    # Decode questionnaire codes to human-readable labels for MD display
    _ti_barrier_labels = {
        'B_TIME': "I don't have time", 'B_MOTIVATION': "I'm not always motivated",
        'B_OVERWHELM': 'I get distracted or overwhelmed', 'B_CONFUSION': "I don't know what actually works",
        'B_DOUBT': "I doubt it will make a difference",
    }
    _ti_motivation_labels = {
        'M_FEEL': 'Feel better physically or emotionally', 'M_PREVENT': 'Prevent illness and stay strong',
        'M_RELATION': 'Be present for people I love', 'M_DATA': 'Track progress / hit goals',
        'M_SUPPORT': 'Respond to encouragement',
    }
    _ti_stress_labels = {
        'S_WITHDRAW': 'Shut down or isolate', 'S_PUSH': 'Keep pushing and ignore it',
        'S_AVOID': 'Distract with food / phone / media', 'S_REACTIVE': 'Reactive or edgy',
        'S_SELFREG': 'Try to calm myself', 'S_UNCLEAR': 'Not sure',
    }
    _ti_tone_labels = {
        'T_DIRECT': 'Direct and honest', 'T_SOFT': 'Gentle',
        'T_DATA': 'Motivational with stats', 'T_ENERG': 'Celebratory',
    }
    _ti_routine_labels = {
        'R_STRONG': 'Love routines', 'R_MOD': 'Structured but flexible',
        'R_LOW': 'Go with the flow', 'R_SUPPORT': 'Want structure but struggle',
    }
    _ti_support_labels = {
        'SUP_SHORT': 'Short reminders', 'SUP_DEEP': 'Deep coaching',
        'SUP_DATA': 'Tracking stats', 'SUP_POS': 'Celebrate wins',
        'SUP_RECOVER': 'Encouragement when off track',
    }

    _barriers_raw = onboarding.get("barriers") or ""
    _barriers_display = (
        "; ".join(_ti_barrier_labels.get(c.strip(), c.strip()) for c in _barriers_raw.split(',') if c.strip())
        if _barriers_raw else "Not provided"
    )
    _mot_code = onboarding.get("motivation_code") or ""
    _motivation_display = _ti_motivation_labels.get(_mot_code, _mot_code) if _mot_code else "Not provided"
    _str_code = onboarding.get("stress_code") or ""
    _stress_display = _ti_stress_labels.get(_str_code, _str_code) if _str_code else "Not provided"
    _tone_code = onboarding.get("tone_code") or ""
    _tone_display = _ti_tone_labels.get(_tone_code, _tone_code) if _tone_code else "Not provided"
    _rtn_code = onboarding.get("routine_code") or ""
    _routine_display = _ti_routine_labels.get(_rtn_code, _rtn_code) if _rtn_code else "Not provided"
    _sup_code = onboarding.get("support_code") or ""
    _support_display = _ti_support_labels.get(_sup_code, _sup_code) if _sup_code else "Not provided"

    # Parse medications into readable summary
    _meds_display = "None"
    _meds_json_raw = onboarding.get("medications_json") or ""
    if _meds_json_raw:
        try:
            _meds_list = json.loads(_meds_json_raw)
            if _meds_list:
                _meds_parts = []
                for _m in _meds_list:
                    _mname = _m.get("name", "").strip()
                    if _mname:
                        _mpart = _mname
                        _dose = _m.get("dosage_amount", "").strip()
                        _form = _m.get("dosage_form", "").strip()
                        _freq = _m.get("frequency", "").strip()
                        if _dose or _form:
                            _mpart += f" {_dose} {_form}".strip()
                        if _freq:
                            _mpart += f" ({_freq})"
                        _meds_parts.append(_mpart)
                _meds_display = "; ".join(_meds_parts) if _meds_parts else "None"
        except Exception:
            pass

    template_info = {
        "agent_name": agent_name,
        "onboarding": {
            "barriers":    _barriers_display,
            "motivation":  _motivation_display,
            "goal":        onboarding.get("personal_goal_text") or "Not provided",
            "stress":      _stress_display,
            "tone":        _tone_display,
            "routine":     _routine_display,
            "support":     _support_display,
            "medications": _meds_display,
            "personality": {
                "Conscientiousness": onboarding.get("personality_c_level") or "?",
                "Neuroticism":       onboarding.get("personality_n_level") or "?",
                "Agreeableness":     onboarding.get("personality_a_level") or "?",
                "Extraversion":      onboarding.get("personality_e_level") or "?",
                "Openness":          onboarding.get("personality_o_level") or "?",
            },
        },
        "health": {
            "bp":         f"{wearable.get('systolic','?')}/{wearable.get('diastolic','?')} mmHg" if wearable.get("systolic") else "Not provided",
            "heart_rate": f"{wearable.get('heart_rate','?')} bpm"                                if wearable.get("heart_rate") else "Not provided",
            "sleep":      f"{wearable.get('sleep_hours','?')} hrs ({wearable.get('sleep_quality','')})" if wearable.get("sleep_hours") else "Not provided",
            "steps":      str(wearable.get("steps_today", "Not provided")),
        },
    }

    return {"query_template": template, "template_info": template_info}


@app.get("/nudge/debug/{audit_id}")
def get_nudge_debug(audit_id: int):
    """Return full debug info for a specific nudge audit record."""
    try:
        conn = get_oracle_connection()
        cur  = conn.cursor()
        cur.execute("""
            SELECT ID, AGENT_ID, QUERY_TEXT, NUDGE_TEXT, REFERENCED_ARTICLES,
                   BEHAVIOR_TAG, VERSION, PERSONALITY_USED, PATTERNS_DETECTED,
                   SUB_QUESTIONS, SUB_ANSWERS, QUERY_TEMPLATE_USED
            FROM AGENT_NUDGE_AUDIT
            WHERE ID = :audit_id
        """, audit_id=audit_id)
        row = cur.fetchone()
        cur.close()
        conn.close()
        if not row:
            raise HTTPException(status_code=404, detail="Audit record not found")
        cols = ["id", "agent_id", "query_text", "nudge_text", "referenced_articles",
                "behavior_tag", "version", "personality_used", "patterns_detected",
                "sub_questions", "sub_answers", "query_template_used"]
        return dict(zip(cols, row))
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
