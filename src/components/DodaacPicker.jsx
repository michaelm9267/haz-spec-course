import React, { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react";
import { loadDodaacDb, popularDodaacs, searchDodaacs } from "../utils/dodaac";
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
  const { db, error, loading } = useDodaacDb(open || q.trim().length > 0);
  // typing stays smooth: the search runs on the deferred text
  const typed = useDeferredValue(q.trim());
  const searching = typed.length >= 2;
  const results = useMemo(() => (db && searching ? searchDodaacs(db, typed, 15) : []), [db, typed, searching]);
  const popular = useMemo(() => (db ? popularDodaacs(db, 8) : []), [db]);
  const words = searching ? typed.split(/\s+/).filter(Boolean) : [];

  // what the list shows: matches while searching, otherwise recent then most used
  const groups = searching
    ? [{ title: results.length ? `${results.length === 15 ? "Top 15" : results.length} match${results.length === 1 ? "" : "es"}` : "", items: results }]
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
  const move = (d) => {
    const next = Math.max(0, Math.min(flat.length - 1, active + d));
    setActive(next);
    listRef.current?.querySelector(`[data-index="${next}"]`)?.scrollIntoView?.({ block: "nearest" });
  };

  let index = -1;
  return (
    <div className="compat-picker dodaac-picker">
      <div className="dodaac-input">
        <input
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
          {!error && loading && <li className="empty">Loading DoDAAC database…</li>}
          {db && q.trim().length === 1 && <li className="empty">Keep typing…</li>}
          {db && searching && results.length === 0 && typed === q.trim() && <li className="empty">No matching DoDAACs. Try the code, unit, base, city or ZIP.</li>}
          {db && !searching && !q.trim() && !flat.length && <li className="empty">Type a DoDAAC, unit, base, city or ZIP.</li>}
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
        </ul>
      )}
    </div>
  );
};

export default DodaacPicker;
