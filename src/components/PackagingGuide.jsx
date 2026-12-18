import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { loadDraft, saveDraft } from "./ShippersDeclaration";
import { useRegulation } from "../regulations/RegulationContext";
import ItemPicker from "./ItemPicker";
import PackageDrawing, { ArticleDrawing, FreightContainerDrawing, calloutNumbers } from "./PackageDrawing";
import { FREIGHT_CONTAINERS, freightContainerPlan } from "../utils/freightContainer";
import { technicalNameRequired, UNITS } from "../utils/declaration";
import {
  CONTAINERS,
  containerOf,
  containersFor,
  CYLINDER_BOX_ROLES,
  CYLINDER_SPECS,
  cylinderBox,
  declarationLines,
  defaultContainer,
  hazardLabels,
  defaultInner,
  INNERS,
  innersFor,
  isAirMode,
  isCylinderGas,
  modesFor,
  newPackage,
  packagingPlan,
  withPackages,
} from "../utils/packaging";
import { division } from "../utils/quantities";
import { SERVICE_NAMES, fedexService } from "../utils/fedex";
import { ARTICLE_LABELS, ITEM_EXAMPLES, articleKind, assetType, batteryFor, defaultArticle, fuelFor, fuelOptions } from "../utils/articles";
import ArticleDetails from "./ArticleDetails";
import { lithiumEntry } from "../utils/lithium";
import AssetPicker from "./AssetPicker";
import FedexToggle from "./FedexToggle";
import { CfrText } from "./CfrViews";
import CylinderBoxHelp from "./CylinderBoxHelp";
import Chapter3Toggle from "./Chapter3Toggle";
import { useChapter3 } from "../utils/chapter3";
import { CRYO_CARTS, isLoxLin } from "../utils/cryoCart";
import "../Styles/calculators.css";
import "../Styles/declaration.css";
import "../Styles/packaging.css";
import PsnChoice from "./PsnChoice";

const STORE = (key) => `hazref.packaging.${key}`;
const PKG_UNITS = Object.keys(UNITS).filter((u) => u !== "kg G");

const load = (key) => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE(key)));
    if (saved && Array.isArray(saved.packages)) return saved;
  } catch {
    // ignore unreadable or blocked storage
  }
  return { mode: "airPax", packages: [] };
};

const Field = ({ label, children, hint, wide }) => (
  <label className={`decl-field${wide ? " wide" : ""}`}>
    <span>{label}</span>
    {children}
    {hint && <small>{hint}</small>}
  </label>
);

const Cite = ({ children }) =>
  children ? (
    <span className="pkg-cite">
      <CfrText text={children} />
    </span>
  ) : null;

const limitsText = (row) => (row ? `${row.inner} per inner receptacle, ${row.outer} per package` : "");

/** What changes when a package goes as a limited quantity. */
const lqBenefits = (s, regKey) =>
  [
    "no UN-specification packaging needed (a strong outer packaging, 30 kg gross at most)",
    `the limited quantity ${s.air ? "“Y” " : ""}mark instead of the UN specification mark`,
    s.air ? "hazard labels are still required by air" : "no hazard labels",
    regKey === "afman"
      ? "LTD QTY in the Authorization column of the DAF Form 7507"
      : regKey === "iata"
        ? "“Limited Quantity” on the Shipper's Declaration"
        : "“Limited Quantity” on the shipping paper",
  ].join("; ");

/**
 * Suggests a limited quantity when the entry allows it, from the UN number and the
 * quantities entered (limitedQuantityCheck), or says what would have to change.
 */
const LqSuggestion = ({ s, item, pkg, regKey, onUse }) => {
  const use = (
    <button type="button" className="decl-secondary" onClick={onUse}>
      Use limited quantity
    </button>
  );
  if (s.status === "yes")
    return (
      <div className="pkg-lq-suggest yes" role="status">
        <p>
          <strong>Suggested: ship as a limited quantity.</strong> {item.un} at {s.quantity.text}
          {Number(pkg.inners) > 1 ? ` (${pkg.inners} × ${pkg.innerQty} ${pkg.unit})` : ""} is within the limits ({limitsText(s.row)}).
          As a limited quantity: {lqBenefits(s, regKey)}.
        </p>
        {use}
      </div>
    );
  if (s.status === "check")
    return (
      <div className="pkg-lq-suggest maybe" role="status">
        <p>
          <strong>May qualify as a limited quantity.</strong> {s.card.summary}
          {s.row ? ` Limits: ${limitsText(s.row)}.` : ""}
        </p>
        {use}
      </div>
    );
  if (s.status === "noqty")
    return (
      <p className="pkg-lq-suggest info">
        {item.un} can go as a limited quantity{s.row ? ` (${limitsText(s.row)})` : ""}. Enter the quantity to see if this package
        qualifies.
      </p>
    );
  // "over": the entry allows it, this package doesn't
  return (
    <p className="pkg-lq-suggest info">
      Not a limited quantity as packed: {s.problems.map((p) => p.replace(/ Choose a box.*$/, "")).join(" ")}
      {s.row ? ` To qualify: ${limitsText(s.row)}, in a combination packaging.` : ""}
    </p>
  );
};

/** What changes when a package goes as an excepted quantity. */
const eqBenefits = (regKey) =>
  regKey === "afman"
    ? "the excepted quantity mark (Figure A19.1) instead of the hazard marks and labels, and no Shipper's Declaration (A19.2.13)"
    : "the excepted quantity mark (§ 173.4a(g)) instead of the hazard marks and labels, and no shipping paper (§ 173.4a(h))";

