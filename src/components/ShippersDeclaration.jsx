import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { loadRegulation, useRegulation } from "../regulations/RegulationContext";
import { declarationBaseName, declarationFileName, declarationFromXml, declarationToHtml, declarationToXml, DeclarationFileError, REGULATION_NAMES } from "../utils/declarationXml";
import ItemPicker from "./ItemPicker";
import DodaacPicker from "./DodaacPicker";
import HomeStation from "./HomeStation";
import SavedDeclarations, { useSavedDeclarations } from "./SavedDeclarations";
import { SYNCED_EVENT } from "../utils/account";
import { listSaved } from "../utils/savedDeclarations";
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
import { articleKind, assetType, defaultArticle, fuelOptions } from "../utils/articles";
import { autoHandlingText } from "../utils/handling";
import HandlingDetails from "./HandlingDetails";
import ArticleDetails from "./ArticleDetails";
import "../Styles/declaration.css";
import PsnChoice from "./PsnChoice";

const OLD_AFMAN_CERTIFICATION = /^I hereby certify that the contents of this consignment .*transport by military aircraft according to AFMAN 24-604/;

/**
 * Print with `title` as the page title (the PDF's suggested file name), restoring it afterwards.
 * Set before printing starts, since not every browser fires beforeprint for window.print().
 */
const withPrintTitle = (title, print) => {
  const was = document.title;
  document.title = title;
  let done = false;
  const restore = () => {
    if (done) return;
    done = true;
    document.title = was;
    window.removeEventListener("afterprint", restore);
  };
  window.addEventListener("afterprint", restore);
  print();
  setTimeout(restore, 60000); // in case afterprint never comes
};

/** A small line icon for the toolbar (24 × 24 path). */
const Icon = ({ d }) => (
  <svg className="decl-tool-icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
    <path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Start a download of `text` as a file. */
const download = (text, name, type) => {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/** The page's style rules as text, for a saved copy of the form that looks the same offline. */
const pageCss = () =>
  Array.from(document.styleSheets)
    .map((sheet) => {
      try {
        return Array.from(sheet.cssRules, (r) => r.cssText).join("\n");
      } catch {
        return ""; // a stylesheet from another site can't be read (and isn't the form's)
      }
    })
    .join("\n");

/** A file's text (FileReader where File.text isn't available). */
const readText = (file) =>
  file.text
    ? file.text()
    : new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = () => reject(r.error);
        r.readAsText(file);
      });

const STORAGE_KEY = (reg) => `hazref.declaration.${reg}`;

/** A stored declaration made ready for the form: missing fields filled, old wording updated. */
export const prepareDraft = (reg, saved) => {
  if (!saved || !Array.isArray(saved.lines)) return blankDeclaration(reg);
  // saved drafts keep what was entered; empty shipper fields get the defaults
  const decl = withShipperDefaults({ ...blankDeclaration(reg), ...saved }, reg);
  // Drafts saved with the old DD Form 1387-2 wording get the DAF Form 7507 certification.
  if (reg === "afman" && OLD_AFMAN_CERTIFICATION.test(decl.certification)) decl.certification = CERTIFICATIONS.afman;
  return decl;
};

