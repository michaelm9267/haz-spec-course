import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Modal from "./Modal";
import { REGULATION_NAMES, tcnOf } from "../utils/declarationXml";
import { SAVED_EVENT, deleteSaved, listSaved, saveDeclaration, savedSummary } from "../utils/savedDeclarations";
import { SYNCED_EVENT, useAccount } from "../utils/account";
import { shareSaved, unshareSaved } from "../utils/sharedDeclarations";

/** Which saved declarations this account shares (by saved id), and share/unshare. */
function useSharing() {
  const account = useAccount();
  const { username, request, setPublic, refreshProfile } = account;
  const [shared, setShared] = useState(() => new Set());
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (!username) return undefined;
    let live = true;
    request("/shared/mine")
      .then((r) => live && setShared(new Set(r.shared.map((x) => x.sourceId))))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [username, request]);

  const toggle = async (entry) => {
    setError("");
    setBusy(entry.id);
    try {
      if (shared.has(entry.id)) {
        await unshareSaved(request, entry);
        setShared((s) => new Set([...s].filter((id) => id !== entry.id)));
      } else {
        if (!account.profile?.public) {
          const ok = window.confirm(
            "Your account is private. Make it public so other signed-in HazRef users can find and copy the declarations you share? (Only the ones you share; everything else stays private.)"
          );
          if (!ok) return;
          await setPublic(true);
        }
        await shareSaved(request, entry);
        setShared((s) => new Set([...s, entry.id]));
      }
      refreshProfile();
    } catch (e) {
      setError(e.message || "Couldn't change sharing.");
    } finally {
      setBusy("");
    }
  };
  /** Keeps a shared copy current after the saved one changes. */
  const update = (entry) => shared.has(entry.id) && shareSaved(request, entry).catch((e) => setError(`Saved, but the shared copy wasn't updated: ${e.message}`));
  return { on: Boolean(username), shared, busy, error, toggle, update };
}

/** The saved list, kept current when it changes here, in another tab or by a sync. */
export function useSavedDeclarations() {
  const [list, setList] = useState(listSaved);
  useEffect(() => {
    const refresh = () => setList(listSaved());
    const onStorage = (e) => (!e.key || e.key.startsWith("hazref.saved.")) && refresh();
    window.addEventListener(SAVED_EVENT, refresh);
    window.addEventListener(SYNCED_EVENT, refresh);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(SAVED_EVENT, refresh);
      window.removeEventListener(SYNCED_EVENT, refresh);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  return list;
}

const when = (t) => new Date(t).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

/**
 * "My declarations": save the current form under a name, and open or delete saved ones.
 * onOpen(entry) loads one into the form (the page asks before replacing work).
 */
const SavedDeclarations = ({ regKey, decl, onOpen, onClose }) => {
  const list = useSavedDeclarations();
  const account = useAccount();
  const sharing = useSharing();
  // a name to start from: the TCN, else the consignee's first line
  const suggested = tcnOf(decl, regKey) || String(decl.consignee || "").split("\n")[0].trim();
  const [name, setName] = useState(suggested.slice(0, 120));
  const [message, setMessage] = useState("");
  const empty = decl.lines.length === 0 && !String(decl.consignee || "").trim();

  const save = (e) => {
    e.preventDefault();
    const n = name.trim() || "Untitled declaration";
    const same = list.find((d) => d.reg === regKey && d.name.toLowerCase() === n.toLowerCase());
    if (same && !window.confirm(`Replace the saved “${same.name}”?`)) return;
    const entry = saveDeclaration({ id: same?.id, name: n, reg: regKey, decl: JSON.parse(JSON.stringify(decl)) });
    sharing.update(entry);
    setMessage(`Saved “${n}”.${sharing.shared.has(entry.id) ? " The shared copy was updated too." : ""}`);
  };
  const remove = async (d) => {
    if (!window.confirm(`Delete “${d.name}”?${account.username ? " It's deleted from your account and other devices too." : ""}`)) return;
    if (sharing.shared.has(d.id)) await sharing.toggle(d);
    deleteSaved(d.id);
  };

  return (
    <Modal title="My declarations" onClose={onClose} className="saved-modal">
      <form className="saved-save" onSubmit={save}>
        <label className="account-field">
          <span>Save this {REGULATION_NAMES[regKey]} form as</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. TCN or mission name" maxLength={120} />
        </label>
        <button type="submit" className="btn-primary" disabled={empty} title={empty ? "Add a material or consignee first" : undefined}>
          Save
        </button>
      </form>
      <p className="share-status" role="status">
        {message}
      </p>
      {list.length === 0 ? (
        <p className="settings-empty">No saved declarations yet. Save forms you reuse (regular shipments, mission loads) to open them again any time.</p>
      ) : (
        <ul className="saved-list">
          {list.map((d) => (
            <li key={d.id}>
              <div className="saved-info">
                <strong>{d.name}</strong>
                <small>
                  {REGULATION_NAMES[d.reg] || d.reg} · {savedSummary(d)} · {when(d.savedAt)}
                  {sharing.shared.has(d.id) && <span className="shared-badge"> · Shared</span>}
                </small>
              </div>
              <div className="settings-buttons">
                {sharing.on && (
                  <button
                    type="button"
                    className="btn-secondary btn-small"
                    onClick={() => sharing.toggle(d)}
                    disabled={sharing.busy === d.id}
                    aria-pressed={sharing.shared.has(d.id)}
                    aria-label={`${sharing.shared.has(d.id) ? "Stop sharing" : "Share"} ${d.name}`}
                    title={sharing.shared.has(d.id) ? "Shared with other HazRef users. Select to stop sharing." : "Let other signed-in HazRef users find and copy it"}
                  >
                    {sharing.busy === d.id ? "…" : sharing.shared.has(d.id) ? "Unshare" : "Share"}
                  </button>
                )}
                <button type="button" className="btn-secondary btn-small" onClick={() => onOpen(d)} aria-label={`Open ${d.name}`}>
                  Open
                </button>
                <button type="button" className="btn-secondary btn-small" onClick={() => remove(d)} aria-label={`Delete ${d.name}`}>
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {sharing.error && (
        <p className="account-error" role="alert">
          {sharing.error}
        </p>
      )}
      <p className="saved-where">
        {account.enabled && !account.username ? (
          <>
            Saved in this browser. <Link to="/settings">Sign in</Link> to have them on all your devices.
          </>
        ) : account.username ? (
          <>
            Synced to your account ({account.username}). <strong>Share</strong> lets other signed-in users find and copy one (without the signer's name); everything else stays
            private. <Link to="/shared">Browse shared declarations</Link>
          </>
        ) : (
          <>Saved in this browser.</>
        )}
      </p>
    </Modal>
  );
};

export default SavedDeclarations;
