import React, { useState } from "react";
import { useLocation } from "react-router-dom";
import Modal from "./Modal";
import { useInstall } from "../utils/install";
import { useSettings } from "../utils/settings";

const ShareIcon = () => (
  <svg className="inline-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
    <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 11v9h14v-9" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Step-by-step "add to home screen" for browsers that don't offer their own prompt. */
export const InstallSteps = ({ platform }) => {
  if (platform === "ios")
    return (
      <ol className="install-steps">
        <li>
          Open HazRef in <strong>Safari</strong> (Chrome and Edge on iPhone work too).
        </li>
        <li>
          Tap the <strong>Share</strong> button <ShareIcon /> (in the toolbar, or under <strong>•••</strong>).
        </li>
        <li>
          Scroll down and tap <strong>Add to Home Screen</strong>.
        </li>
        <li>
          Tap <strong>Add</strong>. HazRef opens full screen from its icon, like an app.
        </li>
      </ol>
    );
  if (platform === "android")
    return (
      <ol className="install-steps">
        <li>
          Open the browser menu (<strong>⋮</strong> in Chrome, <strong>☰</strong> in Samsung Internet).
        </li>
        <li>
          Tap <strong>Add to Home screen</strong> or <strong>Install app</strong>.
        </li>
        <li>
          Tap <strong>Install</strong> (or <strong>Add</strong>). HazRef appears with your apps.
        </li>
      </ol>
    );
  return (
    <ol className="install-steps">
      <li>
        In <strong>Chrome</strong> or <strong>Edge</strong>, click the install icon at the right end of the address bar.
      </li>
      <li>
        Or open the browser menu and choose <strong>Cast, save and share → Install page as app</strong> (Chrome) or <strong>Apps → Install this site as an app</strong> (Edge).
      </li>
      <li>
        On a phone, scan the QR code under <strong>Share</strong> and add HazRef from there.
      </li>
    </ol>
  );
};

/**
 * "Add to home screen": shows the browser's install prompt where there is one (Android,
 * desktop Chrome/Edge), otherwise the steps for this device. Says so once it's installed.
 */
export const InstallButton = ({ compact = false }) => {
  const { platform, installed, canPrompt, promptInstall } = useInstall();
  const [help, setHelp] = useState(false);
  if (installed) return <p className="install-done">✓ HazRef is installed on this device.</p>;
  const label = platform === "desktop" ? "Install HazRef app" : "Add to Home Screen";
  const click = async () => {
    if (canPrompt) {
      const outcome = await promptInstall();
      if (outcome === "unavailable") setHelp(true);
    } else setHelp(true);
  };
  return (
    <>
      <button type="button" className={compact ? "btn-secondary install-btn" : "btn-primary install-btn"} onClick={click}>
        <PhoneIcon /> {label}
      </button>
      {help && (
        <Modal title={platform === "desktop" ? "Install HazRef" : "Add HazRef to your home screen"} onClose={() => setHelp(false)}>
          <InstallSteps platform={platform} />
        </Modal>
      )}
    </>
  );
};

export const PhoneIcon = () => (
  <svg className="inline-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
    <rect x="6" y="2.5" width="12" height="19" rx="2.5" fill="none" stroke="currentColor" strokeWidth="2" />
    <path d="M10.5 18.5h3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

/**
 * A small bar at the bottom of the page on phones, until the app is added or the user says
 * "Not now" (turn it back on in Settings).
 */
export const InstallBanner = () => {
  const { platform, installed } = useInstall();
  const [settings, update] = useSettings();
  const { pathname } = useLocation();
  // the Settings page has its own install section
  if (installed || platform === "desktop" || !settings.installHint || pathname === "/settings") return null;
  return (
    <>
      <div className="install-banner-space" aria-hidden="true" />
      <div className="install-banner no-print" role="region" aria-label="Add to home screen">
        <span>Add HazRef to your home screen for one-tap access.</span>
        <InstallButton compact />
        <button type="button" className="install-dismiss" onClick={() => update({ installHint: false })}>
          Not now
        </button>
      </div>
    </>
  );
};
