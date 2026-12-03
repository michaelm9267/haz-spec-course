import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { cfrHref, pathKey, splitCfrRefs } from "../utils/cfrRefs";
import { afmanHref, findAfmanRefs } from "../utils/afmanRefs";
import { fetchJson, fetchSection, loadCfrDb, searchCfr } from "../utils/cfrdb";
import { compileQuery, searchTitle } from "../utils/wildcard";
import { CFR_SCOPES, RULE_SCOPES, ruleFields } from "../utils/searchScopes";
import SearchTips from "./SearchTips";
import cfrMeta from "../data-file/cfr/meta.json";
import "../Styles/cfr.css";

// The 49 CFR library: section pages (#/49cfr/173.202?p=c) built from one JSON file per section,
// a table of contents, full-text search over the whole text, amendments and data status.

const stop = (e) => e.stopPropagation();

/** Plain text with AFMAN 24-604 references (A14.3.5, Table A17.1, Attachment 21 …) linked. */
const AfmanLinks = ({ text, k }) => {
  const refs = findAfmanRefs(text);
  if (!refs.length) return <React.Fragment key={k}>{text}</React.Fragment>;
  const out = [];
  let at = 0;
  refs.forEach((r, i) => {
    if (r.start > at) out.push(<React.Fragment key={`${k}-t${i}`}>{text.slice(at, r.start)}</React.Fragment>);
    out.push(
      <Link key={`${k}-r${i}`} className="cfr-ref afman-ref" to={afmanHref(r.kind, r.ref)} onClick={stop}>
        {r.text}
      </Link>
    );
    at = r.end;
  });
  if (at < text.length) out.push(<React.Fragment key={`${k}-end`}>{text.slice(at)}</React.Fragment>);
  return out;
};

/** Text with every cited 49 CFR section and AFMAN 24-604 reference turned into an in-app link. */
export const CfrText = ({ text }) => (
  <>
    {splitCfrRefs(text).map((part, i) =>
      part.section ? (
        <Link key={i} className="cfr-ref" to={cfrHref(part.section, part.path)} onClick={stop}>
          {part.text}
        </Link>
      ) : (
        <AfmanLinks key={i} k={i} text={part.text} />
      )
    )}
  </>
);
export const RegText = CfrText;

/** The data's dates and validation status, shown wherever 49 CFR data is used. */
export const CfrDataStatus = () => (
  <span className="cfr-status">
    eCFR current as of <strong>{cfrMeta.asOf}</strong>
    {cfrMeta.retrieved && <> · retrieved {cfrMeta.retrieved.slice(0, 10)}</>} · automated checks:{" "}
    <Link to="/49cfr?tab=status">{cfrMeta.validation || "not run"}</Link>
    {cfrMeta.checks && ` (${cfrMeta.checks})`}
  </span>
);

