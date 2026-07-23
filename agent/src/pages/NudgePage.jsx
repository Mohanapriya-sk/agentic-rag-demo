import {
  useCallback,
  useEffect,
  useState,
} from 'react';

import axios from 'axios';

import TopBar from '../components/TopBar';
import { BACKEND_API } from '../config';

const NUDGE_API = BACKEND_API;

const timeOptions = [
  { label: "Last 24 hours", value: 1 },
];

const VERSIONS = [
  { value: "original",              label: "1 - Original" },
  { value: "aria",                  label: "2 - Aria's Soul" },
  { value: "rex",                  label: "3 - Rex's Soul" },
  { value: "aria_rex",             label: "4 - Aria & Rex (Final Prompt)" },
  { value: "all_prompts_aria_rex", label: "5 - Aria & Rex (All Prompts)" },
  { value: "aria_rex_split",       label: "6 - Aria & Rex (Prompt-Specific Split)" },
  { value: "agentic",               label: "7 - Agentic RAG" },
];

const VERSION_TOOLTIPS = {
  agentic: {
    title: "Agentic RAG — 5-Step Agent Loop",
    steps: [
      "Step 1 — Triage: LLM selects relevant health domains (BP/sleep/activity)",
      "Step 2 — Selective Retrieval: Only retrieves from needed knowledge bases",
      "Step 3 — Quality Check: Evaluates context sufficiency; re-queries if needed",
      "Step 4 — Synthesis: Aria's voice generates the nudge",
      "Step 5 — Validation: Self-critique against Aria's rules; regenerates if invalid",
    ],
    note: "Dynamic decision-making at every step. Agent Trace tab shows full reasoning.",
  },
  original: {
    title: "Standard RAG Pipeline",
    steps: [
      "Step 1 — Sub-questions generated from patient query",
      "Step 2 — Parallel retrieval + contextual sub-answer synthesis",
      "Step 3 — Final nudge synthesized from retrieved docs + sub-answers",
    ],
    note: "No soul injection. Pure retrieval-augmented generation.",
  },
  aria: {
    title: "Aria’s Voice Meta-Layer",
    steps: [
      "Step 1 & 2 — Standard RAG pipeline",
      "Step 3 — 10 Aria voice rules enforced at synthesis:",
      "· Action-first  · Authority without alarm  · No emotional padding",
      "· Plain cognitive language  · Direct causality  · Behavior rotation",
    ],
    note: "Tone: clinical steadiness. Escalation protocol active.",
  },
  rex: {
    title: "Rex’s IF-THEN Rule Engine",
    steps: [
      "Step 3 — Rex’s clinical rule engine applied:",
      "· BP: Hypo / Normal / Stage 1 / Stage 2 / Crisis",
      "· HR ranges  · Sleep patterns (duration + quality + timing)",
      "· Step tiers  · Cross-category logic (BP + sleep, HR + steps)",
    ],
    note: "Rule-driven nudge. No Aria voice layer applied.",
  },
  aria_rex: {
    title: "Combined Soul — Final Prompt Only",
    steps: [
      "Step 1 & 2 — Standard pipeline (no soul injection)",
      "Step 3 — Single combined template:",
      "· Rex’s IF-THEN rules determine what to suggest",
      "· Aria’s voice layer determines how to phrase it",
    ],
    note: "Soul injected once at synthesis. Efficient and clinically precise.",
  },
  all_prompts_aria_rex: {
    title: "Combined Soul — All Prompts",
    steps: [
      "Step 1 — Sub-questions shaped by Rex reasoning + Aria philosophy",
      "Step 2 — Sub-answers use IF-THEN logic + plain language framing",
      "Step 3 — Full combined Aria & Rex final synthesis",
    ],
    note: "Soul applied across all 3 pipeline steps for deepest coherence.",
  },
  aria_rex_split: {
    title: "Prompt-Specific Split Soul",
    steps: [
      "Step 1 — Rex classification + Aria philosophy (no format rules)",
      "Step 2 — Full Rex IF-THEN depth + Aria light framing (no length cap)",
      "Step 3 — Full Aria soul (template_final) + Rex moderate grounding",
    ],
    note: "Stage-appropriate soul per step. Highest clinical precision.",
  },
};

const versionColors = {
  original:              { bg: "#f8fafc", border: "#94a3b8", active: "#64748b" },
  aria:                  { bg: "#eff6ff", border: "#3b82f6", active: "#1d4ed8" },
  rex:                   { bg: "#f0fdf4", border: "#22c55e", active: "#15803d" },
  aria_rex:             { bg: "#fdf4ff", border: "#a855f7", active: "#7e22ce" },
  all_prompts_aria_rex: { bg: "#fff7ed", border: "#f97316", active: "#c2410c" },
  aria_rex_split:       { bg: "#ecfeff", border: "#06b6d4", active: "#0e7490" },
  agentic:               { bg: "#fffbeb", border: "#f59e0b", active: "#b45309" },
};

const isRealAgent = (id) => id && !String(id).startsWith("test:");

