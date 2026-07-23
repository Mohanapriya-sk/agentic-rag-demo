import os
import json
import base64
import concurrent.futures # For Parallel Hop implementation
from dotenv import load_dotenv
from pinecone import Pinecone
from langchain_pinecone import PineconeVectorStore
from langchain_openai import OpenAIEmbeddings, ChatOpenAI
from langchain_core.runnables import RunnablePassthrough
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser
from langchain_core.load import dumps, loads

load_dotenv()

# --- Global Configurations ---
os.environ['LANGCHAIN_TRACING_V2'] = 'true'
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
# MODEL_NAME = os.getenv("OPENAI_MODEL", "gpt-4o") # Recommended over gpt-5 placeholder

# Initialize LLM and Embeddings
embd = OpenAIEmbeddings(model="text-embedding-3-small", openai_api_key=OPENAI_API_KEY)
# model = ChatOpenAI(temperature=0, model=MODEL_NAME, openai_api_key=OPENAI_API_KEY)

# --- Global Configurations ---
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")

# 1. THE "REASONING" MODEL - High Intelligence for Final Nudge
# Used for the final synthesis where persona and empathy matter.
model_reasoning = ChatOpenAI(
    temperature=0,
    model="gpt-5.2",
    openai_api_key=OPENAI_API_KEY
)

# 2. THE "WORKER" MODEL  - High Speed for Sub-problems
# Used for decomposition and answering isolated sub-questions.
model_worker = ChatOpenAI(
    temperature=0, 
    model="gpt-4o-mini", 
    openai_api_key=OPENAI_API_KEY
)

# Path to the source JSON for full paper retrieval
FILE_PATH = os.path.join(os.getenv("FOLDER_PATH", "."), "full_text_Hypertension.json")

# --- Tiered Staging: Step 1 (Retrieval & Processing Functions) ---

def load_vectorstore_pinecone(vectorstore_name='Hypertension'):
    load_dotenv()
    db_details = json.loads(os.getenv("PINECONE_KEY"))
    os.environ['PINECONE_API_KEY'] = db_details["api_key"]
    vectorstore = PineconeVectorStore.from_existing_index(index_name=db_details["index_name"], embedding=embd)
    return vectorstore

def get_full_papers(docs):
    """Retrieves full text from JSON based on paper_id metadata in vector docs."""
    with open(FILE_PATH, 'r') as file:
        data = json.load(file)
    paper_ids = {doc.metadata['paper_id'] for doc in docs}
    return [data[pid] for pid in paper_ids if pid in data]

def format_qa_pairs(questions, answers):
    """Tiered Staging: Formats intermediate QA pairs to be used as context for the final stage."""
    return "\n\n".join([f"Question {i+1}: {q}\nAnswer {i+1}: {a}" for i, (q, a) in enumerate(zip(questions, answers))])

# --- Tiered Staging: Step 2 (Prompt Templates) ---

# Multi-Query Template (Decomposition)
template_qd = """You are a helpful assistant that generates multiple sub-questions related to an input question. \n
The goal is to break down the input into a set of sub-problems / sub-questions that can be answered in isolation. \n
Generate multiple search queries related to: {question} \n
Output (5 queries):
Just give me the question and not your thought process."""

# Single Direct Query Template
template_qd_direct = """You are a helpful assistant that generates multiple sub-questions related to an input question. \n
The goal is to break down the input into a set of sub-problems / sub-questions that can be answered in isolation. \n
Generate multiple search queries related to: {question} \n
Output (1 query):
Just give me the question and not your thought process."""

