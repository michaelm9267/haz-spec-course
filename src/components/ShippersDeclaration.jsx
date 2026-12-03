import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useRegulation } from "../regulations/RegulationContext";
import ItemPicker from "./ItemPicker";
import DodaacPicker from "./DodaacPicker";
import HomeStation from "./HomeStation";
import { formatAddress } from "../utils/dodaac";
import DafForm7507 from "./DafForm7507";
import { EMERGENCY_NUMBERS, emergencyContacts, ergFor, ergText, intlEmergencyContact, loadErg } from "../utils/erg";
import { printLetter, watchPrinting } from "../utils/printFit";
import {
  CERTIFICATIONS,
  CFR_MODES,
  PACKAGE_TYPES,
  UNITS,
  afmanLimitedQuantityPacking,
  blankDeclaration,
  fillShipper,
  shipperFromDodaac,
  loadHomeShipper,
  saveHomeShipper,
  withShipperDefaults,
  checkDeclaration,
  classText,
  isAir,
  newLine,
  technicalNameRequired,
} from "../utils/declaration";
import { division } from "../utils/quantities";
import { fedexService } from "../utils/fedex";
import { CONTAINERS } from "../utils/packaging";
import FedexToggle from "./FedexToggle";
import { CfrText } from "./CfrViews";
import Chapter3Toggle from "./Chapter3Toggle";
import { useChapter3 } from "../utils/chapter3";
import AssetPicker from "./AssetPicker";
import { articleKind, assetType, defaultArticle, fuelOptions, handlingLine } from "../utils/articles";
import ArticleDetails from "./ArticleDetails";
import "../Styles/declaration.css";

const OLD_AFMAN_CERTIFICATION = /^I hereby certify that the contents of this consignment .*transport by military aircraft according to AFMAN 24-604/;

const STORAGE_KEY = (reg) => `hazref.declaration.${reg}`;

export const loadDraft = (reg) => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY(reg)));
    if (saved && Array.isArray(saved.lines)) {
      // saved drafts keep what was entered; empty shipper fields get the defaults
      const decl = withShipperDefaults({ ...blankDeclaration(reg), ...saved }, reg);
      // Drafts saved with the old DD Form 1387-2 wording get the DAF Form 7507 certification.
      if (reg === "afman" && OLD_AFMAN_CERTIFICATION.test(decl.certification)) decl.certification = CERTIFICATIONS.afman;
      return decl;
    }
  } catch {
    // no saved draft
  }
  return blankDeclaration(reg);
};

export const saveDraft = (reg, decl) => {
  try {
    localStorage.setItem(STORAGE_KEY(reg), JSON.stringify(decl));
  } catch {
    // storage unavailable; the form still works for this visit
  }
};

/** Chapter 3 / mobility: classified departure or destination (A17.3.4.1). */
const WorldwideMobility = ({ onUse, what = "location" }) => (
  <button type="button" className="decl-link" onClick={onUse} title="AFMAN 24-604 A17.3.4.1 and Table A17.1 Keys 1, 2, 8, 9: for a classified location">
    Classified {what}: use WORLDWIDE MOBILITY
  </button>
);

const Field = ({ label, children, wide, hint }) => (
  <label className={`decl-field${wide ? " wide" : ""}`}>
    <span>{label}</span>
    {children}
    {hint && <small>{hint}</small>}
  </label>
);

// ---------- generated document (editable once generated) ----------

/** Rendered once per "Generate"; memoised so React never overwrites the user's in-place edits. */
const DeclarationDocument = memo(({ regKey, decl, items }) => {
  const lines = decl.lines.map((line) => ({ line, item: items[line.id] })).filter((x) => x.item);
  return (
    <div className={`decl-doc doc-${regKey}`} contentEditable suppressContentEditableWarning spellCheck={false} aria-label="Shipper's declaration (editable)">
      <DafForm7507 decl={decl} lines={lines} regKey={regKey} />
    </div>
  );
});

// ---------- line editor ----------

