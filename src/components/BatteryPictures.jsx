import React from "react";

// Illustrations for "How do I tell which battery it has?": each one shows the feature
// that identifies the type, with a red callout. Drawn, not photographed, so the
// identifying detail is obvious and nothing needs licensing.

const INK = "#1f2933";
const CALL = "#c0392b";

/** Red callout: a dot on the feature, a line, and the words. */
const Callout = ({ x, y, tx, ty, text, anchor = "start" }) => (
  <g>
    <line x1={x} y1={y} x2={tx} y2={ty} stroke={CALL} strokeWidth="1.5" />
    <circle cx={x} cy={y} r="3" fill={CALL} />
    <text x={tx + (anchor === "start" ? 3 : -3)} y={ty + 4} fontSize="10" fontWeight="700" fill={CALL} textAnchor={anchor}>
      {text}
    </text>
  </g>
);

const Terminal = ({ x, sign }) => (
  <g>
    <rect x={x - 7} y={26} width="14" height="12" rx="2" fill="#9aa5b1" stroke={INK} />
    <text x={x} y={22} fontSize="10" fontWeight="700" textAnchor="middle" fill={INK}>
      {sign}
    </text>
  </g>
);

/** Box-shaped lead-acid battery body (front and top). */
const Block = ({ fill, top, children }) => (
  <g>
    <path d="M30 50 L48 38 H178 L160 50 Z" fill={top} stroke={INK} />
    <path d="M160 50 L178 38 V118 L160 130 Z" fill={fill} stroke={INK} opacity="0.85" />
    <rect x="30" y="50" width="130" height="80" fill={fill} stroke={INK} />
    {children}
  </g>
);

const Wet = () => (
  <svg viewBox="0 0 240 140" role="img" aria-label="Flooded lead-acid battery with removable vent caps on top">
    <Block fill="#3b3f46" top="#5a606b">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <g key={i}>
          <ellipse cx={58 + i * 17} cy={44} rx="6" ry="3" fill="#f4c542" stroke={INK} />
          <line x1={54 + i * 17} y1={44} x2={62 + i * 17} y2={44} stroke={INK} />
        </g>
      ))}
      <rect x="40" y="66" width="110" height="40" fill="#fff" stroke={INK} />
      <text x="95" y="80" fontSize="9" fontWeight="800" textAnchor="middle" fill={INK}>
        LEAD ACID
      </text>
      <text x="95" y="92" fontSize="7" textAnchor="middle" fill={INK}>
        DANGER — SULFURIC ACID
      </text>
      <text x="95" y="101" fontSize="7" textAnchor="middle" fill={INK}>
        CAUSES SEVERE BURNS
      </text>
    </Block>
    <Terminal x={44} sign="−" />
    <Terminal x={150} sign="+" />
    <Callout x={109} y={42} tx={190} ty={14} text="Removable caps" anchor="end" />
  </svg>
);

const NonSpillable = () => (
  <svg viewBox="0 0 240 140" role="img" aria-label="Sealed AGM battery with a smooth top and a NON-SPILLABLE marking">
    <Block fill="#1f3f6e" top="#2f5b97">
      <rect x="40" y="62" width="110" height="48" fill="#fff" stroke={INK} />
      <text x="95" y="77" fontSize="9" fontWeight="800" textAnchor="middle" fill={INK}>
        AGM • SEALED
      </text>
      <text x="95" y="90" fontSize="8.5" fontWeight="800" textAnchor="middle" fill={CALL}>
        NON-SPILLABLE
      </text>
      <text x="95" y="102" fontSize="7" textAnchor="middle" fill={INK}>
        VRLA • 12V
      </text>
    </Block>
    <Terminal x={44} sign="−" />
    <Terminal x={150} sign="+" />
    <Callout x={104} y={44} tx={232} ty={14} text="Smooth sealed top" anchor="end" />
    <Callout x={140} y={88} tx={200} ty={124} text="Marking" />
  </svg>
);

const NiCd = () => (
  <svg viewBox="0 0 240 140" role="img" aria-label="Nickel-cadmium battery: steel case of individual cells, each with a filler cap">
    <rect x="30" y="34" width="150" height="96" rx="4" fill="#8c949c" stroke={INK} />
    {[0, 1, 2, 3, 4].map((c) =>
      [0, 1].map((r) => (
        <g key={`${c}-${r}`}>
          <rect x={38 + c * 28} y={40 + r * 24} width="24" height="20" fill="#b9c2cc" stroke={INK} />
          <circle cx={50 + c * 28} cy={50 + r * 24} r="4" fill="#f4c542" stroke={INK} />
        </g>
      ))
    )}
    <rect x="40" y="92" width="130" height="30" fill="#fff" stroke={INK} />
    <text x="105" y="105" fontSize="9" fontWeight="800" textAnchor="middle" fill={INK}>
      Ni-Cd 24V
    </text>
    <text x="105" y="116" fontSize="7" textAnchor="middle" fill={INK}>
      ALKALINE — POTASSIUM HYDROXIDE
    </text>
    <Callout x={134} y={50} tx={234} ty={20} text="Separate cells" anchor="end" />
  </svg>
);

