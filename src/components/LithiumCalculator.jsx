import React, { useState } from "react";
import { LIMITS, LITHIUM_G_PER_AH, classifyRating, estimateLithiumGrams, wattHours } from "../utils/lithium";
import { Link, useSearchParams } from "react-router-dom";

const fmt = (n, d = 2) => (n === null || n === undefined || !Number.isFinite(n) ? "—" : n.toLocaleString(undefined, { maximumFractionDigits: d }));

const UN = {
  ion: { battery: "UN3480 Lithium ion batteries", packed: "UN3481 Lithium ion batteries packed with equipment", contained: "UN3481 Lithium ion batteries contained in equipment" },
  metal: { battery: "UN3090 Lithium metal batteries", packed: "UN3091 Lithium metal batteries packed with equipment", contained: "UN3091 Lithium metal batteries contained in equipment" },
};

const SIZE_TEXT = {
  small: "Smaller battery: may use the § 173.185(c) / AFMAN A3.3.9.2.3 exceptions",
  highwayOnly: "Highway or rail only: excepted up to the higher ground limits, marked “FORBIDDEN FOR TRANSPORT ABOARD AIRCRAFT AND VESSEL”",
  full: "Fully regulated (§ 173.185(b) / AFMAN A13.7–A13.9)",
};

/**
 * Lithium content calculator: Wh for lithium ion (V × Ah), grams of lithium for lithium metal,
 * per cell and per battery, with the size limits that decide how it ships.
 */
