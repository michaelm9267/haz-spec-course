import React from "react";
import { FEDEX_GENERAL, FEDEX_GROUND, FEDEX_LINKS, SERVICE_NAMES } from "../utils/fedex";

const SOURCES = {
  express: (
    <>
      the FedEx Express variations (<a href={FEDEX_LINKS.express} target="_blank" rel="noreferrer">FX list</a>)
    </>
  ),
  ground: (
    <>
      the <a href={FEDEX_LINKS.ground} target="_blank" rel="noreferrer">FedEx Ground Hazardous Materials Table</a> (as of {FEDEX_GROUND.asOf})
    </>
  ),
};

/**
 * "FedEx shipment" checkbox (49 CFR and IATA): adds FedEx's own, stricter rules to the warnings.
 * general: also list the rules that apply to every package on that service.
 */
const FedexToggle = ({ checked, onChange, service, general }) => (
  <div className="decl-checkbox wide fedex-toggle">
    <label>
      <input type="checkbox" checked={checked} onChange={onChange} /> FedEx shipment
    </label>
    <small>
      {!checked
        ? "Tick to add FedEx's own packaging and acceptance rules, which can be stricter than the regulation."
        : service
          ? <>Checking against {SOURCES[service]} for {SERVICE_NAMES[service]} ({service === "express" ? "air" : "highway"}).</>
          : "FedEx doesn't move rail or vessel shipments: choose Highway (FedEx Ground) or Air (FedEx Express)."}
    </small>
    {general && checked && service && (
      <ul className="fedex-general">
        {FEDEX_GENERAL[service].map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
    )}
  </div>
);

export default FedexToggle;
