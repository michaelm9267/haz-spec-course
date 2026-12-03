import React, { useEffect, useMemo, useState } from "react";
import DodaacPicker, { dodaacLabel } from "./DodaacPicker";
import { loadZipPoints, remoteDodaacs } from "../utils/dodaacSource";
import { milesBetween } from "../utils/dodaac";
import { useDodaacQuery } from "./useDodaacQuery";
import { homeShipperFromDodaac } from "../utils/declaration";
import { compileQuery, searchTitle } from "../utils/wildcard";
import { DODAAC_SCOPES, dodaacAddressFields } from "../utils/searchScopes";

/**
 * Asks the browser for the user's location once. The position is used in this page only, to
 * find nearby DoDAACs in the bundled ZIP table; it is never sent anywhere.
 * status: "asking" | "found" | "denied" | "unavailable"
 */
const useLocation = () => {
  const [state, setState] = useState(() => ({ status: typeof navigator !== "undefined" && navigator.geolocation ? "asking" : "unavailable", here: null }));
  useEffect(() => {
    if (state.status !== "asking") return;
    let live = true;
    const ask = () =>
      navigator.geolocation.getCurrentPosition(
        (pos) => live && setState({ status: "found", here: [pos.coords.latitude, pos.coords.longitude] }),
        (err) => live && setState({ status: err && err.code === 1 ? "denied" : "unavailable", here: null }),
        { enableHighAccuracy: false, timeout: 15000, maximumAge: 60 * 60 * 1000 }
      );
    // don't prompt again if the user has already said no
    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "geolocation" })
        .then((p) => (p.state === "denied" ? live && setState({ status: "denied", here: null }) : ask()))
        .catch(ask);
    } else ask();
    return () => {
      live = false;
    };
  }, [state.status]);
  return state;
};

/** The center of the ZIP code nearest a point (the point itself is never used further). */
const nearestZipCenter = (points, here) => {
  let best = null;
  let bestMiles = Infinity;
  Object.values(points).forEach((p) => {
    const m = milesBetween(here, p);
    if (m < bestMiles) {
      best = p;
      bestMiles = m;
    }
  });
  return best;
};

const where = (a) => [a.city, a.state || a.country, a.zip].filter(Boolean).join(" ");