const LithiumCalculator = () => {
  const [chem, setChem] = useState("ion");
  const [ratingFor, setRatingFor] = useState("battery"); // the values entered are for the whole battery or one cell
  const [method, setMethod] = useState("vah"); // ion: "vah" (volts × capacity) or "wh"; metal: "g" or "estimate"
  const [volts, setVolts] = useState("");
  const [capacity, setCapacity] = useState("");
  const [capUnit, setCapUnit] = useState("mAh");
  const [wh, setWh] = useState("");
  const [grams, setGrams] = useState("");
  // ?cells=N: handed over from the Battery cells calculator
  const [params] = useSearchParams();
  const [cells, setCells] = useState(() => params.get("cells") || "1");
  const [config, setConfig] = useState("battery");
  const [count, setCount] = useState("1");
  const [massEach, setMassEach] = useState("");

  const n = Math.max(1, parseInt(cells, 10) || 1);
  const ion = chem === "ion";
  // the entered value, then per cell / per battery
  const entered = ion
    ? method === "wh"
      ? parseFloat(wh) || null
      : wattHours(volts, capacity, capUnit)
    : method === "g"
      ? parseFloat(grams) || null
      : estimateLithiumGrams(capacity, capUnit);
  const perCell = entered === null ? null : ratingFor === "battery" ? entered / n : entered;
  const result = perCell ? classifyRating(chem, perCell, n) : null;
  const unit = LIMITS[chem].unit;
  const k = Math.max(1, parseInt(count, 10) || 1);
  const totalKg = parseFloat(massEach) > 0 ? parseFloat(massEach) * k : null;

  const switchChem = (c) => {
    setChem(c);
    setMethod(c === "ion" ? "vah" : "g");
  };

  return (
    <section className="calc-card" id="lithium">
      <h2>Lithium battery content</h2>
      <p className="calc-intro">
        Work out a lithium ion battery's watt-hour rating, or a lithium metal battery's lithium content, per cell and per
        battery — the figures that decide whether it ships as a smaller, excepted battery or fully regulated.
      </p>

      <div className="calc-grid">
        <label className="calc-field">
          <span>Chemistry</span>
          <select value={chem} onChange={(e) => switchChem(e.target.value)}>
            <option value="ion">Lithium ion (rechargeable)</option>
            <option value="metal">Lithium metal (non-rechargeable)</option>
          </select>
        </label>
        <label className="calc-field">
          <span>Shipped as</span>
          <select value={config} onChange={(e) => setConfig(e.target.value)}>
            <option value="battery">Cells or batteries on their own</option>
            <option value="packed">Packed with equipment</option>
            <option value="contained">Contained in equipment</option>
          </select>
        </label>
        <label className="calc-field">
          <span>Cells in the battery</span>
          <input type="number" min="1" step="1" value={cells} onChange={(e) => setCells(e.target.value)} />
          <small>
            1 = a single cell (or single-cell battery). Not sure? <Link to="/calculators?calc=cells">Work it out in Battery cells</Link>.
          </small>
        </label>

        <label className="calc-field">
          <span>The values below are for</span>
          <select value={ratingFor} onChange={(e) => setRatingFor(e.target.value)}>
            <option value="battery">The whole battery</option>
            <option value="cell">One cell</option>
          </select>
        </label>

        {ion ? (
          <label className="calc-field">
            <span>I know</span>
            <select value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="vah">Volts and capacity (mAh or Ah)</option>
              <option value="wh">The watt-hour rating</option>
            </select>
          </label>
        ) : (
          <label className="calc-field">
            <span>I know</span>
            <select value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="g">The lithium content (g)</option>
              <option value="estimate">Only the capacity (estimate it)</option>
            </select>
          </label>
        )}

        {ion && method === "wh" && (
          <label className="calc-field">
            <span>Watt-hours (Wh)</span>
            <input type="number" min="0" step="any" value={wh} onChange={(e) => setWh(e.target.value)} />
          </label>
        )}
        {ion && method === "vah" && (
          <label className="calc-field">
            <span>Nominal voltage (V)</span>
            <input type="number" min="0" step="any" value={volts} onChange={(e) => setVolts(e.target.value)} />
            <small>The nominal (rated) voltage on the label, e.g. 3.6 V per cell.</small>
          </label>
        )}
        {(method === "vah" || method === "estimate") && (
          <label className="calc-field">
            <span>Rated capacity</span>
            <div className="calc-input-row">
              <input type="number" min="0" step="any" value={capacity} onChange={(e) => setCapacity(e.target.value)} />
              <select value={capUnit} onChange={(e) => setCapUnit(e.target.value)} aria-label="Capacity unit">
                <option value="mAh">mAh</option>
                <option value="Ah">Ah</option>
              </select>
            </div>
          </label>
        )}
        {!ion && method === "g" && (
          <label className="calc-field">
            <span>Lithium content (g)</span>
            <input type="number" min="0" step="any" value={grams} onChange={(e) => setGrams(e.target.value)} />
            <small>From the safety data sheet or UN 38.3 test summary.</small>
          </label>
        )}

        <label className="calc-field">
          <span>{config === "contained" ? "Batteries in the equipment" : "Batteries in the package"}</span>
          <input type="number" min="1" step="1" value={count} onChange={(e) => setCount(e.target.value)} />
        </label>
        <label className="calc-field">
          <span>Mass of each battery (kg)</span>
          <input type="number" min="0" step="any" value={massEach} onChange={(e) => setMassEach(e.target.value)} />
          <small>Optional: for the per-package mass limits.</small>
        </label>
      </div>

      {result ? (
        <>
          <div className="calc-results" aria-live="polite">
            <div className="calc-result">
              <div className="calc-result-label">{ion ? "Watt-hours" : "Lithium content"} per cell</div>
              <div className="calc-result-value">
                {fmt(result.perCell)} {unit}
              </div>
              <div className="calc-result-sub">
                Limit for smaller cells: {LIMITS[chem].cell} {unit}
              </div>
            </div>
            {result.isBattery && (
              <div className="calc-result">
                <div className="calc-result-label">{ion ? "Watt-hours" : "Lithium content"} per battery</div>
                <div className="calc-result-value">
                  {fmt(result.perBattery)} {unit}
                </div>
                <div className="calc-result-sub">
                  Limit for smaller batteries: {LIMITS[chem].battery} {unit}
                </div>
              </div>
            )}
            <div className="calc-result">
              <div className="calc-result-label">In {k} batter{k === 1 ? "y" : "ies"}</div>
              <div className="calc-result-value">
                {fmt(result.perBattery * k)} {unit}
              </div>
              <div className="calc-result-sub">{totalKg ? `${fmt(totalKg)} kg of batteries` : "Add the mass for the kg limits"}</div>
            </div>
          </div>

          <ul className="li-verdict">
            <li>
              <strong>UN number:</strong> {UN[chem][config]}
            </li>
            <li>
              <strong>By aircraft:</strong> {SIZE_TEXT[result.air]}
            </li>
            <li>
              <strong>By highway or rail (49 CFR):</strong> {SIZE_TEXT[result.ground]}
            </li>
            {config === "battery" && result.air === "small" && (
              <li>
                <strong>AFMAN Table A3.5:</strong> {result.afman.band} — {result.afman.maxCount ? `no more than ${result.afman.maxCount} per package` : "no limit on the number"}
                {result.afman.maxKg ? `, no more than ${result.afman.maxKg} kg net` : ""}.
                {result.afman.maxCount && k > result.afman.maxCount && <span className="li-over"> {k} is over the limit.</span>}
              </li>
            )}
            {config !== "battery" && result.air === "small" && (
              <li>
                <strong>By aircraft with equipment (§ 173.185(c)(4)):</strong> no more than needed to power the equipment plus two spare sets, and 5 kg of batteries per package.
                {totalKg > 5 && <span className="li-over"> {fmt(totalKg)} kg is over 5 kg.</span>}
              </li>
            )}
            {config === "battery" && result.air === "small" && (
              <li>
                <strong>By aircraft on their own (§ 173.185(c)(5)):</strong> fully marked and labeled; non-specification packaging allowed up to {ion ? "10" : "2.5"} kg per package.
                {totalKg > (ion ? 10 : 2.5) && <span className="li-over"> {fmt(totalKg)} kg needs PG II packaging.</span>}
              </li>
            )}
            {ion && config === "battery" && (
              <li>
                <strong>Lithium ion on its own by aircraft:</strong> cargo aircraft only, at no more than 30% state of charge (special provision A100).
              </li>
            )}
            {!ion && config === "battery" && (
              <li>
                <strong>Lithium metal on its own:</strong> forbidden on passenger aircraft (§ 172.101 column 9A); cargo aircraft only.
              </li>
            )}
          </ul>
        </>
      ) : (
        <p className="note">Enter the {ion ? "voltage and capacity, or the watt-hours" : "lithium content, or the capacity to estimate it"}.</p>
      )}

      <details className="calc-method">
        <summary>How this is calculated</summary>
        <ul>
          <li>Watt-hours = nominal voltage (V) × rated capacity (Ah). 1,000 mAh = 1 Ah.</li>
          <li>Per cell = the battery's figure ÷ the number of cells (assumes identical cells), or the cell figure × cells for the battery.</li>
          <li>
            Lithium metal content without the manufacturer's figure: estimated at about {LITHIUM_G_PER_AH} g of lithium per Ah of capacity per
            cell. This is only an estimate — use the value on the safety data sheet or UN 38.3 test summary when you certify.
          </li>
          <li>
            Smaller-battery limits (§ 173.185(c)(1), AFMAN A3.3.9.2.3): lithium ion 20 Wh per cell and 100 Wh per battery; lithium metal 1 g per cell
            and 2 g per battery. By highway or rail only: 60 Wh / 300 Wh and 5 g / 25 g (§ 173.185(c)(1)(iv)).
          </li>
        </ul>
      </details>
    </section>
  );
};

export default LithiumCalculator;
