import React, { useState } from "react";
import { REGULATIONS, useRegulation } from "../regulations/RegulationContext";
import Chapter3Toggle from "./Chapter3Toggle";
import HomeStation from "./HomeStation";
import { InstallButton, InstallSteps } from "./InstallHelp";
import { AccountCard } from "./AccountPanel";
import { SharePanel } from "./ShareDialog";
import { CfrDataStatus } from "./CfrViews";
import { AfmanDataStatus } from "./AfmanViews";
import { loadHomeShipper, saveHomeShipper } from "../utils/declaration";
import { useInstall } from "../utils/install";
import { useAccount } from "../utils/account";
import { TEXT_SIZES, clearSaved, formatBytes, savedData, useSettings } from "../utils/settings";
import "../Styles/calculators.css";
import "../Styles/declaration.css";
import "../Styles/cfr.css";
import "../Styles/settings.css";

const RED_BORDERS = "hazref.declaration.redBorders";
const readRedBorders = () => {
  try {
    return localStorage.getItem(RED_BORDERS) !== "off";
  } catch {
    return true;
  }
};

const Choice = ({ name, value, options, onChange }) => (
  <div className="reg-switch settings-choice" role="radiogroup" aria-label={name}>
    {options.map(([k, label, title]) => (
      <button key={k} type="button" role="radio" aria-checked={value === k} className={value === k ? "active" : undefined} onClick={() => onChange(k)} title={title}>
        {label}
      </button>
    ))}
  </div>
);

const Row = ({ title, help, children }) => (
  <div className="settings-row">
    <div className="settings-label">
      <strong>{title}</strong>
      {help && <small>{help}</small>}
    </div>
    <div className="settings-control">{children}</div>
  </div>
);

const InstallCard = () => {
  const { platform, installed, canPrompt } = useInstall();
  return (
    <section className="calc-card settings-card" aria-labelledby="set-install">
      <h2 id="set-install">Add to home screen</h2>
      <p className="calc-intro">Open HazRef from an icon on your phone or computer, full screen like an app. It's the same site, so it's always up to date; no app store needed.</p>
      <InstallButton />
      {!installed && !canPrompt && (
        <details className="settings-steps">
          <summary>How to add it on {platform === "ios" ? "iPhone or iPad" : platform === "android" ? "Android" : "a computer"}</summary>
          <InstallSteps platform={platform} />
        </details>
      )}
    </section>
  );
};

const SavedData = () => {
  const [, refresh] = useState(0);
  const items = savedData();
  const total = items.reduce((n, d) => n + d.bytes, 0);
  const clear = (keys, what) => {
    if (!window.confirm(`Delete ${what} from this browser? This can't be undone.`)) return;
    clearSaved(keys);
    if (!keys) window.location.reload(); // every page goes back to its defaults
    else refresh((n) => n + 1);
  };
  return (
    <section className="calc-card settings-card" aria-labelledby="set-data">
      <h2 id="set-data">Saved on this device</h2>
      <p className="calc-intro">HazRef keeps your drafts and choices in this browser only. Nothing is sent to a server. Clear them before handing a shared computer to someone else.</p>
      {items.length === 0 ? (
        <p className="settings-empty">Nothing saved yet.</p>
      ) : (
        <>
          <ul className="settings-saved">
            {items.map((d) => (
              <li key={d.key}>
                <span>
                  {d.label} <small>{formatBytes(d.bytes)}</small>
                </span>
                <button type="button" className="btn-secondary btn-small" aria-label={`Delete ${d.label}`} onClick={() => clear([d.key], `“${d.label}”`)}>
                  Delete
                </button>
              </li>
            ))}
          </ul>
          <p className="settings-total">
            {items.length} item{items.length === 1 ? "" : "s"}, {formatBytes(total)}
            <button type="button" className="btn-danger" onClick={() => clear(null, "everything HazRef has saved (drafts, home station, settings)")}>
              Clear all HazRef data
            </button>
          </p>
        </>
      )}
    </section>
  );
};

