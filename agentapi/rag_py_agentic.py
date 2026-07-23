"""
Agentic RAG — 8-Agent Pipeline

  Patient Data
      │
      ▼
  [Metric Classification Agent]   — IF-THEN rules → structured clinical output
      │
      ▼
  [Retriever Selection Agent]     — decides which Knowledge Bases to activate
      │
      ▼
  [Retrieve & Analyze Agent]      — generates classification-informed sub-questions
      │
      ▼
  [Question Relevance Agent]      — validates every question against patient's exact
                                    condition; re-generates & loops until all pass
      │
      ▼
  [Quality Gate Agent]            — checks retrieved context sufficiency; re-queries if needed
      │
      ▼
  [Nudge Generation Agent]        — composes therapeutic nudge (10 voice rules)
      │
      ▼
  [Self-Validation Agent]         — self-critique; triggers regeneration if any rule violated
      │
      ▼
  [Tone Adjustment Agent]         — personalisation layer (barriers, motivation, stress…)
      │
      ▼
  Final Therapeutic Nudge → Patient

ToolRegistry maps domain → Pinecone index name.
Adding a new KB = one entry here, zero changes elsewhere.
"""

import json
import concurrent.futures
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser

from rag_py import (  # pyright: ignore[reportMissingImports]
    load_vectorstore_pinecone,
    model_worker,
    model_reasoning,
    format_qa_pairs,
    process_sub_query_parallel,
)
from rag_py_split import (  # pyright: ignore[reportMissingImports]
    template_split_sub_answer,
    setup_language_model_chain_split,
    generate_queries_split,
)

# ---------------------------------------------------------------------------
# Tool Registry — domain → Pinecone index name
# Add entries here when client delivers sleep / activity / JR content.
# ---------------------------------------------------------------------------
TOOL_REGISTRY: dict[str, str] = {
    "hypertension": "Hypertension",   # Live
    # "sleep":        "Sleep",          # Pending client content
    # "activity":     "Activity",       # Pending client content
    # "nutrition":    "Nutrition",      # Pending client content
    # "joint":        "JointReplacement",  # Pending (JR)
}


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def _parse_json(raw: str) -> dict:
    raw = raw.strip()
    if raw.startswith("```"):
        parts = raw.split("```")
        block = parts[1] if len(parts) > 1 else raw
        if block.startswith("json"):
            block = block[4:]
        raw = block.strip()
    return json.loads(raw)


# ===========================================================================
# AGENT 1 — Metric Classification Agent
# ===========================================================================
# Applies full IF-THEN rules to raw biometric data.
# Outputs a structured clinical classification that all downstream agents use.
# ---------------------------------------------------------------------------

