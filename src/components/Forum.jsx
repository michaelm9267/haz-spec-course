import React, { useCallback, useEffect, useId, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAccount } from "../utils/account";
import { AccountDialog, timeAgo } from "./AccountPanel";

const AdminBadge = () => <span className="forum-badge forum-badge-admin">Admin</span>;

/** Who wrote it: a username, "Anonymous", or the admin badge. */
const Byline = ({ author, admin, when }) => (
  <small className="forum-byline">
    {admin ? (
      <>
        {author || "HazRef admin"} <AdminBadge />
      </>
    ) : (
      author || "Anonymous"
    )}
    {" · "}
    {timeAgo(when)}
  </small>
);

const FILTERS = [
  ["all", "All"],
  ["admin", "Answered by admin"],
  ["answered", "Answered"],
  ["open", "Unanswered"],
];

/** Search the forum. `compact` is the short version in the Help dialog (answered questions only). */
export const ForumSearch = ({ compact = false, onPick }) => {
  const { read } = useAccount();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState(compact ? "answered" : "all");
  const [posts, setPosts] = useState(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");
  const search = useCallback(
    async (offset = 0) => {
      try {
        const r = await read(`/forum?${new URLSearchParams({ q, filter, offset: String(offset) })}`);
        setPosts((cur) => (offset ? [...(cur || []), ...r.posts] : r.posts));
        setMore(r.more);
        setError("");
      } catch (e) {
        setError(e.message || "Couldn't load the forum.");
      }
    },
    [q, filter, read]
  );
  useEffect(() => {
    if (compact && !q.trim()) {
      setPosts(null);
      return undefined;
    }
    const t = setTimeout(() => search(0), 300);
    return () => clearTimeout(t);
  }, [search, compact, q]);

  const list = compact && posts ? posts.slice(0, 5) : posts;
  return (
    <div className="forum-search">
      <div className="account-field">
        <label htmlFor={`forum-q-${compact ? "c" : "p"}`}>{compact ? "Search answered questions first" : "Search questions"}</label>
        <input
          id={`forum-q-${compact ? "c" : "p"}`}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="e.g. lithium batteries, overpack, DoDAAC"
        />
      </div>
      {!compact && (
        <div className="reg-switch forum-filter" role="group" aria-label="Show">
          {FILTERS.map(([k, label]) => (
            <button key={k} type="button" className={filter === k ? "active" : undefined} aria-pressed={filter === k} onClick={() => setFilter(k)}>
              {label}
            </button>
          ))}
        </div>
      )}
      {error && (
        <p className="account-error" role="alert">
          {error}
        </p>
      )}
      {list && list.length === 0 && <p className="settings-empty">{q.trim() ? "No questions match that." : "No questions here yet."}</p>}
      {list && list.length > 0 && (
        <ul className="forum-list">
          {list.map((p) => (
            <li key={p.id}>
              <Link to={`/forum/${p.id}`} className="forum-title" onClick={onPick}>
                {p.title}
              </Link>
              {!compact && <p className="forum-snippet">{p.body.length > 180 ? `${p.body.slice(0, 180)}…` : p.body}</p>}
              <small className="forum-meta">
                {p.adminAnswered && (
                  <>
                    <AdminBadge />{" "}
                  </>
                )}
                {p.answers === 0 ? "No answers yet" : `${p.answers} answer${p.answers === 1 ? "" : "s"}`} · asked by {p.author || "Anonymous"} · {timeAgo(p.activeAt)}
              </small>
            </li>
          ))}
        </ul>
      )}
      {!compact && more && (
        <button type="button" className="btn-secondary" onClick={() => search(posts.length)}>
          Show more
        </button>
      )}
      {compact && (
        <p className="forum-more">
          <Link to="/forum" onClick={onPick}>
            Browse the forum
          </Link>
        </p>
      )}
    </div>
  );
};

/** Sign-in buttons for people who aren't signed in. */
const SignInToPost = ({ what }) => {
  const account = useAccount();
  const [dialog, setDialog] = useState(null);
  if (!account.enabled) return null;
  return (
    <div className="note forum-signin">
      Sign in to {what}. No email or name needed, and you can post anonymously.{" "}
      <button type="button" className="decl-link" onClick={() => setDialog("signin")}>
        Sign in
      </button>{" "}
      or{" "}
      <button type="button" className="decl-link" onClick={() => setDialog("signup")}>
        create an account
      </button>
      {dialog && <AccountDialog mode={dialog} onClose={() => setDialog(null)} />}
    </div>
  );
};

const Anonymous = ({ checked, onChange, id }) => (
  <label className="forum-anon" htmlFor={id}>
    <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    Post anonymously (your username isn't shown)
  </label>
);

const AskForm = ({ onClose }) => {
  const { request } = useAccount();
  const navigate = useNavigate();
  const id = useId();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await request("/forum", { method: "POST", body: { title: title.trim(), body: body.trim(), anonymous } });
      navigate(`/forum/${r.id}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  return (
    <form className="calc-card settings-card account-form forum-ask" onSubmit={submit}>
      <h2>Ask a question</h2>
      <div className="account-field">
        <label htmlFor={`${id}-t`}>Question</label>
        <input id={`${id}-t`} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={150} placeholder="One line, e.g. Can UN3480 go on a pax flight?" required />
      </div>
      <div className="account-field">
        <label htmlFor={`${id}-b`}>Details</label>
        <textarea id={`${id}-b`} rows={5} value={body} onChange={(e) => setBody(e.target.value)} maxLength={6000} required />
      </div>
      <Anonymous id={`${id}-a`} checked={anonymous} onChange={setAnonymous} />
      <p className="prompt-note">Everyone can read the forum. Don't post classified information, CUI, or names, phone numbers or other personal details.</p>
      {error && (
        <p className="account-error" role="alert">
          {error}
        </p>
      )}
      <div className="settings-buttons">
        <button type="submit" className="btn-primary" disabled={busy || !title.trim() || !body.trim()}>
          {busy ? "Posting…" : "Post question"}
        </button>
        <button type="button" className="btn-secondary" onClick={onClose}>
          Cancel
        </button>
      </div>
    </form>
  );
};

/** /forum: questions and answers anyone can search. */
export const Forum = () => {
  const account = useAccount();
  const [asking, setAsking] = useState(false);
  return (
    <div className="settings-page forum-page">
      <h1>Forum</h1>
      <p className="calc-intro">
        Questions about hazmat shipping and HazRef, answered by other users and the HazRef admin. Anyone can read and search it; answers from the admin are marked{" "}
        <AdminBadge />. Answers here aren't official guidance: check the regulation and your unit's hazmat authority.
      </p>
      {!account.enabled ? (
        <p className="settings-empty">The forum needs the account service, which isn't set up on this copy of HazRef.</p>
      ) : (
        <>
          {account.username ? (
            !asking && (
              <button type="button" className="btn-primary forum-ask-button" onClick={() => setAsking(true)}>
                Ask a question
              </button>
            )
          ) : (
            <SignInToPost what="ask or answer" />
          )}
          {asking && <AskForm onClose={() => setAsking(false)} />}
          <ForumSearch />
        </>
      )}
    </div>
  );
};

/** /forum/:id: a question and its answers. */
export const ForumPost = () => {
  const { id } = useParams();
  const account = useAccount();
  const navigate = useNavigate();
  const formId = useId();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [answer, setAnswer] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [busy, setBusy] = useState(false);
  const { read, request, username } = account;

  const load = useCallback(async () => {
    try {
      setData(await read(`/forum/post?id=${encodeURIComponent(id)}`));
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }, [id, read]);
  useEffect(() => {
    load();
  }, [load, username]);

  const post = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await request("/forum/answer", { method: "POST", body: { postId: Number(id), body: answer.trim(), anonymous } });
      setAnswer("");
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  const remove = async (path, what, after) => {
    if (!window.confirm(`Delete this ${what}?`)) return;
    try {
      await request(path.url, { method: "DELETE", body: { id: path.id } });
      after();
    } catch (e) {
      setError(e.message);
    }
  };

  if (!data)
    return (
      <div className="settings-page forum-page">
        <p className="forum-back">
          <Link to="/forum">← Forum</Link>
        </p>
        <p className={error ? "account-error" : "settings-empty"} role={error ? "alert" : undefined}>
          {error || "Loading…"}
        </p>
      </div>
    );
  const { post: q, answers } = data;
  return (
    <div className="settings-page forum-page">
      <p className="forum-back">
        <Link to="/forum">← Forum</Link>
      </p>
      <article className="calc-card settings-card forum-question">
        <h1>{q.title}</h1>
        <p className="forum-body">{q.body}</p>
        <Byline author={q.author} when={q.createdAt} />
        {q.canDelete && (
          <button type="button" className="decl-link forum-delete" onClick={() => remove({ url: "/forum", id: q.id }, "question", () => navigate("/forum"))}>
            Delete question
          </button>
        )}
      </article>
      <h2 className="forum-answers-head">
        {answers.length === 0 ? "No answers yet" : `${answers.length} answer${answers.length === 1 ? "" : "s"}`}
      </h2>
      <ul className="forum-answers">
        {answers.map((a) => (
          <li key={a.id} className={a.admin ? "forum-answer forum-answer-admin" : "forum-answer"}>
            <p className="forum-body">{a.body}</p>
            <Byline author={a.author} admin={a.admin} when={a.createdAt} />
            {a.canDelete && (
              <button type="button" className="decl-link forum-delete" onClick={() => remove({ url: "/forum/answer", id: a.id }, "answer", load)}>
                Delete
              </button>
            )}
          </li>
        ))}
      </ul>
      {error && (
        <p className="account-error" role="alert">
          {error}
        </p>
      )}
      {username ? (
        <form className="calc-card settings-card account-form" onSubmit={post}>
          <div className="account-field">
            <label htmlFor={`${formId}-a`}>Your answer</label>
            <textarea id={`${formId}-a`} rows={4} value={answer} onChange={(e) => setAnswer(e.target.value)} maxLength={6000} required />
          </div>
          {account.admin ? (
            <p className="prompt-note">
              Posted as <AdminBadge />
            </p>
          ) : (
            <Anonymous id={`${formId}-anon`} checked={anonymous} onChange={setAnonymous} />
          )}
          <button type="submit" className="btn-primary" disabled={busy || !answer.trim()}>
            {busy ? "Posting…" : "Post answer"}
          </button>
        </form>
      ) : (
        <SignInToPost what="answer" />
      )}
    </div>
  );
};

export default Forum;
