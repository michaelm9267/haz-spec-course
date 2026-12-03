import React, { useMemo, useState } from "react";
import { paginate } from "../utils/paging";
import ResultsPager from "./ResultsPager";
import { searchItems } from "../utils/hazard";
import { searchTitle } from "../utils/wildcard";
import { ITEM_SCOPES } from "../utils/searchScopes";
import "../Styles/compatibility.css";

export const itemLabel = (i) => `${i.un || "—"} ${i.name}${i.pg ? ` (PG ${i.pg})` : ""}`;

/** Search box that lists matching table entries and hands the chosen one to onAdd. */
const ItemPicker = ({ items, onAdd, placeholder = "Add an item by UN number or shipping name", label = "Add an item" }) => {
  const [q, setQ] = useState("");
  // every match, a page at a time (20% of them, 10 to 50 per page)
  const matches = useMemo(() => searchItems(items, q, { limit: Infinity }), [items, q]);
  const [page, setPage] = useState(1);
  const shown = paginate(matches, page);
  const results = shown.rows;
  return (
    <div className="compat-picker">
      <input title={searchTitle(ITEM_SCOPES)} type="search" value={q} onChange={(e) => {
          setQ(e.target.value);
          setPage(1);
        }} placeholder={placeholder} aria-label={label} />
      {q.trim() && (
        <ul className="compat-results">
          {results.length === 0 && <li className="empty">No matching entries</li>}
          {results.map((i) => (
            <li key={i.id}>
              <button
                onClick={() => {
                  onAdd(i);
                  setQ("");
                }}
              >
                <span className="cls">{i.hazardClass}</span>
                {itemLabel(i)}
              </button>
            </li>
          ))}
          <ResultsPager info={shown} onPage={setPage} />
        </ul>
      )}
    </div>
  );
};

export default ItemPicker;
