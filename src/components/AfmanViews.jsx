import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { CfrText } from "./CfrViews";
import { afmanHref, containerFor } from "../utils/afmanRefs";
import { fetchAfmanIndex, fetchContainer, loadAfmanDb, searchAfman } from "../utils/afmandb";
import { assetUrl } from "../utils/hazard";
import afmanMeta from "../data-file/afman/meta.json";
import "../Styles/cfr.css";
import "../Styles/afman.css";

// AFMAN 24-604 library: the whole publication by chapter/attachment, with paragraph pages
// (#/afman24604/A14.3.5), tables, figures, glossary, search and data quality. Built from the
// PDF by scripts/afman/build_afman.py; every record shows where it came from.

const STATUS = {
  extracted: "Extracted",
  structurally_validated: "Structurally validated",
  source_verified: "Source verified",
  manually_reviewed: "Manually reviewed",
  ambiguous: "Ambiguous",
  missing: "Missing",
  superseded: "Superseded",
};
const pdfLink = (page) => `${afmanMeta.sourceUrl}#page=${page}`;

export const AfmanDataStatus = () => (
  <span className="cfr-status">
    AFMAN 24-604, {afmanMeta.edition}
    {afmanMeta.change && `, incorporating ${afmanMeta.change}`} · source SHA-256 {String(afmanMeta.sha256).slice(0, 12)}… · automated checks:{" "}
    <Link to="/afman24604?tab=quality">{afmanMeta.validation}</Link> ({afmanMeta.checks})
  </span>
);

