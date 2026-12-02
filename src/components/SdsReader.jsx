import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useRegulation } from "../regulations/RegulationContext";
import { SECTIONS, parseSds, shippingHints } from "../utils/sds";
import { sectionDetails, sentences } from "../utils/sdsDetails";
import { QUESTION_BANK, askSds, matchQuestions, sectionTitle, suggestedQuestions } from "../utils/sdsAsk";
import { pdfText } from "../utils/pdftext";
import PdfLinkLoader from "./PdfLinkLoader";
import "../Styles/sds.css";

const NotFound = () => <span className="sds-missing">not found</span>;
const Val = ({ children }) => (children ? <>{children}</> : <NotFound />);

/** Table entries for the SDS's UN number in the active regulation. */
const TableMatches = ({ un, cls, pg }) => {
  const { key, config, data } = useRegulation();
  if (!un || !data) return null;
  const matches = data.items.filter((i) => i.un === un);
  if (!matches.length) return <p className="sds-note">{un} isn't in the {config.name} table.</p>;
  return (
    <div className="sds-matches">
      <p>
        {config.name} entries for {un}:
      </p>
      <ul>
        {matches.map((i) => {
          const differs = (cls && i.hazardClass && !i.hazardClass.startsWith(cls)) || (pg && i.pg && i.pg !== pg);
          return (
            <li key={i.id}>
              <Link to={`/${key}/item/${i.id}`}>
                <strong>{i.un}</strong> {i.name}
              </Link>{" "}
              <span className="sds-tag">Class {i.hazardClass}</span>
              {i.pg && <span className="sds-tag">PG {i.pg}</span>}
              {differs && <span className="sds-differs"> — differs from the SDS; check which applies</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
};

/** The key facts, always at the top. */
const AtAGlance = ({ sds, fileName }) => {
  const hints = shippingHints(sds);
  const t = sds.transport;
  const fp = sds.properties.flashPoint;
  const s8 = sectionDetails(8, sds.sections[8] || "", sds).items;
  const ppe = s8.filter((i) => /protection|gloves/i.test(i.label));
  const top = sds.hazards.slice(0, 6);
  return (
    <section className="calc-card sds-glance" aria-label="At a glance">
      <h2>
        At a glance {sds.signalWord && <span className={`sds-signal sds-${sds.signalWord.toLowerCase()}`}>{sds.signalWord}</span>}
      </h2>
      <div className="sds-glance-grid">
        <dl className="sds-dl">
          <dt>Product</dt>
          <dd>
            <Val>{sds.product}</Val>
            {sds.productCode && <small> ({sds.productCode})</small>}
          </dd>
          <dt>Made by</dt>
          <dd>
            <Val>{sds.supplier}</Val>
          </dd>
          <dt>Emergency phone</dt>
          <dd>
            <Val>{sds.emergencyPhone}</Val>
          </dd>
          <dt>SDS date</dt>
          <dd>
            <Val>{sds.revision}</Val>
          </dd>
          <dt>Form</dt>
          <dd>
            <Val>{[sds.properties.state, sds.properties.color].filter(Boolean).join(", ")}</Val>
          </dd>
          <dt>Flash point</dt>
          <dd>
            {fp ? (
              <>
                {fp.text}
                {fp.c !== null && fp.c < 60 && <small className="sds-flag"> flammable</small>}
              </>
            ) : (
              <NotFound />
            )}
          </dd>
        </dl>
        <div>
          <h3>Main hazards</h3>
          {top.length ? (
            <ul className="sds-glance-list">
              {top.map((h) => (
                <li key={h.code}>
                  <span className="sds-hcode">{h.code}</span> {h.plain || h.text}
                </li>
              ))}
              {sds.hazards.length > top.length && <li className="sds-note">+ {sds.hazards.length - top.length} more in Section 2</li>}
            </ul>
          ) : (
            <p className="sds-note">No hazard statements found.</p>
          )}
          {ppe.length > 0 && (
            <>
              <h3>Wear</h3>
              <ul className="sds-glance-list">
                {ppe.map((i) => (
                  <li key={i.label}>
                    <strong>{i.label.replace(/ protection.*$/i, "").replace(/ \(gloves\)/, "")}:</strong> {i.value}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        <div>
          <h3>Shipping (Section 14)</h3>
          {t.un || t.notRegulated ? (
            <p>
              <strong>{t.un || "Not regulated"}</strong>
              {t.psn && `, ${t.psn}`}
              {t.cls && `, Class ${t.cls}`}
              {t.pg && `, PG ${t.pg}`}
            </p>
          ) : (
            <p className="sds-note">No UN number found.</p>
          )}
          {(t.unAll?.length ? t.unAll : [t.un]).filter(Boolean).map((u) => (
            <TableMatches key={u} un={u} cls={u === t.un ? t.cls : ""} pg={u === t.un ? t.pg : ""} />
          ))}
        </div>
      </div>
      {hints.length > 0 && (
        <ul className="sds-hints">
          {hints.map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ul>
      )}
      <p className="sds-note">
        Read from {fileName || "the pasted text"}: {sds.found} of 16 sections found. The SDS is the maker's information, not a classification — verify
        against the regulation before you certify.
      </p>
    </section>
  );
};

/** One section: what it's for, the breakdown in plain words, and the SDS's own text. */
const SectionCard = ({ n, sds, open, onToggle }) => {
  const s = SECTIONS[n];
  const text = sds.sections[n];
  const { items, extra } = sectionDetails(n, text || "", sds);
  const lines = sentences(text);
  return (
    <details className="sds-section-card calc-card" open={open} onToggle={(e) => onToggle(n, e.currentTarget.open)} id={`sds-section-${n}`}>
      <summary>
        <span className="sds-num">{n}</span>
        <span className="sds-section-head">
          <strong>{s.title}</strong>
          <small>{s.what}</small>
        </span>
        {!text && <span className="sds-missing">not found</span>}
      </summary>
      <div className="sds-section-body">
        {!text && <p className="sds-note">This section wasn't found in the text. If the SDS has it, it may use a different heading.</p>}
        {items.length > 0 && (
          <dl className="sds-detail">
            {items.map((i) => (
              <React.Fragment key={i.label}>
                <dt>{i.label}</dt>
                <dd>
                  {i.value}
                  {i.plain && <small>{i.plain}</small>}
                </dd>
              </React.Fragment>
            ))}
          </dl>
        )}
        {extra.map((x) => (
          <div key={x.title} className="sds-extra">
            <h4>{x.title}</h4>
            <ul>
              {x.rows.map((r, k) => (
                <li key={k}>
                  <strong>{r.label}</strong>
                  {r.value && <> — {r.value}</>}
                  {r.plain && <small>{r.plain}</small>}
                </li>
              ))}
            </ul>
          </div>
        ))}
        {n === 14 &&
          (sds.transport.unAll?.length ? sds.transport.unAll : [sds.transport.un]).filter(Boolean).map((u) => <TableMatches key={u} un={u} cls={u === sds.transport.un ? sds.transport.cls : ""} pg={u === sds.transport.un ? sds.transport.pg : ""} />)}
        {text && items.length === 0 && extra.length === 0 && lines.length > 0 && (
          <ul className="sds-lines">
            {lines.slice(0, 40).map((l, k) => (
              <li key={k}>{l}</li>
            ))}
          </ul>
        )}
        {text && (
          <details className="sds-original">
            <summary>What the SDS says (original text)</summary>
            <pre className="sds-raw">{text}</pre>
          </details>
        )}
      </div>
    </details>
  );
};

const ALL = "all";

/** One answer: short text, the fields behind it, matching lines, and links to the sections. */
const Answer = ({ a, onShow }) => (
  <div className="sds-answer">
    {a.text && <p>{a.text}</p>}
    {a.items.length > 0 && (
      <dl className="sds-detail">
        {a.items.map((i, k) => (
          <React.Fragment key={k}>
            <dt>{i.label}</dt>
            <dd>
              {i.value}
              {i.plain && <small>{i.plain}</small>}
            </dd>
          </React.Fragment>
        ))}
      </dl>
    )}
    {a.un.map((u) => (
      <TableMatches key={u} un={u} />
    ))}
    {a.lines.length > 0 && (
      <>
        <p className="sds-note">No direct answer — these lines of the SDS match your question best:</p>
        <ul className="sds-answer-lines">
          {a.lines.map((l, k) => (
            <li key={k}>
              “{l.text}”{" "}
              <button type="button" className="sds-linkish" onClick={() => onShow(l.section)}>
                Section {l.section}
              </button>
            </li>
          ))}
        </ul>
      </>
    )}
    {a.sections.length > 0 && (
      <p className="sds-answer-from">
        From{" "}
        {a.sections.map((n, k) => (
          <React.Fragment key={n}>
            {k > 0 && ", "}
            <button type="button" className="sds-linkish" onClick={() => onShow(n)}>
              Section {n} ({sectionTitle(n)})
            </button>
          </React.Fragment>
        ))}
        .
      </p>
    )}
  </div>
);

/**
 * The question box: type a question or a keyword and matching questions from the bank drop
 * down (arrow keys + Enter, or click); anything else you type is asked as written.
 */
const QuestionBox = ({ value, onChange, onAsk }) => {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const list = matchQuestions(value, 10);
  const listId = "sds-question-list";
  const choose = (q) => {
    setOpen(false);
    setActive(-1);
    onAsk(q);
  };
  return (
    <div className="compat-picker sds-qbox">
      <input
        role="combobox"
        aria-label="Your question"
        aria-expanded={open && list.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        value={value}
        placeholder="Type a question or a keyword — e.g. gloves, spill, UN number"
        onChange={(e) => {
          onChange(e.target.value);
          setActive(-1);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            setActive((a) => Math.min(list.length - 1, a + 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(-1, a - 1));
          } else if (e.key === "Enter") {
            e.preventDefault();
            if (open && active >= 0 && list[active]) choose(list[active].q);
            else if (value.trim()) choose(value);
          } else if (e.key === "Escape") setOpen(false);
        }}
      />
      {open && list.length > 0 && (
        <ul className="compat-results asset-results" id={listId} role="listbox">
          {list.map((x, i) => (
            <li
              key={x.q}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className={`asset-option${i === active ? " active" : ""}`}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(x.q);
              }}
              onMouseEnter={() => setActive(i)}
            >
              <span>{x.q}</span>
              <small>{x.category}</small>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

/** Ask questions about this SDS: answered in the browser from its sections. */
const AskPanel = ({ sds, onShow }) => {
  const [q, setQ] = useState("");
  const [log, setLog] = useState([]);
  const ask = (question) => {
    const text = (question ?? q).trim();
    if (!text) return;
    setLog((l) => [{ q: text, a: askSds(sds, text) }, ...l]);
    setQ("");
  };
  return (
    <section className="calc-card sds-ask" aria-label="Ask about this SDS">
      <h2>Ask about this SDS</h2>
      <div className="sds-ask-form">
        <QuestionBox value={q} onChange={setQ} onAsk={ask} />
        <button type="button" className="decl-primary" disabled={!q.trim()} onClick={() => ask()}>
          Ask
        </button>
      </div>
      <label className="calc-field sds-browse">
        <span>Or browse all questions</span>
        <select
          value=""
          onChange={(e) => {
            if (e.target.value) ask(e.target.value);
          }}
          aria-label="Browse all questions"
        >
          <option value="">Choose a question ({Object.values(QUESTION_BANK).flat().length})…</option>
          {Object.entries(QUESTION_BANK).map(([cat, qs]) => (
            <optgroup key={cat} label={cat}>
              {qs.map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <div className="sds-chips" aria-label="Suggested questions">
        {suggestedQuestions(sds).map((s) => (
          <button key={s} type="button" className="sds-chip" onClick={() => ask(s)}>
            {s}
          </button>
        ))}
      </div>
      <p className="sds-note">
        Answers come straight from this SDS's sections, matched to your question in your browser — not AI, and nothing is sent anywhere. Check the
        section it points to before you rely on it.
      </p>
      {log.map((e, k) => (
        <div key={log.length - k} className="sds-qa">
          <p className="sds-q">
            <strong>Q:</strong> {e.q}
          </p>
          <Answer a={e.a} onShow={onShow} />
        </div>
      ))}
    </section>
  );
};

/** The 16 sections: pick one or view them all, each collapsible. */
const Sections = ({ sds, view, setView }) => {
  const [open, setOpen] = useState(() => new Set(Object.keys(SECTIONS).map(Number)));
  const toggle = (n, isOpen) =>
    setOpen((prev) => {
      if (prev.has(n) === isOpen) return prev;
      const next = new Set(prev);
      if (isOpen) next.add(n);
      else next.delete(n);
      return next;
    });
  const shown = view === ALL ? Object.keys(SECTIONS).map(Number) : [Number(view)];
  return (
    <div className="sds-sections">
      <div className="sds-toolbar">
        <label className="calc-field">
          <span>View</span>
          <select value={view} onChange={(e) => setView(e.target.value)} aria-label="Section to view">
            <option value={ALL}>All sections</option>
            {Object.entries(SECTIONS).map(([n, s]) => (
              <option key={n} value={n}>
                Section {n} — {s.title}
                {sds.sections[n] ? "" : " (not found)"}
              </option>
            ))}
          </select>
        </label>
        {view === ALL && (
          <div className="sds-toolbar-buttons">
            <button type="button" className="decl-secondary" onClick={() => setOpen(new Set(Object.keys(SECTIONS).map(Number)))}>
              Expand all
            </button>
            <button type="button" className="decl-secondary" onClick={() => setOpen(new Set())}>
              Collapse all
            </button>
          </div>
        )}
      </div>
      {shown.map((n) => (
        <SectionCard key={n} n={n} sds={sds} open={view !== ALL || open.has(n)} onToggle={view === ALL ? toggle : () => {}} />
      ))}
    </div>
  );
};

const SdsReader = () => {
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [status, setStatus] = useState("");
  const [paste, setPaste] = useState("");
  const [dragging, setDragging] = useState(false);
  const sds = useMemo(() => (text ? parseSds(text) : null), [text]);
  const [view, setView] = useState(ALL);
  // "Show Section N" from an answer: open just that section and scroll to it
  const showSection = (n) => {
    setView(String(n));
    setTimeout(() => document.getElementById(`sds-section-${n}`)?.scrollIntoView?.({ behavior: "smooth", block: "start" }), 0);
  };

  const open = async (file) => {
    if (!file) return;
    setFileName(file.name);
    setStatus("Reading…");
    setText("");
    try {
      const t = /\.pdf$/i.test(file.name) || file.type === "application/pdf" ? await pdfText(file) : await file.text();
      if (t.replace(/\s/g, "").length < 200) {
        setStatus(
          "Almost no text in this file — it's probably a scanned image. This reader needs a PDF with selectable text; ask the supplier for an electronic copy, or paste the text below."
        );
        return;
      }
      setText(t);
      setStatus("");
    } catch (e) {
      setStatus(`Couldn't read the file: ${e.message}`);
    }
  };

  return (
    <div className="sds-reader">
      <h1>SDS reader</h1>
      <p className="compat-intro">
        Open a Safety Data Sheet and HazRef breaks it down: what it is, how it can hurt you in plain words, what's in it, its key properties and how it
        ships — with the UN number matched to the tables. <strong>The file stays on your device; nothing is uploaded.</strong>
      </p>

      <section className="calc-card">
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
          <input type="file" accept=".pdf,.txt,application/pdf,text/plain" onChange={(e) => open(e.target.files[0])} aria-label="SDS file" />
          <span>
            <strong>Drop an SDS here</strong> or click to choose a PDF
          </span>
        </label>
        {status && (
          <p className="sds-status" role="status">
            {status}
          </p>
        )}
        <PdfLinkLoader
          what="SDS"
          placeholder="https://…/safety-data-sheet.pdf"
          onStatus={setStatus}
          onText={(t, url) => {
            if (t.replace(/\s/g, "").length < 200) {
              setStatus("Almost no text in that PDF — it's probably a scanned image. This reader needs a PDF with selectable text.");
              return;
            }
            setFileName(decodeURIComponent(url.split(/[?#]/)[0].split("/").pop() || url));
            setText(t);
            setStatus("");
          }}
        />
        <details className="sds-paste">
          <summary>Or paste the SDS text</summary>
          <textarea rows={6} value={paste} onChange={(e) => setPaste(e.target.value)} aria-label="SDS text" placeholder="Paste the text of the SDS here" />
          <button
            type="button"
            className="decl-primary"
            disabled={!paste.trim()}
            onClick={() => {
              setFileName("");
              setStatus("");
              setText(paste);
            }}
          >
            Read it
          </button>
        </details>
      </section>

      {sds && (
        <>
          {sds.found < 4 && (
            <p className="note">
              Only {sds.found} of the 16 numbered sections were recognized, so some details may be missing. Older MSDS formats don't follow the 16-section
              layout.
            </p>
          )}
          <AtAGlance sds={sds} fileName={fileName} />
          <AskPanel key={`ask-${text.length}`} sds={sds} onShow={showSection} />
          <Sections key={text.length} sds={sds} view={view} setView={setView} />
        </>
      )}
    </div>
  );
};

export default SdsReader;
