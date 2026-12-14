import React, { useEffect, useState } from "react";
import { useRegulation } from "../regulations/RegulationContext";
import { fetchContainer } from "../utils/afmandb";
import { fetchSection } from "../utils/cfrdb";
import { ACTIVITY_UNITS, LIMITED_CONTENTS, activityFraction, afmanNuclides, cfrNuclides, limitedActivity, transportIndex } from "../utils/radioactive";
import { CfrText } from "./CfrViews";
import reportableQuantities from "../data-file/cfr/radionuclides.json";

const rqData = reportableQuantities
  .filter((row) => Number(row.rqTBq) > 0)
  .map((row) => ({ name: row.radionuclide, rq: Number(row.rqTBq) }));

const format = (value) => value === Infinity ? "Unlimited (activity only)" : Number(value.toPrecision(7)).toString();

const NumberField = ({ label, value, onChange }) => (
  <label className="calc-field">
    {label}
    <input type="number" min="0" step="any" value={value} onChange={(event) => onChange(event.target.value)} />
  </label>
);

const SelectField = ({ label, value, choices, onChange }) => (
  <label className="calc-field">
    {label}
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      {choices.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
    </select>
  </label>
);

const ActivityFields = ({ row, update }) => (
  <>
    <NumberField label="Activity" value={row.activity} onChange={(activity) => update({ activity })} />
    <SelectField label="Activity unit" value={row.unit} choices={Object.keys(ACTIVITY_UNITS).map((unit) => [unit, unit])} onChange={(unit) => update({ unit })} />
  </>
);

const NuclideField = ({ data, value, onChange }) => (
  <SelectField label="Radionuclide" value={value}
    choices={[["", "Select a radionuclide"], ...data.map((row, index) => [String(index), row.name])]} onChange={onChange} />
);

const nuclideRow = (id) => ({ id, nuclide: "", form: "a2", activity: "", unit: "MBq" });

const Result = ({ label, children }) => (
  <div className="calc-results" aria-live="polite">
    <div className="calc-result">
      <div className="calc-result-label">{label}</div>
      <div className="calc-result-value">{children}</div>
    </div>
  </div>
);

const WithNuclides = ({ title, Component }) => {
  const { key, config } = useRegulation();
  const [loaded, setLoaded] = useState(null);
  const afman = key === "afman";
  const supported = afman || key === "cfr";

  useEffect(() => {
    if (!supported) return;
    let active = true;
    const request = afman ? fetchContainer("attachment-11").then(afmanNuclides) : fetchSection("173.435").then(cfrNuclides);
    request.then(
      (data) => { if (active) setLoaded({ key, data }); },
      () => { if (active) setLoaded({ key, error: true }); }
    );
    return () => { active = false; };
  }, [afman, key, supported]);

  const current = loaded?.key === key ? loaded : null;
  return (
    <section className="calc-card">
      <h2>{title}</h2>
      {!supported && <p className="note">Select AFMAN 24-604 or 49 CFR to use this calculator.</p>}
      {supported && !current && <p role="status">Loading {config.name} radionuclide values…</p>}
      {current?.error && <p role="alert">The radionuclide table could not be loaded.</p>}
      {current?.data && <Component key={key} data={current.data} afman={afman} />}
    </section>
  );
};

const NuclideForm = ({ data, afman, reportable = false }) => {
  const [rows, setRows] = useState([nuclideRow(0)]);
  const getLimit = (row) => data[row.nuclide]?.[reportable ? "rq" : row.form];
  const fractions = rows.map((row) => activityFraction(row.activity, row.unit, getLimit(row)));
  const complete = fractions.every((fraction) => fraction !== null);
  const sum = complete ? fractions.reduce((total, fraction) => total + fraction, 0) : null;
  const verdict = reportable
    ? (sum >= 1 ? "Meets or exceeds the reportable quantity" : "Below the reportable quantity")
    : (sum <= 1 ? "Within Type A activity limit" : "Exceeds Type A activity limit");
  const source = afman
    ? "AFMAN A11.2.1, Table A11.1 and A26.5.2.1. See 49 CFR § 173.433(d) for mixtures."
    : "49 CFR § 173.435 and § 173.433(d).";
  return (
    <>
      <p className="calc-intro">{reportable
        ? "Compare the activity in one package with the reportable quantity for each known radionuclide."
        : "Check one radionuclide or a mixture against the Type A package activity limit."}</p>
      {rows.map((row, index) => {
        const update = (fields) => setRows((previous) => previous.map((entry) => entry.id === row.id ? { ...entry, ...fields } : entry));
        const limit = getLimit(row);
        return (
          <fieldset className="radioactive-entry" key={row.id}>
            <legend>Radionuclide {index + 1}</legend>
            <div className="calc-grid">
              <NuclideField data={data} value={row.nuclide} onChange={(nuclide) => update({ nuclide })} />
              {!reportable && <SelectField label="Material form" value={row.form} choices={[["a2", "Other form (A₂)"], ["a1", "Special form (A₁)"]]} onChange={(form) => update({ form })} />}
              <ActivityFields row={row} update={update} />
            </div>
            {limit === null && <p className="note">This value requires a source footnote or manual lookup.</p>}
            {limit > 0 && <p>{reportable ? "Reportable quantity" : "Activity limit"} {format(limit)}{Number.isFinite(limit) && " TBq"}{fractions[index] !== null && ` · Fraction ${format(fractions[index])}`}</p>}
            {rows.length > 1 && <button type="button" className="tab" onClick={() => setRows((previous) => previous.filter((entry) => entry.id !== row.id))}>Remove radionuclide {index + 1}</button>}
          </fieldset>
        );
      })}
      <button type="button" className="tab" onClick={() => setRows((previous) => [...previous, nuclideRow(previous.at(-1).id + 1)])}>Add radionuclide</button>
      {complete && <Result label="Sum of activity fractions">{format(sum)} · {verdict}</Result>}
      <p className="calc-method">
        <CfrText text={reportable
          ? (afman ? "AFMAN A26.5.2.2 and 49 CFR § 172.101, Appendix A (40 CFR 302.4, Appendix B)." : "49 CFR § 172.101, Appendix A (40 CFR 302.4, Appendix B).")
          : source} />
        {reportable ? " Use 40 CFR 302.4, Appendix B for unknown radionuclides or activities." : " Check the source table footnotes and other packaging requirements."}
      </p>
    </>
  );
};

const LimitedForm = ({ data, afman }) => {
  const [row, setRow] = useState(nuclideRow(0));
  const [contents, setContents] = useState("solid-other");
  const [concentration, setConcentration] = useState("");
  const [surface, setSurface] = useState("");
  const water = contents === "tritiated-water";
  const gas = contents === "tritium-gas";
  const selected = gas ? data.find(({ name }) => name === "H-3 (Tritium)") : data[row.nuclide];
  const limit = limitedActivity(contents, selected?.[LIMITED_CONTENTS[contents].form], concentration);
  const fraction = activityFraction(row.activity, row.unit, limit);
  const surfaceProvided = surface !== "" && Number.isFinite(Number(surface)) && Number(surface) >= 0;
  return (
    <>
      <p className="calc-intro">Compare the total activity of a single radionuclide with the Class 7 limited-quantity limit per package.</p>
      <div className="calc-grid">
        <SelectField label="Package contents" value={contents} choices={Object.entries(LIMITED_CONTENTS).map(([id, item]) => [id, item.label])} onChange={setContents} />
        {water && <NumberField label="Tritium concentration (TBq/L)" value={concentration} onChange={setConcentration} />}
        {!water && !gas && <NuclideField data={data} value={row.nuclide} onChange={(nuclide) => setRow({ ...row, nuclide })} />}
        <ActivityFields row={row} update={(fields) => setRow({ ...row, ...fields })} />
        <NumberField label="Maximum package surface dose rate (µSv/h, optional)" value={surface} onChange={setSurface} />
      </div>
      {limit === null && selected && !water && <p className="note">This value requires a source footnote or manual lookup.</p>}
      {limit !== null && <Result label="Limited-quantity activity limit per package">{format(limit)}{Number.isFinite(limit) && " TBq"}</Result>}
      {fraction !== null && <p role="status">{fraction <= 1 ? "Within the activity limit." : "Exceeds the activity limit."}</p>}
      {surfaceProvided && <p role="status">{Number(surface) <= 5 ? "Within the package surface dose-rate limit of 5 µSv/h." : "Exceeds the package surface dose-rate limit of 5 µSv/h."}</p>}
      <p className="calc-method">Use the cited requirements to check packaging, contamination, markings and any other conditions. Instruments, articles and mixtures require their own checks.</p>
      <p><CfrText text={afman ? "AFMAN A11.5.1, A11.5.4 and Table A11.2." : "49 CFR § 173.421 and Table 4 in § 173.425."} /></p>
    </>
  );
};

export function RadionuclideCalculator() {
  const { key } = useRegulation();
  const [check, setCheck] = useState("type-a");
  if (key !== "afman" && key !== "cfr") return <WithNuclides title="Radionuclide calculator" Component={NuclideForm} />;
  return (
    <>
      <div className="radioactive-entry">
        <SelectField label="Radionuclide check" value={check}
          choices={[["type-a", "Type A activity limit"], ["rq", "Reportable quantity (RQ)"]]} onChange={setCheck} />
      </div>
      {check === "type-a" ? <WithNuclides title="Radionuclide calculator" Component={NuclideForm} /> : (
        <section className="calc-card">
          <h2>Radionuclide calculator</h2>
          <NuclideForm key={key} data={rqData} afman={key === "afman"} reportable />
        </section>
      )}
    </>
  );
}
export const LimitedQuantityCalculator = () => <WithNuclides title="Limited quantity calculator" Component={LimitedForm} />;

export function TransportIndexCalculator() {
  const { key } = useRegulation();
  const [unit, setUnit] = useState("mSv/h");
  const [oneMeter, setOneMeter] = useState("");
  const [surface, setSurface] = useState("");
  const [controlled, setControlled] = useState(false);
  const afman = key === "afman";
  const supported = afman || key === "cfr";
  const result = transportIndex(oneMeter, unit, surface, controlled);
  return (
    <section className="calc-card">
      <h2>Transport index calculator</h2>
      {supported ? <>
        <p className="calc-intro">Use the maximum measured dose rate 1 meter from a single package. Add the maximum surface reading to determine the radioactive label category.</p>
        <div className="calc-grid">
          <SelectField label="Dose-rate unit for both readings" value={unit} choices={[["mSv/h", "mSv/h"], ["mrem/h", "mrem/h"]]} onChange={(next) => {
            setUnit(next);
            setOneMeter("");
            setSurface("");
          }} />
          <NumberField label="Maximum dose rate at 1 meter" value={oneMeter} onChange={setOneMeter} />
          <NumberField label="Maximum surface dose rate (optional)" value={surface} onChange={setSurface} />
        </div>
        <p><label><input type="checkbox" checked={controlled} onChange={(event) => setControlled(event.target.checked)} /> Highway route controlled quantity</label></p>
        {result && <Result label="Transport index">{result.index.toFixed(1)}{result.category && ` · ${result.category}`}</Result>}
        {result && (result.index > 10 || result.surfaceMsv > 2) && (
          <p className="note"><CfrText text={afman && result.index > 10 ? "TI above 10 requires SAAM airlift under Table A15.1. Check the applicable radiation limits." : afman ? "The surface dose rate exceeds 2 mSv/h. Review the applicable package limits." : "TI above 10 or a surface dose rate above 2 mSv/h requires review under the exclusive-use provisions of 49 CFR § 173.441."} /></p>
        )}
        <p className="calc-method">The index rounds up to the next tenth. Values of 0.05 or less are shown as zero.</p>
        <p><CfrText text={afman ? "AFMAN A15.4.6.1 and Table A15.1." : "49 CFR § 173.403 and § 172.403(c)."} /></p>
      </> : <p className="note">Select AFMAN 24-604 or 49 CFR to use this calculator.</p>}
    </section>
  );
}
