import React, { useEffect, useMemo, useState } from "react";
import { pdfText } from "../utils/pdftext";
import PdfLinkLoader from "./PdfLinkLoader";
import { assetUrl } from "../utils/hazard";
import { useRegulation } from "../regulations/RegulationContext";
import {
  ARCHIVE_PDF,
  PERMIT_SECTIONS,
  PERMIT_TERMS,
  PHMSA_PDF,
  PHMSA_SEARCH,
  citedSections,
  flow,
  paragraphs,
  parsePermit,
  permitChecklist,
  permitNumber,
  plainWords,
} from "../utils/specialPermit";
import "../Styles/sds.css";
import "../Styles/permits.css";

const KIND = {
  transport: "Shipping permit — lets you ship certain materials in a way the regulations don't normally allow",
  manufacturing: "Manufacturing permit — a maker builds and marks a non-standard packaging; others may fill and ship it as the permit allows",
  "one-time": "One-time permit — covers a single, one-way shipment",
  other: "Special permit",
};

/** The permit's own words, behind a toggle. */
const Original = ({ text }) =>
  text ? (
    <details className="sds-original">
      <summary>Show the permit's exact wording</summary>
      <pre className="permit-raw">{text}</pre>
    </details>
  ) : null;

const Lettered = ({ body }) => (
  <ul className="permit-paras">
    {paragraphs(body).map((p, i) => (
      <li key={i}>
        {p.letter && <span className="permit-letter">{p.letter}.</span>}
        <span>{plainWords(flow(p.text))}</span>
      </li>
    ))}
  </ul>
);

