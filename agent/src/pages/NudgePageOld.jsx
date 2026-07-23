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
  // { label: "Last 2 days", value: 2 },
  // { label: "Last 7 days", value: 7 },
  // { label: "Last 14 days", value: 14 },
  // { label: "Last 21 days", value: 21 },
  // { label: "Last 28 days", value: 28 },
  // { label: "All data", value: 9999 },
];

export default function NudgePage({ submitEndpoint = "/nudge/submit" }) {
  const [agents, setAgents] = useState([]);
  const [selectedAgent, setSelectedAgent] = useState("");
  const [staticQueryId, setStaticQueryId] = useState("");
  const [queryText, setQueryText] = useState("");
  const [nudge, setNudge] = useState("");
  const [days, setDays] = useState(7);
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [agentsLoading, setAgentsLoading] = useState(true);
  const [promptLoading, setPromptLoading] = useState(false);
  const [nudgeData, setNudgeData] = useState(null);
  const [testAgentData, setTestAgentData] = useState(null);
  const [directNudge, setDirectNudge] = useState(false);
  const [showDetails, setShowDetails] = useState(true); // <-- Switch for details
  const [activeTab, setActiveTab] = useState("nudge"); // "nudge", "questions", "docs", "context"
  const [k, setK] = useState(3); // <-- Add k state
  const [agentDataFormat, setAgentDataFormat] = useState("json"); // "json" or "text"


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
        // Mark test agents for UI
        const testAgentOptions = testAgents.map(a => ({
          ...a,
          isTest: true
        }));
        setAgents([...testAgentOptions, ...realAgents]);
      })
      .catch(err => console.error("Agent load error", err))
      .finally(() => setAgentsLoading(false));
  }, []);

  // Fetch test agent data if selected
  useEffect(() => {
    if (selectedAgent && selectedAgent.startsWith("test:")) {
      axios.get(`${NUDGE_API}/test-agents/${selectedAgent}`)
        .then(res => setTestAgentData(res.data))
        .catch(() => setTestAgentData(null));
      // Auto-select and lock days to 1 for test agents
      setDays(1);
    } else {
      setTestAgentData(null);
    }
  }, [selectedAgent]);

  // Generate prompt for both real and test agents
  const generatePrompt = useCallback(() => {
    if (selectedAgent || staticQueryId) {
      setPromptLoading(true);
      const token = localStorage.getItem("token");
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      // Test agent: build prompt locally
      // alert(selectedAgent);
      // alert(testAgentData);
      if (selectedAgent && selectedAgent.startsWith("test:") && testAgentData) {
        const agent = testAgentData;
        // Compose prompt (same as backend)
        const sleepTotal = agent.one_day_metrics?.sleep?.total || "0";
        const sleepHours = parseFloat(String(sleepTotal).replace("h", "")) || 0;
        let prompt = `Produce a short Cognitive Behavioral Therapy Message for a person named ${agent.agent_name?.charAt(0).toUpperCase() + agent.agent_name?.slice(1) || ""} ` +
          `using their health and persona data from the last ${days} days. ` +
          `Focus on actionable, empathetic advice relevant to their blood pressure, steps, sleep, and psychological profile. `;
        if (agentDataFormat === "json") {
          prompt += `Use the agent data provided below in JSON format.\n\nAgent Data:\n${JSON.stringify(agent, null, 2)}`;
          prompt+="\n\nPresent the cognitive based therapy message in text paragraph form only\n";
        } else {
          // English text format
          prompt += `Here is the agent data:\n\n`;
          prompt += `Name: ${agent.agent_name}\n`;
          prompt += `Diagnosed Hypertension: ${agent.clinical_status?.diagnosed_hypertension}\n`;
          prompt += `On Medication: ${agent.clinical_status?.on_medication}\n`;
          prompt += `Blood Pressure: ${agent.one_day_metrics?.blood_pressure?.map(bp => `${bp.time}: ${bp.value}`).join(", ")}\n`;
          prompt += `Heart Rate: ${agent.one_day_metrics?.heart_rate?.map(hr => `${hr.time}: ${hr.bpm} bpm`).join(", ")}\n`;
          prompt += `Sleep (Deep/Light/Middle/Total): ${agent.one_day_metrics?.sleep?.deep}, ${agent.one_day_metrics?.sleep?.light}, ${agent.one_day_metrics?.sleep?.middle}, ${agent.one_day_metrics?.sleep?.total}\n`;
          prompt += `Steps: ${agent.one_day_metrics?.steps}\n`;
          prompt += `Persona Traits: ${Object.entries(agent.persona_traits || {}).map(([k, v]) => `${k}: ${v}`).join(", ")}\n`;
          prompt+="\n\nPresent the cognitive based therapy message in text paragraph form only\n";
        }
        setQueryText(prompt);
        setPromptLoading(false);
      } else {
        if (!selectedAgent.startsWith("test:")) {
          // Real agent: fetch prompt from backend
          const params = {
            agent_id: selectedAgent || 0,
            days: days,
            format: agentDataFormat // Pass format to backend
          };
          if (staticQueryId) {
            params.static_id = parseInt(staticQueryId);
          }
          axios.get(`${NUDGE_API}/nudge/test-queries`, { params, headers })
            .then(res => setQueryText(res.data.query))
            .catch(err => {
              console.error("Query generation error", err);
              setQueryText("");
            })
            .finally(() => setPromptLoading(false));
        }
      }
    } else {
      setQueryText("");
    }
  }, [selectedAgent, staticQueryId, days, testAgentData, agentDataFormat]);

  useEffect(() => {
    generatePrompt();
  }, [generatePrompt]);

  // History fetching (skip for test agents)
  useEffect(() => {
    if (selectedAgent && !selectedAgent.startsWith("test:")) {
      const token = localStorage.getItem("token");
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      axios.get(`${NUDGE_API}/nudge/agent/${selectedAgent}/nudges`, { headers })
        .then(res => setHistory(res.data))
        .catch(() => setHistory([]));
    } else {
      setHistory([]);
    }
  }, [selectedAgent, nudge]);

  // Submit handler: for test agent, send prompt as-is, for real agent, as usual
  const handleSubmit = async () => {
    if (!queryText) return;
    setLoading(true);
    setNudgeData(null);
    const token = localStorage.getItem("token");
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    try {
      const agent_id = selectedAgent && selectedAgent.startsWith("test:") ? 0 : (selectedAgent || 0);
      const res = await axios.post(`${NUDGE_API}${submitEndpoint}`, {
        agent_id,
        query_text: queryText,
        direct_nudge: directNudge,
        k // <-- Pass k to backend
      }, { headers });

      // If direct nudge, only keep nudge_text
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

  const colors = {
    primary: "#36c0ff",
    secondary: "#1b8e8e",
    accent: "#ef4444",
    bg: "#f8fafc",
    white: "#ffffff",
    text: "#1e293b",
    muted: "#64748b",
    border: "#e2e8f0"
  };

  // Helper for tab button style
  const tabBtn = (tab) => ({
    padding: "8px 18px",
    border: "none",
    borderBottom: activeTab === tab ? `3px solid ${colors.primary}` : "3px solid transparent",
    background: "none",
    fontWeight: activeTab === tab ? 700 : 500,
    color: activeTab === tab ? colors.primary : colors.muted,
    cursor: "pointer",
    outline: "none",
    fontSize: "15px",
    marginRight: "10px",
    transition: "border-bottom 0.2s"
  });

  return (
    <div style={{ backgroundColor: colors.bg, minHeight: "100vh", fontFamily: "'Inter', sans-serif" }}>
      <TopBar />
      <div className="main-content" style={{ maxWidth: "1100px", margin: "0 auto", padding: "40px 20px" }}>
        {/* DETAILS SWITCH */}
        <div style={{ marginBottom: "10px", display: "flex", alignItems: "center", gap: "10px", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <label style={{ fontWeight: 600, fontSize: "13px", color: colors.muted }}>
              Direct Nudge
            </label>
            <input
              type="checkbox"
              checked={directNudge}
              onChange={e => {
                setDirectNudge(e.target.checked);
                setNudgeData(null);
                if (e.target.checked) setShowDetails(false); else setShowDetails(true);
                // alert(e.target.checked);
              }}
              style={{ width: "18px", height: "18px" }}
            />
          </div>
          {/* k value control */}
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <span style={{ fontWeight: 600, fontSize: "13px", color: colors.muted }}>Docs (k):</span>
            <button
              style={{
                width: 24, height: 24, borderRadius: "50%", border: "1px solid #e2e8f0", background: "#fff", color: colors.primary, fontWeight: 700, cursor: "pointer", fontSize: "16px", lineHeight: "20px", padding: 0
              }}
              onClick={() => setK(k > 1 ? k - 1 : 1)}
              disabled={k <= 1}
              tabIndex={-1}
            >-</button>
            <span style={{ minWidth: 20, textAlign: "center", fontWeight: 600 }}>{k}</span>
            <button
              style={{
                width: 24, height: 24, borderRadius: "50%", border: "1px solid #e2e8f0", background: "#fff", color: colors.primary, fontWeight: 700, cursor: "pointer", fontSize: "16px", lineHeight: "20px", padding: 0
              }}
              onClick={() => setK(k < 10 ? k + 1 : 10)}
              disabled={k >= 10}
              tabIndex={-1}
            >+</button>
          </div>
        </div>
       

        {/* NUDGE DISPLAY - LLM RESPONSE AREA */}
        <section style={cardStyle}>
          <div style={{ position: "absolute", top: 0, left: 0, width: "5px", height: "100%", backgroundColor: colors.primary }}></div>
          <h4 style={labelStyle}>RAG Generation Results</h4>
          {loading ? (
            <div style={displayBox}>
              <div className="spinner"></div> Generating Nudge...
            </div>
          ) : nudgeData ? (
            <>
              {/* Tabs */}
              <div style={{ display: "flex", borderBottom: "1px solid #e2e8f0", marginBottom: "10px" }}>
                <button style={tabBtn("nudge")} onClick={() => setActiveTab("nudge")}>CBT Nudge</button>
                {!directNudge && showDetails && (
                  <>
                    <button style={tabBtn("questions")} onClick={() => setActiveTab("questions")}>Generated Questions</button>
                    <button style={tabBtn("docs")} onClick={() => setActiveTab("docs")}>Retrieved Documents</button>
                    <button style={tabBtn("context")} onClick={() => setActiveTab("context")}>Final Context</button>
                  </>
                )}
              </div>
              {/* Tab Content */}
              <div>
                {activeTab === "nudge" && (
                  <pre style={{
                    background: "#f8fafc",
                    padding: "20px",
                    borderRadius: "10px",
                    border: "1px solid #e2e8f0",
                    fontSize: "15px",
                    color: "#1e293b",
                    whiteSpace: "pre-wrap",
                    minHeight: "120px"
                  }}>
                     <span
                          dangerouslySetInnerHTML={{
                          __html: (nudgeData.nudge_text || "")
                            .replace(/^## (.*)$/gm, '<h2 style="margin:0 0 8px 0;font-size:1.2em;">$1</h2>')
                            .replace(/^### (.*)$/gm, '<h3 style="margin:0 0 8px 0;font-size:1em;">$1</h3>')
                            .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
                            .replace(/\n/g, "<br/>")
                          }}
                        />
                  </pre>
                )}
                {!directNudge && showDetails && activeTab === "questions" && (
                  <details open>
                    <summary style={{ fontWeight: 600, fontSize: "15px", cursor: "pointer", color: colors.primary, marginBottom: "8px" }}>
                      Generated Questions
                    </summary>
                    <pre style={{
                      background: "#f8fafc",
                      padding: "16px",
                      borderRadius: "10px",
                      border: "1px solid #e2e8f0",
                      fontSize: "15px",
                      color: "#1e293b",
                      whiteSpace: "pre-wrap"
                    }}>
                      {Array.isArray(nudgeData.sub_questions) && nudgeData.sub_questions.length > 0
                        ? nudgeData.sub_questions.map((q, i) => `${q}`).join('\n')
                        : "No sub-questions generated."}
                    </pre>
                  </details>
                )}
                {!directNudge && showDetails && activeTab === "docs" && (
                  <details open>
                    <summary style={{ fontWeight: 600, fontSize: "15px", cursor: "pointer", color: colors.primary, marginBottom: "8px" }}>
                      Retrieved Documents
                    </summary>
                    <ul style={{
                      background: "#f8fafc",
                      padding: "16px",
                      borderRadius: "10px",
                      border: "1px solid #e2e8f0",
                      fontSize: "15px",
                      color: "#1e293b",
                      listStyleType: "disc",
                      marginLeft: "20px",
                      paddingLeft:"30px"
                    }}>
                      {Array.isArray(nudgeData.retrieved_docs) && nudgeData.retrieved_docs.length > 0
                        ? [...new Set(
                            nudgeData.retrieved_docs
                              .flatMap(item => Array.isArray(item.docs) ? item.docs.map(doc => doc.id) : [])
                          )].filter(Boolean).map((id, i) => <li key={i} style={{marginBottom: "4px"}}>{id}</li>)
                        : <li>No documents retrieved.</li>}
                    </ul>
                  </details>
                )}
                {!directNudge && showDetails && activeTab === "context" && (
                  <details open>
                    <summary style={{ fontWeight: 600, fontSize: "15px", cursor: "pointer", color: colors.primary, marginBottom: "8px" }}>
                      Final Context
                    </summary>
                    <pre style={{
                      background: "#f8fafc",
                      padding: "16px",
                      borderRadius: "10px",
                      border: "1px solid #e2e8f0",
                      fontSize: "15px",
                      color: "#1e293b",
                      whiteSpace: "pre-wrap"
                    }}>
                      {typeof nudgeData.final_context === "string" && nudgeData.final_context.trim()
                        ?  <span
                          dangerouslySetInnerHTML={{
                          __html: (nudgeData.final_context || "")
                            .replace(/^## (.*)$/gm, '<h2 style="margin:0 0 8px 0;font-size:1.2em;">$1</h2>')
                            .replace(/^### (.*)$/gm, '<h3 style="margin:0 0 8px 0;font-size:1em;">$1</h3>')
                            .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
                            .replace(/\n/g, "<br/>")
                          }}
                        />
                        : "No final context available."}
                    </pre>
                  </details>
                )}
              </div>
            </>
          ) : (
            <div style={displayBox}>Select a query or agent below to begin.</div>
          )}
        </section>

        {/* SEQUENTIAL CONTROLS */}
        <div style={controlsGrid}>
          <div style={inputGroup}>
            <label style={inputLabel}>Agent Data Format</label>
            <select
              style={modernSelect}
              value={agentDataFormat}
              onChange={e => setAgentDataFormat(e.target.value)}
              disabled={promptLoading}
            >
              <option value="json">JSON Format</option>
              <option value="text">Text Format</option>
            </select>
          </div>

          <div style={inputGroup}>
            <label style={inputLabel}>Test Queries</label>
            <select
              style={modernSelect}
              value={staticQueryId}
              onChange={e => {
                setStaticQueryId(e.target.value);
                // setNudgeData(null);
                if (e.target.value !== "") setSelectedAgent(""); // Mutual reset
              }}
              disabled={promptLoading}
            >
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
            <select
              style={{ ...modernSelect, opacity: agentsLoading ? 0.6 : 1 }}
              value={selectedAgent}
              disabled={agentsLoading || promptLoading}
              onChange={e => {
                // setNudgeData(null);
                setSelectedAgent(e.target.value);
                if (e.target.value !== "") setStaticQueryId(""); // Mutual reset
              }}
            >
              <option value="">{agentsLoading ? "Loading Agents..." : "-- Select Agent --"}</option>
              {agents.map(a => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </div>

          <div style={inputGroup}>
            <label style={inputLabel}>History Window</label>
            <select
              style={modernSelect}
              value={days}
              onChange={e => {
                setDays(Number(e.target.value));
                // setNudgeData(null);
              }}
              disabled={selectedAgent && selectedAgent.startsWith("test:")}
            >
              {timeOptions.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
            </select>
          </div>

          <button
            onClick={() => setShowHistory(true)}
            disabled={!selectedAgent || selectedAgent.startsWith("test:") || promptLoading}
            style={{
              ...historyBtn,
              opacity: selectedAgent && !selectedAgent.startsWith("test:") && !promptLoading ? 1 : 0.5,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              color: "#fff",
              backgroundColor: "#1b8e8e"
            }}
          >
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" style={{ display: "inline" }} xmlns="http://www.w3.org/2000/svg">
              <circle cx="10" cy="10" r="8" stroke="#fff" strokeWidth="2" fill="none" />
              <path d="M10 6v4l3 2" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            History
          </button>
        </div>

        {/* PROMPT EDITOR - PROGRAMMATIC QUERY AREA */}
        <section style={cardStyle}>
          <h4 style={labelStyle}>Programmatically Generated Prompt</h4>
          <textarea
            style={promptArea}
            value={queryText}
            onChange={e => setQueryText(e.target.value)}
            placeholder="Prompt will update automatically as you change selections above..."
            disabled={promptLoading}
          />
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "20px" }}>
            <button
              onClick={handleSubmit}
              disabled={loading || !queryText || promptLoading}
              style={{ ...submitBtn, opacity: (loading || !queryText || promptLoading) ? 0.6 : 1 }}
            >
              {(loading || promptLoading) ? "PROMPTING..." : "SUBMIT QUERY"}
            </button>
          </div>
        </section>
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
              {history.length === 0 ? <p>No history found.</p> : history.map(h => (
                <div key={h.id} style={{ marginBottom: "15px", paddingBottom: "10px", borderBottom: "1px solid #f0f0f0" }}>
                  <small style={{ color: "#888" }}>{new Date(h.created_at).toLocaleString()}</small>
                  <p style={{ fontSize: "14px", margin: "5px 0" }}><strong>Nudge:</strong> {h.nudge_text}</p>
                  {h.referenced_articles && (
                    <div style={{ fontSize: "11px", color: colors.secondary, marginTop: "4px" }}>
                      📚 Source IDs: {
                        Array.isArray(h.referenced_articles)
                          ? h.referenced_articles.join(", ")
                          : h.referenced_articles && h.referenced_articles !== "null" && h.referenced_articles !== ""
                            ? JSON.parse(h.referenced_articles).join(", ")
                            : ""
                      }
                    </div>
                  )}
                </div>
              ))}
            </div>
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

// Styles
const cardStyle = { backgroundColor: "white", borderRadius: "16px", padding: "24px", marginBottom: "20px", boxShadow: "0 4px 15px rgba(0,0,0,0.05)", position: "relative", overflow: "hidden", border: "1px solid #e2e8f0" };
const displayBox = { backgroundColor: "#f8fafc", padding: "20px", borderRadius: "10px", border: "1px solid #e2e8f0", minHeight: "80px", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "17px", textAlign: "center", color: "#1e293b" };
const labelStyle = { color: "#ef4444", fontSize: "11px", letterSpacing: "1px", textTransform: "uppercase", marginBottom: "12px", fontWeight: "700" };
const controlsGrid = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "15px", marginBottom: "20px" };
const inputGroup = { backgroundColor: "white", padding: "15px", borderRadius: "12px", border: "1px solid #e2e8f0" };
const inputLabel = { fontSize: "10px", fontWeight: "800", color: "#64748b", textTransform: "uppercase", marginBottom: "5px", display: "block" };
const modernSelect = { width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "14px" };
const promptArea = { width: "97%", height: "130px", padding: "15px", borderRadius: "10px", border: "1px solid #cbd5e1", fontSize: "14px", resize: "none" };
const submitBtn = { background: "linear-gradient(135deg, #36c0ff 0%, #1b8e8e 100%)", color: "white", padding: "12px 30px", border: "none", borderRadius: "10px", fontWeight: "bold", cursor: "pointer" };
const historyBtn = { backgroundColor: "#f1f5f9", color: "#1e293b", border: "1px solid #e2e8f0", borderRadius: "10px", fontWeight: "bold" };
const overlayStyle = { position: "fixed", top: 0, left: 0, width: "100%", height: "100%", backgroundColor: "rgba(0,0,0,0.3)", zIndex: 1000 };
const historyPanel = { position: "fixed", top: 0, right: 0, width: "400px", height: "100vh", backgroundColor: "white", zIndex: 2000, display: "flex", flexDirection: "column", animation: "slide 0.3s ease-out" };
const historyHeader = { padding: "20px", display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "#1b8e8e", color: "white" };
const closeBtn = { background: "none", border: "none", color: "white", fontSize: "28px", cursor: "pointer" };
const historyItem = { padding: "15px", borderBottom: "1px solid #f1f5f9" };

const expanderStyle = {
  border: "1px solid #e2e8f0",
  borderRadius: "8px",
  padding: "10px",
  backgroundColor: "#ffffff"
};

const summaryStyle = {
  fontWeight: "bold",
  cursor: "pointer",
  color: "#1e293b",
  outline: "none"
};