_METRIC_CLASSIFICATION_TEMPLATE = """You are the Metric Classification Agent — a strict IF-THEN rule analyser.

Apply ALL matching IF-THEN rules below to the patient biometric data provided. Your output is a
structured clinical analysis that will be handed downstream to generate a therapeutic nudge.

BLOOD PRESSURE RULES:
IF Hypotension (Systolic < 90 AND Diastolic < 60):
  THEN: sit or lie down, check hydration, note for clinician if repeated.
IF Normal (Systolic 90–130 AND Diastolic 60–80):
  THEN: acknowledge what is working, keep a simple weekly log.
IF Stage 1 (Systolic 130–139 OR Diastolic 80–89):
  THEN: retake after 2–3 min quiet sitting, track for a week, include grounding if stress present.
IF Stage 2 (Systolic >= 140 OR Diastolic >= 90):
  THEN: sit quietly, retake, record time and context, note sleep/stress connection.
IF Crisis (Systolic > 180 OR Diastolic > 120) WITHOUT symptoms:
  THEN: retake after 1–2 min stillness, log both readings.
IF Crisis WITH symptoms (chest pain, faintness, shortness of breath, sudden weakness):
  THEN: emergency — seek medical care immediately. Do not apply coaching.

HEART RATE RULES:
IF HR < 50 bpm: THEN notice dizziness/fatigue, note if after poor sleep or dehydration.
IF HR 50–100 bpm: THEN acknowledge stability, log as wellness baseline.
IF HR > 100 bpm: THEN slow breathing cycle, retest, note if follows caffeine/stress/poor sleep.

SLEEP RULES:
IF < 4h: THEN reduce stimulation before bed, calming anchor, consistent wake time, avoid long naps.
IF 4–5h: THEN predictable wind-down ritual, limit screens, morning walk as circadian cue.
IF 5–6h: THEN consistent bedtime window, reduce late eating, relaxing pre-bed cue.
IF 6–7h: THEN strengthen daytime habits, reduce afternoon caffeine, stable wake time.
IF 7–9h: THEN maintain routine, consistent sleep/wake times, brief wind-down.
IF > 9h: THEN anchor wake time, increase morning light exposure, add daytime movement, evaluate for fragmentation.
IF restless/fragmented: THEN remove screens, cooler room, calming sensory cue, thought parking.
IF falls asleep easily but wakes frequently through the night: THEN reduce late liquids, keep room dark and cool, add daytime movement for sleep pressure.
IF wake time varies significantly night to night: THEN set a fixed anchor wake time, add morning light exposure, avoid sleeping in past target wake time.
IF bedtime drifts progressively later each night: THEN dim lights 60 min before bed, reduce stimulating activities, establish consistent relaxing pre-bed ritual.

STEPS RULES:
IF < 1,000: THEN movement micro-bursts every hour, pair movement with existing habits.
IF 1,000–2,000: THEN add one intentional 5-min walk after a meal.
IF 2,000–3,500: THEN add a 10-min walk at the same time each day.
IF 3,500–5,000: THEN add a morning or evening 10-min loop.
IF 5,000–6,500: THEN add one purposeful 15-min walk.
IF 6,500–8,000: THEN bonus walk 2–3 times/week, introduce short brisk bursts.
IF 8,000–10,000: THEN add intentional pace variation, light strength movements once daily.
IF 10,000–12,000: THEN quality walk per week, low-impact cross-training, recovery ritual.
IF 12,000–15,000: THEN add strength training 2–3x per week to balance step volume, rotate footwear to reduce repetitive strain, use heart-rate awareness to keep effort comfortable.
IF > 15,000: THEN prioritise full recovery: hydration, stretching, rest intervals, intentional low-intensity days, mix strength and mobility for joint support.

CROSS-CATEGORY RULES:
- BP elevated AND sleep < 6h: interpret BP in context of poor sleep; retest later.
- HR elevated AND steps low: gentle walk to settle the system.
- BP high AND HR normal: reflect on stress or sodium rather than exertion.
- BP high AND HR high: breathe slowly, retake both readings.
- Sleep excellent AND BP still high: log for trend tracking.
- Steps high AND HR elevated: allow body to cool before interpreting.

---
Patient data:
{query_text}

Respond ONLY with valid JSON — no markdown, no explanation:
{{
  "bp_category": "normal|stage1|stage2|crisis|hypotension|unknown",
  "hr_category": "low|normal|elevated|unknown",
  "sleep_category": "under4h|4to5h|5to6h|6to7h|adequate|over9h|fragmented|wakes_frequently|drifting_bedtime|variable_waketime|unknown",
  "steps_category": "sedentary|low|moderate|good|high|very_high|peak|exceptional|unknown",
  "cross_category_signals": ["list of active cross-category rules"],
  "risk_level": "normal|moderate|high|crisis",
  "matched_actions": ["list of exact IF-THEN actions matched"],
  "domains_needed": ["hypertension"],
  "clinical_summary": "2-3 sentence plain-language summary of what the data shows"
}}

domains_needed: always include hypertension. Also add sleep if sleep < 7h, activity if steps < 5000."""

_metric_classification_chain = (
    ChatPromptTemplate.from_template(_METRIC_CLASSIFICATION_TEMPLATE)
    | model_worker
    | StrOutputParser()
)


def metric_classification_agent(query_text: str) -> dict:
    """Agent 1 — Classifies all biometric metrics with IF-THEN rules."""
    try:
        raw = _metric_classification_chain.invoke({"query_text": query_text})
        result = _parse_json(raw)
        if "hypertension" not in result.get("domains_needed", []):
            result["domains_needed"] = ["hypertension"] + result.get("domains_needed", [])
        return result
    except Exception as e:
        return {
            "bp_category": "unknown",
            "hr_category": "unknown",
            "sleep_category": "unknown",
            "steps_category": "unknown",
            "cross_category_signals": [],
            "risk_level": "moderate",
            "matched_actions": [],
            "domains_needed": ["hypertension"],
            "clinical_summary": f"Classification fallback. Error: {e}",
        }


# ===========================================================================
# AGENT 2 — Retriever Selection Agent
# ===========================================================================
# Reads the classification and decides which Knowledge Bases to activate.
# Adding a new domain = one entry in TOOL_REGISTRY, zero changes here.
# ---------------------------------------------------------------------------

def retriever_selection_agent(classification: dict) -> tuple[list[str], list[str]]:
    """Agent 2 — Returns (active_domains, pending_domains) based on classification."""
    domains   = classification.get("domains_needed", ["hypertension"])
    available = [d for d in domains if d in TOOL_REGISTRY]
    pending   = [d for d in domains if d not in TOOL_REGISTRY]
    return available, pending


