import React, {
  useEffect,
  useState,
} from 'react';

import {
  useLocation,
  useNavigate,
} from 'react-router-dom';

import { BACKEND_API } from '../config';
import { authFetch } from '../utils/authFetch';

const AgentSidebar = ({ selectedAgent }) => {
  const [agents, setAgents] = useState([]);
  const navigate = useNavigate();
  const location = useLocation();

  // Always fetch agents from backend
  useEffect(() => {
    authFetch(`${BACKEND_API}/agents`)
      .then((res) => res.json())
      .then((data) => setAgents(data.agents || []));
  }, []);

  const handleClick = (id) => {
    navigate(`/agents/${id}/generate-data`);
  };

  const selectedId = selectedAgent !== undefined && selectedAgent !== null
    ? selectedAgent
    : (() => {
        const match = location.pathname.match(/\/agents\/(\d+)/);
        return match ? Number(match[1]) : null;
      })();

  // Only show unique agent names
  const uniqueAgents = [];
  const seenNames = new Set();
  for (const agent of agents) {
    if (agent.name && !seenNames.has(agent.name)) {
      uniqueAgents.push(agent);
      seenNames.add(agent.name);
    }
  }

  return (
    <div
      style={{
        width: "200px",
        background: "#f4f4f4",
        padding: "10px",
        borderRight: "1px solid #ddd",
        height: "100vh",
        position: "relative",
        overflowY: "auto"
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h3>Agents</h3>
      </div>
      <div style={{ marginTop: "12px" }}>
        {uniqueAgents.length > 0 ? (
          uniqueAgents.map((agent) => (
            <button
              key={agent.id}
              style={{
                display: "block",
                width: "100%",
                marginBottom: "6px",
                padding: "10px 8px",
                background: selectedId === agent.id
                  ? "linear-gradient(135deg, #36c0ff 0%, #26eecf 100%)"
                  : "#fff",
                color: selectedId === agent.id ? "#fff" : "#222",
                border: selectedId === agent.id ? "2px solid #36c0ff" : "1px solid #ccc",
                borderRadius: "5px",
                fontWeight: selectedId === agent.id ? "bold" : "normal",
                textAlign: "left",
                cursor: "pointer",
                transition: "background 0.15s, color 0.15s, border 0.15s"
              }}
              onClick={() => handleClick(agent.id)}
            >
              {agent.name}
            </button>
          ))
        ) : (
          <p>No agents found.</p>
        )}
      </div>
    </div>
  );
};

export default AgentSidebar;
