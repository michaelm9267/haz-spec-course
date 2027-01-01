import React, { useEffect, useId, useState } from "react";
import Modal from "./Modal";
import { useAccount } from "../utils/account";
import { ForumSearch } from "./Forum";

const when = (t) => new Date(t).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

/** A signed-in user's earlier questions, with the admin's replies. */
const MyQuestions = () => {
  const { request } = useAccount();
  const [messages, setMessages] = useState(null);
  useEffect(() => {
    let live = true;
    request("/help")
      .then((r) => live && setMessages(r.messages))
      .catch(() => live && setMessages([]));
    return () => {
      live = false;
    };
  }, [request]);
  if (!messages || messages.length === 0) return null;
  return (
    <section className="help-history" aria-labelledby="help-history">
      <h3 id="help-history">Your questions</h3>
      <ul>
        {messages.map((m) => (
          <li key={m.id}>
            <p className="help-q">{m.message}</p>
            <small>{when(m.createdAt)}</small>
            {m.reply ? (
              <div className="help-reply">
                <strong>Reply</strong>
                <p>{m.reply}</p>
              </div>
            ) : (
              <small className="help-waiting"> · {m.status === "closed" ? "Closed" : "No reply yet"}</small>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
};

/** Help: ask the HazRef admin a question. Questions are saved and emailed to the admin. */
const HelpDialog = ({ onClose }) => {
  const account = useAccount();
  const id = useId();
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState("");
  const [state, setState] = useState("idle");
  const [error, setError] = useState("");

  const send = async (e) => {
    e.preventDefault();
    setError("");
    setState("sending");
    try {
      await account.ask(message.trim(), contact.trim(), window.location.href.slice(0, 300));
      setState("sent");
    } catch (err) {
      setError(err.message || "Couldn't send. Try again.");
      setState("idle");
    }
  };

  return (
    <Modal title="Help" onClose={onClose} className="help-modal">
      {state === "sent" ? (
        <div className="account-form">
          <p role="status">
            <strong>Thanks, your question was sent.</strong>{" "}
            {account.username
              ? "The reply will appear here, under Your questions."
              : contact.trim()
                ? "You'll get a reply at the contact you gave."
                : "You didn't leave a way to reach you, so you won't get a reply. Sign in, or add a contact next time."}
          </p>
          <div className="settings-buttons">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setMessage("");
                setState("idle");
              }}
            >
              Ask another question
            </button>
            <button type="button" className="btn-primary" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      ) : (
        <>
          <ForumSearch compact onPick={onClose} />
          <form className="account-form" onSubmit={send}>
            <h3 className="help-private-head">Or ask the admin privately</h3>
            <p className="calc-intro">
              Questions about HazRef, something that looks wrong, or an idea? Only the HazRef admin sees what you send here. Useful answers may be added to the
              forum, without your name or contact. For regulatory decisions, check with your unit's hazmat authority.
            </p>
            <div className="account-field">
              <label htmlFor={`${id}-msg`}>Your question</label>
              <textarea id={`${id}-msg`} value={message} onChange={(e) => setMessage(e.target.value)} rows={6} maxLength={4000} required />
            </div>
            <div className="account-field">
              <label htmlFor={`${id}-contact`}>
                How to reach you <span className="account-optional">optional</span>
              </label>
              <input
                id={`${id}-contact`}
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                maxLength={200}
                aria-describedby={`${id}-contact-hint`}
              />
              <small id={`${id}-contact-hint`}>
                An email address if you'd like a reply by email. Only the admin sees it.
                {account.username ? ` Signed in as ${account.username}: replies also appear here.` : ""}
              </small>
            </div>
            <p className="prompt-note">Don't include classified information, CUI or personal details you wouldn't put in an email.</p>
            {error && (
              <p className="account-error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="btn-primary" disabled={state === "sending" || !message.trim()}>
              {state === "sending" ? "Sending…" : "Send question"}
            </button>
          </form>
        </>
      )}
      {account.username && <MyQuestions key={state} />}
    </Modal>
  );
};

export default HelpDialog;