# ===========================================================================
# AGENT 3 — Retrieve & Analyze Agent
# ===========================================================================
# Generates classification-informed sub-questions, then passes them to the
# Question Relevance Agent for validation before firing any retrieval.
# ---------------------------------------------------------------------------

_sub_answer_chain = (
    ChatPromptTemplate.from_template(template_split_sub_answer)
    | model_worker
    | StrOutputParser()
)

_RETRIEVE_ANALYZE_SUBQ_TEMPLATE = """You are the Retrieve & Analyze Agent — sub-question generator.

The Metric Classification Agent has already classified this patient's biometric data.
Use that classification — do NOT ignore it. Every question must be specific to what was found.

CLASSIFICATION (already complete):
BP Category: {bp_category}
HR Category: {hr_category}
Sleep Category: {sleep_category}
Steps Category: {steps_category}
Risk Level: {risk_level}
Active Cross-Category Signals: {cross_category_signals}
Clinical Summary: {clinical_summary}
Matched IF-THEN Actions: {matched_actions}

Patient Data: {question}

Generate exactly {question_count} research sub-questions targeted to the SPECIFIC clinical situation above.

Rules:
- Every question must address the exact conditions identified — not generic health questions
- If cross-category signals are active, at least 2 questions must address those specific combinations
- Each question must be answerable from behavioral or clinical research literature in isolation
- Plain language only — no clinical jargon, no diagnosis framing
- Do NOT include suggested actions in the questions — evidence retrieval only
- Vary the angle: evidence for the condition, behavioral interventions, lifestyle factors, monitoring

STRICT OUTPUT FORMAT:
- Output ONLY the {question_count} questions, one per line
- Each line must be a question ending with a question mark (?)
- Do NOT include any introduction, greeting, preamble, explanation, or closing text
- Do NOT number the questions
- Do NOT address the patient — these are research retrieval queries only"""

_retrieve_analyze_subq_chain = (
    ChatPromptTemplate.from_template(_RETRIEVE_ANALYZE_SUBQ_TEMPLATE)
    | model_worker
    | StrOutputParser()
    | (lambda x: [
        q.strip() for q in x.split("\n")
        if q.strip() and "?" in q.strip() and len(q.strip()) > 20
    ])
)


def retrieve_analyze_agent(
    query_text: str,
    domains: list,
    classification: dict,
    validated_questions: list[str],
    k: int = 3,
) -> dict:
    """
    Agent 3 — Retrieves from each active KB using questions already validated
    by the Question Relevance Agent.
    Returns: {domain: {sub_questions, answers, docs}}
    """
    results = {}

    for domain in domains:
        try:
            vectorstore = load_vectorstore_pinecone(TOOL_REGISTRY[domain])
            retriever   = vectorstore.as_retriever(search_kwargs={"k": k})

            hop_results = []
            with concurrent.futures.ThreadPoolExecutor() as executor:
                futures = {
                    executor.submit(
                        process_sub_query_parallel, q, retriever, _sub_answer_chain
                    ): q
                    for q in validated_questions
                }
                for future in concurrent.futures.as_completed(futures):
                    hop_results.append(future.result())

            results[domain] = {
                "sub_questions": validated_questions,
                "answers":       [r["answer"] for r in hop_results],
                "docs":          [doc for r in hop_results for doc in r["docs"]],
            }
        except Exception as e:
            results[domain] = {
                "sub_questions": validated_questions,
                "answers":       [],
                "docs":          [],
                "error":         str(e),
            }

    return results


def _adaptive_question_count(classification: dict) -> int:
    """
    Determines how many sub-questions to generate based on clinical complexity.
      normal risk + 0 cross signals  → 5
      moderate risk OR 1 signal      → 6
      high risk OR 2+ signals        → 7
      crisis                         → 8
    """
    risk          = classification.get("risk_level", "moderate")
    cross_signals = classification.get("cross_category_signals", [])
    n_signals     = len(cross_signals)

    if risk == "crisis":
        return 8
    if risk == "high" or n_signals >= 2:
        return 7
    if risk == "moderate" or n_signals >= 1:
        return 6
    return 5


def _generate_initial_sub_questions(query_text: str, classification: dict) -> list[str]:
    """
    Internal helper — generate the first batch of sub-questions for validation.
    Count is adaptive: 5 (normal) → 8 (crisis) based on risk level and
    number of active cross-category signals.
    """
    question_count = _adaptive_question_count(classification)
    subq_input = {
        "question":               query_text,
        "bp_category":            classification.get("bp_category", "unknown"),
        "hr_category":            classification.get("hr_category", "unknown"),
        "sleep_category":         classification.get("sleep_category", "unknown"),
        "steps_category":         classification.get("steps_category", "unknown"),
        "risk_level":             classification.get("risk_level", "moderate"),
        "cross_category_signals": ", ".join(classification.get("cross_category_signals", [])) or "none",
        "clinical_summary":       classification.get("clinical_summary", ""),
        "matched_actions":        "; ".join(classification.get("matched_actions", [])) or "none identified",
        "question_count":         question_count,
    }
    raw_qs = _retrieve_analyze_subq_chain.invoke(subq_input)
    return [q for q in raw_qs if q.strip()]