const LineEditor = ({ index, line, item, regKey, ergInfo, onChange, onRemove }) => {
  const set = (k) => (e) => onChange({ ...line, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const needsTech = technicalNameRequired(item, regKey);
  const explosive = division(item.hazardClass)?.[0] === "1";
  return (
    <li className="decl-line">
      <div className="decl-line-head">
        <span className="decl-line-no">{index + 1}</span>
        <Link to={`/${regKey}/item/${item.id}`}>
          <strong>{item.un}</strong> {item.name}
        </Link>
        <span className="cls">{classText(item)}</span>
        {item.pg && <span className="cls">PG {item.pg}</span>}
        {ergInfo && (
          <span className={`cls${ergInfo.tih ? " erg-tih" : ""}`} title={`${ergInfo.title}${ergInfo.tih ? " — toxic inhalation hazard, see Table 1" : ""}`}>
            ERG {ergInfo.guide}
            {ergInfo.tih ? " · TIH" : ""}
          </span>
        )}
        <button className="remove" onClick={onRemove} aria-label={`Remove line ${index + 1}`}>
          ×
        </button>
      </div>
      <div className="decl-fields">
        <Field label={`Technical name${needsTech ? " (required)" : ""}`} wide hint={needsTech ? "This entry requires a technical name in parentheses." : undefined}>
          <input value={line.technicalName} onChange={set("technicalName")} placeholder={needsTech ? "e.g. Toluene, Xylene" : "Optional"} />
        </Field>
        <Field label={line.article ? "No. of items" : "No. of packages"}>
          <input type="number" min="1" step="1" value={line.packages} onChange={set("packages")} />
        </Field>
        {line.article ? (
          <div className="decl-field">
            <span>Item</span>
            <AssetPicker
              value={line.packageType}
              prefer={assetType(articleKind(item))}
              placeholder="e.g. 808 Generator — type to search"
              onChange={(packageType) => onChange({ ...line, packageType })}
            />
            <small>What it is: 1 × 808 Generator × 1,200 kg.</small>
          </div>
        ) : (
          <Field label="Package type">
            <input list="decl-package-types" value={line.packageType} onChange={set("packageType")} />
          </Field>
        )}
        {!line.article && (
          <Field label="Overpack" hint="When the packages are in an overpack: “Overpack Used” (number of overpacks if more than one).">
            <input value={line.overpack || ""} onChange={set("overpack")} placeholder="e.g. Overpack Used" list="decl-overpack" />
          </Field>
        )}
        <Field label={line.article ? "Weight of each item" : "Quantity per package"}>
          <div className="calc-input-row">
            <input type="number" min="0" step="any" value={line.quantity} onChange={set("quantity")} />
            <select value={line.unit} onChange={set("unit")} aria-label="Unit">
              {Object.entries(UNITS).map(([u, d]) => (
                <option key={u} value={u}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
        </Field>
        <Field
          label={regKey === "afman" ? "Packing paragraph" : regKey === "iata" ? "Packing instruction (required)" : "Packaging section"}
          hint={regKey === "iata" ? "From the current IATA DGR, e.g. 353 or Y341 (not included in HazRef)." : undefined}
        >
          <input
            value={regKey === "afman" && line.limitedQuantity ? afmanLimitedQuantityPacking : line.packing}
            readOnly={regKey === "afman" && line.limitedQuantity}
            onChange={set("packing")}
            placeholder={regKey === "iata" ? "e.g. 353" : undefined}
          />
        </Field>
        <Field
          label="Authorization"
          hint={regKey === "afman" ? "e.g. special provision, CAA/waiver, DOT-SP" : regKey === "iata" ? "e.g. special provision A1, state approval" : "e.g. DOT-SP 12345, approval"}
        >
          <input value={line.authorization} onChange={set("authorization")} />
        </Field>
        {explosive && (
          <Field label="Net explosive weight (kg)">
            <input type="number" min="0" step="any" value={line.netExplosive} onChange={set("netExplosive")} />
          </Field>
        )}
        {line.article && (
          <ArticleDetails
            kind={articleKind(item)}
            value={{ ...defaultArticle(item), ...line.details, description: line.packageType }}
            onChange={(d) => onChange({ ...line, details: d })}
            showFuelLevel
            fuelLevels={fuelOptions(item)}
          />
        )}
      </div>
      <div className="decl-checks">
        <label>
          <input type="checkbox" checked={line.rq} onChange={set("rq")} /> RQ (hazardous substance)
        </label>
        <label>
          <input type="checkbox" checked={line.limitedQuantity} onChange={set("limitedQuantity")} /> Limited quantity
        </label>
        <label>
          <input type="checkbox" checked={line.waste} onChange={set("waste")} /> Waste
        </label>
      </div>
    </li>
  );
};

// ---------- 24-hour emergency number ----------

const EMERGENCY_GROUPS = [...new Set(EMERGENCY_NUMBERS.map((n) => n.group))];

/**
 * Dropdown of every 24-hour emergency number: automatic (the ERG DoD number for the
 * materials), the DoD numbers, and the commercial providers. Choosing one fills the phone
 * and the contact; the fields below stay editable for any other number.
 */
const EmergencyNumberSelect = ({ phone, auto, onChange, label = "Choose a 24-hour emergency number", inputId = "decl-emergency-phone", autoEmpty }) => {
  // "Other" is remembered here, so choosing it doesn't have to put anything in the phone field
  const [other, setOther] = useState(false);
  const listed = EMERGENCY_NUMBERS.find((n) => n.phone === phone)?.id;
  const current = listed || (phone || other ? "other" : "auto");
  const chosen = EMERGENCY_NUMBERS.find((n) => n.id === current);
  return (
    <Field
      label={label}
      wide
      hint={
        current === "auto"
          ? auto.phone
            ? `Automatic: ${auto.phone} — the ERG DoD number for these materials.`
            : autoEmpty || "Automatic: the ERG DoD number, once you add materials."
          : current === "other"
          ? "A number you typed below."
          : `${chosen.contact}: ${chosen.note}${/Commercial/.test(chosen.group) ? " Only use it if your organization is registered with this provider (49 CFR 172.604(b))." : ""}`
      }
    >
      <select
        value={current}
        aria-label={label}
        onChange={(e) => {
          const v = e.target.value;
          setOther(v === "other");
          if (v === "auto") onChange("", "");
          else if (v === "other") {
            if (listed) onChange("", "");
            setTimeout(() => document.getElementById(inputId)?.focus(), 0);
          } else {
            const n = EMERGENCY_NUMBERS.find((x) => x.id === v);
            onChange(n.phone, n.contact);
          }
        }}
      >
        <option value="auto">Automatic — ERG DoD number for these materials{auto.phone ? ` (${auto.phone})` : ""}</option>
        {EMERGENCY_GROUPS.map((g) => (
          <optgroup key={g} label={g}>
            {EMERGENCY_NUMBERS.filter((n) => n.group === g).map((n) => (
              <option key={n.id} value={n.id}>
                {n.contact} — {n.phone}
                {/International|outside/.test(n.note) ? " (international)" : ""}
              </option>
            ))}
          </optgroup>
        ))}
        <option value="other">Other — type the number below</option>
      </select>
    </Field>
  );
};

// ---------- page ----------

const HOME_SKIPPED = "hazref.homeShipper.skipped";

const ShippersDeclaration = () => {
  const { key, config, data } = useRegulation();
  const [chapter3] = useChapter3();
  // Each regulation keeps its own draft; the draft is stored with the regulation it belongs to.
  const [draft, setDraft] = useState(() => ({ reg: key, decl: loadDraft(key) }));
  const [generated, setGenerated] = useState(null);
  const [generation, setGeneration] = useState(0);
  const [redBorders, setRedBorders] = useState(() => {
    try {
      return localStorage.getItem("hazref.declaration.redBorders") !== "off";
    } catch {
      return true;
    }
  });
  const toggleRedBorders = (on) => {
    setRedBorders(on);
    try {
      localStorage.setItem("hazref.declaration.redBorders", on ? "on" : "off");
    } catch {
      // storage unavailable
    }
  };
  const docRef = useRef(null);
  // Home station (default shipper): asked for on the first visit, until set or put off for this visit.
  const [home, setHome] = useState(loadHomeShipper);
  const [askHome, setAskHome] = useState(() => {
    if (loadHomeShipper()) return false;
    try {
      return sessionStorage.getItem(HOME_SKIPPED) !== "1";
    } catch {
      return true;
    }
  });
  // lay the form out at letter width for any print (a phone's Share → Print, Ctrl/Cmd+P)
  useEffect(() => watchPrinting(), []);
  const [erg, setErg] = useState(null);
  const [ergDone, setErgDone] = useState(false);
  useEffect(() => {
    let live = true;
    loadErg()
      .then((e) => live && setErg(e))
      .catch(() => {}) // the form still works without ERG data
      .finally(() => live && setErgDone(true));
    return () => {
      live = false;
    };
  }, []);

  if (draft.reg !== key) {
    setDraft({ reg: key, decl: loadDraft(key) });
    setGenerated(null);
  }
  const decl = draft.reg === key ? draft.decl : blankDeclaration(key);
  const setDecl = (d) => setDraft({ reg: key, decl: d });
  useEffect(() => saveDraft(draft.reg, draft.decl), [draft]);

  // Emergency phone and agency follow the materials (ERG DoD numbers) while left blank.
  const auto = useMemo(
    () => (data ? emergencyContacts(decl.lines.map((l) => data.items[l.id]).filter(Boolean)) : { phone: "", contact: "" }),
    [decl.lines, data]
  );
  // international shipments: a second number, reachable from outside the U.S.
  const autoIntl = useMemo(
    () => (data ? intlEmergencyContact(decl.lines.map((l) => data.items[l.id]).filter(Boolean)) : { phone: "", contact: "" }),
    [decl.lines, data]
  );
  // Additional Handling Information follows the articles' fuel and batteries until the user edits it
  const autoHandling = data
    ? decl.lines
        .filter((l) => l.article && data.items[l.id])
        .map((l) => handlingLine(articleKind(data.items[l.id]), { ...defaultArticle(data.items[l.id]), ...l.details, description: l.packageType }))
        .filter(Boolean)
        .join("\n")
    : "";
  const additionalInfo = decl.additionalInfo ?? autoHandling;
  const resolved = {
    ...decl,
    chapter3: key === "afman" && chapter3,
    additionalInfo,
    emergencyPhone: decl.emergencyPhone || auto.phone,
    emergencyPhoneIntl: decl.international ? decl.emergencyPhoneIntl || autoIntl.phone : "",
    emergencyContactIntl: decl.international ? decl.emergencyContactIntl || autoIntl.contact : "",
    emergencyContact: decl.emergencyContact || auto.contact,
  };
  const issues = useMemo(
    () => (data ? checkDeclaration(resolved, data.items, key, data.substances, erg) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [decl, auto, data, key, erg]
  );

  // Emergency response information follows the materials until the user edits it.
  const autoEmergencyInfo = erg && data ? ergText(erg, decl.lines.map((l) => data.items[l.id]).filter(Boolean)) : "";
  const emergencyInfo = decl.emergencyInfo ?? autoEmergencyInfo;

  const generate = () => {
    setGenerated({ ...JSON.parse(JSON.stringify(resolved)), emergencyInfo });
    setGeneration((g) => g + 1);
    setTimeout(() => docRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  };

  // Arriving from the Packaging guide (?from=packaging): the draft already holds its
  // packages, so generate the form straight away once the ERG data is in.
  const [params, setParams] = useSearchParams();
  const [imported, setImported] = useState(null);
  const fromPackaging = params.get("from") === "packaging";
  useEffect(() => {
    if (!fromPackaging || !data || !ergDone || draft.reg !== key) return;
    setImported(decl.lines.length);
    generate();
    setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromPackaging, data, ergDone, draft.reg, key]);

  if (!data) return <p className="status">Loading {config.name}…</p>;

  const set = (k) => (e) => setDecl({ ...decl, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const setLines = (lines) => setDecl({ ...decl, lines });
  const errors = issues.filter((i) => i.level === "error");
  const isAfman = key === "afman";
  const isIata = key === "iata";
  const setHomeStation = (h) => {
    saveHomeShipper(h);
    setHome(h);
    setAskHome(false);
    setDecl(fillShipper(decl, h, key));
  };
  const putOffHome = () => {
    setAskHome(false);
    if (!home) {
      try {
        sessionStorage.setItem(HOME_SKIPPED, "1");
      } catch {
        // storage unavailable
      }
    }
  };
  // keep what's typed in the shipper boxes as the default (e.g. a phone or DSN the DoDAAC record lacks)
  const saveShipperAsHome = () => {
    const surface = key === "cfr" && !isAir(decl);
    const h = {
      dodaac: (decl.shipper.match(/^[A-Z0-9]{6}\b/i) || [home?.dodaac || ""])[0].toUpperCase(),
      shipper: decl.shipper,
      shipperPhone: decl.shipperPhone || "",
      shipperDsn: decl.shipperDsn || "",
      departure: surface ? home?.departure || "" : decl.departure,
      place: decl.place || home?.place || "",
      overseas: Boolean(home?.overseas),
    };
    saveHomeShipper(h);
    setHome(h);
  };
  const homeMatches =
    home && decl.shipper === home.shipper && (decl.shipperPhone || "") === home.shipperPhone && (decl.shipperDsn || "") === home.shipperDsn;
  const reset = () => {
    if (window.confirm("Clear the whole form?")) {
      setDecl(blankDeclaration(key));
      setGenerated(null);
    }
  };

  return (
    <div className="declaration">
      <div className="decl-head no-print">
        <div>
          <h1>Shipper's declaration</h1>
          <p className="compat-intro">
            {isAfman
              ? "Fill in the shipment and add each hazardous material to build a DAF Form 7507 (Shipper's Declaration for Dangerous Goods) for AFMAN 24-604."
              : isIata
              ? "Fill in the shipment and add each hazardous material to build a Shipper's Declaration for Dangerous Goods in the IATA DGR format (Subsection 8.1). Enter each packing instruction from your current DGR, and check every entry against it before signing."
              : "Fill in the shipment and add each hazardous material to build a 49 CFR shipping paper (§§ 172.200–172.205)."}{" "}
            Switch regulation in the header. Your draft is kept in this browser.
          </p>
        </div>
        <button className="decl-secondary" onClick={reset}>
          Clear form
        </button>
      </div>

      {imported !== null && (
        <p className="note decl-imported no-print" role="status">
          Filled in from the <Link to="/packaging">Packaging guide</Link>: {imported} material{imported === 1 ? "" : "s"} with
          their packaging, quantities, {isAfman ? "packing paragraphs" : isIata ? "limited quantities" : "packaging sections"} and the{" "}
          {isAfman || isIata ? "aircraft" : "mode"}, plus the ERG emergency information and phone number. Add what's still missing
          (see Checks), then Regenerate.
        </p>
      )}

      {askHome && <HomeStation current={home} onSet={setHomeStation} onClose={putOffHome} />}

      <section className="calc-card no-print">
        <h2>Shipment</h2>
        <p className="home-bar">
          {home ? (
            <>
              Default shipper: <strong>{home.shipper.split("\n")[0]}</strong>
            </>
          ) : (
            "No default shipper set."
          )}{" "}
          {!askHome && (
            <button type="button" className="decl-link" onClick={() => setAskHome(true)}>
              {home ? "Change" : "Set your home station"}
            </button>
          )}
          {decl.shipper.trim() && !homeMatches && (
            <>
              {" "}
              <button type="button" className="decl-link" onClick={saveShipperAsHome}>
                Save the shipper below as my default
              </button>
            </>
          )}
        </p>
        <div className="decl-fields">
          <div className="decl-field wide">
            <label className="decl-field">
              <span>Shipper (name and address)</span>
              <textarea rows={4} value={decl.shipper} onChange={set("shipper")} />
            </label>
            {isAfman && chapter3 && <WorldwideMobility what="shipper" onUse={() => setDecl({ ...decl, shipper: "WORLDWIDE MOBILITY" })} />}
            <DodaacPicker
              label="Fill shipper from a DoDAAC"
              placeholder="Fill from DoDAAC: code, unit, base or ZIP"
              onPick={(a) => setDecl(fillShipper(decl, shipperFromDodaac(a), key))}
            />
          </div>
          <div className="decl-field wide">
            <label className="decl-field">
              <span>Consignee (name and address)</span>
              <textarea rows={4} value={decl.consignee} onChange={set("consignee")} />
            </label>
            {isAfman && chapter3 && <WorldwideMobility what="consignee" onUse={() => setDecl({ ...decl, consignee: "WORLDWIDE MOBILITY" })} />}
            <DodaacPicker
              label="Fill consignee from a DoDAAC"
              placeholder="Fill from DoDAAC: code, unit, base or ZIP"
              onPick={(a) => setDecl({ ...decl, consignee: formatAddress(a), international: decl.international || a.overseas })}
            />
          </div>
          {isAfman || isIata ? (
            <Field label="Aircraft">
              <select value={decl.mode} onChange={set("mode")}>
                <option value="airPax">Passenger and cargo aircraft</option>
                <option value="airCao">Cargo aircraft only</option>
              </select>
            </Field>
          ) : (
            <Field label="Mode of transport">
              <select value={decl.mode} onChange={set("mode")}>
                {Object.entries(CFR_MODES).map(([m, l]) => (
                  <option key={m} value={m}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Shipper phone number">
            <input type="tel" value={decl.shipperPhone || ""} onChange={set("shipperPhone")} />
          </Field>
          <Field label="Shipper DSN">
            <input type="tel" value={decl.shipperDsn || ""} onChange={set("shipperDsn")} />
          </Field>
          {isAfman && (
            <Field label="Air waybill no.">
              <input value={decl.airWaybill || ""} onChange={set("airWaybill")} />
            </Field>
          )}
          <Field label={isAfman ? "Transportation control number (TCN)" : isAir(decl) ? "Air waybill no." : "Shipping paper / BOL no."}>
            <input value={decl.reference} onChange={set("reference")} />
          </Field>
          {!isAfman && (
            <Field label="Transportation control number (TCN)">
              <input value={decl.tcn || ""} onChange={set("tcn")} />
            </Field>
          )}
          <div className="decl-field">
            <Field label={isAfman || isAir(decl) ? "Airport of departure" : "Origin"}>
              <input value={decl.departure} onChange={set("departure")} />
            </Field>
            {isAfman && chapter3 && <WorldwideMobility what="departure airport" onUse={() => setDecl({ ...decl, departure: "WORLDWIDE MOBILITY" })} />}
          </div>
          <div className="decl-field">
            <Field label={isAfman || isAir(decl) ? "Airport of destination" : "Destination"}>
              <input value={decl.destination} onChange={set("destination")} />
            </Field>
            {isAfman && chapter3 && <WorldwideMobility what="destination airport" onUse={() => setDecl({ ...decl, destination: "WORLDWIDE MOBILITY" })} />}
          </div>
          <Field label="Date">
            <input type="date" value={decl.date} onChange={set("date")} />
          </Field>
          <label className="decl-checkbox">
            <input type="checkbox" checked={decl.radioactive} onChange={set("radioactive")} /> Radioactive shipment
          </label>
          <label className="decl-checkbox" title="Origin or destination outside the U.S. Picking an overseas DoDAAC ticks this.">
            <input type="checkbox" checked={!!decl.international} onChange={set("international")} /> International shipment
          </label>
          {!isAfman && <FedexToggle checked={!!decl.fedex} onChange={set("fedex")} service={fedexService(key, decl.mode)} />}
          {isAfman && <Chapter3Toggle compact />}
        </div>
        {isAfman && chapter3 && (
          <div className="chapter3-decl note" role="note">
            <strong>Chapter 3 / mobility declaration (A17.3):</strong>
            <ul>
              <li>Complete and sign at least two copies: one with the aircraft manifest, one for the originating station file (A17.3.1).</li>
              <li>One declaration may list several hazardous materials shipped under one mobility TCN, except radioactive material (A17.3.2, A17.3.4.4).</li>
              <li>Key 5: the TCN (A17.3.4.2).</li>
              <li>Keys 1 and 2 (shipper, consignee) and 8 and 9 (departure, destination airports): the address or the three-letter airport code or name — or “WORLDWIDE MOBILITY” for any of them that is classified (A17.3.4.1; Table A17.1, Keys 1, 2, 8, 9).</li>
              <li>Hand-carried basic combat load / individual issue (3.5) needs no declaration (A17.3.3, 3.5.1.10).</li>
              <li>Diverting to non-tactical airlift without a new declaration: only if everything is compatible under Tables A18.1/A18.2 and fuel levels meet non-tactical limits (A17.3.5).</li>
            </ul>
          </div>
        )}
      </section>

      <section className="calc-card no-print">
        <h2>Hazardous materials ({decl.lines.length})</h2>
        <ItemPicker
          items={data.items}
          onAdd={(item) => setLines([...decl.lines, newLine(item, key)])}
          placeholder={`Add from ${config.name} by UN number or shipping name`}
          label="Add a hazardous material"
        />
        <datalist id="decl-package-types">
          {[...new Set([...PACKAGE_TYPES, ...Object.values(CONTAINERS).map((c) => c.declarationType)])].map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
        <datalist id="decl-overpack">
          {["Overpack Used", "All Packed in One Wooden Box", "All Packed in One Fiberboard Box"].map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
        {decl.lines.length === 0 ? (
          <p className="compat-empty">Search above to add the first item. The UN number, shipping name, class and packing group fill in automatically.</p>
        ) : (
          <ol className="decl-lines">
            {decl.lines.map((line, i) =>
              data.items[line.id] ? (
                <LineEditor
                  key={i}
                  index={i}
                  line={line}
                  item={data.items[line.id]}
                  regKey={key}
                  ergInfo={erg && ergFor(erg, data.items[line.id])}
                  onChange={(l) => setLines(decl.lines.map((x, j) => (j === i ? l : x)))}
                  onRemove={() => setLines(decl.lines.filter((_, j) => j !== i))}
                />
              ) : null
            )}
          </ol>
        )}
      </section>

      <section className="calc-card no-print">
        <h2>Emergency response and certification</h2>
        <div className="decl-fields">
          <EmergencyNumberSelect
            phone={decl.emergencyPhone}
            auto={auto}
            label={decl.international ? "Choose the CONUS 24-hour emergency number" : "Choose a 24-hour emergency number"}
            onChange={(phone, contact) => setDecl({ ...decl, emergencyPhone: phone, emergencyContact: contact })}
          />
          <Field
            label="24-hour emergency response telephone"
            hint={
              decl.emergencyPhone
                ? "Entered by you. Clear it to use the ERG's DoD number for these materials."
                : auto.phone
                ? decl.international && /1-800-851-8061/.test(auto.phone)
                  ? "ERG DoD number. DLA's 1-800 line is U.S. toll-free; the international number is below."
                  : "ERG DoD number for these materials (Army Operations Center for explosives/ammunition, DLA for all other). Type to override."
                : "Filled in from the ERG once you add materials."
            }
          >
            <input id="decl-emergency-phone" type="tel" value={resolved.emergencyPhone} onChange={set("emergencyPhone")} />
          </Field>
          <Field
            label="Emergency contact / agency"
            hint={
              decl.emergencyContact
                ? "Entered by you. Clear it to use the ERG agency."
                : key === "cfr"
                ? "Printed with the number to identify its provider (§ 172.604(b)). For non-DoD shipments enter your registered emergency response provider."
                : undefined
            }
          >
            <input value={resolved.emergencyContact} onChange={set("emergencyContact")} />
          </Field>
          {decl.international && (
            <div className="decl-field wide decl-intl-emergency">
              <EmergencyNumberSelect
                phone={decl.emergencyPhoneIntl || ""}
                auto={autoIntl}
                label="Choose the international 24-hour emergency number"
                inputId="decl-emergency-phone-intl"
                autoEmpty="Automatic: the DoD international number (AFMAN A17.2.9), once you add materials — +1-804-279-3131 for most hazardous materials, the Army Operations Center for explosives."
                onChange={(phone, contact) => setDecl({ ...decl, emergencyPhoneIntl: phone, emergencyContactIntl: contact })}
              />
              <div className="decl-fields">
                <Field label="International emergency telephone" hint="Reachable from every country on the route. Printed after the CONUS number.">
                  <input id="decl-emergency-phone-intl" type="tel" value={resolved.emergencyPhoneIntl} onChange={set("emergencyPhoneIntl")} />
                </Field>
                <Field label="International contact / agency">
                  <input value={resolved.emergencyContactIntl} onChange={set("emergencyContactIntl")} />
                </Field>
              </div>
            </div>
          )}
          <Field
            label="Emergency response information"
            wide
            hint={
              decl.emergencyInfo === undefined
                ? `Filled in from the ${erg?.edition || "ERG"} guide for each UN number added. Edit to override.`
                : "Edited by you. Use “Fill from UN numbers” to go back to the ERG guides."
            }
          >
            <textarea
              rows={Math.max(2, emergencyInfo.split("\n").length)}
              value={emergencyInfo}
              placeholder={decl.lines.length ? "" : "Add hazardous materials to fill this in from the ERG."}
              onChange={set("emergencyInfo")}
            />
          </Field>
          <label
            className="decl-checkbox wide"
            title={key !== "cfr" ? undefined : "49 CFR § 172.602: emergency response information must be on or with the shipping paper."}
          >
            <input type="checkbox" checked={!!decl.ergOnForm} onChange={set("ergOnForm")} /> Print ERG guides on the form
            (under Additional Handling Information)
          </label>
          {decl.emergencyInfo !== undefined && (
            <div className="decl-field wide">
              <button type="button" className="decl-secondary" onClick={() => setDecl({ ...decl, emergencyInfo: undefined })}>
                Fill from UN numbers
              </button>
            </div>
          )}
          <Field
            label="Additional handling information"
            wide
            hint={
              decl.additionalInfo === undefined
                ? autoHandling
                  ? key === "afman"
                    ? "Filled in from each vehicle's or equipment's fuel and batteries, as AFMAN 24-604 Key 19.7.1 requires. Edit to override."
                    : "Filled in from each vehicle's or equipment's fuel and batteries. § 173.220 doesn't require it by name; keep it if your carrier wants it, or edit it. Edit to override."
                  : "Vehicles and equipment fill this in from their fuel and batteries."
                : "Edited by you. Use “Fill from items” to rebuild it from the vehicles and equipment."
            }
          >
            <textarea
              rows={Math.max(2, (additionalInfo || "").split("\n").length)}
              value={additionalInfo || ""}
              onChange={set("additionalInfo")}
            />
          </Field>
          {decl.additionalInfo !== undefined && autoHandling && (
            <div className="decl-field wide">
              <button type="button" className="decl-secondary" onClick={() => setDecl({ ...decl, additionalInfo: undefined })}>
                Fill from items
              </button>
            </div>
          )}
          <Field label="Name of signatory">
            <input value={decl.signatory} onChange={set("signatory")} />
          </Field>
          <Field label="Title / rank">
            <input value={decl.signatoryTitle} onChange={set("signatoryTitle")} />
          </Field>
          <Field label="Place">
            <input value={decl.place} onChange={set("place")} />
          </Field>
          <Field
            label="Certification statement"
            wide
            hint={
              isAfman
                ? "As printed on DAF Form 7507 (20250131)."
                : isIata
                ? "IATA DGR 8.1.6.13 wording."
                : isAir(decl)
                ? "§ 172.204(a). The air statement of § 172.204(c)(2) is added automatically."
                : "§ 172.204(a)(1)."
            }
          >
            <textarea rows={3} value={decl.certification} onChange={set("certification")} />
          </Field>
        </div>
      </section>

      <section className={`decl-issues no-print${errors.length ? " has-errors" : ""}`} aria-live="polite">
        <h2>{issues.length === 0 ? "No problems found by HazRef's checks" : `Checks (${errors.length} to fix, ${issues.length - errors.length} to review)`}</h2>
        {issues.length === 0 && (
          <p className="q-disclaimer">
            The checks cover the entries HazRef can test. They aren't a compliance determination: the certifying official verifies the shipment against the regulation.
          </p>
        )}
        {issues.length > 0 && (
          <ul>
            {issues.map((i, n) => (
              <li key={n} className={`issue-${i.level}`}>
                <span className="issue-tag">{i.level === "error" ? "Fix" : "Review"}</span> <CfrText text={i.text} />
              </li>
            ))}
          </ul>
        )}
        <div className="decl-actions">
          <button className="decl-primary" onClick={generate}>
            {generated ? "Regenerate declaration" : "Generate declaration"}
          </button>
          {errors.length > 0 && <span className="decl-muted">You can still generate it; the items above are flagged.</span>}
        </div>
      </section>

      {generated && (
        <section className="decl-output" ref={docRef}>
          <div className="decl-output-bar no-print">
            <span>
              Click anywhere in the declaration to edit it. Regenerating replaces your edits with the form's contents.
            </span>
            <label className="decl-toggle">
              <input type="checkbox" checked={redBorders} onChange={(e) => toggleRedBorders(e.target.checked)} /> Red borders
            </label>
            <button className="decl-primary" onClick={printLetter}>
              Print / save as PDF
            </button>
          </div>
          <div className={redBorders ? "f7507-borders" : undefined}>
            <DeclarationDocument key={generation} regKey={key} decl={generated} items={data.items} />
          </div>
        </section>
      )}
    </div>
  );
};

export default ShippersDeclaration;
