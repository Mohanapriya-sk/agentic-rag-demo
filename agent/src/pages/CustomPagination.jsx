import React from "react";

const CustomPagination = ({
  currentPage,
  rowsPerPage,
  rowCount,
  onChangePage,
  // onChangeRowsPerPage
}) => {
  const totalPages = Math.ceil(rowCount / rowsPerPage);

  const goToPage = (page) => {
    if (page >= 1 && page <= totalPages) {
      onChangePage(page);
    }
  };

  // ---------- SHOW ONLY 4 PAGES AT A TIME ----------
  const groupSize = 4;
  const currentGroup = Math.ceil(currentPage / groupSize);
  const startPage = (currentGroup - 1) * groupSize + 1;
  const endPage = Math.min(startPage + groupSize - 1, totalPages);

  const visiblePages = [];
  for (let i = startPage; i <= endPage; i++) {
    visiblePages.push(i);
  }
  // --------------------------------------------------

  // 👇 Compute range showing in table
  const start = (currentPage - 1) * rowsPerPage + 1;
  const end = Math.min(currentPage * rowsPerPage, rowCount);

  return (
    <div style={styles.container1}>
      
      {/* 👇 Showing X–Y of total */}
      <div style={styles.showing}>
        Showing {start} – {end} of {rowCount}
      </div>
      
      {/* Rows per page dropdown */}
      {/* <div style={styles.rows}>
        Rows per page:&nbsp;
        <select
          value={rowsPerPage}
          onChange={(e) => onChangeRowsPerPage(Number(e.target.value))}
          style={styles.select}
        >
          <option value={10}>10</option>
          <option value={20}>20</option>
          <option value={50}>50</option>
          <option value={rowCount}>All</option>
        </select>
      </div> */}

      {/* Pagination */}
      <div style={styles.nav}>
        <button
          onClick={() => goToPage(currentPage - 1)}
          disabled={currentPage === 1}
          style={styles.navButton}
        >
          Pre
        </button>

        <div style={styles.pages}>
          {visiblePages.map((num) => (
            <button
              key={num}
              onClick={() => goToPage(num)}
              style={{
                ...styles.pageButton,
                ...(num === currentPage ? styles.activePage : {})
              }}
            >
              {num}
            </button>
          ))}
        </div>

        <button
          onClick={() => goToPage(currentPage + 1)}
          disabled={currentPage === totalPages}
          style={styles.navButton}
        >
          Next
        </button>
      </div>
    </div>
  );
};

const styles = {
  container1: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    width: "100%"
  },

  rows: {
    display: "flex",
    alignItems: "center"
  },

  select: {
    padding: "5px 6px",
    borderRadius: "6px",
    border: "1px solid #bbb"
  },

  showing: {
    fontSize: "14px",
    color: "#444",
    fontWeight: 500
  },

  pages: {
    display: "flex",
    gap: "6px"
  },

  pageButton: {
    padding: "6px 12px",
    borderRadius: "50%",
    border: "2px solid #36c0ff",
    background: "#eaf8ff",
    color: "#36c0ff",
    cursor: "pointer",
    minWidth: "36px",
    height: "36px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontWeight: "bold",
    transition: "0.2s"
  },

  activePage: {
    background: "#36c0ff",
    color: "#fff",
    borderColor: "#36c0ff"
  },

  nav: {
    display: "flex",
    gap: "10px",
    alignItems: "center"
  },

  navButton: {
    padding: "6px 12px",
    borderRadius: "6px",
    border: "1px solid #36c0ff",
    background: "#36c0ff",
    color: "#fff",
    cursor: "pointer"
  }
};

export default CustomPagination;