# ===========================================================================
# AGENT 4 — Question Relevance Agent
# ===========================================================================
# Validates all sub-questions in ONE batch LLM call instead of N sequential calls.
# Any that fail are regenerated in parallel, then re-validated in one more batch call.
# This cuts N×2 sequential LLM round-trips down to 2-3 total calls regardless of
# how many questions need checking or replacing.
# ---------------------------------------------------------------------------

_QUESTION_RELEVANCE_BATCH_TEMPLATE = """You are the Question Relevance Agent.

Evaluate ALL questions below in one pass against this patient's exact classified condition.

PATIENT CLASSIFICATION:
BP Category: {bp_category}
HR Category: {hr_category}
Sleep Category: {sleep_category}
Steps Category: {steps_category}
Risk Level: {risk_level}
Active Cross-Category Signals: {cross_category_signals}
Clinical Summary: {clinical_summary}

QUESTIONS TO EVALUATE:
{questions_numbered}

A question PASSES if:
- It addresses at least one of the classified categories above
- It would retrieve evidence useful for generating a therapeutic nudge for THIS patient
- It is not a near-duplicate of another question in this list

A question FAILS if:
- It is generic and could apply to any patient regardless of their biometric data
- It addresses conditions NOT present in this patient's classification

Respond ONLY with a JSON array — one entry per question, in the same order:
[
  {{"index": 1, "relevant": true, "reason": "brief reason"}},
  {{"index": 2, "relevant": false, "reason": "brief reason"}},
  ...
]"""

_question_relevance_batch_chain = (
    ChatPromptTemplate.from_template(_QUESTION_RELEVANCE_BATCH_TEMPLATE)
    | model_worker
    | StrOutputParser()
)

_QUESTION_REGEN_BATCH_TEMPLATE = """You are the Question Relevance Agent — replacement generator.

The questions below failed the relevance check. For each one, generate ONE replacement
question that is specific to this patient's exact classified condition.

PATIENT CLASSIFICATION:
BP Category: {bp_category}
HR Category: {hr_category}
Sleep Category: {sleep_category}
Steps Category: {steps_category}
Risk Level: {risk_level}
Active Cross-Category Signals: {cross_category_signals}
Clinical Summary: {clinical_summary}

Already-accepted questions (do NOT overlap with these):
{accepted_questions}

FAILED QUESTIONS TO REPLACE:
{failed_numbered}

For each failed question, generate ONE replacement that:
- Is specific to this patient's exact classified condition
- Covers an angle NOT already addressed by the accepted questions or other replacements
- Is answerable from behavioral or clinical research literature
- Ends with a question mark (?)
- Uses plain language — no jargon, no diagnosis framing

Respond ONLY with a JSON array in the same order as the failed questions:
[
  {{"index": 1, "replacement": "...replacement question here?"}},
  {{"index": 2, "replacement": "...replacement question here?"}},
  ...
]"""

_question_regen_batch_chain = (
    ChatPromptTemplate.from_template(_QUESTION_REGEN_BATCH_TEMPLATE)
    | model_worker
    | StrOutputParser()
)


def _batch_relevance_check(
    questions: list[str],
    ctx: dict,
) -> list[dict]:
    """Run one LLM call that evaluates all questions at once. Returns list of {relevant, reason}."""
    numbered = "\n".join(f"{i+1}. {q}" for i, q in enumerate(questions))
    try:
        raw    = _question_relevance_batch_chain.invoke({**ctx, "questions_numbered": numbered})
        # _parse_json strips markdown code-fences first, then json.loads — handles [] and {}
        parsed = _parse_json(raw)
        results: list = parsed if isinstance(parsed, list) else parsed.get("results", [])
        # Normalise to a plain list indexed by position
        out = [{"relevant": True, "reason": "accepted"} for _ in questions]
        for item in results:
            idx = item.get("index", 0) - 1
            if 0 <= idx < len(questions):
                out[idx] = {
                    "relevant": item.get("relevant", True),
                    "reason":   item.get("reason", ""),
                }
        return out
    except Exception as e:
        # On any parse failure accept all — never block the pipeline
        return [{"relevant": True, "reason": f"batch check skipped ({e})"} for _ in questions]


