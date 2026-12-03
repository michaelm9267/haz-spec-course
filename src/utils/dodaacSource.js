// Where DoDAAC queries are answered.
//
// REACT_APP_DODAAC_API set at build time (e.g. in .env.production):
//   the app asks the Cloudflare Worker in worker/, which queries the Turso database. Nothing big
//   is downloaded, and DoDAAC updates in Turso show up without redeploying the site.
// Not set (the default, and in tests):
//   the browser downloads public/data/DODAACs.sqlite once and queries it locally (works offline).
//
// Both run the same queries (utils/dodaacQueries.js), so results are identical.

import { loadDodaacDb, queryFor, runSync } from "./dodaac";

export const DODAAC_API = (process.env.REACT_APP_DODAAC_API || "").trim().replace(/\/+$/, "");
export const remoteDodaacs = Boolean(DODAAC_API);

// ZIP code locations (for "nearby" on the local copy, and the map point of a typed ZIP)
let pointsPromise;
export const loadZipPoints = () => {
  if (!pointsPromise) {
    pointsPromise = import("../data-file/dodaac-zip-points.json").then((m) => m.default || m);
    pointsPromise.catch(() => {
      pointsPromise = undefined;
    });
  }
  return pointsPromise;
};

// recent answers, so paging back and retyping are instant
const cache = new Map();
const CACHE_MAX = 300;
const remember = (key, value) => {
  cache.set(key, value);
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
  return value;
};

// set when the DoDAAC service fails; the app then falls back to the local file
let serviceDown = false;
export const dodaacServiceDown = () => serviceDown;

const clean = (args) => Object.fromEntries(Object.entries(args || {}).filter(([, v]) => v !== undefined && v !== null && v !== ""));

/**
 * Run a named DoDAAC query (see queryFor in utils/dodaacQueries.js): lookup {code},
 * page {q, page}, search {q, limit, offset}, count {q}, popular {limit}, inZip {zip, limit},
 * nearby {lat, lon, limit}. Resolves to the query's result.
 */
export async function queryDodaacs(op, args = {}, { fetchImpl = typeof fetch === "function" ? fetch : undefined } = {}) {
  const a = clean(args);
  const key = JSON.stringify([op, a]);
  if (cache.has(key)) return cache.get(key);
  if (remoteDodaacs && !serviceDown) {
    const url = new URL(`${DODAAC_API}/${op}`);
    Object.entries(a).forEach(([k, v]) => url.searchParams.set(k, String(v)));
    let res;
    try {
      res = await fetchImpl(url.toString());
    } catch (e) {
      res = null; // offline, or the service can't be reached
    }
    if (res && res.ok) return remember(key, (await res.json()).result);
    if (res && res.status < 500 && res.status !== 404) {
      throw new Error(res.status === 429 ? "Too many DoDAAC searches; wait a moment and try again." : `The DoDAAC service answered ${res.status}.`);
    }
    // the service is down or unreachable: use the local copy for the rest of this visit
    serviceDown = true;
  }
  const [db, points] = await Promise.all([loadDodaacDb(), op === "nearby" ? loadZipPoints() : null]);
  return remember(key, runSync(db, queryFor(op, a, points)));
}
