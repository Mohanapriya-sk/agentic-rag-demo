import os
import oracledb
from dotenv import load_dotenv
load_dotenv()

def run_alter_table():
    wallet_path = os.getenv("DB_WALLET_PATH", "Wallet_AGENTDB")
    conn = oracledb.connect(
        user=os.getenv("DB_USER", "ADMIN"),
        password=os.getenv("DB_PASSWORD"),
        dsn=os.getenv("DB_DSN", "agentdb_high"),
        config_dir=wallet_path,
        wallet_location=wallet_path,
        wallet_password=os.getenv("DB_WALLET_PASSWORD")
    )
    cur = conn.cursor()
    try:
        # Drop persona_traits if it exists
        try:
            cur.execute("ALTER TABLE agents DROP COLUMN persona_traits")
            print("Dropped column persona_traits.")
        except Exception as e:
            print("persona_traits column may not exist or already dropped:", e)
        # Add new personality trait columns
        cur.execute("""
            ALTER TABLE agents
              ADD (
                neuroticism NUMBER(5,2),
                openness NUMBER(5,2),
                agreeableness NUMBER(5,2),
                conscientiousness NUMBER(5,2),
                extroversion NUMBER(5,2)
              )
        """)
        print("Added new personality trait columns.")
    except Exception as e:
        print("Error altering table:", e)
    finally:
        cur.close()
        conn.close()

if __name__ == "__main__":
    run_alter_table()
