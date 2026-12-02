import React, { useState } from "react";
import { cylinderNeedsOuter } from "../utils/packaging";

// "Cylinders in a box: is the box the package or an overpack?" in plain words, with
// pictures of what to look for and a few yes/no questions that pick the answer.
// AFMAN 24-604 A3.3.2.3, A3.3.2.7, A14.3.7, Attachment 1 (overpack); 49 CFR §§ 171.8, 173.25, 173.301.

const steel = { body: "#5b7fa6", edge: "#2d4560", shine: "#8fb0d3" };

/** A cylinder standing up, with its valve capped or bare. */
const CylinderPicture = ({ capped, title }) => (
  <svg viewBox="0 0 120 170" className="cylhelp-pic" role="img" aria-label={title}>
    <title>{title}</title>
    {/* body and shoulder */}
    <path d="M30 60 Q30 40 60 38 Q90 40 90 60 L90 158 Q90 164 84 164 L36 164 Q30 164 30 158 Z" fill={steel.body} stroke={steel.edge} strokeWidth="1.5" />
    <rect x="38" y="62" width="6" height="94" fill={steel.shine} opacity="0.6" />
    {/* neck and valve */}
    <rect x="52" y="28" width="16" height="12" fill="#8c949c" stroke="#454c53" />
    {capped ? (
      <>
        {/* screw-on valve protection cap */}
        <path d="M44 34 L44 12 Q44 4 60 4 Q76 4 76 12 L76 34 Z" fill="#9aa5b1" stroke="#454c53" strokeWidth="1.5" />
        <circle cx="60" cy="20" r="4" fill="#fff" stroke="#454c53" />
        <text x="60" y="52" textAnchor="middle" fontSize="8" fill="#fff" fontWeight="700">CAP ON</text>
      </>
    ) : (
      <>
        {/* bare valve with handwheel and outlet */}
        <rect x="55" y="14" width="10" height="16" fill="#c9a227" stroke="#6b5410" />
        <rect x="65" y="19" width="12" height="6" fill="#c9a227" stroke="#6b5410" />
        <ellipse cx="60" cy="11" rx="12" ry="3.5" fill="#333" />
        <text x="60" y="52" textAnchor="middle" fontSize="8" fill="#fff" fontWeight="700">BARE VALVE</text>
      </>
    )}
  </svg>
);

/** The shoulder of a cylinder with its stamped markings, the specification called out. */
const StampPicture = () => (
  <svg viewBox="0 0 260 110" className="cylhelp-stamp" role="img" aria-label="Cylinder shoulder stamped DOT-3AA2015, a serial number, the maker's mark and a retest date">
    <path d="M10 100 Q20 30 130 22 Q240 30 250 100 Z" fill={steel.body} stroke={steel.edge} strokeWidth="1.5" />
    <rect x="118" y="2" width="24" height="22" fill="#8c949c" stroke="#454c53" />
    <g fontFamily="monospace" fontSize="12" fill="#fff" fontWeight="700">
      <text x="62" y="58">DOT-3AA2015</text>
      <text x="62" y="74">K123456  ABC</text>
      <text x="62" y="90">05 A 22</text>
    </g>
    <rect x="58" y="46" width="34" height="16" fill="none" stroke="#ffd23f" strokeWidth="2" rx="2" />
    <text x="20" y="40" fontSize="9" fill="#fff">spec →</text>
  </svg>
);

const Choice = ({ value, onPick, options, name }) => (
  <div className="cylhelp-choices" role="radiogroup" aria-label={name}>
    {options.map(([v, label]) => (
      <button key={v} type="button" role="radio" aria-checked={value === v} className={value === v ? "on" : ""} onClick={() => onPick(v)}>
        {label}
      </button>
    ))}
  </div>
);

/** The answer the questions lead to: "outer", "overpack", "ask" or null (not answered yet). */
export function cylinderBoxAnswer({ spec, capped, ready }) {
  if (cylinderNeedsOuter(spec)) return "outer";
  if (capped === "no") return "outer";
  if (capped === "unsure") return "ask";
  if (capped === "yes" && ready === "yes") return "overpack";
  if (capped === "yes" && ready === "no") return "outer";
  if (capped === "yes" && ready === "unsure") return "ask";
  return null;
}

