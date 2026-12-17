import React from "react";
import { BATTERY_TYPES, FUEL_GROUPS, FUEL_TYPES, articleFuelKind } from "../utils/articles";
import BatteryPicture from "./BatteryPictures";
import { Link } from "react-router-dom";
import { CELL_GUIDE } from "../utils/cells";

const Field = ({ label, children, hint, wide }) => (
  <label className={`decl-field${wide ? " wide" : ""}`}>
    <span>{label}</span>
    {children}
    {hint && <small>{hint}</small>}
  </label>
);

/** "How do I tell which battery it has?": what to look for on each type. */
export const BatteryHelp = ({ open }) => (
  <details className="battery-help wide" open={open}>
    <summary>How do I tell which battery it has?</summary>
    <p>
      Look at the label on the battery itself (lift the cover or open the battery box), or check the item's technical
      manual or data plate. If it still isn't clear, don't guess — ask your certifying official.
    </p>
    <div className="battery-cards">
      {Object.entries(BATTERY_TYPES)
        .filter(([, b]) => b.lookFor)
        .map(([k, b]) => (
          <section key={k} className="battery-card">
            <BatteryPicture type={k} />
            <h4>{b.label}</h4>
            <p className="battery-where">{b.where}</p>
            <ul>
              {b.lookFor.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            {CELL_GUIDE[k] && (
              <div className="battery-cells">
                <h5>How many cells? ({CELL_GUIDE[k].perCell})</h5>
                <ul>
                  {CELL_GUIDE[k].how.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
                <p className="battery-example">Example: {CELL_GUIDE[k].example}</p>
              </div>
            )}
            <p className="battery-doc">
              Declared as: {b.psn ? `${b.psn}, Class ${b.cls}` : "—"}
              {b.nonHazardous && " — or “Non-hazardous battery installed” when it meets the non-spillable / dry battery exception"}
            </p>
          </section>
        ))}
    </div>
    <p className="cells-link">
      Need the number of cells? <Link to="/calculators?calc=cells">Work it out in the Battery cells calculator</Link> — by the code on the label,
      a common battery type, or step by step.
    </p>
  </details>
);

/**
 * Fuel, batteries and other accessorial hazards of a vehicle, engine or equipment.
 * They build Additional Handling Information (AFMAN 24-604 Key 19.8.1).
 */
const ArticleDetails = ({ value, onChange, kind, showFuelLevel = false, fuelLevels }) => {
  const d = value || {};
  const set = (k) => (e) => onChange({ ...d, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const fk = articleFuelKind(kind);
  const purged = d.fuel === "purged";
  const battery = d.battery || "none";
  return (
    <>
      {showFuelLevel && fuelLevels && (
        <Field label="Fuel level">
          <select value={fuelLevels[d.fuel] ? d.fuel : "residual"} onChange={set("fuel")}>
            {Object.entries(fuelLevels).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Field>
      )}
      {fk && !purged && (
        <>
          <Field label="Fuel type" hint={FUEL_TYPES[d.fuelType]?.psn ? `Declared as: ${FUEL_TYPES[d.fuelType].psn}, Class ${FUEL_TYPES[d.fuelType].cls}` : undefined}>
            <select value={d.fuelType || ""} onChange={set("fuelType")}>
              {FUEL_GROUPS.map((g) => {
                const opts = Object.entries(FUEL_TYPES).filter(([, f]) => f.group === g && (f.other || (fk === "gas" ? f.gas : !f.gas)));
                return opts.length ? (
                  <optgroup key={g} label={g}>
                    {opts.map(([k, f]) => (
                      <option key={k} value={k}>
                        {f.label}
                      </option>
                    ))}
                  </optgroup>
                ) : null;
              })}
            </select>
          </Field>
          {FUEL_TYPES[d.fuelType]?.other && (
            <>
              <Field label="Fuel name" hint="As it goes on the declaration, e.g. its proper shipping name, or the name of a non-hazardous fuel.">
                <input value={d.fuelName || ""} onChange={set("fuelName")} />
              </Field>
              <Field label="Hazard class" hint="Leave blank for a non-hazardous fuel.">
                <input value={d.fuelClass || ""} onChange={set("fuelClass")} placeholder="e.g. 3" />
              </Field>
            </>
          )}
          {!(fk !== "gas" && (d.fuel || "residual") === "residual" && showFuelLevel) && (
          <Field label="Amount of fuel" hint="In the tanks and system. Drained? Enter your estimate of what's left.">
            <div className="pkg-qty">
              <input type="number" min="0" step="any" inputMode="decimal" value={d.fuelAmount || ""} onChange={set("fuelAmount")} aria-label="Amount of fuel" />
              <select value={d.fuelUnit || (fk === "gas" ? "kg" : "L")} onChange={set("fuelUnit")} aria-label="Fuel unit">
                {(fk === "gas" ? ["kg", "lb"] : ["mL", "L", "gal"]).map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </Field>
          )}
        </>
      )}
      <Field label="Battery type" hint={battery === "unknown" ? "Open the guide below to work it out." : BATTERY_TYPES[battery]?.lookFor ? "Should look like this:" : undefined}>
        <select value={battery} onChange={set("battery")}>
          {Object.entries(BATTERY_TYPES).map(([k, b]) => (
            <option key={k} value={k}>
              {b.label}
            </option>
          ))}
        </select>
        <BatteryPicture type={battery} className="battery-picture battery-picture-small" />
      </Field>
      {!["none", "unknown"].includes(battery) && (
        <Field label="Number of batteries">
          <input type="number" min="1" step="1" inputMode="numeric" value={d.batteryCount ?? "1"} onChange={set("batteryCount")} />
        </Field>
      )}
      {kind !== "machinery" && (
        <>
          <Field label="Fire extinguishers (in holders)" hint="Leave blank if none.">
            <input type="number" min="0" step="1" inputMode="numeric" value={d.extinguishers || ""} onChange={set("extinguishers")} />
          </Field>
          <Field label="Jerricans of fuel (in holders)" hint="Number × liters each. Leave blank if none.">
            <div className="pkg-qty">
              <input type="number" min="0" step="1" inputMode="numeric" value={d.jerricans || ""} onChange={set("jerricans")} aria-label="Number of jerricans" />
              <input type="number" min="0" step="any" inputMode="decimal" value={d.jerricanL || ""} onChange={set("jerricanL")} aria-label="Liters in each jerrican" placeholder="L each" />
            </div>
          </Field>
        </>
      )}
      <BatteryHelp open={battery === "unknown"} />
    </>
  );
};

export default ArticleDetails;
