import React, { useId, useMemo, useRef, useState } from "react";
import { POWER_NAMES, searchAssets } from "../data-file/assets";
import "../Styles/compatibility.css";

const powerText = (p) => p.split("").map((c) => POWER_NAMES[c]).join(" / ");

/**
 * The "Item" of a vehicle, generator or other article: type anything, or pick one of
 * the common assets. Suggestions narrow as you type (every word must match), grouped
 * by category, the kind that suits the entry first.
 *
 * prefer: "vehicle" or "machinery"; onPick(asset) runs when a listed asset is chosen.
 */
const AssetPicker = ({ value, onChange, onPick, prefer, placeholder, label = "Item" }) => {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const listRef = useRef(null);
  const results = useMemo(() => searchAssets(value, { prefer }), [value, prefer]);

  const choose = (a) => {
    onChange(a.name);
    onPick?.(a);
    setOpen(false);
  };
  const move = (d) => {
    const next = Math.max(0, Math.min(results.length - 1, active + d));
    setActive(next);
    listRef.current?.querySelector(`[data-index="${next}"]`)?.scrollIntoView?.({ block: "nearest" });
  };
  const onKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) setOpen(true);
      else move(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      move(-1);
    } else if (e.key === "Enter" && open && results[active]) {
      e.preventDefault();
      choose(results[active]);
    } else if (e.key === "Escape") setOpen(false);
  };

  return (
    <div className="compat-picker asset-picker">
      <input
        type="text"
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && results[active] ? `${listId}-${active}` : undefined}
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(e) => {
          onChange(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      {open && (
        <ul className="compat-results asset-results" id={listId} role="listbox" ref={listRef}>
          {results.length === 0 && <li className="empty">Not in the list — “{value.trim()}” will be used as typed.</li>}
          {results.map((a, i) => (
            <React.Fragment key={a.name}>
              {(i === 0 || results[i - 1].category !== a.category) && (
                <li className="asset-group" role="presentation">
                  {a.category}
                </li>
              )}
              <li
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                data-index={i}
                className={`asset-option${i === active ? " active" : ""}`}
                // mousedown, so the choice lands before the input's blur closes the list
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(a);
                }}
                onMouseEnter={() => setActive(i)}
              >
                <span>{a.name}</span>
                <small>{powerText(a.power)}</small>
              </li>
            </React.Fragment>
          ))}
        </ul>
      )}
    </div>
  );
};

export default AssetPicker;
