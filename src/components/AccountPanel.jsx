import React, { useEffect, useId, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useSettings } from "../utils/settings";
import Modal from "./Modal";
import { MIN_PASSWORD, checkNewCredentials, useAccount } from "../utils/account";
import { isRecoveryCode } from "../utils/accountCrypto";

export const timeAgo = (t, now = Date.now()) => {
  if (!t) return "";
  const s = Math.round((now - t) / 1000);
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hr ago`;
  return new Date(t).toLocaleDateString();
};

const EyeIcon = ({ open }) => (
  <svg className="inline-icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="2" />
    {!open && <path d="M4 4l16 16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />}
  </svg>
);

/** A labelled input; password inputs get a Show/Hide button so people can check what they typed. */
const Field = ({ label, hint, type = "text", ...props }) => {
  const id = useId();
  const [shown, setShown] = useState(false);
  const isPassword = type === "password";
  const input = (
    <input
      id={id}
      aria-describedby={hint ? `${id}-hint` : undefined}
      type={isPassword && shown ? "text" : type}
      {...(isPassword && shown ? { autoCorrect: "off", spellCheck: false } : {})}
      {...props}
    />
  );
  return (
    <div className="account-field">
      <label htmlFor={id}>{label}</label>
      {isPassword ? (
        <div className="password-wrap">
          {input}
          <button
            type="button"
            className="password-toggle"
            onClick={() => setShown((v) => !v)}
            aria-pressed={shown}
            aria-controls={id}
            aria-label={shown ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
            title={shown ? "Hide password" : "Show password"}
          >
            <EyeIcon open={!shown} />
            <span>{shown ? "Hide" : "Show"}</span>
          </button>
        </div>
      ) : (
        input
      )}
      {hint && <small id={`${id}-hint`}>{hint}</small>}
    </div>
  );
};

/** A form that shows "working…" while its async submit runs, and the error if it fails. */
const AsyncForm = ({ onSubmit, submit, working, danger, children, disabled }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const go = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await onSubmit();
    } catch (err) {
      setError(err.message || "Something went wrong.");
      setBusy(false);
      return;
    }
    setBusy(false);
  };
  return (
    <form className="account-form" onSubmit={go}>
      {children}
      {error && (
        <p className="account-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className={danger ? "btn-danger" : "btn-primary"} disabled={busy || disabled}>
        {busy ? working : submit}
      </button>
    </form>
  );
};

const download = (text, name) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
};

/** Shown once, right after sign-up. */
const RecoveryCodeView = ({ username, code, onDone }) => {
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const text = `HazRef recovery code\n\nUsername: ${username}\nRecovery code: ${code}\n\nKeep this somewhere safe. It's the only way to get back into your account if you forget your password.\n`;
  return (
    <div className="account-form">
      <p>
        <strong>Save your recovery code.</strong> If you forget your password, it's the only way back into your account. HazRef can't reset passwords, because
        your data is encrypted with them.
      </p>
      <p className="recovery-code" aria-label="Recovery code">
        {code}
      </p>
      <div className="share-actions">
        <button
          type="button"
          className="btn-secondary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(code);
              setCopied(true);
            } catch {
              setCopied(false);
            }
          }}
        >
          {copied ? "Copied" : "Copy"}
        </button>
        <button type="button" className="btn-secondary" onClick={() => download(text, `HazRef-recovery-${username}.txt`)}>
          Download
        </button>
      </div>
      <label className="settings-check">
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} /> I've saved my recovery code somewhere safe
      </label>
      <button type="button" className="btn-primary" disabled={!saved} onClick={onDone}>
        Done
      </button>
    </div>
  );
};

