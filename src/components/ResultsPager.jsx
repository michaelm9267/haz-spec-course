import React from "react";

/**
 * "1–50 of 1,234  ‹ Prev  Next ›" as the last row of a search dropdown. The buttons act on
 * mousedown and keep the focus in the search box, so the dropdown stays open.
 * Renders nothing when everything fits on one page.
 */
const ResultsPager = ({ info, onPage, as: Tag = "li" }) => {
  if (!info || info.pages <= 1) return null;
  const go = (p) => (e) => {
    e.preventDefault();
    onPage(p);
  };
  return (
    <Tag className="results-pager" role="presentation">
      <span aria-live="polite">
        {info.from.toLocaleString()}–{info.to.toLocaleString()} of {info.total.toLocaleString()}
      </span>
      <span className="results-pager-buttons">
        <button type="button" tabIndex={-1} disabled={info.page <= 1} onMouseDown={go(info.page - 1)} onClick={(e) => e.preventDefault()} aria-label="Previous page of results">
          ‹ Prev
        </button>
        <span>
          Page {info.page} of {info.pages}
        </span>
        <button type="button" tabIndex={-1} disabled={info.page >= info.pages} onMouseDown={go(info.page + 1)} onClick={(e) => e.preventDefault()} aria-label="Next page of results">
          Next ›
        </button>
      </span>
    </Tag>
  );
};

export default ResultsPager;