/**
 * Suggests an excepted quantity when the entry allows it and the quantities entered
 * are within the limits (exceptedQuantityCheck). Shown ahead of the limited quantity
 * suggestion, since an excepted quantity is the lighter of the two.
 */
const EqSuggestion = ({ s, item, pkg, regKey, onUse }) => {
  const use = (
    <button type="button" className="decl-secondary" onClick={onUse}>
      Use excepted quantity
    </button>
  );
  const packing =
    regKey === "afman"
      ? "Pack it as A19.2.3–A19.2.7 require (inner receptacle, cushioned and absorbent intermediate packaging, strong rigid outer)"
      : "Pack it as § 173.4a(e)–(f) require (inner receptacle, cushioned intermediate packaging, strong rigid outer, drop and stacking tested)";
  if (s.status === "yes")
    return (
      <div className="pkg-lq-suggest yes" role="status">
        <p>
          <strong>Suggested: ship as an excepted quantity.</strong> {item.un} at {s.quantity.text}
          {Number(pkg.inners) > 1 ? ` (${pkg.inners} × ${pkg.innerQty} ${pkg.unit})` : ""} is within the limits ({limitsText(s.row)}).
          As an excepted quantity: {eqBenefits(regKey)}. {packing}. The marks and labels below are for a fully regulated package.{" "}
          <small>({s.card.cite})</small>
        </p>
        {use}
      </div>
    );
  return (
    <div className="pkg-lq-suggest maybe" role="status">
      <p>
        <strong>May qualify as an excepted quantity.</strong> {s.card.summary}
        {s.row ? ` Limits: ${limitsText(s.row)}.` : ""} <small>({s.card.cite})</small>
      </p>
      {use}
    </div>
  );
};

/** FedEx's own rules for this package (when "FedEx shipment" is ticked). */
const FedexBox = ({ checks, service }) =>
  checks.length > 0 && (
    <div className={`pkg-fedex${checks.some((c) => c.level === "error") ? " has-errors" : ""}`} role="alert">
      <h3>{service ? SERVICE_NAMES[service] : "FedEx"}</h3>
      <ul>
        {checks.map((c, i) => (
          <li key={i}>
            <span className="pkg-fedex-tag">{c.level === "error" ? "Not accepted:" : "Check:"}</span>
            {c.text} {c.cite && <small>({c.cite})</small>}
          </li>
        ))}
      </ul>
    </div>
  );

/**
 * Gas: a cylinder on its own, or cylinders in a box or crate built for them. For a box,
 * how many cylinders, their stamped specification and what the box does decide whether
 * it is the outer packaging or an overpack.
 */
