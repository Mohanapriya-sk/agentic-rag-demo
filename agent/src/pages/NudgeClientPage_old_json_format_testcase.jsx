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
    "on_medication": "yes"
  },
  "one_day_metrics": {
    "blood_pressure": [
      {"time": "12:00", "value": "123/63"},
      {"time": "14:00", "value": "127/78"},
      {"time": "18:00", "value": "125/64"},
      {"time": "04:00", "value": "122/63"},
      {"time": "08:00", "value": "125/68"}
    ],
    "heart_rate": [
      {"time": "08:00", "bpm": 47},
      {"time": "12:00", "bpm": 50},
      {"time": "16:00", "bpm": 49}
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
    "on_medication": "yes"
  },
  "one_day_metrics": {
    "blood_pressure": [
      {"time": "07:30", "value": "118/72"},
      {"time": "12:30", "value": "120/74"},
      {"time": "18:30", "value": "116/70"},
      {"time": "22:00", "value": "115/71"}
    ],
    "heart_rate": [
      {"time": "07:30", "bpm": 64},
      {"time": "12:30", "bpm": 68},
      {"time": "18:30", "bpm": 62}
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
    "on_medication": "yes"
  },
  "one_day_metrics": {
    "blood_pressure": [
      {"time": "07:00", "value": "158/102"},
      {"time": "11:00", "value": "162/105"},
      {"time": "16:00", "value": "155/99"},
      {"time": "21:00", "value": "160/101"}
    ],
    "heart_rate": [
      {"time": "07:00", "bpm": 84},
      {"time": "11:00", "bpm": 86},
      {"time": "16:00", "bpm": 80}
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
    "on_medication": "yes"
  },
  "one_day_metrics": {
    "blood_pressure": [
      {"time": "08:00", "value": "132/84"},
      {"time": "13:00", "value": "135/87"},
      {"time": "19:00", "value": "130/82"},
      {"time": "22:00", "value": "133/85"}
    ],
    "heart_rate": [
      {"time": "08:00", "bpm": 74},
      {"time": "13:00", "bpm": 78},
      {"time": "19:00", "bpm": 70}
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
    "on_medication": "yes"
  },
  "one_day_metrics": {
    "blood_pressure": [
      {"time": "06:00", "value": "152/96"},
      {"time": "10:00", "value": "148/94"},
      {"time": "15:00", "value": "155/98"},
      {"time": "20:00", "value": "150/95"}
    ],
    "heart_rate": [
      {"time": "06:00", "bpm": 78},
      {"time": "12:00", "bpm": 82},
      {"time": "18:00", "bpm": 76}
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
    "on_medication": "yes"
  },
  "one_day_metrics": {
    "blood_pressure": [
      {"time": "08:00", "value": "134/86"},
      {"time": "13:00", "value": "137/88"},
      {"time": "19:00", "value": "132/85"},
      {"time": "23:00", "value": "136/87"}
    ],
    "heart_rate": [
      {"time": "08:00", "bpm": 90},
      {"time": "13:00", "bpm": 95},
      {"time": "19:00", "bpm": 88}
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
    "on_medication": "yes"
  },
  "one_day_metrics": {
    "blood_pressure": [
      {"time": "09:00", "value": "144/91"},
      {"time": "14:00", "value": "140/89"},
      {"time": "20:00", "value": "146/93"}
    ],
    "heart_rate": [
      {"time": "09:00", "bpm": 80},
      {"time": "14:00", "bpm": 84},
      {"time": "20:00", "bpm": 77}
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
    "on_medication": "no"
  },
  "one_day_metrics": {
    "blood_pressure": [
      {"time": "07:00", "value": "138/88"},
      {"time": "12:00", "value": "141/90"},
      {"time": "17:00", "value": "136/85"},
      {"time": "21:00", "value": "133/82"}
    ],
    "heart_rate": [
      {"time": "07:00", "bpm": 88},
      {"time": "12:00", "bpm": 92},
      {"time": "17:00", "bpm": 85}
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
    "on_medication": "no"
  },
  "one_day_metrics": {
    "blood_pressure": [
      {"time": "06:30", "value": "128/80"},
      {"time": "12:00", "value": "131/82"},
      {"time": "18:00", "value": "129/79"}
    ],
    "heart_rate": [
      {"time": "06:30", "bpm": 58},
      {"time": "12:00", "bpm": 63},
      {"time": "18:00", "bpm": 60}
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
    "on_medication": "no"
  },
  "one_day_metrics": {
    "blood_pressure": [
      {"time": "07:00", "value": "118/74"},
      {"time": "13:00", "value": "122/76"},
      {"time": "19:00", "value": "116/72"}
    ],
    "heart_rate": [
      {"time": "07:00", "bpm": 68},
      {"time": "13:00", "bpm": 72},
      {"time": "19:00", "bpm": 65}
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

// ─── BP severity ─────────────────────────────────────────────────────────────
function bpSeverity(patient) {
  const sys = parseInt(patient?.bp?.split("–")?.[0]) || 0;
  if (sys >= 155) return { label: "Stage 2 HTN",  color: "#dc2626", bg: "#fef2f2" };
  if (sys >= 140) return { label: "Stage 1 HTN",  color: "#ea580c", bg: "#fff7ed" };
  if (sys >= 130) return { label: "Elevated BP",  color: "#d97706", bg: "#fffbeb" };
  if (sys >= 120) return { label: "Normal High",  color: "#0891b2", bg: "#ecfeff" };
  return             { label: "Normal BP",     color: "#16a34a", bg: "#f0fdf4" };
}

// ─── Extract a specific answer by number from final_context ──────────────────
// final_context format: "Question 1: <text>\nAnswer 1: <text>\n\nQuestion 2: ..."
function getAnswerByNumber(finalContext, n) {
  if (!finalContext) return null;
  // Match "Answer N:" up to the next "Question N+1:" or end of string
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

  // Get answer for question i: extract Answer N by number from final_context
  const getAnswer = (i) => {
    const fromContext = getAnswerByNumber(finalContext, i + 1);
    if (fromContext) return fromContext;
    if (docs && docs[i]?.answer) return docs[i].answer;
    return null;
  };

  // Get doc IDs only for this question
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
      {/* ── All questions overview list ── */}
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

      {/* ── Q tabs ── */}
      <div style={{ display: "flex", borderBottom: "1px solid #e2e8f0", overflowX: "auto", marginBottom: 14 }}>
        {questions.map((_, i) => (
          <button key={i} style={tabStyle(i)} onClick={() => setActiveQ(i)}>Q{i + 1}</button>
        ))}
      </div>

      {/* ── Selected question ── */}
      <div style={{ background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 8, padding: "12px 16px", marginBottom: 14 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: "#3b82f6", letterSpacing: "0.07em", textTransform: "uppercase", marginBottom: 5 }}>
          Question {activeQ + 1}
        </div>
        <div style={{ fontSize: 14, color: "#1e3a8a", fontWeight: 500, lineHeight: 1.55 }}>
          {questions[activeQ]}
        </div>
      </div>

      {/* ── Answer (from final_context) ── */}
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

      {/* ── Retrieved document IDs only ── */}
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
                  📄 {id}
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
  const [selected, setSelected]   = useState(null);
  const [queryText, setQueryText] = useState("");
  const [k, setK]                 = useState(3);
  const [loading, setLoading]     = useState(false);
  const [result, setResult]       = useState(null);
  const [error, setError]         = useState(null);
  const [activeTab, setActiveTab] = useState("nudge");

  const handleSelect = (val) => {
    const p = PATIENTS.find((x) => x.value === val) || null;
    setSelected(p);
    setQueryText(p ? p.prompt : "");
    setResult(null);
    setError(null);
    setActiveTab("nudge");
  };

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

  // Tabs visible after result
  const showQuestions = result && Array.isArray(result.sub_questions) && result.sub_questions.length > 0;
  const showTrace     = result && Array.isArray(result.agent_trace)   && result.agent_trace.length > 0;

  // ─── Styles ─────────────────────────────────────────────────────────────────
  const S = {
    page:    { minHeight: "100vh", background: "#f0f4f8", fontFamily: "'Inter','Segoe UI',sans-serif" },
    content: { maxWidth: "900px", margin: "0 auto", padding: "36px 24px 72px" },
    navRow:  { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 28 },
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
      width: "100%", minHeight: 200, padding: "14px 16px", fontSize: 13,
      lineHeight: 1.65, color: "#334155", background: "#f8fafc",
      border: "1.5px solid #cbd5e1", borderRadius: 8, resize: "vertical",
      outline: "none", fontFamily: "'Inter','Segoe UI',sans-serif",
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
    tabBar: { display: "flex", borderBottom: "1px solid #e2e8f0", background: "#f8fafc", overflowX: "auto" },
    tabBtn: (active) => ({
      padding: "11px 20px", border: "none", flexShrink: 0,
      borderBottom: active ? "3px solid #2563eb" : "3px solid transparent",
      background: "none", fontWeight: active ? 700 : 500,
      color: active ? "#2563eb" : "#64748b", cursor: "pointer",
      fontSize: 14, outline: "none",
    }),
    tabContent: { padding: "22px 24px" },
    nudgeText: { fontSize: 15, lineHeight: 1.8, color: "#1e293b", whiteSpace: "pre-wrap" },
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
    emptyState: {
      textAlign: "center", padding: "52px 20px",
      color: "#cbd5e1", fontSize: 14,
    },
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

  return (
    <div style={S.page}>
      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        select:focus { border-color: #2563eb !important; }
        textarea:focus { border-color: #2563eb !important; }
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
            ← Nudge Studio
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
              {["Adam","Ryan","Jordan","Aria","Rex"].map(name => (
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

        {/* ── Step 2: Query Editor + k control ── */}
        <div style={S.card}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <div style={S.sectionLabel} >Step 2 — Patient Query</div>
            <div style={S.kRow}>
              <span>Docs (k):</span>
              <button style={S.kBtn(k <= 1)} onClick={() => setK(k > 1 ? k - 1 : 1)} disabled={k <= 1}>−</button>
              <span style={{ minWidth: 20, textAlign: "center", color: "#1e293b" }}>{k}</span>
              <button style={S.kBtn(k >= 10)} onClick={() => setK(k < 10 ? k + 1 : 10)} disabled={k >= 10}>+</button>
            </div>
          </div>
          <textarea
            style={S.textarea}
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Select a patient above to load their profile, or type a custom query here."
            spellCheck={false}
          />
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
            {/* Tab bar */}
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

              {/* Questions & Answers tab (answers parsed from final_context) */}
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
                    const isAnalysis  = ["Metric Classification","Retriever","Retrieve","Quality Gate","Relevance"].some(n => (step.agent||"").includes(n));
                    const isGen       = ["Nudge Generation","Validation","Tone"].some(n => (step.agent||"").includes(n));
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

                          {/* Metric Classification */}
                          {step.risk_level && <div><b style={{ color: "#64748b" }}>Risk: </b><span style={{ fontWeight: 700, color: step.risk_level === "crisis" ? "#ef4444" : step.risk_level === "high" ? "#f97316" : step.risk_level === "moderate" ? "#f59e0b" : "#10b981" }}>{step.risk_level}</span></div>}
                          {step.bp_category && <div><b style={{ color: "#64748b" }}>BP: </b>{step.bp_category} · <b style={{ color: "#64748b" }}>HR: </b>{step.hr_category} · <b style={{ color: "#64748b" }}>Sleep: </b>{step.sleep_category} · <b style={{ color: "#64748b" }}>Steps: </b>{step.steps_category}</div>}
                          {step.clinical_summary && <div><b style={{ color: "#64748b" }}>Clinical summary: </b>{step.clinical_summary}</div>}
                          {step.matched_actions && step.matched_actions.length > 0 && <div><b style={{ color: "#64748b" }}>IF-THEN actions: </b>{step.matched_actions.join("; ")}</div>}

                          {/* Retriever Selection */}
                          {step.domains_active && <div><b style={{ color: "#64748b" }}>Active KBs: </b>{step.domains_active.join(", ") || "none"}</div>}
                          {step.domains_pending && step.domains_pending.length > 0 && <div style={{ color: "#94a3b8" }}><b>Pending KBs: </b>{step.domains_pending.join(", ")}</div>}

                          {/* Question Relevance */}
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

                          {/* Retrieve & Analyze */}
                          {step.total_sub_questions !== undefined && <div><b style={{ color: "#64748b" }}>Sub-questions: </b>{step.total_sub_questions}</div>}
                          {step.total_docs !== undefined && <div><b style={{ color: "#64748b" }}>Docs retrieved: </b>{step.total_docs}</div>}

                          {/* Quality Gate */}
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

                          {/* Nudge Generation */}
                          {step.model && <div><b style={{ color: "#64748b" }}>Model: </b>{step.model}</div>}
                          {step.soul  && <div><b style={{ color: "#64748b" }}>Soul applied: </b>{step.soul}</div>}
                          {step.nudge_preview && <div><b style={{ color: "#64748b" }}>Preview: </b><em style={{ color: "#475569" }}>{step.nudge_preview}</em></div>}

                          {/* Self-Validation */}
                          {step.valid !== undefined && (
                            <div><b style={{ color: "#64748b" }}>Validation: </b>
                              <span style={{ fontWeight: 700, color: step.valid ? "#10b981" : "#f59e0b" }}>{step.valid ? "Passed" : "Failed"}</span>
                              {step.regenerated && <span style={{ fontWeight: 700, color: "#f59e0b" }}> — Nudge regenerated</span>}
                            </div>
                          )}
                          {step.violations && step.violations.length > 0 && <div><b style={{ color: "#64748b" }}>Violations: </b>{step.violations.join("; ")}</div>}
                          {step.suggestion && <div><b style={{ color: "#64748b" }}>Suggestion: </b><em style={{ color: "#475569" }}>{step.suggestion}</em></div>}

                          {/* Tone Adjustment */}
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
