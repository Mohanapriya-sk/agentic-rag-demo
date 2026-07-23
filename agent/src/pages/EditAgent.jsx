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

import TopBar from '../components/TopBar';
import { BACKEND_API } from '../config';
import AgentSidebar from './AgentSidebar';

const EditAgent = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    name: "",
    age: "",
    gender: "",
    race: "",
    weight_from: "",
    weight_to: "",
    weight_change_type: "",
    weight_freq: "",
    hr_range_id: "",
    heart_rate_label: "",
    bp_range_id: "",
    bp_label: "",
    step_range_id: "",
    step_label: "",
    spo2_range_id: "",
    spo2_label: "",
    sleep_deep_from: "",
    sleep_deep_to: "",
    sleep_light_from: "",
    sleep_light_to: "",
    sleep_middle_from: "",
    sleep_middle_to: "",
    hr_freq: "",
    bp_freq: "",
    sleep_freq: "",
    step_freq: "",
    spo2_freq: "",
    agent_duration: "",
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

  useEffect(() => {
    fetch(`${BACKEND_API}/agents`)
      .then((res) => res.json())
      .then((data) => setAgentData(data.agents || []));
  }, []);

  // Fetch agent details and populate dropdowns
  useEffect(() => {
    const fetchAgent = async () => {
      try {
        const res = await axios.get(`${BACKEND_API}/agents/${id}`);
        if (res.data) {
          // Normalize all null/undefined to ""
          const normalized = {};
          Object.keys(formData).forEach(key => {
            normalized[key] = res.data[key] ?? "";
          });
          setFormData(normalized);

          // Fetch dropdown options based on agent's age and set correct label
          if (res.data.age) {
            await fetchDropdownsByAge(res.data.age, res.data);
          }
        }
      } catch (err) {
        console.error("❌ Error fetching agent:", err);
        alert("Failed to load agent data.");
      }
    };
    fetchAgent();
  }, [id]);

  // Fetch dropdowns and set selected values
  const fetchDropdownsByAge = async (age, agent = {}) => {
    try {
      // Heart Rate
      const hrRes = await axios.get(`${BACKEND_API}/heart-rate-range/${age}`);
      if (hrRes.data) {
        const d = hrRes.data;
        const options = [
          { id: d.id, label: `Normal (${d.normal_range_min}–${d.normal_range_max} bpm)`, value: 'Normal' },
          { id: d.id, label: `Low RHR (${d.low_rhr_min}–${d.low_rhr_max} bpm)`, value: 'Low' },
          { id: d.id, label: `High RHR (${d.high_rhr_min}-${d.high_rhr_max} bpm)`, value: 'High' }
        ];
        setHrOptions(options);
        setFormData(prev => ({
          ...prev,
          hr_range_id: d.id,
          heart_rate_label: agent.heart_rate_label || prev.heart_rate_label || "Normal"
        }));
      }
      // BP
      const bpRes = await axios.get(`${BACKEND_API}/bp-range/${age}`);
      if (bpRes.data) {
        const d = bpRes.data;
        const options = [
          { id: d.id, label: `Normal (${d.normal_sys_max}–${d.normal_dia_max})`, value: 'Normal' },
          { id: d.id, label: `Elevated (${d.elevated_sys_max}–${d.elevated_dia_max})`, value: 'Elevated' },
          { id: d.id, label: `Stage 1 (${d.stage1_sys_max}–${d.stage1_dia_max})`, value: 'Stage 1' },
          { id: d.id, label: `Stage 2 (${d.stage2_sys_max}–${d.stage2_dia_max})`, value: 'Stage 2' },
          { id: d.id, label: `Crisis (${d.crisis_sys_max}–${d.crisis_dia_max})`, value: 'Crisis' }
        ];
        setBpOptions(options);
        setFormData(prev => ({
          ...prev,
          bp_range_id: d.id,
          bp_label: agent.bp_label || prev.bp_label || "Normal"
        }));
      }
      // Steps
      const stepRes = await axios.get(`${BACKEND_API}/step-range/${age}`);
      if (stepRes.data) {
        const d = stepRes.data;
        const options = [
          { id: d.id, label: `Sedentary (${d.sedentary_min}–${d.sedentary_max} steps)`, value: 'Sedentary' },
          { id: d.id, label: `Moderately (${d.active_min}–${d.active_max} steps)`, value: 'Moderately' },
          { id: d.id, label: `Highly Active (${d.highly_active_min}-${d.highly_active_max} steps)`, value: 'Highly Active' }
        ];
        setStepOptions(options);
        setFormData(prev => ({
          ...prev,
          step_range_id: d.id,
          step_label: agent.step_label || prev.step_label || "Sedentary"
        }));
      }
      // SpO2
      const spo2Res = await axios.get(`${BACKEND_API}/spo2-range`);
      if (spo2Res.data) {
        const options = spo2Res.data.map(item => ({
          id: item.id,
          label: `${item.status} (${item.spo2_min}–${item.spo2_max}%) [Typical: ${item.typical_min}–${item.typical_max}%]`,
          value: item.status
        }));
        setSpo2Options(options);
        setFormData(prev => ({
          ...prev,
          spo2_range_id: options[0]?.id || null,
          spo2_label: agent.spo2_label || prev.spo2_label || options[0]?.value || ""
        }));
      }
    } catch (err) {
      setHrOptions([]);
      setBpOptions([]);
      setStepOptions([]);
      setSpo2Options([]);
    }
  };

  // Handle age change to update dropdowns and reset label if not present
  const handleAgeChange = async (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (name === "age" && value) {
      await fetchDropdownsByAge(value, formData);
    }
  };

  // Handle dropdown changes
  const handleDropdownChange = (e, options, labelField, idField) => {
    const selected = options.find(opt => opt.value === e.target.value);
    setFormData(prev => ({
      ...prev,
      [labelField]: selected?.value || "",
      [idField]: selected?.id || ""
    }));
  };

  // ✅ Handle field changes
  const handleChange = (e) => {
    const { name, value } = e.target;
    alert(value);
    setFormData((prev) => ({
      ...prev,
      [name]: value
    }));
  };

  // ✅ Handle form submission (update)
  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...formData,
        neuroticism: formData.neuroticism !== "" ? Number(formData.neuroticism) : null,
        openness: formData.openness !== "" ? Number(formData.openness) : null,
        agreeableness: formData.agreeableness !== "" ? Number(formData.agreeableness) : null,
        conscientiousness: formData.conscientiousness !== "" ? Number(formData.conscientiousness) : null,
        extroversion: formData.extroversion !== "" ? Number(formData.extroversion) : null,
      };
      await axios.put(`${BACKEND_API}/agents/${id}/update`, payload);
      alert("✅ Agent updated successfully!");
      navigate("/agent-list");
    } catch (err) {
      console.error("❌ Error updating agent:", err);
      alert("Failed to update agent.");
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh", background: "#f4f7fa" }}>
      <TopBar />
      <div style={{ display: "flex", flex: 1, minHeight: 0 }}>
        <AgentSidebar
          agents={agentData}
          selectedAgent={Number(id)}
        />
        <div className="agent-form-container">
          <h2>Edit Agent</h2>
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
                name="age"
                value={formData.age}
                onChange={handleAgeChange}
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
            <div>
              <label>Weight From (lbs)</label>
              <input
                name="weight_from"
                value={formData.weight_from}
                onChange={handleChange}
              />
            </div>
            <div>
              <label>Weight To (lbs)</label>
              <input
                name="weight_to"
                value={formData.weight_to}
                onChange={handleChange}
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
                name="weight_freq"
                value={formData.weight_freq}
                onChange={handleChange}
              />
            </div>
            {/* Row 3 */}
            <div>
              <label>Heart Rate Range</label>
              <select
                name="heart_rate_label"
                value={formData.heart_rate_label || ""}
                onChange={e => handleDropdownChange(e, hrOptions, "heart_rate_label", "hr_range_id")}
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
                onChange={e => handleDropdownChange(e, bpOptions, "bp_label", "bp_range_id")}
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
                onChange={e => handleDropdownChange(e, stepOptions, "step_label", "step_range_id")}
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
                onChange={e => handleDropdownChange(e, spo2Options, "spo2_label", "spo2_range_id")}
              >
                <option value="">Select Range</option>
                {spo2Options.map(opt => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            {/* Sleep Fields */}
            <div>
              <label>Deep Sleep From (hrs)</label>
              <input
                name="sleep_deep_from"
                value={formData.sleep_deep_from}
                onChange={handleChange}
              />
            </div>
            <div>
              <label>Deep Sleep To (hrs)</label>
              <input
                name="sleep_deep_to"
                value={formData.sleep_deep_to}
                onChange={handleChange}
              />
            </div>
            <div>
              <label>Light Sleep From (hrs)</label>
              <input
                name="sleep_light_from"
                value={formData.sleep_light_from}
                onChange={handleChange}
              />
            </div>
            <div>
              <label>Light Sleep To (hrs)</label>
              <input
                name="sleep_light_to"
                value={formData.sleep_light_to}
                onChange={handleChange}
              />
            </div>
            <div>
              <label>Middle Sleep From (hrs)</label>
              <input
                name="sleep_middle_from"
                value={formData.sleep_middle_from}
                onChange={handleChange}
              />
            </div>
            <div>
              <label>Middle Sleep To (hrs)</label>
              <input
                name="sleep_middle_to"
                value={formData.sleep_middle_to}
                onChange={handleChange}
              />
            </div>
            {/* Frequencies */}
            <div>
              <label>HR Frequency</label>
              <input
                name="hr_freq"
                value={formData.hr_freq}
                onChange={handleChange}
              />
            </div>
            <div>
              <label>BP Frequency</label>
              <input
                name="bp_freq"
                value={formData.bp_freq}
                onChange={handleChange}
              />
            </div>
            <div>
              <label>Sleep Frequency</label>
              <input
                name="sleep_freq"
                value={formData.sleep_freq}
                onChange={handleChange}
              />
            </div>
            <div>
              <label>Steps Frequency</label>
              <input
                name="step_freq"
                value={formData.step_freq}
                onChange={handleChange}
              />
            </div>
            <div>
              <label>SpO₂ Frequency</label>
              <input
                name="spo2_freq"
                value={formData.spo2_freq}
                onChange={handleChange}
              />
            </div>
            <div>
              <label>Agent Run Duration (days)</label>
              <input
                name="agent_duration"
                value={formData.agent_duration}
                onChange={handleChange}
              />
            </div>
            {/* Personality Traits */}
            <div>
              <label>Personality Traits</label>
              <div className="personality-traits-grid">
                <div>
                  <label>Neuroticism (%)</label>
                  <input
                    type="number"
                    name="neuroticism"
                    min={0}
                    max={100}
                    step={1}
                    value={formData.neuroticism ?? ""}
                    onChange={handleChange}
                    placeholder="0-100"
                  />
                </div>
                <div>
                  <label>Openness (%)</label>
                  <input
                    type="number"
                    name="openness"
                    min={0}
                    max={100}
                    step={1}
                    value={formData.openness ?? ""}
                    onChange={handleChange}
                    placeholder="0-100"
                  />
                </div>
                <div>
                  <label>Agreeableness (%)</label>
                  <input
                    type="number"
                    name="agreeableness"
                    min={0}
                    max={100}
                    step={1}
                    value={formData.agreeableness ?? ""}
                    onChange={handleChange}
                    placeholder="0-100"
                  />
                </div>
                <div>
                  <label>Conscientiousness (%)</label>
                  <input
                    type="number"
                    name="conscientiousness"
                    min={0}
                    max={100}
                    step={1}
                    value={formData.conscientiousness ?? ""}
                    onChange={handleChange}
                    placeholder="0-100"
                  />
                </div>
                <div>
                  <label>Extroversion (%)</label>
                  <input
                    type="number"
                    name="extroversion"
                    min={0}
                    max={100}
                    step={1}
                    value={formData.extroversion ?? ""}
                    onChange={handleChange}
                    placeholder="0-100"
                  />
                </div>
              </div>
            </div>
            {/* Buttons */}
            <div className="form-buttons">
              <button type="submit" style={{ background: "purple", color: "#fff" }}>
                Save
              </button>
              <button
                type="button"
                onClick={() => navigate("/agent-list")}
                style={{ marginLeft: "10px" }}
              >
                Back
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default EditAgent;