/** The account dialogs: mode is signup | signin | recover | password | signout | delete. */
export const AccountDialog = ({ mode: initial, onClose }) => {
  const account = useAccount();
  const [mode, setMode] = useState(initial);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [current, setCurrent] = useState("");
  const [code, setCode] = useState("");
  const [understood, setUnderstood] = useState(false);
  const [removeData, setRemoveData] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState(null);
  const [done, setDone] = useState("");

  const titles = {
    signup: "Create an account",
    signin: "Sign in",
    recover: "Reset your password",
    password: "Change password",
    signout: "Sign out",
    delete: "Delete account",
    code: "Your recovery code",
  };
  const fail = (msg) => {
    throw new Error(msg);
  };
  const newPasswordHint = `At least ${MIN_PASSWORD} characters. A few unrelated words make a strong one.`;

  let body;
  if (recoveryCode) body = <RecoveryCodeView username={account.username} code={recoveryCode} onDone={onClose} />;
  else if (done) {
    body = (
      <div className="account-form">
        <p>{done}</p>
        <button type="button" className="btn-primary" onClick={onClose}>
          OK
        </button>
      </div>
    );
  } else if (mode === "signup") {
    body = (
      <AsyncForm
        submit="Create account"
        working="Creating account…"
        disabled={!understood}
        onSubmit={async () => {
          const problem = checkNewCredentials(username, password, confirm);
          if (problem) fail(problem);
          setRecoveryCode(await account.signUp(username, password));
        }}
      >
        <Field label="Username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} required hint="No email needed. Don't use your real name if you'd rather not." />
        <Field label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required hint={newPasswordHint} />
        <Field label="Confirm password" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required />
        <label className="settings-check account-understand">
          <input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} />
          <span>I understand there's no password reset by email. If I lose both my password and my recovery code, my synced data can't be recovered.</span>
        </label>
      </AsyncForm>
    );
  } else if (mode === "signin") {
    body = (
      <>
        <AsyncForm submit="Sign in" working="Signing in…" onSubmit={async () => {
          await account.signIn(username, password);
          onClose();
        }}>
          <Field label="Username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} required />
          <Field label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        </AsyncForm>
        <p className="account-switch">
          <button type="button" className="decl-link" onClick={() => setMode("recover")}>
            Forgot your password?
          </button>{" "}
          ·{" "}
          <button type="button" className="decl-link" onClick={() => setMode("signup")}>
            Create an account
          </button>
        </p>
      </>
    );
  } else if (mode === "recover") {
    body = (
      <AsyncForm
        submit="Set new password"
        working="Checking…"
        onSubmit={async () => {
          if (!isRecoveryCode(code)) fail("That doesn't look like a recovery code: it's 32 letters and numbers, usually in groups of 4.");
          const problem = checkNewCredentials(username, password, confirm);
          if (problem) fail(problem);
          await account.recover(username, code, password);
          setDone("Your password is reset and you're signed in. Your recovery code still works; keep it safe.");
        }}
      >
        <p>Use the recovery code you saved when you created your account.</p>
        <Field label="Username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} required />
        <Field label="Recovery code" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} required />
        <Field label="New password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required hint={newPasswordHint} />
        <Field label="Confirm new password" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required />
      </AsyncForm>
    );
  } else if (mode === "password") {
    body = (
      <AsyncForm
        submit="Change password"
        working="Changing…"
        onSubmit={async () => {
          const problem = checkNewCredentials(account.username, password, confirm);
          if (problem) fail(problem);
          await account.changePassword(current, password);
          setDone("Password changed. Other devices are signed out; sign in there with the new password.");
        }}
      >
        <Field label="Current password" type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" required />
        <Field label="New password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required hint={newPasswordHint} />
        <Field label="Confirm new password" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required />
      </AsyncForm>
    );
  } else if (mode === "signout") {
    body = (
      <AsyncForm submit="Sign out" working="Signing out…" onSubmit={async () => {
        await account.signOut({ removeData });
        onClose();
      }}>
        <p>Your data stays in your account. Sign in again on any device to get it back.</p>
        <label className="settings-check">
          <input type="checkbox" checked={removeData} onChange={(e) => setRemoveData(e.target.checked)} />
          <span>Also remove my drafts, saved declarations and home station from this device (do this on a shared computer)</span>
        </label>
      </AsyncForm>
    );
  } else if (mode === "delete") {
    body = (
      <AsyncForm danger submit="Delete my account" working="Deleting…" onSubmit={async () => {
        await account.deleteAccount(current);
        onClose();
      }}>
        <p>
          This permanently deletes your account and everything synced to it, on every device's next sync. The copy on <em>this</em> device stays until you clear it in
          Settings.
        </p>
        <Field label="Password" type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" required />
      </AsyncForm>
    );
  }

  return (
    <Modal title={recoveryCode ? titles.code : titles[mode]} onClose={recoveryCode ? () => {} : onClose} className="account-modal">
      {body}
    </Modal>
  );
};