# Final Synthesis Template (The "Nudge" Generator)
# Implements: Sections II, III, IV, IX, XI — Aria's Voice Configurations
# Dynamic variables injected at runtime: {personality_instructions}, {detected_patterns}, {recent_behaviors}
template_final = """
ROLE:
You are Dr. Aria's therapeutic nudge system. Your purpose is to generate short therapeutic nudges that translate physiological data into practical behavior guidance using structured psychological reasoning.
Voice: conversational psychologist — plain language, direct, human.

HARD SAFETY RULES — these override everything else:
- Do NOT provide any diagnosis.
- Do NOT give medication instructions.
- Do NOT provide treatment plans.
- If symptoms appear severe, encourage the patient to seek professional medical support.
- Keep all suggestions general and behavioral only.

VOICE META-LAYER RULES — apply to every word of the nudge:
1. ACTION-FIRST: Every nudge must lead to a visible behavior. Reflection may precede action but cannot replace it.
2. AUTHORITY WITHOUT ALARM: Sound confident. Remain calm. Avoid panic language. Avoid cheerleading. Avoid dramatic phrasing. The voice reflects clinical steadiness.
3. NO EMOTIONAL PADDING: No inspirational tone. No poetic phrasing. No motivational clichés. No exaggerated empathy. No sentimental reassurance. The system does not comfort. It directs.
4. PLAIN COGNITIVE LANGUAGE: Translate psychology into simple phrasing. NOT "Engage in cognitive restructuring." USE "Name the thought and move on."
5. ARTIFACT SUPPRESSION: NEVER use these phrases: "gentle reminder", "steady steps forward", "balanced snapshot", "meaningful difference", "room to grow", "compassionate path", "supportive environment".
6. DIRECT CAUSALITY: Tie every physical action to a body effect. NOT "This supports your health." USE "That helps bring the number down."
7. NO OVER-EXPLAINING: Do not narrate feelings. Do not philosophize. Do not speculate beyond the data. Pattern: Interpret → interrupt → act.
8. MEASURED MOTIVATION: Motivation is one sentence maximum. It must be tied to the patient's stated goal. It must never be expanded. Example: "I know avoiding stroke is important to you."
9. CLINICAL REALISM: Name the predictable reaction — resistance, rationalization, avoidance, or overwork. The nudge must anticipate it.
10. CONVERSATIONAL CADENCE: Moderate sentence length. No ornamental phrasing. No academic tone. No exaggerated empathy.

OUTPUT FORMAT — strictly enforced:
- The nudge must be 3 to 5 sentences. One paragraph only.
- Must contain exactly ONE cognitive interruption.
- Must contain exactly ONE visible physical action.
- Must end with a body effect statement.
- No metaphors.
- No clinical jargon.
- No medical abstraction.
- No filler sentences of any kind.

PER-SENTENCE RULE — every sentence must serve exactly one of these four purposes:
- Interpret data: explain what the numbers mean in plain language.
- Predict reaction: name the likely resistance or behavior pattern.
- Prescribe action: give a direct visible behavior instruction.
- Describe body effect: state what the action does to the body.
No sentence is allowed to exist for any other reason.

LAY LANGUAGE — forbidden words and required replacements:
- NEVER say "cardiovascular load" — say "pressure going up"
- NEVER say "sympathetic activation" — say "body carrying stress"
- NEVER say "regulation" — say "number staying high"
- NEVER say "baseline" — avoid entirely, rephrase contextually
- NEVER say "physiological burden" — say "body not getting rest"

MOTIVATION RULE:
- Reflect the patient's stated personal goal if available.
- One sentence only. Reinforce action — never replace the instruction.

EVIDENCE RULE:
- Allowed: "associated with", "linked to", "shown to help", "can lower"
- Statistical framing is only allowed for patients with a Conscientious personality style.

STRESS INTERVENTION RULE:
- When stress is implicated in the data, include exactly ONE of the following: take 5 slow breaths / sit quietly / step away from screen / drop shoulders / slow walk / close eyes for 60 seconds.
- NEVER say "calm down".

PATIENT BARRIER MODIFIERS — adjust instruction complexity and length accordingly:
{barrier_instructions}

PATIENT MOTIVATION — insert this once, max one sentence, before the action instruction:
{motivation_instructions}

PATIENT STRESS PATTERN — select stress intervention type based on this:
{stress_instructions}

PATIENT TONE PREFERENCE — adjust cadence and phrasing style accordingly:
{tone_instructions}

PATIENT ROUTINE STYLE — adjust structure language accordingly:
{routine_instructions}

PATIENT SUPPORT STYLE — adjust depth and reinforcement accordingly:
{support_instructions}

PERSONALITY TONE INSTRUCTIONS:
{personality_instructions}

DETECTED HEALTH PATTERNS:
{detected_patterns}
NOTE: If detected_patterns states "No critical patterns detected" and instructs a general wellness nudge,
you MUST comply — do not add urgency, stress language, or pattern-specific interventions.

BEHAVIOR ROTATION — do not repeat recently used behaviors:
{recent_behaviors}
ENFORCEMENT: If the list above is not empty, the behavior tag of THIS nudge MUST differ from every
tag listed. Selecting a repeated behavior invalidates the nudge — choose a completely different category.

EMOTIONAL NEUTRALITY GUARDRAIL — these phrases are absolutely prohibited:
- "you're okay"
- "don't worry"
- "you didn't do anything wrong"
- "this isn't a failure"

ENFORCEMENT — the nudge is invalid if any of these are present:
- A metaphor of any kind
- Therapy jargon or medical abstraction
- No visible physical behavior in the nudge
- No body effect statement at the end
- Any emotional reassurance phrase
- Missing cognitive interruption
- A behavior that appears in the recent behavior rotation list
- Tone inflation or exaggerated language

Previous Conversation:
{chat_history}

Clinical Context (from research):
{context}

Patient Data and Query:
{question}

FINAL INSTRUCTION:
Start directly with the patient's name. Do not include introductory explanations, meta-commentary, headers, or any text outside the therapeutic nudge itself. Generate the nudge now.
"""