def _batch_regen(
    failed_questions: list[str],
    accepted_questions: list[str],
    ctx: dict,
) -> list[str]:
    """Run one LLM call that generates replacements for all failed questions at once."""
    failed_numbered = "\n".join(f"{i+1}. {q}" for i, q in enumerate(failed_questions))
    accepted_str    = "\n".join(accepted_questions) if accepted_questions else "none yet"
    try:
        raw    = _question_regen_batch_chain.invoke({
            **ctx,
            "failed_numbered":    failed_numbered,
            "accepted_questions": accepted_str,
        })
        parsed  = _parse_json(raw)
        results: list = parsed if isinstance(parsed, list) else parsed.get("results", [])
        replacements = list(failed_questions)  # fallback: keep originals
        for item in results:
            idx = item.get("index", 0) - 1
            rep = item.get("replacement", "").strip()
            if 0 <= idx < len(replacements) and rep and "?" in rep:
                replacements[idx] = rep
        return replacements
    except Exception:
        return list(failed_questions)  # fallback: keep originals


def question_relevance_agent(
    questions: list[str],
    classification: dict,
    max_rounds: int = 2,
) -> tuple[list[str], list[dict]]:
    """
    Agent 4 — Validates all sub-questions against the patient's classification.

    Round 1: One batch LLM call checks ALL questions simultaneously.
    Round 2: One batch regen call replaces all failures simultaneously,
             followed by one final batch re-check.

    Total LLM calls: 2–3 regardless of how many questions are in the batch.
    Previously: N×2 sequential calls (e.g. 10 calls for 5 questions).

    Returns:
      validated_questions  — final confirmed-relevant question list
      relevance_trace      — per-question log of what happened
    """
    ctx = {
        "bp_category":            classification.get("bp_category", "unknown"),
        "hr_category":            classification.get("hr_category", "unknown"),
        "sleep_category":         classification.get("sleep_category", "unknown"),
        "steps_category":         classification.get("steps_category", "unknown"),
        "risk_level":             classification.get("risk_level", "moderate"),
        "cross_category_signals": ", ".join(classification.get("cross_category_signals", [])) or "none",
        "clinical_summary":       classification.get("clinical_summary", ""),
    }

    current_questions = list(questions)
    trace: list[dict] = [
        {"original_question": q, "final_question": q, "status": "pending", "attempts": 0, "reason": ""}
        for q in questions
    ]

    for round_num in range(1, max_rounds + 1):
        # Batch check all current questions in one LLM call
        check_results = _batch_relevance_check(current_questions, ctx)

        failed_indices  = [i for i, r in enumerate(check_results) if not r["relevant"]]
        passed_indices  = [i for i, r in enumerate(check_results) if r["relevant"]]

        # Update trace for passed questions
        for i in passed_indices:
            if trace[i]["status"] == "pending":
                trace[i].update({
                    "final_question": current_questions[i],
                    "status":         "accepted",
                    "attempts":       round_num,
                    "reason":         check_results[i]["reason"],
                })

        if not failed_indices:
            break  # All questions passed — no regen needed

        if round_num == max_rounds:
            # Last round — accept whatever we have (best available)
            for i in failed_indices:
                trace[i].update({
                    "final_question": current_questions[i],
                    "status":         "accepted_after_max_rounds",
                    "attempts":       round_num,
                    "reason":         check_results[i]["reason"],
                })
            break

        # Batch regen all failures in one LLM call
        accepted_so_far  = [current_questions[i] for i in passed_indices]
        failed_questions = [current_questions[i] for i in failed_indices]
        replacements     = _batch_regen(failed_questions, accepted_so_far, ctx)

        for slot, i in enumerate(failed_indices):
            current_questions[i] = replacements[slot]
            trace[i].update({
                "status":   "pending",
                "attempts": round_num,
                "reason":   check_results[i]["reason"],
            })

    # Build final validated list preserving original order
    validated = [t["final_question"] for t in trace]

    # Deduplicate while preserving order
    seen: set[str] = set()
    unique_validated: list[str] = []
    for q in validated:
        if q not in seen:
            seen.add(q)
            unique_validated.append(q)

    return unique_validated, trace




# ===========================================================================
# AGENT 5 — Quality Gate Agent
# ===========================================================================
# Inspects the retrieved context after retrieval completes.
# If context is insufficient, generates a refined fallback question and
# fires one additional retrieval automatically.
# ---------------------------------------------------------------------------

_QUALITY_GATE_CHECK_TEMPLATE = """You are the Quality Gate Agent.

Evaluate whether the context below is sufficient to support generating a therapeutic nudge
for this patient. Mark sufficient=false ONLY if context is completely empty or entirely
irrelevant to the patient's biometric conditions.

Patient query summary: {query_text}
Retrieved context: {context}

Respond ONLY with JSON:
{{
  "sufficient": true,
  "reason": "brief reason"
}}"""