const depth = (path) => (path.match(/\(/g) || []).length;

const Table = ({ t, number }) => {
  const [open, setOpen] = useState(t.rows.length <= 200);
  return (
    <figure className="cfr-table">
      {t.caption && <figcaption>{t.caption}</figcaption>}
      {!open ? (
        <p className="note">
          This table has {t.rows.length} rows.{" "}
          {number === "172.101" && t.caption.startsWith("§ 172.101") && (
            <>
              It's the <Link to="/cfr">Hazardous Materials Table tab</Link>.{" "}
            </>
          )}
          <button type="button" className="decl-secondary" onClick={() => setOpen(true)}>
            Show all rows
          </button>
        </p>
      ) : (
        <div className="cfr-table-scroll">
          <table>
            {t.head.length > 0 && (
              <thead>
                {t.head.map((r, i) => (
                  <tr key={i}>
                    {r.map((c, j) => (
                      <th key={j}>{c}</th>
                    ))}
                  </tr>
                ))}
              </thead>
            )}
            <tbody>
              {t.rows.map((r, i) => (
                <tr key={i}>
                  {r.map((c, j) => (
                    <td key={j} colSpan={c.cs} rowSpan={c.rs} className="pre-line">
                      <CfrText text={c.t} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {t.foot && <figcaption className="cfr-table-foot pre-line">{t.foot}</figcaption>}
    </figure>
  );
};

const Block = ({ b, doc, target }) => {
  const style = { marginLeft: `${Math.max(0, depth(b.path) - 1) * 1.25}rem` };
  const id = b.path ? `p-${pathKey(b.path)}` : undefined;
  const hit = target && b.path && (b.path === target || b.path.startsWith(target));
  switch (b.k) {
    case "p":
      return (
        <p id={id} style={style} className={hit ? "cfr-hit" : undefined}>
          <CfrText text={b.t} />
        </p>
      );
    case "fp":
      return (
        <p style={style} className={`cfr-fp pre-line${hit ? " cfr-hit" : ""}`}>
          <CfrText text={b.t} />
        </p>
      );
    case "h":
      return <h3 className="cfr-subhead">{b.t}</h3>;
    case "note":
    case "foot":
      return (
        <aside className="cfr-note pre-line">
          <CfrText text={b.t} />
        </aside>
      );
    case "table":
      return <Table t={doc.tables[b.n - 1]} number={doc.number} />;
    case "img":
      return (
        <figure className="cfr-img">
          <img src={`https://www.ecfr.gov${b.src}`} alt="Figure from the regulation (eCFR)" loading="lazy" />
          <figcaption>
            <a href={`https://www.ecfr.gov${b.src}`} target="_blank" rel="noreferrer">
              Open the figure on eCFR
            </a>
          </figcaption>
        </figure>
      );
    case "math":
      return <pre className="cfr-math">{b.t}</pre>;
    case "cita":
      return <p className="cfr-cita">{b.t}</p>;
    default:
      return null;
  }
};

const ecfrUrl = (doc) =>
  doc.kind === "appendix" ? `https://www.ecfr.gov/current/title-49/part-${doc.part}` : `https://www.ecfr.gov/current/title-49/section-${doc.number}`;

// ---------- section page ----------
export const CfrSection = () => {
  const { number } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [doc, setDoc] = useState(undefined);
  const target = params.get("p") ? `(${params.get("p").split("-").join(")(")})` : "";

  useEffect(() => {
    let live = true;
    setDoc(undefined);
    fetchSection(number)
      .then((d) => live && setDoc(d))
      .catch(() => live && setDoc(null));
    return () => {
      live = false;
    };
  }, [number]);

  useEffect(() => {
    if (doc && target) document.getElementById(`p-${pathKey(target)}`)?.scrollIntoView?.({ block: "start" });
  }, [doc, target]);

  if (doc === undefined) return <p className="status">Loading § {number}…</p>;
  if (doc === null)
    return (
      <article className="hazard-info cfr-page">
        <button className="back-button" onClick={() => navigate(-1)}>
          ← Back
        </button>
        <p className="note">
          § {number} isn't in HazRef's 49 CFR library (Parts 105–110 and 171–180), or it has been removed. <Link to="/49cfr">Open the library</Link> or{" "}
          <a href={`https://www.ecfr.gov/current/title-49/section-${number}`} target="_blank" rel="noreferrer">
            look it up on eCFR
          </a>
          .
        </p>
      </article>
    );
  const hmt = Object.entries(doc.hmtRefs || {});
  return (
    <article className="hazard-info cfr-page">
      <div className="hazard-topbar">
        <button className="back-button" onClick={() => navigate(-1)}>
          ← Back
        </button>
        <Link to="/49cfr">49 CFR library</Link>
        <span className="reg-tag">
          Part {doc.part}
          {doc.subpart && `, Subpart ${doc.subpart}`}
        </span>
        {doc.prev && <Link to={cfrHref(doc.prev)}>← § {doc.prev}</Link>}
        {doc.next && <Link to={cfrHref(doc.next)}>§ {doc.next} →</Link>}
      </div>
      <header className="hazard-title">
        <h1>{doc.heading}</h1>
        {doc.subpartTitle && <div className="cfr-subpart">{doc.subpartTitle}</div>}
        <div className="cfr-meta">
          <CfrDataStatus />
          {doc.lastAmended && <> · last amended {doc.lastAmended}</>} ·{" "}
          <a href={ecfrUrl(doc)} target="_blank" rel="noreferrer">
            official text on eCFR ↗
          </a>
        </div>
      </header>
      {target && !doc.blocks.some((b) => b.path === target) && <p className="note">Paragraph {target} wasn't found in this section; showing the whole section.</p>}
      <div className="cfr-body">
        {doc.blocks.map((b, i) => (
          <Block key={i} b={b} doc={doc} target={target} />
        ))}
        {doc.blocks.length === 0 && <p>{doc.heading}</p>}
      </div>
      {hmt.length > 0 && (
        <section>
          <h2>Used by the Hazardous Materials Table</h2>
          <p>
            {hmt.map(([col, n]) => `${n} entr${n === 1 ? "y" : "ies"} in column ${col}`).join(", ")} (§ 172.101 column 8: 8A exceptions, 8B non-bulk, 8C bulk).
          </p>
        </section>
      )}
      {(doc.cites.length > 0 || doc.citedBy.length > 0) && (
        <section className="cfr-xrefs">
          <h2>Related sections</h2>
          {doc.cites.length > 0 && (
            <p>
              <strong>This section cites:</strong>{" "}
              {doc.cites.map((n) => (
                <Link key={n} className="cfr-ref" to={cfrHref(n)}>
                  § {n}
                </Link>
              ))}
            </p>
          )}
          {doc.citedBy.length > 0 && (
            <p>
              <strong>Cited by:</strong>{" "}
              {doc.citedBy.map((n) => (
                <Link key={n} className="cfr-ref" to={cfrHref(n)}>
                  § {n}
                </Link>
              ))}
            </p>
          )}
        </section>
      )}
      {doc.history.length > 0 && (
        <details className="cfr-history">
          <summary>Amendment history (eCFR versions)</summary>
          <ul>
            {doc.history.map((h, i) => (
              <li key={i}>
                {h.date}
                {h.substantive ? "" : " (editorial)"}
                {h.removed ? " — removed" : ""}
              </li>
            ))}
          </ul>
          <p className="q-disclaimer">
            Dates the section changed in eCFR. The rules that made the changes are in the library's <Link to="/49cfr?tab=rules">Rulemakings</Link> list.
          </p>
        </details>
      )}
    </article>
  );
};

// ---------- library ----------
const PAGE = 25;
const TABS = { contents: "Contents", search: "Search", rules: "Rulemakings", status: "Data status" };

export const CfrLibrary = ({ embedded = false }) => {
  const [params, setParams] = useSearchParams();
  const tab = TABS[params.get("ltab") || params.get("tab")] && (params.get("ltab") || params.get("tab")) !== "library" ? params.get("ltab") || params.get("tab") : "contents";
  const setTab = (t) => {
    const next = new URLSearchParams(params);
    next.set(embedded ? "ltab" : "tab", t);
    if (embedded) next.set("tab", "library");
    setParams(next, { replace: true });
  };
  return (
    <section className="cfr-library">
      {!embedded && <h1>49 CFR library</h1>}
      <p className="compat-intro">
        Parts 105–110 and 171–180 of Title 49 as published in the eCFR, section by section, with every cited section linked. <CfrDataStatus />
      </p>
      <div className="tabs" role="tablist" aria-label="49 CFR library">
        {Object.entries(TABS).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={k === tab} className={`tab${k === tab ? " active" : ""}`} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </div>
      {tab === "contents" && <Contents />}
      {tab === "search" && <Search embedded={embedded} />}
      {tab === "rules" && <Rules />}
      {tab === "status" && <Status />}
    </section>
  );
};

const useJson = (path) => {
  const [state, setState] = useState({ data: null, error: null });
  useEffect(() => {
    let live = true;
    fetchJson(path)
      .then((data) => live && setState({ data, error: null }))
      .catch((error) => live && setState({ data: null, error }));
    return () => {
      live = false;
    };
  }, [path]);
  return state;
};

const Contents = () => {
  const [index, setIndex] = useState(null);
  const parts = useJson("data/cfr/parts.json");
  useEffect(() => {
    import("../data-file/cfr/sections-index.json").then((m) => setIndex(m.default));
  }, []);
  const [jump, setJump] = useState("");
  const navigate = useNavigate();
  const byPart = useMemo(() => {
    const m = {};
    (index || []).forEach((s) => (m[s.part] ||= []).push(s));
    return m;
  }, [index]);
  const go = (e) => {
    e.preventDefault();
    const ref = splitCfrRefs(`§ ${jump.replace(/^\s*(§+|49\s*CFR)\s*/i, "")}`).find((p) => p.section);
    if (ref) navigate(cfrHref(ref.section, ref.path));
  };
  return (
    <>
      <form className="icao-search" onSubmit={go}>
        <label className="decl-field">
          <span>Go to a section</span>
          <input value={jump} onChange={(e) => setJump(e.target.value)} placeholder="e.g. 173.202, § 172.101(c)(11), 49 CFR 175.75" aria-label="Go to a section" />
        </label>
        <button type="submit" className="decl-primary">
          Open
        </button>
      </form>
      {parts.error && <p className="note">{parts.error.message}</p>}
      {(parts.data || []).map((p) => (
        <details key={p.part} className="cfr-part">
          <summary>
            <strong>Part {p.part}</strong> — {p.title.replace(/^PART \d+—/i, "")} <small>({p.sections} sections)</small>
          </summary>
          <ul>
            {(byPart[p.part] || []).map((s) => (
              <li key={s.number} className={s.reserved ? "cfr-reserved" : undefined}>
                <Link to={cfrHref(s.number)}>{s.kind === "appendix" ? s.number : `§ ${s.number}`}</Link> {s.kind === "appendix" ? "" : s.title}
              </li>
            ))}
          </ul>
        </details>
      ))}
    </>
  );
};

const Snippet = ({ text }) => (
  <span className="icao-snippet">
    {String(text || "")
      .split(/(\[\[.*?\]\])/)
      .map((p, i) => (p.startsWith("[[") ? <mark key={i}>{p.slice(2, -2)}</mark> : p))}
  </span>
);

const Search = ({ embedded }) => {
  const [params, setParams] = useSearchParams();
  const q = params.get("cq") || "";
  const part = params.get("part") || "";
  const page = Number(params.get("cpage")) || 1;
  const [text, setText] = useState(q);
  const [db, setDb] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (!q || db) return;
    let live = true;
    loadCfrDb()
      .then((d) => live && setDb(d))
      .catch((e) => live && setError(e));
    return () => {
      live = false;
    };
  }, [q, db]);
  const result = useMemo(() => (db && q ? searchCfr(db, q, { limit: PAGE, offset: (page - 1) * PAGE, part }) : null), [db, q, page, part]);
  const set = (changes) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    setParams(next, { replace: true });
  };
  const pages = result ? Math.ceil(result.total / PAGE) : 0;
  return (
    <>
      <form
        className="icao-search"
        onSubmit={(e) => {
          e.preventDefault();
          set({ cq: text.trim(), cpage: "" });
        }}
      >
        <label className="decl-field">
          <span>Search the regulatory text</span>
          <input title={searchTitle(CFR_SCOPES)} type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. lithium battery state of charge, overpack, absorbent" aria-label="Search the regulatory text" />
        </label>
        <label className="decl-field">
          <span>Part</span>
          <select value={part} onChange={(e) => set({ part: e.target.value, cpage: "" })} aria-label="Part">
            <option value="">All parts</option>
            {["105", "106", "107", "109", "110", "171", "172", "173", "174", "175", "176", "177", "178", "179", "180"].map((p) => (
              <option key={p} value={p}>
                Part {p}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="decl-primary">
          Search
        </button>
      </form>
      <SearchTips scopes={CFR_SCOPES} />
      <p className="q-disclaimer">The first search downloads the full 49 CFR database (about 24 MB); later searches are instant.</p>
      {error && <p className="note">{error.message}</p>}
      {q && !db && !error && <p className="status">Loading the 49 CFR database…</p>}
      {result && (
        <>
          <p className="status">
            {result.total} paragraph{result.total === 1 ? "" : "s"} match “{q}”{part && ` in Part ${part}`}.
          </p>
          <ol className="icao-results" start={(page - 1) * PAGE + 1}>
            {result.rows.map((r, i) => (
              <li key={i}>
                <Link to={cfrHref(r.section, r.path)}>
                  § {r.section}
                  {r.path}
                </Link>{" "}
                <small>{r.title}</small>
                <div>
                  <Snippet text={r.snippet} />
                </div>
              </li>
            ))}
          </ol>
          {pages > 1 && (
            <div className="icao-pager">
              <button type="button" disabled={page <= 1} onClick={() => set({ cpage: String(page - 1) })}>
                Previous
              </button>
              <span>
                Page {page} of {pages}
              </span>
              <button type="button" disabled={page >= pages} onClick={() => set({ cpage: String(page + 1) })}>
                Next
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
};

const Rules = () => {
  const { data, error } = useJson("data/cfr/rules.json");
  const [q, setQ] = useState("");
  const m = compileQuery(q, RULE_SCOPES);
  const rows = (data || []).filter((r) => !m || m.test(ruleFields(r)));
  return (
    <>
      <p>
        PHMSA final rules in the Federal Register that amend Parts 105–110 and 171–180 (Federal Register API). They're the source of amendments, not regulatory text: the
        sections above are the text in force on the eCFR date.
      </p>
      <input title={searchTitle(RULE_SCOPES)} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by title, docket (HM-215), number or part" aria-label="Filter rulemakings" />
      <SearchTips scopes={RULE_SCOPES} />
      {error && <p className="note">{error.message}</p>}
      <table className="data-table">
        <thead>
          <tr>
            <th>Published</th>
            <th>Effective</th>
            <th>Rule</th>
            <th>Parts</th>
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, 300).map((r) => (
            <tr key={r.number}>
              <td>{r.published}</td>
              <td>{r.effective || "—"}</td>
              <td>
                <a href={r.url} target="_blank" rel="noreferrer">
                  {r.title}
                </a>
                <br />
                <small>
                  FR Doc. {r.number}
                  {r.dockets.length ? ` · ${r.dockets.join("; ")}` : ""}
                </small>
              </td>
              <td>{r.parts.join(", ")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
};

const Status = () => {
  const { data, error } = useJson("data/cfr/validation.json");
  if (error) return <p className="note">{error.message}</p>;
  if (!data) return <p className="status">Loading…</p>;
  return (
    <>
      <p>
        Data from the eCFR as of <strong>{data.asOf}</strong>, retrieved {data.retrieved}. Automated checks: <strong>{data.status}</strong>. These checks test that the data was
        extracted completely and consistently; they are not a legal review, and HazRef doesn't approve shipments.
      </p>
      <ul className="cfr-checks">
        {data.checks.map((c) => (
          <li key={c.check} className={`cfr-check-${c.status}`}>
            <strong>{c.status === "pass" ? "Passed" : c.status === "warn" ? "Warning" : "Failed"}:</strong> {c.check}
            {c.detail && c.status !== "pass" && <div className="q-disclaimer">{c.detail}</div>}
          </li>
        ))}
      </ul>
    </>
  );
};
