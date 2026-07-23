from datetime import date
from main import generate_today_agents_hr,update_agent_weights,cron_generate_random_sleep

def run_sleep_cron():
    generate_today_agents_hr()
    update_agent_weights()
    cron_generate_random_sleep()

if __name__ == "__main__":
    run_sleep_cron()
