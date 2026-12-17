import React from "react";
import { handlingNeeds } from "../utils/handling";

const F = ({ label, hint, children, wide }) => (
  <label className={`decl-field${wide ? " wide" : ""}`}>
    <span>{label}</span>
    {children}
    {hint && <small>{hint}</small>}
  </label>
);

const Check = ({ checked, onChange, children }) => (
  <label>
    <input type="checkbox" checked={Boolean(checked)} onChange={(e) => onChange(e.target.checked)} /> {children}
  </label>
);

/**
 * The facts behind a line's Additional Handling Information (AFMAN 24-604 Key 19) that the
 * UN number can't tell: cylinder orientation, NEWQD, temperatures, a CAA … Only the fields
 * that apply to the entry are shown; what they produce is in utils/handling.js.
 */
const HandlingDetails = ({ item, line, regKey, onChange }) => {
  if (regKey !== "afman") return null;
  const n = handlingNeeds(item, line, regKey);
  const h = line.handling || {};
  const set = (k) => (v) => onChange({ ...h, [k]: v });
  const text = (k) => ({ value: h[k] || "", onChange: (e) => set(k)(e.target.value) });

  return (
    <fieldset className="decl-handling">
      <legend>Additional handling (Key 19)</legend>
      <div className="decl-fields">
        {n.orientation && (
          <F label="Cylinder orientation" hint="Key 19.4.1; orientation per A3.3.2.4.">
            <select value={h.orientation || "vertical"} onChange={(e) => set("orientation")(e.target.value)}>
              <option value="vertical">Ship valve up in vertical position</option>
              <option value="horizontal">Ship in horizontal position</option>
            </select>
          </F>
        )}
        {n.cryogenic && (
          <>
            <F label="Venting" hint="Key 19.4.3 (A6.11).">
              <select value={h.venting || "vent"} onChange={(e) => set("venting")(e.target.value)}>
                <option value="vent">Vent to outside of aircraft; aircrew monitor vent valves</option>
                <option value="excepted">Container is excepted from venting</option>
              </select>
            </F>
            <F label="Vent valve location and description" wide>
              <input {...text("ventLocation")} placeholder="e.g. Top of dewar, pressure relief valve" />
            </F>
          </>
        )}
        {n.temperature && (
          <>
            <F label="Control temperature (°C)" hint="Key 19.6.1">
              <input type="number" step="any" {...text("controlTemp")} />
            </F>
            <F label="Emergency temperature (°C)">
              <input type="number" step="any" {...text("emergencyTemp")} />
            </F>
          </>
        )}
        {n.reactive && (
          <F label="Approval of classification and conditions of transport" wide hint="Key 19.6.3.1: only when notification or competent authority approval is required.">
            <input {...text("approval")} />
          </F>
        )}
        {n.explosive && (
          <>
            <F label="NEWQD (kg)" hint="Key 19.3.1: only if it differs from the transportation NEW.">
              <input type="number" min="0" step="any" {...text("newqd")} />
            </F>
            <F label="Corrosive or toxic liquid / hypergolic fuel" hint="Key 19.3.4">
              <select value={h.hypergolic || ""} onChange={(e) => set("hypergolic")(e.target.value)}>
                <option value="">None</option>
                <option value="none">Yes — leak detection indicator not required</option>
                <option value="monitor">Yes — monitor leak indicator per shipper's instructions</option>
                <option value="escort">Yes — technical escort required</option>
              </select>
            </F>
          </>
        )}
        {n.extinguisher && (
          <F label="Secured in a holder of (equipment)" hint="Key 19.4.2 (A3.3.2.13)">
            <input {...text("mountedOn")} placeholder="e.g. trailer" />
          </F>
        )}
        {n.components && (
          <F label="Hazardous components" wide hint="Key 19.3.3 / 19.8.1.2 / 19.8.2 / 19.8.3: PSN, class and quantity of each.">
            <input {...text("components")} placeholder="e.g. 1 each - Cartridges, signal, 1.4G, 0.1 kg NEW" />
          </F>
        )}
        {n.article && (
          <F label="Drained according to (technical directive)" hint="Key 19.8.1.8: fuel servicing equipment and vehicles drained per a T.O.">
            <input {...text("drainedIaw")} placeholder="e.g. T.O. 36A11-4-1" />
          </F>
        )}
      </div>
      <div className="decl-checks">
        {n.explosive && <Check checked={h.ottoFuel} onChange={set("ottoFuel")}>Contains Otto Fuel II (19.3.2)</Check>}
        {n.reactive && <Check checked={h.sample} onChange={set("sample")}>Sample (19.6.3.3)</Check>}
        {n.radioactive && <Check checked={h.research} onChange={set("research")}>For research, medical diagnosis or treatment (19.7.1, A507)</Check>}
        {n.article && <Check checked={h.magnetized} onChange={set("magnetized")}>Contains magnetized material (19.8.1.10)</Check>}
      </div>
      <details className="decl-handling-more">
        <summary>More: CAA, DOT-SP, kit, dry ice, subsidiary hazard source, packing paragraph instructions</summary>
        <div className="decl-fields">
          <F label="DOT-SP exempting the hazard labels" hint="Key 19.1.5">
            <input {...text("dotSp")} placeholder="e.g. DOT-SP 12345" />
          </F>
          <F label="Subsidiary hazard from (other than Table A4.1)" hint="Key 14">
            <input {...text("subsidiarySource")} placeholder="e.g. SDS" />
          </F>
          <F label="Dry ice as a refrigerant (kg)" hint="Key 19.8.4">
            <input type="number" min="0" step="any" {...text("dryIceKg")} />
          </F>
          <F label="Handling instructions from the packing paragraph" wide hint="Key 19.1.2: only if they apply to this material.">
            <input {...text("instruction")} />
          </F>
          {h.caa && (
            <F label="CAA country (if not the USA)">
              <input {...text("caaCountry")} />
            </F>
          )}
          {n.kit && h.kit && (
            <F label="Kit piece number with the hazardous material" hint="Key 19.2.2: kits of more than one container.">
              <input {...text("kitPiece")} />
            </F>
          )}
        </div>
        <div className="decl-checks">
          <Check checked={h.caa} onChange={set("caa")}>Packaged or classified under a CAA (19.1.3)</Check>
          {n.kit && <Check checked={h.kit} onChange={set("kit")}>This item is a kit (19.2)</Check>}
        </div>
      </details>
    </fieldset>
  );
};

export default HandlingDetails;
