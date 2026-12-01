import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { CELL_VOLTS, COMMON_BATTERIES, COMMON_CODES, parseSP } from "../utils/cells";

/** A 4S2P pack: two rows (parallel) of four cells (series), with the links between them. */
export const SeriesParallelDiagram = () => (
  <svg className="cells-diagram" viewBox="0 0 300 150" role="img" aria-label="Diagram of a 4S2P battery: 4 cells in series, 2 strings in parallel, 8 cells">
    {[0, 1].map((row) =>
      [0, 1, 2, 3].map((i) => (
        <g key={`${row}-${i}`}>
          <rect x={30 + i * 62} y={30 + row * 56} width="44" height="28" rx="4" fill="#3b6fb6" stroke="#1f2933" />
          <rect x={74 + i * 62} y={39 + row * 56} width="4" height="10" fill="#1f2933" />
          <text x={52 + i * 62} y={48 + row * 56} fontSize="11" fontWeight="700" textAnchor="middle" fill="#fff">
            3.6V
          </text>
          {i < 3 && <line x1={78 + i * 62} y1={44 + row * 56} x2={92 + i * 62} y2={44 + row * 56} stroke="#1f2933" strokeWidth="2" />}
        </g>
      ))
    )}
    <line x1="22" y1="44" x2="22" y2="100" stroke="#c0392b" strokeWidth="2" />
    <line x1="22" y1="44" x2="30" y2="44" stroke="#c0392b" strokeWidth="2" />
    <line x1="22" y1="100" x2="30" y2="100" stroke="#c0392b" strokeWidth="2" />
    <line x1="282" y1="44" x2="282" y2="100" stroke="#c0392b" strokeWidth="2" />
    <line x1="264" y1="44" x2="282" y2="44" stroke="#c0392b" strokeWidth="2" />
    <line x1="264" y1="100" x2="282" y2="100" stroke="#c0392b" strokeWidth="2" />
    <text x="150" y="18" fontSize="11" fontWeight="700" textAnchor="middle" fill="#1f2933">
      4 in series (4S) = 4 × 3.6 V = 14.4 V
    </text>
    <text x="150" y="140" fontSize="11" fontWeight="700" textAnchor="middle" fill="#c0392b">
      2 strings in parallel (2P): same 14.4 V, double the Ah → 4S2P = 8 cells
    </text>
  </svg>
);

const n = (v) => {
  const x = parseFloat(v);
  return x > 0 ? x : null;
};
const LITHIUM_CHEMS = ["liIon", "lifepo4", "liMnO2", "liSO2", "liSOCl2"];