export const loadDraft = (reg) => {
  try {
    return prepareDraft(reg, JSON.parse(localStorage.getItem(STORAGE_KEY(reg))));
  } catch {
    return blankDeclaration(reg); // no saved draft
  }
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
        <PsnChoice item={item} value={line.psn} regKey={regKey} onChange={(psn) => onChange({ ...line, psn })} />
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
      <HandlingDetails item={item} line={line} regKey={regKey} onChange={(handling) => onChange({ ...line, handling })} />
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
  const { key, config, data, switchTo } = useRegulation();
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
  // Save as file / Open file (XML): what happened when a file was opened
  const fileInput = useRef(null);
  const [fileResult, setFileResult] = useState(null);
  // Save as file generates the declaration first when it isn't shown (or the form changed since)
  const [pendingSave, setPendingSave] = useState(false);
  const [generatedFrom, setGeneratedFrom] = useState(null);
  const savePageRef = useRef(null);
  useEffect(() => {
    if (!pendingSave) return undefined;
    // let the form lay itself out (page breaks) before it's copied
    const t = setTimeout(() => {
      setPendingSave(false);
      savePageRef.current?.();
    }, 400);
    return () => clearTimeout(t);
  }, [pendingSave, generation]);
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
  // "Save as PDF" names the file after the page title: make it <TCN>_DAF7507 while printing
  const printTitleRef = useRef("");
  useEffect(() => {
    let saved = null;
    const before = () => {
      if (saved !== null || !printTitleRef.current) return;
      saved = document.title;
      document.title = printTitleRef.current;
    };
    const after = () => {
      if (saved === null) return;
      document.title = saved;
      saved = null;
    };
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
      after();
    };
  }, []);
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
  // what Ctrl/Cmd+P → Save as PDF is named: the generated declaration's TCN
  printTitleRef.current = generated ? declarationBaseName(generated, key) : "";
  const setDecl = (d) => setDraft({ reg: key, decl: d });
  useEffect(() => saveDraft(draft.reg, draft.decl), [draft]);

  // signed in: another device's changes to this draft or the home station arrive by sync
  useEffect(() => {
    const onSync = (e) => {
      const keys = e.detail?.keys || [];
      if (keys.includes(STORAGE_KEY(key))) {
        setDraft({ reg: key, decl: loadDraft(key) });
        setGenerated(null);
      }
      if (keys.includes("hazref.homeShipper")) setHome(loadHomeShipper());
    };
    window.addEventListener(SYNCED_EVENT, onSync);
    return () => window.removeEventListener(SYNCED_EVENT, onSync);
  }, [key]);

  // My declarations (saved by name)
  const [library, setLibrary] = useState(false);
  const savedCount = useSavedDeclarations().length;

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
  // one statement per line, from each line's UN number and details (AFMAN Key 19)
  const autoHandling = data ? autoHandlingText(decl.lines, data.items, key) : "";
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
    setGeneratedFrom(JSON.stringify(decl));
    setGeneration((g) => g + 1);
    setTimeout(() => docRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" }), 0);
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

  // Arriving from Shared declarations (?open=<saved id>): open the copy that was just saved
  const openId = params.get("open");
  const openSavedRef = useRef(null);
  useEffect(() => {
    if (!openId || !data || !openSavedRef.current) return;
    setParams({}, { replace: true });
    const entry = listSaved().find((d) => d.id === openId);
    if (entry) openSavedRef.current(entry);
  }, [openId, data, setParams]);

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
  // the declaration as a page that looks like the printed form, with its data inside (to open again)
  const savePage = () => {
    const shown = docRef.current?.querySelector(".decl-doc");
    if (!shown) return;
    const copy = shown.cloneNode(true);
    ["contenteditable", "spellcheck", "aria-label"].forEach((a) => copy.removeAttribute(a));
    copy.querySelectorAll(".f7507-fit").forEach((el) => el.removeAttribute("style")); // full size, not fitted to this screen
    const formHtml = redBorders ? `<div class="f7507-borders">${copy.outerHTML}</div>` : copy.outerHTML;
    // the page's title is also the name a browser suggests when it's saved as a PDF
    const title = declarationBaseName(decl, key);
    download(declarationToHtml({ xml: declarationToXml(decl, key, data.items), formHtml, css: pageCss(), title }), declarationFileName(decl, key, "html"), "text/html");
  };
  savePageRef.current = savePage;
  const saveFile = () => {
    if (generated && generatedFrom === JSON.stringify(decl)) savePage();
    else {
      generate();
      setPendingSave(true);
    }
  };
  const saveXml = () => download(declarationToXml(decl, key, data.items), declarationFileName(decl, key), "application/xml");
  const openFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // the same file can be opened again
    if (!file) return;
    try {
      if (file.size > 2 * 1024 * 1024) throw new DeclarationFileError("That file is too large to be a declaration.");
      const opened = await declarationFromXml(await readText(file), (reg) => loadRegulation(reg).then((d) => d.items));
      // the draft the file replaces: this one, or the other regulation's
      if (!openDeclaration(opened.regKey, opened.decl, file.name)) return;
      setFileResult({ name: file.name, regKey: opened.regKey, switched: opened.regKey !== key, notes: opened.notes });
    } catch (err) {
      setFileResult({ name: file.name, error: err instanceof DeclarationFileError ? err.message : "Couldn't read that file." });
    }
  };
  /** Puts a declaration into its regulation's draft (asking before replacing work there). */
  const openDeclaration = (regKey, opened, label) => {
    const old = regKey === key ? decl : loadDraft(regKey);
    const hasWork = old.lines.length > 0 || String(old.consignee || "").trim() || String(old.reference || "").trim();
    if (hasWork && !window.confirm(`Open “${label}”? It replaces your current ${REGULATION_NAMES[regKey]} draft.`)) return false;
    if (regKey === key) setDecl(opened);
    else {
      // it belongs to another regulation: make it that regulation's draft and switch to it
      saveDraft(regKey, opened);
      switchTo(regKey);
    }
    setGenerated(null);
    return true;
  };
  const openSaved = (entry) => {
    if (!openDeclaration(entry.reg, prepareDraft(entry.reg, entry.decl), entry.name)) return;
    setLibrary(false);
    setFileResult({ name: entry.name, regKey: entry.reg, switched: entry.reg !== key, notes: [], saved: true });
  };
  openSavedRef.current = openSaved;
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
        <div className="decl-toolbar" role="toolbar" aria-label="Declaration file">
          <div className="decl-toolbar-group">
            <button type="button" className="decl-tool" onClick={() => fileInput.current?.click()} title="Open a declaration saved from this page (the saved page or XML data)">
              <Icon d="M4 20h16M12 4v11M7 9l5-5 5 5" />
              Open file
            </button>
            <button
              type="button"
              className="decl-tool"
              onClick={saveFile}
              title="Download the declaration as a page that looks like the form: open it in any browser to view or print it, or open it here again to edit it"
            >
              <Icon d="M4 20h16M12 4v11M7 10l5 5 5-5" />
              Save as file
            </button>
            <button type="button" className="decl-tool decl-tool-minor" onClick={saveXml} aria-label="Save XML data" title="Save XML data: only the declaration's data, for other systems">
              <Icon d="M8 7l-5 5 5 5M16 7l5 5-5 5" />
              XML
            </button>
          </div>
          <div className="decl-toolbar-group decl-library">
            <button type="button" className="decl-tool" onClick={() => setLibrary(true)} title="Save this form by name, or open one you saved">
              <Icon d="M6 3h12v18l-6-4-6 4z" />
              My declarations{savedCount > 0 && <span className="decl-count">{savedCount}</span>}
            </button>
          </div>
          {library && <SavedDeclarations regKey={key} decl={decl} onOpen={openSaved} onClose={() => setLibrary(false)} />}
          <input ref={fileInput} type="file" accept=".html,.htm,.xml,text/html,application/xml,text/xml" hidden onChange={openFile} />
          <button type="button" className="decl-tool decl-tool-danger" onClick={reset} aria-label="Clear form" title="Clear form: start a blank one">
            <Icon d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
            <span className="decl-tool-label">Clear form</span>
          </button>
        </div>
      </div>

      {fileResult && (
        <div className={`note decl-file-result no-print${fileResult.error ? " decl-file-error" : ""}`} role="status">
          <button type="button" className="decl-link decl-file-close" onClick={() => setFileResult(null)} aria-label="Dismiss">
            ×
          </button>
          {fileResult.error ? (
            <>
              Couldn't open “{fileResult.name}”: {fileResult.error}
            </>
          ) : (
            <>
              Opened “{fileResult.name}” ({REGULATION_NAMES[fileResult.regKey]}
              {fileResult.switched ? "; switched to that regulation" : ""}). Check the form, then Generate.
              {fileResult.notes.length > 0 && (
                <ul>
                  {fileResult.notes.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      )}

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
                    ? "Filled in from each line's UN number and its Additional handling details, one statement per line (AFMAN 24-604 Key 19). Edit to override."
                    : "Filled in from each vehicle's or equipment's fuel and batteries, one entry per line. § 173.220 doesn't require it by name; keep it if your carrier wants it, or edit it. Edit to override."
                  : key === "afman"
                    ? "Fills in from each line's UN number (AFMAN 24-604 Key 19) once a line needs a statement."
                    : "Vehicles and equipment fill this in from their fuel and batteries."
                : "Edited by you. Use “Fill from items” to rebuild it from the items."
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
            <button className="decl-primary" onClick={() => withPrintTitle(declarationBaseName(generated, key), printLetter)}>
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