const CylinderBoxHelp = ({ spec, regKey, onUse, open }) => {
  const [capped, setCapped] = useState("");
  const [ready, setReady] = useState("");
  const forced = cylinderNeedsOuter(spec);
  const answer = cylinderBoxAnswer({ spec, capped, ready });
  const afman = regKey === "afman";

  return (
    <details className="battery-help cylhelp wide" open={open}>
      <summary>Not sure? How to tell if the box is the package or an overpack</summary>

      <p>
        <strong>What's an overpack?</strong> A box you put <em>already finished</em> packages into, just to keep them together and make them
        easier to handle. Each cylinder inside could ship on its own. The box adds nothing to their safety; it only groups them.
      </p>
      <p>
        <strong>When is the box the package?</strong> When the cylinders <em>need</em> the box to be safe to ship: the box is what protects
        the valves, or the cylinder type always has to travel in an outer box.
      </p>

      <div className="cylhelp-pics">
        <figure>
          <CylinderPicture capped title="Cylinder with a screw-on valve cap" />
          <figcaption>Valve cap screwed on (or a fixed collar/guard around the valve): the cylinder protects itself.</figcaption>
        </figure>
        <figure>
          <CylinderPicture capped={false} title="Cylinder with a bare, unprotected valve" />
          <figcaption>Bare valve, nothing around it: the box has to protect it, so the box is the package.</figcaption>
        </figure>
        <figure>
          <StampPicture />
          <figcaption>
            The specification is stamped on the shoulder, e.g. <code>DOT-3AA2015</code> = DOT 3AA. Pick it in “Cylinder specification”.
          </figcaption>
        </figure>
      </div>

      <ol className="cylhelp-steps">
        <li>
          <strong>Read the stamp on the shoulder.</strong>{" "}
          {spec ? (
            forced ? (
              <span className="cylhelp-result outer">
                {spec} cylinders must always travel in a strong outer box, so the box is the package. You're done.
              </span>
            ) : (
              <span>
                {spec}: this type doesn't need a box on its own. Go on to step 2.
              </span>
            )
          ) : (
            <span>Choose it in “Cylinder specification” above. DOT 3E, 3HT, 39, 2P, 2Q and 4D-type always need an outer box.</span>
          )}
        </li>
        {!forced && (
          <li>
            <strong>Does every cylinder have its own valve cap, collar or guard on it?</strong>
            <Choice
              name="Valve cap or guard on each cylinder"
              value={capped}
              onPick={(v) => {
                setCapped(v);
                setReady("");
              }}
              options={[
                ["yes", "Yes, every one"],
                ["no", "No, the valves are bare"],
                ["unsure", "I can't tell"],
              ]}
            />
          </li>
        )}
        {!forced && capped === "yes" && (
          <li>
            <strong>Could each cylinder ship by itself, just as it is?</strong> That means each one already has its shipping name, UN number
            and hazard label on it, and the box only holds them together.
            <Choice
              name="Each cylinder ready to ship on its own"
              value={ready}
              onPick={setReady}
              options={[
                ["yes", "Yes, the box only groups them"],
                ["no", "No, the box is built to protect them"],
                ["unsure", "Not sure"],
              ]}
            />
          </li>
        )}
      </ol>

      {answer && (
        <div className={`cylhelp-answer ${answer}`} role="status">
          {answer === "overpack" && (
            <p>
              <strong>It's an overpack.</strong> Put the red “OVERPACK” label on the box (letters at least ½ in high), repeat the shipping
              name, UN number{afman ? ", addresses" : ""} and hazard labels on the box, and keep them on each cylinder too. The
              declaration lists the cylinders and says “Overpack Used”.
            </p>
          )}
          {answer === "outer" && (
            <p>
              <strong>The box is the package.</strong> Mark and label the box (shipping name, UN number, addresses, hazard labels). No
              “OVERPACK” label. The declaration lists the box: “1 Wooden box × (total gas) kg”.
            </p>
          )}
          {answer === "ask" && (
            <p>
              <strong>Check before you ship.</strong> Look under the cap area or ask whoever filled or built the box. If you still can't
              tell, treat the box as the package (the safer choice: it still gets every mark and label) and ask your certifying official.
            </p>
          )}
          {answer !== "ask" && !forced && (
            <button type="button" className="decl-secondary" onClick={() => onUse(answer)}>
              Use this answer
            </button>
          )}
          {answer === "ask" && (
            <button type="button" className="decl-secondary" onClick={() => onUse("outer")}>
              Treat the box as the package for now
            </button>
          )}
        </div>
      )}

      <table className="cylhelp-table">
        <thead>
          <tr>
            <th scope="col"></th>
            <th scope="col">Box is the package</th>
            <th scope="col">Overpack</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Why the box is there</th>
            <td>Protects the valves, or the cylinder type requires it</td>
            <td>Only to hold ready-to-ship cylinders together</td>
          </tr>
          <tr>
            <th scope="row">Valve caps or guards</th>
            <td>Not needed (the box does the job)</td>
            <td>On every cylinder</td>
          </tr>
          <tr>
            <th scope="row">On the box</th>
            <td>Shipping name, UN number, addresses, labels</td>
            <td>The same, plus the “OVERPACK” label</td>
          </tr>
          <tr>
            <th scope="row">On each cylinder</th>
            <td>Its stamped specification</td>
            <td>Stamp, plus its own shipping name, UN number and labels</td>
          </tr>
          <tr>
            <th scope="row">Declaration</th>
            <td>1 Wooden box × 50 kg</td>
            <td>2 Cylinders × 25 kg, Overpack Used</td>
          </tr>
        </tbody>
      </table>
      <p className="battery-doc">
        {afman
          ? "AFMAN 24-604: A3.3.2.3 (valve protection), A3.3.2.7 (cylinders that need an outer packaging), A14.3.7 (overpack marking), Table A17.1 Key 16.1.6."
          : "49 CFR: § 171.8 (overpack defined), § 173.25 (overpacks), § 173.301(a)(9) and (h) (outer packaging, valve protection)."}
      </p>
    </details>
  );
};

export default CylinderBoxHelp;
