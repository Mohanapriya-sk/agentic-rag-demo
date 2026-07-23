# models.py
from sqlalchemy import Column, Integer, String, Float
from database import Base
# models.py
from sqlalchemy import Column, Integer, String, Float
from database import Base

class AgentUser(Base):
    __tablename__ = "agent_users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, nullable=False)
    password = Column(String(100), nullable=False)

class Agent(Base):
    __tablename__ = "agents"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100))
    age = Column(Integer)
    gender = Column(String(20))
    race = Column(String(50))
    weight_from = Column(Float)
    weight_to = Column(Float)
    weight_change_type = Column(String(50))
    weight_freq = Column(Integer)
    hr_range = Column(String(10))
    bp_range = Column(String(10))
    steps_range = Column(String(50))
    spo2_range = Column(String(50))
    sleep_deep_from = Column(Float)
    sleep_deep_to = Column(Float)
    sleep_light_from = Column(Float)
    sleep_light_to = Column(Float)
    sleep_middle_from = Column(Float)
    sleep_middle_to = Column(Float)
    hr_freq = Column(Integer)
    bp_freq = Column(Integer)
    sleep_freq = Column(Integer)
    step_freq = Column(Integer)
    spo2_freq = Column(Integer)
    agent_duration = Column(Integer)

class HeartRateRange(Base):
    __tablename__ = "agent_heart_rate_ranges"

    id = Column(Integer, primary_key=True, index=True)
    age_min = Column(Integer, nullable=False)
    age_max = Column(Integer, nullable=True)  # for 80+ you can leave max as null
    normal_range_min = Column(Integer, nullable=False)
    normal_range_max = Column(Integer, nullable=False)
    low_rhr_min = Column(Integer, nullable=False)
    low_rhr_max = Column(Integer, nullable=False)
    high_rhr = Column(String(10), nullable=False)  # e.g. ">=82"