import './AgentForm.css';

import React, {
  useEffect,
  useState,
} from 'react';

import DataTable from 'react-data-table-component';
import {
  FaEdit,
  FaTrash,
} from 'react-icons/fa';
import {
  useLocation,
  useNavigate,
} from 'react-router-dom';

import TopBar from '../components/TopBar';
import { BACKEND_API } from '../config';
import { authFetch } from '../utils/authFetch';

const TABS = [
  { key: "hr", label: "Heart Rate" },
  { key: "bp", label: "BP Range" },
  { key: "spo2", label: "SpO₂ Range" },
  { key: "steps", label: "Steps Range" },
  { key: "sleep", label: "Sleep Range" },
];

const endpoints = {
  hr: "/settings/heart-rate",
  bp: "/settings/bp",
  spo2: "/settings/spo2",
  steps: "/settings/steps", 
  sleep: "/settings/sleep",
};

const SettingsPage = ({ initialTab = "hr" }) => {
  const location = useLocation();
  const navigate = useNavigate();

  const [tab, setTab] = useState(location.state?.tab || initialTab);
  const [data, setData] = useState([]);
  const [filteredData, setFilteredData] = useState([]);
  const [editRow, setEditRow] = useState(null);
  const [form, setForm] = useState({});
  const [toast, setToast] = useState(null);
  const [search, setSearch] = useState("");

  // Fetch data for current tab
  const fetchData = async () => {
    const res = await authFetch(`${BACKEND_API}${endpoints[tab]}`);
    const d = await res.json();
    setData(d);
    setFilteredData(d); // initialize filtered data
  };

  useEffect(() => {
    fetchData();
    setEditRow(null);
    setForm({});
    setSearch("");
  }, [tab]);

  useEffect(() => {
    if (location.state?.tab && location.state.tab !== tab) {
      setTab(location.state.tab);
    }
    // eslint-disable-next-line
  }, [location.state]);

  useEffect(() => {
    if (search.trim() === "") {
      setFilteredData(data);
    } else {
      const lower = search.toLowerCase();
      const filtered = data.filter(row =>
        Object.values(row).some(val =>
          String(val).toLowerCase().includes(lower)
        )
      );
      setFilteredData(filtered);
    }
  }, [search, data]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    let url = `${BACKEND_API}${endpoints[tab]}`;
    let method = "POST";

    if (editRow) {
      if (tab === "sleep") {
        url += `/${editRow.sleep_stage}`;
      } else {
        url += `/${editRow.id || editRow.rowid}`;
      }
      method = "PUT";
    }

    await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });

    setToast(editRow ? "Updated!" : "Created!");
    setTimeout(() => setToast(null), 1500);
    setEditRow(null);
    setForm({});
    fetchData();
  };

  const handleDelete = async (row) => {
    let url = `${BACKEND_API}${endpoints[tab]}/${row.id || row.rowid}`;
    await fetch(url, { method: "DELETE" });
    setToast("Deleted!");
    setTimeout(() => setToast(null), 1500);
    fetchData();
  };

  const renderFields = () => {
    switch (tab) {
      case "hr":
        return (
          <>
            <input placeholder="Age Min" value={form.age_min || ""} onChange={e => setForm(f => ({ ...f, age_min: e.target.value }))} />
            <input placeholder="Age Max" value={form.age_max || ""} onChange={e => setForm(f => ({ ...f, age_max: e.target.value }))} />
            <input placeholder="Normal Min" value={form.normal_range_min || ""} onChange={e => setForm(f => ({ ...f, normal_range_min: e.target.value }))} />
            <input placeholder="Normal Max" value={form.normal_range_max || ""} onChange={e => setForm(f => ({ ...f, normal_range_max: e.target.value }))} />
            <input placeholder="Low RHR Min" value={form.low_rhr_min || ""} onChange={e => setForm(f => ({ ...f, low_rhr_min: e.target.value }))} />
            <input placeholder="Low RHR Max" value={form.low_rhr_max || ""} onChange={e => setForm(f => ({ ...f, low_rhr_max: e.target.value }))} />
            <input placeholder="High RHR Min" value={form.high_rhr_min || ""} onChange={e => setForm(f => ({ ...f, high_rhr_min: e.target.value }))} />
            <input placeholder="High RHR Max" value={form.high_rhr_max || ""} onChange={e => setForm(f => ({ ...f, high_rhr_max: e.target.value }))} />
          </>
        );
      case "bp":
        return (
          <>
            <input placeholder="Age Min" value={form.age_min || ""} onChange={e => setForm(f => ({ ...f, age_min: e.target.value }))} />
            <input placeholder="Age Max" value={form.age_max || ""} onChange={e => setForm(f => ({ ...f, age_max: e.target.value }))} />
            <input placeholder="Normal Sys Min" value={form.normal_sys_min || ""} onChange={e => setForm(f => ({ ...f, normal_sys_min: e.target.value }))} />
            <input placeholder="Normal Sys Max" value={form.normal_sys_max || ""} onChange={e => setForm(f => ({ ...f, normal_sys_max: e.target.value }))} />
            <input placeholder="Normal Dia Min" value={form.normal_dia_min || ""} onChange={e => setForm(f => ({ ...f, normal_dia_min: e.target.value }))} />
            <input placeholder="Normal Dia Max" value={form.normal_dia_max || ""} onChange={e => setForm(f => ({ ...f, normal_dia_max: e.target.value }))} />
            <input placeholder="Elevated Sys Min" value={form.elevated_sys_min || ""} onChange={e => setForm(f => ({ ...f, elevated_sys_min: e.target.value }))} />
            <input placeholder="Elevated Sys Max" value={form.elevated_sys_max || ""} onChange={e => setForm(f => ({ ...f, elevated_sys_max: e.target.value }))} />
            <input placeholder="Elevated Dia Min" value={form.elevated_dia_min || ""} onChange={e => setForm(f => ({ ...f, elevated_dia_min: e.target.value }))} />
            <input placeholder="Elevated Dia Max" value={form.elevated_dia_max || ""} onChange={e => setForm(f => ({ ...f, elevated_dia_max: e.target.value }))} />
            <input placeholder="Stage1 Sys Min" value={form.stage1_sys_min || ""} onChange={e => setForm(f => ({ ...f, stage1_sys_min: e.target.value }))} />
            <input placeholder="Stage1 Sys Max" value={form.stage1_sys_max || ""} onChange={e => setForm(f => ({ ...f, stage1_sys_max: e.target.value }))} />
            <input placeholder="Stage1 Dia Min" value={form.stage1_dia_min || ""} onChange={e => setForm(f => ({ ...f, stage1_dia_min: e.target.value }))} />
            <input placeholder="Stage1 Dia Max" value={form.stage1_dia_max || ""} onChange={e => setForm(f => ({ ...f, stage1_dia_max: e.target.value }))} />
            <input placeholder="Stage2 Sys Min" value={form.stage2_sys_min || ""} onChange={e => setForm(f => ({ ...f, stage2_sys_min: e.target.value }))} />
            <input placeholder="Stage2 Sys Max" value={form.stage2_sys_max || ""} onChange={e => setForm(f => ({ ...f, stage2_sys_max: e.target.value }))} />
            <input placeholder="Stage2 Dia Min" value={form.stage2_dia_min || ""} onChange={e => setForm(f => ({ ...f, stage2_dia_min: e.target.value }))} />
            <input placeholder="Stage2 Dia Max" value={form.stage2_dia_max || ""} onChange={e => setForm(f => ({ ...f, stage2_dia_max: e.target.value }))} />
            <input placeholder="Crisis Sys Min" value={form.crisis_sys_min || ""} onChange={e => setForm(f => ({ ...f, crisis_sys_min: e.target.value }))} />
            <input placeholder="Crisis Sys Max" value={form.crisis_sys_max || ""} onChange={e => setForm(f => ({ ...f, crisis_sys_max: e.target.value }))} />
            <input placeholder="Crisis Dia Min" value={form.crisis_dia_min || ""} onChange={e => setForm(f => ({ ...f, crisis_dia_min: e.target.value }))} />
            <input placeholder="Crisis Dia Max" value={form.crisis_dia_max || ""} onChange={e => setForm(f => ({ ...f, crisis_dia_max: e.target.value }))} />
          </>
        );
      case "spo2":
        return (
          <>
            <input placeholder="Status" value={form.status || ""} onChange={e => setForm(f => ({ ...f, status: e.target.value }))} />
            <input placeholder="SpO₂ Min" value={form.spo2_min || ""} onChange={e => setForm(f => ({ ...f, spo2_min: e.target.value }))} />
            <input placeholder="SpO₂ Max" value={form.spo2_max || ""} onChange={e => setForm(f => ({ ...f, spo2_max: e.target.value }))} />
            <input placeholder="Typical Min" value={form.typical_min || ""} onChange={e => setForm(f => ({ ...f, typical_min: e.target.value }))} />
            <input placeholder="Typical Max" value={form.typical_max || ""} onChange={e => setForm(f => ({ ...f, typical_max: e.target.value }))} />
          </>
        );
      case "steps":
        return (
          <>
            <input placeholder="Age Min" value={form.age_min || ""} onChange={e => setForm(f => ({ ...f, age_min: e.target.value }))} />
            <input placeholder="Age Max" value={form.age_max || ""} onChange={e => setForm(f => ({ ...f, age_max: e.target.value }))} />
            <input placeholder="Sedentary Min" value={form.sedentary_min || ""} onChange={e => setForm(f => ({ ...f, sedentary_min: e.target.value }))} />
            <input placeholder="Sedentary Max" value={form.sedentary_max || ""} onChange={e => setForm(f => ({ ...f, sedentary_max: e.target.value }))} />
            <input placeholder="Moderately Active Min" value={form.moderately_active_min || ""} onChange={e => setForm(f => ({ ...f, moderately_active_min: e.target.value }))} />
            <input placeholder="Moderately Active Max" value={form.moderately_active_max || ""} onChange={e => setForm(f => ({ ...f, moderately_active_max: e.target.value }))} />
            <input placeholder="Highly Active Min" value={form.highly_active_min || ""} onChange={e => setForm(f => ({ ...f, highly_active_min: e.target.value }))} />
            <input placeholder="Highly Active Max" value={form.highly_active_max || ""} onChange={e => setForm(f => ({ ...f, highly_active_max: e.target.value }))} />
          </>
        );
      case "sleep":
        return (
          <>
            <input
              placeholder="Sleep Stage"
              value={form.sleep_stage || ""}
              onChange={e => setForm(f => ({ ...f, sleep_stage: e.target.value }))}
            />
            <input
              placeholder="Duration Min"
              type="number"
              step="0.1"
              value={form.duration_min || ""}
              onChange={e => setForm(f => ({ ...f, duration_min: e.target.value }))}
            />
            <input
              placeholder="Duration Max"
              type="number"
              step="0.1"
              value={form.duration_max || ""}
              onChange={e => setForm(f => ({ ...f, duration_max: e.target.value }))}
            />
          </>
        );
      default:
        return null;
    }
  };

  // DataTable columns
  const columns = data[0]
    ? Object.keys(data[0]).map(key => ({
        name: key,
        selector: row => row[key],
        sortable: true,
      }))
    : [];

  columns.unshift({
  name: "S.No",
  selector: (row, index) => index + 1,
  width: "80px",
});
  columns.push({
    name: "Actions",
    cell: row => (
      <>
        <button
          className="icon-btn"
          title="Edit"
          onClick={() => { setEditRow(row); setForm(row); }}
        >
          <FaEdit color="green" />
        </button>
        <button
          className="icon-btn"
          title="Delete"
          onClick={() => handleDelete(row)}
        >
          <FaTrash color="red" />
        </button>
      </>
    ),
  });

  return (
    <div style={{ minHeight: "100vh", background: "#f4f7fa" }}>
      <TopBar onMenuClick={(menu) => {
        if (menu === "logout") navigate("/login");
        if (["hr","bp","spo2","steps","sleep"].includes(menu)) setTab(menu);
      }} />
      <div style={{ maxWidth: 1100, margin: "30px auto", background: "#fff", borderRadius: 10, padding: 24, boxShadow: "0 2px 10px #0001" }}>
        <div className="settings-tabs">
          {TABS.map(t => (
            <button
              key={t.key}
              className={`settings-tab-btn${tab === t.key ? " selected" : ""}`}
              onClick={() => setTab(t.key)}
              type="button"
            >
              {t.label}
            </button>
          ))}
        </div>

        <div style={{ marginBottom: 18 }}>
          <form onSubmit={handleSubmit} style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            {renderFields()}
            <button type="submit" className="agent-list-button">
              {editRow ? "Update" : "Create"}
            </button>
            {editRow && (
              <button type="button" className="agent-list-button" style={{ background: "#aaa" }} onClick={() => { setEditRow(null); setForm({}); }}>
                Cancel
              </button>
            )}
          </form>
        </div>

        {toast && (
          <div style={{
            background: "#43a047",
            color: "#fff",
            padding: "10px 24px",
            borderRadius: "6px",
            marginBottom: 18,
            fontWeight: 500,
            boxShadow: "0 2px 8px #0002"
          }}>
            {toast}
          </div>
        )}

        {/* Search bar above DataTable */}
        <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 12 }}>
          <input
            type="text"
            placeholder="Search..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ padding: "6px 12px", borderRadius: 6, border: "1px solid #ccc", width: 250 }}
          />
        </div>

        <DataTable
          columns={columns}
          data={filteredData}
          pagination
          paginationPerPage={10} // default rows per page
          paginationRowsPerPageOptions={[10, 20, 50]} // -1 will act as "All"
          paginationComponentOptions={{ rowsPerPageText: 'Rows per page', rangeSeparatorText: 'of', selectAllRowsItem: true, selectAllRowsItemText: 'All' }}
          highlightOnHover
          striped
          noDataComponent={<div style={{ color: "#888", margin: 16 }}>No data found.</div>}
        />


      </div>
    </div>
  );
};

export default SettingsPage;
