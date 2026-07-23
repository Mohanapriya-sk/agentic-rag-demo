# schemas.py
from pydantic import BaseModel

class LoginRequest(BaseModel):
    username: str
    password: str

class AgentCreate(BaseModel):
    name: str
    age: int
    gender: str
    race: str
    weight_from: float
    weight_to: float
    weight_change_type: str
    weight_freq: int
    hr_range: str
    bp_range: str
    steps_range: str
    spo2_range: str
    total_sleep_from: float
    total_sleep_to: float
    hr_freq: int
    bp_freq: int
    sleep_freq: int
    step_freq: int
    spo2_freq: int
    agent_duration: int