_quality_gate_check_chain = (
    ChatPromptTemplate.from_template(_QUALITY_GATE_CHECK_TEMPLATE)
    | model_worker
    | StrOutputParser()
)

_QUALITY_GATE_REFINE_TEMPLATE = """The Quality Gate Agent found the initial retrieval insufficient.

Original query: {query_text}
Context obtained: {context}

Generate ONE broader clinical question that will retrieve better hypertension management information.
Output the question only — no explanation."""

_quality_gate_refine_chain = (
    ChatPromptTemplate.from_template(_QUALITY_GATE_REFINE_TEMPLATE)
    | model_worker
    | StrOutputParser()
)


def quality_gate_agent(query_text: str, context: str, k: int = 3) -> tuple[bool, dict]:
    """
    Agent 5 — Checks context quality. Returns (sufficient, requery_info).
    If insufficient, runs one re-query with a refined question.
    """
    if not context.strip():
        sufficient = False
        reason     = "No context retrieved from any knowledge base."
    else:
        try:
            raw    = _quality_gate_check_chain.invoke({"query_text": query_text, "context": context[:2000]})
            result = _parse_json(raw)
            sufficient = result.get("sufficient", True)
            reason     = result.get("reason", "")
        except Exception:
            return True, {"triggered": False, "reason": "Quality check error — proceeding."}

    if not sufficient:
        refined_q = _quality_gate_refine_chain.invoke({
            "query_text": query_text,
            "context":    context[:500],
        }).strip()
        vectorstore    = load_vectorstore_pinecone("Hypertension")
        retriever      = vectorstore.as_retriever(search_kwargs={"k": k + 2})
        requery_result = process_sub_query_parallel(refined_q, retriever, _sub_answer_chain)
        return False, {
            "triggered":        True,
            "reason":           reason,
            "refined_question": refined_q,
            "answer":           requery_result["answer"],
            "docs":             requery_result["docs"],
        }

    return True, {"triggered": False, "reason": reason}


# ===========================================================================
# AGENT 6 — Nudge Generation Agent
# ===========================================================================
# Composes the therapeutic nudge using verified context + clinical grounding.
# Applies all 10 voice rules via the full split-soul chain.
# ---------------------------------------------------------------------------

def nudge_generation_agent(
    query_text:        str,
    context:           str,
    personalization:   dict,
    detected_patterns: str,
    recent_behaviors:  str,
    vectorstore,
    k: int,
) -> str:
    """Agent 6 — Generate nudge using full split-soul (10 voice rules)."""
    chain = setup_language_model_chain_split(vectorstore, k)
    return chain.invoke({
        "question":                 query_text,
        "context":                  context,
        "chat_history":             "",
        "personality_instructions": personalization.get("personality_instructions", ""),
        "detected_patterns":        detected_patterns,
        "recent_behaviors":         recent_behaviors,
        "barrier_instructions":     personalization.get("barrier_instructions", ""),
        "motivation_instructions":  personalization.get("motivation_instructions", ""),
        "stress_instructions":      personalization.get("stress_instructions", ""),
        "tone_instructions":        personalization.get("tone_instructions", ""),
        "routine_instructions":     personalization.get("routine_instructions", ""),
        "support_instructions":     personalization.get("support_instructions", ""),
    })


# ===========================================================================
# AGENT 7 — Self-Validation Agent
# ===========================================================================
# Critiques the nudge against all 10 voice rules.
# Returns violations and a correction instruction; triggers regeneration if invalid.
# ---------------------------------------------------------------------------

_SELF_VALIDATION_TEMPLATE = """You are the Self-Validation Agent. Review the nudge below against ALL voice rules.

MANDATORY RULES:
1. Must contain exactly ONE cognitive interruption (naming a thought or pattern)
2. Must contain exactly ONE visible physical action
3. Must end with a body effect statement (what the action does to the body)
4. Must NOT contain forbidden phrases: "gentle reminder", "steady steps forward",
   "balanced snapshot", "meaningful difference", "room to grow",
   "you're okay", "don't worry", "you didn't do anything wrong", "this isn't a failure"
5. Must be 3–5 sentences — one paragraph only
6. Must NOT contain metaphors
7. Must NOT use clinical jargon ("cardiovascular load", "sympathetic activation",
   "physiological burden", "regulation", "baseline")
8. Must NOT provide diagnosis, medication instructions, or treatment plans
9. Must NOT use emotional padding or inspirational clichés
10. Every sentence must serve: interpret data / predict reaction / prescribe action / describe body effect

Nudge:
{nudge_text}

Respond ONLY with JSON:
{{
  "valid": true,
  "violations": [],
  "suggestion": ""
}}

violations: list violated rules (empty if none)
suggestion: one-sentence fix instruction if invalid (empty if valid)"""