const Suggestions = ({ title, list, onPick }) =>
  list.length > 0 && (
    <>
      <h3 className="home-group">{title}</h3>
      <ul className="home-list">
        {list.map((a) => (
          <li key={a.dodaac}>
            <button type="button" className="home-option" onClick={() => onPick(a)}>
              <span className="cls">{a.dodaac}</span>
              <span className="home-option-name">
                {dodaacLabel(a)}
                <small>
                  {where(a)}
                  {a.miles !== undefined && ` · ${a.miles < 1 ? "under 1" : Math.round(a.miles)} mi`}
                </small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );

/**
 * "Set your home station": the user types their duty ZIP (and is shown DoDAACs near where
 * they are), and the DoDAAC they pick becomes the default shipper for new declarations.
 */
const HomeStation = ({ current, onSet, onClose }) => {
  const [zip, setZip] = useState("");
  const [points, setPoints] = useState(null);
  useEffect(() => {
    let live = true;
    loadZipPoints()
      .then((p) => live && setPoints(p))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  const location = useLocation();

  const [narrow, setNarrow] = useState("");
  const z = zip.replace(/\D/g, "");
  // a base can have dozens of DoDAACs in one ZIP (JBER: 80+): list them all, by unit name
  const zipQuery = useDodaacQuery("inZip", { zip: z, limit: z.length === 5 ? 200 : 25 }, z.length >= 3);
  const inZip = useMemo(() => [...(zipQuery.data || [])].sort((a, b) => dodaacLabel(a).localeCompare(dodaacLabel(b))), [zipQuery.data]);
  // around the typed ZIP when it's on the map, otherwise around the user
  const center = z.length === 5 ? points?.[z] || null : z.length ? null : location.here;
  // Only the center of the nearest ZIP code is used (and, with the DoDAAC service, sent), never
  // the exact location.
  const spot = useMemo(() => (points && center ? nearestZipCenter(points, center) : null), [points, center]);
  const nearQuery = useDodaacQuery("nearby", spot ? { lat: spot[0], lon: spot[1], limit: 200 } : {}, Boolean(spot));
  const near = useMemo(() => {
    const shown = new Set(inZip.map((a) => a.dodaac));
    return (nearQuery.data || []).filter((a) => !shown.has(a.dodaac)).slice(0, 100);
  }, [nearQuery.data, inZip]);
  const error = zipQuery.error || nearQuery.error;
  const loading = zipQuery.loading || nearQuery.loading;
  const db = !error;
  // narrow long lists by unit, code or any DoDAAC field (unit:*LRS*, dodaac:FB*)
  const m = compileQuery(narrow, DODAAC_SCOPES);
  const keep = (list) => (m ? list.filter((a) => m.test(dodaacAddressFields(a))) : list);
  const many = inZip.length + near.length > 12;

  const pick = (a) => onSet(homeShipperFromDodaac(a));

  return (
    <section className="calc-card home-station no-print" role="dialog" aria-labelledby="home-station-title">
      <h2 id="home-station-title">{current ? "Change your home station" : "Set your home station"}</h2>
      <p className="compat-intro">
        Enter your duty ZIP code and pick your unit's DoDAAC. It becomes the default shipper on new declarations (name and address, phone, DSN,
        {" "}airport of departure or origin, and the place on the certification), and fills this one. It's kept in this browser; you can change it any time.
      </p>
      <label className="decl-field home-zip">
        <span>Duty ZIP code</span>
        <input
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={10}
          value={zip}
          onChange={(e) => setZip(e.target.value)}
          placeholder="e.g. 99506 or 09094"
          autoFocus
        />
      </label>

      <div className="home-results" aria-live="polite">
        {error && <p className="note">{error.message || "Couldn't load the DoDAAC database."}</p>}
        {!error && loading && <p className="status">{remoteDodaacs ? "Looking up DoDAACs…" : "Loading DoDAAC database…"}</p>}
        {db && (
          <>
            {(many || narrow) && (
              <label className="decl-field home-narrow">
                <span>Narrow this list</span>
                <input
                  type="search"
                  value={narrow}
                  onChange={(e) => setNarrow(e.target.value)}
                  placeholder="Unit or code, e.g. LRS, 773, unit:*LRS*"
                  title={searchTitle(DODAAC_SCOPES)}
                />
              </label>
            )}
            <Suggestions title={`In ZIP ${z} (${keep(inZip).length})`} list={keep(inZip)} onPick={pick} />
            <Suggestions title={`${z ? `Near ZIP ${z}` : "Near your current location"} (${keep(near).length})`} list={keep(near)} onPick={pick} />
            {narrow && !keep(inZip).length && !keep(near).length && (inZip.length > 0 || near.length > 0) && <p className="note">None of these match “{narrow}”.</p>}
            {z.length >= 3 && !loading && !inZip.length && !near.length && (
              <p className="note">No DoDAACs found in or near {z}. Check the ZIP, or search by code, unit or base below.</p>
            )}
            {!z && location.status === "asking" && <p className="status">Finding DoDAACs near you… (allow location access to see them)</p>}
            {!z && location.status === "found" && !near.length && points && !loading && <p className="note">No DoDAACs within 75 miles of your location. Enter your duty ZIP.</p>}
          </>
        )}
        {!z && (location.status === "denied" || location.status === "unavailable") && (
          <p className="q-disclaimer">Location isn't available, so enter your duty ZIP to see DoDAACs there.</p>
        )}
      </div>

      <DodaacPicker label="Or find your DoDAAC by code, unit or base" placeholder="Or search by DoDAAC, unit or base" onPick={pick} />
      <p className="q-disclaimer">
        Your location is used only on this page to list nearby DoDAACs. It isn't saved, and your exact position isn't sent anywhere
        {remoteDodaacs ? " (only the center of the nearest ZIP code goes to the DoDAAC service)" : ""}.
      </p>
      <div className="home-actions">
        <button type="button" className="decl-secondary" onClick={onClose}>
          {current ? "Cancel" : "Not now"}
        </button>
      </div>
    </section>
  );
};

export default HomeStation;
