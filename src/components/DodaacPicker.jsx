import React, { useDeferredValue, useEffect, useId, useRef, useState } from "react";
import { loadDodaacDb, NAME_SEARCH_FROM } from "../utils/dodaac";
import { remoteDodaacs } from "../utils/dodaacSource";
import { useDodaacQuery } from "./useDodaacQuery";
import { pageOf } from "../utils/paging";
import ResultsPager from "./ResultsPager";
import { hasOperators, searchTitle } from "../utils/wildcard";
import { DODAAC_SCOPES } from "../utils/searchScopes";
import "../Styles/compatibility.css";

/**
 * Opens the DoDAAC database the first time `active` is true. The file is downloaded
 * on demand, so pages that never use a lookup don't pay for it.
 */
export function useDodaacDb(active = true) {
  const [state, setState] = useState({ db: null, error: null, loading: false });
  useEffect(() => {
    if (!active || state.db) return;
    let live = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    loadDodaacDb()
      .then((db) => live && setState({ db, error: null, loading: false }))
      .catch((error) => live && setState({ db: null, error, loading: false }));
    return () => {
      live = false;
    };
  }, [active, state.db]);
  return state;
}

/** Organization name without the leading code many records repeat ("FB4486 65 LRS" → "65 LRS"). */
export const dodaacLabel = (a) => (a.name.toUpperCase().startsWith(a.dodaac) ? a.name.slice(a.dodaac.length).trim() : a.name) || a.dodaac;

// ---------- recently picked DoDAACs (this browser) ----------
const RECENT_KEY = "hazref.dodaac.recent";
const RECENT_MAX = 6;
export const loadRecent = () => {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY));
    return Array.isArray(list) ? list.filter((a) => a && a.dodaac) : [];
  } catch {
    return [];
  }
};
const saveRecent = (a) => {
  try {
    const keep = ["dodaac", "name", "line1", "line2", "city", "state", "zip", "country", "overseas", "records", "addresses", "placeholder", "types"];
    const slim = Object.fromEntries(keep.filter((k) => a[k] !== undefined).map((k) => [k, a[k]]));
    const list = [slim, ...loadRecent().filter((x) => x.dodaac !== a.dodaac)].slice(0, RECENT_MAX);
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    // storage unavailable: nothing to remember
  }
};

/** Wrap the parts of `text` that match the typed words in <mark>. */
const Highlight = ({ text, words }) => {
  if (!words.length || !text) return text || null;
  const re = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "ig");
  return text.split(re).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part));
};

const place = (a) => [a.city, a.state || a.country].filter(Boolean).join(", ");

/**
 * Searchable DoDAAC dropdown. Opens on focus with recently used and most-used DoDAACs,
 * then narrows as you type a code, unit name, base, city or ZIP (arrow keys + Enter, or
 * click). Calls onPick with the chosen address.
 */
