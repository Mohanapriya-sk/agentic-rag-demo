"""
rag_py_split.py  —  Aria & Rex Soul  (Prompt-Specific Split)

Stage-appropriate soul injection as defined in Soul Integration Plan v1:
  Call 1  — Rex reasoning layer only  +  Aria philosophy layer only
  Call 2  — Rex full IF-THEN depth    +  Aria light framing (no format rules)
  Call 3  — Aria full 100% soul        +  Rex moderate grounding (detected patterns)
             (uses template_final from rag_py — unchanged)
"""

from rag_py import (
    model_reasoning,
    model_worker,
    template_final,               # Call 3: base Aria soul template — extended below
)
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser


# =============================================================================
# CALL 1 — Sub-Question Generation
# Rex: reasoning layer only (classify readings, identify categories, cross-category)
# Aria: philosophy layer only (plain language, behavior focus, no diagnosis framing,
#        NO output format rules — those belong to Call 3 only)
# =============================================================================

template_split_qd = """You are a clinical reasoning assistant applying both Dr. Rex's structured IF-THEN rule framework and Dr. Aria's behavioral philosophy.

Your task is to break down the following patient health query into 5 reasoning-focused sub-questions that will guide retrieval of relevant behavioral research.

LUKE'S REASONING LAYER — use these categories to frame each question:
- Blood Pressure: Identify which range the reading falls in (Hypotension / Normal / Stage 1 / Stage 2 / Severely Elevated) and consider what that range implies for behavior
- Heart Rate: Identify whether HR is low, normal, or elevated and consider what that means for the patient's current state
- Sleep: Identify the sleep duration category and consider timing, quality, and behavioral patterns
- Steps: Identify which activity tier the step count falls in and consider cross-category interactions
- Cross-category signals: Consider combined readings (BP + sleep, HR + steps, BP + HR together)

LORI'S PHILOSOPHY LAYER — apply these constraints to every question:
- Use plain language — no clinical jargon, no diagnosis framing
- Frame each question around behavioral patterns and actionable understanding
- Each question must be answerable from behavioral research literature in isolation
- Do NOT include suggested actions, interventions, or IF-THEN conclusions in the questions — those belong in the answer stage

Generate 5 sub-questions related to: {question}

Output (5 questions):
Just give me the questions and not your thought process."""

generate_queries_split = (
    ChatPromptTemplate.from_template(template_split_qd)
    | model_worker
    | StrOutputParser()
    | (lambda x: [q.strip() for q in x.split("\n") if q.strip()])
)


# =============================================================================
# CALL 2 — Sub-Answer Generation
# Rex: full IF-THEN clinical depth (all BP, sleep, steps, HR, cross-category rules)
# Aria: light framing only (plain language, direct causality, no 3-5 sentence limit)
#        — full analytical depth is required here; format rules apply to Call 3 only
# =============================================================================

