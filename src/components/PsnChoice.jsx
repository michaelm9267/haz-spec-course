import React from "react";
import { properName, psnOptions, PSN_CITE } from "../utils/declaration";

/**
 * For an "A or B" table entry ("Carbon dioxide, solid or Dry ice"): choose the one proper
 * shipping name that goes on the package and the declaration (49 CFR 172.101(c)(2);
 * AFMAN A4.5.3.2). Renders nothing when the entry offers no choice.
 */
const PsnChoice = ({ item, value, regKey, onChange }) => {
  const options = psnOptions(item.name);
  if (!options.length) return null;
  const chosen = properName(item, value) !== item.name ? value : "";
  return (
    <label className="decl-field wide">
      <span>Proper shipping name (required)</span>
      <select value={chosen} onChange={(e) => onChange(e.target.value)} aria-invalid={!chosen}>
        <option value="">Choose one of the names in this entry…</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
      <small>The entry offers a choice of names: use only one ({PSN_CITE[regKey] || PSN_CITE.cfr}).</small>
    </label>
  );
};

export default PsnChoice;
