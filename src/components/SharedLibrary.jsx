import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAccount } from "../utils/account";
import { REGULATION_NAMES } from "../utils/declarationXml";
import { saveDeclaration } from "../utils/savedDeclarations";
import { AccountDialog } from "./AccountPanel";

const when = (t) => new Date(t).toLocaleDateString(undefined, { dateStyle: "medium" });

/**
 * Search the declarations other users share. `admin` adds a Remove button to each (for the
 * Admin page); everyone else gets Save a copy / Open in form.
 */
export const SharedSearch = ({ admin = false }) => {
  const { request, username } = useAccount();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [reg, setReg] = useState("");
  const [results, setResults] = useState(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [open, setOpen] = useState(null); // id → full entry
  const [details, setDetails] = useState({});

  const search = useCallback(
    async (offset = 0) => {
      setError("");
      try {
        const params = new URLSearchParams({ q, reg, offset: String(offset) });
        const r = await request(`/shared?${params}`);
        setResults((cur) => (offset ? [...(cur || []), ...r.results] : r.results));
        setMore(r.more);
      } catch (e) {
        setError(e.message || "Couldn't search.");
      }
    },
    [q, reg, request]
  );

  // search as you type (after a short pause)
  useEffect(() => {
    const t = setTimeout(() => search(0), 300);
    return () => clearTimeout(t);
  }, [search]);

  const full = async (entry) => {
    if (details[entry.id]) return details[entry.id];
    const d = await request(`/shared/one?id=${encodeURIComponent(entry.id)}`);
    setDetails((x) => ({ ...x, [entry.id]: d }));
    return d;
  };
  const act = (fn) => async (entry) => {
    setError("");
    setMessage("");
    try {
      await fn(entry);
    } catch (e) {
      setError(e.message || "That didn't work.");
    }
  };
  const copy = async (entry) => {
    const d = await full(entry);
    const name = d.username === username ? d.name : `${d.name} (from ${d.username})`;
    return saveDeclaration({ name: name.slice(0, 120), reg: d.reg, decl: d.decl });
  };
  const preview = act(async (entry) => {
    if (open === entry.id) return setOpen(null);
    await full(entry);
    setOpen(entry.id);
  });
  const saveCopy = act(async (entry) => {
    const saved = await copy(entry);
    setMessage(`Saved “${saved.name}” to My declarations.`);
  });
  const openInForm = act(async (entry) => {
    const saved = await copy(entry);
    navigate(`/declaration?open=${encodeURIComponent(saved.id)}`);
  });
  const remove = act(async (entry) => {
    if (!window.confirm(`Remove “${entry.name}” by ${entry.username} from Shared declarations? It stays in their own account.`)) return;
    await request("/admin/shared", { method: "DELETE", body: { id: entry.id } });
    setResults((r) => r.filter((x) => x.id !== entry.id));
  });

  return (
    <div className="shared-search">
      <form className="shared-filters" role="search" onSubmit={(e) => e.preventDefault()}>
        <label className="account-field shared-q">
          <span>Search</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="UN number, material, name, station, username…" />
        </label>
        <label className="account-field">
          <span>Regulation</span>
          <select value={reg} onChange={(e) => setReg(e.target.value)}>
            <option value="">All</option>
            {Object.entries(REGULATION_NAMES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
      </form>
      {error && (
        <p className="account-error" role="alert">
          {error}
        </p>
      )}
      <p className="share-status" role="status">
        {message && (
          <>
            {message} <Link to="/declaration">Go to Shipper's Dec</Link>
          </>
        )}
      </p>
      {results === null ? (
        <p className="settings-empty">Searching…</p>
      ) : results.length === 0 ? (
        <p className="settings-empty">{q || reg ? "Nothing shared matches that." : "Nothing has been shared yet."}</p>
      ) : (
        <ul className="saved-list shared-list">
          {results.map((d) => (
            <li key={d.id}>
              <div className="saved-info">
                <strong>{d.name}</strong>
                <small>
                  {REGULATION_NAMES[d.reg] || d.reg} · {d.lines} material{d.lines === 1 ? "" : "s"} · by {d.username} · {when(d.updatedAt)}
                </small>
                {d.materials.length > 0 && (
                  <small className="shared-materials">
                    {d.materials.slice(0, 3).join(" · ")}
                    {d.materials.length > 3 && ` · +${d.materials.length - 3} more`}
                  </small>
                )}
                {open === d.id && details[d.id] && <SharedDetail entry={details[d.id]} />}
              </div>
              <div className="settings-buttons">
                <button type="button" className="btn-secondary btn-small" onClick={() => preview(d)} aria-expanded={open === d.id} aria-label={`Details of ${d.name}`}>
                  {open === d.id ? "Hide" : "Details"}
                </button>
                {admin ? (
                  <button type="button" className="btn-danger btn-small" onClick={() => remove(d)} aria-label={`Remove ${d.name}`}>
                    Remove
                  </button>
                ) : (
                  <>
                    <button type="button" className="btn-secondary btn-small" onClick={() => saveCopy(d)} aria-label={`Save a copy of ${d.name}`}>
                      Save a copy
                    </button>
                    <button type="button" className="btn-primary btn-small" onClick={() => openInForm(d)} aria-label={`Open ${d.name} in the form`}>
                      Open in form
                    </button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {more && (
        <button type="button" className="btn-secondary" onClick={() => search(results.length)}>
          Show more
        </button>
      )}
    </div>
  );
};

const firstLine = (t) => String(t || "").split("\n")[0].trim();

/** What's in a shared declaration, without opening it. */
const SharedDetail = ({ entry }) => {
  const d = entry.decl;
  const rows = [
    ["From", firstLine(d.shipper)],
    ["To", firstLine(d.consignee)],
    ["Destination", d.destination],
    ["TCN", d.tcn || d.reference],
  ].filter(([, v]) => v);
  return (
    <div className="shared-detail">
      {rows.length > 0 && (
        <dl>
          {rows.map(([k, v]) => (
            <React.Fragment key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </React.Fragment>
          ))}
        </dl>
      )}
      {entry.materials.length > 0 && (
        <ol>
          {entry.materials.map((m, i) => (
            <li key={i}>{m}</li>
          ))}
        </ol>
      )}
    </div>
  );
};

/** /shared: declarations other HazRef users chose to share. */
const SharedLibrary = () => {
  const account = useAccount();
  const [dialog, setDialog] = useState(null);
  return (
    <div className="settings-page shared-page">
      <h1>Shared declarations</h1>
      <p className="calc-intro">
        Shipper's Declarations other HazRef users chose to share. Find one like your shipment, save a copy, and edit it into your own. Always check a copy against the
        regulation before you sign it.
      </p>
      {!account.enabled ? (
        <p className="settings-empty">Shared declarations need accounts, which aren't set up on this copy of HazRef.</p>
      ) : !account.username ? (
        <section className="calc-card settings-card">
          <p>Sign in to search declarations other users share, and to share your own.</p>
          <div className="settings-buttons">
            <button type="button" className="btn-primary" onClick={() => setDialog("signup")}>
              Create account
            </button>
            <button type="button" className="btn-secondary" onClick={() => setDialog("signin")}>
              Sign in
            </button>
          </div>
          {dialog && <AccountDialog mode={dialog} onClose={() => setDialog(null)} />}
        </section>
      ) : (
        <>
          <p className="note">
            {account.profile?.public ? (
              <>
                Your account is <strong>public</strong>: declarations you share appear here. Share or stop sharing them in <strong>My declarations</strong> on the{" "}
                <Link to="/declaration">Shipper's Dec</Link> page.
              </>
            ) : (
              <>
                Your account is <strong>private</strong>: nothing of yours is listed here. To share a declaration, use <strong>Share</strong> in My declarations on the{" "}
                <Link to="/declaration">Shipper's Dec</Link> page.
              </>
            )}
          </p>
          <SharedSearch />
        </>
      )}
    </div>
  );
};

export default SharedLibrary;
