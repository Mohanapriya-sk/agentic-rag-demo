// import React from "react";
// import './AgentForm.css'; 


// const Pagination = ({ page, totalPages, onPageChange }) => {
//   return (
//     <div className="pagination-footer">
//       <button
//         className="pagination-btn"
//         onClick={() => onPageChange(Math.max(1, page - 1))}
//         disabled={page === 1}
//       >
//         &lt;
//       </button>

//       <span style={{ margin: "0 10px", fontWeight: "bold" }}>{page}</span>

//       <button
//         className="pagination-btn"
//         onClick={() => onPageChange(Math.min(totalPages, page + 1))}
//         disabled={page === totalPages || totalPages === 0}
//       >
//         &gt;
//       </button>
//     </div>
//   );
// };

// export default Pagination;


import React, {useState } from 'react';
const Pagination = () => {
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const getVisiblePages = () => {
    const start = page;
    const next = page + 1 <= totalPages ? page + 1 : null;

    return next ? [start, next] : [start]; // <-- Fix for last page
  };

  const visiblePages = getVisiblePages();

  return (
    <div className="pagination-footer">
      <button
        className="pagination-btn"
        onClick={() => setPage((p) => Math.max(1, p - 1))}
        disabled={page === 1}
      >
        &lt;
      </button>

      {visiblePages.map((num) => (
        <button
          key={num}
          className={`pagination-btn${page === num ? " selected" : ""}`}
          onClick={() => setPage(num)}
        >
          {num}
        </button>
      ))}

      <button
        className="pagination-btn"
        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
        disabled={page === totalPages}
      >
        &gt;
      </button>
    </div>
  );
};



export default Pagination;