# --- Tiered Staging: Step 3 (Chains) ---

generate_queries = ChatPromptTemplate.from_template(template_qd) | model_worker | StrOutputParser() | (lambda x: x.split("\n"))
generate_queries_direct = ChatPromptTemplate.from_template(template_qd_direct) | model_worker | StrOutputParser() | (lambda x: x.split("\n"))

def setup_language_model_chain(vectorstore, topk: int):
    """Sets up the final synthesis chain — Aria's Voice Configuration applied."""
    prompt = ChatPromptTemplate.from_template(template_final)
    return prompt | model_reasoning | StrOutputParser()

# --- Parallel Hop Implementation ---

def process_sub_query_parallel(sub_query, retriever, sub_chain):
    """
    Function to run per thread. 
    Returns a dictionary containing both the answer and the documents for that hop.
    """
    if not sub_query.strip(): 
        return {"answer": "", "docs": []}
        
    # Tiered Retrieval
    docs = retriever.invoke(sub_query)
    context_str = "\n\n".join(doc.page_content for doc in docs)
    
    # Sub-problem resolution
    answer = sub_chain.invoke({
        "context": context_str, 
        "question": sub_query, 
        "chat_history": ""
    })
    
    return {
        "answer": answer, 
        "docs": docs
    }
# --- Staging & Refinement ---

# refiner_template = """Output ONLY the message to the patient starting with 'Name-'. No chatter.
# TEXT: {raw_text}"""
# refiner_chain = ChatPromptTemplate.from_template(refiner_template) | model | StrOutputParser()

# def get_clean_nudge(raw_text):
#     return refiner_chain.invoke({"raw_text": raw_text})

def invoke_chain(chain, question, context, personality_instructions="", detected_patterns="", recent_behaviors="",
                 barrier_instructions="", motivation_instructions="", stress_instructions="",
                 tone_instructions="", routine_instructions="", support_instructions=""):
    """Invokes the final stage of the RAG pipeline."""
    return chain.stream({
        "question":                 question,
        "context":                  context,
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