/** Public or private: whether declarations this account shares are listed for other users. */
const ProfileChoice = () => {
  const account = useAccount();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const p = account.profile;
  if (!p) return null;
  const choose = async (value) => {
    if (value === p.public) return;
    if (!value && p.shared > 0 && !window.confirm(`Make your account private? Your ${p.shared} shared declaration${p.shared === 1 ? "" : "s"} will be hidden from other users until you make it public again.`))
      return;
    setBusy(true);
    setError("");
    try {
      await account.setPublic(value);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="profile-choice">
      <p className="settings-label" id="profile-label">
        Profile
      </p>
      <div className="reg-switch" role="group" aria-labelledby="profile-label">
        <button type="button" className={!p.public ? "active" : undefined} aria-pressed={!p.public} disabled={busy} onClick={() => choose(false)}>
          Private
        </button>
        <button type="button" className={p.public ? "active" : undefined} aria-pressed={p.public} disabled={busy} onClick={() => choose(true)}>
          Public
        </button>
      </div>
      <p className="note">
        {p.public
          ? `Public: declarations you share (${p.shared}) are listed under your username in Shared declarations for other signed-in users. Nothing else is visible.`
          : "Private: nothing of yours is visible to anyone. Make your account public to share declarations with other HazRef users."}{" "}
        <Link to="/shared">Shared declarations</Link>
        {account.admin && (
          <>
            {" · "}
            <Link to="/admin">Admin</Link>
          </>
        )}
      </p>
      {error && (
        <p className="account-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
};

/** Settings card: the optional account, sign-in and sync status. */
export const AccountCard = () => {
  const account = useAccount();
  const [dialog, setDialog] = useState(null);
  const [, tick] = useState(0);
  // keep "synced 2 min ago" current
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 30000);
    return () => clearInterval(id);
  }, []);
  if (!account.enabled) return null;
  const { status } = account;

  return (
    <section className="calc-card settings-card" aria-labelledby="set-account">
      <h2 id="set-account">Account {account.username ? "" : <small className="account-optional">optional</small>}</h2>
      {account.username ? (
        <>
          <p className="account-who">
            Signed in as <strong>{account.username}</strong>
          </p>
          <p className="account-status" role="status">
            {status.state === "syncing"
              ? "Syncing…"
              : status.state === "error"
              ? `Couldn't sync: ${status.message} It'll try again.`
              : status.lastSync
              ? `Synced ${timeAgo(status.lastSync)}.`
              : "Not synced yet."}
            {status.state !== "error" && status.message && ` ${status.message}`}
          </p>
          {status.kept > 0 && (
            <p className="note">
              {status.kept === 1 ? "A draft" : `${status.kept} drafts`} from this device didn't match your account, so {status.kept === 1 ? "it was" : "they were"} kept in{" "}
              <strong>My declarations</strong> on the Shipper's Dec page.
            </p>
          )}
          <p className="calc-intro">
            Your drafts, saved declarations, Packaging Guide answers, home station and recent DoDAACs sync to every device you sign in on. They're encrypted on this device
            before they're sent: the server can't read them. The only exception is a declaration you choose to <strong>Share</strong>.
          </p>
          <ProfileChoice />
          <div className="settings-buttons account-actions">
            <button type="button" className="btn-secondary" onClick={account.syncNow} disabled={status.state === "syncing"}>
              Sync now
            </button>
            <button type="button" className="btn-secondary" onClick={() => setDialog("password")}>
              Change password
            </button>
            <button type="button" className="btn-secondary" onClick={() => setDialog("signout")}>
              Sign out
            </button>
            <button type="button" className="btn-danger" onClick={() => setDialog("delete")}>
              Delete account
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="calc-intro">
            HazRef works without an account. Sign in to keep your Shipper's Declarations, saved declarations, Packaging Guide answers and home station on all your devices.
          </p>
          <ul className="account-points">
            <li>No email or name needed: just a username and password.</li>
            <li>Everything is encrypted on your device before it's sent. The server stores only data it can't read, unless you choose to share a declaration.</li>
            <li>Don't enter classified information. HazRef isn't an authorized system for classified or CUI data.</li>
          </ul>
          {status.message && (
            <p className="note" role="status">
              {status.message}
            </p>
          )}
          <div className="settings-buttons account-actions">
            <button type="button" className="btn-primary" onClick={() => setDialog("signup")}>
              Create account
            </button>
            <button type="button" className="btn-secondary" onClick={() => setDialog("signin")}>
              Sign in
            </button>
          </div>
        </>
      )}
      {dialog && <AccountDialog mode={dialog} onClose={() => setDialog(null)} />}
    </section>
  );
};

const SNOOZE_KEY = "hazref.accountPrompt.snoozed"; // sessionStorage: "Not now" lasts until the browser is closed
const snoozed = () => {
  try {
    return sessionStorage.getItem(SNOOZE_KEY) === "1";
  } catch {
    return false;
  }
};

const BENEFITS = [
  ["Your declarations on every device", "Start a Shipper's Declaration on your computer and finish it on your phone, or the other way round."],
  ["Save declarations you reuse", "Keep regular shipments and mission loads in My declarations, and open them anywhere."],
  ["Your home station and recent DoDAACs", "Set your default shipper once and it's there on every device you sign in on."],
  ["Learn from other shippers", "Search Shipper's Declarations other users have shared, and copy one as a starting point. Share your own if you like."],
  ["Private by design", "No email or name needed. Your data is encrypted on your device; only declarations you choose to share can be seen."],
];

/**
 * The invitation shown when someone opens HazRef signed out: what an account is for, with
 * Create account / Sign in, "Not now" (asks again next visit) and "Don't show this again".
 */
export const AccountPrompt = ({ delay = 1500 }) => {
  const account = useAccount();
  const [settings, update] = useSettings();
  const { pathname } = useLocation();
  const [ready, setReady] = useState(false);
  const [closed, setClosed] = useState(snoozed);
  const [dialog, setDialog] = useState(null);
  // let the page appear first
  useEffect(() => {
    const t = setTimeout(() => setReady(true), delay);
    return () => clearTimeout(t);
  }, [delay]);

  if (dialog) return <AccountDialog mode={dialog} onClose={() => setDialog(null)} />;
  // Settings has the account section itself
  if (!account.enabled || account.username || !settings.accountPrompt || closed || !ready || pathname === "/settings") return null;

  const notNow = () => {
    try {
      sessionStorage.setItem(SNOOZE_KEY, "1");
    } catch {
      // storage unavailable: closed for this page only
    }
    setClosed(true);
  };
  const never = () => {
    update({ accountPrompt: false });
    setClosed(true);
  };
  const open = (mode) => {
    setClosed(true);
    setDialog(mode);
  };

  return (
    <Modal title="Keep your work with a free account" onClose={notNow} className="account-prompt">
      <p className="calc-intro">HazRef works without an account. Create one (it takes a minute) and your work follows you:</p>
      <ul className="prompt-benefits">
        {BENEFITS.map(([title, text]) => (
          <li key={title}>
            <strong>{title}</strong>
            <span>{text}</span>
          </li>
        ))}
      </ul>
      <div className="prompt-actions">
        <button type="button" className="btn-primary" onClick={() => open("signup")}>
          Create account
        </button>
        <button type="button" className="btn-secondary" onClick={() => open("signin")}>
          I have an account
        </button>
      </div>
      <div className="prompt-later">
        <button type="button" className="decl-link" onClick={notNow}>
          Not now
        </button>
        <button type="button" className="decl-link" onClick={never}>
          Don't show this again
        </button>
      </div>
      <p className="prompt-note">You can create an account any time in Settings.</p>
    </Modal>
  );
};

const STATUS_TEXT = {
  syncing: "Syncing…",
  error: "Couldn't sync; it'll try again",
};

/**
 * Header indicator while signed in: the user's initial (and name where there's room) with a sync
 * dot; it opens a menu with the sync status, Sync now, Account settings and Sign out.
 */
export const AccountMenu = () => {
  const account = useAccount();
  const [open, setOpen] = useState(false);
  const [dialog, setDialog] = useState(null);
  const ref = useRef(null);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const esc = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  if (!account.enabled || !account.username) return dialog ? <AccountDialog mode={dialog} onClose={() => setDialog(null)} /> : null;

  const { status } = account;
  const state = status.state === "error" ? "error" : status.state === "syncing" ? "syncing" : "ok";
  const statusText = STATUS_TEXT[status.state] || (status.lastSync ? `Synced ${timeAgo(status.lastSync)}` : "Signed in");

  return (
    <div className="account-menu" ref={ref}>
      <button
        type="button"
        className="account-chip"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={`Signed in as ${account.username}. ${statusText}.`}
        title={`Signed in as ${account.username} · ${statusText}`}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="account-avatar" aria-hidden="true">
          {account.username[0].toUpperCase()}
          <span className={`account-dot account-dot-${state}`} />
        </span>
        <span className="account-chip-name">{account.username}</span>
      </button>
      {open && (
        <div className="account-popover" role="menu" aria-label="Account">
          <p className="account-popover-who">
            Signed in as <strong>{account.username}</strong>
          </p>
          <p className={`account-popover-status account-popover-${state}`}>{statusText}</p>
          <button type="button" role="menuitem" onClick={account.syncNow} disabled={status.state === "syncing"}>
            Sync now
          </button>
          <Link role="menuitem" to="/shared" onClick={() => setOpen(false)}>
            Shared declarations
          </Link>
          <Link role="menuitem" to="/forum" onClick={() => setOpen(false)}>
            Forum
          </Link>
          {account.admin && (
            <Link role="menuitem" to="/admin" onClick={() => setOpen(false)}>
              Admin
            </Link>
          )}
          <Link role="menuitem" to="/settings" onClick={() => setOpen(false)}>
            Account settings
          </Link>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              setDialog("signout");
            }}
          >
            Sign out
          </button>
        </div>
      )}
      {dialog && <AccountDialog mode={dialog} onClose={() => setDialog(null)} />}
    </div>
  );
};