/** One numbered section of the permit, explained. */
const SectionCard = ({ s, p, open, onToggle }) => {
  const body = p.sections[s.key];
  let content;
  if (body === undefined) content = <p className="sds-note">This section wasn't found in the text.</p>;
  else if (s.key === "grantee")
    content = (
      <ul className="permit-paras">
        {p.whoCanUse.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
    );
  else if (s.key === "exempted")
    content = (
      <ul className="permit-exempt">
        {p.exemptions.map((e, i) => (
          <li key={i}>
            <strong>{e.rules.replace(/,?\s*except as specified herein\.?/i, "")}</strong>
            {e.normally.length > 0 && <span className="permit-normally">Normally covers: {e.normally.join("; ")}.</span>}
            {e.why ? <span>This permit lets you off where: {plainWords(e.why)}.</span> : <span>Only in the ways the rest of this permit spells out.</span>}
          </li>
        ))}
      </ul>
    );
  else if (s.key === "materials")
    content = p.materials.length ? (
      <table className="sds-table permit-materials">
        <thead>
          <tr>
            <th scope="col">Shipping name</th>
            <th scope="col">Class</th>
            <th scope="col">UN/NA</th>
            <th scope="col">PG</th>
          </tr>
        </thead>
        <tbody>
          {p.materials.map((m, i) => (
            <tr key={i}>
              <td>{m.name}</td>
              <td>{m.cls}</td>
              <td>{m.un}</td>
              <td>{m.pg}</td>
            </tr>
          ))}
        </tbody>
      </table>
    ) : (
      <p>
        No single list of materials: {plainWords(flow(body.split("\n").filter((l) => !/Description|Shipping Name|^Class\/|^Division|fication/i.test(l)).join("\n")))}
      </p>
    );
  else if (s.key === "modes")
    content = p.modes.length ? (
      <ul className="permit-modes">
        {p.modes.map((m) => (
          <li key={m.key}>{m.label}</li>
        ))}
      </ul>
    ) : (
      <p>{plainWords(flow(body))}</p>
    );
  else if (s.key === "system") {
    const parts = citedSections(body).filter((c) => c.startsWith("Part"));
    content = (
      <p>
        {plainWords(flow(body))} {parts.length > 0 && "These are the federal hazmat rules: Part 107 is how permits work, Parts 171–180 are the shipping rules."}
      </p>
    );
  } else content = <Lettered body={body} />;

  return (
    <details className="sds-section-card calc-card" open={open} onToggle={(e) => onToggle(s.key, e.currentTarget.open)} id={`permit-${s.key}`}>
      <summary>
        <span className="sds-num">{s.n}</span>
        <span className="sds-section-head">
          <strong>{s.title}</strong>
          <small>{s.what}</small>
        </span>
        {body === undefined && <span className="sds-missing">not found</span>}
      </summary>
      <div className="sds-section-body">
        {content}
        <Original text={body} />
      </div>
    </details>
  );
};

const AtAGlance = ({ p, source, regKey }) => (
  <section className="calc-card sds-glance permit-glance" aria-label="At a glance">
    <h2>
      DOT-SP {p.number || "?"} {p.revision && <small>({p.revision.toLowerCase()})</small>}
      <span className={`permit-expiry ${p.expiry.status}`}>
        {p.expiry.status === "valid" ? "Current" : p.expiry.status === "soon" ? "Expiring soon" : p.expiry.status === "expired" ? "Expired" : "No date"}
      </span>
    </h2>
    <p className="permit-kind">{KIND[p.kind]}</p>
    <p className="permit-what">
      <strong>In plain words:</strong> {p.whatPlain}
    </p>
    <div className="sds-glance-grid">
      <dl className="sds-dl">
        <dt>Holder</dt>
        <dd>{p.grantee || "—"}</dd>
        <dt>Issued</dt>
        <dd>{p.issued || "—"}</dd>
        <dt>Status</dt>
        <dd>{p.expiry.text}</dd>
        <dt>How it can travel</dt>
        <dd>{p.modes.length ? p.modes.map((m) => m.label).join(", ") : "See section 9"}</dd>
        <dt>Materials</dt>
        <dd>{p.materials.length ? p.materials.map((m) => m.un).filter((u, i, a) => a.indexOf(u) === i).join(", ") : "See section 6"}</dd>
      </dl>
      <div>
        <h3>What you have to do</h3>
        <ul className="permit-checklist">
          {permitChecklist(p, regKey).map((c) => (
            <li key={c.text} className={c.warn ? "warn" : ""}>
              {c.text} <small>({c.cite})</small>
            </li>
          ))}
        </ul>
      </div>
    </div>
    <p className="sds-note">
      Read from {source}. This is a plain-words guide, not the permit: the permit's own text governs. Always check you have the current revision on{" "}
      <a href={PHMSA_SEARCH(p.number)} target="_blank" rel="noreferrer">
        PHMSA's search page
      </a>
      .
    </p>
  </section>
);

const SpecialPermits = () => {
  const { key: regKey } = useRegulation();
  const [number, setNumber] = useState("");
  const [text, setText] = useState("");
  const [source, setSource] = useState("");
  const [status, setStatus] = useState("");
  const [paste, setPaste] = useState("");
  const [dragging, setDragging] = useState(false);
  const [library, setLibrary] = useState([]);
  const [openKeys, setOpenKeys] = useState(() => new Set(["purpose", "safety"]));
  const p = useMemo(() => (text ? parsePermit(text) : null), [text]);
  const n = permitNumber(number);
  const inLibrary = library.find((x) => x.number === n && x.status === "ok");

  // permits pulled with scripts/fetch-permits.js, if any
  useEffect(() => {
    let live = true;
    fetch(assetUrl("data/permits/index.json"))
      .then((r) => (r.ok ? r.json() : { permits: [] }))
      .then((j) => live && setLibrary(Array.isArray(j.permits) ? j.permits : []))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const read = (t, from) => {
    if (t.replace(/\s/g, "").length < 200) {
      setStatus(
        "Almost no text in this file: it's probably a scanned image (common for older permits). This reader needs a PDF with selectable text. Try PHMSA's latest copy, or paste the text below."
      );
      return;
    }
    setText(t);
    setSource(from);
    setStatus("");
  };

  const open = async (file) => {
    if (!file) return;
    setStatus("Reading…");
    setText("");
    try {
      read(/\.pdf$/i.test(file.name) || file.type === "application/pdf" ? await pdfText(file) : await file.text(), file.name);
    } catch (e) {
      setStatus(`Couldn't read the file: ${e.message}`);
    }
  };

  const openLibrary = async (entry) => {
    setStatus("Loading…");
    try {
      const r = await fetch(assetUrl(`data/permits/SP${entry.number}.txt`));
      if (!r.ok) throw new Error("not found");
      read(await r.text(), `the HazRef library copy (archived ${entry.archived})`);
      setNumber(entry.number);
    } catch {
      setStatus("Couldn't load that permit from the library.");
    }
  };

  const toggle = (k, isOpen) =>
    setOpenKeys((s) => {
      const next = new Set(s);
      if (isOpen) next.add(k);
      else next.delete(k);
      return next;
    });

  return (
    <div className="sds-reader permits">
      <h1>Special permits</h1>
      <p className="compat-intro">
        A DOT special permit (DOT-SP) lets you ship in a way the regulations don't normally allow, as long as you follow the permit to the letter. Find
        the permit, open it here and HazRef explains it in plain words: what it allows, who can use it, what you must do and how it can travel.{" "}
        <strong>Files stay on your device.</strong>
      </p>

      <section className="calc-card">
        <h2 className="permit-step">1. Find the permit</h2>
        <div className="permit-find">
          <label className="decl-field">
            <span>Permit number</span>
            <input value={number} onChange={(e) => setNumber(e.target.value)} placeholder="e.g. DOT-SP 9232" inputMode="text" />
          </label>
          <div className="permit-links">
            <a className="decl-secondary" href={n ? PHMSA_SEARCH(n) : PHMSA_SEARCH()} target="_blank" rel="noreferrer">
              {n ? `Look up SP ${n} on PHMSA` : "PHMSA permit search"}
            </a>
            {n && (
              <a className="decl-secondary" href={PHMSA_PDF(n)} target="_blank" rel="noreferrer">
                Download the PDF from PHMSA
              </a>
            )}
            {n && (
              <a className="decl-secondary" href={ARCHIVE_PDF(n)} target="_blank" rel="noreferrer" title="Use if PHMSA's site is down. May be an older revision.">
                Archived copy
              </a>
            )}
            {inLibrary && (
              <button type="button" className="decl-primary" onClick={() => openLibrary(inLibrary)}>
                Open SP {n} from the HazRef library
              </button>
            )}
          </div>
        </div>
        {library.some((x) => x.status === "ok") && (
          <div className="permit-library">
            <span>In the HazRef library:</span>
            {library
              .filter((x) => x.status === "ok")
              .map((x) => (
                <button key={x.number} type="button" className="sds-chip" onClick={() => openLibrary(x)} title={x.grantee || ""}>
                  SP {x.number}
                </button>
              ))}
          </div>
        )}
        {regKey === "afman" && (
          <p className="sds-note">
            AFMAN 24-604 names DOT-SP 7573 and 9232 for AMC-contracted commercial airlift (Attachment 23). Unit copies of DoD permits are also on
            SafetyNet; requests for permits go through DTR 4500.9-R, Part II (2.4.5).
          </p>
        )}

        <h2 className="permit-step">2. Open it here</h2>
        <label
          className={`sds-drop${dragging ? " dragging" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            open(e.dataTransfer.files[0]);
          }}
        >
          <input type="file" accept=".pdf,.txt,application/pdf,text/plain" onChange={(e) => open(e.target.files[0])} aria-label="Special permit file" />
          <span>
            <strong>Drop the permit PDF here</strong> or click to choose it
          </span>
        </label>
        {status && (
          <p className="sds-status" role="status">
            {status}
          </p>
        )}
        <PdfLinkLoader what="permit PDF" placeholder="https://…/SP9232.pdf" onStatus={setStatus} onText={(t, url) => read(t, url)} />
        <details className="sds-paste">
          <summary>Or paste the permit text</summary>
          <textarea rows={6} value={paste} onChange={(e) => setPaste(e.target.value)} aria-label="Permit text" placeholder="Paste the text of the special permit here" />
          <button type="button" className="decl-primary" disabled={!paste.trim()} onClick={() => read(paste, "the pasted text")}>
            Read it
          </button>
        </details>
      </section>

      {p && (
        <>
          {p.found < 5 && (
            <p className="note">
              Only {p.found} of the 12 numbered sections were recognized. This may not be a DOT special permit, or it's an older layout; some details
              may be missing.
            </p>
          )}
          {n && p.number && n !== p.number && (
            <p className="note">
              You looked up SP {n}, but this file is DOT-SP {p.number}.
            </p>
          )}
          <AtAGlance p={p} source={source} regKey={regKey} />
          <div className="sds-toolbar">
            <strong>The permit, section by section</strong>
            <div className="sds-toolbar-buttons">
              <button type="button" className="decl-secondary" onClick={() => setOpenKeys(new Set(PERMIT_SECTIONS.map((s) => s.key)))}>
                Open all
              </button>
              <button type="button" className="decl-secondary" onClick={() => setOpenKeys(new Set())}>
                Close all
              </button>
            </div>
          </div>
          {PERMIT_SECTIONS.map((s) => (
            <SectionCard key={s.key} s={s} p={p} open={openKeys.has(s.key)} onToggle={toggle} />
          ))}
          <details className="calc-card permit-terms">
            <summary>Words permits use</summary>
            <dl className="sds-detail">
              {PERMIT_TERMS.map(([t, d]) => (
                <React.Fragment key={t}>
                  <dt>{t}</dt>
                  <dd>{d}</dd>
                </React.Fragment>
              ))}
            </dl>
          </details>
        </>
      )}
    </div>
  );
};

export default SpecialPermits;
