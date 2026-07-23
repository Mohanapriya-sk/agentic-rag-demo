
from datetime import date, datetime, timedelta
import main

# Monkey-patch datetime.now() for main module
class FixedDateTime(datetime):
    @classmethod
    def now(cls, tz=None):
        return cls.fixed_now.replace(tzinfo=tz)

import random
def run_sleep_cron_for_range(start_date, end_date):
    current = start_date
    days_processed = []
    while current <= end_date:
        print(f"Generating data for {current} (all slots)")
        days_processed.append(current)
        agents = main.get_today_agents()
        for agent in agents:
            agent_id, metric_type, freq, agent_duration, label, min_value, max_value, min_value_1, max_value_1, created_at = agent
            interval_hours = 24 / freq if freq else 24
            today = current
            day_start = datetime.combine(today, datetime.min.time())
            schedule_times = [
                day_start + timedelta(hours=i * interval_hours)
                for i in range(freq)
            ]
            for slot_time in schedule_times:
                FixedDateTime.fixed_now = slot_time
                main.datetime = FixedDateTime
                main.generate_today_agents_hr()
                main.update_agent_weights()

        # Generate sleep twice per day at the allowed times (06:01 and 23:59)
        for sleep_hour, sleep_min in [(6, 1), (23, 59)]:
            sleep_time = datetime.combine(current, datetime.min.time()).replace(hour=sleep_hour, minute=sleep_min)
            FixedDateTime.fixed_now = sleep_time
            main.datetime = FixedDateTime
            main.cron_generate_random_sleep()

        current += timedelta(days=1)
    print(f"Total days processed: {len(days_processed)}")
    print("Days:", days_processed)

if __name__ == "__main__":
    # Set your desired date range
    start = date(2025, 12, 2)
    end = date(2026, 1, 12)
    run_sleep_cron_for_range(start, end)
