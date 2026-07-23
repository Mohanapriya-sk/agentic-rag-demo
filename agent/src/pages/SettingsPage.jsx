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
import CustomPagination from './CustomPagination';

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


// Column labels
  const columnLabels = {
    age_min: "Age Min",
    age_max: "Age Max",
    normal_range_min: "Normal Min",
    normal_range_max: "Normal Max",
    low_rhr_min: "Low RHR Min",
    low_rhr_max: "Low RHR Max",
    high_rhr_min: "High RHR Min",
    high_rhr_max: "High RHR Max",
    status: "Status",
    spo2_min: "SpO₂ Min",
    spo2_max: "SpO₂ Max",
    typical_min: "Typical Min",
    typical_max: "Typical Max",
    sleep_stage: "Sleep Stage",
    duration_min: "Duration Min",
    duration_max: "Duration Max",
    sedentary_min: "Sedentary Min",
    sedentary_max: "Sedentary Max",
    moderately_active_min: "Moderately Active Min",
    moderately_active_max: "Moderately Active Max",
    highly_active_min: "Highly Active Min",
    highly_active_max: "Highly Active Max",
    normal_sys_min: "Normal Sys Min",
    normal_sys_max: "Normal Sys Max",
    normal_dia_min: "Normal Dia Min",
    normal_dia_max: "Normal Dia Max",
    elevated_sys_min: "Elevated Sys Min",
    elevated_sys_max: "Elevated Sys Max",
    elevated_dia_min: "Elevated Dia Min",
    elevated_dia_max: "Elevated Dia Max",
    stage1_sys_min: "Stage1 Sys Min",
    stage1_sys_max: "Stage1 Sys Max",
    stage1_dia_min: "Stage1 Dia Min",
    stage1_dia_max: "Stage1 Dia Max",
    stage2_sys_min: "Stage2 Sys Min",
    stage2_sys_max: "Stage2 Sys Max",
    stage2_dia_min: "Stage2 Dia Min",
    stage2_dia_max: "Stage2 Dia Max",
    crisis_sys_min: "Crisis Sys Min",
    crisis_sys_max: "Crisis Sys Max",
    crisis_dia_min: "Crisis Dia Min",
    crisis_dia_max: "Crisis Dia Max",
    high_rhr:"High RHR",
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

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  // Fetch data for current tab
  const fetchData = async () => {
    const res = await authFetch(`${BACKEND_API}${endpoints[tab]}`);
    const d = await res.json();
    // console.log('test:', d);
    const updated = d.map((item, index) => ({
      ...item,
      // s_no: index + 1   // replace id with 1,2,3,...
    }));
    console.log("filteredData",filteredData);
    setData(updated);
    setFilteredData(updated); // initialize filtered data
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
    const missing = Object.values(form).some(v => v === "" || v === null || v === undefined);
  if (missing) {
    setToast(editRow ? "❌ Please fill all fields before updating!" : "❌ Please fill all fields before creating!");
    setTimeout(() => setToast(null), 2000);
    return;
  }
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
  if (tab === "hr") {
    return (
      <>
<label className="form-group">
  Age Min
  <input type="number" required  placeholder="e.g. 32" value={form.age_min || ""} onChange={e => setForm(f => ({ ...f, age_min: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  Age Max
  <input type="number" required placeholder="e.g. 60" value={form.age_max || ""} onChange={e => setForm(f => ({ ...f, age_max: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  Normal Min
  <input type="number" required  placeholder="e.g. 60" value={form.normal_range_min || ""} onChange={e => setForm(f => ({ ...f, normal_range_min: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  Normal Max
  <input type="number" required placeholder="e.g. 100" value={form.normal_range_max || ""} onChange={e => setForm(f => ({ ...f, normal_range_max: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  Low RHR Min
  <input type="number" required  placeholder="e.g. 50" value={form.low_rhr_min || ""} onChange={e => setForm(f => ({ ...f, low_rhr_min: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  Low RHR Max
  <input type="number" required  placeholder="e.g. 60" value={form.low_rhr_max || ""} onChange={e => setForm(f => ({ ...f, low_rhr_max: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>


<label className="form-group">
  High RHR Min
  <input type="number" required  placeholder="e.g. 90" value={form.high_rhr_min || ""} onChange={e => setForm(f => ({ ...f, high_rhr_min: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  High RHR Max
  <input type="number" required  placeholder="e.g. 120" value={form.high_rhr_max || ""} onChange={e => setForm(f => ({ ...f, high_rhr_max: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

      </>
    );
  }

  if (tab === "bp") {
    return (
      <>
       {/* Age */}
<label className="form-group">
  Age Min
  <input type="number" required placeholder="e.g. 25" value={form.age_min || ""} onChange={e => setForm(f => ({ ...f, age_min: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  Age Max
  <input type="number" required placeholder="e.g. 60" value={form.age_max || ""} onChange={e => setForm(f => ({ ...f, age_max: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

{/* Normal */}
<label className="form-group">
  Normal Sys Min
  <input type="number" required placeholder="e.g. 90" value={form.normal_sys_min || ""} onChange={e => setForm(f => ({ ...f, normal_sys_min: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  Normal Sys Max
  <input type="number" required placeholder="e.g. 120" value={form.normal_sys_max || ""} onChange={e => setForm(f => ({ ...f, normal_sys_max: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  Normal Dia Min
  <input type="number" required placeholder="e.g. 60" value={form.normal_dia_min || ""} onChange={e => setForm(f => ({ ...f, normal_dia_min: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  Normal Dia Max
  <input type="number" required placeholder="e.g. 80" value={form.normal_dia_max || ""} onChange={e => setForm(f => ({ ...f, normal_dia_max: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

{/* Elevated */}
<label className="form-group">
  Elevated Sys Min
  <input type="number" required placeholder="e.g. 121" value={form.elevated_sys_min || ""} onChange={e => setForm(f => ({ ...f, elevated_sys_min: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  Elevated Sys Max
  <input type="number" required placeholder="e.g. 129" value={form.elevated_sys_max || ""} onChange={e => setForm(f => ({ ...f, elevated_sys_max: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  Elevated Dia Min
  <input type="number" required placeholder="e.g. 80" value={form.elevated_dia_min || ""} onChange={e => setForm(f => ({ ...f, elevated_dia_min: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  Elevated Dia Max
  <input type="number" required placeholder="e.g. 84" value={form.elevated_dia_max || ""} onChange={e => setForm(f => ({ ...f, elevated_dia_max: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

{/* Stage 1 */}
<label className="form-group">
  Stage1 Sys Min
  <input type="number" required placeholder="e.g. 130" value={form.stage1_sys_min || ""} onChange={e => setForm(f => ({ ...f, stage1_sys_min: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  Stage1 Sys Max
  <input type="number" required placeholder="e.g. 139" value={form.stage1_sys_max || ""} onChange={e => setForm(f => ({ ...f, stage1_sys_max: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  Stage1 Dia Min
  <input type="number" required placeholder="e.g. 85" value={form.stage1_dia_min || ""} onChange={e => setForm(f => ({ ...f, stage1_dia_min: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  Stage1 Dia Max
  <input type="number" required placeholder="e.g. 89" value={form.stage1_dia_max || ""} onChange={e => setForm(f => ({ ...f, stage1_dia_max: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

{/* Stage 2 */}
<label className="form-group">
  Stage2 Sys Min
  <input type="number" required placeholder="e.g. 140" value={form.stage2_sys_min || ""} onChange={e => setForm(f => ({ ...f, stage2_sys_min: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  Stage2 Sys Max
  <input type="number" required placeholder="e.g. 159" value={form.stage2_sys_max || ""} onChange={e => setForm(f => ({ ...f, stage2_sys_max: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  Stage2 Dia Min
  <input type="number" required placeholder="e.g. 90" value={form.stage2_dia_min || ""} onChange={e => setForm(f => ({ ...f, stage2_dia_min: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  Stage2 Dia Max
  <input type="number" required placeholder="e.g. 99" value={form.stage2_dia_max || ""} onChange={e => setForm(f => ({ ...f, stage2_dia_max: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

{/* Crisis */}
<label className="form-group">
  Crisis Sys Min
  <input type="number" required placeholder="e.g. 160" value={form.crisis_sys_min || ""} onChange={e => setForm(f => ({ ...f, crisis_sys_min: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  Crisis Sys Max
  <input type="number" required placeholder="e.g. 180" value={form.crisis_sys_max || ""} onChange={e => setForm(f => ({ ...f, crisis_sys_max: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  Crisis Dia Min
  <input type="number" required placeholder="e.g. 100" value={form.crisis_dia_min || ""} onChange={e => setForm(f => ({ ...f, crisis_dia_min: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  Crisis Dia Max
  <input type="number" required placeholder="e.g. 120" value={form.crisis_dia_max || ""} onChange={e => setForm(f => ({ ...f, crisis_dia_max: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

      </>
    );
  }

  if (tab === "spo2") {
    return (
      <>
        <label className="form-group">
  Status
  <input type="text" required placeholder="e.g. text" value={form.status || ""} onChange={e => setForm(f => ({ ...f, status: e.target.value }))} />
</label>

<label className="form-group">
  SpO₂ Min
  <input type="number" required placeholder="e.g. 95" value={form.spo2_min || ""} onChange={e => setForm(f => ({ ...f, spo2_min: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  SpO₂ Max
  <input type="number" required placeholder="e.g. 100" value={form.spo2_max || ""} onChange={e => setForm(f => ({ ...f, spo2_max: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  Typical Min
  <input type="number" required placeholder="e.g. 96" value={form.typical_min || ""} onChange={e => setForm(f => ({ ...f, typical_min: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  Typical Max
  <input type="number" required placeholder="e.g. 99" value={form.typical_max || ""} onChange={e => setForm(f => ({ ...f, typical_max: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

      </>
    );
  }

  if (tab === "steps") {
    return (
      <>
<label className="form-group">
  Age Min
  <input type="number" required placeholder="e.g. 18" value={form.age_min || ""} onChange={e => setForm(f => ({ ...f, age_min: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  Age Max
  <input type="number" required placeholder="e.g. 65" value={form.age_max || ""} onChange={e => setForm(f => ({ ...f, age_max: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  Sedentary Min
  <input type="number" required placeholder="e.g. 0" value={form.sedentary_min || ""} onChange={e => setForm(f => ({ ...f, sedentary_min: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  Sedentary Max
  <input type="number" required placeholder="e.g. 4999" value={form.sedentary_max || ""} onChange={e => setForm(f => ({ ...f, sedentary_max: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  Moderately Active Min
  <input type="number" required placeholder="e.g. 5000" value={form.moderately_active_min || ""} onChange={e => setForm(f => ({ ...f, moderately_active_min: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  Moderately Active Max
  <input type="number" required placeholder="e.g. 9999" value={form.moderately_active_max || ""} onChange={e => setForm(f => ({ ...f, moderately_active_max: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  Highly Active Min
  <input type="number" required placeholder="e.g. 10000" value={form.highly_active_min || ""} onChange={e => setForm(f => ({ ...f, highly_active_min: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  Highly Active Max
  <input type="number" required placeholder="e.g. 20000" value={form.highly_active_max || ""} onChange={e => setForm(f => ({ ...f, highly_active_max: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

      </>
    );
  }

  if (tab === "sleep") {
    return (
      <>
       <label className="form-group">
  Sleep Stage
  <input type="text" required placeholder="e.g. text" value={form.sleep_stage || ""} onChange={e => setForm(f => ({ ...f, sleep_stage: e.target.value }))} />
</label>

<label className="form-group">
  Duration Min
  <input type="number"  required placeholder="e.g. 4.5" value={form.duration_min || ""} onChange={e => setForm(f => ({ ...f, duration_min: e.target.value === "" ? "" : Number(e.target.value) }))} />
</label>

<label className="form-group">
  Duration Max
  <input
    type="number" required
    placeholder="e.g. 9"
    value={form.duration_max || ""}
    onChange={e =>
      setForm(f => ({
        ...f,
        duration_max: e.target.value === "" ? "" : Number(e.target.value)
      }))
    }
  />
</label>

      </>
    );
  }

  return null;
};

  // DataTable columns
  const columns = data[0]
    ? Object.keys(data[0]).map(key => ({
        name: columnLabels[key] || key,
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
          <FaEdit color="#36c0ff" />
        </button>
        <button
          className="icon-btn"
          title="Delete"
          onClick={() => handleDelete(row)}
        >
          <FaTrash color="#36c0ff" />
        </button>
      </>
    ),
    width: "10%",
  });

  const filteredColumns = columns.filter(col => col.name !== "id");
  // Pagination slicing
  const indexOfLast = currentPage * rowsPerPage;
  const indexOfFirst = indexOfLast - rowsPerPage;
  const paginatedRows = filteredData.slice(indexOfFirst, indexOfLast);

  return (
    <div style={{ minHeight: "100vh", background: "#f4f7fa" }}>
      <TopBar onMenuClick={(menu) => {
        if (menu === "logout") navigate("/login");
        if (["hr","bp","spo2","steps","sleep"].includes(menu)) setTab(menu);
      }} />
      <div style={{ maxWidth: 1400, margin: "30px auto", background: "#fff", borderRadius: 10, padding: 24, boxShadow: "0 2px 10px #0001" }}>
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
          <form onSubmit={handleSubmit} style={{ display: "flex", gap: "16px", flexWrap: "wrap" }}>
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
            background: toast.includes('❌') ? '#d32f2f' : '#43a047',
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
              <option value={filteredData.length}>All</option>
            </select>
          </div>

          {/* RIGHT — Search */}
          <input
            type="text"
            placeholder="Search..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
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
            columns={filteredColumns}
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
            rowCount={filteredData.length}
            onChangePage={setCurrentPage}
            onChangeRowsPerPage={setRowsPerPage}
            />
            )}
        />

      </div>
    </div>
  );
};

export default SettingsPage;