const Settings = () => {
  const { key, switchTo } = useRegulation();
  const [settings, update] = useSettings();
  const [home, setHome] = useState(loadHomeShipper);
  const [editHome, setEditHome] = useState(false);
  const [redBorders, setRedBorders] = useState(readRedBorders);
  const { installed, platform } = useInstall();
  const account = useAccount();

  const setHomeStation = (h) => {
    saveHomeShipper(h);
    setHome(h);
    setEditHome(false);
  };
  const toggleRedBorders = (on) => {
    setRedBorders(on);
    try {
      localStorage.setItem(RED_BORDERS, on ? "on" : "off");
    } catch {
      // storage unavailable
    }
  };

  return (
    <div className="settings-page">
      <h1>Settings</h1>

      <AccountCard />

      <InstallCard />

      <section className="calc-card settings-card" aria-labelledby="set-share">
        <h2 id="set-share">Share HazRef</h2>
        <p className="calc-intro">Scan the code with a phone camera, or send the link. Download the QR code to print it for a workcenter or classroom.</p>
        <SharePanel showInstall={false} />
      </section>

      <section className="calc-card settings-card" aria-labelledby="set-defaults">
        <h2 id="set-defaults">Defaults</h2>
        <Row title="Regulation" help="Which tables open first. You can still switch any time from the top bar.">
          <Choice name="Default regulation" value={key} onChange={switchTo} options={Object.values(REGULATIONS).map((r) => [r.key, r.name, r.description])} />
        </Row>
        <Row title="Home station" help="Fills in the shipper on new Shipper's Declarations.">
          {home ? (
            <div className="settings-home">
              <span>{home.shipper.split("\n")[0]}</span>
              <span className="settings-buttons">
                <button type="button" className="btn-secondary btn-small" onClick={() => setEditHome(true)}>
                  Change
                </button>
                <button type="button" className="btn-secondary btn-small" onClick={() => setHomeStation(null)}>
                  Remove
                </button>
              </span>
            </div>
          ) : (
            <button type="button" className="btn-secondary" onClick={() => setEditHome(true)}>
              Set home station
            </button>
          )}
        </Row>
        {editHome && <HomeStation current={home} onSet={setHomeStation} onClose={() => setEditHome(false)} />}
        <Row title="AFMAN Chapter 3" help="Applies the Chapter 3 exceptions in the Packaging Guide and Shipper's Declaration.">
          <Chapter3Toggle compact />
        </Row>
      </section>

      <section className="calc-card settings-card" aria-labelledby="set-display">
        <h2 id="set-display">Display</h2>
        <Row title="Text size" help="Makes text larger across HazRef. Your browser's zoom works too.">
          <Choice name="Text size" value={settings.textSize} onChange={(v) => update({ textSize: v })} options={Object.entries(TEXT_SIZES).map(([k, t]) => [k, t.label])} />
        </Row>
        <Row title="Shipper's Declaration borders" help="Red hatched borders on the printed and saved form, as on the DAF Form 7507 / DOT form.">
          <label className="settings-check">
            <input type="checkbox" checked={redBorders} onChange={(e) => toggleRedBorders(e.target.checked)} /> Red borders
          </label>
        </Row>
        {!installed && platform !== "desktop" && (
          <Row title="Home screen reminder" help="The bar at the bottom of the page on phones.">
            <label className="settings-check">
              <input type="checkbox" checked={settings.installHint} onChange={(e) => update({ installHint: e.target.checked })} /> Show it
            </label>
          </Row>
        )}
        {account.enabled && !account.username && (
          <Row title="Account invitation" help="The window that offers to create an account when you open HazRef.">
            <label className="settings-check">
              <input type="checkbox" checked={settings.accountPrompt} onChange={(e) => update({ accountPrompt: e.target.checked })} /> Show it
            </label>
          </Row>
        )}
      </section>

      <SavedData />

      <section className="calc-card settings-card" aria-labelledby="set-about">
        <h2 id="set-about">About the data</h2>
        <ul className="settings-about">
          <li>
            <CfrDataStatus />
          </li>
          <li>
            <AfmanDataStatus />
          </li>
        </ul>
        <p className="calc-intro">HazRef is a study and reference aid. Always confirm against the current official regulation before shipping.</p>
        <button type="button" className="btn-secondary" onClick={() => window.location.reload()}>
          Reload for the latest version
        </button>
      </section>
    </div>
  );
};

export default Settings;