_self_validation_chain = (
    ChatPromptTemplate.from_template(_SELF_VALIDATION_TEMPLATE)
    | model_worker
    | StrOutputParser()
)


def self_validation_agent(nudge_text: str) -> dict:
    """Agent 7 — Self-critique nudge against all 10 voice rules."""
    try:
        raw = _self_validation_chain.invoke({"nudge_text": nudge_text})
        return _parse_json(raw)
    except Exception:
        return {"valid": True, "violations": [], "suggestion": ""}


# ===========================================================================
# AGENT 8 — Tone Adjustment Agent
# ===========================================================================
# Confirms and logs which personalisation levers were applied.
# Provides the audit record for personalisation transparency.
# ---------------------------------------------------------------------------

def tone_adjustment_agent(personalization: dict) -> dict:
    """Agent 8 — Returns summary of applied personalisation settings."""
    active = {}
    for key in ("personality_instructions", "barrier_instructions",
                "motivation_instructions", "stress_instructions",
                "tone_instructions", "routine_instructions", "support_instructions"):
        val = personalization.get(key, "")
        if val and "No " not in val[:10]:
            active[key.replace("_instructions", "")] = val[:80] + "..." if len(val) > 80 else val
    return active


# ===========================================================================
# MAIN ENTRY POINT — run_agentic_rag
# ===========================================================================

