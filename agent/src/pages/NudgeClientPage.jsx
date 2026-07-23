import React, { useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import TopBar from '../components/TopBar';
import { BACKEND_API } from '../config';

// ─── Exact questionnaire option labels ───────────────────────────────────────
// Barriers:      "I don't have time" | "I'm not always motivated" |
//                "I get distracted or overwhelmed" | "I don't know what actually works" |
//                "I doubt it will make a difference"
// Motivations:   'Feel better physically or emotionally' | 'Prevent illness and stay strong' |
//                'Be present for people I love' | 'Track progress / hit goals' | 'Respond to encouragement'
// Stress:        'Shut down or isolate' | 'Keep pushing and ignore it' |
//                'Distract with food / phone / media' | 'Reactive or edgy' |
//                'Try to calm myself' | 'Not sure'
// Tone:          'Direct and honest' | 'Gentle' | 'Motivational with stats' | 'Celebratory'
// Routine:       'Love routines' | 'Structured but flexible' | 'Go with the flow' | 'Want structure but struggle'
// Support:       'Short reminders' | 'Deep coaching' | 'Tracking stats' | 'Celebrate wins' | 'Encouragement when off track'
// Personality:   LOW | MODERATE | HIGH

// ─── Dropdown option sets (from questionnaire labels above) ──────────────────
const OPT = {
  barriers:    ["I don't have time", "I'm not always motivated", "I get distracted or overwhelmed", "I don't know what actually works", "I doubt it will make a difference"],
  motivation:  ["Feel better physically or emotionally", "Prevent illness and stay strong", "Be present for people I love", "Track progress / hit goals", "Respond to encouragement"],
  stress:      ["Shut down or isolate", "Keep pushing and ignore it", "Distract with food / phone / media", "Reactive or edgy", "Try to calm myself", "Not sure"],
  tone:        ["Direct and honest", "Gentle", "Motivational with stats", "Celebratory"],
  routine:     ["Love routines", "Structured but flexible", "Go with the flow", "Want structure but struggle"],
  support:     ["Short reminders", "Deep coaching", "Tracking stats", "Celebrate wins", "Encouragement when off track"],
  personality: ["LOW", "MODERATE", "HIGH"],
  yesno:       ["Yes", "No"],
  yesnoLow:    ["yes", "no"],
};

// ─── Patient test cases ───────────────────────────────────────────────────────
// BP: exactly 3 readings per day
// HR: exactly 12 readings per day (every 2 hours: 00:00 → 22:00)
const PATIENTS = [
  // ── GENE ────────────────────────────────────────────────────────────────────
  {
    value: "Adam-A",
    label: "Adam — Profile A",
    badge: "Controlled HTN · Critically Low Sleep · Very Low Activity",
    bp: "122–127 / 63–78",
    sleep: "2.2 h",
    steps: "237",
    prompt: `Produce a short Cognitive Behavioral Therapy Message for a person named Adam using their health and persona data from the last 1 days. Focus on actionable, empathetic advice relevant to their blood pressure, steps, sleep, and psychological profile. Use the agent data provided below in JSON format.

Agent Data:
{
  "agent_name": "Adam",
  "clinical_status": {
    "diagnosed_hypertension": "Yes",
    "on_medication": "yes",
    "current_medications": [
      "Atenolol, 25mg tablet, once daily",
      "Lisinopril, 10mg tablet, once daily"
    ]
  },
  "one_day_metrics": {
    "blood_pressure": [
      {"time": "08:00", "value": "123/63"},
      {"time": "12:00", "value": "127/78"},
      {"time": "18:00", "value": "125/64"}
    ],
    "heart_rate": [
      {"time": "00:00", "bpm": 48},
      {"time": "02:00", "bpm": 47},
      {"time": "04:00", "bpm": 46},
      {"time": "06:00", "bpm": 48},
      {"time": "08:00", "bpm": 47},
      {"time": "10:00", "bpm": 50},
      {"time": "12:00", "bpm": 50},
      {"time": "14:00", "bpm": 51},
      {"time": "16:00", "bpm": 49},
      {"time": "18:00", "bpm": 48},
      {"time": "20:00", "bpm": 47},
      {"time": "22:00", "bpm": 48}
    ],
    "sleep": {"deep": "0.5h", "light": "0.53h", "middle": "1.2h", "total": "2.23h"},
    "steps": 237
  },
  "onboarding_profile": {
    "barriers": "I don't have time",
    "motivation": "Feel better physically or emotionally",
    "personal_goal": "Play with my grandkids without getting winded.",
    "stress_response": "Shut down or isolate",
    "preferred_tone": "Gentle",
    "routine_style": "Structured but flexible",
    "support_preference": "Deep coaching",
    "personality_profile": {
      "Conscientiousness": "MODERATE",
      "Neuroticism": "MODERATE",
      "Agreeableness": "MODERATE",
      "Extraversion": "MODERATE",
      "Openness": "MODERATE"
    }
  }
}

Present the cognitive based therapy message in text paragraph form only`,
  },
  {
    value: "Adam-B",
    label: "Adam — Profile B",
    badge: "Controlled HTN · Good Sleep · Moderate Activity",
    bp: "115–120 / 70–74",
    sleep: "7.3 h",
    steps: "6,750",
    prompt: `Produce a short Cognitive Behavioral Therapy Message for a person named Adam using their health and persona data from the last 1 days. Focus on actionable, empathetic advice relevant to their blood pressure, steps, sleep, and psychological profile. Use the agent data provided below in JSON format.

Agent Data:
{
  "agent_name": "Adam",
  "clinical_status": {
    "diagnosed_hypertension": "Yes",
    "on_medication": "yes",
    "current_medications": [
      "Amlodipine, 5mg tablet, once daily",
      "Hydrochlorothiazide, 12.5mg tablet, once daily"
    ]
  },
  "one_day_metrics": {
    "blood_pressure": [
      {"time": "07:30", "value": "118/72"},
      {"time": "12:30", "value": "120/74"},
      {"time": "18:30", "value": "116/70"}
    ],
    "heart_rate": [
      {"time": "00:00", "bpm": 63},
      {"time": "02:00", "bpm": 62},
      {"time": "04:00", "bpm": 61},
      {"time": "06:00", "bpm": 63},
      {"time": "08:00", "bpm": 64},
      {"time": "10:00", "bpm": 67},
      {"time": "12:00", "bpm": 68},
      {"time": "14:00", "bpm": 70},
      {"time": "16:00", "bpm": 72},
      {"time": "18:00", "bpm": 65},
      {"time": "20:00", "bpm": 64},
      {"time": "22:00", "bpm": 63}
    ],
    "sleep": {"deep": "1.8h", "light": "2.6h", "middle": "2.9h", "total": "7.3h"},
    "steps": 6750
  },
  "onboarding_profile": {
    "barriers": "I doubt it will make a difference",
    "motivation": "Feel better physically or emotionally",
    "personal_goal": "Garden every morning without feeling exhausted.",
    "stress_response": "Try to calm myself",
    "preferred_tone": "Motivational with stats",
    "routine_style": "Structured but flexible",
    "support_preference": "Tracking stats",
    "personality_profile": {
      "Conscientiousness": "HIGH",
      "Neuroticism": "LOW",
      "Agreeableness": "HIGH",
      "Extraversion": "MODERATE",
      "Openness": "HIGH"
    }
  }
}

Present the cognitive based therapy message in text paragraph form only`,
  },

  // ── RANDY ────────────────────────────────────────────────────────────────────
  {
    value: "Ryan-A",
    label: "Ryan — Profile A",
    badge: "Stage 2 HTN · Severe Sleep Deficit · Minimal Activity",
    bp: "155–162 / 99–105",
    sleep: "2.1 h",
    steps: "310",
    prompt: `Produce a short Cognitive Behavioral Therapy Message for a person named Ryan using their health and persona data from the last 1 days. Focus on actionable, empathetic advice relevant to their blood pressure, steps, sleep, and psychological profile. Use the agent data provided below in JSON format.

Agent Data:
{
  "agent_name": "Ryan",
  "clinical_status": {
    "diagnosed_hypertension": "Yes",
    "on_medication": "yes",
    "current_medications": [
      "Amlodipine, 10mg tablet, once daily",
      "Losartan, 100mg tablet, once daily"
    ]
  },
  "one_day_metrics": {
    "blood_pressure": [
      {"time": "07:00", "value": "158/102"},
      {"time": "11:00", "value": "162/105"},
      {"time": "16:00", "value": "155/99"}
    ],
    "heart_rate": [
      {"time": "00:00", "bpm": 82},
      {"time": "02:00", "bpm": 80},
      {"time": "04:00", "bpm": 79},
      {"time": "06:00", "bpm": 83},
      {"time": "08:00", "bpm": 84},
      {"time": "10:00", "bpm": 86},
      {"time": "12:00", "bpm": 86},
      {"time": "14:00", "bpm": 85},
      {"time": "16:00", "bpm": 80},
      {"time": "18:00", "bpm": 83},
      {"time": "20:00", "bpm": 84},
      {"time": "22:00", "bpm": 83}
    ],
    "sleep": {"deep": "0.4h", "light": "0.9h", "middle": "0.8h", "total": "2.1h"},
    "steps": 310
  },
  "onboarding_profile": {
    "barriers": "I'm not always motivated",
    "motivation": "Be present for people I love",
    "personal_goal": "Get out of the house once a day.",
    "stress_response": "Shut down or isolate",
    "preferred_tone": "Gentle",
    "routine_style": "Go with the flow",
    "support_preference": "Encouragement when off track",
    "personality_profile": {
      "Conscientiousness": "LOW",
      "Neuroticism": "HIGH",
      "Agreeableness": "MODERATE",
      "Extraversion": "LOW",
      "Openness": "LOW"
    }
  }
}

Present the cognitive based therapy message in text paragraph form only`,
  },
  {
    value: "Ryan-B",
    label: "Ryan — Profile B",
    badge: "Elevated HTN · Night Shift · Low Sleep",
    bp: "130–135 / 82–87",
    sleep: "3.2 h",
    steps: "1,540",
    prompt: `Produce a short Cognitive Behavioral Therapy Message for a person named Ryan using their health and persona data from the last 1 days. Focus on actionable, empathetic advice relevant to their blood pressure, steps, sleep, and psychological profile. Use the agent data provided below in JSON format.

Agent Data:
{
  "agent_name": "Ryan",
  "clinical_status": {
    "diagnosed_hypertension": "Yes",
    "on_medication": "yes",
    "current_medications": [
      "Metoprolol Succinate, 50mg tablet, once daily",
      "Amlodipine, 5mg tablet, once daily"
    ]
  },
  "one_day_metrics": {
    "blood_pressure": [
      {"time": "08:00", "value": "132/84"},
      {"time": "13:00", "value": "135/87"},
      {"time": "19:00", "value": "130/82"}
    ],
    "heart_rate": [
      {"time": "00:00", "bpm": 72},
      {"time": "02:00", "bpm": 71},
      {"time": "04:00", "bpm": 70},
      {"time": "06:00", "bpm": 73},
      {"time": "08:00", "bpm": 74},
      {"time": "10:00", "bpm": 77},
      {"time": "12:00", "bpm": 78},
      {"time": "14:00", "bpm": 76},
      {"time": "16:00", "bpm": 74},
      {"time": "18:00", "bpm": 72},
      {"time": "20:00", "bpm": 73},
      {"time": "22:00", "bpm": 72}
    ],
    "sleep": {"deep": "0.3h", "light": "1.8h", "middle": "1.1h", "total": "3.2h"},
    "steps": 1540
  },
  "onboarding_profile": {
    "barriers": "I don't have time",
    "motivation": "Be present for people I love",
    "personal_goal": "Sleep 6 hours consistently and lower stress.",
    "stress_response": "Distract with food / phone / media",
    "preferred_tone": "Direct and honest",
    "routine_style": "Structured but flexible",
    "support_preference": "Short reminders",
    "personality_profile": {
      "Conscientiousness": "MODERATE",
      "Neuroticism": "MODERATE",
      "Agreeableness": "HIGH",
      "Extraversion": "MODERATE",
      "Openness": "LOW"
    }
  }
}

Present the cognitive based therapy message in text paragraph form only`,
  },

  // ── FRANK ────────────────────────────────────────────────────────────────────
  {
    value: "Frank-A",
    label: "Frank — Profile A",
    badge: "Stage 2 HTN · Joint Pain · Stroke Risk",
    bp: "148–155 / 94–98",
    sleep: "3.2 h",
    steps: "890",
    prompt: `Produce a short Cognitive Behavioral Therapy Message for a person named Jordan using their health and persona data from the last 1 days. Focus on actionable, empathetic advice relevant to their blood pressure, steps, sleep, and psychological profile. Use the agent data provided below in JSON format.

Agent Data:
{
  "agent_name": "Jordan",
  "clinical_status": {
    "diagnosed_hypertension": "Yes",
    "on_medication": "yes",
    "current_medications": [
      "Amlodipine, 10mg tablet, once daily",
      "Valsartan, 160mg tablet, once daily",
      "Naproxen, 500mg tablet, twice daily"
    ]
  },
  "one_day_metrics": {
    "blood_pressure": [
      {"time": "06:00", "value": "152/96"},
      {"time": "10:00", "value": "148/94"},
      {"time": "15:00", "value": "155/98"}
    ],
    "heart_rate": [
      {"time": "00:00", "bpm": 77},
      {"time": "02:00", "bpm": 76},
      {"time": "04:00", "bpm": 75},
      {"time": "06:00", "bpm": 78},
      {"time": "08:00", "bpm": 80},
      {"time": "10:00", "bpm": 82},
      {"time": "12:00", "bpm": 82},
      {"time": "14:00", "bpm": 81},
      {"time": "16:00", "bpm": 80},
      {"time": "18:00", "bpm": 78},
      {"time": "20:00", "bpm": 77},
      {"time": "22:00", "bpm": 77}
    ],
    "sleep": {"deep": "0.8h", "light": "1.5h", "middle": "0.9h", "total": "3.2h"},
    "steps": 890
  },
  "onboarding_profile": {
    "barriers": "I doubt it will make a difference",
    "motivation": "Prevent illness and stay strong",
    "personal_goal": "Walk to the corner store without stopping to rest.",
    "stress_response": "Reactive or edgy",
    "preferred_tone": "Direct and honest",
    "routine_style": "Go with the flow",
    "support_preference": "Short reminders",
    "personality_profile": {
      "Conscientiousness": "LOW",
      "Neuroticism": "HIGH",
      "Agreeableness": "LOW",
      "Extraversion": "LOW",
      "Openness": "LOW"
    }
  }
}

Present the cognitive based therapy message in text paragraph form only`,
  },
  {
    value: "Frank-B",
    label: "Frank — Profile B",
    badge: "Elevated HTN · Anxiety · Poor Sleep",
    bp: "132–137 / 85–88",
    sleep: "5.0 h",
    steps: "4,680",
    prompt: `Produce a short Cognitive Behavioral Therapy Message for a person named Jordan using their health and persona data from the last 1 days. Focus on actionable, empathetic advice relevant to their blood pressure, steps, sleep, and psychological profile. Use the agent data provided below in JSON format.

Agent Data:
{
  "agent_name": "Jordan",
  "clinical_status": {
    "diagnosed_hypertension": "Yes",
    "on_medication": "yes",
    "current_medications": [
      "Metoprolol Tartrate, 50mg tablet, twice daily",
      "Losartan, 50mg tablet, once daily"
    ]
  },
  "one_day_metrics": {
    "blood_pressure": [
      {"time": "08:00", "value": "134/86"},
      {"time": "13:00", "value": "137/88"},
      {"time": "19:00", "value": "132/85"}
    ],
    "heart_rate": [
      {"time": "00:00", "bpm": 89},
      {"time": "02:00", "bpm": 88},
      {"time": "04:00", "bpm": 87},
      {"time": "06:00", "bpm": 90},
      {"time": "08:00", "bpm": 90},
      {"time": "10:00", "bpm": 93},
      {"time": "12:00", "bpm": 95},
      {"time": "14:00", "bpm": 94},
      {"time": "16:00", "bpm": 92},
      {"time": "18:00", "bpm": 90},
      {"time": "20:00", "bpm": 89},
      {"time": "22:00", "bpm": 89}
    ],
    "sleep": {"deep": "1.0h", "light": "2.3h", "middle": "1.7h", "total": "5.0h"},
    "steps": 4680
  },
  "onboarding_profile": {
    "barriers": "I'm not always motivated",
    "motivation": "Feel better physically or emotionally",
    "personal_goal": "Stop waking up at 3am with a racing heart.",
    "stress_response": "Try to calm myself",
    "preferred_tone": "Gentle",
    "routine_style": "Structured but flexible",
    "support_preference": "Deep coaching",
    "personality_profile": {
      "Conscientiousness": "MODERATE",
      "Neuroticism": "HIGH",
      "Agreeableness": "HIGH",
      "Extraversion": "MODERATE",
      "Openness": "HIGH"
    }
  }
}

Present the cognitive based therapy message in text paragraph form only`,
  },

  // ── LORI ────────────────────────────────────────────────────────────────────
  {
    value: "Aria-A",
    label: "Aria — Profile A",
    badge: "Elevated HTN · Caregiver · Low Sleep",
    bp: "140–146 / 89–93",
    sleep: "4.3 h",
    steps: "2,100",
    prompt: `Produce a short Cognitive Behavioral Therapy Message for a person named Aria using their health and persona data from the last 1 days. Focus on actionable, empathetic advice relevant to their blood pressure, steps, sleep, and psychological profile. Use the agent data provided below in JSON format.

Agent Data:
{
  "agent_name": "Aria",
  "clinical_status": {
    "diagnosed_hypertension": "Yes",
    "on_medication": "yes",
    "current_medications": [
      "Enalapril, 10mg tablet, once daily",
      "Amlodipine, 5mg tablet, once daily"
    ]
  },
  "one_day_metrics": {
    "blood_pressure": [
      {"time": "09:00", "value": "144/91"},
      {"time": "14:00", "value": "140/89"},
      {"time": "20:00", "value": "146/93"}
    ],
    "heart_rate": [
      {"time": "00:00", "bpm": 78},
      {"time": "02:00", "bpm": 77},
      {"time": "04:00", "bpm": 76},
      {"time": "06:00", "bpm": 79},
      {"time": "08:00", "bpm": 80},
      {"time": "10:00", "bpm": 83},
      {"time": "12:00", "bpm": 84},
      {"time": "14:00", "bpm": 84},
      {"time": "16:00", "bpm": 82},
      {"time": "18:00", "bpm": 80},
      {"time": "20:00", "bpm": 79},
      {"time": "22:00", "bpm": 78}
    ],
    "sleep": {"deep": "0.7h", "light": "1.4h", "middle": "2.2h", "total": "4.3h"},
    "steps": 2100
  },
  "onboarding_profile": {
    "barriers": "I don't have time",
    "motivation": "Be present for people I love",
    "personal_goal": "Take a 10-minute walk every morning just for me.",
    "stress_response": "Keep pushing and ignore it",
    "preferred_tone": "Gentle",
    "routine_style": "Want structure but struggle",
    "support_preference": "Short reminders",
    "personality_profile": {
      "Conscientiousness": "HIGH",
      "Neuroticism": "MODERATE",
      "Agreeableness": "HIGH",
      "Extraversion": "LOW",
      "Openness": "MODERATE"
    }
  }
}

Present the cognitive based therapy message in text paragraph form only`,
  },
  {
    value: "Aria-B",
    label: "Aria — Profile B",
    badge: "Stage 1 HTN · Work Stress · Insufficient Sleep",
    bp: "133–141 / 82–90",
    sleep: "5.1 h",
    steps: "3,420",
    prompt: `Produce a short Cognitive Behavioral Therapy Message for a person named Aria using their health and persona data from the last 1 days. Focus on actionable, empathetic advice relevant to their blood pressure, steps, sleep, and psychological profile. Use the agent data provided below in JSON format.

Agent Data:
{
  "agent_name": "Aria",
  "clinical_status": {
    "diagnosed_hypertension": "Yes",
    "on_medication": "no",
    "current_medications": []
  },
  "one_day_metrics": {
    "blood_pressure": [
      {"time": "07:00", "value": "138/88"},
      {"time": "12:00", "value": "141/90"},
      {"time": "17:00", "value": "136/85"}
    ],
    "heart_rate": [
      {"time": "00:00", "bpm": 86},
      {"time": "02:00", "bpm": 85},
      {"time": "04:00", "bpm": 84},
      {"time": "06:00", "bpm": 87},
      {"time": "08:00", "bpm": 88},
      {"time": "10:00", "bpm": 91},
      {"time": "12:00", "bpm": 92},
      {"time": "14:00", "bpm": 91},
      {"time": "16:00", "bpm": 89},
      {"time": "18:00", "bpm": 87},
      {"time": "20:00", "bpm": 86},
      {"time": "22:00", "bpm": 86}
    ],
    "sleep": {"deep": "1.2h", "light": "2.1h", "middle": "1.8h", "total": "5.1h"},
    "steps": 3420
  },
  "onboarding_profile": {
    "barriers": "I don't have time",
    "motivation": "Prevent illness and stay strong",
    "personal_goal": "Lower my BP naturally through lifestyle changes.",
    "stress_response": "Try to calm myself",
    "preferred_tone": "Direct and honest",
    "routine_style": "Love routines",
    "support_preference": "Encouragement when off track",
    "personality_profile": {
      "Conscientiousness": "HIGH",
      "Neuroticism": "HIGH",
      "Agreeableness": "MODERATE",
      "Extraversion": "LOW",
      "Openness": "MODERATE"
    }
  }
}

Present the cognitive based therapy message in text paragraph form only`,
  },

  // ── LUKE ────────────────────────────────────────────────────────────────────
  {
    value: "Rex-A",
    label: "Rex — Profile A",
    badge: "Borderline HTN · High Activity · Poor Sleep",
    bp: "128–131 / 79–82",
    sleep: "3.8 h",
    steps: "11,240",
    prompt: `Produce a short Cognitive Behavioral Therapy Message for a person named Rex using their health and persona data from the last 1 days. Focus on actionable, empathetic advice relevant to their blood pressure, steps, sleep, and psychological profile. Use the agent data provided below in JSON format.

Agent Data:
{
  "agent_name": "Rex",
  "clinical_status": {
    "diagnosed_hypertension": "No",
    "on_medication": "no",
    "current_medications": []
  },
  "one_day_metrics": {
    "blood_pressure": [
      {"time": "06:30", "value": "128/80"},
      {"time": "12:00", "value": "131/82"},
      {"time": "18:00", "value": "129/79"}
    ],
    "heart_rate": [
      {"time": "00:00", "bpm": 57},
      {"time": "02:00", "bpm": 56},
      {"time": "04:00", "bpm": 55},
      {"time": "06:00", "bpm": 58},
      {"time": "08:00", "bpm": 60},
      {"time": "10:00", "bpm": 63},
      {"time": "12:00", "bpm": 63},
      {"time": "14:00", "bpm": 62},
      {"time": "16:00", "bpm": 61},
      {"time": "18:00", "bpm": 60},
      {"time": "20:00", "bpm": 58},
      {"time": "22:00", "bpm": 57}
    ],
    "sleep": {"deep": "0.6h", "light": "1.9h", "middle": "1.3h", "total": "3.8h"},
    "steps": 11240
  },
  "onboarding_profile": {
    "barriers": "I don't have time",
    "motivation": "Track progress / hit goals",
    "personal_goal": "Improve performance without burning out.",
    "stress_response": "Keep pushing and ignore it",
    "preferred_tone": "Direct and honest",
    "routine_style": "Love routines",
    "support_preference": "Tracking stats",
    "personality_profile": {
      "Conscientiousness": "HIGH",
      "Neuroticism": "LOW",
      "Agreeableness": "MODERATE",
      "Extraversion": "HIGH",
      "Openness": "MODERATE"
    }
  }
}

Present the cognitive based therapy message in text paragraph form only`,
  },
  {
    value: "Rex-B",
    label: "Rex — Profile B",
    badge: "Normal BP · Excellent Sleep · High Activity",
    bp: "116–122 / 72–76",
    sleep: "7.4 h",
    steps: "8,920",
    prompt: `Produce a short Cognitive Behavioral Therapy Message for a person named Rex using their health and persona data from the last 1 days. Focus on actionable, empathetic advice relevant to their blood pressure, steps, sleep, and psychological profile. Use the agent data provided below in JSON format.

Agent Data:
{
  "agent_name": "Rex",
  "clinical_status": {
    "diagnosed_hypertension": "No",
    "on_medication": "no",
    "current_medications": []
  },
  "one_day_metrics": {
    "blood_pressure": [
      {"time": "07:00", "value": "118/74"},
      {"time": "13:00", "value": "122/76"},
      {"time": "19:00", "value": "116/72"}
    ],
    "heart_rate": [
      {"time": "00:00", "bpm": 66},
      {"time": "02:00", "bpm": 65},
      {"time": "04:00", "bpm": 64},
      {"time": "06:00", "bpm": 67},
      {"time": "08:00", "bpm": 68},
      {"time": "10:00", "bpm": 71},
      {"time": "12:00", "bpm": 72},
      {"time": "14:00", "bpm": 71},
      {"time": "16:00", "bpm": 70},
      {"time": "18:00", "bpm": 68},
      {"time": "20:00", "bpm": 67},
      {"time": "22:00", "bpm": 66}
    ],
    "sleep": {"deep": "2.1h", "light": "2.8h", "middle": "2.5h", "total": "7.4h"},
    "steps": 8920
  },
  "onboarding_profile": {
    "barriers": "I get distracted or overwhelmed",
    "motivation": "Be present for people I love",
    "personal_goal": "Run a 5K with my daughter by spring.",
    "stress_response": "Try to calm myself",
    "preferred_tone": "Motivational with stats",
    "routine_style": "Go with the flow",
    "support_preference": "Celebrate wins",
    "personality_profile": {
      "Conscientiousness": "HIGH",
      "Neuroticism": "LOW",
      "Agreeableness": "HIGH",
      "Extraversion": "HIGH",
      "Openness": "HIGH"
    }
  }
}

Present the cognitive based therapy message in text paragraph form only`,
  },
];

// ─── Utilities ────────────────────────────────────────────────────────────────

// Extract the JSON block from a prompt string and parse it
function parseJsonFromText(text) {
  try {
    const m = text.match(/\{[\s\S]*\}/);
    if (!m) return null;
    return JSON.parse(m[0]);
  } catch { return null; }
}

// Replace the JSON block inside the prompt string with updated parsed data
function rebuildQueryText(currentText, newParsed) {
  const m = currentText.match(/\{[\s\S]*\}/);
  if (!m) return currentText;
  const idx = currentText.indexOf(m[0]);
  return (
    currentText.substring(0, idx) +
    JSON.stringify(newParsed, null, 2) +
    currentText.substring(idx + m[0].length)
  );
}

// Immutable deep-set helper: setIn(obj, ["a","b",0,"c"], value)
function setIn(obj, keys, value) {
  if (keys.length === 0) return value;
  const [head, ...rest] = keys;
  if (Array.isArray(obj)) {
    const arr = [...obj];
    arr[head] = setIn(arr[head], rest, value);
    return arr;
  }
  return { ...obj, [head]: setIn(obj[head] ?? {}, rest, value) };
}

// ─── BP severity ─────────────────────────────────────────────────────────────
function bpSeverity(patient) {
  const sys = parseInt(patient?.bp?.split("–")?.[0]) || 0;
  if (sys >= 155) return { label: "Stage 2 HTN", color: "#dc2626", bg: "#fef2f2" };
  if (sys >= 140) return { label: "Stage 1 HTN", color: "#ea580c", bg: "#fff7ed" };
  if (sys >= 130) return { label: "Elevated BP",  color: "#d97706", bg: "#fffbeb" };
  if (sys >= 120) return { label: "Normal High",  color: "#0891b2", bg: "#ecfeff" };
  return             { label: "Normal BP",     color: "#16a34a", bg: "#f0fdf4" };
}

// ─── Table Editor shared sub-components (module-level to preserve focus) ──────

const TE_IS = {
  padding: "5px 8px", fontSize: 13, border: "1px solid #cbd5e1",
  borderRadius: 6, background: "#fff", color: "#1e293b",
  outline: "none", width: "100%", boxSizing: "border-box",
};
const TE_SS = { ...TE_IS, appearance: "none", cursor: "pointer" };
const TE_tableStyle = {
  width: "100%", borderCollapse: "collapse",
  border: "1px solid #e2e8f0", borderRadius: 8, overflow: "hidden",
};
const teRowBg = (i) => ({ background: i % 2 === 0 ? "#fff" : "#f8fafc" });

function TESectionLabel({ children }) {
  return (
    <div style={{
      fontSize: 11, fontWeight: 700, color: "#94a3b8", letterSpacing: "0.08em",
      textTransform: "uppercase", margin: "20px 0 8px",
    }}>
      {children}
    </div>
  );
}

function TETH({ children, width }) {
  return (
    <th style={{
      padding: "7px 10px", fontSize: 11, fontWeight: 700, color: "#64748b",
      textAlign: "left", background: "#f1f5f9", borderBottom: "1px solid #e2e8f0",
      width,
    }}>
      {children}
    </th>
  );
}

function TETD({ children, label }) {
  return (
    <td style={{ padding: "5px 8px", borderBottom: "1px solid #f1f5f9" }}>
      {label && (
        <div style={{ fontSize: 11, fontWeight: 600, color: "#94a3b8", marginBottom: 3 }}>
          {label}
        </div>
      )}
      {children}
    </td>
  );
}

// Parse "1.5h" → 1.5, format 1.5 → "1.50h"
function parseSleepH(val) { return parseFloat(String(val || "0").replace("h", "")) || 0; }
function fmtSleepH(n)     { return `${n.toFixed(2)}h`; }

// ─── Table Editor ─────────────────────────────────────────────────────────────
function TableEditor({ data, onChange }) {
  if (!data) {
    return (
      <div style={{ color: "#94a3b8", fontSize: 13, textAlign: "center", padding: "32px 0" }}>
        Select a patient profile above to edit.
      </div>
    );
  }

  // Shorthand: update a deeply nested path and notify parent
  const set = (keys, value) => onChange(setIn(data, keys, value));

  const { agent_name, clinical_status = {}, one_day_metrics = {}, onboarding_profile = {} } = data;
  const bp      = one_day_metrics.blood_pressure || [];
  const hr      = one_day_metrics.heart_rate     || [];
  const sleep   = one_day_metrics.sleep          || {};
  const steps   = one_day_metrics.steps          ?? 0;
  const profile = onboarding_profile.personality_profile || {};
  const meds    = clinical_status.current_medications || [];

  // Sleep field change: auto-compute total from deep+light+middle
  const setSleepField = (key, value) => {
    const updated = { ...sleep, [key]: value };
    const d = parseSleepH(updated.deep);
    const l = parseSleepH(updated.light);
    const m = parseSleepH(updated.middle);
    updated.total = fmtSleepH(d + l + m);
    onChange(setIn(data, ["one_day_metrics", "sleep"], updated));
  };

  return (
    <div>
      {/* ── Clinical Status ─────────────────────────────────────────────────── */}
      <TESectionLabel>Clinical Status</TESectionLabel>
      <table style={TE_tableStyle}>
        <tbody>
          <tr>
            <TETD label="Agent Name">
              <input
                style={TE_IS}
                value={agent_name || ""}
                onChange={e => set(["agent_name"], e.target.value)}
              />
            </TETD>
            <TETD label="Diagnosed Hypertension">
              <select
                style={TE_SS}
                value={clinical_status.diagnosed_hypertension || ""}
                onChange={e => set(["clinical_status", "diagnosed_hypertension"], e.target.value)}
              >
                {OPT.yesno.map(o => <option key={o} value={o}>{o}</option>)}
              </select>
            </TETD>
            <TETD label="On Medication">
              <select
                style={TE_SS}
                value={clinical_status.on_medication || ""}
                onChange={e => set(["clinical_status", "on_medication"], e.target.value)}
              >
                {OPT.yesnoLow.map(o => <option key={o} value={o}>{o}</option>)}
              </select>
            </TETD>
          </tr>
        </tbody>
      </table>

      {/* ── Current Medications ─────────────────────────────────────────────── */}
      <TESectionLabel>Current Medications</TESectionLabel>
      <table style={TE_tableStyle}>
        <thead>
          <tr>
            <TETH width="5%">#</TETH>
            <TETH width="85%">Medication (name, dose, frequency)</TETH>
            <TETH width="10%"></TETH>
          </tr>
        </thead>
        <tbody>
          {meds.length === 0 && (
            <tr>
              <td colSpan={3} style={{ padding: "10px", color: "#94a3b8", fontSize: 12, textAlign: "center", borderBottom: "1px solid #f1f5f9" }}>
                No medications — click Add to add one
              </td>
            </tr>
          )}
          {meds.map((med, i) => (
            <tr key={i} style={teRowBg(i)}>
              <td style={{ padding: "5px 10px", fontSize: 12, color: "#94a3b8", fontWeight: 600, borderBottom: "1px solid #f1f5f9" }}>
                {i + 1}
              </td>
              <TETD>
                <input
                  style={TE_IS}
                  value={med}
                  placeholder="e.g. Lisinopril, 10mg tablet, once daily"
                  onChange={e => {
                    const updated = [...meds];
                    updated[i] = e.target.value;
                    set(["clinical_status", "current_medications"], updated);
                  }}
                />
              </TETD>
              <td style={{ padding: "5px 8px", borderBottom: "1px solid #f1f5f9", textAlign: "center" }}>
                <button
                  style={{ fontSize: 13, color: "#ef4444", background: "none", border: "none", cursor: "pointer", padding: "2px 6px" }}
                  onClick={() => set(["clinical_status", "current_medications"], meds.filter((_, idx) => idx !== i))}
                >✕</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button
        style={{ marginTop: 6, fontSize: 12, color: "#0891b2", background: "none", border: "1px solid #0891b2", borderRadius: 6, cursor: "pointer", padding: "4px 12px" }}
        onClick={() => set(["clinical_status", "current_medications"], [...meds, ""])}
      >
        + Add Medication
      </button>

      {/* ── Blood Pressure ──────────────────────────────────────────────────── */}
      <TESectionLabel>Blood Pressure — 3 readings/day</TESectionLabel>
      <table style={TE_tableStyle}>
        <thead>
          <tr>
            <TETH width="20%">#</TETH>
            <TETH width="40%">Time</TETH>
            <TETH width="40%">Value (sys/dia)</TETH>
          </tr>
        </thead>
        <tbody>
          {bp.map((row, i) => (
            <tr key={i} style={teRowBg(i)}>
              <td style={{ padding: "5px 10px", fontSize: 12, color: "#94a3b8", fontWeight: 600, borderBottom: "1px solid #f1f5f9" }}>
                Reading {i + 1}
              </td>
              <TETD>
                <input
                  style={TE_IS}
                  value={row.time || ""}
                  placeholder="HH:MM"
                  onChange={e => set(["one_day_metrics", "blood_pressure", i, "time"], e.target.value)}
                />
              </TETD>
              <TETD>
                <input
                  style={TE_IS}
                  value={row.value || ""}
                  placeholder="sys/dia e.g. 120/80"
                  onChange={e => set(["one_day_metrics", "blood_pressure", i, "value"], e.target.value)}
                />
              </TETD>
            </tr>
          ))}
        </tbody>
      </table>

      {/* ── Heart Rate ──────────────────────────────────────────────────────── */}
      <TESectionLabel>Heart Rate — 12 readings/day (every 2 hours)</TESectionLabel>
      <div style={{ maxHeight: 300, overflowY: "auto", border: "1px solid #e2e8f0", borderRadius: 8 }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead style={{ position: "sticky", top: 0, zIndex: 1 }}>
            <tr>
              <TETH width="15%">#</TETH>
              <TETH width="42%">Time</TETH>
              <TETH width="43%">BPM</TETH>
            </tr>
          </thead>
          <tbody>
            {hr.map((row, i) => (
              <tr key={i} style={teRowBg(i)}>
                <td style={{ padding: "5px 10px", fontSize: 12, color: "#94a3b8", fontWeight: 600, borderBottom: "1px solid #f1f5f9" }}>
                  {i + 1}
                </td>
                <TETD>
                  <input
                    style={TE_IS}
                    value={row.time || ""}
                    placeholder="HH:MM"
                    onChange={e => set(["one_day_metrics", "heart_rate", i, "time"], e.target.value)}
                  />
                </TETD>
                <TETD>
                  <input
                    style={TE_IS}
                    type="number"
                    value={row.bpm ?? ""}
                    placeholder="bpm"
                    onChange={e => set(["one_day_metrics", "heart_rate", i, "bpm"], parseInt(e.target.value) || 0)}
                  />
                </TETD>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* ── Sleep ───────────────────────────────────────────────────────────── */}
      <TESectionLabel>Sleep (Total auto-calculated)</TESectionLabel>
      <table style={TE_tableStyle}>
        <thead>
          <tr>
            <TETH>Deep</TETH>
            <TETH>Light</TETH>
            <TETH>Middle</TETH>
            <TETH>Total (auto)</TETH>
          </tr>
        </thead>
        <tbody>
          <tr>
            {["deep", "light", "middle"].map(k => (
              <TETD key={k}>
                <input
                  style={TE_IS}
                  value={sleep[k] || ""}
                  placeholder="e.g. 1.5h"
                  onChange={e => setSleepField(k, e.target.value)}
                />
              </TETD>
            ))}
            <TETD>
              {/* Total is read-only — computed from deep + light + middle */}
              <input
                style={{ ...TE_IS, background: "#f1f5f9", color: "#64748b", cursor: "not-allowed" }}
                value={sleep.total || ""}
                readOnly
                tabIndex={-1}
              />
            </TETD>
          </tr>
        </tbody>
      </table>

      {/* ── Steps ───────────────────────────────────────────────────────────── */}
      <TESectionLabel>Steps</TESectionLabel>
      <input
        style={{ ...TE_IS, width: 180 }}
        type="number"
        value={steps}
        onChange={e => set(["one_day_metrics", "steps"], parseInt(e.target.value) || 0)}
      />

      {/* ── Onboarding Profile ──────────────────────────────────────────────── */}
      <TESectionLabel>Onboarding Profile</TESectionLabel>
      <table style={TE_tableStyle}>
        <tbody>
          {[
            { label: "Barriers",            key: "barriers",           opts: OPT.barriers   },
            { label: "Motivation",          key: "motivation",         opts: OPT.motivation },
            { label: "Stress Response",     key: "stress_response",    opts: OPT.stress     },
            { label: "Preferred Tone",      key: "preferred_tone",     opts: OPT.tone       },
            { label: "Routine Style",       key: "routine_style",      opts: OPT.routine    },
            { label: "Support Preference",  key: "support_preference", opts: OPT.support    },
          ].map(({ label, key, opts }, i) => (
            <tr key={key} style={teRowBg(i)}>
              <td style={{ padding: "6px 12px", fontSize: 12, fontWeight: 600, color: "#64748b", width: "34%", borderBottom: "1px solid #f1f5f9" }}>
                {label}
              </td>
              <td style={{ padding: "5px 8px", borderBottom: "1px solid #f1f5f9" }}>
                <select
                  style={TE_SS}
                  value={onboarding_profile[key] || ""}
                  onChange={e => set(["onboarding_profile", key], e.target.value)}
                >
                  {opts.map(o => <option key={o} value={o}>{o}</option>)}
                </select>
              </td>
            </tr>
          ))}
          {/* Personal Goal — free text */}
          <tr style={teRowBg(6)}>
            <td style={{ padding: "6px 12px", fontSize: 12, fontWeight: 600, color: "#64748b", borderBottom: "1px solid #f1f5f9" }}>
              Personal Goal
            </td>
            <td style={{ padding: "5px 8px", borderBottom: "1px solid #f1f5f9" }}>
              <input
                style={TE_IS}
                value={onboarding_profile.personal_goal || ""}
                placeholder="Patient's personal goal..."
                onChange={e => set(["onboarding_profile", "personal_goal"], e.target.value)}
              />
            </td>
          </tr>
        </tbody>
      </table>

      {/* ── Personality Profile ─────────────────────────────────────────────── */}
      <TESectionLabel>Personality Profile</TESectionLabel>
      <table style={TE_tableStyle}>
        <thead>
          <tr>
            {["Conscientiousness", "Neuroticism", "Agreeableness", "Extraversion", "Openness"].map(t => (
              <TETH key={t}>{t}</TETH>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            {["Conscientiousness", "Neuroticism", "Agreeableness", "Extraversion", "Openness"].map(t => (
              <TETD key={t}>
                <select
                  style={TE_SS}
                  value={profile[t] || ""}
                  onChange={e => set(["onboarding_profile", "personality_profile", t], e.target.value)}
                >
                  {OPT.personality.map(o => <option key={o} value={o}>{o}</option>)}
                </select>
              </TETD>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

// ─── Extract a specific answer by number from final_context ──────────────────
function getAnswerByNumber(finalContext, n) {
  if (!finalContext) return null;
  const regex = new RegExp(
    `Answer\\s*${n}:\\s*([\\s\\S]*?)(?=(?:\\n\\s*\\nQuestion\\s*\\d+:)|$)`,
    'i'
  );
  const match = finalContext.match(regex);
  return match ? match[1].trim() : null;
}

// ─── Questions + Answers + Docs (unified) ────────────────────────────────────
function QAPanel({ questions, finalContext, docs }) {
  const [activeQ, setActiveQ] = useState(0);

  if (!questions || questions.length === 0)
    return <p style={{ color: "#94a3b8", fontSize: 13 }}>No sub-questions generated.</p>;

  const getAnswer = (i) => {
    const fromContext = getAnswerByNumber(finalContext, i + 1);
    if (fromContext) return fromContext;
    if (docs && docs[i]?.answer) return docs[i].answer;
    return null;
  };

  const getDocIds = (i) =>
    (docs && docs[i]?.docs)
      ? docs[i].docs.map((d) => d.id || d.title || `Document ${i + 1}`).filter(Boolean)
      : [];

  const tabStyle = (i) => ({
    padding: "7px 15px", border: "none", flexShrink: 0,
    borderBottom: activeQ === i ? "3px solid #2563eb" : "3px solid transparent",
    background: "none", fontWeight: activeQ === i ? 700 : 500,
    color: activeQ === i ? "#2563eb" : "#64748b",
    cursor: "pointer", fontSize: "13px", whiteSpace: "nowrap",
  });

  const currentAnswer = getAnswer(activeQ);
  const currentDocIds = getDocIds(activeQ);

  return (
    <div>
      <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 8, padding: "14px 16px", marginBottom: 16 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8", letterSpacing: "0.07em", textTransform: "uppercase", marginBottom: 10 }}>
          All Generated Questions
        </div>
        <ol style={{ margin: 0, paddingLeft: 20, display: "flex", flexDirection: "column", gap: 6 }}>
          {questions.map((q, i) => (
            <li
              key={i}
              onClick={() => setActiveQ(i)}
              style={{
                fontSize: 13, color: activeQ === i ? "#1d4ed8" : "#334155",
                fontWeight: activeQ === i ? 600 : 400,
                cursor: "pointer", lineHeight: 1.5,
                textDecoration: activeQ === i ? "underline" : "none",
              }}
            >
              {q}
            </li>
          ))}
        </ol>
      </div>

      <div style={{ display: "flex", borderBottom: "1px solid #e2e8f0", overflowX: "auto", marginBottom: 14 }}>
        {questions.map((_, i) => (
          <button key={i} style={tabStyle(i)} onClick={() => setActiveQ(i)}>Q{i + 1}</button>
        ))}
      </div>

      <div style={{ background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 8, padding: "12px 16px", marginBottom: 14 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: "#3b82f6", letterSpacing: "0.07em", textTransform: "uppercase", marginBottom: 5 }}>
          Question {activeQ + 1}
        </div>
        <div style={{ fontSize: 14, color: "#1e3a8a", fontWeight: 500, lineHeight: 1.55 }}>
          {questions[activeQ]}
        </div>
      </div>

      {currentAnswer ? (
        <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 8, padding: "14px 16px", marginBottom: 14 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#16a34a", letterSpacing: "0.07em", textTransform: "uppercase", marginBottom: 6 }}>
            Answer
          </div>
          <div style={{ fontSize: 13, color: "#14532d", lineHeight: 1.7, whiteSpace: "pre-wrap" }}>
            {currentAnswer}
          </div>
        </div>
      ) : (
        <div style={{ background: "#fafafa", border: "1px solid #e2e8f0", borderRadius: 8, padding: "12px 16px", marginBottom: 14, fontSize: 13, color: "#94a3b8" }}>
          No answer available for this question.
        </div>
      )}

      <div>
        <div style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8", letterSpacing: "0.07em", textTransform: "uppercase", marginBottom: 8 }}>
          Retrieved Documents ({currentDocIds.length})
        </div>
        {currentDocIds.length === 0
          ? <p style={{ fontSize: 13, color: "#94a3b8", margin: 0 }}>No documents retrieved for this question.</p>
          : (
            <ul style={{ margin: 0, paddingLeft: 20, display: "flex", flexDirection: "column", gap: 5 }}>
              {currentDocIds.map((id, di) => (
                <li key={di} style={{ fontSize: 13, color: "#475569", lineHeight: 1.5 }}>
                  {id}
                </li>
              ))}
            </ul>
          )
        }
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function NudgeClientPage() {
  const navigate = useNavigate();
  const [selected, setSelected]     = useState(null);
  const [queryText, setQueryText]   = useState("");
  const [parsedData, setParsedData] = useState(null);
  // jsonDraft holds the raw JSON textarea content (may be invalid mid-typing)
  const [jsonDraft, setJsonDraft]   = useState("");
  // viewMode: "table" | "json" | "text"
  const [viewMode, setViewMode]     = useState("table");
  const [k, setK]                   = useState(3);
  const [loading, setLoading]       = useState(false);
  const [result, setResult]         = useState(null);
  const [error, setError]           = useState(null);
  const [activeTab, setActiveTab]   = useState("nudge");

  // ── Patient selection ──────────────────────────────────────────────────────
  const handleSelect = (val) => {
    const p = PATIENTS.find((x) => x.value === val) || null;
    setSelected(p);
    const text = p ? p.prompt : "";
    setQueryText(text);
    const parsed = text ? parseJsonFromText(text) : null;
    setParsedData(parsed);
    setJsonDraft(parsed ? JSON.stringify(parsed, null, 2) : "");
    setResult(null);
    setError(null);
    setActiveTab("nudge");
  };

  // ── View switcher ──────────────────────────────────────────────────────────
  const handleViewChange = (newMode) => {
    if (newMode === "json" && parsedData) {
      setJsonDraft(JSON.stringify(parsedData, null, 2));
    }
    setViewMode(newMode);
  };

  // ── Table edit: update parsedData + rebuild queryText ─────────────────────
  const handleTableChange = (newData) => {
    setParsedData(newData);
    const newText = rebuildQueryText(queryText, newData);
    setQueryText(newText);
    setJsonDraft(JSON.stringify(newData, null, 2));
  };

  // ── JSON textarea edit: parse + sync if valid ──────────────────────────────
  const handleJsonDraftChange = (jsonStr) => {
    setJsonDraft(jsonStr);
    try {
      const parsed = JSON.parse(jsonStr);
      setParsedData(parsed);
      setQueryText(rebuildQueryText(queryText, parsed));
    } catch { /* keep existing parsedData until JSON is valid again */ }
  };

  // ── Submit ─────────────────────────────────────────────────────────────────
  const extractOnboardingProfile = (text) => {
    try {
      const m = text.match(/\{[\s\S]*\}/);
      if (!m) return null;
      const parsed = JSON.parse(m[0]);
      return parsed.onboarding_profile || null;
    } catch { return null; }
  };

  const handleSubmit = async () => {
    if (!queryText.trim()) return;
    setLoading(true);
    setResult(null);
    setError(null);
    setActiveTab("nudge");
    const token = localStorage.getItem("token");
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const onboardingProfile = extractOnboardingProfile(queryText);
    try {
      const res = await axios.post(
        `${BACKEND_API}/nudge/agentic/submit`,
        { agent_id: 0, query_text: queryText, direct_nudge: false, k, version: "agentic", onboarding_profile: onboardingProfile },
        { headers }
      );
      setResult(res.data);
    } catch (err) {
      setError(err.response?.data?.detail || "Connection failed. Please try again.");
    }
    setLoading(false);
  };

  const sev = selected ? bpSeverity(selected) : null;
  const showQuestions = result && Array.isArray(result.sub_questions) && result.sub_questions.length > 0;
  const showTrace     = result && Array.isArray(result.agent_trace)   && result.agent_trace.length > 0;

  // ─── Styles ─────────────────────────────────────────────────────────────────
  const S = {
    page:         { minHeight: "100vh", background: "#f0f4f8", fontFamily: "'Inter','Segoe UI',sans-serif" },
    content:      { maxWidth: "900px", margin: "0 auto", padding: "36px 24px 72px" },
    navRow:       { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 28 },
    pageTitle:    { fontSize: 22, fontWeight: 700, color: "#1e293b", letterSpacing: "-0.3px" },
    pageSubtitle: { fontSize: 13, color: "#64748b", marginTop: 2 },
    backBtn: {
      padding: "8px 18px", borderRadius: 8, border: "1.5px solid #cbd5e1",
      background: "#fff", color: "#475569", fontWeight: 600, fontSize: 13,
      cursor: "pointer", display: "flex", alignItems: "center", gap: 6,
    },
    card: {
      background: "#fff", borderRadius: 12, border: "1px solid #e2e8f0",
      padding: "24px 26px", marginBottom: 18,
      boxShadow: "0 1px 4px rgba(0,0,0,0.05)",
    },
    sectionLabel: {
      fontSize: 11, fontWeight: 700, letterSpacing: "0.08em",
      color: "#94a3b8", textTransform: "uppercase", marginBottom: 10,
    },
    select: {
      width: "100%", padding: "12px 16px", fontSize: 15, fontWeight: 500,
      color: "#1e293b", background: "#f8fafc", border: "1.5px solid #cbd5e1",
      borderRadius: 8, appearance: "none", cursor: "pointer", outline: "none",
    },
    metaRow:  { display: "flex", gap: 14, flexWrap: "wrap", marginTop: 14, alignItems: "center" },
    chip: (color, bg) => ({
      display: "inline-flex", alignItems: "center", gap: 5,
      padding: "4px 12px", borderRadius: 20, fontSize: 12, fontWeight: 600,
      color, background: bg, border: `1px solid ${color}30`,
    }),
    metaItem: { display: "flex", flexDirection: "column", fontSize: 12, color: "#64748b" },
    metaVal:  { fontWeight: 600, color: "#334155", fontSize: 13 },
    kRow: {
      display: "flex", alignItems: "center", gap: 8,
      fontSize: 13, fontWeight: 600, color: "#64748b", marginTop: 10,
    },
    kBtn: (disabled) => ({
      width: 26, height: 26, borderRadius: "50%", border: "1px solid #e2e8f0",
      background: disabled ? "#f1f5f9" : "#fff", color: "#2563eb",
      fontWeight: 700, cursor: disabled ? "not-allowed" : "pointer",
      fontSize: 16, lineHeight: "22px", padding: 0, display: "flex",
      alignItems: "center", justifyContent: "center",
    }),
    textarea: {
      width: "100%", minHeight: 320, padding: "14px 16px", fontSize: 13,
      lineHeight: 1.65, color: "#334155", background: "#f8fafc",
      border: "1.5px solid #cbd5e1", borderRadius: 8, resize: "vertical",
      outline: "none", fontFamily: "monospace",
      boxSizing: "border-box",
    },
    submitBtn: (disabled) => ({
      width: "100%", padding: 14,
      background: disabled ? "#93c5fd" : "#2563eb",
      color: "#fff", border: "none", borderRadius: 8,
      fontSize: 15, fontWeight: 700, cursor: disabled ? "not-allowed" : "pointer",
      display: "flex", alignItems: "center", justifyContent: "center", gap: 10,
    }),
    spinner: {
      width: 18, height: 18, border: "2.5px solid #fff4",
      borderTop: "2.5px solid #fff", borderRadius: "50%",
      animation: "spin 0.7s linear infinite", display: "inline-block",
    },
    resultWrap: {
      background: "#fff", borderRadius: 12, border: "1px solid #e2e8f0",
      overflow: "hidden", boxShadow: "0 1px 4px rgba(0,0,0,0.05)",
    },
    tabBar:  { display: "flex", borderBottom: "1px solid #e2e8f0", background: "#f8fafc", overflowX: "auto" },
    tabBtn:  (active) => ({
      padding: "11px 20px", border: "none", flexShrink: 0,
      borderBottom: active ? "3px solid #2563eb" : "3px solid transparent",
      background: "none", fontWeight: active ? 700 : 500,
      color: active ? "#2563eb" : "#64748b", cursor: "pointer",
      fontSize: 14, outline: "none",
    }),
    tabContent: { padding: "22px 24px" },
    nudgeText:  { fontSize: 15, lineHeight: 1.8, color: "#1e293b", whiteSpace: "pre-wrap" },
    agenticBadge: {
      display: "inline-flex", alignItems: "center", gap: 5,
      fontSize: 11, fontWeight: 700, padding: "3px 10px",
      borderRadius: 12, background: "#fffbeb", color: "#b45309",
      border: "1px solid #fbbf24",
    },
    errorBox: {
      background: "#fef2f2", border: "1px solid #fca5a5",
      borderRadius: 8, padding: "14px 18px",
      color: "#b91c1c", fontSize: 14, fontWeight: 500,
    },
    emptyState: { textAlign: "center", padding: "52px 20px", color: "#cbd5e1", fontSize: 14 },
  };

  const renderNudgeText = (text) => (
    <div dangerouslySetInnerHTML={{
      __html: (text || "")
        .replace(/^## (.*)$/gm, '<h2 style="margin:0 0 8px;font-size:1.1em;color:#1e293b">$1</h2>')
        .replace(/^### (.*)$/gm, '<h3 style="margin:0 0 6px;font-size:1em;color:#334155">$1</h3>')
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\n/g, "<br/>")
    }} />
  );

  // View mode label for the dropdown
  const viewLabels = { table: "Table", json: "JSON", text: "Text" };

  return (
    <div style={S.page}>
      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        select:focus { border-color: #2563eb !important; }
        textarea:focus { border-color: #2563eb !important; }
        input:focus { border-color: #2563eb !important; outline: none; }
        .back-btn:hover { background: #f1f5f9 !important; }
      `}</style>

      <TopBar />

      <div style={S.content}>

        {/* ── Header ── */}
        <div style={S.navRow}>
          <div>
            <div style={S.pageTitle}>Hypertension CBT Nudge Generator</div>
            <div style={S.pageSubtitle}>Agentic RAG · Test Suite</div>
          </div>
          <button className="back-btn" style={S.backBtn} onClick={() => navigate("/nudge")}>
            Back to Nudge Studio
          </button>
        </div>

        {/* ── Step 1: Patient Selection ── */}
        <div style={S.card}>
          <div style={S.sectionLabel}>Step 1 — Select Patient Profile</div>
          <div style={{ position: "relative" }}>
            <select
              style={S.select}
              value={selected?.value || ""}
              onChange={(e) => handleSelect(e.target.value)}
            >
              <option value="">— Choose a patient profile —</option>
              {["Adam", "Ryan", "Jordan", "Aria", "Rex"].map(name => (
                <optgroup key={name} label={name}>
                  {PATIENTS.filter(p => p.value.startsWith(name)).map(p => (
                    <option key={p.value} value={p.value}>{p.label} · {p.badge}</option>
                  ))}
                </optgroup>
              ))}
            </select>
            <span style={{ position: "absolute", right: 14, top: "50%", transform: "translateY(-50%)", pointerEvents: "none", color: "#94a3b8", fontSize: 12 }}>▼</span>
          </div>

          {selected && (
            <div style={S.metaRow}>
              <span style={S.chip(sev.color, sev.bg)}>● {sev.label}</span>
              <div style={S.metaItem}><span>Blood Pressure</span><span style={S.metaVal}>{selected.bp} mmHg</span></div>
              <div style={S.metaItem}><span>Sleep</span><span style={S.metaVal}>{selected.sleep} total</span></div>
              <div style={S.metaItem}><span>Steps</span><span style={S.metaVal}>{selected.steps}</span></div>
            </div>
          )}
        </div>

        {/* ── Step 2: Patient Data Editor ── */}
        <div style={S.card}>
          {/* Header: section label */}
          <div style={S.sectionLabel}>Step 2 — Patient Data</div>

          {/* Toolbar: View toggle + k control */}
          <div style={{
            display: "flex", alignItems: "center", justifyContent: "space-between",
            flexWrap: "wrap", gap: 10,
            background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 8,
            padding: "8px 14px", marginBottom: 16,
          }}>
            {/* View toggle pills */}
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: "#94a3b8", letterSpacing: "0.05em" }}>VIEW</span>
              <div style={{ display: "flex", background: "#e2e8f0", borderRadius: 7, padding: 3, gap: 2 }}>
                {[
                  { mode: "table", label: "Table" },
                  { mode: "json",  label: "JSON"  },
                ].map(({ mode, label }) => (
                  <button
                    key={mode}
                    onClick={() => handleViewChange(mode)}
                    style={{
                      padding: "5px 16px", border: "none", borderRadius: 5,
                      fontSize: 13, fontWeight: 600, cursor: "pointer",
                      background: viewMode === mode ? "#fff" : "transparent",
                      color: viewMode === mode ? "#1e293b" : "#64748b",
                      boxShadow: viewMode === mode ? "0 1px 3px rgba(0,0,0,0.12)" : "none",
                      transition: "all 0.15s",
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Docs (k) control */}
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: "#94a3b8", letterSpacing: "0.05em" }}>DOCS (k)</span>
              <div style={{ display: "flex", alignItems: "center", gap: 6, background: "#fff", border: "1px solid #e2e8f0", borderRadius: 7, padding: "4px 10px" }}>
                <button style={S.kBtn(k <= 1)} onClick={() => setK(k > 1 ? k - 1 : 1)} disabled={k <= 1}>−</button>
                <span style={{ minWidth: 22, textAlign: "center", fontWeight: 700, fontSize: 14, color: "#1e293b" }}>{k}</span>
                <button style={S.kBtn(k >= 10)} onClick={() => setK(k < 10 ? k + 1 : 10)} disabled={k >= 10}>+</button>
              </div>
            </div>
          </div>

          {/* ── Table view (default) ── */}
          {viewMode === "table" && (
            <TableEditor data={parsedData} onChange={handleTableChange} />
          )}

          {/* ── JSON view ── */}
          {viewMode === "json" && (
            <div>
              <div style={{ fontSize: 12, color: "#64748b", marginBottom: 8 }}>
                Edit the JSON directly. Changes sync to Table view automatically when JSON is valid.
              </div>
              <textarea
                style={S.textarea}
                value={jsonDraft}
                onChange={(e) => handleJsonDraftChange(e.target.value)}
                placeholder="Select a patient above to load their data as JSON."
                spellCheck={false}
              />
            </div>
          )}

        </div>

        {/* ── Submit ── */}
        <div style={{ marginBottom: 24 }}>
          <button
            style={S.submitBtn(loading || !queryText.trim())}
            onClick={handleSubmit}
            disabled={loading || !queryText.trim()}
          >
            {loading
              ? <><span style={S.spinner} /> Generating Agentic RAG Nudge…</>
              : <><span style={{ fontSize: 16 }}>▶</span> Generate Nudge · Agentic RAG</>
            }
          </button>
        </div>

        {/* ── Error ── */}
        {error && <div style={S.errorBox}>⚠ {error}</div>}

        {/* ── Result ── */}
        {result && (
          <div style={S.resultWrap}>
            <div style={S.tabBar}>
              <button style={S.tabBtn(activeTab === "nudge")} onClick={() => setActiveTab("nudge")}>
                CBT Nudge
              </button>
              {showQuestions && (
                <button style={S.tabBtn(activeTab === "questions")} onClick={() => setActiveTab("questions")}>
                  Questions & Answers
                </button>
              )}
              {showTrace && (
                <button style={S.tabBtn(activeTab === "trace")} onClick={() => setActiveTab("trace")}>
                  Agent Trace
                </button>
              )}
            </div>

            <div style={S.tabContent}>
              {/* CBT Nudge tab */}
              {activeTab === "nudge" && (
                <div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: "#1e40af", display: "flex", alignItems: "center", gap: 7 }}>
                      <span style={{ fontSize: 15 }}>✦</span>
                      Generated CBT Nudge
                      {selected && <span style={{ color: "#64748b", fontWeight: 500 }}>— {selected.label.split(" — ")[0]}</span>}
                    </div>
                    <span style={S.agenticBadge}>⚡ Agentic RAG</span>
                  </div>
                  <div style={S.nudgeText}>
                    {renderNudgeText(result.nudge_text)}
                  </div>
                </div>
              )}

              {/* Questions & Answers tab */}
              {activeTab === "questions" && showQuestions && (
                <QAPanel
                  questions={result.sub_questions}
                  finalContext={result.final_context}
                  docs={result.retrieved_docs}
                />
              )}

              {/* Agent Trace tab */}
              {activeTab === "trace" && showTrace && (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {result.agent_trace.map((step, i) => {
                    const isAnalysis = ["Metric Classification","Retriever","Retrieve","Quality Gate","Relevance"].some(n => (step.agent||"").includes(n));
                    const isGen      = ["Nudge Generation","Validation","Tone"].some(n => (step.agent||"").includes(n));
                    const color  = isAnalysis ? "#0e7490" : isGen ? "#b45309" : "#64748b";
                    const bg     = isAnalysis ? "#ecfeff" : isGen ? "#fffbeb" : "#f8fafc";
                    const border = isAnalysis ? "#06b6d4" : isGen ? "#f59e0b" : "#e2e8f0";
                    return (
                      <div key={i} style={{ background: bg, border: `1.5px solid ${border}`, borderRadius: 10, padding: "12px 16px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                          <span style={{ fontWeight: 800, fontSize: 11, padding: "2px 10px", borderRadius: 20, background: color, color: "#fff", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                            {step.agent || "System"}
                          </span>
                          {step.tool && <span style={{ fontWeight: 700, fontSize: 13, color }}>{step.tool}</span>}
                        </div>
                        <div style={{ fontSize: 13, color: "#374151", display: "flex", flexDirection: "column", gap: 4 }}>
                          {step.risk_level && <div><b style={{ color: "#64748b" }}>Risk: </b><span style={{ fontWeight: 700, color: step.risk_level === "crisis" ? "#ef4444" : step.risk_level === "high" ? "#f97316" : step.risk_level === "moderate" ? "#f59e0b" : "#10b981" }}>{step.risk_level}</span></div>}
                          {step.bp_category && <div><b style={{ color: "#64748b" }}>BP: </b>{step.bp_category} · <b style={{ color: "#64748b" }}>HR: </b>{step.hr_category} · <b style={{ color: "#64748b" }}>Sleep: </b>{step.sleep_category} · <b style={{ color: "#64748b" }}>Steps: </b>{step.steps_category}</div>}
                          {step.clinical_summary && <div><b style={{ color: "#64748b" }}>Clinical summary: </b>{step.clinical_summary}</div>}
                          {step.matched_actions && step.matched_actions.length > 0 && <div><b style={{ color: "#64748b" }}>IF-THEN actions: </b>{step.matched_actions.join("; ")}</div>}
                          {step.domains_active && <div><b style={{ color: "#64748b" }}>Active KBs: </b>{step.domains_active.join(", ") || "none"}</div>}
                          {step.domains_pending && step.domains_pending.length > 0 && <div style={{ color: "#94a3b8" }}><b>Pending KBs: </b>{step.domains_pending.join(", ")}</div>}
                          {step.questions_validated !== undefined && (
                            <div>
                              <b style={{ color: "#64748b" }}>Questions validated: </b>
                              <span style={{ fontWeight: 700 }}>{step.questions_validated}</span>
                              {step.questions_replaced > 0 && <span style={{ fontWeight: 700, color: "#f59e0b" }}> ({step.questions_replaced} replaced)</span>}
                              {step.questions_requested !== undefined && <span style={{ color: "#94a3b8" }}> / {step.questions_requested} requested</span>}
                            </div>
                          )}
                          {step.risk_driven_count && <div><b style={{ color: "#64748b" }}>Adaptive count: </b>{step.risk_driven_count}</div>}
                          {Array.isArray(step.validated_questions) && step.validated_questions.length > 0 && (
                            <details style={{ marginTop: 2 }}>
                              <summary style={{ cursor: "pointer", fontWeight: 600, color: "#64748b", fontSize: 12 }}>
                                Validated questions ({step.validated_questions.length})
                              </summary>
                              <div style={{ marginTop: 5, display: "flex", flexDirection: "column", gap: 3 }}>
                                {step.validated_questions.map((q, qi) => (
                                  <div key={qi} style={{ fontSize: 12, color: "#475569", padding: "3px 8px", background: "#f0fdf4", borderRadius: 4, borderLeft: "3px solid #10b981" }}>{q}</div>
                                ))}
                              </div>
                            </details>
                          )}
                          {step.total_sub_questions !== undefined && <div><b style={{ color: "#64748b" }}>Sub-questions: </b>{step.total_sub_questions}</div>}
                          {step.total_docs !== undefined && <div><b style={{ color: "#64748b" }}>Docs retrieved: </b>{step.total_docs}</div>}
                          {step.sufficient !== undefined && (
                            <div><b style={{ color: "#64748b" }}>Context sufficient: </b>
                              <span style={{ fontWeight: 700, color: step.sufficient ? "#10b981" : "#f59e0b" }}>{step.sufficient ? "Yes" : "No"}</span>
                              {step.requery?.reason && <span style={{ color: "#94a3b8" }}> — {step.requery.reason}</span>}
                            </div>
                          )}
                          {step.requery?.triggered && (
                            <div style={{ background: "#fef3c7", border: "1px solid #fbbf24", borderRadius: 6, padding: "7px 11px", marginTop: 2 }}>
                              <span style={{ fontWeight: 700, color: "#b45309" }}>Re-query triggered</span>
                              <div style={{ marginTop: 3, color: "#78350f", fontSize: 12 }}>Refined: {step.requery.refined_question}</div>
                            </div>
                          )}
                          {step.model && <div><b style={{ color: "#64748b" }}>Model: </b>{step.model}</div>}
                          {step.soul  && <div><b style={{ color: "#64748b" }}>Soul applied: </b>{step.soul}</div>}
                          {step.nudge_preview && <div><b style={{ color: "#64748b" }}>Preview: </b><em style={{ color: "#475569" }}>{step.nudge_preview}</em></div>}
                          {step.valid !== undefined && (
                            <div><b style={{ color: "#64748b" }}>Validation: </b>
                              <span style={{ fontWeight: 700, color: step.valid ? "#10b981" : "#f59e0b" }}>{step.valid ? "Passed" : "Failed"}</span>
                              {step.regenerated && <span style={{ fontWeight: 700, color: "#f59e0b" }}> — Nudge regenerated</span>}
                            </div>
                          )}
                          {step.violations && step.violations.length > 0 && <div><b style={{ color: "#64748b" }}>Violations: </b>{step.violations.join("; ")}</div>}
                          {step.suggestion && <div><b style={{ color: "#64748b" }}>Suggestion: </b><em style={{ color: "#475569" }}>{step.suggestion}</em></div>}
                          {step.levers_applied !== undefined && (
                            Object.keys(step.levers_applied).length > 0 ? (
                              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                                <b style={{ color: "#64748b" }}>Personalization levers applied:</b>
                                {Object.entries(step.levers_applied).map(([key, val]) => (
                                  <div key={key} style={{ paddingLeft: 10, fontSize: 12, color: "#374151" }}>
                                    <span style={{ fontWeight: 600, textTransform: "capitalize" }}>{key}: </span>
                                    <em style={{ color: "#475569" }}>{val}</em>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div style={{ color: "#94a3b8" }}>No personalization levers active.</div>
                            )
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── Empty state ── */}
        {!result && !error && !loading && (
          <div style={S.emptyState}>
            <div style={{ fontSize: 38, marginBottom: 12 }}>⬡</div>
            Select a patient profile and click Generate to see the Agentic RAG nudge.
          </div>
        )}

      </div>
    </div>
  );
}
