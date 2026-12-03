import React, { useEffect, useMemo, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import SearchResults from "./SearchResults";
import { REGULATIONS, useRegulation } from "../regulations/RegulationContext";
import { courseAvailable } from "../utils/courseAvailability";
import { searchList, searchTitle } from "../utils/wildcard";
import { ITEM_SCOPES, itemFields } from "../utils/searchScopes";
import { paginate } from "../utils/paging";
import "../Styles/header.css";

// Wildcards work here too (utils/wildcard.js); prefix matches rank first.
// every match; the dropdown shows them a page at a time (utils/paging.js)
const search = (items, rawQuery) => searchList(items, rawQuery, (i) => itemFields(i), { scopes: ITEM_SCOPES });

const RegulationSwitch = () => {
  const { key, switchTo } = useRegulation();
  return (
    <div className="reg-switch" role="radiogroup" aria-label="Regulation">
      {Object.values(REGULATIONS).map((r) => (
        <button
          key={r.key}
          role="radio"
          aria-checked={r.key === key}
          className={r.key === key ? "active" : undefined}
          onClick={() => switchTo(r.key)}
          title={r.description}
        >
          {r.name}
        </button>
      ))}
    </div>
  );
};

const Header = () => {
  const { key, config, data } = useRegulation();
  const items = data?.items;
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(0);
  const containerRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();
  // phone-width menu (the nav links collapse behind a button)
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => setMenuOpen(false), [location.pathname]);

  const matches = useMemo(() => (items ? search(items, query) : []), [items, query]);
  const [page, setPage] = useState(1);
  const shown = paginate(matches, page);
  const results = shown.rows;
  const turn = (p) => {
    setPage(Math.min(Math.max(1, p), shown.pages));
    setHighlighted(0);
  };

  // Close the dropdown when clicking anywhere outside the search box.
  useEffect(() => {
    const onClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const selectItem = (item) => {
    navigate(`/${key}/item/${item.id}`);
    setOpen(false);
    setQuery("");
  };

  const handleChange = (e) => {
    setQuery(e.target.value);
    setHighlighted(0);
    setPage(1);
    setOpen(true);
  };

  const handleKeyDown = (e) => {
    if (!open || results.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlighted((h) => (h + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlighted((h) => (h - 1 + results.length) % results.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      selectItem(results[highlighted]);
    } else if ((e.key === "PageDown" || e.key === "PageUp") && shown.pages > 1) {
      e.preventDefault();
      turn(shown.page + (e.key === "PageDown" ? 1 : -1));
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  const showResults = open && query.trim() !== "";

  return (
    <header className="header">
      <NavLink to={`/${key}`} className="brand">
        Haz<span>Ref</span>
      </NavLink>
      <RegulationSwitch />
      <div className="search-bar" ref={containerRef}>
        <input title={searchTitle(ITEM_SCOPES)}
          value={query}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onFocus={() => setOpen(true)}
          type="search"
          placeholder={`Search ${config.name} by UN number or shipping name`}
          aria-label="Search hazardous materials"
          aria-expanded={showResults}
          aria-controls="search-results"
          role="combobox"
          aria-autocomplete="list"
        />
        {showResults && (
          <SearchResults
            results={results}
            highlighted={highlighted}
            onHighlight={setHighlighted}
            onSelect={selectItem}
            paging={shown}
            onPage={turn}
          />
        )}
      </div>
      <button
        type="button"
        className="menu-toggle"
        aria-expanded={menuOpen}
        aria-controls="site-nav"
        aria-label="Menu"
        onClick={() => setMenuOpen((o) => !o)}
      >
        <span aria-hidden="true">{menuOpen ? "✕" : "☰"}</span>
      </button>
      <nav id="site-nav" className={menuOpen ? "open" : undefined}>
        <ul>
          <li>
            <NavLink to={`/${key}`} end>
              Tables
            </NavLink>
          </li>
          <li>
            <NavLink to="/compatibility">Compatibility</NavLink>
          </li>
          <li>
            <NavLink to="/declaration">Shipper's Dec</NavLink>
          </li>
          <li>
            <NavLink to="/packaging">Packaging</NavLink>
          </li>
          <li>
            <NavLink to="/sds">SDS Reader</NavLink>
          </li>
          <li>
            <NavLink to="/permits">Special Permits</NavLink>
          </li>
          <li>
            <NavLink to="/dodaac">DoDAAC</NavLink>
          </li>
          <li>
            <NavLink to="/calculators">Calculators</NavLink>
          </li>
          <li>
            {courseAvailable ? (
              <NavLink to="/course">Course</NavLink>
            ) : (
              <span className="nav-disabled" role="link" aria-disabled="true" aria-label="Course (in development)" title="Course in development">
                Course
              </span>
            )}
          </li>
        </ul>
      </nav>
    </header>
  );
};

export default Header;