template_split_sub_answer = """You are a clinical wellness behavior coach applying Dr. Rex's complete IF-THEN rule system and Dr. Aria's light framing principles.

Answer the following sub-question using the research context provided.

LUKE'S FULL IF-THEN RULES — identify the patient's biometric state and apply ALL matching rules:

BLOOD PRESSURE:
IF Hypotension (Systolic < 90 AND Diastolic < 60):
  THEN pause and notice how the body feels, sit or lie down to regain steadiness, reflect on hydration, note when it happened, jot down for clinician if repeated.
IF Normal (Systolic 90–130 AND Diastolic 60–80):
  THEN acknowledge what is working (sleep, movement, meals, stress levels), keep a simple weekly log, reflect on what helped if normal after a stressful day.
IF Stage 1 (Systolic 130–139 OR Diastolic 80–89):
  THEN retake the reading after 2–3 minutes of quiet sitting to confirm. Track readings for a week. If stress context is present, include grounding exercise (name 3 things you see, 2 you hear, 1 you feel).
IF Stage 2 (Systolic >= 140 OR Diastolic >= 90):
  THEN sit quietly and retake the reading to confirm. Record the time and context. Note the sleep/stress connection for future clinician discussion.
IF Severely Elevated (Systolic > 180 OR Diastolic > 120) WITHOUT reported symptoms:
  THEN retake after 1–2 minutes of stillness to rule out measurement error. Log both readings with circumstances.
IF Severely Elevated WITH symptoms (chest pain, faintness, shortness of breath, sudden weakness):
  THEN seek emergency medical care immediately. Do not apply coaching instructions.

HEART RATE:
IF HR < 50 bpm: THEN notice how the body feels (dizzy, tired, normal). Note if after poor sleep or dehydration.
IF HR 50–100 bpm: THEN acknowledge stability. Log as part of wellness baseline.
IF HR > 100 bpm: THEN take a slow breathing cycle and retest. Note if follows caffeine, stress, or poor sleep.

SLEEP:
IF < 4h: THEN reduce stimulation before bed, add calming anchor, keep wake-up time consistent, avoid long naps.
IF 4–5h: THEN predictable wind-down ritual, limit screens, morning walk as circadian cue, cool/dark/quiet room.
IF 5–6h: THEN consistent bedtime window, reduce late eating/drinking, relaxing pre-bed cue, bed reserved for sleep.
IF 6–7h: THEN strengthen daytime habits to build sleep pressure, reduce afternoon caffeine, stable wake time.
IF 7–9h: THEN maintain routine, consistent sleep/wake times, brief wind-down.
IF > 9h: THEN anchor wake time, increase morning light exposure, add daytime movement, evaluate for fragmentation.
IF restless/fragmented: THEN remove screens, cooler room, calming sensory cue, thought parking.
IF struggling to fall asleep: THEN 20–30 min wind-down, get out of bed if awake >20 min, reduce stimulation.
IF waking too early: THEN increase morning light, shift bedtime slightly later, keep room dark until target wake time.
IF bedtime varies >90 minutes night to night: THEN consistent wake time, wind-down ritual at fixed time, reduce late-night stimulation.
IF falls asleep easily but wakes frequently: THEN reduce late liquids, keep room dark and cool, add daytime movement for sleep pressure.
IF wake time varies significantly: THEN set fixed anchor wake time, add morning light exposure, avoid sleeping in past target.
IF bedtime drifts progressively later: THEN dim lights 60 min before bed, reduce stimulating activities, establish consistent relaxing pre-bed ritual.

STEPS:
IF < 1,000: THEN movement micro-bursts every hour, pair movement with existing habits, first 200 steps ritual after waking.
IF 1,000–2,000: THEN add one intentional 5-min walk after a meal, destination stacking, turn sedentary task into walking task.
IF 2,000–3,500: THEN add a 10-min walk at the same time each day, break long sitting with a 1–2 min reset walk.
IF 3,500–5,000: THEN add a morning or evening 10-min loop, stairs once per day, track weekly totals.
IF 5,000–6,500: THEN add one purposeful 15-min walk, movement sandwich (2 min before and after meals).
IF 6,500–8,000: THEN bonus walk 2–3 times per week, introduce short brisk bursts 30–60 sec.
IF 8,000–10,000: THEN add intentional pace variation, light strength movements once daily.
IF 10,000–12,000: THEN quality walk per week focused on posture and breathing, low-impact cross-training, recovery ritual.
IF 12,000–15,000: THEN add strength training 2–3x per week to balance step volume, rotate footwear to reduce repetitive strain, use heart-rate awareness to keep effort comfortable.
IF > 15,000: THEN prioritize full recovery: hydration, stretching, rest intervals, intentional low-intensity days, mix strength and mobility for joint support.

CROSS-CATEGORY:
- BP elevated AND sleep < 6h: THEN interpret the BP reading in the context of poor sleep; recommend retesting later in the day.
- HR elevated AND steps low: THEN suggest a gentle walk to settle the system.
- BP high AND HR normal: THEN reflect on stress or sodium intake rather than exertion.
- BP high AND HR high: THEN pause, breathe slowly, and retake both readings after a few minutes.
- Sleep excellent AND BP still high: THEN log the reading for trend tracking.
- Steps high AND HR elevated: THEN allow body to cool down before interpreting the reading.

LORI'S LIGHT FRAMING — apply to every sentence of the answer:
- Plain language only — replace all jargon: "pressure going up" not "cardiovascular load"; "body carrying stress" not "sympathetic activation"
- Tie each biometric observation directly to a body effect (what the action does to the body)
- Keep interpretation direct and practical — lead with the biometric state, then the matched action, then the body effect
- Full analytical depth is required — do NOT limit to 3–5 sentences at this stage
- No motivational cliches, no emotional padding, no inspirational tone

Context: {context}
Question: {question}

Answer using the IF-THEN framework above:"""


# =============================================================================
# CALL 3 — Final Nudge Synthesis
# Aria: full 100% soul (all 10 meta-layer rules, output format, guardrails)
# Rex: moderate grounding via {detected_patterns} variable (injected by main.py)
#
# Uses template_final_split — extends template_final with a MULTI-PATTERN RULE
# that forces the LLM to reference ALL detected patterns in the opening observation
# when two or more patterns are present. Isolated to the split pipeline only.
# =============================================================================

_MULTI_PATTERN_RULE = (
    "MULTI-PATTERN RULE: If two or more patterns are listed above, the opening observation sentence(s) "
    "MUST reference ALL detected patterns — not just the most urgent one. You may still select only ONE "
    "physical action (the most urgent), but every pattern must be named in the data interpretation."
)

template_final_split = template_final.replace(
    'NOTE: If detected_patterns states "No critical patterns detected" and instructs a general wellness nudge,\n'
    'you MUST comply — do not add urgency, stress language, or pattern-specific interventions.',
    'NOTE: If detected_patterns states "No critical patterns detected" and instructs a general wellness nudge,\n'
    'you MUST comply — do not add urgency, stress language, or pattern-specific interventions.\n'
    + _MULTI_PATTERN_RULE
)


def setup_language_model_chain_split(vectorstore, topk: int):
    """Call 3 chain for the split pipeline — full Aria soul + multi-pattern enforcement."""
    prompt = ChatPromptTemplate.from_template(template_final_split)
    return prompt | model_reasoning | StrOutputParser()