const CylinderFields = ({ pkg, item, set, onChange, regKey }) => {
  const box = cylinderBox(pkg);
  const options = containersFor("gas", { item, regKey });
  const cart = options.includes(pkg.container) && CONTAINERS[pkg.container].cryo;
  return (
    <>
      <Field
        label="Packaging"
        hint={
          options.includes("cryoCart")
            ? "Liquid oxygen or nitrogen: a cylinder, or an A6.11.2 cart, trailer or tank."
            : options.includes("gasCart")
              ? "Cylinders in a box built to hold them, or mounted on a servicing cart (A3.3.2.13)."
              : "Cylinders in a box built to hold them: choose the box."
        }
      >
        <select value={options.includes(pkg.container) ? pkg.container : "cyl"} onChange={set("container")}>
          {options.map((k) => (
            <option key={k} value={k}>
              {CONTAINERS[k].name}
            </option>
          ))}
        </select>
      </Field>
      {pkg.container === "gasCart" && options.includes("gasCart") && (
        <>
          <Field label="Cylinders on the cart">
            <input type="number" min="1" step="1" inputMode="numeric" value={pkg.cartBottles ?? "1"} onChange={set("cartBottles")} />
          </Field>
          <Field label="Cylinder specification" hint="Stamped on each cylinder's shoulder.">
            <select value={pkg.cylSpec || ""} onChange={set("cylSpec")}>
              <option value="">Not checked yet</option>
              {CYLINDER_SPECS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </Field>
          <label className="decl-checkbox">
            <input type="checkbox" checked={Boolean(pkg.cartManifold)} onChange={(e) => onChange({ ...pkg, cartManifold: e.target.checked })} /> Cylinders joined by a manifold
          </label>
        </>
      )}
      {cart && (
        <Field label="Cart, trailer or tank" wide hint="Only the types AFMAN 24-604 A6.11.2 lists are authorized.">
          <select value={pkg.cryoCart || ""} onChange={set("cryoCart")}>
            <option value="">Choose the type</option>
            {Object.entries(CRYO_CARTS).map(([k, c]) => (
              <option key={k} value={k}>
                {c.label} ({c.cite})
              </option>
            ))}
          </select>
        </Field>
      )}
      {box && (
        <>
          <Field label="Cylinders in each box">
            <input type="number" min="1" step="1" inputMode="numeric" value={pkg.cylPerBox ?? "1"} onChange={set("cylPerBox")} />
          </Field>
          <Field label="Cylinder specification" hint="Stamped on the cylinder shoulder (e.g. “DOT-3AA2015”).">
            <select value={pkg.cylSpec || ""} onChange={set("cylSpec")}>
              <option value="">Not checked yet</option>
              {CYLINDER_SPECS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="What the box does"
            wide
            hint={box.forcedOuter ? `${box.spec} cylinders always need an outer packaging, so the box is the package.` : "Does each valve have its own cap or guard? If not, the box protects the valves and is the package."}
          >
            <select
              value={box.role}
              disabled={box.forcedOuter}
              onChange={(e) => onChange({ ...pkg, cylRole: e.target.value })}
            >
              <option value="">Not sure</option>
              {Object.entries(CYLINDER_BOX_ROLES).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <CylinderBoxHelp spec={box.spec} regKey={regKey} open={!box.role} onUse={(cylRole) => onChange({ ...pkg, cylRole })} />
        </>
      )}
    </>
  );
};

/** Fuel, battery and handling for a vehicle, engine, machinery or battery-powered equipment. */
const ArticleFields = ({ pkg, kind, fuels, regKey, set, onChange, chapter3 }) => (
  <>
    <div className="decl-field wide">
      <span>Item</span>
      <AssetPicker
        value={pkg.description || ""}
        prefer={assetType(kind)}
        placeholder={`${ITEM_EXAMPLES[kind]} — type to search or enter your own`}
        onChange={(description) => onChange({ ...pkg, description })}
        onPick={(a) => onChange({ ...pkg, description: a.name, battery: batteryFor(a, pkg.battery), fuelType: fuelFor(a, kind, pkg.fuelType) })}
      />
      <small>What it is, as it goes on the declaration: 1 × item × weight. Pick a common asset or type your own.</small>
    </div>
    <Field label="Container">
      <select value={["unpacked", "pallet", "crate"].includes(pkg.container) ? pkg.container : "unpacked"} onChange={set("container")}>
        {["unpacked", "pallet", "crate"].map((k) => (
          <option key={k} value={k}>
            {CONTAINERS[k].name}
          </option>
        ))}
      </select>
    </Field>
    <ArticleDetails value={pkg} onChange={onChange} kind={kind} showFuelLevel fuelLevels={fuels} />
    {kind === "vehicleLiquid" && regKey !== "afman" && (
      <label className="decl-checkbox">
        <input type="checkbox" checked={!!pkg.diesel} onChange={set("diesel")} /> Self-propelled, diesel fuel
      </label>
    )}
    {kind !== "machinery" && (
      <label className="decl-checkbox">
        <input type="checkbox" checked={!!pkg.notUpright} onChange={set("notUpright")} /> May be handled other than upright
      </label>
    )}
    {regKey === "afman" && chapter3 && (kind === "engineLiquid" || kind === "engineOther") && (
      <label className="decl-checkbox" title="AFMAN A7.11.2.2 / A13.20.2.2: under Chapter 3, wheeled engine-powered SE may keep up to one-half tank.">
        <input type="checkbox" checked={!!pkg.wheeled} onChange={set("wheeled")} /> Wheeled (on its own wheels or trailer-mounted)
      </label>
    )}
    {regKey === "afman" && chapter3 && kind === "vehicleLiquid" && (
      <label className="decl-checkbox" title="AFMAN A13.4.2.5.2: on the cargo ramp or on an aircraft with a steep angle of ascent, no more than one-half full per tank.">
        <input type="checkbox" checked={!!pkg.onRamp} onChange={set("onRamp")} /> On the cargo ramp, or on a KC-10 / KC-135 / KC-46
      </label>
    )}
  </>
);

/** Cells or batteries, their rating and condition (UN3090, UN3091, UN3480, UN3481). */
const LithiumFields = ({ pkg, li, regKey, mode, set }) => {
  const ion = li.chem === "ion";
  const unit = pkg.liUnit === "cell" ? "cell" : "battery";
  const air = regKey !== "cfr" || isAirMode(mode);
  return (
    <fieldset className="pkg-lithium wide">
      <legend>{ion ? "Lithium ion" : "Lithium metal"} {li.config === "battery" ? "cells or batteries" : li.config === "contained" ? "batteries contained in equipment" : "batteries packed with equipment"}</legend>
      <div className="decl-fields">
        <Field label="Cells or batteries?" hint="A single-cell battery counts as a cell.">
          <select value={unit} onChange={set("liUnit")}>
            <option value="battery">Batteries</option>
            <option value="cell">Cells</option>
          </select>
        </Field>
        <Field
          label={ion ? `Watt-hours (Wh) per ${unit}` : `Lithium content (g) per ${unit}`}
          hint={
            <>
              {ion ? "Printed on the case. Not there? Wh = volts × amp-hours." : "From the manufacturer's data sheet or test summary."}{" "}
              <Link to="/calculators?calc=lithium">Lithium content calculator</Link>
            </>
          }
        >
          <input type="number" min="0" step="any" inputMode="decimal" value={pkg.liRating ?? ""} onChange={set("liRating")} />
        </Field>
        <Field label={`Number of ${unit}s in the package`}>
          <input type="number" min="1" step="1" inputMode="numeric" value={pkg.liCount ?? "1"} onChange={set("liCount")} />
        </Field>
        {ion && li.config === "battery" && air && regKey !== "afman" && (
          <label className="decl-checkbox">
            <input type="checkbox" checked={!!pkg.liSoc30} onChange={set("liSoc30")} /> Charged to 30% or less
          </label>
        )}
        {li.config === "contained" && (
          <>
            <label className="decl-checkbox">
              <input type="checkbox" checked={!!pkg.liButton} onChange={set("liButton")} /> Only button cells
            </label>
            {regKey !== "afman" && (
              <label className="decl-checkbox" title="§ 173.185(c)(3): no mark for a consignment of no more than two packages, each with no more than four cells or two batteries installed.">
                <input type="checkbox" checked={!!pkg.liSmallConsignment} onChange={set("liSmallConsignment")} /> Two packages or fewer in this shipment
              </label>
            )}
          </>
        )}
        <label className="decl-checkbox">
          <input type="checkbox" checked={!!pkg.liDamaged} onChange={set("liDamaged")} /> Damaged, defective or recalled
        </label>
      </div>
    </fieldset>
  );
};

const LI_STATUS = {
  excepted: "Excepted smaller batteries",
  smallAir: "Smaller batteries by air: fully marked and labeled",
  full: "Fully regulated",
  damaged: "Damaged or defective",
};

/** The preparation rules for an article, in place of the package drawing. */
const ARTICLE_CAPTION = {
  box: "In a crate: markings and labels on the outside of the crate.",
  pallet: "Secured on a pallet or skid.",
  article: "Shipped unpackaged.",
};

/** Why nothing is required, quoting the rule, so the user can check it. */
const Exemption = ({ rule, what }) =>
  rule ? (
    <div className="pkg-none pkg-exempt">
      <p>
        <strong>No {what} required as prepared.</strong>
      </p>
      <blockquote>
        “{rule.text}” <Cite>{rule.cite}</Cite>
      </blockquote>
    </div>
  ) : (
    <p className="pkg-none">No {what} required as prepared — see “Also check” below.</p>
  );

/** Labels taken off by a rule (a Chapter 3 shipment's Cargo Aircraft Only label), quoted. */
const RemovedLabels = ({ plan }) =>
  (plan.labelsRemoved || []).map((r) => (
    <div key={r.key} className="pkg-none pkg-exempt">
      <p>
        <strong>{r.text} not required (Chapter 3).</strong>
      </p>
      <blockquote>
        “{r.rule.text}” <Cite>{r.rule.cite}</Cite>
      </blockquote>
    </div>
  ));

const ArticlePanel = ({ plan, kind, item }) => {
  const num = calloutNumbers(plan);
  const where = plan.container?.shape === "box" ? "box" : plan.container?.declarationType === "On a pallet" ? "pallet" : "article";
  return (
  <div className="pkg-article">
    <p className="pkg-article-kind">
      <strong>{ARTICLE_LABELS[kind]}</strong>
      {plan.article.nonRegulated && <span className="badge pkg-article-free">Not regulated as prepared</span>}
    </p>
    <div className="pkg-body">
      <figure className="pkg-figure">
        <ArticleDrawing plan={plan} kind={kind} item={item} />
        <figcaption>
          {ARTICLE_CAPTION[where]} Numbers match the lists. Illustration only — not to scale.
        </figcaption>
      </figure>
      <div className="pkg-lists">
        <h3>Marking</h3>
        {plan.exempt?.marks && <Exemption rule={plan.exempt.marks} what={plan.marks.length ? "hazmat markings" : "markings"} />}
        {plan.marks.length > 0 && (
          <ol className="pkg-numbered">
            {plan.marks.map((m) => (
              <li key={m.key} value={num[m.key]}>
                <strong>{m.text}</strong>
                <br />
                {m.detail} <Cite>{m.cite}</Cite>
              </li>
            ))}
          </ol>
        )}
        {!plan.marks.length && !plan.exempt?.marks && <Exemption rule={null} what="markings" />}
        <h3>Labels</h3>
        {plan.labels.length ? (
          <ol className="pkg-numbered">
            {plan.labels.map((l) => (
              <li key={l.key} value={num[l.key]}>
                <strong>{l.text}</strong> <Cite>{l.cite}</Cite>
              </li>
            ))}
          </ol>
        ) : (
          <Exemption rule={plan.exempt?.labels} what="hazard labels" />
        )}
        <RemovedLabels plan={plan} />
      </div>
    </div>
    <h3>How to prepare it</h3>
    <ol>
      {plan.packaging.map((p) => (
        <li key={p.text}>
          {p.text} <Cite>{p.cite}</Cite>
        </li>
      ))}
    </ol>
    {plan.notes.length > 0 && (
      <>
        <h3>Also check</h3>
        <ul className="pkg-notes">
          {plan.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </>
    )}
  </div>
  );
};

const PackageCard = ({ pkg, item, regKey, mode, fedex, chapter3, onChange, onRemove }) => {
  const plan = packagingPlan(item, pkg, { regKey, mode, fedex, chapter3 });
  const set = (k) => (e) =>
    onChange({
      ...pkg,
      [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value,
    });
  const num = calloutNumbers(plan);
  const air = regKey === "afman" || isAirMode(mode);
  const gasOk = isCylinderGas(item);
  const container = containerOf(pkg);
  const single = container.kind === "single";
  const options = containersFor(pkg.state);
  const kind = articleKind(item);
  const li = lithiumEntry(item);
  const isArticle = pkg.state === "article";
  const fuels = fuelOptions(item);
  const setState = (e) => {
    const state = e.target.value;
    const keep = CONTAINERS[pkg.container]?.states.includes(state);
    onChange({
      ...pkg,
      ...(state === "article" ? { ...defaultArticle(item), limitedQuantity: false, exceptedQuantity: false } : {}),
      state,
      container: keep ? pkg.container : defaultContainer(state),
      inner: INNERS[pkg.inner]?.states.includes(state) ? pkg.inner : defaultInner(state),
      unit: state === "liquid" ? "L" : "kg",
    });
  };

  return (
    <section
      className="calc-card pkg-card"
      aria-label={`${item.un} ${item.name}`}
    >
      <div className="pkg-head">
        <h2>
          <span className="cls">{item.hazardClass}</span> {item.un} {item.name}
          {item.pg && <span className="pkg-pg"> PG {item.pg}</span>}
        </h2>
        <div className="pkg-head-actions">
          <Link to={`/${regKey}/item/${item.id}`}>Table entry</Link>
          <button type="button" className="decl-secondary" onClick={onRemove}>
            Remove
          </button>
        </div>
      </div>

      <div className="decl-fields pkg-fields">
        <Field label="Physical state">
          <select value={pkg.state} onChange={setState}>
            {kind && <option value="article">Article: {ARTICLE_LABELS[kind].split(" (")[0].toLowerCase()}</option>}
            <option value="liquid">Liquid</option>
            <option value="solid">Solid</option>
            {gasOk && <option value="gas">{regKey === "afman" && isLoxLin(item) ? "Gas (cylinders or a LOX/LIN cart)" : "Gas (in cylinders)"}</option>}
          </select>
        </Field>
        {pkg.state === "gas" && <CylinderFields pkg={pkg} item={item} set={set} onChange={onChange} regKey={regKey} />}
        {isArticle && (
          <ArticleFields pkg={pkg} kind={kind} fuels={fuels} regKey={regKey} set={set} onChange={onChange} chapter3={chapter3} />
        )}
        {li && <LithiumFields pkg={pkg} li={li} regKey={regKey} mode={mode} set={set} />}
        {pkg.state !== "gas" && !isArticle && (
          <Field
            label="Container"
            hint={
              single
                ? "Single packaging: the material goes straight in."
                : "Combination packaging: inner receptacles inside this outer packaging."
            }
          >
            <select
              value={
                container === CONTAINERS[pkg.container]
                  ? pkg.container
                  : defaultContainer(pkg.state)
              }
              onChange={set("container")}
            >
              {[
                [
                  "combination",
                  "Combination (inner receptacles in an outer packaging)",
                ],
                ["single", "Single packaging"],
              ].map(([group, label]) => (
                <optgroup key={group} label={label}>
                  {options
                    .filter((k) => CONTAINERS[k].kind === group)
                    .map((k) => (
                      <option key={k} value={k}>
                        {CONTAINERS[k].name} ({CONTAINERS[k].code})
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </Field>
        )}
        {!single && !isArticle && (
          <Field label="Inner packaging" hint="What the material is in, inside the outer packaging.">
            <select value={innersFor(pkg.state).includes(pkg.inner) ? pkg.inner : defaultInner(pkg.state)} onChange={set("inner")}>
              {innersFor(pkg.state).map((k) => (
                <option key={k} value={k}>
                  {INNERS[k].name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <>
          <Field
            label={
              isArticle
                ? kind === "machinery"
                  ? "Hazardous material in each item"
                  : "Weight of each item"
                : pkg.state === "gas"
                  ? "Gas in each cylinder"
                  : single
                  ? `Quantity in the ${container.shape}`
                  : "Quantity per inner packaging"
            }
          >
            <div className="pkg-qty">
              <input
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                value={pkg.innerQty}
                onChange={set("innerQty")}
              />
              <select value={pkg.unit} onChange={set("unit")} aria-label="Unit">
                {PKG_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {UNITS[u].label}
                  </option>
                ))}
              </select>
            </div>
          </Field>
          {!single && !isArticle && (
            <Field label={`Inner packagings in the ${container.shape}`}>
              <input
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                value={pkg.inners}
                onChange={set("inners")}
              />
            </Field>
          )}
        </>
        <Field
          label={cylinderBox(pkg) ? "Number of boxes like this" : "Number of packages like this"}
          hint="Goes on the declaration."
        >
          <input
            type="number"
            min="1"
            step="1"
            inputMode="numeric"
            value={pkg.count ?? "1"}
            onChange={set("count")}
          />
        </Field>
        {division(item.hazardClass)?.[0] === "1" && (
          <Field label="Net explosive weight (kg per package)">
            <input
              type="number"
              min="0"
              step="any"
              inputMode="decimal"
              value={pkg.netExplosive ?? ""}
              onChange={set("netExplosive")}
            />
          </Field>
        )}
        {regKey === "afman" && pkg.state === "liquid" && hazardLabels(item, regKey).includes("3") && (
          <Field label="Flash point" hint="From the SDS, Section 9. Marked with the UN number and shipping name as “FP: __°F” (MIL-STD-129R 5.13.7).">
            <div className="calc-input-row">
              <input type="number" step="any" inputMode="decimal" value={pkg.flashPoint ?? ""} onChange={set("flashPoint")} aria-label="Flash point" />
              <select value={pkg.flashUnit || "F"} onChange={set("flashUnit")} aria-label="Flash point unit">
                <option value="F">°F</option>
                <option value="C">°C</option>
              </select>
            </div>
          </Field>
        )}
        <PsnChoice item={item} value={pkg.psn} regKey={regKey} onChange={(psn) => onChange({ ...pkg, psn })} />
        {technicalNameRequired(item, regKey) && (
          <Field label="Technical name" hint="Required for this entry.">
            <input value={pkg.technicalName} onChange={set("technicalName")} />
          </Field>
        )}
        {!isArticle && !li && (
          <label className="decl-checkbox">
            <input
              type="checkbox"
              checked={Boolean(pkg.exceptedQuantity)}
              onChange={(e) => onChange({ ...pkg, exceptedQuantity: e.target.checked, ...(e.target.checked ? { limitedQuantity: false } : {}) })}
            />{" "}
            Ship as an excepted quantity
          </label>
        )}
        {!isArticle && !li && (
          <label className="decl-checkbox">
            <input
              type="checkbox"
              checked={pkg.limitedQuantity}
              onChange={(e) => onChange({ ...pkg, limitedQuantity: e.target.checked, ...(e.target.checked ? { exceptedQuantity: false } : {}) })}
            />{" "}
            Ship as a limited quantity
          </label>
        )}
        <label className="decl-checkbox">
          <input type="checkbox" checked={pkg.rq} onChange={set("rq")} />{" "}
          Reportable quantity (RQ)
        </label>
      </div>

      <FedexBox checks={plan.fedex} service={fedexService(regKey, mode)} />

      {plan.blocked ? (
        <p className="pkg-blocked" role="alert">
          {plan.blocked}
        </p>
      ) : (
        <>
          {plan.warnings.length > 0 && (
            <ul className="pkg-warnings" role="alert">
              {plan.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
          {plan.eqSuggestion && (
            <EqSuggestion
              s={plan.eqSuggestion}
              item={item}
              pkg={pkg}
              regKey={regKey}
              onUse={() => onChange({ ...pkg, exceptedQuantity: true, limitedQuantity: false, container: single ? "4G" : pkg.container })}
            />
          )}
          {plan.lqSuggestion && (
            <LqSuggestion
              s={plan.lqSuggestion}
              item={item}
              pkg={pkg}
              regKey={regKey}
              onUse={() => onChange({ ...pkg, limitedQuantity: true, exceptedQuantity: false, container: single ? "4G" : pkg.container })}
            />
          )}
          {plan.lithium && LI_STATUS[plan.lithium.status] && (
            <p className={`pkg-li-status li-${plan.lithium.status}`}>
              <strong>{LI_STATUS[plan.lithium.status]}</strong>
              {plan.lithium.noShippingPaper && " — no shipping papers or Shipper's Declaration needed"}
            </p>
          )}
          {isArticle ? (
            <ArticlePanel plan={plan} kind={kind} item={item} />
          ) : (
          <div className="pkg-body">
            <figure className="pkg-figure">
              <PackageDrawing plan={plan} item={item} air={air} />
              <figcaption>
                {plan.shape === "cylinder"
                  ? "Cylinder: labels on the shoulder, shipping name and address on the body."
                  : plan.shape === "bag"
                    ? `${container.name} (${container.code}): markings and labels on one face.`
                    : plan.shape === "box"
                    ? `${container.name} (${container.code}), front and right side${plan.marks.some((m) => m.key === "arrows") ? " (orientation arrows go on the opposite side too)" : ""}.`
                    : `${container.name} (${container.code}): markings and labels on the side${plan.marks.some((m) => m.key === "arrows") ? ", orientation arrows on two opposite sides" : ""}.`}{" "}
                Numbers match the lists. Illustration only — not to scale.
              </figcaption>
            </figure>
            <div className="pkg-lists">
              <h3>Packaging</h3>
              <ul>
                {plan.packaging.map((p) => (
                  <li key={p.text}>
                    {p.text} <Cite>{p.cite}</Cite>
                  </li>
                ))}
              </ul>
              <h3>Marking</h3>
              <ol className="pkg-numbered">
                {plan.marks.map((m) => (
                  <li key={m.key} value={num[m.key]}>
                    <strong>{m.text}</strong>
                    <br />
                    {m.detail} <Cite>{m.cite}</Cite>
                  </li>
                ))}
              </ol>
              <h3>Labels</h3>
              {plan.labels.length ? (
                <ol className="pkg-numbered">
                  {plan.labels.map((l) => (
                    <li key={l.key} value={num[l.key]}>
                      <strong>{l.text}</strong> <Cite>{l.cite}</Cite>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="pkg-none">No hazard labels.</p>
              )}
              <RemovedLabels plan={plan} />
              {plan.eq?.applies && plan.eq.rows.length > 0 && (
                <>
                  <h3>Excepted quantity limits</h3>
                  <table className="pkg-lq">
                    <thead>
                      <tr>
                        <th />
                        <th>Inner</th>
                        <th>Package</th>
                      </tr>
                    </thead>
                    <tbody>
                      {plan.eq.rows.map((r) => (
                        <tr key={r.label}>
                          <td>{r.label}</td>
                          <td>{r.inner}</td>
                          <td>{r.outer}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <Cite>{plan.eq.cite}</Cite>
                </>
              )}
              {plan.lq?.applies && plan.lq.rows.length > 0 && (
                <>
                  <h3>Limited quantity limits</h3>
                  <table className="pkg-lq">
                    <thead>
                      <tr>
                        <th />
                        <th>Inner</th>
                        <th>Package</th>
                      </tr>
                    </thead>
                    <tbody>
                      {plan.lq.rows.map((r) => (
                        <tr key={r.label}>
                          <td>{r.label}</td>
                          <td>{r.inner}</td>
                          <td>{r.outer}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <Cite>{plan.lq.cite}</Cite>
                </>
              )}
              {plan.notes.length > 0 && (
                <>
                  <h3>Also check</h3>
                  <ul className="pkg-notes">
                    {plan.notes.map((n) => (
                      <li key={n}>{n}</li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </div>
          )}
        </>
      )}
    </section>
  );
};

const ACCESS_TEXT = { ok: "Allowed", conditional: "Only if", no: "Not allowed" };

/** The freight container (ISU, CONEX …) the packages ride in: its labels, checks and notes. */
const FreightContainerCard = ({ freight, packages, items, regKey, mode, chapter3 }) => {
  const entries = packages.map((pkg) => {
    const item = items[pkg.id];
    return { pkg, item, plan: packagingPlan(item, pkg, { regKey, mode, chapter3 }) };
  });
  const fc = freightContainerPlan({ type: freight.type, accessible: freight.accessible !== false, entries, chapter3 });
  const name = fc.container.name;
  const pallet = Boolean(fc.container.pallet);
  const title = pallet ? `Built up on a ${name}` : `Loaded in the ${name}`;
  return (
    <section className="calc-card pkg-card pkg-freight" aria-label={title}>
      <div className="pkg-head">
        <h2>{title}</h2>
      </div>
      {fc.warnings.length > 0 && (
        <ul className="pkg-warnings" role="alert">
          {fc.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
      <div className="pkg-body">
        <figure className="pkg-figure">
          <FreightContainerDrawing container={fc.container} labels={fc.labels} />
          <figcaption>
            {pallet
              ? `${name} under its cargo net: the labels of each hazard class on board must show — on the packages, or on a marking board when they can't be seen.`
              : `${name}: a label for each hazard class or division inside, on the container or a marking board by the door.`}{" "}
            Numbers match the list. Illustration only — not to scale.
          </figcaption>
        </figure>
        <div className="pkg-lists">
          <h3>Marking</h3>
          {pallet ? (
            <p className="pkg-none">
              No marks on the pallet itself: each package keeps its own, facing out where they can be seen.{" "}
              <Cite>AFMAN 24-604, 1.10.8, A14.1.3</Cite>
            </p>
          ) : (
            <p className="pkg-none">
              No shipping name or UN number of the contents on the container. <Cite>AFMAN 24-604, A14.3.8</Cite>
            </p>
          )}
          <h3>{pallet ? "Labels that must show" : "Labels"}</h3>
          {fc.labels.length ? (
            <ol className="pkg-numbered">
              {fc.labels.map((l) => (
                <li key={l.key}>
                  <strong>{l.code === "CAO" ? "Cargo Aircraft Only label" : l.code === "MAG" ? "Magnetized Material label" : `Class ${l.code} hazard label`}</strong> — for{" "}
                  {[...new Set(l.from)].join(", ")} <Cite>{pallet ? "AFMAN 24-604, 1.10.8.2, A15.2.5; A15.1.6" : "AFMAN 24-604, A14.3.8; A15.1.6"}</Cite>
                </li>
              ))}
            </ol>
          ) : (
            <p className="pkg-none">Nothing {pallet ? "on it" : "inside"} needs a hazard label.</p>
          )}
        </div>
      </div>
      {!pallet && freight.accessible === false && (
        <>
          <h3>Can it ride where the aircrew can't reach it? (1.11)</h3>
          <table className="q-table pkg-access">
            <tbody>
              {fc.rows
                .filter((r) => r.regulated)
                .map((r, i) => (
                  <tr key={i} className={`access-${r.access.status}`}>
                    <th scope="row">{r.name}</th>
                    <td>
                      <strong>{ACCESS_TEXT[r.access.status]}</strong> {r.access.text} <Cite>{r.access.cite}</Cite>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </>
      )}
      <h3>Also check</h3>
      <ul className="pkg-notes">
        {fc.notes.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
    </section>
  );
};

/** Sends the packages to the Shipper's Declaration page, filled in. */
const ToDeclaration = ({ packages, items, regKey, mode, fedex }) => {
  const navigate = useNavigate();
  const existing = loadDraft(regKey);
  const { lines, skipped } = declarationLines(packages, items, {
    regKey,
    mode,
  });
  const afman = regKey === "afman";
  const go = (replace) => {
    const { decl } = withPackages(existing, packages, items, {
      regKey,
      mode,
      replace,
      fedex,
    });
    saveDraft(regKey, decl);
    navigate("/declaration?from=packaging");
  };
  const iata = regKey === "iata";
  const what = afman ? "DAF Form 7507" : iata ? "Shipper's Declaration" : "shipping paper";
  return (
    <section className="calc-card pkg-todecl" aria-label={`Create the ${what}`}>
      <h2>
        {afman ? "Shipper's Declaration (DAF Form 7507)" : iata ? "Shipper's Declaration (IATA)" : "Shipping paper"}
      </h2>
      <p className="calc-intro">
        Puts{" "}
        {lines.length === 1 ? "this package" : `these ${lines.length} packages`}{" "}
        on the {what}: shipping name, ID number, class, packing group, number
        and type of packages, quantity,{" "}
        {afman
          ? "packing paragraph, NEW, RQ and LTD QTY"
          : iata
            ? "NEW, RQ and limited quantity (enter the IATA packing instruction yourself)"
            : "packaging section, RQ and limited quantity"}
        , the {afman || iata ? "aircraft" : "mode"}, and the ERG emergency information
        and phone number. Shipper, consignee and anything else you've already
        entered there is kept.
      </p>
      {skipped.length > 0 && (
        <p className="pkg-none">
          Left out:{" "}
          {skipped
            .map((s) => `${s.item.un} (${s.reason.split(/[.:]/)[0]})`)
            .join("; ")}
          .
        </p>
      )}
      <div className="pkg-todecl-actions">
        {existing.lines.length > 0 ? (
          <>
            <button
              type="button"
              className="decl-secondary decl-primary"
              disabled={!lines.length}
              onClick={() => go(true)}
            >
              Create {what} (replace the {existing.lines.length} material
              {existing.lines.length === 1 ? "" : "s"} on it)
            </button>
            <button
              type="button"
              className="decl-secondary"
              disabled={!lines.length}
              onClick={() => go(false)}
            >
              Add to the {existing.lines.length} already on it
            </button>
          </>
        ) : (
          <button
            type="button"
            className="decl-secondary decl-primary"
            disabled={!lines.length}
            onClick={() => go(true)}
          >
            Create {what}
          </button>
        )}
      </div>
    </section>
  );
};

// Remounted per regulation (see the default export), so each keeps its own list.
const Guide = () => {
  const { key, config, data } = useRegulation();
  const [state, setState] = useState(() => load(key));
  const [chapter3] = useChapter3();
  const modes = modesFor(key);
  const mode = modes[state.mode] ? state.mode : Object.keys(modes)[0];

  useEffect(() => {
    try {
      localStorage.setItem(STORE(key), JSON.stringify(state));
    } catch {
      // storage unavailable: the list just isn't remembered
    }
  }, [key, state]);

  if (!data) return <p className="status">Loading {config.name}…</p>;

  const packages = state.packages.filter((p) => data.items[p.id]);
  const update = (packages) => setState({ ...state, packages });
  const freight = state.freight || {};
  const inContainer = key === "afman" && Boolean(FREIGHT_CONTAINERS[freight.type]);

  return (
    <div className="declaration packaging">
      <h1>Packaging guide</h1>
      <p className="compat-intro">
        Add what you're shipping and how it's packed. For each package HazRef
        suggests the packaging, markings and labels from {config.name}, and
        draws where they go. It's a study aid: confirm against the packing{" "}
        {key === "afman" ? "paragraph" : key === "iata" ? "instruction" : "section"} and the regulation before
        you ship.
      </p>

      <section className="calc-card">
        <div className="decl-fields">
          <Field label={key === "cfr" ? "Mode of transport" : "Aircraft"}>
            <select
              value={mode}
              onChange={(e) => setState({ ...state, mode: e.target.value })}
            >
              {Object.entries(modes).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          {key !== "afman" && (
            <FedexToggle
              checked={!!state.fedex}
              onChange={(e) => setState({ ...state, fedex: e.target.checked })}
              service={fedexService(key, mode)}
              general
            />
          )}
          {key === "afman" && <Chapter3Toggle />}
          {key === "afman" && (
            <Field
              label="Freight container or pallet"
              hint="An ISU, CONEX, MILVAN or 463L pallet isn't the outer packaging: each item is still packed, marked and labeled as shown (1.10.2, 1.10.7)."
            >
              <select
                value={freight.type || ""}
                onChange={(e) => setState({ ...state, freight: { ...freight, type: e.target.value } })}
              >
                <option value="">Not in a freight container or on a pallet</option>
                {Object.entries(FREIGHT_CONTAINERS).map(([k, c]) => (
                  <option key={k} value={k}>
                    {c.label}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {inContainer && !FREIGHT_CONTAINERS[freight.type].pallet && (
            <label className="decl-checkbox">
              <input
                type="checkbox"
                checked={freight.accessible !== false}
                onChange={(e) => setState({ ...state, freight: { ...freight, accessible: e.target.checked } })}
              />{" "}
              Hazmat stowed by the door, where the aircrew can reach it in flight (1.11)
            </label>
          )}
          <div className="decl-field wide">
            <span>Add a material</span>
            <ItemPicker
              items={data.items}
              label="Add a material to package"
              placeholder="UN number or shipping name"
              onAdd={(item) => update([...packages, newPackage(item)])}
            />
          </div>
        </div>
      </section>

      {packages.length === 0 && (
        <p className="status">
          Add a material to see how its package should look.
        </p>
      )}

      {packages.map((pkg, i) => (
        <PackageCard
          key={i}
          pkg={pkg}
          item={data.items[pkg.id]}
          regKey={key}
          mode={mode}
          fedex={key !== "afman" && !!state.fedex}
          chapter3={key === "afman" && chapter3}
          onChange={(p) => update(packages.map((q, j) => (j === i ? p : q)))}
          onRemove={() => update(packages.filter((_, j) => j !== i))}
        />
      ))}

      {inContainer && packages.length > 0 && (
        <FreightContainerCard freight={freight} packages={packages} items={data.items} regKey={key} mode={mode} chapter3={chapter3} />
      )}

      {packages.length > 0 && (
        <ToDeclaration
          packages={packages}
          items={data.items}
          regKey={key}
          mode={mode}
          fedex={key !== "afman" && !!state.fedex}
        />
      )}
    </div>
  );
};

const PackagingGuide = () => {
  const { key } = useRegulation();
  return <Guide key={key} />;
};

export default PackagingGuide;
