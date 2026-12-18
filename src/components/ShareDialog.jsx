import React, { useState } from "react";
import Modal from "./Modal";
import QrCode, { qrPng } from "./QrCode";
import { InstallButton } from "./InstallHelp";
import { appLink } from "../utils/settings";

const TITLE = "HazRef – Hazmat Reference";
const TEXT = "Hazmat tables, packaging, Shipper's Declarations and more (AFMAN 24-604, 49 CFR, IATA).";

/** Copies text; falls back to a hidden text box where the Clipboard API isn't allowed. */
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const t = document.createElement("textarea");
    t.value = text;
    t.setAttribute("readonly", "");
    t.style.position = "fixed";
    t.style.opacity = "0";
    document.body.appendChild(t);
    t.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    t.remove();
    return ok;
  }
}

/**
 * Share HazRef: a QR code to scan with a phone camera, the device's own share sheet, a copyable
 * link and a downloadable QR image (to print or post). Can point at the app or the page open now.
 */
export const SharePanel = ({ showInstall = true }) => {
  const onSubPage = appLink("page") !== appLink("home");
  const [which, setWhich] = useState("home");
  const [status, setStatus] = useState("");
  const url = appLink(onSubPage ? which : "home");
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  const share = async () => {
    try {
      await navigator.share({ title: TITLE, text: TEXT, url });
      setStatus("");
    } catch (e) {
      if (e?.name !== "AbortError") setStatus("Couldn't open the share menu. Copy the link instead.");
    }
  };
  const copy = async () => setStatus((await copyText(url)) ? "Link copied." : "Couldn't copy. Select the link and copy it.");
  const download = () => {
    const a = document.createElement("a");
    a.href = qrPng(url, 1024, which === "page" && onSubPage ? "HazRef" : "Scan to open HazRef");
    a.download = which === "page" && onSubPage ? "HazRef-page-QR.png" : "HazRef-QR.png";
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div className="share-panel">
      {onSubPage && (
        <div className="reg-switch share-which" role="radiogroup" aria-label="What to share">
          {[
            ["home", "HazRef home"],
            ["page", "This page"],
          ].map(([k, label]) => (
            <button key={k} type="button" role="radio" aria-checked={which === k} className={which === k ? "active" : undefined} onClick={() => setWhich(k)}>
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="share-qr">
        <QrCode value={url} size={220} label={`QR code that opens ${url}`} />
      </div>
      <p className="share-hint">Point a phone's camera at the code to open {which === "page" && onSubPage ? "this page" : "HazRef"}.</p>
      <input className="share-url" type="text" readOnly value={url} aria-label="Link" onFocus={(e) => e.target.select()} />
      <div className="share-actions">
        {canShare && (
          <button type="button" className="btn-primary" onClick={share}>
            Share…
          </button>
        )}
        <button type="button" className={canShare ? "btn-secondary" : "btn-primary"} onClick={copy}>
          Copy link
        </button>
        <button type="button" className="btn-secondary" onClick={download}>
          Download QR code
        </button>
      </div>
      <p className="share-status" role="status">
        {status}
      </p>
      {showInstall && (
        <div className="share-install">
          <InstallButton compact />
        </div>
      )}
    </div>
  );
};

const ShareDialog = ({ onClose }) => (
  <Modal title="Share HazRef" onClose={onClose} className="share-modal">
    <SharePanel />
  </Modal>
);

export default ShareDialog;
