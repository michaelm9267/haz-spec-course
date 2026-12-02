import React, { useState } from "react";
import { pdfText } from "../utils/pdftext";

/**
 * Read a PDF from a web link. The browser fetches it directly, so it only works when the
 * site hosting the file allows other websites to read it (CORS). Many manufacturer and
 * government sites don't: then the user is told why and given the link to open, save and
 * drop in. Nothing goes through a third-party server.
 */

/** Tidy a pasted link: add https://, and turn a Dropbox share link into its direct-download form. */
export function normalizeLink(raw) {
  let s = String(raw || "").trim();
  if (!s) return "";
  if (!/^[a-z]+:\/\//i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    if (!/^https?:$/.test(u.protocol)) return "";
    if (/(^|\.)dropbox\.com$/i.test(u.hostname)) {
      u.searchParams.delete("dl");
      u.searchParams.set("raw", "1");
    }
    return u.toString();
  } catch {
    return "";
  }
}

const isPdf = (bytes) => {
  const head = new Uint8Array(bytes.slice(0, 1024));
  for (let i = 0; i < head.length - 4; i++) if (head[i] === 0x25 && head[i + 1] === 0x50 && head[i + 2] === 0x44 && head[i + 3] === 0x46) return true; // %PDF
  return false;
};

/** Fetch a link and return its text: { text } or { error, blocked }. */
export async function readLink(url, fetcher = fetch) {
  let res;
  try {
    res = await fetcher(url, { mode: "cors", credentials: "omit", redirect: "follow" });
  } catch {
    // a CORS refusal and a network failure look the same to the page
    return {
      blocked: true,
      error: "That site doesn't let other websites read its files (or it couldn't be reached). Open the link, save the PDF, then drop it in above.",
    };
  }
  if (!res.ok) return { error: `The link answered with an error (${res.status}). Check the link, or open it and save the PDF.`, blocked: true };
  const bytes = await res.arrayBuffer();
  if (isPdf(bytes)) return { text: await pdfText(bytes) };
  const type = res.headers?.get?.("content-type") || "";
  if (/text\/plain/i.test(type)) return { text: new TextDecoder().decode(bytes) };
  return {
    blocked: true,
    error: /html/i.test(type)
      ? "That link opens a web page, not the PDF itself. Open it, find the PDF (often a Download button) and use that link, or save the file and drop it in."
      : "That link isn't a PDF. Open it and save the file, then drop it in above.",
  };
}

const PdfLinkLoader = ({ onText, onStatus, what = "PDF", placeholder = "https://…/document.pdf" }) => {
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState("");
  const url = normalizeLink(link);

  const go = async (e) => {
    e.preventDefault();
    if (!url) return;
    setBusy(true);
    setBlocked("");
    onStatus("Reading the link…");
    try {
      const r = await readLink(url);
      if (r.text !== undefined) onText(r.text, url);
      else {
        onStatus(r.error);
        if (r.blocked) setBlocked(url);
      }
    } catch (err) {
      onStatus(`Couldn't read that file: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="pdf-link" onSubmit={go}>
      <label className="decl-field">
        <span>Or paste a link to the {what}</span>
        <input type="url" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder={placeholder} aria-label={`Link to the ${what}`} />
      </label>
      <button type="submit" className="decl-primary" disabled={!url || busy}>
        {busy ? "Reading…" : "Read link"}
      </button>
      {blocked && (
        <a className="decl-secondary" href={blocked} target="_blank" rel="noreferrer">
          Open the link
        </a>
      )}
      <small className="pdf-link-hint">Works when the site allows it. If not, open the link, save the file and drop it in.</small>
    </form>
  );
};

export default PdfLinkLoader;
