import React from "react";
import { CHAPTER3_CHANGES, CHAPTER3_CONDITIONS, useChapter3 } from "../utils/chapter3";

/**
 * "Chapter 3 mission" checkbox (AFMAN only). The setting is shared: ticking it here
 * applies it on the Packaging guide, Shipper's Declaration and Compatibility pages.
 */
const Chapter3Toggle = ({ compact = false }) => {
  const [on, setOn] = useChapter3();
  return (
    <div className={`decl-checkbox wide chapter3-toggle${on ? " on" : ""}`}>
      <label>
        <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} /> Chapter 3 mission (tactical, contingency or emergency airlift)
      </label>
      <small>
        {on
          ? "Chapter 3 exceptions are applied. Only use them when the mission is approved for Chapter 3 — check the conditions below."
          : "Tick only for an approved Chapter 3 mission or exercise: it relaxes fuel, packaging, compatibility and paperwork rules."}
      </small>
      {!compact && (
        <details className="chapter3-help" open={on}>
          <summary>{on ? "Before you use Chapter 3 — every one must be true" : "What is Chapter 3?"}</summary>
          <ul className="chapter3-list">
            {CHAPTER3_CONDITIONS.map((c) => (
              <li key={c.cite}>
                {c.text} <small>(AFMAN 24-604, {c.cite})</small>
              </li>
            ))}
          </ul>
          <h4>What changes</h4>
          <ul className="chapter3-list">
            {CHAPTER3_CHANGES.map((c) => (
              <li key={c.cite}>
                {c.text} <small>({c.cite})</small>
              </li>
            ))}
          </ul>
          <p className="chapter3-note">Everything else in the manual still applies (3.3.4): required packaging, marking, labeling and the aircraft commander's briefing (Attachment 21).</p>
        </details>
      )}
    </div>
  );
};

export default Chapter3Toggle;
