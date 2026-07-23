import './AgentForm.css';

import React, {
  useEffect,
  useState,
} from 'react';

import axios from 'axios';
import {
  useNavigate,
  useParams,
} from 'react-router-dom';

import TopBar from '../components/TopBar'; // <-- import TopBar
import { BACKEND_API } from '../config';
import { authFetch } from '../utils/authFetch';
import AgentSidebar from './AgentSidebar';

const AgentForm = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const [formData, setFormData] = useState({
    name: "",
    age: "",
    gender: "",
    race: "",
    weight: "",
    // weight_to: "",
    weight_change_type: "",
    weight_freq: "",
    weight_changed_from: "",
    weight_changed_to: "",
    hr_range_id: "",
    heart_rate_label: "",
    bp_range_id: "",
    bp_label: "",
    step_range_id: "",
    step_label: "",
    spo2_range_id: "",
    spo2_label: "",
    total_sleep_from:"",
    total_sleep_to:"",
    hr_freq: "",
    bp_freq: "",
    sleep_freq: "",
    step_freq: "",
    spo2_freq: "",
    agent_duration: "",
    medication: "",
    diagnosed: "",
    neuroticism: "",
    openness: "",
    agreeableness: "",
    conscientiousness: "",
    extroversion: "",
  });
  const [hrOptions, setHrOptions] = useState([]);
  const [bpOptions, setBpOptions] = useState([]);
  const [stepOptions, setStepOptions] = useState([]);
  const [spo2Options, setSpo2Options] = useState([]);

  const [agentData, setAgentData] = useState([]);
  const [selectedAgent, setSelectedAgent] = useState(null);
  const [showAgentList, setShowAgentList] = useState(false);
  const [allAgents, setAllAgents] = useState([]);
  const token = localStorage.getItem("token");
  const [sleepRanges, setSleepRanges] = useState({});
  // Fetch all agents for the modal table
  const fetchAllAgents = () => {
    authFetch(`${BACKEND_API}/agents`)
      .then((res) => res.json())
      .then((data) => setAllAgents(data.agents || []));
  };

  useEffect(() => {
    if (showAgentList) {
      fetchAllAgents();
    }
  }, [showAgentList]);

  useEffect(() => {
 const fetchSleepRanges = async () => {
  try {
    const res = await axios.get(`${BACKEND_API}/sleep-ranges`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    console.log("Sleep ranges:", res.data);

    setSleepRanges(res.data);

    // Autofill form fields from API
    setFormData((prev) => ({
      ...prev,
      sleep_deep_from: res.data["Deep Sleep"]?.min || "",
      sleep_deep_to: res.data["Deep Sleep"]?.max || "",

      sleep_light_from: res.data["Light Sleep"]?.min || "",
      sleep_light_to: res.data["Light Sleep"]?.max || "",

      sleep_middle_from: res.data["Middle Sleep"]?.min || "",
      sleep_middle_to: res.data["Middle Sleep"]?.max || "",
    }));

  } catch (err) {
    console.error("❌ Error fetching sleep ranges:", err);
  }
};
    const fetchAgents = async () => {
      try {
        const res = await axios.get(`${BACKEND_API}/agents`,{
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
        console.log("✅ Agents fetched:", res.data);

        // ✅ Extract agents array correctly
        const agentsList = res.data.agents || [];

        setAgentData(agentsList);
      } catch (err) {
        console.error("❌ Error fetching agents:", err);
      }
    };
    fetchAgents();
    fetchSleepRanges();
  }, []);
  useEffect(() => {
    const fetchAgent = async () => {
      try {
        const res = await axios.get(`${BACKEND_API}/agents/${id}`,{
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
        if (res.data) {
          setFormData(res.data);
          if (res.data.age) {
            await AgehandleChange({ target: { name: "age", value: res.data.age } });
          }

          // ✅ after HR options load, preselect based on saved label
          if (res.data.heart_rate_label) {
            setFormData(prev => ({
              ...prev,
              heart_rate_label: res.data.heart_rate_label
            }));
          }
           if (res.data.bp_label) {
            setFormData(prev => ({
              ...prev,
              bp_label: res.data.bp_label
            }));
          }
           if (res.data.step_label) {
            setFormData(prev => ({
              ...prev,
              step_label: res.data.step_label
            }));
          }
           if (res.data.spo2_label) {
            setFormData(prev => ({
              ...prev,
              spo2_label: res.data.spo2_label
            }));
          }
        }
      } catch (err) {
        console.error("❌ Error fetching agent:", err);
      }
    };
    if (id) {
      fetchAgent();
    }
  }, [id]);

  // 🟩 Common change handler
  const handleChange = (e) => {
    // Use functional update to avoid stale state issues
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };
  useEffect(() => {
    spo2handleChange();
  }, []);
  const spo2handleChange = async (e) => {
    try {
      const spo2res = await axios.get(`${BACKEND_API}/spo2-range`);
      if (spo2res.status === 200 && spo2res.data) {

        const spo2Options = spo2res.data.map((item) => ({
          id: item.id,
          label: `${item.status} (${item.spo2_min}–${item.spo2_max}%) [Typical: ${item.typical_min}–${item.typical_max}%]`,
        }));

        setSpo2Options(spo2Options);
        setFormData((prev) => ({
          ...prev,
          spo2_range: spo2Options[0]?.label || "",
          spo2_range_id: spo2Options[0]?.id || null,
        }));
      }
    } catch (err) {
      console.error("❌ Error fetching SpO₂ ranges:", err);
    }
  };

  // 🟩 Age change handler — auto-fetch heart rate range
  const AgehandleChange = async (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));

    if (name === "age" && value) {
      try {
        // Fetch ranges based on age
        const hrRes = await axios.get(`${BACKEND_API}/heart-rate-range/${value}`);
        if (hrRes.data) {
          const d = hrRes.data;
          setHrOptions([
            { id: d.id, label: `Normal (${d.normal_range_min}–${d.normal_range_max} bpm)`, value: 'Normal', min: d.normal_range_min, max: d.normal_range_max },
            { id: d.id, label: `Low RHR (${d.low_rhr_min}–${d.low_rhr_max} bpm)`, value: 'Low', min: d.low_rhr_min, max: d.low_rhr_max },
            { id: d.id, label: `High RHR (${d.high_rhr_min}-${d.high_rhr_max} bpm)`, value: 'High', min: d.high_rhr_min, max: d.high_rhr_max }
          ]);
          setFormData(prev => ({
            ...prev,
            hr_range_id: d.id,
            heart_rate_label:value,
          }));
        }
        const bpRes = await axios.get(`${BACKEND_API}/bp-range/${value}`);
        if (bpRes.data) {
          const d = bpRes.data;
          setBpOptions([
            { id: d.id, label: `Normal sys(${d.normal_sys_min}-${d.normal_sys_max})–dia(${d.normal_dia_min}-${d.normal_dia_max})`, value: 'Normal', min: d.normal_sys_max, max: d.normal_dia_max },
            { id: d.id, label: `Elevated sys(${d.elevated_sys_min}-${d.elevated_sys_max})–dia(${d.elevated_dia_min}-${d.elevated_dia_max})`, value: 'Elevated', min: d.elevated_sys_max, max: d.elevated_dia_max },
            { id: d.id, label: `Stage 1 sys(${d.stage1_sys_min}-${d.stage1_sys_max})–dia(${d.stage1_dia_min}-${d.stage1_sys_max})`, value: 'Stage 1', min: d.stage1_sys_max, max: d.stage1_dia_max },
            { id: d.id, label: `Stage 2 sys(${d.stage2_sys_max}-${d.stage2_sys_max})–dia(${d.stage2_dia_max}-${d.stage2_dia_max})`, value: 'Stage 2', min: d.stage2_sys_max, max: d.stage2_dia_max },
            { id: d.id, label: `Crisis sys(${d.crisis_sys_max}-${d.crisis_sys_max})–dia(${d.crisis_dia_max}-${d.crisis_dia_max})`, value: 'Crisis', min: d.crisis_sys_max, max: d.crisis_dia_max }
          ]);
          setFormData(prev => ({
            ...prev,
            bp_range_id: d.id,
            bp_label: value,
          }));
        }
        const stepRes = await axios.get(`${BACKEND_API}/step-range/${value}`);
        if (stepRes.data) {
          const d = stepRes.data;
          setStepOptions([
            { id: d.id, label: `Sedentary (${d.sedentary_min}–${d.sedentary_max} steps)`, value: 'Sedentary', min: d.sedentary_min, max: d.sedentary_max },
            { id: d.id, label: `Moderately (${d.active_min}–${d.active_max} steps)`, value: 'Moderately', min: d.active_min, max: d.active_max },
            { id: d.id, label: `Highly Active (${d.highly_active_min}-${d.highly_active_max} steps)`, value: 'Highly Active', min: d.highly_active_min, max: d.highly_active_max }
          ]);
          setFormData(prev => ({
            ...prev,
            step_range_id: d.id,
            step_label: value,
          }));
        }
        const spo2Res = await axios.get(`${BACKEND_API}/spo2-range`);
        if (spo2Res.data) {
          setSpo2Options(spo2Res.data.map(item => ({
            id: item.id,
            label: `${item.status} (${item.spo2_min}–${item.spo2_max}%) [Typical: ${item.typical_min}–${item.typical_max}%]`,
            value: item.status,
            min: item.spo2_min,
            max: item.spo2_max
          })));
          setFormData(prev => ({
            ...prev,
            spo2_range: spo2Options[0]?.label || "",
            spo2_range_id: spo2Options[0]?.id || null,
          }));
        }
      } catch (err) {
        console.error("❌ Error fetching ranges:", err);
        setHrOptions([]);
        setBpOptions([]);
        setStepOptions([]);
        setSpo2Options([]);
        setFormData((prev) => ({
          ...prev,
          hr_range_id: "",
          heart_rate_label: "",
          bp_range_id: "",
          bp_label: "",
          step_range_id: "",
          step_label: "",
          spo2_range_id: "",
          spo2_label: ""
        }));
      }
    }
  };

  const handleAgentSelect = (agentId) => {
    setSelectedAgent(agentId);
    navigate(`/agents/${agentId}`);
  };

  // Settings menu actions for TopBar
  const handleTopBarMenu = (menu) => {
    if (menu === "logout") {
      alert("Logged out!");
      navigate("/login");
    } else if (menu === "hr") {
      navigate("/settings", { state: { tab: "hr" } });
    } else if (menu === "bp") {
      navigate("/settings", { state: { tab: "bp" } });
    } else if (menu === "spo2") {
      navigate("/settings", { state: { tab: "spo2" } });
    }
    else if (menu === "sleep") {
      navigate("/settings", { state: { tab: "sleep" } });
    }
  };

  // Edit agent: navigate to edit form
  const handleEdit = (agentId) => {
    setShowAgentList(false);
    navigate(`/agents/${agentId}`);
  };

  // Delete agent: remove from backend and update list
  const handleDelete = async (agentId) => {
    if (window.confirm("Are you sure you want to delete this agent?")) {
      await fetch(`${BACKEND_API}/agents/${agentId}`, { method: "DELETE" });
      fetchAllAgents();
      if (selectedAgent === agentId) setSelectedAgent(null);
    }
  };

   const handleSubmit = async (e) => {
    e.preventDefault();

    // Required field validation
    const missingFields = [];
    if (!formData.age) missingFields.push("Age");
    if (!formData.hr_range_id) missingFields.push("Heart Rate Range (please enter Age first)");
    if (!formData.bp_range_id) missingFields.push("BP Range (please enter Age first)");
    if (!formData.step_range_id) missingFields.push("Steps/Day Range (please enter Age first)");
    if (!formData.spo2_range_id) missingFields.push("SpO₂ Range");

    if (missingFields.length > 0) {
      alert(
        "Please complete the following required fields before saving:\n\n" +
        missingFields.map((f, i) => `  ${i + 1}. ${f}`).join("\n")
      );
      return;
    }

    // Prevent submit if traits total is not exactly 100
    if (getTraitsTotal() !== 100) {
      alert("Personality traits total must be exactly 100%.");
      return;
    }

    try {
      const payload = {
        ...formData,
        age: parseInt(formData.age) || 0,
        weight: parseFloat(formData.weight) || 0,
        // weight_to: parseFloat(formData.weight_to) || null,
        weight_freq: parseInt(formData.weight_freq) || 0,
        weight_changed_from: parseInt(formData.weight_changed_from) || 0,
        weight_changed_to: parseInt(formData.weight_changed_to) || 0,
        hr_range_id: parseInt(formData.hr_range_id) || undefined,
        bp_range_id: parseInt(formData.bp_range_id) || undefined,
        step_range_id: parseInt(formData.step_range_id) || undefined,
        spo2_range_id: parseInt(formData.spo2_range_id) || undefined,
        heart_rate_label: formData.heart_rate_label || "",
        bp_label: formData.bp_label || "",
        step_label: formData.step_label || "",
        spo2_label: formData.spo2_label || "",
        total_sleep_from: parseFloat(formData.total_sleep_from) || 0,
        total_sleep_to: parseFloat(formData.total_sleep_to) || 0,
        hr_freq: parseInt(formData.hr_freq) || 0,
        bp_freq: parseInt(formData.bp_freq) || 0,
        sleep_freq: parseInt(formData.sleep_freq) || 0,
        step_freq: parseInt(formData.step_freq) || 0,
        spo2_freq: parseInt(formData.spo2_freq) || 0,
        agent_duration: parseInt(formData.agent_duration) || 0,
        medication: formData.medication || "",
        diagnosed: formData.diagnosed || "",
        neuroticism: formData.neuroticism === "" ? null : String(formData.neuroticism),
        openness: formData.openness === "" ? null : String(formData.openness),
        agreeableness: formData.agreeableness === "" ? null : String(formData.agreeableness),
        conscientiousness: formData.conscientiousness === "" ? null : String(formData.conscientiousness),
        extroversion: formData.extroversion === "" ? null : String(formData.extroversion),
      };
      console.log("Payload being sent:", payload);

      let response;
      if (id) {
        // 🟦 UPDATE existing agent
        response = await fetch(`${BACKEND_API}/agents/${id}/update`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else {
        response = await fetch(`${BACKEND_API}/agents/create`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      }
      if (!response.ok) {
        throw new Error(`Failed to submit: ${response.statusText}`);
      }

      const data = await response.json();
       if (id) {
      alert("Agent configuration updated successfully!");
    } else {
      alert("Agent configuration saved successfully!");
    }
      navigate("/agent-list");
    } catch (error) {
      console.error("❌ Error saving agent:", error);
      alert("Error while saving agent configuration. Check console for details.");
    }
  };
  //  const handleHrChange = (e) => {
  //   const value = e.target.value;
  //   setFormData((prev) => ({ ...prev, hr_range_id: value }));
  // };

  // const handleStepChange = (e) => {
  //   const value = e.target.value;
  //   setFormData((prev) => ({ ...prev, step_range_id: value }));
  // };
  const getTraitsTotal = () =>
    (parseInt(formData.neuroticism) || 0) +
    (parseInt(formData.openness) || 0) +
    (parseInt(formData.agreeableness) || 0) +
    (parseInt(formData.conscientiousness) || 0) +
    (parseInt(formData.extroversion) || 0);

  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh", background: "#f4f7fa" }}>
      <TopBar onMenuClick={handleTopBarMenu} />
      <div style={{ display: "flex", flex: 1, minHeight: 0 }}>
        {/* Sidebar */}
        <AgentSidebar selectedAgent={Number(id)} />
        <div className="agent-form-container">
          <div className="agent-form-header">
            <h2>Create Agent</h2>
          </div>

          <form onSubmit={handleSubmit} className="agent-form-grid">
            {/* Row 1 */}
            <div>
              <label>Agent Name</label>
              <input
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="Agent Name"
              />
            </div>

            <div>
              <label>Age</label>
              <input
                type="number"
                name="age"
                value={formData.age}
                onChange={AgehandleChange}
                placeholder="e.g. 50"
              />
            </div>

            <div>
              <label>Gender</label>
              <select name="gender" value={formData.gender} onChange={handleChange}>
                <option value="">Select Gender</option>
                <option>Male</option>
                <option>Female</option>
                <option>Other</option>
              </select>
            </div>

            <div>
              <label>Race</label>
              <select name="race" value={formData.race} onChange={handleChange}>
                <option value="">Select Race</option>
                <option>Caucasian</option>
                <option>Asian</option>
                <option>African American</option>
                <option>Hispanic</option>
                <option>Other</option>
              </select>
            </div>

            {/* Row 2 */}
            <div className="weight-inline-row">
             <div>
            <label>Weight (lbs)</label>
            <input
              type="number"
              name="weight"
              value={formData.weight}
              onChange={handleChange}
              placeholder="e.g. 132"
            />
          </div>
            <div>
              <label>Weight Change Type</label>
              <select
                name="weight_change_type"
                value={formData.weight_change_type}
                onChange={handleChange}
              >
                <option value="">Select Type</option>
                <option>Increase</option>
                <option>Decrease</option>
                <option>Random</option>
              </select>
            </div>
            <div>
              <label>Weight Change Freq (days)</label>
              <input
                type="number"
                name="weight_freq"
                value={formData.weight_freq}
                onChange={handleChange}
                placeholder="e.g. 7"
              />
            </div>
            {formData.weight_change_type && (formData.weight_change_type === "Increase" || formData.weight_change_type === "Decrease" || formData.weight_change_type === "Random") && (
              <>
                <div>
                  <label>Weight Changed From (lbs)</label>
                  <input
                    type="number"
                    name="weight_changed_from"
                    value={formData.weight_changed_from}
                    onChange={handleChange}
                    placeholder="e.g. 1"
                  />
                </div>
                <div>
                  <label>Weight Changed To (lbs)</label>
                  <input
                    type="number"
                    name="weight_changed_to"
                    value={formData.weight_changed_to}
                    onChange={handleChange}
                    placeholder="e.g. 2"
                  />
                </div>
              </>
            )}
            </div>
            <div
              id="weightChangeHint"
              style={{
                gridColumn: '1 / -1',
                color: '#0d89b8',
                WebkitBackgroundClip: 'text',
                fontSize: 13,
                fontWeight: 500,
                marginTop: 4
              }}
            >
              Weight will randomly increase or decrease by the specified value at each interval (lbs).
            </div>
            {/* Row 3 */}
            <div>
              <label>Heart Rate Range</label>
              <select
                name="heart_rate_label"
                value={formData.heart_rate_label || ""}
                onChange={e => {
                  const selected = hrOptions.find(opt => opt.value === e.target.value);
                  setFormData(prev => ({
                    ...prev,
                    heart_rate_label: selected?.value || "",
                    hr_range_id: selected?.id || ""
                  }));
                }}
              >
                <option value="">Select Range</option>
                {hrOptions.map(opt => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>


            <div>
              <label>BP Range</label>
              <select
                name="bp_label"
                value={formData.bp_label || ""}
                onChange={e => {
                  const selected = bpOptions.find(opt => opt.value === e.target.value);
                  setFormData(prev => ({
                    ...prev,
                    bp_label: selected?.value || "",
                    bp_range_id: selected?.id || ""
                  }));
                }}
              >
                <option value="">Select Range</option>
                {bpOptions.map(opt => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

            </div>
            <div>
              <label>Steps/day</label>
              <select
                name="step_label"
                value={formData.step_label || ""}
                onChange={e => {
                  const selected = stepOptions.find(opt => opt.value === e.target.value);
                  setFormData(prev => ({
                    ...prev,
                    step_label: selected?.value || "",
                    step_range_id: selected?.id || ""
                  }));
                }}
              >
                <option value="">Select Range</option>
                {stepOptions.map(opt => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label>SpO₂ Range (%)</label>
              <select
                name="spo2_label"
                value={formData.spo2_label || ""}
                onChange={e => {
                  const selected = spo2Options.find(opt => opt.value === e.target.value);
                  setFormData(prev => ({
                    ...prev,
                    spo2_label: selected?.value || "",
                    spo2_range_id: selected?.id || ""
                  }));
                }}
              >
                <option value="">Select Range</option>
                {spo2Options.map(opt => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

            </div>
            <div>
              <label className='label'>Sleep From (hrs per day)</label>
              <input 
              type='number'
                name="total_sleep_from" 
                value={formData.total_sleep_from} 
                onChange={handleChange}
                placeholder="e.g. 2"

              />
            </div>
       <div>
  <label className="label">Sleep To (hrs per day)</label>
  <input
    type="number"
    name="total_sleep_to"
    value={formData.total_sleep_to}       // bind to state
    onChange={handleChange}  
    placeholder="e.g. 10"             // update state on change
  />
</div>
            <div className="agent-row freq-info">
            <div className="freq-group">
              <label>Frequencies (per 24h)</label>
              <div className="freq-inputs">
                <div className="freq-box">
                  <small>HR</small>
                  <input
                    type="number"
                    name="hr_freq"
                    value={formData.hr_freq}
                    onChange={handleChange}
                    placeholder="e.g. 12"
                  />
                </div>
                <div className="freq-box">
                  <small>BP</small>
                  <input
                    type="number"
                    name="bp_freq"
                    value={formData.bp_freq}
                    onChange={handleChange}
                    placeholder="e.g. 12"
                  />
                  
                </div>
    
                <div className="freq-box">
                  <small>Steps</small>
                  <input
                    type="number"
                    name="step_freq"
                    value={formData.step_freq}
                    onChange={handleChange}
                    placeholder="e.g. 12"
                  />
                  
                </div>
                
                <div className="freq-box">
                   <small>SpO₂</small>
                  <input
                    type="number"
                    name="spo2_freq"
                    value={formData.spo2_freq}
                    onChange={handleChange}
                    placeholder="e.g. 12"
                  />
                </div>
              </div>
              
            </div>
            
            <div style={{ marginTop: '12px' }}>
              <label>Agent Run Duration (days)</label>
              <input
                type="number"
                name="agent_duration"
                value={formData.agent_duration}
                onChange={handleChange}
                placeholder="e.g. 7"
              />
              <small className='small-content'>
                Agent will be auto-disabled after the specified number of days from activation.
                Leave blank to run indefinitely.
              </small>
            </div>
            <div class="field-box">
            <label>On Medication</label>
            <select name="medication" required onChange={handleChange} value={formData.medication}>
            <option value="">Select</option>
            <option value="yes">Yes</option>
            <option value="no">No</option>
          </select>

          </div>
              <div class="field-box">
                <label>Diagnosed with Hypertension</label>
               <select name="diagnosed" required onChange={handleChange} value={formData.diagnosed}>
                <option value="">Select</option>
                <option value="Yes">Yes</option>
                <option value="No">No</option>
              </select>

              </div>
            <div style={{gridColumn: "1 / -1"}}>
              <label>Personality Traits</label>
              <div
                className="personality-traits-grid"
                style={{ display: "flex", gap: "16px", marginBottom: "10px" }}
              >
                {["neuroticism", "openness", "agreeableness", "conscientiousness", "extroversion"].map((trait) => (
                  <div style={{ flex: 1 }} key={trait}>
                    <label>
                      {trait.charAt(0).toUpperCase() + trait.slice(1).replace("ism", "ism (%)").replace("ness", "ness (%)")}
                    </label>
                    <input
                      type="number"
                      name={trait}
                      min={0}
                      max={100}
                      step={1}
                      value={formData[trait]}
                      onChange={handleChange}
                      placeholder="0-100"
                      disabled={
                        (() => {
                          const total = getTraitsTotal();
                          return total >= 100 && (parseInt(formData[trait]) || 0) === 0;
                        })()
                        }
                      />
                      </div>
                    ))}
                    </div>
                    <div
                    style={{
                      color: getTraitsTotal() !== 100 ? "#b91c1c" : "#166534",
                      fontWeight: 600,
                      marginBottom: 8,
                      fontSize: 15,
                      background: "#f9fafb",
                      borderRadius: 4,
                      padding: "6px 12px",
                      border: getTraitsTotal() !== 100 ? "1px solid #fca5a5" : "1px solid #bbf7d0"
                    }}
                    >
                    <span>
                      <strong>Personality Traits Total:</strong> {getTraitsTotal()}%
                    </span>
                    {getTraitsTotal() !== 100 && (
                      <span style={{ marginLeft: 8, color: "#b91c1c" }}>
                      <em>(Total must equal 100% for valid medical profiling)</em>
                      </span>
                    )}
                    {getTraitsTotal() === 100 && (
                      <span style={{ marginLeft: 8, color: "#166534" }}>
                      <em>(Ready for medical assessment)</em>
                      </span>
                    )}
                    </div>
                    <div style={{ fontSize: 13, color: "#64748b", marginBottom: 4 }}>
                    <span>
                      <strong>Note:</strong> Personality trait percentages must sum to exactly 100% to ensure accurate medical emulation and profiling.
                    </span>
                    </div>
                  </div>
                  </div>
                  
                  {/* Buttons */}
            <div className="form-buttons">
              <button type="submit">{id ? "Update" : "Save"}</button>
              <button type="button" onClick={() => navigate("/agent-list")}>
                Back
              </button>
            </div>
          </form>

        </div>
      </div>
    </div>
  );
};

export default AgentForm;