const DodaacPicker = ({ onPick, label = "Look up a DoDAAC", placeholder = "Search by DoDAAC, unit, base, city or ZIP" }) => {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [recent, setRecent] = useState(loadRecent);
  const listId = useId();
  const listRef = useRef(null);
  // typing stays smooth: the search runs on the deferred text
  const typed = useDeferredValue(q.trim());
  const searching = typed.length >= 2;
  // a page is 20% of the matches (10 to 50); Prev / Next when there are more. One query
  // returns the page and the total, from the local copy or the DoDAAC service (dodaacSource.js).
  const [page, setPage] = useState(1);
  const found = useDodaacQuery("page", { q: typed, page }, searching);
  const pop = useDodaacQuery("popular", { limit: 8 }, open || q.trim().length > 0);
  // keep the last answer on screen while the next one loads
  const shown = found.data || (found.loading ? found.previous : undefined);
  const info = shown || pageOf(0, 1);
  const total = info.total || 0;
  const results = searching ? shown?.rows || [] : [];
  const popular = pop.data || [];
  const error = (searching ? found.error : null) || pop.error;
  const loading = searching ? found.loading && !found.previous : pop.loading;
  const ready = !loading && !error;
  const words = searching ? typed.split(/\s+/).filter(Boolean) : [];

  // what the list shows: matches while searching, otherwise recent then most used
  const groups = searching
    ? [{ title: results.length ? `${total.toLocaleString()} match${total === 1 ? "" : "es"}` : "", items: results }]
    : [
        { title: recent.length ? "Recently used" : "", items: recent },
        { title: popular.length ? "Most used" : "", items: popular.filter((p) => !recent.some((r) => r.dodaac === p.dodaac)) },
      ];
  const flat = groups.flatMap((g) => g.items);

  const choose = (a) => {
    saveRecent(a);
    setRecent(loadRecent());
    setQ("");
    setOpen(false);
    setActive(0);
    onPick(a);
  };
  const turn = (p) => {
    setPage(Math.min(Math.max(1, p), info.pages));
    setActive(0);
    listRef.current?.scrollTo?.({ top: 0 });
  };
  const move = (d) => {
    const next = Math.max(0, Math.min(flat.length - 1, active + d));
    setActive(next);
    listRef.current?.querySelector(`[data-index="${next}"]`)?.scrollIntoView?.({ block: "nearest" });
  };

  let index = -1;
  return (
    <div className="compat-picker dodaac-picker">
      <div className="dodaac-input">
        <input title={searchTitle(DODAAC_SCOPES)}
          type="text"
          role="combobox"
          value={q}
          placeholder={placeholder}
          aria-label={label}
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && flat[active] ? `${listId}-${active}` : undefined}
          autoComplete="off"
          onChange={(e) => {
            setQ(e.target.value);
            setActive(0);
            setPage(1);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              if (!open) setOpen(true);
              else move(1);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              move(-1);
            } else if (e.key === "Enter" && open && flat[active]) {
              e.preventDefault();
              choose(flat[active]);
            } else if ((e.key === "PageDown" || e.key === "PageUp") && open && info.pages > 1) {
              e.preventDefault();
              turn(info.page + (e.key === "PageDown" ? 1 : -1));
            } else if (e.key === "Escape") setOpen(false);
          }}
        />
        <button
          type="button"
          className="dodaac-toggle"
          aria-label={open ? "Close the DoDAAC list" : "Open the DoDAAC list"}
          tabIndex={-1}
          onMouseDown={(e) => {
            e.preventDefault();
            setOpen((o) => !o);
          }}
        >
          ▾
        </button>
      </div>
      {open && (
        <ul className="compat-results dodaac-results" id={listId} role="listbox" ref={listRef} aria-label={`${label} results`}>
          {error && <li className="empty">{error.message || "Couldn't load the DoDAAC database."}</li>}
          {!error && loading && <li className="empty">{remoteDodaacs ? "Searching DoDAACs…" : "Loading DoDAAC database…"}</li>}
          {ready && q.trim().length === 1 && <li className="empty">Keep typing…</li>}
          {ready && searching && typed.length < NAME_SEARCH_FROM && !hasOperators(typed, DODAAC_SCOPES) && (
            <li className="empty">DoDAACs and ZIP codes starting with “{typed}”. Type one more letter to search unit and base names too.</li>
          )}
          {ready && searching && !found.loading && results.length === 0 && typed === q.trim() && <li className="empty">No matching DoDAACs. Try the code, unit, base, city or ZIP.</li>}
          {ready && !searching && !q.trim() && !flat.length && <li className="empty">Type a DoDAAC, unit, base, city or ZIP.</li>}
          {groups.map(
            (g) =>
              g.items.length > 0 && (
                <React.Fragment key={g.title || "matches"}>
                  {g.title && (
                    <li className="asset-group" role="presentation">
                      {g.title}
                    </li>
                  )}
                  {g.items.map((a) => {
                    index += 1;
                    const i = index;
                    return (
                      <li
                        key={`${g.title}-${a.dodaac}`}
                        id={`${listId}-${i}`}
                        role="option"
                        aria-selected={i === active}
                        data-index={i}
                        className={`dodaac-option${i === active ? " active" : ""}`}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          choose(a);
                        }}
                        onMouseEnter={() => setActive(i)}
                      >
                        <span className="cls">
                          <Highlight text={a.dodaac} words={words} />
                        </span>
                        <span className="dodaac-option-name">
                          <Highlight text={dodaacLabel(a)} words={words} />
                          <small>
                            <Highlight text={[place(a), a.zip].filter(Boolean).join(" ")} words={words} />
                            {a.addresses > 1 && ` · ${a.addresses} addresses`}
                          </small>
                        </span>
                        {a.placeholder && <em className="dodaac-flag">generic code</em>}
                      </li>
                    );
                  })}
                </React.Fragment>
              )
          )}
          {searching && <ResultsPager info={info} onPage={turn} />}
        </ul>
      )}
    </div>
  );
};

export default DodaacPicker;
