import React, {
  useEffect,
  useState,
} from 'react';

import axios from 'axios';
import { useNavigate } from 'react-router-dom';

import { BACKEND_API } from '../config';
import logo from '../media/app_logo.png';
import AgentSidebar from './AgentSidebar'; // adjust path if needed

const Dashboard = () => {
  // const [agents, setAgents] = useState([]); // List of agents for sidebar
  const [agentData, setAgentData] = useState([]); // Full agent data for table
  const [selectedAgent, setSelectedAgent] = useState(null);
  const navigate = useNavigate()
  const handleEdit = (id) => {
    navigate(`/agents/${id}`);
  };
useEffect(() => {
  const fetchAgents = async () => {
    try {
      const res = await axios.get(`${BACKEND_API}/agents`);
      console.log("✅ Agents fetched:", res.data);

      // ✅ Extract agents array correctly
      const agentsList = res.data.agents || [];

      setAgentData(agentsList);
    } catch (err) {
      console.error("❌ Error fetching agents:", err);
    }
  };

  const fetchAgentsdata = async () => {
    try {
      const res = await axios.get(`${BACKEND_API}/agents`);
      console.log("✅ Agents fetched:", res.data);

      // ✅ Extract agents array correctly
      const agentsList = res.data.agents || [];

      setAgentData(agentsList);
    } catch (err) {
      console.error("❌ Error fetching agents:", err);
    }
  };
  fetchAgents();
  fetchAgentsdata();
}, []);
  // ✅ Event Handlers
  const handleStatusToggle = (id) => alert(`Toggled status for Agent ${id}`);
  // const handleEdit = (id) => alert(`Edit Agent ${id}`);
  const handleDelete = (id) => alert(`Delete Agent ${id}`);
  const handleHistory = (id) => alert(`View history for Agent ${id}`);

  // ✅ Filter data for selected agent
  const filteredData = selectedAgent
    ? agentData.filter((item) => item.id === selectedAgent)
    : [];

    const handleAgentSelect = (agentId) => {

  setSelectedAgent(agentId);
  navigate(`/dashboard`);
};
  return (
    <div style={{ display: "flex", height: "100vh" }}>
    {/* Sidebar */}
    <AgentSidebar
      agents={agentData}
      selectedAgent={selectedAgent}
      onSelect={handleAgentSelect}
    />

      {/* Main Dashboard */}
      <div style={{ flex: 1, padding: "20px" }}>
         <img
          src={logo}
          alt="Logo"
          style={{ width: "120px", display: "block", marginBottom: "10px" }}
        />
        <h1>HealthNudge Agent Emulation Dashboard</h1>
        {selectedAgent ? (
          <>
            <h2>Agent {selectedAgent} Data Table</h2>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                marginTop: "20px",
              }}
            >
              <thead>
                <tr style={{ backgroundColor: "#f0f0f0" }}>
                  <th>Agent Name</th>
                  <th>Age</th>
                  <th>Gender</th>
                  <th>Race</th>
                  <th>Weight From</th>
                  <th>Weight To</th>
                  <th>Weight Type</th>
                  <th>Weight Freq</th>
                  <th>HR Range</th>
                  <th>BP Range</th>
                  <th>Steps</th>
                  <th>SpO₂</th>
                  <th>Deep Sleep From</th>
                  <th>Deep Sleep To</th>
                  <th>Light Sleep From</th>
                  <th>Light Sleep To</th>
                  <th>Middle Sleep From</th>
                  <th>Middle Sleep To</th>
                  <th>Data Freq</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredData.length > 0 ? (
                  filteredData.map((item) => (
                    <tr key={item.id}>
                      <td>{item.name}</td>
                      <td>{item.age}</td>
                      <td>{item.gender}</td>
                      <td>{item.race}</td>
                      <td>{item.weight_from}</td>
                      <td>{item.weight_to}</td>
                      <td>{item.weight_change_type}</td>
                      <td>{item.weight_freq}</td>
                      <td>{item.hr_range_id}</td>
                      <td>{item.bp_range_id}</td>
                      <td>{item.step_range_id}</td>
                      <td>{item.spO2_range_id}</td>
                      <td>{item.sleep_deep_from}</td>
                      <td>{item.sleep_deep_to}</td>
                      <td>{item.sleep_light_from}</td>
                      <td>{item.sleep_light_to}</td>
                      <td>{item.sleep_middle_from}</td>
                      <td>{item.sleep_middle_to}</td>
                      <td>{item.agent_duration}</td>
                      <td>
                        <input
                          type="checkbox"
                          checked={item.status}
                          onChange={() => handleStatusToggle(item.id)}
                        />
                      </td>
                      <td>
                      <button
                        onClick={() => handleEdit(item.id)}
                        style={{
                          background: "purple",
                          color: "#fff",
                          marginRight: "5px",
                        }}
                      >
                        Edit
                      </button>
                        {/* <button
                          onClick={() => handleEdit(item.id)}
                          style={{
                            background: "purple",
                            color: "#fff",
                            marginRight: "5px",
                          }}
                        >
                          Edit
                        </button> */}
                        <button
                          onClick={() => handleDelete(item.id)}
                          style={{
                            background: "red",
                            color: "#fff",
                            marginRight: "5px",
                          }}
                        >
                          Delete
                        </button>
                        <button
                          onClick={() => handleHistory(item.id)}
                          style={{
                            background: "skyblue",
                            color: "#000",
                          }}
                        >
                          History
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="20" style={{ textAlign: "center" }}>
                      No data found for this agent.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </>
        ) : (
          <p style={{ marginTop: "20px" }}>
            Click an Agent button to view details.
          </p>
        )}
      </div>
    </div>
  );
};

export default Dashboard;
