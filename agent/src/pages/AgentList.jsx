import './AgentForm.css';

import React, {
  useEffect,
  useState,
} from 'react';

import axios from 'axios';
import DataTable from 'react-data-table-component';
import {
  FaEdit,
  FaTrash,
} from 'react-icons/fa';
import { useNavigate } from 'react-router-dom';

import TopBar from '../components/TopBar';
import { BACKEND_API } from '../config';
import { authFetch } from '../utils/authFetch';
import AgentSidebar from './AgentSidebar';
import CustomPagination from './CustomPagination';

const AgentList = () => {
  const [agents, setAgents] = useState([]);
  const [filteredRows, setFilteredRows] = useState([]);
  const [selectedAgent, setSelectedAgent] = useState(null);
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState(null);
  const [rangeMap, setRangeMap] = useState({});
  const [spo2Data, setSpo2Data] = useState([]);
  const navigate = useNavigate();

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  // Fetch agents
  const fetchAgents = () => {
    authFetch(`${BACKEND_API}/agents`)
      .then(res => res.json())
      .then(data => {
        const list = data.agents || [];
        setAgents(list);
        setFilteredRows(list); // IMPORTANT
      });
  };
 const fetchSpo2Range = async () => {
    try {
      const res = await axios.get(`${BACKEND_API}/spo2-range`);
      setSpo2Data(res.data || []);
    } catch (err) {
      console.error("Error fetching SpO₂:", err);
    }
  };
  useEffect(() => {
    fetchAgents();
    fetchSpo2Range();
  }, []);

  // HR (Heart Rate) Formatter
const formatHRRange = (row) => {
  if (row.heart_rate_label === "Low") {
    return `Low RHR (${row.low_rhr_min}–${row.low_rhr_max} bpm)`;
  }
  if (row.heart_rate_label === "Normal") {
    return `Normal (${row.normal_range_min}–${row.normal_range_max} bpm)`;
  }
  if (row.heart_rate_label === "High") {
    return `High RHR (${row.high_rhr_min}–${row.high_rhr_max} bpm)`;
  }
  return "-";
};

// BP (Blood Pressure) Formatter
const formatBPRange = (row) => {
  const sys = `${row.normal_sys_max}–${row.normal_dia_max}`;
  return `${row.bp_label} (${sys})`;
};

// Steps Formatter
const formatStepsRange = (row) => {
  if (row.step_label === "Sedentary") {
    return `Sedentary (${row.sedentary_min}–${row.sedentary_max})`;
  }
  if (row.step_label === "Moderately") {
    return `Moderately (${row.moderately_active_min}–${row.moderately_active_max})`;
  }
  if (row.step_label === "Highly") {
    return `Highly (${row.highly_active_min}–${row.highly_active_max})`;
  }
  return "-";
};

// SpO2 Formatter
 const spo2Options = spo2Data.map((item) => ({
    id: item.id,
    label: `${item.status} (${item.spo2_min}–${item.spo2_max}%) [Typical: ${item.typical_min}–${item.typical_max}%]`,
    value: item.status,
  }));

  const formatSpO2Range = (row) => {
    const found = spo2Options.find(opt => opt.value === row.spo2_label);
    return found ? found.label : "-";
  };
  // Re-run search when agents change
  useEffect(() => {
    setFilteredRows(agents);
  }, [agents]);


  // Fetch ranges based on age map
  // useEffect(() => {
  //   const fetchRanges = async () => {
  //     try {
  //       const uniqueAges = [...new Set(agents.map(a => a.age))];
  //       const tempMap = {};

  //       for (const age of uniqueAges) {
  //         const ranges = await fetchRangesByAge(age);
  //         agents
  //           .filter(a => a.age === age)
  //           .forEach(a => {
  //             tempMap[a.id] = ranges;
  //           });
  //       }

  //       setRangeMap(tempMap);
  //     } catch (err) {
  //       console.error("Error fetching ranges:", err);
  //     }
  //   };

  //   if (agents.length) fetchRanges();
  // }, [agents]);


  // const getLabel = (agentId, key, value) => {
  //   const options = rangeMap[agentId]?.[key] || [];
  //   const found = options.find(o => o.value === value);
  //   return found ? found.label : "-";
  // };

  const handleEdit = (id) => navigate(`/agents/${id}`);

  const handleToggleStatus = async (agentId) => {
    try {
      const res = await fetch(`${BACKEND_API}/agents/${agentId}/status`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
      });

      if (res.ok) {
      const updateList = (prev) =>
        prev.map(agent =>
          agent.id === agentId
            ? { ...agent, status: agent.status === "active" ? "inactive" : "active" }
            : agent
        );

      setAgents(updateList);
      setFilteredRows(updateList);

      setTimeout(() => setToast(null), 2000);
    }

    } catch (err) {
      console.error("Error toggling status:", err);
    }
  };

  const handleDelete = async (agentId) => {
    if (!window.confirm("Are you sure you want to delete this agent?")) return;

    await fetch(`${BACKEND_API}/agents/${agentId}`, { method: "DELETE" });
    fetchAgents();

    setToast("Agent deleted successfully!");
    setTimeout(() => setToast(null), 2000);
  };

  // -------------------------------
  // SEARCH FIXED (Major Bug Fix)
  // -------------------------------
  const handleSearch = (value) => {
    setSearch(value);

    if (!value.trim()) {
      setFilteredRows(agents);
      return;
    }

    const s = value.toLowerCase();

    const filtered = agents.filter((row) =>
      Object.values(row).some((v) =>
        String(v || "")
          .toLowerCase()
          .includes(s)
      )
    );

    setFilteredRows(filtered);
  };

  // ------------------------------
  // Datatable Columns
  // ------------------------------
  const columns = [
 {
  name: "S.No",
  selector: (row, index) => (currentPage - 1) * rowsPerPage + index + 1,
  width: "70px",
  sortable: false,
},


  { name: "Agent Name", selector: row => row.name, sortable: true, width:"150px" },

  { name: "Age", selector: row => row.age, sortable: true, center: true , style: { textAlign: "center",left:"-10px" }},

  { name: "Gender", selector: row => row.gender },
  { name: "Race", selector: row => row.race, width:"130px" },

  { name: "Weight (lbs)", selector: row => row.weight,style: { textAlign: "center",left:"10px" } },

  { name: "Weight Type", selector: row => row.weight_change_type },

  { name: "Weight Freq", selector: row => row.weight_freq, center: true,style: { textAlign: "center",left:"-20px" } },

  { name: "Weight Changed From", selector: row => row.weight_changed_from, center: true,style: { textAlign: "center",left:"-10px" } },

  { name: "Weight Changed TO", selector: row => row.weight_changed_to, center: true ,style: { textAlign: "center",left:"-15px" }},

  // {
  //   name: "HR (BPM) Range",
  //   selector: row => getLabel(row.id, "hrOptions", row.heart_rate_label)
  // },
  {
  name: "HR (BPM) Range",
  selector: row => formatHRRange(row),
  width: "220px"
},
  // {
  //   name: "BP (mmHg) Range",
  //   selector: row => getLabel(row.id, "bpOptions", row.bp_label)
  // },
{
  name: "BP (mmHg) Range",
  selector: row => formatBPRange(row),
  width: "180px"
},
{
  name: "Steps Range",
  selector: row => formatStepsRange(row),
  width: "200px"
},
{
  name: "SpO₂ (%) Range",
  selector: row => formatSpO2Range(row),
  width: "260px"
},
  // { 
  //   name: "Steps Range",
  //   selector: row => getLabel(row.id, "stepOptions", row.step_label),
  //   width:"120px"
  // },

  // { 
  //   name: "SpO₂ (%) Range",
  //   selector: row => getLabel(row.id, "spo2Options", row.spo2_label),
  //   width:"180px"
  // },

  { 
    name: "Sleep From",
    selector: row => row.total_sleep_from,
    center: true,style: { textAlign: "center",left:"-20px" }
  },

  { 
    name: "Sleep To",
    selector: row => row.total_sleep_to,
    center: true
  },

  { name: "On Medication", selector: row => row.medication },

  { name: "Diagnosed with Hypertension", selector: row => row.diagnosed },

  // { 
  //   name: "Data Freq",
  //   selector: row => row.data_freq,
  //   center: true
  // },

  {
    name: "Data Freq",
    cell: row => (
      <label className="switch">
        <input
          type="checkbox"
          checked={row.status === "active"}
          onChange={() => handleToggleStatus(row.id)}
        />
        <span className="slider round" />
      </label>
    )
  },
 { name: "Neuroticism", selector: row => row.neuroticism, width: "110px" },
  { name: "Openness", selector: row => row.openness, width: "110px" },
  { name: "Agreeableness", selector: row => row.agreeableness, width: "110px" },
  { name: "Conscientiousness", selector: row => row.conscientiousness, width: "140px" },
  { name: "Extroversion", selector: row => row.extroversion, width: "110px" },
  {
    name: "Actions",
    cell: row => (
      <>
        <button className="icon-btn" onClick={() => handleEdit(row.id)}>
          <FaEdit color="#36c0ff" />
        </button>
        <button className="icon-btn" onClick={() => handleDelete(row.id)}>
          <FaTrash color="#36c0ff" />
        </button>
      </>
    )
  },
 
];

  // Pagination slicing
  const indexOfLast = currentPage * rowsPerPage;
  const indexOfFirst = indexOfLast - rowsPerPage;
  const paginatedRows = filteredRows.slice(indexOfFirst, indexOfLast);


  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh", background: "#f4f7fa" }}>
      <TopBar />

      <div style={{ display: "flex", flex: 1 }}>
        <AgentSidebar selectedAgent={selectedAgent} onSelect={setSelectedAgent} />

        <div className="agent-form-container" style={{ flex: 1 }}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10 }}>
            <h2>Agent List</h2>

            <button className="agent-list-button" onClick={() => navigate("/agent-form")} style={{ padding: "6px 15px", fontSize: "14px", height: "35px", marginTop: '8px' }}>New Agent</button>
          </div>

          {toast && (
            <div style={{
              position: "fixed",
              top: 20,
              right: 30,
              background: "#43a047",
              color: "#fff",
              padding: "12px 24px",
              borderRadius: "6px",
              zIndex: 9999
            }}>
              {toast}
            </div>
          )}

          {/* Search Bar */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              margin: "12px 0",
            }}
          >
            {/* LEFT — Rows per page */}
            <div style={{ display: "flex", alignItems: "center" }}>
              Rows per page:&nbsp;
              <select
                value={rowsPerPage}
                onChange={(e) => {
                  setRowsPerPage(Number(e.target.value));
                  setCurrentPage(1);
                }}
                style={{
                  padding: "6px 8px",
                  borderRadius: "6px",
                  border: "1px solid #bbb",
                }}
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
                <option value={filteredRows.length}>All</option>
              </select>
            </div>

            {/* RIGHT — Search */}
            <input
              type="text"
              placeholder="Search..."
              value={search}
              onChange={(e) => handleSearch(e.target.value)}
              style={{
                padding: "8px 10px",
                borderRadius: "5px",
                border: "1px solid #bbb",
                width: "250px",
              }}
            />
          </div>

          {/* DataTable */}
          <DataTable
              columns={columns}
              data={paginatedRows}
              highlightOnHover
              striped
              responsive
              dense
              pagination
              paginationServer
              paginationComponent={() => (
              <CustomPagination
              currentPage={currentPage}
              rowsPerPage={rowsPerPage}
              rowCount={filteredRows.length}
              onChangePage={setCurrentPage}
              onChangeRowsPerPage={setRowsPerPage}
              />
              )}
              customStyles={{
              headCells: {
              style: {
              fontWeight: "600",
              fontSize: "13px",
              },
              },
              }}
          />
          {/* DATATABLE (Now shows filteredRows) */}
          {/* <DataTable
            columns={columns}
            data={filteredRows}
            pagination
            highlightOnHover
            striped
            responsive
            dense
            paginationComponent={CustomPagination}
            customStyles={{
              headCells: {
                style: {
                  // background: "#f0f0f0",
                  fontWeight: "600",
                  fontSize: "13px"
                }
              }
            }}
          /> */}

        </div>
      </div>
    </div>
  );
};

export default AgentList;
