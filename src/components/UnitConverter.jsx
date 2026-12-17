import React, { useState } from "react";
import { DIMENSIONS, STATES, UNITS, convert, formatQuantity, unitsFor } from "../utils/units";

/** Every unit this state can show, grouped as <optgroup>s by what it measures. */
const UnitOptions = ({ state, dims = STATES[state].dims }) =>
  dims.map((dim) => (
    <optgroup key={dim} label={DIMENSIONS[dim].label}>
      {unitsFor(state, dim).map((u) => (
        <option key={u} value={u}>
          {UNITS[u].label}
        </option>
      ))}
    </optgroup>
  ));

const UnitConverter = () => {
  const [state, setState] = useState("liquid");
  const [value, setValue] = useState("1");
  const [from, setFrom] = useState(STATES.liquid.from);
  const [to, setTo] = useState(STATES.liquid.to);
  const [sg, setSg] = useState("1");

  const choose = (s) => {
    setState(s);
    setFrom(STATES[s].from);
    setTo(STATES[s].to);
  };
  const fromDim = UNITS[from].dim;
  // a liquid's volume and weight convert into each other; anything else stays in its kind
  const toDimsFor = (u) => (state === "liquid" ? STATES.liquid.dims : [UNITS[u].dim]);
  const toDims = toDimsFor(from);
  const changeFrom = (u) => {
    setFrom(u);
    if (!toDimsFor(u).includes(UNITS[to].dim) || to === u) {
      // the dimension's base unit (kg, L, kPa), or the next one if that's what you have
      const base = DIMENSIONS[UNITS[u].dim].base;
      setTo(base !== u ? base : unitsFor(state, UNITS[u].dim).find((x) => x !== u));
    }
  };
  const needsSg = UNITS[from].dim !== UNITS[to].dim;
  const opts = { sg };
  const n = parseFloat(value);
  const result = Number.isFinite(n) ? convert(n, from, to, opts) : null;
  const table = toDims.flatMap((dim) => unitsFor(state, dim)).filter((u) => u !== from);

  return (
    <section className="calc-card unit-converter">
      <h2>Unit converter</h2>
      <p className="calc-intro">
        Pick what you're shipping, enter the amount in the unit you have, and choose the unit you want. A liquid's
        volume converts to weight through its specific gravity (on the SDS, Section 9).
      </p>

      <fieldset className="unit-state">
        <legend>Material is a</legend>
        {Object.entries(STATES).map(([key, s]) => (
          <label key={key}>
            <input type="radio" name="unit-state" value={key} checked={state === key} onChange={() => choose(key)} />
            {s.label}
          </label>
        ))}
      </fieldset>

      <div className="calc-grid">
        <label className="calc-field">
          <span>Amount</span>
          <input type="number" step="any" value={value} onChange={(e) => setValue(e.target.value)} />
        </label>
        <label className="calc-field">
          <span>Unit you have</span>
          <select value={from} onChange={(e) => changeFrom(e.target.value)}>
            <UnitOptions state={state} />
          </select>
        </label>
        <label className="calc-field">
          <span>Unit you want</span>
          <select value={to} onChange={(e) => setTo(e.target.value)}>
            <UnitOptions state={state} dims={toDims} />
          </select>
        </label>
        {state === "liquid" && (
          <label className="calc-field">
            <span>Specific gravity</span>
            <input type="number" min="0" step="any" value={sg} onChange={(e) => setSg(e.target.value)} />
            <small>Water is 1. Only used to convert between volume and weight.</small>
          </label>
        )}
      </div>

      <div className="calc-results" aria-live="polite">
        <div className="calc-result">
          <div className="calc-result-label">
            {formatQuantity(n)} {UNITS[from].sym} =
          </div>
          <div className="calc-result-value" data-testid="unit-result">
            {result === null ? "—" : `${formatQuantity(result)} ${UNITS[to].sym}`}
          </div>
          <div className="calc-result-sub">{UNITS[to].label}</div>
        </div>
      </div>
      {!Number.isFinite(n) && <p className="note">Enter an amount.</p>}
      {needsSg && !(parseFloat(sg) > 0) && <p className="note">Enter a specific gravity above zero to convert between volume and weight.</p>}
      {state === "gas" && fromDim === "pressure" && (
        <p className="note">Gauge stays gauge: a gauge reading (psig) converts to a gauge reading in the other unit. For absolute pressure, add 14.7 psi (101.325 kPa).</p>
      )}

      {Number.isFinite(n) && (
        <table className="q-table unit-table">
          <caption>
            {formatQuantity(n)} {UNITS[from].label} in every unit
          </caption>
          <tbody>
            {table.map((u) => (
              <tr key={u} className={u === to ? "unit-chosen" : undefined}>
                <th scope="row">{UNITS[u].label}</th>
                <td>{formatQuantity(convert(n, from, u, opts))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <details className="calc-method">
        <summary>How this is calculated</summary>
        <ul>
          <li>1 lb = 0.45359237 kg; 1 oz = 28.349523125 g; 1 short ton = 2,000 lb.</li>
          <li>1 US gal = 231 in³ = 3.785411784 L; 1 US fl oz = 29.5735 mL; 1 ft³ = 28.3168 L.</li>
          <li>1 psi = 6.894757 kPa; 1 bar = 100 kPa; 1 atm = 101.325 kPa.</li>
          <li>Liquids: weight (kg) = volume (L) × specific gravity, since 1 L of water weighs 1 kg.</li>
        </ul>
        <p>
          Gases are shipped by weight, by the cylinder's water capacity (volume) or by pressure; convert within the
          one you have. To estimate how much gas a cylinder holds, use the Gas cylinder contents calculator.
        </p>
      </details>
    </section>
  );
};

export default UnitConverter;
