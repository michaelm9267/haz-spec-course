import React, { useId, useMemo, useState } from "react";
import { BOTTLE_CONSTANTS, BOTTLE_DEFAULTS, BOTTLE_GASES, bottleConversion, fixed, gasGravity } from "../utils/bottleConversion";

/** A number field with its unit and an inline error tied to it for screen readers. */
const NumberField = ({ label, unit, value, onChange, error, hint, min, step = "any", inputMode = "decimal", children }) => {
  const id = useId();
  const errId = `${id}-error`;
  const hintId = `${id}-hint`;
  return (
    <div className={`calc-field${error ? " has-error" : ""}`}>
      <label htmlFor={id}>{label}</label>
      <div className="calc-input-row">
        <input
          id={id}
          type="number"
          min={min}
          step={step}
          inputMode={inputMode}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={[error ? errId : null, hint ? hintId : null].filter(Boolean).join(" ") || undefined}
        />
        {children || <span className="calc-unit">{unit}</span>}
      </div>
      {hint && <small id={hintId}>{hint}</small>}
      {error && (
        <small id={errId} className="calc-error" role="alert">
          {error}
        </small>
      )}
    </div>
  );
};

const BottleConversion = () => {
  const [form, setForm] = useState(BOTTLE_DEFAULTS);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));
  const { result, errors = {} } = useMemo(() => bottleConversion(form), [form]);
  const gasId = useId();
  const sg = gasGravity(form.gas);
  const { pi, cubicInchesPerCubicFoot, gasWeightFactor, kilogramsPerPound, kpaPerPsi } = BOTTLE_CONSTANTS;

  return (
    <section className="calc-card bottle-calc">
      <h2>Gas bottle conversion</h2>
      <p className="calc-intro">
        Estimates the net gas in kilograms from the cylinder's pressure, its inside dimensions and the gas's specific gravity. Enter the dimensions of the
        cylinder's <strong>internal gas space</strong>. Every cylinder counted is assumed to have the same dimensions and pressure.
      </p>

      <div className="calc-grid">
        <div className="calc-field">
          <label htmlFor={gasId}>Gas</label>
          <select id={gasId} value={form.gas} onChange={(e) => set("gas")(e.target.value)} aria-invalid={Boolean(errors.gas)}>
            {BOTTLE_GASES.map((g) => (
              <option key={g.name} value={g.name}>
                {g.name}
              </option>
            ))}
          </select>
          {errors.gas && (
            <small className="calc-error" role="alert">
              {errors.gas}
            </small>
          )}
        </div>

        <div className="calc-field">
          <span id={`${gasId}-sg`}>Specific gravity (air = 1)</span>
          <output className="calc-static" aria-labelledby={`${gasId}-sg`}>
            {sg !== undefined ? sg.toFixed(3) : "—"}
          </output>
          <small>Set by the gas chosen.</small>
        </div>

        <NumberField label="Number of cylinders" unit="cylinders" value={form.count} onChange={set("count")} error={errors.count} min="1" step="1" inputMode="numeric" />

        <NumberField
          label="Cylinder radius (not diameter)"
          unit="in"
          value={form.radius}
          onChange={set("radius")}
          error={errors.radius}
          min="0"
          hint="Half the inside diameter."
        />

        <NumberField label="Cylinder height" unit="in" value={form.height} onChange={set("height")} error={errors.height} min="0" hint="Inside height of the gas space." />

        <NumberField label="Pressure" value={form.pressure} onChange={set("pressure")} error={errors.pressure} min="0">
          <select value={form.pressureUnit} onChange={(e) => set("pressureUnit")(e.target.value)} aria-label="Pressure unit">
            <option value="psi">PSI</option>
            <option value="kpa">kPa</option>
          </select>
        </NumberField>
      </div>

      <div className="bottle-actions">
        <button type="button" className="decl-secondary" onClick={() => setForm(BOTTLE_DEFAULTS)}>
          Reset
        </button>
      </div>

      {errors.form && (
        <p className="note" role="alert">
          {errors.form}
        </p>
      )}

      {result ? (
        <div className="calc-results" aria-live="polite">
          <div className="calc-result bottle-primary">
            <div className="calc-result-label">Total Net Gas Quantity (estimate)</div>
            <div className="calc-result-value">{fixed(result.totalGasKg, 4)} kg</div>
          </div>
          <div className="calc-result">
            <div className="calc-result-label">Total gas weight</div>
            <div className="calc-result-value">{fixed(result.totalGasLb, 4)} lb</div>
          </div>
          <div className="calc-result">
            <div className="calc-result-label">Total cylinder volume</div>
            <div className="calc-result-value">{fixed(result.totalVolumeIn3, 5)} in³</div>
            <div className="calc-result-sub">{fixed(result.totalVolumeFt3, 8)} ft³</div>
          </div>
          <div className="calc-result">
            <div className="calc-result-label">Specific gravity</div>
            <div className="calc-result-value">{result.specificGravity.toFixed(3)}</div>
            <div className="calc-result-sub">
              {form.gas}
              {form.pressureUnit === "kpa" && ` · ${fixed(result.pressurePsi, 2)} PSI`}
            </div>
          </div>
        </div>
      ) : (
        !errors.form && <p className="note">Fix the highlighted entries to see the result.</p>
      )}

      <p className="calc-method-note">
        Estimate using the legacy Bottle Conversion spreadsheet method. This calculation does not account for temperature, gas compressibility, or phase
        changes. It doesn't establish regulatory compliance and isn't validated for every gas listed: confirm the net quantity against the cylinder
        markings, the supplier and the applicable regulation.
      </p>

      <details className="calc-method">
        <summary>Calculation details</summary>
        <ul>
          <li>Pressure in kPa is converted first: PSI = kPa ÷ {kpaPerPsi}.</li>
          <li>Volume per cylinder (in³) = height × radius² × π, with π = {pi}.</li>
          <li>Total volume (in³) = volume per cylinder × number of cylinders.</li>
          <li>Total volume (ft³) = total volume (in³) ÷ {cubicInchesPerCubicFoot}.</li>
          <li>
            Total gas (lb) = pressure (PSI) × total volume (ft³) × specific gravity × {gasWeightFactor}.
          </li>
          <li>Total net gas (kg) = total gas (lb) × {kilogramsPerPound}.</li>
        </ul>
        <p>
          These are the workbook's own constants (π = 3.142 rather than the exact value, 0.4536 kg per lb), kept so the results match the spreadsheet.
          Results are shown rounded; the calculation uses full precision.
        </p>
      </details>
    </section>
  );
};

export default BottleConversion;
