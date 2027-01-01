import React, { useCallback, useEffect, useId, useState } from "react";
import { Link } from "react-router-dom";
import { useAccount } from "../utils/account";
import { formatBytes } from "../utils/settings";
import { SharedSearch } from "./SharedLibrary";

const when = (t) => (t ? new Date(t).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "—");
const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

/** Usage at a glance. */
const Overview = ({ stats }) => {
  if (!stats) return null;
  const tiles = [
    ["Accounts", stats.accounts],
    ["New this week", stats.newThisWeek],
    ["Synced this week", stats.activeThisWeek],
    ["Public accounts", stats.publicAccounts],
    ["Shared declarations", stats.shared],
    ["Open questions", stats.openQuestions],
    ["Forum questions", stats.forumPosts],
    ["Unanswered in forum", stats.forumUnanswered],
    ["Stored (encrypted)", formatBytes(stats.storedBytes)],
  ];
  return (
    <>
      <dl className="admin-stats">
        {tiles.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {!stats.emailOn && (
        <p className="note">Help email isn't set up, so questions only appear here. Run scripts/accounts/admin-setup.sh to have them emailed to you.</p>
      )}
    </>
  );
};

/** One question, with a reply box. */
const Question = ({ m, onChange }) => {
  const { request } = useAccount();
  const id = useId();
  const [reply, setReply] = useState(m.reply);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [pub, setPub] = useState({ title: m.message.split("\n")[0].slice(0, 150), question: m.message, answer: m.reply });
  const [published, setPublished] = useState(null);
  const publish = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await request("/admin/help/publish", { method: "POST", body: { id: m.id, ...pub } });
      setPublished(r.postId);
      setPublishing(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  const update = async (body, method = "POST") => {
    setBusy(true);
    setError("");
    try {
      await request("/admin/help", { method, body: { id: m.id, ...body } });
      onChange();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className={`admin-question admin-question-${m.status}`}>
      <p className="help-q">{m.message}</p>
      <small>
        {when(m.createdAt)} · {m.username ? `from ${m.username}` : "not signed in"}
        {m.contact && (
          <>
            {" · "}
            {isEmail(m.contact) ? <a href={`mailto:${m.contact}?subject=${encodeURIComponent("Your HazRef question")}`}>{m.contact}</a> : m.contact}
          </>
        )}
        {m.emailed && " · emailed"}
        {m.page && (
          <>
            {" · "}
            <a href={m.page} target="_blank" rel="noreferrer">
              page
            </a>
          </>
        )}
      </small>
      {m.username ? (
        <div className="account-field">
          <label htmlFor={`${id}-reply`}>Reply ({m.username} sees it in Help when signed in)</label>
          <textarea id={`${id}-reply`} rows={3} value={reply} onChange={(e) => setReply(e.target.value)} maxLength={4000} />
        </div>
      ) : (
        !m.contact && <small className="help-waiting">No way to reply: they weren't signed in and left no contact.</small>
      )}
      {publishing && (
        <form className="admin-publish account-form" onSubmit={publish}>
          <p className="prompt-note">Posted to the forum anonymously, with your answer marked Admin. Remove names, contacts and anything else personal first.</p>
          <div className="account-field">
            <label htmlFor={`${id}-pt`}>Forum title</label>
            <input id={`${id}-pt`} value={pub.title} onChange={(e) => setPub({ ...pub, title: e.target.value })} maxLength={150} required />
          </div>
          <div className="account-field">
            <label htmlFor={`${id}-pq`}>Question as posted</label>
            <textarea id={`${id}-pq`} rows={3} value={pub.question} onChange={(e) => setPub({ ...pub, question: e.target.value })} maxLength={6000} required />
          </div>
          <div className="account-field">
            <label htmlFor={`${id}-pa`}>Your answer</label>
            <textarea id={`${id}-pa`} rows={3} value={pub.answer} onChange={(e) => setPub({ ...pub, answer: e.target.value })} maxLength={6000} required />
          </div>
          <div className="settings-buttons">
            <button type="submit" className="btn-primary btn-small" disabled={busy}>
              Post to forum
            </button>
            <button type="button" className="btn-secondary btn-small" onClick={() => setPublishing(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
      {published && (
        <p className="note" role="status">
          Posted. <Link to={`/forum/${published}`}>See it in the forum</Link>
        </p>
      )}
      {error && (
        <p className="account-error" role="alert">
          {error}
        </p>
      )}
      <div className="settings-buttons">
        {!publishing && !published && (
          <button type="button" className="btn-secondary btn-small" disabled={busy} onClick={() => setPublishing(true)}>
            Answer in the forum
          </button>
        )}
        {m.username && (
          <button type="button" className="btn-primary btn-small" disabled={busy || reply === m.reply} onClick={() => update({ reply, status: "closed" })}>
            Send reply
          </button>
        )}
        <button type="button" className="btn-secondary btn-small" disabled={busy} onClick={() => update({ status: m.status === "open" ? "closed" : "open" })}>
          {m.status === "open" ? "Mark answered" : "Reopen"}
        </button>
        <button
          type="button"
          className="btn-secondary btn-small"
          disabled={busy}
          onClick={() => window.confirm("Delete this question?") && update({}, "DELETE")}
          aria-label={`Delete question ${m.id}`}
        >
          Delete
        </button>
      </div>
    </li>
  );
};

const Inbox = ({ onChange }) => {
  const { request } = useAccount();
  const [status, setStatus] = useState("open");
  const [messages, setMessages] = useState(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      setMessages((await request(`/admin/help?status=${status}`)).messages);
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }, [request, status]);
  useEffect(() => {
    load();
  }, [load]);
  const changed = () => {
    load();
    onChange();
  };
  return (
    <>
      <div className="reg-switch admin-filter" role="group" aria-label="Show questions">
        {[
          ["open", "Open"],
          ["closed", "Answered"],
          ["all", "All"],
        ].map(([k, label]) => (
          <button key={k} type="button" className={status === k ? "active" : undefined} aria-pressed={status === k} onClick={() => setStatus(k)}>
            {label}
          </button>
        ))}
      </div>
      {error && (
        <p className="account-error" role="alert">
          {error}
        </p>
      )}
      {messages && messages.length === 0 && <p className="settings-empty">No {status === "all" ? "" : status === "open" ? "open " : "answered "}questions.</p>}
      {messages && messages.length > 0 && (
        <ul className="admin-questions">
          {messages.map((m) => (
            <Question key={`${m.id}-${m.status}-${m.repliedAt}`} m={m} onChange={changed} />
          ))}
        </ul>
      )}
    </>
  );
};

const Accounts = () => {
  const { request } = useAccount();
  const [q, setQ] = useState("");
  const [list, setList] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const t = setTimeout(() => {
      request(`/admin/accounts?q=${encodeURIComponent(q)}`)
        .then((r) => setList(r.accounts))
        .catch((e) => setError(e.message));
    }, 250);
    return () => clearTimeout(t);
  }, [q, request]);
  return (
    <>
      <label className="account-field">
        <span>Find a username</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      {error && (
        <p className="account-error" role="alert">
          {error}
        </p>
      )}
      <p className="note">Synced data is encrypted on each person's device, so it can't be read here; only shared declarations can.</p>
      {list && (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Username</th>
                <th>Profile</th>
                <th>Created</th>
                <th>Last sync</th>
                <th>Synced items</th>
                <th>Shared</th>
              </tr>
            </thead>
            <tbody>
              {list.map((a) => (
                <tr key={a.username}>
                  <td>{a.username}</td>
                  <td>{a.public ? "Public" : "Private"}</td>
                  <td>{when(a.createdAt)}</td>
                  <td>{when(a.lastSync)}</td>
                  <td>
                    {a.items} ({formatBytes(a.bytes)})
                  </td>
                  <td>{a.shared}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
};

const TABS = [
  ["inbox", "Questions"],
  ["shared", "Shared declarations"],
  ["accounts", "Accounts"],
];

/** /admin: the help inbox, shared declarations and accounts, for usernames in ADMIN_USERNAMES. */
const Admin = () => {
  const account = useAccount();
  const [tab, setTab] = useState("inbox");
  const [stats, setStats] = useState(null);
  const { request } = account;
  const loadStats = useCallback(() => {
    request("/admin/overview")
      .then(setStats)
      .catch(() => {});
  }, [request]);
  useEffect(() => {
    if (account.admin) loadStats();
  }, [account.admin, loadStats]);

  if (!account.username || !account.admin) {
    return (
      <div className="settings-page">
        <h1>Admin</h1>
        <p className="settings-empty">{account.username && !account.profile ? "Checking…" : "This page is for the HazRef admin."}</p>
      </div>
    );
  }
  return (
    <div className="settings-page admin-page">
      <h1>Admin</h1>
      <Overview stats={stats} />
      <div className="admin-tabs" role="tablist" aria-label="Admin">
        {TABS.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? "active" : undefined} onClick={() => setTab(k)}>
            {label}
            {k === "inbox" && stats?.openQuestions > 0 && <span className="decl-count">{stats.openQuestions}</span>}
          </button>
        ))}
      </div>
      <section className="calc-card settings-card" role="tabpanel" aria-label={TABS.find(([k]) => k === tab)[1]}>
        {tab === "inbox" && <Inbox onChange={loadStats} />}
        {tab === "shared" && <SharedSearch admin />}
        {tab === "accounts" && <Accounts />}
      </section>
    </div>
  );
};

export default Admin;
