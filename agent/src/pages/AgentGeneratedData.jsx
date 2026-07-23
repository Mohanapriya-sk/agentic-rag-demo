import './AgentForm.css';

import React, {
  useEffect,
  useState,
} from 'react';

import DataTable from 'react-data-table-component';
import {
  useNavigate,
  useParams,
} from 'react-router-dom';

import TopBar from '../components/TopBar';
import { BACKEND_API } from '../config';
import { authFetch } from '../utils/authFetch';
import AgentSidebar from './AgentSidebar';
import CustomPagination from './CustomPagination';

const PAGE_SIZE = 10;

const AgentGeneratedData = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [agent, setAgent] = useState(null);
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState("");

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  // API Fetch
  useEffect(() => {
    authFetch(`${BACKEND_API}/agents/${id}`)
      .then((res) => res.json())
      .then((agentData) => {
        setAgent(agentData);

        authFetch(`${BACKEND_API}/agents/${id}/generate-data`, {
          method: "POST",
        })
          .then((res) => res.json())
          .then((resData) => {
            const agentRows = (resData?.data || []).map((row, index) => {
              const created = row["Created Date"];
              const newRow = { ...row };

              newRow["S.No"] = index + 1;
              newRow["Created Date"] = created ? formatDate(created) : "";

              const intFields = ["S.NO", "Heart Rate (BPM)", "Systolic (mmHg)", "Diastolic (mmHg)", "SPO2 (%)", "Steps"];
              intFields.forEach((f) => {
                if (newRow[f] != null) newRow[f] = parseInt(newRow[f]);
              });

              const sleepFields = [
                "Light Sleep",
                "Deep Sleep",
                "Middle Sleep",
                "Total Sleep",
              ];
              sleepFields.forEach((f) => {
  if (newRow[f] != null) newRow[f] = formatSleepHours(parseFloat(newRow[f]));
});
              return newRow;
            });

            setRows(agentRows);
          });
      });
  }, [id]);

  function formatDate(dateString) {
    const d = new Date(dateString);
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
    ];
    return `${months[d.getMonth()]} ${d.getDate()} ${d.getFullYear()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }

function formatSleepHours(value) {
  if (value === null || value === undefined || value === "") return "";

  const num = parseFloat(value);
  const hours = Math.floor(num);

  // Fix floating calculation
  const minutes = Math.round(((num - hours) * 60).toFixed(2));

  return `${hours}h ${minutes}m`;
}


let columns = rows.length > 0 ? Object.keys(rows[0]) : [];

// Put S.No and Created Date in front
if (columns.includes("S.No") && columns.includes("Created Date")) {
  columns = [
    "S.No",
    "Created Date",
    ...columns.filter(c => c !== "S.No" && c !== "Created Date"),
  ];
}

// Build DataTable columns with alignment rules
const dataTableColumns = columns.map((col) => {
  const isLeftAligned = col === "S.No" || col === "Created Date";

  return {
    name: col,
    selector: (row) => row[col],
    sortable: true,
    wrap: true,

    // S.No width fix
    minWidth: col === "S.No" ? "60px" : "120px", // 20px is too small; 60px is realistic
    maxWidth: col === "S.No" ? "90px" : "",

    // Body alignment
    style: {
      display: "flex",
      justifyContent: isLeftAligned ? "flex-start" : "center",
      textAlign: isLeftAligned ? "left" : "center",
      paddingRight: "48px",

    },

    // Header alignment
    headCellStyle: {
      display: "flex",
      justifyContent: isLeftAligned ? "flex-start" : "center",
      textAlign: isLeftAligned ? "left" : "center",
      paddingRight: "40px",
      fontWeight: 600,
    },
  };
});

const customStyles = {
  headCells: {
    style: {
      fontSize: "13px",
      fontWeight: 600,
    }
  },
  cells: {
    style: {
      fontSize: "13px",
    },
  },
};

  // Search Filter
  const filteredData = rows.filter((row) =>
    Object.values(row)
      .join(" ")
      .toLowerCase()
      .includes(search.toLowerCase())
  );

   // Pagination slicing
  const indexOfLast = currentPage * rowsPerPage;
  const indexOfFirst = indexOfLast - rowsPerPage;
  const paginatedRows = filteredData.slice(indexOfFirst, indexOfLast);
  // console.log('rowsPerPage:', rowsPerPage);
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        minHeight: '100vh',
        background: '#f4f7fa',
      }}
    >
      <TopBar />

      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <AgentSidebar selectedAgent={Number(id)} />

        <div className="agent-form-container" style={{ flex: 1 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <h2 style={{ margin: 0 }}>
              Generated Data {agent?.name ? `for ${agent.name}` : ''}
            </h2>

            <button
              className="agent-list-button"
              onClick={() => navigate('/agent-list')}
            >
              Back to Agents
            </button>
          </div>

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
              columns={dataTableColumns}
              data={paginatedRows}
              customStyles={customStyles}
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
    </div>
  );
};

export default AgentGeneratedData;