/** The answer, with the arithmetic, and a hand-off to the lithium content calculator. */
const Result = ({ series, parallel, sections = 1, lines = [], lithium }) => {
  const navigate = useNavigate();
  const total = series * parallel * sections;
  return (
    <div className="cells-result" aria-live="polite">
      <p className="cells-total">
        <strong>
          {total} cell{total === 1 ? "" : "s"}
        </strong>{" "}
        = {series} in series × {parallel} in parallel{sections > 1 ? ` × ${sections} sections` : ""}
      </p>
      {lines.length > 0 && (
        <ul className="cells-math">
          {lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      )}
      {lithium && (
        <button type="button" className="decl-secondary" onClick={() => navigate(`/calculators?calc=lithium&cells=${total}`)}>
          Use {total} cells in the lithium content calculator
        </button>
      )}
    </div>
  );
};

/** "Not sure": one question at a time, each shown once the one before is answered. */
const Walkthrough = () => {
  const [chem, setChem] = useState("");
  const [hasCode, setHasCode] = useState("");
  const [code, setCode] = useState("");
  const [volts, setVolts] = useState("");
  const [sections, setSections] = useState("1");
  const [knowsCap, setKnowsCap] = useState("");
  const [batteryAh, setBatteryAh] = useState("");
  const [cellAh, setCellAh] = useState("");

  const per = CELL_VOLTS[chem]?.volts;
  const sp = hasCode === "yes" ? parseSP(code) : null;
  const sec = Math.max(1, parseInt(sections, 10) || 1);
  const v = n(volts);
  const rawSeries = v && per ? v / sec / per : null;
  const series = sp ? sp.series : rawSeries ? Math.max(1, Math.round(rawSeries)) : null;
  const uneven = rawSeries && Math.abs(rawSeries - Math.round(rawSeries)) >= 0.15;
  const parallel = sp ? sp.parallel : knowsCap === "yes" && n(batteryAh) && n(cellAh) ? Math.max(1, Math.round(n(batteryAh) / n(cellAh))) : knowsCap === "no" ? 1 : null;
  const done = series && parallel && (hasCode === "yes" || knowsCap);

  const lines = [];
  if (sp) lines.push(`Code ${code.toUpperCase()}: ${sp.series} in series × ${sp.parallel} in parallel.`);
  else if (series) {
    lines.push(`${v} V${sec > 1 ? ` ÷ ${sec} sections` : ""} ÷ ${per} V per cell = ${(rawSeries).toFixed(2)} → ${series} cells in series${sec > 1 ? " per section" : ""}.`);
    if (knowsCap === "yes" && parallel) lines.push(`${n(batteryAh)} Ah ÷ ${n(cellAh)} Ah per cell = ${(n(batteryAh) / n(cellAh)).toFixed(2)} → ${parallel} in parallel.`);
    if (knowsCap === "no") lines.push("Cells in parallel unknown: counted as 1 — that's the fewest there can be. Check the data sheet or UN 38.3 test summary for the real number.");
  }

  return (
    <ol className="cells-steps">
      <li>
        <span className="cells-q">What kind of battery is it?</span>
        <select value={chem} onChange={(e) => setChem(e.target.value)} aria-label="Battery chemistry">
          <option value="">Choose…</option>
          {Object.entries(CELL_VOLTS).map(([k, c]) => (
            <option key={k} value={k}>
              {c.label} — {c.volts} V per cell
            </option>
          ))}
        </select>
        <small>Not sure? The battery guide (Packaging guide → battery type → “How do I tell which battery it has?”) shows what each looks like.</small>
      </li>

      {chem && (
        <li>
          <span className="cells-q">Does the label show a code like “4S” or “6S2P”?</span>
          <div className="cells-yesno">
            {["yes", "no"].map((a) => (
              <label key={a}>
                <input type="radio" name="hasCode" value={a} checked={hasCode === a} onChange={() => setHasCode(a)} /> {a === "yes" ? "Yes" : "No"}
              </label>
            ))}
          </div>
          {hasCode === "yes" && (
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. 6S2P" aria-label="Code on the label" />
          )}
          {hasCode === "yes" && code && !sp && <small className="cells-warn">That doesn't look like a code: it's a number, “S”, then optionally a number and “P”.</small>}
        </li>
      )}

      {chem && hasCode === "no" && (
        <li>
          <span className="cells-q">What voltage is printed on it?</span>
          <input type="number" min="0" step="any" value={volts} onChange={(e) => setVolts(e.target.value)} aria-label="Voltage on the label" />
          <small>The nominal voltage, e.g. “14.4 V” or “12 V”.</small>
          <label className="cells-sub">
            Separate sections (e.g. a switchable 12 V / 24 V battery):{" "}
            <input type="number" min="1" step="1" value={sections} onChange={(e) => setSections(e.target.value)} aria-label="Number of sections" />
          </label>
          {uneven && (
            <small className="cells-warn">
              {v} V doesn't divide evenly by {per} V per cell. Check the chemistry, or that this is the battery's nominal voltage.
            </small>
          )}
        </li>
      )}

      {chem && hasCode === "no" && series && (
        <li>
          <span className="cells-q">Do you know the battery's capacity (Ah) and one cell's capacity?</span>
          <small>Cells side by side (in parallel) add capacity but not voltage, so the voltage can't show them.</small>
          <div className="cells-yesno">
            {["yes", "no"].map((a) => (
              <label key={a}>
                <input type="radio" name="knowsCap" value={a} checked={knowsCap === a} onChange={() => setKnowsCap(a)} /> {a === "yes" ? "Yes" : "No"}
              </label>
            ))}
          </div>
          {knowsCap === "yes" && (
            <div className="cells-pair">
              <label>
                Battery Ah <input type="number" min="0" step="any" value={batteryAh} onChange={(e) => setBatteryAh(e.target.value)} aria-label="Battery capacity (Ah)" />
              </label>
              <label>
                One cell's Ah <input type="number" min="0" step="any" value={cellAh} onChange={(e) => setCellAh(e.target.value)} aria-label="One cell's capacity (Ah)" />
              </label>
            </div>
          )}
        </li>
      )}

      {done && (
        <li className="cells-answer">
          <span className="cells-q">Answer</span>
          <Result series={series} parallel={parallel} sections={sp ? 1 : sec} lines={lines} lithium={LITHIUM_CHEMS.includes(chem)} />
        </li>
      )}
    </ol>
  );
};

/**
 * Battery cells calculator: from a series/parallel code, a common battery, or a walkthrough.
 */
const CellCalculator = () => {
  const [mode, setMode] = useState("code");
  const [codeChoice, setCodeChoice] = useState("4S2P");
  const [customCode, setCustomCode] = useState("");
  const [batteryIdx, setBatteryIdx] = useState("");
  const [parallelOverride, setParallelOverride] = useState("");

  const code = codeChoice === "other" ? customCode : codeChoice;
  const sp = parseSP(code);
  const battery = COMMON_BATTERIES[batteryIdx];
  const bp = battery ? Math.max(1, parseInt(parallelOverride, 10) || battery.parallel) : null;

  return (
    <section className="calc-card" id="cells">
      <h2>Battery cells</h2>
      <p className="calc-intro">
        How many cells are in a battery: from the code on its label, from a common battery type, or — if you're not sure — step by step
        from the voltage and capacity. Cells in a row (series) add voltage; cells side by side (parallel) add capacity.
      </p>
      <SeriesParallelDiagram />

      <label className="calc-field cells-mode">
        <span>What do you know?</span>
        <select value={mode} onChange={(e) => setMode(e.target.value)} aria-label="What do you know?">
          <option value="code">The label shows a code (4S, 6S2P …)</option>
          <option value="battery">It's a common battery type</option>
          <option value="walk">Not sure — walk me through it</option>
        </select>
      </label>

      {mode === "code" && (
        <div className="calc-grid">
          <label className="calc-field">
            <span>Code on the label</span>
            <select value={codeChoice} onChange={(e) => setCodeChoice(e.target.value)} aria-label="Code on the label">
              {COMMON_CODES.map((c) => {
                const p = parseSP(c);
                return (
                  <option key={c} value={c}>
                    {c} — {p.series * p.parallel} cells ({(p.series * 3.6).toFixed(1)} V Li-ion)
                  </option>
                );
              })}
              <option value="other">Other — type it</option>
            </select>
          </label>
          {codeChoice === "other" && (
            <label className="calc-field">
              <span>Code</span>
              <input value={customCode} onChange={(e) => setCustomCode(e.target.value)} placeholder="e.g. 14S5P" aria-label="Code" />
              <small>A number and “S” (series), then optionally a number and “P” (parallel).</small>
            </label>
          )}
          <div className="calc-wide">
            {sp ? (
              <Result series={sp.series} parallel={sp.parallel} lines={[`${sp.series}S = ${sp.series} cells in a row; ${sp.parallel}P = ${sp.parallel} such row${sp.parallel > 1 ? "s" : ""} side by side.`]} lithium />
            ) : (
              <p className="note">Enter a code such as 4S, 6S2P or 13S4P.</p>
            )}
          </div>
        </div>
      )}

      {mode === "battery" && (
        <div className="calc-grid">
          <label className="calc-field">
            <span>Battery</span>
            <select
              value={batteryIdx}
              onChange={(e) => {
                setBatteryIdx(e.target.value);
                setParallelOverride("");
              }}
              aria-label="Battery"
            >
              <option value="">Choose…</option>
              {COMMON_BATTERIES.map((b, i) => (
                <option key={b.name} value={i}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          {battery && battery.series > 1 && LITHIUM_CHEMS.includes(battery.chem) && (
            <label className="calc-field">
              <span>Cells in parallel</span>
              <input type="number" min="1" step="1" value={parallelOverride || battery.parallel} onChange={(e) => setParallelOverride(e.target.value)} aria-label="Cells in parallel" />
              <small>If the label or data sheet shows “P” (e.g. 4S3P → 3). Otherwise 1.</small>
            </label>
          )}
          <div className="calc-wide">
            {battery ? (
              <Result
                series={battery.series}
                parallel={bp}
                sections={battery.sections || 1}
                lines={[`${battery.series} × ${CELL_VOLTS[battery.chem].volts} V = ${(battery.series * CELL_VOLTS[battery.chem].volts).toFixed(1)} V${battery.sections ? " per section" : ""}.`, battery.note].filter(Boolean)}
                lithium={LITHIUM_CHEMS.includes(battery.chem)}
              />
            ) : (
              <p className="note">Pick the battery.</p>
            )}
          </div>
        </div>
      )}

      {mode === "walk" && <Walkthrough />}

      <p className="calc-method-note">
        A starting point only: certify from the data sheet or UN 38.3 test summary, which state the number of cells.
      </p>
    </section>
  );
};

export default CellCalculator;