const LithiumIon = () => (
  <svg viewBox="0 0 240 140" role="img" aria-label="Lithium-ion battery pack with a Wh rating and charge lights">
    <rect x="30" y="34" width="150" height="88" rx="14" fill="#2b2f36" stroke={INK} />
    <rect x="66" y="24" width="78" height="12" rx="3" fill="#4a505a" stroke={INK} />
    <rect x="44" y="48" width="122" height="46" rx="4" fill="#fff" stroke={INK} />
    <text x="105" y="63" fontSize="9" fontWeight="800" textAnchor="middle" fill={INK}>
      Li-ion 22.2V
    </text>
    <text x="105" y="79" fontSize="12" fontWeight="800" textAnchor="middle" fill={CALL}>
      98 Wh
    </text>
    <text x="105" y="89" fontSize="7" textAnchor="middle" fill={INK}>
      RECHARGEABLE
    </text>
    {[0, 1, 2, 3].map((i) => (
      <circle key={i} cx={84 + i * 14} cy={108} r="4" fill={i < 3 ? "#3cb371" : "#4a505a"} stroke={INK} />
    ))}
    <Callout x={128} y={76} tx={234} ty={60} text="Wh rating" anchor="end" />
    <Callout x={126} y={108} tx={234} ty={126} text="Charge lights" anchor="end" />
  </svg>
);

const LithiumMetal = () => (
  <svg viewBox="0 0 240 140" role="img" aria-label="BA-5590 lithium metal battery, olive drab, marked do not recharge">
    <rect x="40" y="30" width="120" height="100" rx="3" fill="#5b6b3a" stroke={INK} />
    <rect x="76" y="18" width="48" height="14" rx="3" fill="#3f4a28" stroke={INK} />
    <circle cx="90" cy="25" r="3" fill="#c9a227" />
    <circle cx="110" cy="25" r="3" fill="#c9a227" />
    <rect x="50" y="44" width="100" height="74" fill="#e9e4cf" stroke={INK} />
    <text x="100" y="58" fontSize="9" fontWeight="800" textAnchor="middle" fill={INK}>
      BA-5590/U
    </text>
    <text x="100" y="70" fontSize="6.5" textAnchor="middle" fill={INK}>
      LITHIUM SULFUR DIOXIDE
    </text>
    <text x="100" y="80" fontSize="6.5" textAnchor="middle" fill={INK}>
      Li-SO₂ • 7.2 g LITHIUM
    </text>
    <text x="100" y="96" fontSize="8.5" fontWeight="800" textAnchor="middle" fill={CALL}>
      DO NOT RECHARGE
    </text>
    <text x="100" y="108" fontSize="6.5" textAnchor="middle" fill={INK}>
      NSN 6135-01-…
    </text>
    <Callout x={146} y={94} tx={236} ty={70} text="Do not recharge" anchor="end" />
    <Callout x={140} y={78} tx={236} ty={120} text="Grams of lithium" anchor="end" />
  </svg>
);

const Cell = ({ x, y, w, h, label, color }) => (
  <g>
    <rect x={x + w / 2 - 4} y={y - 5} width="8" height="6" fill="#9aa5b1" stroke={INK} />
    <rect x={x} y={y} width={w} height={h} rx="4" fill={color} stroke={INK} />
    <rect x={x} y={y + h * 0.3} width={w} height={h * 0.4} fill="#fff" stroke={INK} />
    <text x={x + w / 2} y={y + h / 2 + 3} fontSize="8" fontWeight="800" textAnchor="middle" fill={INK}>
      {label}
    </text>
  </g>
);

const Dry = () => (
  <svg viewBox="0 0 240 140" role="img" aria-label="Dry cell batteries: AA, C and D cells and a 9 volt">
    <Cell x={26} y={40} w={26} h={84} label="AA" color="#c0392b" />
    <Cell x={60} y={40} w={26} h={84} label="AA" color="#c0392b" />
    <Cell x={96} y={52} w={40} h={72} label="C" color="#d4a017" />
    <Cell x={146} y={44} w={50} h={80} label="D" color="#2f5b97" />
    <rect x="204" y="64" width="28" height="56" rx="3" fill="#3b3f46" stroke={INK} />
    <text x="218" y="96" fontSize="8" fontWeight="800" textAnchor="middle" fill="#fff">
      9V
    </text>
    <text x="120" y="22" fontSize="10" fontWeight="700" textAnchor="middle" fill={CALL}>
      Standard sizes • Alkaline / NiMH
    </text>
  </svg>
);

export const BATTERY_PICTURES = {
  wet: Wet,
  nonSpillable: NonSpillable,
  wetAlkali: NiCd,
  lithiumIon: LithiumIon,
  lithiumMetal: LithiumMetal,
  dry: Dry,
};

/** The illustration for a battery type, or nothing. */
const BatteryPicture = ({ type, className = "battery-picture" }) => {
  const P = BATTERY_PICTURES[type];
  return P ? (
    <figure className={className}>
      <P />
    </figure>
  ) : null;
};

export default BatteryPicture;