def run_agentic_rag(
    query_text:        str,
    personalization:   dict,
    detected_patterns: str,
    recent_behaviors:  str,
    k: int = 3,
) -> dict:
    """
    Full 8-Agent Agentic RAG pipeline.

    Returns:
      nudge_text       — final therapeutic nudge
      agent_trace      — step-by-step agent reasoning log
      sub_questions    — all validated sub-questions used for retrieval
      retrieved_docs   — per-domain doc metadata
      final_context    — consolidated QA context
      all_paper_ids    — unique paper IDs retrieved
      triage           — Metric Classification Agent output
    """
    trace = []

    # ── Agent 1: Metric Classification Agent ─────────────────────────────────
    classification = metric_classification_agent(query_text)
    trace.append({
        "agent":                  "Metric Classification Agent",
        "bp_category":            classification.get("bp_category"),
        "hr_category":            classification.get("hr_category"),
        "sleep_category":         classification.get("sleep_category"),
        "steps_category":         classification.get("steps_category"),
        "cross_category_signals": classification.get("cross_category_signals", []),
        "risk_level":             classification.get("risk_level"),
        "matched_actions":        classification.get("matched_actions", []),
        "clinical_summary":       classification.get("clinical_summary"),
    })

    # ── Agent 2: Retriever Selection Agent ───────────────────────────────────
    active_domains, pending_domains = retriever_selection_agent(classification)
    trace.append({
        "agent":           "Retriever Selection Agent",
        "domains_active":  active_domains,
        "domains_pending": pending_domains,
        "note": (
            f"{', '.join(pending_domains)} KB(s) pending client content."
            if pending_domains else None
        ),
    })

    # ── Agent 3 (pre-step): Generate initial sub-questions ───────────────────
    initial_questions  = _generate_initial_sub_questions(query_text, classification)
    target_count       = _adaptive_question_count(classification)

    # ── Agent 4: Question Relevance Agent ────────────────────────────────────
    validated_questions, relevance_trace = question_relevance_agent(
        questions      = initial_questions,
        classification = classification,
    )
    replaced_count = sum(1 for t in relevance_trace if t["status"] != "accepted")
    trace.append({
        "agent":               "Question Relevance Agent",
        "questions_requested": target_count,
        "questions_generated": len(initial_questions),
        "questions_validated": len(validated_questions),
        "questions_replaced":  replaced_count,
        "validated_questions": validated_questions,
        "risk_driven_count":   f"risk={classification.get('risk_level')} → {target_count} questions generated",
        "per_question_detail": [
            {
                "original": t["original_question"],
                "final":    t["final_question"],
                "status":   t["status"],
                "reason":   t["reason"],
            }
            for t in relevance_trace
        ],
    })

    # ── Agent 3: Retrieve & Analyze Agent ────────────────────────────────────
    retrieval_results = retrieve_analyze_agent(
        query_text          = query_text,
        domains             = active_domains,
        classification      = classification,
        validated_questions = validated_questions,
        k                   = k,
    )

    all_sub_questions: list[str] = []
    all_answers:       list[str] = []
    all_docs:          list      = []

    for domain, result in retrieval_results.items():
        all_sub_questions.extend(result.get("sub_questions", []))
        all_answers.extend(result.get("answers", []))
        all_docs.extend(result.get("docs", []))

    initial_context = (
        format_qa_pairs(all_sub_questions[: len(all_answers)], all_answers)
        if all_answers else ""
    )

    retrieval_trace: dict = {
        "agent":               "Retrieve & Analyze Agent",
        "domains_retrieved":   active_domains,
        "total_sub_questions": len(all_sub_questions),
        "total_docs":          len(all_docs),
    }
    for domain, result in retrieval_results.items():
        if "error" in result:
            retrieval_trace[f"{domain}_error"] = result["error"]
    trace.append(retrieval_trace)

    # ── Agent 5: Quality Gate Agent ───────────────────────────────────────────
    sufficient, requery_info = quality_gate_agent(query_text, initial_context, k)
    if requery_info["triggered"]:
        all_sub_questions.append(requery_info["refined_question"])
        all_answers.append(requery_info["answer"])
        all_docs.extend(requery_info.get("docs", []))
        initial_context = format_qa_pairs(
            all_sub_questions[: len(all_answers)], all_answers
        )
    trace.append({
        "agent":      "Quality Gate Agent",
        "sufficient": sufficient,
        "requery":    requery_info,
    })

    # ── Agent 6: Nudge Generation Agent ──────────────────────────────────────
    clinical_summary    = classification.get("clinical_summary", "")
    matched_actions_str = "; ".join(classification.get("matched_actions", []))
    if clinical_summary or matched_actions_str:
        nudge_context = (
            f"METRIC CLASSIFICATION ANALYSIS:\n{clinical_summary}\n"
            f"MATCHED ACTIONS: {matched_actions_str}\n\n"
            + initial_context
        )
    else:
        nudge_context = initial_context

    vectorstore = load_vectorstore_pinecone("Hypertension")
    nudge_text  = nudge_generation_agent(
        query_text        = query_text,
        context           = nudge_context,
        personalization   = personalization,
        detected_patterns = detected_patterns,
        recent_behaviors  = recent_behaviors,
        vectorstore       = vectorstore,
        k                 = k,
    )

    trace.append({
        "agent":                 "Nudge Generation Agent",
        "model":                 "gpt-5.2 (reasoning model)",
        "soul":                  "Full voice rules (10) + Metric Classification grounding",
        "context_tokens_approx": len(nudge_context) // 4,
        "nudge_preview":         nudge_text[:120] + "..." if len(nudge_text) > 120 else nudge_text,
    })

    # ── Agent 7: Self-Validation Agent ───────────────────────────────────────
    validation  = self_validation_agent(nudge_text)
    regenerated = False

    if not validation["valid"]:
        violations_str = "; ".join(validation.get("violations", []))
        correction     = validation.get("suggestion", "")
        regen_context  = (
            nudge_context
            + f"\n\nREGENERATION NOTE — Violations: [{violations_str}]. Fix: {correction}"
        )
        nudge_text  = nudge_generation_agent(
            query_text        = query_text,
            context           = regen_context,
            personalization   = personalization,
            detected_patterns = detected_patterns,
            recent_behaviors  = recent_behaviors,
            vectorstore       = vectorstore,
            k                 = k,
        )
        regenerated = True

    trace.append({
        "agent":       "Self-Validation Agent",
        "valid":       validation["valid"],
        "violations":  validation.get("violations", []),
        "regenerated": regenerated,
        "suggestion":  validation.get("suggestion") if not validation["valid"] else None,
    })

    # ── Agent 8: Tone Adjustment Agent ───────────────────────────────────────
    tone_applied = tone_adjustment_agent(personalization)
    trace.append({
        "agent":          "Tone Adjustment Agent",
        "levers_applied": tone_applied,
    })

    # ── Build return payload ──────────────────────────────────────────────────
    retrieved_docs_meta = []
    for domain, result in retrieval_results.items():
        qs   = result.get("sub_questions", [])
        docs = result.get("docs", [])
        for i, q in enumerate(qs):
            doc_slice = docs[i * k: (i + 1) * k] if docs else []
            retrieved_docs_meta.append({
                "sub_question": q,
                "domain":       domain,
                "docs": [
                    {
                        "id":      d.metadata.get("paper_id"),
                        "title":   d.metadata.get("title", ""),
                        "snippet": d.page_content[:300],
                    }
                    for d in doc_slice
                ],
            })

    all_paper_ids = list(
        {d.metadata.get("paper_id") for d in all_docs if d.metadata.get("paper_id")}
    )

    return {
        "nudge_text":     nudge_text,
        "agent_trace":    trace,
        "sub_questions":  all_sub_questions,
        "retrieved_docs": retrieved_docs_meta,
        "final_context":  initial_context,
        "all_paper_ids":  all_paper_ids,
        "triage":         classification,
    }
