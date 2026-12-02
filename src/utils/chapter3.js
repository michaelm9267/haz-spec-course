// AFMAN 24-604 Chapter 3: tactical, contingency or emergency airlift (and exercises).
//
// Chapter 3 is a set of procedural exceptions for validated operational requirements. It
// only applies when approved (3.2) and never to contract/commercial airlift (3.3.8),
// aeromedical evacuation (3.3.7) or flights with seats released to non-participants (3.6).
// The rule changes themselves live in the attachments that refer back to it:
//   fuel in tank       A3.3.3.4, A7.11.2.2, A13.4.2.5–A13.4.2.6, A13.4.3.4, A13.20.2.2
//   unpackaged explosives  A5.2, A14.4.1.5, A17.5.1.2, Key 17.1.7
//   lithium batteries  3.5.1.6, A13.7.2.1, A13.8.3, A13.9.3
//   compatibility      A18.4
//   declaration        A17.3 (two copies, TCN, WORLDWIDE MOBILITY, one SDDG per TCN), 3.5.1.10
//   passengers         3.6, A22.1.4–A22.1.5
// This module holds the shared "Chapter 3 mission" setting and the reference text.

import { useCallback, useEffect, useState } from "react";

const KEY = "hazref.afman.chapter3";
const EVENT = "hazref-chapter3";

export const loadChapter3 = () => {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};

export const saveChapter3 = (on) => {
  try {
    if (on) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
    // storage unavailable: the setting lasts for this page only
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: Boolean(on) }));
};

/** [on, setOn]: the Chapter 3 setting, shared by every page that shows it. */
export function useChapter3() {
  const [on, setOn] = useState(loadChapter3);
  useEffect(() => {
    const sync = (e) => setOn(typeof e.detail === "boolean" ? e.detail : loadChapter3());
    window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
  }, []);
  const set = useCallback((value) => {
    setOn(Boolean(value));
    saveChapter3(value);
  }, []);
  return [on, set];
}

/** Conditions that must all be true before Chapter 3 may be used. */
export const CHAPTER3_CONDITIONS = [
  { text: "A validated operational requirement, approved in the OPlan or by the COCOM, or by USTRANSCOM DDOC for missions not in the OPlan.", cite: "3.2.1–3.2.2" },
  { text: "Chapter 3 approval is in the mission execution documents (e.g. GDSS Mission Detail / Form 59, Flight Advisory).", cite: "3.3.1" },
  { text: "Military organic aircraft only: never contract or commercial airlift (those use DOT-SP 7573 / 9232, Attachment 23).", cite: "3.3.8" },
  { text: "Not a redeployment, unless mission readiness is affected.", cite: "3.3.3" },
  { text: "No hazardous cargo on aeromedical evacuation missions (field commander may allow casualties only in extreme circumstances).", cite: "3.3.7" },
  { text: "Only unit participants aboard: if passenger seats are released to non-participants, cargo can't be prepared under Chapter 3.", cite: "3.6, A22.1.5" },
  { text: "Exercises: only when in the exercise OPlan, and unpackaged explosives or Chapter 3 compatibility only when there's intent to use or fire them.", cite: "3.2.3, 3.5.1.8, A18.4" },
];

/** What Chapter 3 changes, in plain words. */
export const CHAPTER3_CHANGES = [
  { text: "Vehicles: each fuel tank up to ¾ full (½ on the cargo ramp or on a KC-10, KC-135 or KC-46). Boats on trailers or pallets: integral tanks up to ¾.", cite: "A13.4.2.5–A13.4.2.6" },
  { text: "Wheeled engine-powered SE: up to ½ tank (Hobart-86: ¼, filler neck forward). Engines and generators that are part of an M-Series vehicle: ½ tank. Non-wheeled SE: still 500 mL.", cite: "A7.11.2.2, A13.20.2.2, A13.4.3.4" },
  { text: "Explosives may be unpackaged on airdrop platforms, in approved racks or tactical vehicles, or secured in freight containers; Key 17 reads “A5.2”.", cite: "A5.2, Key 17.1.7" },
  { text: "Incompatible materials may share the aircraft when separated as far as possible, no waiver needed; five A18.4 restrictions still apply.", cite: "A18.4" },
  { text: "Basic combat load / individual issue may be hand carried out of its packaging; spare lithium batteries hand carried need no UN packaging; no Shipper's Declaration for those.", cite: "3.5, A13.7.2.1, A17.3.3" },
  { text: "Shipper's Declaration: two signed copies, TCN in Key 5, “WORLDWIDE MOBILITY” for a classified shipper, consignee, departure or destination, one declaration for several materials under one TCN.", cite: "A17.3" },
  { text: "Unit participants aren't passengers, so Cargo Aircraft Only material may move with them.", cite: "3.6, A22.1.4" },
];

export const CITE = (p) => `AFMAN 24-604, ${p}`;