export default function NudgePage({ submitEndpoint = "/nudge/submit" }) {
  const [agents, setAgents] = useState([]);
  const [selectedAgent, setSelectedAgent] = useState("");
  const [staticQueryId, setStaticQueryId] = useState("");
  const [queryText, setQueryText] = useState("");
  const [days, setDays] = useState(1);
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyPage,    setHistoryPage]    = useState(1);
  const [historyTotal,   setHistoryTotal]   = useState({ total: 0, pages: 1 });
  const [hoveredVersion, setHoveredVersion] = useState(null);
  const [loading, setLoading] = useState(false);
  const [agentsLoading, setAgentsLoading] = useState(true);
  const [promptLoading, setPromptLoading] = useState(false);
  const [nudgeData, setNudgeData] = useState(null);
  const [testAgentData, setTestAgentData] = useState(null);
  const [directNudge, setDirectNudge] = useState(false);
  const [showDetails, setShowDetails] = useState(true);
  const [activeTab, setActiveTab] = useState("nudge");
  const [k, setK] = useState(3);
  // agentDataFormat applies to both test agents and real DB agents
  const [agentDataFormat, setAgentDataFormat] = useState("json");
  const [version, setVersion] = useState("aria");
  const [compareData, setCompareData] = useState(null);
  const [compareLoading, setCompareLoading] = useState(false);
  const [compareData2, setCompareData2] = useState(null);
  const [compareLoading2, setCompareLoading2] = useState(false);
  const [compareData3, setCompareData3] = useState(null);
  const [compareLoading3, setCompareLoading3] = useState(false);

  // Template info panel (only for real DB agents)
  const [templateInfo, setTemplateInfo] = useState(null);
  const [templateInfoOpen, setTemplateInfoOpen] = useState(false);

  // Fetch agents and test agent names
  useEffect(() => {
    const token = localStorage.getItem("token");
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    setAgentsLoading(true);
    Promise.all([
      axios.get(`${NUDGE_API}/agents`, { headers }),
      axios.get(`${NUDGE_API}/test-agents/names`, { headers })
    ])
      .then(([realRes, testRes]) => {
        const realAgents = realRes.data.agents || [];
        const testAgents = testRes.data || [];
        const testAgentOptions = testAgents.map(a => ({ ...a, isTest: true }));
        setAgents([...testAgentOptions, ...realAgents]);
      })
      .catch(err => console.error("Agent load error", err))
      .finally(() => setAgentsLoading(false));
  }, []);

  // Fetch test agent data if selected
  useEffect(() => {
    if (selectedAgent && String(selectedAgent).startsWith("test:")) {
      const token = localStorage.getItem("token");
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      axios.get(`${NUDGE_API}/test-agents/${selectedAgent}`, { headers })
        .then(res => setTestAgentData(res.data))
        .catch(() => setTestAgentData(null));
      setDays(1);
    } else {
      setTestAgentData(null);
    }
  }, [selectedAgent]);

  // Generate prompt automatically when agent/query selection changes
  const generatePrompt = useCallback(() => {
    if (!selectedAgent && !staticQueryId) {
      setQueryText("");
      setTemplateInfo(null);
      return;
    }

    setPromptLoading(true);
    const token = localStorage.getItem("token");
    const headers = token ? { Authorization: `Bearer ${token}` } : {};

    // Test agent — build prompt client-side, format toggle applies here
    if (selectedAgent && String(selectedAgent).startsWith("test:") && testAgentData) {
      const agent = testAgentData;
      const agentName = agent.agent_name?.charAt(0).toUpperCase() + agent.agent_name?.slice(1) || "";

      // --- OLD PROMPT (commented out) ---
      // let prompt = `Produce a short Cognitive Behavioral Therapy Message for a person named ${agentName} ` +
      //   `using their health and persona data from the last ${days} days. ` +
      //   `Focus on actionable, empathetic advice relevant to their blood pressure, steps, sleep, and psychological profile. `;
      // if (agentDataFormat === "json") {
      //   prompt += `Use the agent data provided below in JSON format.\n\nAgent Data:\n${JSON.stringify(agent, null, 2)}`;
      //   prompt += "\n\nPresent the cognitive based therapy message in text paragraph form only\n";
      // } else {
      //   prompt += `Here is the agent data:\n\n`;
      //   prompt += `Name: ${agent.agent_name}\n`;
      //   prompt += `Diagnosed Hypertension: ${agent.clinical_status?.diagnosed_hypertension}\n`;
      //   prompt += `On Medication: ${agent.clinical_status?.on_medication}\n`;
      //   prompt += `Blood Pressure: ${agent.one_day_metrics?.blood_pressure?.map(bp => `${bp.time}: ${bp.value}`).join(", ")}\n`;
      //   prompt += `Heart Rate: ${agent.one_day_metrics?.heart_rate?.map(hr => `${hr.time}: ${hr.bpm} bpm`).join(", ")}\n`;
      //   prompt += `Sleep (Deep/Light/Middle/Total): ${agent.one_day_metrics?.sleep?.deep}, ${agent.one_day_metrics?.sleep?.light}, ${agent.one_day_metrics?.sleep?.middle}, ${agent.one_day_metrics?.sleep?.total}\n`;
      //   prompt += `Steps: ${agent.one_day_metrics?.steps}\n`;
      //   prompt += `Persona Traits: ${Object.entries(agent.persona_traits || {}).map(([k, v]) => `${k}: ${v}`).join(", ")}\n`;
      //   prompt += "\n\nPresent the cognitive based therapy message in text paragraph form only\n";
      // }

      // --- NEW PROFESSIONAL HYPERTENSION-FOCUSED PROMPT ---
      let prompt =
        `You are a licensed clinical psychologist specializing in Cognitive Behavioral Therapy (CBT) for patients with cardiovascular conditions, particularly hypertension. \n` +
        `Your role is to deliver a personalized, clinically grounded CBT message to ${agentName}, a diagnosed hypertension patient who is currently not on medication. \n` +
        `Using the 24-hour health data provided below, analyze the following critical hypertension-relevant factors: \n` +
        `1. Blood pressure trends and variability across the day (sustained elevation, peak spikes, nocturnal patterns)\n` +
        `2. Sleep quality and its direct impact on blood pressure regulation\n` +
        `3. Physical activity (steps) in relation to hypertension management\n` +
        `4. Psychological profile — specifically how the patient's personality traits may be driving or worsening hypertensive risk \n` +
        `Your message must:\n` +
        `- Open with a clinically empathetic acknowledgment of ${agentName}'s specific BP pattern observed in the data\n` +
        `- Apply CBT principles: identify maladaptive thoughts or behaviors contributing to poor BP control, then offer concrete cognitive reframing and behavioral strategies\n` +
        `- Prioritize interventions by clinical urgency (BP control first, then sleep, then activity, then stress/personality factors)\n` +
        `- Be firm but compassionate — this patient is unmedicated with confirmed hypertension, so the tone must convey appropriate urgency without causing panic\n` +
        `- Close with one clear, immediately actionable step ${agentName} can take today \n`;

      if (agentDataFormat === "json") {
        prompt += `Agent Data:\n${JSON.stringify(agent, null, 2)}\n`;
      } else {
        prompt += `Agent Data:\n`;
        prompt += `Name: ${agent.agent_name}\n`;
        prompt += `Diagnosed Hypertension: ${agent.clinical_status?.diagnosed_hypertension}\n`;
        prompt += `On Medication: ${agent.clinical_status?.on_medication}\n`;
        prompt += `Blood Pressure: ${agent.one_day_metrics?.blood_pressure?.map(bp => `${bp.time}: ${bp.value}`).join(", ")}\n`;
        prompt += `Heart Rate: ${agent.one_day_metrics?.heart_rate?.map(hr => `${hr.time}: ${hr.bpm} bpm`).join(", ")}\n`;
        prompt += `Sleep (Deep/Light/Middle/Total): ${agent.one_day_metrics?.sleep?.deep}, ${agent.one_day_metrics?.sleep?.light}, ${agent.one_day_metrics?.sleep?.middle}, ${agent.one_day_metrics?.sleep?.total}\n`;
        prompt += `Steps: ${agent.one_day_metrics?.steps}\n`;
        prompt += `Persona Traits: ${Object.entries(agent.persona_traits || {}).map(([k, v]) => `${k}: ${v}`).join(", ")}\n`;
      }
      prompt += `\nDeliver the CBT message in professional paragraph form only. Do not use bullet points, headers, or clinical jargon that a patient would not understand.`;

      setQueryText(prompt);
      setTemplateInfo(null);
      setPromptLoading(false);
      return;
    }

    // Static test query — format toggle does not apply
    if (staticQueryId) {
      const params = { agent_id: 0, days: 1, static_id: parseInt(staticQueryId) };
      axios.get(`${NUDGE_API}/nudge/test-queries`, { params, headers })
        .then(res => { setQueryText(res.data.query); setTemplateInfo(null); })
        .catch(() => { setQueryText(""); setTemplateInfo(null); })
        .finally(() => setPromptLoading(false));
      return;
    }

    // Real DB agent — use test-queries (supports format param) for the actual query text,
    // and build-query-template separately for the template info panel only
    if (isRealAgent(selectedAgent)) {
      const queryParams = { agent_id: parseInt(selectedAgent), days, format: agentDataFormat };
      Promise.all([
        axios.get(`${NUDGE_API}/nudge/test-queries`, { params: queryParams, headers }),
        axios.post(`${NUDGE_API}/nudge/build-query-template`, { agent_id: parseInt(selectedAgent) }, { headers })
          .catch(() => ({ data: { template_info: null } })),
      ])
        .then(([queryRes, templateRes]) => {
          setQueryText(queryRes.data.query);
          setTemplateInfo(templateRes.data.template_info || null);
        })
        .catch(err => {
          console.error("Query build error", err);
          setQueryText("");
          setTemplateInfo(null);
        })
        .finally(() => setPromptLoading(false));
      return;
    }

    setPromptLoading(false);
  }, [selectedAgent, staticQueryId, days, testAgentData, agentDataFormat]);

  useEffect(() => { generatePrompt(); }, [generatePrompt]);

  // History fetching — callable on demand or on agent change
  const fetchHistory = useCallback((page = 1) => {
    if (!isRealAgent(selectedAgent)) { setHistory([]); return; }
    setHistoryLoading(true);
    const token = localStorage.getItem("token");
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    axios.get(`${NUDGE_API}/nudge/agent/${selectedAgent}/nudges`, { headers, params: { page, limit: 10 } })
      .then(res => {
        setHistory(res.data.items || []);
        setHistoryPage(res.data.page || 1);
        setHistoryTotal({ total: res.data.total || 0, pages: res.data.pages || 1 });
      })
      .catch(() => setHistory([]))
      .finally(() => setHistoryLoading(false));
  }, [selectedAgent]);

  useEffect(() => { fetchHistory(1); }, [fetchHistory]);

  // Submit — version is set and query is sent in one action
  const handleSubmit = async (submitVersion) => {
    if (!queryText) return;
    const ver = submitVersion || version;
    setVersion(ver);
    setLoading(true);
    setNudgeData(null);
    setActiveTab("nudge");
    const token = localStorage.getItem("token");
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    try {
      const agent_id = isRealAgent(selectedAgent) ? parseInt(selectedAgent) : 0;
      const endpoint = ver === "agentic" ? "/nudge/agentic/submit" : submitEndpoint;
      const res = await axios.post(`${NUDGE_API}${endpoint}`, {
        agent_id,
        query_text: queryText,
        direct_nudge: directNudge,
        k,
        version: ver,
      }, { headers });
      if (directNudge && res.data && typeof res.data === 'object') {
        setNudgeData({ nudge_text: res.data.nudge_text });
      } else {
        setNudgeData(res.data);
      }
    } catch (err) {
      setNudgeData({ nudge_text: "Error: " + (err.response?.data?.detail || "Connection failed") });
    }
    setLoading(false);
  };

  const handleCompare = async () => {
    if (!queryText) return;
    setCompareLoading(true);
    setCompareData(null);
    const token = localStorage.getItem("token");
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const agent_id = isRealAgent(selectedAgent) ? parseInt(selectedAgent) : 0;
    try {
      const res = await axios.post(`${NUDGE_API}/nudge/compare`, {
        agent_id, query_text: queryText, direct_nudge: directNudge, k, version: "aria_rex",
      }, { headers });
      setCompareData(res.data);
    } catch (err) {
      setCompareData({ error: "Error: " + (err.response?.data?.detail || "Connection failed") });
    }
    setCompareLoading(false);
  };

  const handleCompare2 = async () => {
    if (!queryText) return;
    setCompareLoading2(true);
    setCompareData2(null);
    const token = localStorage.getItem("token");
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const agent_id = isRealAgent(selectedAgent) ? parseInt(selectedAgent) : 0;
    try {
      const res = await axios.post(`${NUDGE_API}/nudge/compare2`, {
        agent_id, query_text: queryText, direct_nudge: directNudge, k, version: "aria_rex_split",
      }, { headers });
      setCompareData2(res.data);
    } catch (err) {
      setCompareData2({ error: "Error: " + (err.response?.data?.detail || "Connection failed") });
    }
    setCompareLoading2(false);
  };

  const handleCompare3 = async () => {
    if (!queryText) return;
    setCompareLoading3(true);
    setCompareData3(null);
    const token = localStorage.getItem("token");
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const agent_id = isRealAgent(selectedAgent) ? parseInt(selectedAgent) : 0;
    try {
      const res = await axios.post(`${NUDGE_API}/nudge/compare3`, {
        agent_id, query_text: queryText, direct_nudge: directNudge, k, version: "aria_rex_split",
      }, { headers });
      setCompareData3(res.data);
    } catch (err) {
      setCompareData3({ error: "Error: " + (err.response?.data?.detail || "Connection failed") });
    }
    setCompareLoading3(false);
  };

  const colors = {
    primary: "#36c0ff", secondary: "#1b8e8e", accent: "#ef4444",
    bg: "#f8fafc", white: "#ffffff", text: "#1e293b",
    muted: "#64748b", border: "#e2e8f0"
  };

  const tabBtn = (tab) => ({
    padding: "8px 18px", border: "none",
    borderBottom: activeTab === tab ? `3px solid ${colors.primary}` : "3px solid transparent",
    background: "none", fontWeight: activeTab === tab ? 700 : 500,
    color: activeTab === tab ? colors.primary : colors.muted,
    cursor: "pointer", outline: "none", fontSize: "15px",
    marginRight: "10px", transition: "border-bottom 0.2s"
  });

  return (
    <div style={{ backgroundColor: colors.bg, minHeight: "100vh", fontFamily: "'Inter', sans-serif" }}>
      <TopBar />
      <div className="main-content" style={{ maxWidth: "1100px", margin: "0 auto", padding: "40px 20px" }}>

        {/* TOP CONTROLS ROW */}
        <div style={{ marginBottom: "10px", display: "flex", alignItems: "center", gap: "10px", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <label style={{ fontWeight: 600, fontSize: "13px", color: colors.muted }}>Direct Nudge</label>
            <input
              type="checkbox" checked={directNudge}
              onChange={e => {
                setDirectNudge(e.target.checked);
                setNudgeData(null);
                if (e.target.checked) setShowDetails(false); else setShowDetails(true);
              }}
              style={{ width: "18px", height: "18px" }}
            />
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <span style={{ fontWeight: 600, fontSize: "13px", color: colors.muted }}>Docs (k):</span>
            <button style={{ width: 24, height: 24, borderRadius: "50%", border: "1px solid #e2e8f0", background: "#fff", color: colors.primary, fontWeight: 700, cursor: "pointer", fontSize: "16px", lineHeight: "20px", padding: 0 }}
              onClick={() => setK(k > 1 ? k - 1 : 1)} disabled={k <= 1} tabIndex={-1}>-</button>
            <span style={{ minWidth: 20, textAlign: "center", fontWeight: 600 }}>{k}</span>
            <button style={{ width: 24, height: 24, borderRadius: "50%", border: "1px solid #e2e8f0", background: "#fff", color: colors.primary, fontWeight: 700, cursor: "pointer", fontSize: "16px", lineHeight: "20px", padding: 0 }}
              onClick={() => setK(k < 10 ? k + 1 : 10)} disabled={k >= 10} tabIndex={-1}>+</button>
          </div>
        </div>

        {/* NUDGE DISPLAY */}
        <section style={cardStyle}>
          <div style={{ position: "absolute", top: 0, left: 0, width: "5px", height: "100%", backgroundColor: colors.primary }}></div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
            <h4 style={labelStyle}>RAG Generation Results</h4>
            {nudgeData && (
              <span style={{
                fontSize: "11px", fontWeight: 700, padding: "3px 10px", borderRadius: "12px",
                background: versionColors[version]?.bg || "#f8fafc",
                color: versionColors[version]?.active || "#64748b",
                border: `1px solid ${versionColors[version]?.border || "#e2e8f0"}`,
              }}>
                {VERSIONS.find(v => v.value === version)?.label || version}
              </span>
            )}
          </div>
          {loading ? (
            <div style={displayBox}><div className="spinner"></div> Generating Nudge...</div>
          ) : nudgeData ? (
            <>
              {/* Tabs */}
              <div style={{ display: "flex", borderBottom: "1px solid #e2e8f0", marginBottom: "10px", flexWrap: "wrap" }}>
                <button style={tabBtn("nudge")} onClick={() => setActiveTab("nudge")}>CBT Nudge</button>
                {!directNudge && showDetails && (
                  <>
                    <button style={tabBtn("questions")} onClick={() => setActiveTab("questions")}>Generated Questions</button>
                    <button style={tabBtn("docs")} onClick={() => setActiveTab("docs")}>Retrieved Documents</button>
                    <button style={tabBtn("context")} onClick={() => setActiveTab("context")}>Final Context</button>
                  </>
                )}
                {nudgeData && nudgeData.agent_trace && (
                  <button style={tabBtn("trace")} onClick={() => setActiveTab("trace")}>Agent Trace</button>
                )}
                <button style={tabBtn("debug")} onClick={() => setActiveTab("debug")}>Debug Info</button>
              </div>

              {/* Tab Content */}
              <div>
                {/* CBT Nudge tab — nudge text only, no sub-questions here */}
                {activeTab === "nudge" && (
                  <pre style={{ background: "#f8fafc", padding: "20px", borderRadius: "10px", border: "1px solid #e2e8f0", fontSize: "15px", color: "#1e293b", whiteSpace: "pre-wrap", minHeight: "120px" }}>
                    <span dangerouslySetInnerHTML={{
                      __html: (nudgeData.nudge_text || "")
                        .replace(/^## (.*)$/gm, '<h2 style="margin:0 0 8px 0;font-size:1.2em;">$1</h2>')
                        .replace(/^### (.*)$/gm, '<h3 style="margin:0 0 8px 0;font-size:1em;">$1</h3>')
                        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
                        .replace(/\n/g, "<br/>")
                    }} />
                  </pre>
                )}

                {!directNudge && showDetails && activeTab === "questions" && (
                  <details open>
                    <summary style={{ fontWeight: 600, fontSize: "15px", cursor: "pointer", color: colors.primary, marginBottom: "8px" }}>Generated Questions</summary>
                    <pre style={{ background: "#f8fafc", padding: "16px", borderRadius: "10px", border: "1px solid #e2e8f0", fontSize: "15px", color: "#1e293b", whiteSpace: "pre-wrap" }}>
                      {Array.isArray(nudgeData.sub_questions) && nudgeData.sub_questions.length > 0
                        ? nudgeData.sub_questions.join('\n') : "No sub-questions generated."}
                    </pre>
                  </details>
                )}

                {!directNudge && showDetails && activeTab === "docs" && (
                  <details open>
                    <summary style={{ fontWeight: 600, fontSize: "15px", cursor: "pointer", color: colors.primary, marginBottom: "8px" }}>Retrieved Documents</summary>
                    <ul style={{ background: "#f8fafc", padding: "16px", borderRadius: "10px", border: "1px solid #e2e8f0", fontSize: "15px", color: "#1e293b", listStyleType: "disc", marginLeft: "20px", paddingLeft: "30px" }}>
                      {Array.isArray(nudgeData.retrieved_docs) && nudgeData.retrieved_docs.length > 0
                        ? [...new Set(nudgeData.retrieved_docs.flatMap(item => Array.isArray(item.docs) ? item.docs.map(doc => doc.id) : []))].filter(Boolean).map((id, i) => <li key={i} style={{ marginBottom: "4px" }}>{id}</li>)
                        : <li>No documents retrieved.</li>}
                    </ul>
                  </details>
                )}

                {!directNudge && showDetails && activeTab === "context" && (
                  <details open>
                    <summary style={{ fontWeight: 600, fontSize: "15px", cursor: "pointer", color: colors.primary, marginBottom: "8px" }}>Final Context</summary>
                    <pre style={{ background: "#f8fafc", padding: "16px", borderRadius: "10px", border: "1px solid #e2e8f0", fontSize: "15px", color: "#1e293b", whiteSpace: "pre-wrap" }}>
                      {typeof nudgeData.final_context === "string" && nudgeData.final_context.trim()
                        ? <span dangerouslySetInnerHTML={{
                            __html: (nudgeData.final_context || "")
                              .replace(/^## (.*)$/gm, '<h2 style="margin:0 0 8px 0;font-size:1.2em;">$1</h2>')
                              .replace(/^### (.*)$/gm, '<h3 style="margin:0 0 8px 0;font-size:1em;">$1</h3>')
                              .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
                              .replace(/\n/g, "<br/>")
                          }} />
                        : "No final context available."}
                    </pre>
                  </details>
                )}

                {/* Agent Trace — Rex + Aria agent steps */}
                {activeTab === "trace" && nudgeData?.agent_trace && (
                  <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                    {nudgeData.agent_trace.map((step, i) => {
                      const agentName   = step.agent || "";
                      const isAnalysis  = ["Metric Classification","Retriever Selection","Retrieve & Analyze","Question Relevance","Quality Gate"].some(n => agentName.includes(n)) || agentName === "Rex";
                      const isGeneration= ["Nudge Generation","Self-Validation","Tone Adjustment"].some(n => agentName.includes(n)) || agentName === "Aria";
                      const agentColor  = isAnalysis ? "#0e7490" : isGeneration ? "#b45309" : "#64748b";
                      const agentBg     = isAnalysis ? "#ecfeff"  : isGeneration ? "#fffbeb"  : "#f8fafc";
                      const agentBorder = isAnalysis ? "#06b6d4"  : isGeneration ? "#f59e0b"  : "#94a3b8";
                      const isRequery     = step.requery?.triggered;
                      const isRegenerated = step.regenerated;
                      const hasProblem    = isRequery || isRegenerated || step.valid === false;
                      return (
                        <div key={i} style={{
                          background: agentBg,
                          border: `1.5px solid ${hasProblem ? "#f59e0b" : agentBorder}`,
                          borderRadius: "10px",
                          padding: "14px 18px",
                        }}>
                          {/* Agent badge + tool name */}
                          <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "10px" }}>
                            <span style={{
                              fontWeight: 800, fontSize: "11px", padding: "3px 10px",
                              borderRadius: "20px", background: agentColor, color: "#fff",
                              letterSpacing: "0.5px", textTransform: "uppercase",
                            }}>
                              {step.agent || "System"}
                            </span>
                            {step.tool && (
                              <span style={{ fontWeight: 700, fontSize: "13px", color: agentColor }}>
                                {step.tool}
                              </span>
                            )}
                          </div>

                          <div style={{ display: "flex", flexDirection: "column", gap: "5px", fontSize: "13px", color: "#374151" }}>
                            {/* Rex: classification */}
                            {step.bp_category && (
                              <div>
                                <span style={{ fontWeight: 600, color: "#64748b" }}>BP: </span>{step.bp_category}
                                &nbsp;|&nbsp;<span style={{ fontWeight: 600, color: "#64748b" }}>HR: </span>{step.hr_category}
                                &nbsp;|&nbsp;<span style={{ fontWeight: 600, color: "#64748b" }}>Sleep: </span>{step.sleep_category}
                                &nbsp;|&nbsp;<span style={{ fontWeight: 600, color: "#64748b" }}>Steps: </span>{step.steps_category}
                              </div>
                            )}
                            {step.risk_level && (
                              <div><span style={{ fontWeight: 600, color: "#64748b" }}>Risk: </span>
                                <span style={{ fontWeight: 700, color: step.risk_level === "crisis" ? "#ef4444" : step.risk_level === "high" ? "#f97316" : step.risk_level === "moderate" ? "#f59e0b" : "#10b981" }}>
                                  {step.risk_level}
                                </span>
                              </div>
                            )}
                            {step.cross_category_signals && step.cross_category_signals.length > 0 && (
                              <div><span style={{ fontWeight: 600, color: "#64748b" }}>Cross-category: </span>{step.cross_category_signals.join("; ")}</div>
                            )}
                            {step.matched_actions && step.matched_actions.length > 0 && (
                              <div><span style={{ fontWeight: 600, color: "#64748b" }}>IF-THEN actions matched: </span>{step.matched_actions.join("; ")}</div>
                            )}
                            {step.clinical_summary && (
                              <div><span style={{ fontWeight: 600, color: "#64748b" }}>Clinical summary: </span>{step.clinical_summary}</div>
                            )}
                            {/* Rex: retriever selection */}
                            {step.domains_active && (
                              <div><span style={{ fontWeight: 600, color: "#64748b" }}>Active KBs: </span>{step.domains_active.join(", ") || "none"}</div>
                            )}
                            {step.domains_pending && step.domains_pending.length > 0 && (
                              <div><span style={{ fontWeight: 600, color: "#94a3b8" }}>Pending KBs: </span>{step.domains_pending.join(", ")} — awaiting client content</div>
                            )}
                            {/* Question Relevance Agent */}
                            {step.questions_validated !== undefined && (
                              <div>
                                <span style={{ fontWeight: 600, color: "#64748b" }}>Questions validated: </span>
                                <span style={{ fontWeight: 700 }}>{step.questions_validated}</span>
                                {step.questions_replaced > 0 && <span style={{ fontWeight: 700, color: "#f59e0b" }}> ({step.questions_replaced} replaced)</span>}
                                &nbsp;|&nbsp;
                                <span style={{ fontWeight: 600, color: "#64748b" }}>Target: </span>{step.questions_requested}
                              </div>
                            )}
                            {step.risk_driven_count && (
                              <div><span style={{ fontWeight: 600, color: "#64748b" }}>Adaptive count: </span><em style={{ color: "#475569" }}>{step.risk_driven_count}</em></div>
                            )}
                            {Array.isArray(step.validated_questions) && step.validated_questions.length > 0 && (
                              <details style={{ marginTop: "4px" }}>
                                <summary style={{ cursor: "pointer", fontWeight: 600, color: "#64748b", fontSize: "12px" }}>Validated questions ({step.validated_questions.length})</summary>
                                <div style={{ marginTop: "6px", display: "flex", flexDirection: "column", gap: "3px" }}>
                                  {step.validated_questions.map((q, qi) => (
                                    <div key={qi} style={{ fontSize: "12px", color: "#475569", padding: "3px 8px", background: "#f0fdf4", borderRadius: "4px", borderLeft: "3px solid #10b981" }}>{q}</div>
                                  ))}
                                </div>
                              </details>
                            )}
                            {Array.isArray(step.per_question_detail) && step.per_question_detail.some(t => t.status !== "accepted") && (
                              <div style={{ fontSize: "12px", color: "#f59e0b", marginTop: "2px" }}>
                                ⚠ {step.per_question_detail.filter(t => t.status !== "accepted").length} question(s) replaced during validation
                              </div>
                            )}
                            {/* Rex: retrieval stats */}
                            {step.total_sub_questions !== undefined && (
                              <div>
                                <span style={{ fontWeight: 600, color: "#64748b" }}>Sub-questions: </span>{step.total_sub_questions}
                                &nbsp;|&nbsp;<span style={{ fontWeight: 600, color: "#64748b" }}>Docs retrieved: </span>{step.total_docs}
                              </div>
                            )}
                            {/* Rex: quality check + requery */}
                            {step.sufficient !== undefined && (
                              <div><span style={{ fontWeight: 600, color: "#64748b" }}>Context sufficient: </span>
                                <span style={{ fontWeight: 700, color: step.sufficient ? "#10b981" : "#f59e0b" }}>{step.sufficient ? "Yes" : "No"}</span>
                                {step.requery?.reason && <span style={{ color: "#64748b" }}> — {step.requery.reason}</span>}
                              </div>
                            )}
                            {isRequery && (
                              <div style={{ background: "#fef3c7", border: "1px solid #fbbf24", borderRadius: "6px", padding: "8px 12px", marginTop: "4px" }}>
                                <span style={{ fontWeight: 700, color: "#b45309" }}>Re-query triggered</span>
                                <div style={{ marginTop: "4px", color: "#78350f" }}>Refined question: {step.requery.refined_question}</div>
                              </div>
                            )}
                            {/* Aria: nudge generation */}
                            {step.model && <div><span style={{ fontWeight: 600, color: "#64748b" }}>Model: </span>{step.model}</div>}
                            {step.soul  && <div><span style={{ fontWeight: 600, color: "#64748b" }}>Soul applied: </span>{step.soul}</div>}
                            {step.nudge_preview && (
                              <div><span style={{ fontWeight: 600, color: "#64748b" }}>Preview: </span><em style={{ color: "#475569" }}>{step.nudge_preview}</em></div>
                            )}
                            {/* Aria: validation */}
                            {step.valid !== undefined && (
                              <div><span style={{ fontWeight: 600, color: "#64748b" }}>Validation: </span>
                                <span style={{ fontWeight: 700, color: step.valid ? "#10b981" : "#f59e0b" }}>{step.valid ? "Passed" : "Failed"}</span>
                                {isRegenerated && <span style={{ fontWeight: 700, color: "#f59e0b" }}> — Nudge regenerated</span>}
                              </div>
                            )}
                            {step.violations && step.violations.length > 0 && (
                              <div><span style={{ fontWeight: 600, color: "#64748b" }}>Violations: </span>{step.violations.join("; ")}</div>
                            )}
                            {/* Aria: tone */}
                            {step.levers_applied && Object.keys(step.levers_applied).length > 0 && (
                              <div><span style={{ fontWeight: 600, color: "#64748b" }}>Personalization levers: </span>{Object.keys(step.levers_applied).join(", ")}</div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    {nudgeData.triage && (
                      <div style={{ fontSize: "11px", color: "#94a3b8", marginTop: "4px" }}>
                        Rex classification — Risk: <strong>{nudgeData.triage.risk_level}</strong>
                        {nudgeData.triage.domains_needed && <> | Domains: <strong>{(nudgeData.triage.domains_needed).join(", ")}</strong></>}
                      </div>
                    )}
                  </div>
                )}

                {/* Debug Info — only show rows that have actual values */}
                {activeTab === "debug" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                    <DebugRow label="Version" value={VERSIONS.find(v => v.value === version)?.label || version} />
                    <DebugRow label="Query Template Used" value={queryText || "—"} mono />
                    <DebugRow label="Nudge Text (raw)" value={nudgeData.nudge_text || "—"} mono />
                    {nudgeData.behavior_tag       && <DebugRow label="Behavior Tag"       value={nudgeData.behavior_tag}      />}
                    {nudgeData.patterns_detected  && <DebugRow label="Patterns Detected"  value={nudgeData.patterns_detected}  mono />}
                    {nudgeData.personality_used   && <DebugRow label="Personality Used"   value={nudgeData.personality_used}   mono />}
                    {Array.isArray(nudgeData.sub_questions) && nudgeData.sub_questions.length > 0 && (
                      <DebugRow label="Sub-Questions" value={nudgeData.sub_questions.join("\n")} mono />
                    )}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div style={displayBox}>Select an agent or test query below to begin.</div>
          )}
        </section>

        {/* SEQUENTIAL CONTROLS */}
        <div style={controlsGrid}>
          {/* Format selector — applies to test agents and real DB agents */}
          <div style={inputGroup}>
            <label style={inputLabel}>Agent Data Format</label>
            <select style={modernSelect} value={agentDataFormat} onChange={e => setAgentDataFormat(e.target.value)} disabled={promptLoading}>
              <option value="json">JSON Format</option>
              <option value="text">Text Format</option>
            </select>
          </div>
          <div style={inputGroup}>
            <label style={inputLabel}>Test Queries</label>
            <select style={modernSelect} value={staticQueryId}
              onChange={e => { setStaticQueryId(e.target.value); if (e.target.value !== "") setSelectedAgent(""); }}
              disabled={promptLoading}>
              <option value="">-- Choose Test Query --</option>
              <option value="1">Test-Query 1 (Adam)</option>
              <option value="2">Test-Query 2 (Ryan)</option>
              <option value="3">Test-Query 3 (Frank)</option>
              <option value="4">Test-Query 4 (Aria)</option>
              <option value="5">Test-Query 5 (Rex)</option>
            </select>
          </div>
          <div style={inputGroup}>
            <label style={inputLabel}>Emulated Agent</label>
            <select style={{ ...modernSelect, opacity: agentsLoading ? 0.6 : 1 }} value={selectedAgent}
              disabled={agentsLoading || promptLoading}
              onChange={e => { setSelectedAgent(e.target.value); if (e.target.value !== "") setStaticQueryId(""); }}>
              <option value="">{agentsLoading ? "Loading Agents..." : "-- Select Agent --"}</option>
              {agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
          <div style={inputGroup}>
            <label style={inputLabel}>History Window</label>
            <select style={modernSelect} value={days} onChange={e => setDays(Number(e.target.value))}
              disabled={selectedAgent && String(selectedAgent).startsWith("test:")}>
              {timeOptions.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
            </select>
          </div>
          <button
            onClick={() => { setShowHistory(true); fetchHistory(1); }}
            disabled={!isRealAgent(selectedAgent) || promptLoading}
            style={{ ...historyBtn, opacity: isRealAgent(selectedAgent) && !promptLoading ? 1 : 0.5, display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", color: "#fff", backgroundColor: "#1b8e8e" }}>
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" style={{ display: "inline" }} xmlns="http://www.w3.org/2000/svg">
              <circle cx="10" cy="10" r="8" stroke="#fff" strokeWidth="2" fill="none" />
              <path d="M10 6v4l3 2" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            History
          </button>
        </div>

        {/* PROMPT EDITOR */}
        <section style={cardStyle}>
          <h4 style={{ ...labelStyle, marginBottom: "8px" }}>Programmatically Generated Prompt</h4>

          <textarea
            style={promptArea} value={queryText}
            onChange={e => setQueryText(e.target.value)}
            placeholder="Prompt will update automatically as you change selections above..."
            disabled={promptLoading}
          />

          {/* Template Used info panel — only for real DB agents */}
          {templateInfo && (
            <div style={{ marginTop: "12px", border: "1px solid #e2e8f0", borderRadius: "10px", overflow: "hidden" }}>
              <button
                onClick={() => setTemplateInfoOpen(o => !o)}
                style={{
                  width: "100%", background: "#f8fafc", border: "none", padding: "10px 16px",
                  display: "flex", justifyContent: "space-between", alignItems: "center",
                  fontWeight: 700, fontSize: "12px", color: "#64748b", cursor: "pointer",
                  textTransform: "uppercase", letterSpacing: "0.8px",
                }}
              >
                <span>What was used to build this template</span>
                <span style={{ fontSize: "16px", fontWeight: 400 }}>{templateInfoOpen ? "▲" : "▼"}</span>
              </button>
              {templateInfoOpen && (
                <div style={{ padding: "16px 18px", background: "#fff", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
                  <div>
                    <div style={{ fontSize: "11px", fontWeight: 800, color: "#0369a1", textTransform: "uppercase", letterSpacing: "0.6px", marginBottom: "8px" }}>
                      Health Data
                    </div>
                    {[
                      ["Blood Pressure", templateInfo.health?.bp],
                      ["Heart Rate",     templateInfo.health?.heart_rate],
                      ["Sleep",          templateInfo.health?.sleep],
                      ["Steps",          templateInfo.health?.steps],
                    ].map(([label, val]) => (
                      <div key={label} style={{ marginBottom: "5px", fontSize: "13px", color: "#1e293b" }}>
                        <span style={{ color: "#64748b", fontWeight: 600, minWidth: "110px", display: "inline-block" }}>{label}:</span> {val}
                      </div>
                    ))}
                  </div>
                  <div>
                    <div style={{ fontSize: "11px", fontWeight: 800, color: "#7c3aed", textTransform: "uppercase", letterSpacing: "0.6px", marginBottom: "8px" }}>
                      Onboarding Profile
                    </div>
                    {[
                      ["Agent",                    templateInfo.agent_name],
                      ["Q1. Biggest Barrier(s)",   templateInfo.onboarding?.barriers],
                      ["Q2. Motivation",           templateInfo.onboarding?.motivation],
                      ["Q3. Personal Health Goal", templateInfo.onboarding?.goal],
                      ["Q4. Stress Response",      templateInfo.onboarding?.stress],
                      ["Q5. Nudge Tone",           templateInfo.onboarding?.tone],
                      ["Q6. Routine Style",        templateInfo.onboarding?.routine],
                      ["Q7. Support Delivery",     templateInfo.onboarding?.support],
                      ["Q8. Medications",          templateInfo.onboarding?.medications],
                    ].map(([label, val]) => (
                      <div key={label} style={{ marginBottom: "5px", fontSize: "13px", color: "#1e293b" }}>
                        <span style={{ color: "#64748b", fontWeight: 600, minWidth: "110px", display: "inline-block" }}>{label}:</span> {val || "Not provided"}
                      </div>
                    ))}
                    {templateInfo.onboarding?.personality && (
                      <div style={{ marginTop: "4px", fontSize: "13px", color: "#1e293b" }}>
                        <span style={{ color: "#64748b", fontWeight: 600, display: "block", marginBottom: "3px" }}>Q9. Personality Profile:</span>
                        {Object.entries(templateInfo.onboarding.personality).map(([k, v]) => (
                          <span key={k} style={{ display: "inline-block", marginRight: "10px", color: "#374151" }}>
                            <span style={{ fontWeight: 600 }}>{k}:</span> {v || "?"}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Version buttons — each one sets version + submits in one click */}
          <div style={{ marginTop: "20px" }}>
            <div style={{ fontSize: "10px", fontWeight: 800, color: "#64748b", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "10px" }}>
              Generate Nudge — Select Version
            </div>
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
              {VERSIONS.map(v => {
                const vc = versionColors[v.value];
                const isActive = version === v.value && nudgeData;
                const disabled = loading || !queryText || promptLoading;
                const tip = VERSION_TOOLTIPS[v.value];
                return (
                  <div
                    key={v.value}
                    style={{ flex: "1 1 180px", position: "relative" }}
                    onMouseEnter={() => !disabled && setHoveredVersion(v.value)}
                    onMouseLeave={() => setHoveredVersion(null)}
                  >
                    {hoveredVersion === v.value && tip && (
                      <div style={{
                        position: "absolute", bottom: "calc(100% + 10px)", left: "50%",
                        transform: "translateX(-50%)",
                        background: "#fff", border: `1.5px solid ${vc.border}`,
                        borderRadius: "10px", padding: "14px 16px",
                        boxShadow: "0 8px 28px rgba(0,0,0,0.13)",
                        zIndex: 9999, width: "270px", pointerEvents: "none",
                        whiteSpace: "normal",
                      }}>
                        {/* Arrow */}
                        <div style={{
                          position: "absolute", bottom: "-7px", left: "50%",
                          transform: "translateX(-50%) rotate(45deg)",
                          width: "12px", height: "12px",
                          background: "#fff",
                          borderRight: `1.5px solid ${vc.border}`,
                          borderBottom: `1.5px solid ${vc.border}`,
                        }} />
                        <div style={{ fontWeight: 800, fontSize: "11px", color: vc.active, marginBottom: "8px", textTransform: "uppercase", letterSpacing: "0.7px" }}>
                          {tip.title}
                        </div>
                        <div style={{ fontSize: "11px", color: "#475569", lineHeight: "1.65", display: "flex", flexDirection: "column", gap: "2px" }}>
                          {tip.steps.map((s, i) => <span key={i}>{s}</span>)}
                        </div>
                        {tip.note && (
                          <div style={{ marginTop: "8px", fontSize: "10px", color: "#94a3b8", fontStyle: "italic", borderTop: "1px solid #e2e8f0", paddingTop: "6px" }}>
                            {tip.note}
                          </div>
                        )}
                      </div>
                    )}
                    <button
                      onClick={() => handleSubmit(v.value)}
                      disabled={disabled}
                      style={{
                        width: "100%",
                        padding: "12px 20px", borderRadius: "10px",
                        border: `2px solid ${isActive ? vc.border : "#e2e8f0"}`,
                        background: isActive ? vc.bg : (disabled ? "#f8fafc" : "#fff"),
                        color: isActive ? vc.active : (disabled ? "#94a3b8" : "#475569"),
                        fontWeight: 700, fontSize: "13px",
                        cursor: disabled ? "not-allowed" : "pointer",
                        transition: "all 0.15s",
                        boxShadow: isActive ? `0 0 0 3px ${vc.border}22` : "none",
                        opacity: disabled ? 0.6 : 1,
                      }}
                    >
                      {loading && version === v.value ? "Generating..." : v.label}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Compare Button 1 — Final Prompt vs All Prompts */}
          <div style={{ marginTop: "16px", borderTop: "1px solid #e2e8f0", paddingTop: "16px" }}>
            <div style={{ fontSize: "10px", fontWeight: 800, color: "#64748b", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "10px" }}>
              Compare Mode 1 — Aria+Rex Final Prompt vs All Prompts
            </div>
            <button
              onClick={handleCompare}
              disabled={compareLoading || loading || !queryText || promptLoading}
              style={{
                width: "100%", padding: "13px 20px", borderRadius: "10px",
                border: "2px solid #f97316",
                background: compareLoading ? "#fff7ed" : "#fff",
                color: compareLoading ? "#c2410c" : "#ea580c",
                fontWeight: 700, fontSize: "14px",
                cursor: (compareLoading || loading || !queryText || promptLoading) ? "not-allowed" : "pointer",
                transition: "all 0.15s",
                opacity: (compareLoading || loading || !queryText || promptLoading) ? 0.6 : 1,
                letterSpacing: "0.3px",
              }}
            >
              {compareLoading ? "Running both in parallel..." : "Run Comparison — Aria+Rex (Final Prompt) vs (All Prompts)"}
            </button>
          </div>

          {/* Compare Button 2 — All Prompts vs Prompt-Specific Split */}
          <div style={{ marginTop: "12px" }}>
            <div style={{ fontSize: "10px", fontWeight: 800, color: "#0e7490", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "10px" }}>
              Compare Mode 2 — Final Prompt vs Prompt-Specific Split
            </div>
            <button
              onClick={handleCompare2}
              disabled={compareLoading2 || loading || !queryText || promptLoading}
              style={{
                width: "100%", padding: "13px 20px", borderRadius: "10px",
                border: "2px solid #06b6d4",
                background: compareLoading2 ? "#ecfeff" : "#fff",
                color: compareLoading2 ? "#0e7490" : "#0891b2",
                fontWeight: 700, fontSize: "14px",
                cursor: (compareLoading2 || loading || !queryText || promptLoading) ? "not-allowed" : "pointer",
                transition: "all 0.15s",
                opacity: (compareLoading2 || loading || !queryText || promptLoading) ? 0.6 : 1,
                letterSpacing: "0.3px",
              }}
            >
              {compareLoading2 ? "Running both in parallel..." : "Run Comparison — Aria+Rex (Final Prompt) vs (Prompt-Specific Split)"}
            </button>
          </div>
          {/* Compare Button 3 — Prompt-Specific Split vs Agentic RAG */}
          <div style={{ marginTop: "12px" }}>
            <div style={{ fontSize: "10px", fontWeight: 800, color: "#b45309", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "10px" }}>
              Compare Mode 3 — Prompt-Specific Split vs Agentic RAG
            </div>
            <button
              onClick={handleCompare3}
              disabled={compareLoading3 || loading || !queryText || promptLoading}
              style={{
                width: "100%", padding: "13px 20px", borderRadius: "10px",
                border: "2px solid #f59e0b",
                background: compareLoading3 ? "#fffbeb" : "#fff",
                color: compareLoading3 ? "#b45309" : "#d97706",
                fontWeight: 700, fontSize: "14px",
                cursor: (compareLoading3 || loading || !queryText || promptLoading) ? "not-allowed" : "pointer",
                transition: "all 0.15s",
                opacity: (compareLoading3 || loading || !queryText || promptLoading) ? 0.6 : 1,
                letterSpacing: "0.3px",
              }}
            >
              {compareLoading3 ? "Running both in parallel..." : "Run Comparison — Prompt-Specific Split vs Agentic RAG"}
            </button>
          </div>
        </section>

        {/* COMPARISON PANEL 1 — Final Prompt vs All Prompts */}
        {(compareLoading || compareData) && (
          <section style={{ position: "relative", background: "#fff", borderRadius: "14px", padding: "28px", boxShadow: "0 2px 12px rgba(0,0,0,0.07)", border: "1px solid #fed7aa", marginTop: "24px" }}>
            <div style={{ position: "absolute", top: 0, left: 0, width: "5px", height: "100%", background: "linear-gradient(180deg, #f97316, #a855f7)", borderRadius: "14px 0 0 14px" }}></div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
              <h4 style={{ margin: 0, fontSize: "15px", fontWeight: 800, color: "#1e293b", textTransform: "uppercase", letterSpacing: "0.8px" }}>
                Compare Mode 1 — Final Prompt vs All Prompts
              </h4>
              {compareData && !compareLoading && (
                <button onClick={() => setCompareData(null)} style={{ background: "none", border: "none", color: "#94a3b8", fontSize: "20px", cursor: "pointer", lineHeight: 1 }}>×</button>
              )}
            </div>

            {compareLoading ? (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px" }}>
                {["Aria+Rex — Final Prompt", "Aria+Rex — All Prompts"].map(label => (
                  <div key={label} style={{ background: "#f8fafc", borderRadius: "10px", padding: "24px", border: "1px solid #e2e8f0", minHeight: "180px", display: "flex", flexDirection: "column", gap: "10px" }}>
                    <div style={{ fontSize: "11px", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.8px", color: "#94a3b8" }}>{label}</div>
                    <div style={{ display: "flex", alignItems: "center", gap: "10px", color: "#94a3b8", fontSize: "14px" }}>
                      <div className="spinner" style={{ width: 18, height: 18 }}></div> Generating...
                    </div>
                  </div>
                ))}
              </div>
            ) : compareData?.error ? (
              <div style={{ color: "#ef4444", padding: "16px", background: "#fef2f2", borderRadius: "10px" }}>{compareData.error}</div>
            ) : compareData && (
              <CompareColumns
                cols={[
                  { key: "final_prompt", label: "Aria+Rex — Final Prompt", subtitle: "Step 3 only",     color: "#a855f7", bg: "#fdf4ff", border: "#d8b4fe" },
                  { key: "all_prompts",  label: "Aria+Rex — All Prompts",  subtitle: "Steps 1 + 2 + 3", color: "#f97316", bg: "#fff7ed", border: "#fed7aa" },
                ]}
                data={compareData}
              />
            )}
          </section>
        )}

        {/* COMPARISON PANEL 2 — All Prompts vs Prompt-Specific Split */}
        {(compareLoading2 || compareData2) && (
          <section style={{ position: "relative", background: "#fff", borderRadius: "14px", padding: "28px", boxShadow: "0 2px 12px rgba(0,0,0,0.07)", border: "1px solid #a5f3fc", marginTop: "24px" }}>
            <div style={{ position: "absolute", top: 0, left: 0, width: "5px", height: "100%", background: "linear-gradient(180deg, #a855f7, #06b6d4)", borderRadius: "14px 0 0 14px" }}></div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
              <h4 style={{ margin: 0, fontSize: "15px", fontWeight: 800, color: "#1e293b", textTransform: "uppercase", letterSpacing: "0.8px" }}>
                Compare Mode 2 — Final Prompt vs Prompt-Specific Split
              </h4>
              {compareData2 && !compareLoading2 && (
                <button onClick={() => setCompareData2(null)} style={{ background: "none", border: "none", color: "#94a3b8", fontSize: "20px", cursor: "pointer", lineHeight: 1 }}>×</button>
              )}
            </div>

            {compareLoading2 ? (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px" }}>
                {["Aria+Rex — Final Prompt", "Aria+Rex — Prompt-Specific Split"].map(label => (
                  <div key={label} style={{ background: "#f8fafc", borderRadius: "10px", padding: "24px", border: "1px solid #e2e8f0", minHeight: "180px", display: "flex", flexDirection: "column", gap: "10px" }}>
                    <div style={{ fontSize: "11px", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.8px", color: "#94a3b8" }}>{label}</div>
                    <div style={{ display: "flex", alignItems: "center", gap: "10px", color: "#94a3b8", fontSize: "14px" }}>
                      <div className="spinner" style={{ width: 18, height: 18 }}></div> Generating...
                    </div>
                  </div>
                ))}
              </div>
            ) : compareData2?.error ? (
              <div style={{ color: "#ef4444", padding: "16px", background: "#fef2f2", borderRadius: "10px" }}>{compareData2.error}</div>
            ) : compareData2 && (
              <CompareColumns
                cols={[
                  { key: "final_prompt",    label: "Aria+Rex — Final Prompt",          subtitle: "Step 3 only",            color: "#a855f7", bg: "#fdf4ff", border: "#d8b4fe" },
                  { key: "aria_rex_split", label: "Aria+Rex — Prompt-Specific Split", subtitle: "Stage-Appropriate Soul", color: "#0891b2", bg: "#ecfeff", border: "#a5f3fc" },
                ]}
                data={compareData2}
              />
            )}
          </section>
        )}

        {/* COMPARISON PANEL 3 — Prompt-Specific Split vs Agentic RAG */}
        {(compareLoading3 || compareData3) && (
          <section style={{ position: "relative", background: "#fff", borderRadius: "14px", padding: "28px", boxShadow: "0 2px 12px rgba(0,0,0,0.07)", border: "1px solid #fde68a", marginTop: "24px" }}>
            <div style={{ position: "absolute", top: 0, left: 0, width: "5px", height: "100%", background: "linear-gradient(180deg, #06b6d4, #f59e0b)", borderRadius: "14px 0 0 14px" }}></div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
              <h4 style={{ margin: 0, fontSize: "15px", fontWeight: 800, color: "#1e293b", textTransform: "uppercase", letterSpacing: "0.8px" }}>
                Compare Mode 3 — Prompt-Specific Split vs Agentic RAG
              </h4>
              {compareData3 && !compareLoading3 && (
                <button onClick={() => setCompareData3(null)} style={{ background: "none", border: "none", color: "#94a3b8", fontSize: "20px", cursor: "pointer", lineHeight: 1 }}>×</button>
              )}
            </div>

            {compareLoading3 ? (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px" }}>
                {["Aria+Rex — Prompt-Specific Split", "Agentic RAG"].map(label => (
                  <div key={label} style={{ background: "#f8fafc", borderRadius: "10px", padding: "24px", border: "1px solid #e2e8f0", minHeight: "180px", display: "flex", flexDirection: "column", gap: "10px" }}>
                    <div style={{ fontSize: "11px", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.8px", color: "#94a3b8" }}>{label}</div>
                    <div style={{ display: "flex", alignItems: "center", gap: "10px", color: "#94a3b8", fontSize: "14px" }}>
                      <div className="spinner" style={{ width: 18, height: 18 }}></div> Generating...
                    </div>
                  </div>
                ))}
              </div>
            ) : compareData3?.error ? (
              <div style={{ color: "#ef4444", padding: "16px", background: "#fef2f2", borderRadius: "10px" }}>{compareData3.error}</div>
            ) : compareData3 && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px", marginBottom: "20px" }}>

                {/* LEFT — Prompt-Specific Split */}
                {(() => {
                  const d = compareData3.aria_rex_split || {};
                  return (
                    <div style={{ background: "#ecfeff", borderRadius: "12px", border: "1px solid #a5f3fc", overflow: "hidden" }}>
                      <div style={{ padding: "14px 18px", borderBottom: "1px solid #a5f3fc", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <div>
                          <div style={{ fontSize: "12px", fontWeight: 800, color: "#0891b2", textTransform: "uppercase", letterSpacing: "0.7px" }}>Aria+Rex — Prompt-Specific Split</div>
                          <div style={{ fontSize: "11px", color: "#94a3b8", marginTop: "2px" }}>Stage-Appropriate Soul · Fixed Pipeline</div>
                        </div>
                        {d.behavior_tag && <span style={{ fontSize: "10px", fontWeight: 700, padding: "3px 9px", borderRadius: "20px", background: "#fff", color: "#0891b2", border: "1px solid #a5f3fc" }}>{d.behavior_tag}</span>}
                      </div>
                      <div style={{ padding: "16px 18px" }}>
                        <div style={{ fontSize: "10px", fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.6px", marginBottom: "8px" }}>Nudge</div>
                        <div style={{ fontSize: "14px", color: "#1e293b", lineHeight: "1.65", background: "#fff", borderRadius: "8px", padding: "14px", border: "1px solid #e2e8f0", position: "relative" }}>
                          <span dangerouslySetInnerHTML={{ __html: (d.nudge_text || "").replace(/\n/g, "<br/>") }} />
                          <button onClick={() => navigator.clipboard.writeText(d.nudge_text || "")} style={{ position: "absolute", top: "8px", right: "8px", background: "#f1f5f9", border: "1px solid #e2e8f0", borderRadius: "6px", padding: "3px 8px", fontSize: "11px", color: "#64748b", cursor: "pointer", fontWeight: 600 }}>Copy</button>
                        </div>
                      </div>
                      {Array.isArray(d.sub_questions) && d.sub_questions.length > 0 && (
                        <div style={{ padding: "0 18px 12px" }}>
                          <details>
                            <summary style={{ fontSize: "11px", fontWeight: 700, color: "#0891b2", cursor: "pointer", textTransform: "uppercase", letterSpacing: "0.6px" }}>Sub-Questions ({d.sub_questions.filter(q => q.trim()).length})</summary>
                            <div style={{ margin: "8px 0 0 0", fontSize: "13px", color: "#475569", lineHeight: "1.6", display: "flex", flexDirection: "column", gap: "4px" }}>
                              {d.sub_questions.filter(q => q.trim()).map((q, i) => <div key={i}>{q}</div>)}
                            </div>
                          </details>
                        </div>
                      )}
                      {typeof d.final_context === "string" && d.final_context.trim() && (
                        <div style={{ padding: "0 18px 16px" }}>
                          <details>
                            <summary style={{ fontSize: "11px", fontWeight: 700, color: "#0891b2", cursor: "pointer", textTransform: "uppercase", letterSpacing: "0.6px" }}>Sub-Answers</summary>
                            <pre style={{ margin: "8px 0 0 0", fontSize: "12px", color: "#475569", lineHeight: "1.65", background: "#fff", borderRadius: "8px", padding: "12px", border: "1px solid #e2e8f0", whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{d.final_context}</pre>
                          </details>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* RIGHT — Agentic RAG */}
                {(() => {
                  const d = compareData3.agentic || {};
                  return (
                    <div style={{ background: "#fffbeb", borderRadius: "12px", border: "1px solid #fde68a", overflow: "hidden" }}>
                      <div style={{ padding: "14px 18px", borderBottom: "1px solid #fde68a", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <div>
                          <div style={{ fontSize: "12px", fontWeight: 800, color: "#b45309", textTransform: "uppercase", letterSpacing: "0.7px" }}>Agentic RAG</div>
                          <div style={{ fontSize: "11px", color: "#94a3b8", marginTop: "2px" }}>Rex Agent + Aria Agent · Dynamic Pipeline</div>
                        </div>
                        {d.behavior_tag && <span style={{ fontSize: "10px", fontWeight: 700, padding: "3px 9px", borderRadius: "20px", background: "#fff", color: "#b45309", border: "1px solid #fde68a" }}>{d.behavior_tag}</span>}
                      </div>
                      <div style={{ padding: "16px 18px" }}>
                        <div style={{ fontSize: "10px", fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.6px", marginBottom: "8px" }}>Nudge</div>
                        <div style={{ fontSize: "14px", color: "#1e293b", lineHeight: "1.65", background: "#fff", borderRadius: "8px", padding: "14px", border: "1px solid #e2e8f0", position: "relative" }}>
                          <span dangerouslySetInnerHTML={{ __html: (d.nudge_text || "").replace(/\n/g, "<br/>") }} />
                          <button onClick={() => navigator.clipboard.writeText(d.nudge_text || "")} style={{ position: "absolute", top: "8px", right: "8px", background: "#f1f5f9", border: "1px solid #e2e8f0", borderRadius: "6px", padding: "3px 8px", fontSize: "11px", color: "#64748b", cursor: "pointer", fontWeight: 600 }}>Copy</button>
                        </div>
                      </div>
                      {/* Triage summary badge */}
                      {d.triage && (
                        <div style={{ padding: "0 18px 8px" }}>
                          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                            <span style={{ fontSize: "10px", fontWeight: 700, padding: "3px 9px", borderRadius: "20px", background: d.triage.risk_level === "crisis" ? "#fef2f2" : d.triage.risk_level === "high" ? "#fff7ed" : d.triage.risk_level === "moderate" ? "#fffbeb" : "#f0fdf4", color: d.triage.risk_level === "crisis" ? "#dc2626" : d.triage.risk_level === "high" ? "#c2410c" : d.triage.risk_level === "moderate" ? "#b45309" : "#15803d", border: "1px solid currentColor" }}>
                              Risk: {d.triage.risk_level}
                            </span>
                            {(d.triage.domains_needed || []).map(dom => (
                              <span key={dom} style={{ fontSize: "10px", fontWeight: 700, padding: "3px 9px", borderRadius: "20px", background: "#f0fdfa", color: "#0e7490", border: "1px solid #a5f3fc" }}>{dom}</span>
                            ))}
                          </div>
                        </div>
                      )}
                      {/* Agent Trace accordion */}
                      {Array.isArray(d.agent_trace) && d.agent_trace.length > 0 && (
                        <div style={{ padding: "0 18px 12px" }}>
                          <details>
                            <summary style={{ fontSize: "11px", fontWeight: 700, color: "#b45309", cursor: "pointer", textTransform: "uppercase", letterSpacing: "0.6px" }}>Agent Trace ({d.agent_trace.length} steps)</summary>
                            <div style={{ marginTop: "10px", display: "flex", flexDirection: "column", gap: "8px" }}>
                              {d.agent_trace.map((step, i) => {
                                const sName    = step.agent || "";
                                const isAnal   = ["Metric Classification","Retriever Selection","Retrieve & Analyze","Question Relevance","Quality Gate"].some(n => sName.includes(n)) || sName === "Rex";
                                const isGen    = ["Nudge Generation","Self-Validation","Tone Adjustment"].some(n => sName.includes(n)) || sName === "Aria";
                                const stepColor = isAnal ? "#0891b2" : isGen ? "#b45309" : "#64748b";
                                const stepBg    = isAnal ? "#ecfeff"  : isGen ? "#fffbeb"  : "#f8fafc";
                                const stepBorder= isAnal ? "#a5f3fc"  : isGen ? "#fde68a"  : "#e2e8f0";
                                return (
                                  <div key={i} style={{ background: stepBg, border: `1px solid ${stepBorder}`, borderRadius: "8px", padding: "10px 12px" }}>
                                    <div style={{ display: "flex", gap: "8px", alignItems: "center", marginBottom: "5px" }}>
                                      <span style={{ fontSize: "10px", fontWeight: 800, background: stepColor, color: "#fff", padding: "2px 8px", borderRadius: "20px" }}>{step.agent}</span>
                                      {step.tool && <span style={{ fontSize: "11px", fontWeight: 700, color: stepColor }}>{step.tool}</span>}
                                    </div>
                                    <div style={{ fontSize: "11px", color: "#475569", display: "flex", flexDirection: "column", gap: "3px" }}>
                                      {step.risk_level       && <div><strong>Risk:</strong> {step.risk_level}</div>}
                                      {step.clinical_summary && <div><strong>Summary:</strong> {step.clinical_summary}</div>}
                                      {step.domains_active   && <div><strong>KBs active:</strong> {step.domains_active.join(", ")}</div>}
                                      {step.domains_pending  && step.domains_pending.length > 0 && <div style={{ color: "#94a3b8" }}><strong>Pending:</strong> {step.domains_pending.join(", ")}</div>}
                                      {/* Question Relevance Agent */}
                                      {step.questions_validated !== undefined && (
                                        <div>
                                          <strong>Validated:</strong> {step.questions_validated} questions
                                          {step.questions_replaced > 0 && <span style={{ color: "#f59e0b" }}> ({step.questions_replaced} replaced)</span>}
                                          &nbsp;|&nbsp;<strong>Target:</strong> {step.questions_requested}
                                        </div>
                                      )}
                                      {step.risk_driven_count && <div><strong>Adaptive count:</strong> <em>{step.risk_driven_count}</em></div>}
                                      {Array.isArray(step.validated_questions) && step.validated_questions.length > 0 && (
                                        <details>
                                          <summary style={{ cursor: "pointer", fontWeight: 600 }}>Questions ({step.validated_questions.length})</summary>
                                          {step.validated_questions.map((q, qi) => <div key={qi} style={{ paddingLeft: "8px", borderLeft: "2px solid #10b981", marginTop: "2px" }}>{q}</div>)}
                                        </details>
                                      )}
                                      {step.total_sub_questions !== undefined && <div><strong>Sub-questions:</strong> {step.total_sub_questions} | <strong>Docs:</strong> {step.total_docs}</div>}
                                      {step.sufficient !== undefined && <div><strong>Context sufficient:</strong> <span style={{ color: step.sufficient ? "#15803d" : "#b45309" }}>{step.sufficient ? "Yes" : "No"}</span></div>}
                                      {step.requery?.triggered && <div style={{ color: "#b45309" }}><strong>Re-query:</strong> {step.requery.refined_question}</div>}
                                      {step.valid !== undefined && <div><strong>Validation:</strong> <span style={{ color: step.valid ? "#15803d" : "#b45309" }}>{step.valid ? "Passed" : "Failed"}</span>{step.regenerated ? " — Regenerated" : ""}</div>}
                                      {step.violations?.length > 0 && <div><strong>Violations:</strong> {step.violations.join("; ")}</div>}
                                      {step.levers_applied && Object.keys(step.levers_applied).length > 0 && <div><strong>Personalization:</strong> {Object.keys(step.levers_applied).join(", ")}</div>}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </details>
                        </div>
                      )}
                      {Array.isArray(d.sub_questions) && d.sub_questions.length > 0 && (
                        <div style={{ padding: "0 18px 12px" }}>
                          <details>
                            <summary style={{ fontSize: "11px", fontWeight: 700, color: "#b45309", cursor: "pointer", textTransform: "uppercase", letterSpacing: "0.6px" }}>Sub-Questions ({d.sub_questions.filter(q => q.trim()).length})</summary>
                            <div style={{ margin: "8px 0 0 0", fontSize: "13px", color: "#475569", lineHeight: "1.6", display: "flex", flexDirection: "column", gap: "4px" }}>
                              {d.sub_questions.filter(q => q.trim()).map((q, i) => <div key={i}>{q}</div>)}
                            </div>
                          </details>
                        </div>
                      )}
                      {typeof d.final_context === "string" && d.final_context.trim() && (
                        <div style={{ padding: "0 18px 16px" }}>
                          <details>
                            <summary style={{ fontSize: "11px", fontWeight: 700, color: "#b45309", cursor: "pointer", textTransform: "uppercase", letterSpacing: "0.6px" }}>Sub-Answers</summary>
                            <pre style={{ margin: "8px 0 0 0", fontSize: "12px", color: "#475569", lineHeight: "1.65", background: "#fff", borderRadius: "8px", padding: "12px", border: "1px solid #e2e8f0", whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{d.final_context}</pre>
                          </details>
                        </div>
                      )}
                    </div>
                  );
                })()}

              </div>
            )}
          </section>
        )}

      </div>

      {/* HISTORY OVERLAY */}
      {showHistory && (
        <>
          <div onClick={() => setShowHistory(false)} style={overlayStyle}></div>
          <div style={historyPanel}>
            <div style={historyHeader}>
              <h3 style={{ margin: 0, fontSize: "18px" }}>Audit History</h3>
              <button onClick={() => setShowHistory(false)} style={closeBtn}>×</button>
            </div>
            <div style={{ flex: 1, overflowY: "auto", padding: "20px" }}>
              {historyLoading ? (
                <div style={{ display: "flex", alignItems: "center", gap: "10px", color: "#94a3b8", padding: "20px 0" }}>
                  <div className="spinner" style={{ width: 18, height: 18 }}></div> Loading history...
                </div>
              ) : history.length === 0 ? (
                <p style={{ color: "#94a3b8", fontSize: "14px" }}>No history found.</p>
              ) : history.map(h => (
                <div key={h.id} style={{ marginBottom: "15px", paddingBottom: "10px", borderBottom: "1px solid #f0f0f0" }}>
                  <small style={{ color: "#888" }}>{new Date(h.created_at).toLocaleString()}</small>
                  {h.version && (
                    <span style={{ marginLeft: "8px", fontSize: "10px", fontWeight: 700, padding: "1px 7px", borderRadius: "8px", background: "#f0f9ff", color: "#0369a1", border: "1px solid #bae6fd" }}>
                      {VERSIONS.find(v => v.value === h.version)?.label || h.version}
                    </span>
                  )}
                  <p style={{ fontSize: "14px", margin: "5px 0" }}><strong>Nudge:</strong> {h.nudge_text}</p>
                  {h.referenced_articles && (
                    <div style={{ fontSize: "11px", color: "#1b8e8e", marginTop: "4px" }}>
                      Source IDs: {
                        Array.isArray(h.referenced_articles)
                          ? h.referenced_articles.join(", ")
                          : h.referenced_articles && h.referenced_articles !== "null" && h.referenced_articles !== ""
                            ? (() => { try { return JSON.parse(h.referenced_articles).join(", "); } catch { return h.referenced_articles; } })()
                            : ""
                      }
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Pagination footer */}
            {!historyLoading && historyTotal.pages > 1 && (
              <div style={{ padding: "12px 20px", borderTop: "1px solid #e2e8f0", display: "flex", alignItems: "center", justifyContent: "space-between", background: "#f8fafc" }}>
                <button
                  onClick={() => fetchHistory(historyPage - 1)}
                  disabled={historyPage <= 1}
                  style={{ padding: "6px 14px", borderRadius: "8px", border: "1px solid #e2e8f0", background: "#fff", fontWeight: 700, fontSize: "13px", color: historyPage <= 1 ? "#cbd5e1" : "#1b8e8e", cursor: historyPage <= 1 ? "not-allowed" : "pointer" }}
                >
                  ← Prev
                </button>
                <span style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}>
                  Page {historyPage} of {historyTotal.pages}
                  <span style={{ color: "#94a3b8", fontWeight: 400, marginLeft: "6px" }}>({historyTotal.total} records)</span>
                </span>
                <button
                  onClick={() => fetchHistory(historyPage + 1)}
                  disabled={historyPage >= historyTotal.pages}
                  style={{ padding: "6px 14px", borderRadius: "8px", border: "1px solid #e2e8f0", background: "#fff", fontWeight: 700, fontSize: "13px", color: historyPage >= historyTotal.pages ? "#cbd5e1" : "#1b8e8e", cursor: historyPage >= historyTotal.pages ? "not-allowed" : "pointer" }}
                >
                  Next →
                </button>
              </div>
            )}
          </div>
        </>
      )}

      <style>{`
        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
        .spinner { width: 20px; height: 20px; border: 3px solid rgba(54, 192, 255, 0.2); border-top: 3px solid #36c0ff; border-radius: 50%; animation: spin 0.8s linear infinite; }
        @keyframes slide { from { transform: translateX(100%); } to { transform: translateX(0); } }
      `}</style>
    </div>
  );
}

// Shared two-column comparison layout — used by both Compare Mode 1 and 2
function CompareColumns({ cols, data }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px", marginBottom: "20px" }}>
      {cols.map(col => {
        const d = data[col.key] || {};
        return (
          <div key={col.key} style={{ background: col.bg, borderRadius: "12px", border: `1px solid ${col.border}`, overflow: "hidden" }}>
            {/* Column header */}
            <div style={{ padding: "14px 18px", borderBottom: `1px solid ${col.border}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <div style={{ fontSize: "12px", fontWeight: 800, color: col.color, textTransform: "uppercase", letterSpacing: "0.7px" }}>{col.label}</div>
                <div style={{ fontSize: "11px", color: "#94a3b8", marginTop: "2px" }}>{col.subtitle}</div>
              </div>
              {d.behavior_tag && (
                <span style={{ fontSize: "10px", fontWeight: 700, padding: "3px 9px", borderRadius: "20px", background: "#fff", color: col.color, border: `1px solid ${col.border}` }}>
                  {d.behavior_tag}
                </span>
              )}
            </div>

            {/* Nudge text */}
            <div style={{ padding: "16px 18px" }}>
              <div style={{ fontSize: "10px", fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.6px", marginBottom: "8px" }}>Nudge</div>
              <div style={{ fontSize: "14px", color: "#1e293b", lineHeight: "1.65", background: "#fff", borderRadius: "8px", padding: "14px", border: "1px solid #e2e8f0", position: "relative" }}>
                <span dangerouslySetInnerHTML={{ __html: (d.nudge_text || "").replace(/\n/g, "<br/>") }} />
                <button
                  onClick={() => navigator.clipboard.writeText(d.nudge_text || "")}
                  style={{ position: "absolute", top: "8px", right: "8px", background: "#f1f5f9", border: "1px solid #e2e8f0", borderRadius: "6px", padding: "3px 8px", fontSize: "11px", color: "#64748b", cursor: "pointer", fontWeight: 600 }}
                >Copy</button>
              </div>
            </div>

            {/* Sub-questions accordion */}
            {Array.isArray(d.sub_questions) && d.sub_questions.length > 0 && (
              <div style={{ padding: "0 18px 12px" }}>
                <details>
                  <summary style={{ fontSize: "11px", fontWeight: 700, color: col.color, cursor: "pointer", textTransform: "uppercase", letterSpacing: "0.6px" }}>
                    Sub-Questions ({d.sub_questions.filter(q => q.trim()).length})
                  </summary>
                  <div style={{ margin: "8px 0 0 0", fontSize: "13px", color: "#475569", lineHeight: "1.6", display: "flex", flexDirection: "column", gap: "4px" }}>
                    {d.sub_questions.filter(q => q.trim()).map((q, i) => <div key={i}>{q}</div>)}
                  </div>
                </details>
              </div>
            )}

            {/* Sub-answers (final context) accordion */}
            {typeof d.final_context === "string" && d.final_context.trim() && (
              <div style={{ padding: "0 18px 16px" }}>
                <details>
                  <summary style={{ fontSize: "11px", fontWeight: 700, color: col.color, cursor: "pointer", textTransform: "uppercase", letterSpacing: "0.6px" }}>
                    Sub-Answers
                  </summary>
                  <pre style={{ margin: "8px 0 0 0", fontSize: "12px", color: "#475569", lineHeight: "1.65", background: "#fff", borderRadius: "8px", padding: "12px", border: "1px solid #e2e8f0", whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                    {d.final_context}
                  </pre>
                </details>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}


// Debug row sub-component
function DebugRow({ label, value, mono }) {
  return (
    <div style={{ background: "#f8fafc", borderRadius: "8px", padding: "12px 14px", border: "1px solid #e2e8f0" }}>
      <div style={{ fontSize: "10px", fontWeight: 800, color: "#64748b", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "6px" }}>{label}</div>
      <pre style={{ margin: 0, fontSize: "13px", color: "#1e293b", whiteSpace: "pre-wrap", fontFamily: mono ? "'Courier New', monospace" : "inherit" }}>{value}</pre>
    </div>
  );
}

// Styles
const cardStyle = { backgroundColor: "white", borderRadius: "16px", padding: "24px", marginBottom: "20px", boxShadow: "0 4px 15px rgba(0,0,0,0.05)", position: "relative", overflow: "hidden", border: "1px solid #e2e8f0" };
const displayBox = { backgroundColor: "#f8fafc", padding: "20px", borderRadius: "10px", border: "1px solid #e2e8f0", minHeight: "80px", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "17px", textAlign: "center", color: "#1e293b" };
const labelStyle = { color: "#ef4444", fontSize: "11px", letterSpacing: "1px", textTransform: "uppercase", marginBottom: "12px", fontWeight: "700" };
const controlsGrid = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "15px", marginBottom: "20px" };
const inputGroup = { backgroundColor: "white", padding: "15px", borderRadius: "12px", border: "1px solid #e2e8f0" };
const inputLabel = { fontSize: "10px", fontWeight: "800", color: "#64748b", textTransform: "uppercase", marginBottom: "5px", display: "block" };
const modernSelect = { width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "14px" };
const promptArea = { width: "97%", height: "130px", padding: "15px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "14px", resize: "none" };
const historyBtn = { backgroundColor: "#f1f5f9", color: "#1e293b", border: "1px solid #e2e8f0", borderRadius: "10px", fontWeight: "bold" };
const overlayStyle = { position: "fixed", top: 0, left: 0, width: "100%", height: "100%", backgroundColor: "rgba(0,0,0,0.3)", zIndex: 1000 };
const historyPanel = { position: "fixed", top: 0, right: 0, width: "400px", height: "100vh", backgroundColor: "white", zIndex: 2000, display: "flex", flexDirection: "column", animation: "slide 0.3s ease-out" };
const historyHeader = { padding: "20px", display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "#1b8e8e", color: "white" };
const closeBtn = { background: "none", border: "none", color: "white", fontSize: "28px", cursor: "pointer" };