const useAsync = (fn, deps) => {
  const [state, setState] = useState({ data: null, error: null });
  useEffect(() => {
    let live = true;
    setState({ data: null, error: null });
    fn()
      .then((data) => live && setState({ data, error: null }))
      .catch((error) => live && setState({ data: null, error }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
};

/** "table-A17.1" / "A14.3.5" / "attachment-14" → what to show and highlight. */
const parseRef = (ref) => {
  const s = decodeURIComponent(ref || "");
  let m = /^(table|figure)-(A?\d{1,2}\.\d{1,2})$/i.exec(s);
  if (m) return { kind: m[1].toLowerCase(), number: m[2].toUpperCase(), container: containerFor(m[2]) };
  m = /^(attachment|chapter)-(\d{1,2})$/i.exec(s);
  if (m) return { kind: "container", container: `${m[1].toLowerCase()}-${Number(m[2])}` };
  if (s === "front") return { kind: "container", container: "front" };
  const n = s.replace(/\.$/, "");
  return { kind: "paragraph", number: n, container: containerFor(n) };
};

const Badge = ({ status }) => <span className={`afman-badge afman-badge-${status}`}>{STATUS[status] || status}</span>;

const Paragraph = ({ n, target, collapsed, toggle, hasChildren }) => {
  const hit = target && n.number === target;
  return (
    <div id={`p-${n.number}`} className={`afman-para level-${Math.min(n.level, 6)}${hit ? " cfr-hit" : ""}`} style={{ marginLeft: `${Math.max(0, n.level - 1) * 1.1}rem` }}>
      <p>
        {hasChildren && (
          <button type="button" className="afman-toggle" aria-expanded={!collapsed} aria-label={`${collapsed ? "Expand" : "Collapse"} ${n.number}`} onClick={() => toggle(n.number)}>
            {collapsed ? "▸" : "▾"}
          </button>
        )}
        <Link className="afman-num" to={afmanHref("paragraph", n.number)}>
          {n.number}.
        </Link>{" "}
        {n.title && <strong>{n.title}. </strong>}
        <span className="pre-line">
          <CfrText text={n.title && n.text.startsWith(n.title) ? n.text.slice(n.title.length).replace(/^\.\s*/, "") : n.text} />
        </span>
        {n.tiers?.length > 0 && <span className="afman-tier" title="Tiered waiver authority (DAFI 33-360)"> (T-{n.tiers.join(", T-")})</span>}
      </p>
      {hit && (
        <div className="afman-meta">
          PDF page {n.page}
          {n.printed ? ` (printed page ${n.printed})` : ""} · <a href={pdfLink(n.page)} target="_blank" rel="noreferrer">open the official PDF ↗</a> · <Badge status={n.status} />
          {n.citedBy?.length > 0 && (
            <div>
              Cited by:{" "}
              {n.citedBy.map((c) => (
                <Link key={c} className="cfr-ref" to={afmanHref("paragraph", c)}>
                  {c}
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const TableBlock = ({ n, target }) => (
  <figure id={`table-${n.number}`} className={`cfr-table afman-table${target === n.number ? " cfr-hit" : ""}`}>
    <figcaption>
      <Link to={afmanHref("table", n.number)}>Table {n.number}.</Link> {n.title}{" "}
      <small>
        (PDF p. {n.pages[0]}
        {n.pages.length > 1 ? `–${n.pages[n.pages.length - 1]}` : ""})
      </small>
    </figcaption>
    {["A4.1", "A4.2", "A4.3"].includes(n.number) ? (
      <p className="note">
        This table is in the AFMAN tab:{" "}
        <Link to={n.number === "A4.1" ? "/afman" : n.number === "A4.2" ? "/afman?tab=provisions" : "/afman?tab=substances"}>
          {n.number === "A4.1" ? "Item Table (A4.1)" : n.number === "A4.2" ? "Special Provisions (A4.2)" : "Hazardous Substances (A4.3)"}
        </Link>
        .
      </p>
    ) : n.rows.length ? (
      n.rows.map((blk, b) => (
        <div key={b} className="cfr-table-scroll">
          <table>
            <tbody>
              {blk.rows
                .map((r) => r.filter((c, i) => c !== "" || r.slice(0, i).every((x) => x === "")))
                .filter((r) => r.some((c) => c))
                .map((r, i) => (
                  <tr key={i}>
                    {r.map((c, j) => (
                      <td key={j} className="pre-line">
                        <CfrText text={c} />
                      </td>
                    ))}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      ))
    ) : (
      <pre className="afman-table-text">{n.text}</pre>
    )}
    <p className="q-disclaimer">
      {n.method === "ruled_table" ? "Cells read from the table's ruling." : n.method === "existing_parser" ? "" : "Kept as text lines (no ruled cells in the PDF)."} Check the
      table in the <a href={pdfLink(n.pages[0])} target="_blank" rel="noreferrer">official PDF</a>.
    </p>
  </figure>
);

const FigureBlock = ({ n, target }) => (
  <figure id={`figure-${n.number}`} className={`afman-figure${target === n.number ? " cfr-hit" : ""}`}>
    <figcaption>
      <Link to={afmanHref("figure", n.number)}>Figure {n.number}.</Link> {n.title}
    </figcaption>
    {n.images.map((img) => (
      <img key={img.file} src={assetUrl(img.file)} alt={`Figure ${n.number}: ${n.title} (AFMAN 24-604, PDF page ${img.page})`} loading="lazy" />
    ))}
    <p className="q-disclaimer">
      Image of PDF page {n.pages.join(", ")} (<a href={pdfLink(n.pages[0])} target="_blank" rel="noreferrer">official PDF</a>).
    </p>
  </figure>
);

// ---------- one chapter/attachment, at a paragraph, table or figure ----------
export const AfmanDoc = () => {
  const { ref } = useParams();
  const navigate = useNavigate();
  const target = parseRef(ref);
  const { data: doc, error } = useAsync(() => (target.container ? fetchContainer(target.container) : Promise.reject(new Error("unknown"))), [target.container]);
  const [collapsed, setCollapsed] = useState(() => new Set());
  const toggle = (n) =>
    setCollapsed((s) => {
      const next = new Set(s);
      next.has(n) ? next.delete(n) : next.add(n);
      return next;
    });

  const nodes = useMemo(() => doc?.nodes || [], [doc]);
  const parents = useMemo(() => new Set(nodes.filter((n) => n.type === "para" && n.parent).map((n) => n.parent)), [nodes]);
  const hereKey = target.kind === "paragraph" ? target.number : target.number;
  useEffect(() => {
    if (!doc) return;
    const id = target.kind === "table" ? `table-${target.number}` : target.kind === "figure" ? `figure-${target.number}` : target.kind === "paragraph" ? `p-${target.number}` : null;
    if (id) document.getElementById(id)?.scrollIntoView?.({ block: "start" });
  }, [doc, target.kind, target.number]);

  if (error || !target.container)
    return (
      <article className="hazard-info cfr-page">
        <button className="back-button" onClick={() => navigate(-1)}>
          ← Back
        </button>
        <p className="note">
          “{decodeURIComponent(ref || "")}” isn't a chapter, attachment, paragraph, table or figure of AFMAN 24-604 that HazRef can open. <Link to="/afman24604">Open the library</Link>.
        </p>
      </article>
    );
  if (!doc) return <p className="status">Loading AFMAN 24-604…</p>;

  const found = target.kind === "container" || nodes.some((n) => n.number === target.number && (target.kind === "paragraph" ? n.type === "para" : n.type === target.kind));
  // breadcrumbs: the paragraph's ancestors
  const crumbs = [];
  if (target.kind === "paragraph") {
    let p = nodes.find((n) => n.type === "para" && n.number === target.number);
    while (p) {
      crumbs.unshift(p);
      const parent = p.parent;
      p = parent ? nodes.find((n) => n.type === "para" && n.number === parent) : null;
    }
  }
  const hidden = (n) => {
    let p = n.parent;
    while (p) {
      if (collapsed.has(p)) return true;
      const parent = p;
      const up = nodes.find((x) => x.type === "para" && x.number === parent);
      p = up?.parent;
    }
    return false;
  };
  const label = doc.kind === "front" ? "Front matter" : `${doc.kind === "chapter" ? "Chapter" : "Attachment"} ${doc.number}`;

  return (
    <article className="hazard-info cfr-page afman-doc">
      <div className="hazard-topbar">
        <button className="back-button" onClick={() => navigate(-1)}>
          ← Back
        </button>
        <nav className="afman-crumbs" aria-label="Breadcrumbs">
          <Link to="/afman24604">AFMAN 24-604</Link> › <Link to={afmanHref(doc.kind, doc.number)}>{label}</Link>
          {crumbs.map((c) => (
            <React.Fragment key={c.number}>
              {" › "}
              <Link to={afmanHref("paragraph", c.number)}>{c.number}</Link>
            </React.Fragment>
          ))}
        </nav>
      </div>
      <header className="hazard-title">
        <h1>
          {label}: {doc.title}
        </h1>
        <div className="cfr-meta">
          <AfmanDataStatus /> · starts on PDF page {doc.page} · <a href={pdfLink(doc.page)} target="_blank" rel="noreferrer">official PDF ↗</a>
        </div>
      </header>
      {!found && <p className="note">{target.kind === "paragraph" ? "Paragraph" : target.kind === "table" ? "Table" : "Figure"} {target.number} wasn't found in {label}. It may be numbered differently in the source; showing the whole {label.toLowerCase()}.</p>}
      <div className="cfr-body">
        {nodes.map((n, i) => {
          if (n.type === "para") return hidden(n) ? null : <Paragraph key={i} n={n} target={hereKey} collapsed={collapsed.has(n.number)} toggle={toggle} hasChildren={parents.has(n.number)} />;
          if (n.type === "table") return <TableBlock key={i} n={n} target={hereKey} />;
          if (n.type === "figure") return <FigureBlock key={i} n={n} target={hereKey} />;
          if (n.type === "definition" || n.type === "acronym")
            return (
              <p key={i} className="afman-def" id={`term-${n.term}`}>
                <strong>{n.term}</strong>—<CfrText text={n.text} />
              </p>
            );
          if (n.type === "heading") return <h2 key={i}>{n.title}</h2>;
          return n.text ? (
            <p key={i} className="pre-line">
              <CfrText text={n.text} />
            </p>
          ) : null;
        })}
      </div>
    </article>
  );
};

// ---------- library ----------
const TABS = { contents: "Contents", search: "Search", glossary: "Glossary", figures: "Figures", quality: "Data quality" };

export const AfmanLibrary = ({ embedded = false }) => {
  const [params, setParams] = useSearchParams();
  const key = embedded ? "ltab" : "tab";
  const tab = TABS[params.get(key)] ? params.get(key) : "contents";
  const setTab = (t) => {
    const next = new URLSearchParams(params);
    next.set(key, t);
    if (embedded) next.set("tab", "library");
    setParams(next, { replace: true });
  };
  const { data: index, error } = useAsync(fetchAfmanIndex, []);
  return (
    <section className="cfr-library">
      {!embedded && <h1>AFMAN 24-604 library</h1>}
      <p className="compat-intro">
        The full publication — every chapter, attachment, paragraph, table and figure — searchable and cross-linked, with the PDF page for each. <AfmanDataStatus />
      </p>
      <div className="tabs" role="tablist" aria-label="AFMAN 24-604 library">
        {Object.entries(TABS).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={k === tab} className={`tab${k === tab ? " active" : ""}`} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </div>
      {error && <p className="note">{error.message}</p>}
      {!index && !error && <p className="status">Loading…</p>}
      {index && tab === "contents" && <Contents index={index} />}
      {tab === "search" && <Search />}
      {index && tab === "glossary" && <Glossary index={index} />}
      {index && tab === "figures" && <Figures index={index} />}
      {index && tab === "quality" && <Quality index={index} />}
    </section>
  );
};

const Contents = ({ index }) => {
  const [jump, setJump] = useState("");
  const navigate = useNavigate();
  const go = (e) => {
    e.preventDefault();
    const s = jump.trim().replace(/^(AFMAN 24-604,?|paragraph|para\.?)\s*/i, "");
    const tf = /^(table|figure)\s*(A?\d{1,2}\.\d{1,2})/i.exec(s);
    const att = /^(attachment|chapter)\s*(\d{1,2})/i.exec(s);
    if (tf) navigate(afmanHref(tf[1].toLowerCase(), tf[2].toUpperCase()));
    else if (att) navigate(afmanHref(att[1].toLowerCase(), att[2]));
    else if (/^(A\d{1,2}\.)?\d/.test(s)) navigate(afmanHref("paragraph", s.replace(/\.$/, "").toUpperCase()));
  };
  return (
    <>
      <form className="icao-search" onSubmit={go}>
        <label className="decl-field">
          <span>Go to</span>
          <input value={jump} onChange={(e) => setJump(e.target.value)} placeholder="A3.3.2.7, paragraph 2.4.1, Table A18.1, Figure A14.5, Attachment 21" aria-label="Go to a paragraph, table, figure or attachment" />
        </label>
        <button type="submit" className="decl-primary">
          Open
        </button>
      </form>
      <ul className="afman-contents">
        {index.containers.map((c) => (
          <li key={c.id}>
            <Link to={afmanHref(c.kind === "front" ? "container" : c.kind, c.kind === "front" ? "front" : c.number).replace("/container-front", "/front")}>
              {c.kind === "front" ? "Front matter" : `${c.kind === "chapter" ? "Chapter" : "Attachment"} ${c.number}`}
            </Link>{" "}
            — {c.title} <small>(PDF p. {c.page}{c.paragraphs ? `, ${c.paragraphs} paragraphs` : ""})</small>
          </li>
        ))}
      </ul>
      <details className="cfr-part">
        <summary>
          <strong>Tables</strong> ({index.tables.length})
        </summary>
        <ul>
          {index.tables.map((t) => (
            <li key={t.number}>
              <Link to={afmanHref("table", t.number)}>Table {t.number}</Link> {t.title}
            </li>
          ))}
        </ul>
      </details>
    </>
  );
};

const KIND_LABEL = { paragraph: "Paragraph", table: "Table", figure: "Figure", definition: "Definition", acronym: "Acronym", special_provision: "Special provision", item: "Table A4.1 entry", index: "Subject index", attachment: "Attachment", chapter: "Chapter" };
const resultHref = (r) => {
  if (r.kind === "paragraph" || r.kind === "table" || r.kind === "figure" || r.kind === "attachment" || r.kind === "chapter") return afmanHref(r.kind, r.ref);
  if (r.kind === "item") return `/afman/item/${r.ref}`;
  if (r.kind === "special_provision") return `/afman?tab=provisions&q=${encodeURIComponent(r.ref)}`;
  if (r.kind === "definition" || r.kind === "acronym") return `/afman24604?tab=glossary&g=${encodeURIComponent(r.ref)}`;
  return `/afman24604?tab=search&aq=${encodeURIComponent(r.title)}`;
};
const Snip = ({ text }) => (
  <span className="icao-snippet">
    {String(text || "")
      .split(/(\[\[.*?\]\])/)
      .map((p, i) => (p.startsWith("[[") ? <mark key={i}>{p.slice(2, -2)}</mark> : p))}
  </span>
);

const PAGE = 25;
const Search = () => {
  const [params, setParams] = useSearchParams();
  const q = params.get("aq") || "";
  const kind = params.get("kind") || "";
  const page = Number(params.get("apage")) || 1;
  const [text, setText] = useState(q);
  const [db, setDb] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (!q || db) return;
    let live = true;
    loadAfmanDb()
      .then((d) => live && setDb(d))
      .catch((e) => live && setError(e));
    return () => {
      live = false;
    };
  }, [q, db]);
  const result = useMemo(() => (db && q ? searchAfman(db, q, { limit: PAGE, offset: (page - 1) * PAGE, kind }) : null), [db, q, page, kind]);
  const set = (c) => {
    const next = new URLSearchParams(params);
    Object.entries(c).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    setParams(next, { replace: true });
  };
  const pages = result ? Math.ceil(result.total / PAGE) : 0;
  return (
    <>
      <form
        className="icao-search"
        onSubmit={(e) => {
          e.preventDefault();
          set({ aq: text.trim(), apage: "" });
        }}
      >
        <label className="decl-field">
          <span>Search AFMAN 24-604</span>
          <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Keyword, UN1090, A3.3.2.7, Table A19.2, P4, HMMWV, overpack…" aria-label="Search AFMAN 24-604" />
        </label>
        <label className="decl-field">
          <span>Only</span>
          <select value={kind} onChange={(e) => set({ kind: e.target.value, apage: "" })} aria-label="Only">
            <option value="">Everything</option>
            {Object.entries(KIND_LABEL)
              .filter(([k]) => !["attachment", "chapter"].includes(k))
              .map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
          </select>
        </label>
        <button type="submit" className="decl-primary">
          Search
        </button>
      </form>
      <p className="q-disclaimer">The first search downloads the AFMAN database (about 6 MB).</p>
      {error && <p className="note">{error.message}</p>}
      {q && !db && !error && <p className="status">Loading the AFMAN database…</p>}
      {result && (
        <>
          {result.direct.length > 0 && (
            <ul className="icao-direct">
              {result.direct.map((d) => (
                <li key={`${d.kind}-${d.ref}`}>
                  <Link to={resultHref(d)}>
                    {KIND_LABEL[d.kind]} {["paragraph", "table", "figure"].includes(d.kind) ? d.ref : ""} {d.title}
                  </Link>
                  {d.text && <div className="icao-snippet">{d.text}…</div>}
                </li>
              ))}
            </ul>
          )}
          <p className="status">
            {result.total} result{result.total === 1 ? "" : "s"} for “{q}”.
          </p>
          <ol className="icao-results" start={(page - 1) * PAGE + 1}>
            {result.rows.map((r, i) => (
              <li key={i}>
                <span className="afman-kind">{KIND_LABEL[r.kind]}</span>{" "}
                <Link to={resultHref(r)}>
                  {["paragraph", "table", "figure"].includes(r.kind) ? `${r.ref} ` : ""}
                  {r.title}
                </Link>
                <div>
                  <Snip text={r.snippet} />
                </div>
              </li>
            ))}
          </ol>
          {pages > 1 && (
            <div className="icao-pager">
              <button type="button" disabled={page <= 1} onClick={() => set({ apage: String(page - 1) })}>
                Previous
              </button>
              <span>
                Page {page} of {pages}
              </span>
              <button type="button" disabled={page >= pages} onClick={() => set({ apage: String(page + 1) })}>
                Next
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
};

const Glossary = ({ index }) => {
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get("g") || "");
  const f = q.toLowerCase();
  const defs = index.glossary.definitions.filter((d) => !f || d.term.toLowerCase().includes(f) || d.text.toLowerCase().includes(f));
  const acrs = index.glossary.acronyms.filter((d) => !f || d.term.toLowerCase().includes(f) || d.text.toLowerCase().includes(f));
  return (
    <>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter terms and acronyms" aria-label="Filter glossary" />
      <p className="q-disclaimer">Official definitions and acronyms from Attachment 1, word for word. HazRef adds no explanations here.</p>
      <h2>Terms ({defs.length})</h2>
      <dl className="afman-glossary">
        {defs.map((d) => (
          <React.Fragment key={d.term}>
            <dt id={`term-${d.term}`}>{d.term}</dt>
            <dd>
              <CfrText text={d.text} /> <small>(Attachment 1, PDF p. {d.page})</small>
            </dd>
          </React.Fragment>
        ))}
      </dl>
      <h2>Abbreviations and acronyms ({acrs.length})</h2>
      <dl className="afman-glossary">
        {acrs.map((d) => (
          <React.Fragment key={d.term}>
            <dt>{d.term}</dt>
            <dd>{d.text}</dd>
          </React.Fragment>
        ))}
      </dl>
    </>
  );
};

const Figures = ({ index }) => (
  <div className="afman-gallery">
    {index.figures.map((f) => (
      <figure key={f.number}>
        <Link to={afmanHref("figure", f.number)}>
          {f.images[0] && <img src={assetUrl(f.images[0].file)} alt={`Figure ${f.number}: ${f.title}`} loading="lazy" />}
          <figcaption>
            Figure {f.number}. {f.title}
          </figcaption>
        </Link>
      </figure>
    ))}
  </div>
);

const Quality = ({ index }) => (
  <>
    <p>
      Automated checks on the extraction: <strong>{index.validation.status}</strong>. These test completeness and consistency against the PDF's own structure (its
      bookmarks, numbering and tables); they are not a regulatory review. Records are “structurally validated” at most — none is marked source verified or manually reviewed
      until a person does so.
    </p>
    <ul className="cfr-checks">
      {index.validation.checks.map((c) => (
        <li key={c.check} className={`cfr-check-${c.status}`}>
          <strong>{c.status === "pass" ? "Passed" : c.status === "warn" ? "Warning" : "Failed"}:</strong> {c.check}
          {c.detail && c.status !== "pass" && <div className="q-disclaimer">{c.detail}</div>}
        </li>
      ))}
    </ul>
    <h2>Anomalies in the source or the extraction ({index.validation.anomalies.length})</h2>
    <ul>
      {index.validation.anomalies.map((a, i) => (
        <li key={i}>
          <strong>{a.kind.replace(/_/g, " ")}</strong>
          {a.ref && <> — <CfrText text={a.ref} /></>}
          {a.page && ` (PDF p. ${a.page})`}: {a.detail}
        </li>
      ))}
    </ul>
    <p className="q-disclaimer">
      Source file: {index.source.file}, {index.source.pdf_pages} pages, SHA-256 {index.source.sha256}. {index.source.retrieval}
    </p>
  </>
);
