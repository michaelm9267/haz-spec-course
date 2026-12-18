// Pictures of vehicles, engines and machinery shipped as articles (UN3166, UN3528–UN3530):
// a silhouette that matches the asset named in the description ("10K AT Forklift",
// "NF-2D Light Cart", "UH-60 Black Hawk" …), or the entry's general picture when nothing matches.
// Side elevations use GROUND in a 400 × 300 view. Small drones also use plan views.
import { vents, tube, box, disc } from "./equipmentParts";
import { fleet } from "./fleetArt";
import { ceTools } from "./ceArt";
import { mheArt, counterbalance, cargoLoader, tug } from "./mheArt";
import { generatorArt } from "./generatorArt";
import { ageArt } from "./ageArt";
import { aviation } from "./aviationArt";
import React from "react";
import { findAsset } from "../data-file/assets";

export const GROUND = 252;

export const Wheel = ({ cx, cy, r }) => (
  <g>
    <circle cx={cx} cy={cy} r={r} fill="#2b2b2b" />
    <circle cx={cx} cy={cy} r={r * 0.55} fill="#9aa1aa" />
    {r >= 18 && [0, 60, 120, 180, 240, 300].map(angle =>
      <circle key={angle} transform={`rotate(${angle} ${cx} ${cy})`} cx={cx} cy={cy - r * 0.36} r={r * 0.06} fill="#444" />
    )}
    <circle cx={cx} cy={cy} r={r * 0.18} fill="#555" />
  </g>
);

// body colors: military green, flightline / AGE gray, construction yellow, civilian white
const TONES = {
  mil: { body: "#6b7b4b", dark: "#3d4630", trim: "#55623b" },
  age: { body: "#8f9aa5", dark: "#4d5966", trim: "#6f7b87" },
  ce: { body: "#e2a72e", dark: "#8a6416", trim: "#c48d1c" },
  civ: { body: "#e9ecef", dark: "#6c757d", trim: "#ced4da" },
};
const GLASS = "#cfe3ef";

const Tow = ({ x, y }) => (
  <g>
    <path d={`M${x} ${y} L${x + 40} ${y + 10}`} stroke="#555" strokeWidth="5" strokeLinecap="round" />
    <circle cx={x + 46} cy={y + 11} r="6" fill="none" stroke="#555" strokeWidth="3" />
  </g>
);

const LpgTank = ({ x, y, w = 70, vertical }) =>
  vertical ? (
    <g>
      <rect x={x} y={y} width="30" height={w} rx="13" fill="#e8e8e8" stroke="#555" />
      <text x={x + 15} y={y + w / 2 + 3} textAnchor="middle" fontSize="7" fontWeight="700" transform={`rotate(-90 ${x + 15} ${y + w / 2})`}>
        PROPANE
      </text>
    </g>
  ) : (
    <g>
      <rect x={x} y={y} width={w} height="22" rx="11" fill="#e8e8e8" stroke="#555" />
      <text x={x + w / 2} y={y + 15} textAnchor="middle" fontSize="8" fontWeight="700">
        LPG
      </text>
    </g>
  );

/* ---------------------------------------------------------------- vehicles */

const Truck = ({ t, gas }) => (
  <g>
    <rect x="40" y="140" width="205" height="82" rx="3" fill={t.body} stroke={t.dark} />
    {[0, 1, 2, 3].map((i) => (
      <line key={i} x1={70 + i * 45} y1="146" x2={70 + i * 45} y2="216" stroke={t.trim} />
    ))}
    <path d="M250 222 V128 H312 L342 168 V222 Z" fill={t.body} stroke={t.dark} />
    <path d="M258 136 H308 L330 166 H258 Z" fill={GLASS} stroke={t.dark} />
    <rect x="336" y="196" width="10" height="10" fill="#f2c14e" />
    <rect x="36" y="214" width="314" height="10" fill={t.dark} />
    {gas && <LpgTank x={150} y={205} w={80} />}
    <Wheel cx={88} cy={GROUND - 22} r={22} />
    <Wheel cx={142} cy={GROUND - 22} r={22} />
    <Wheel cx={300} cy={GROUND - 22} r={22} />
  </g>
);

const Tanker = ({ t, name }) => (
  <g>
    <rect x="40" y="132" width="206" height="80" rx="38" fill={t.body} stroke={t.dark} />
    {[95, 190].map((x) => (
      <line key={x} x1={x} y1="134" x2={x} y2="210" stroke={t.trim} strokeWidth="2" />
    ))}
    {/hemtt/i.test(name) && <Wheel cx={248} cy={230} r={22} />}
    <rect x="130" y="122" width="30" height="10" fill={t.dark} />
    <path d="M250 222 V128 H312 L342 168 V222 Z" fill={t.body} stroke={t.dark} />
    <path d="M258 136 H308 L330 166 H258 Z" fill={GLASS} stroke={t.dark} />
    <rect x="36" y="214" width="314" height="10" fill={t.dark} />
    <Wheel cx={88} cy={GROUND - 22} r={22} />
    <Wheel cx={142} cy={GROUND - 22} r={22} />
    <Wheel cx={300} cy={GROUND - 22} r={22} />
  </g>
);

/** HMMWV, JLTV, MRAP: a wide, low, boxy four-wheeler. */
const Humvee = ({ t, name }) => (
  <g>
    <path d="M46 222 V156 L70 146 H244 L292 154 L300 178 L352 188 V222 Z" fill={t.body} stroke={t.dark} />
    <path d="M168 152 H240 L282 158 L288 178 H168 Z" fill={GLASS} stroke={t.dark} />
    <line x1="168" y1="152" x2="168" y2="222" stroke={t.dark} />
    <line x1="110" y1="150" x2="110" y2="222" stroke={t.dark} />
    <rect x="342" y="196" width="10" height="8" fill="#f2c14e" />
    <rect x="40" y="212" width="318" height="12" fill={t.dark} />
    {tube("M242 154V210M182 186H194M251 186H260", 3, t.dark)}
    {/1151|1165/i.test(name) && box(142,132,80,14,t.dark)}
    {vents(302,192,30,3)}
    <Wheel cx={100} cy={GROUND - 26} r={26} />
    <Wheel cx={300} cy={GROUND - 26} r={26} />
  </g>
);

const Pickup = ({ t, name }) => (
  <g>
    <path d="M40 222 V178 H196 V128 H262 L292 170 H344 Q356 172 356 186 V222 Z" fill={t.body} stroke={t.dark} />
    <path d="M204 136 H258 L284 170 H204 Z" fill={GLASS} stroke={t.dark} />
    <line x1="40" y1="184" x2="196" y2="184" stroke={t.dark} />
    <rect x="348" y="190" width="8" height="8" fill="#f2c14e" />
    {/6-pax|crew/i.test(name) && <>
      {box(137,128,64,94,t.body)}{box(145,136,47,34,GLASS)}
      {tube("M137 128H199V220M137 128V220M147 181H162",2,t.dark)}
    </>}
    {tube("M207 181H224M41 216H68M332 217H359",4,t.dark)}
    {box(41,190,8,15,"#c4452a")}
    <Wheel cx={96} cy={GROUND - 24} r={24} />
    <Wheel cx={300} cy={GROUND - 24} r={24} />
  </g>
);

/** Van, bus, ambulance: one long box with windows. */
const Van = ({ t, name }) => (
  <g>
    <path d="M40 222 V112 H318 Q340 112 348 140 L356 176 V222 Z" fill={t.body} stroke={t.dark} />
    {[0, 1, 2, 3].map((i) => (
      <rect key={i} x={60 + i * 58} y="124" width="46" height="34" rx="3" fill={GLASS} stroke={t.dark} />
    ))}
    {/cargo/i.test(name) && <>
      {box(47,119,245,49,t.body)}
      {tube("M118 218V123H243V219M226 171H238",2,t.dark)}
    </>}
    <path d="M300 124 H322 Q336 124 342 146 L346 166 H300 Z" fill={GLASS} stroke={t.dark} />
    <Wheel cx={96} cy={GROUND - 24} r={24} />
    <Wheel cx={300} cy={GROUND - 24} r={24} />
  </g>
);

/** Forks on a carriage: the vertical shank and the tine along the ground, pointing right. */
const Forks = ({ x, color = "#2b2b2b" }) => (
  <g>
    <rect x={x} y="191" width="8" height="55" fill={color} />
    <path d={`M${x} 242 H392 L394 248 H${x} Z`} fill={color} />
  </g>
);

/** A grille backrest on the fork carriage. */
const Backrest = ({ x, y, w, h, color }) => (
  <g>
    <rect x={x} y={y} width={w} height={h} fill="none" stroke={color} strokeWidth="3" />
    {Array.from({ length: Math.floor(w / 7) }, (_, i) => (
      <line key={i} x1={x + 6 + i * 7} y1={y} x2={x + 6 + i * 7} y2={y + h} stroke={color} strokeWidth="2" />
    ))}
  </g>
);

/** Lugged rough-terrain tire. */
const Lugged = ({ cx, r }) => (
  <g>
    <circle cx={cx} cy={GROUND - r} r={r - 2.5} fill="#2b2b2b" stroke="#1e1e1e" strokeWidth="5" strokeDasharray="6 4" />
    <circle cx={cx} cy={GROUND - r} r={r - 3} fill="#2b2b2b" />
    <circle cx={cx} cy={GROUND - r} r={(r - 3) * 0.52} fill="#55623b" stroke="#3d4630" />
    <circle cx={cx} cy={GROUND - r} r={(r - 3) * 0.16} fill="#3d4630" />
  </g>
);

/**
 * 10K AT (all-terrain) forklift: articulated rough-terrain loader in military green, engine at
 * the rear, cab in the middle with a ladder, loader arms carrying the fork carriage and its tall
 * grille backrest, big lugged tires.
 */
const Fork10kAT = () => {
  const g = "#6b7b4b";
  const d = "#3d4630";
  return (
    <g>
      {/* engine hood with the rear grille */}
      <path d="M26 204 V130 Q26 118 40 118 H128 V204 Z" fill={g} stroke={d} />
      {[0, 1, 2, 3].map((i) => (
        <line key={i} x1={34 + i * 5} y1="128" x2={34 + i * 5} y2="196" stroke={d} strokeWidth="2" />
      ))}
      {/* frame */}
      <rect x="26" y="196" width="244" height="22" fill={d} />
      {/* cab */}
      <rect x="112" y="54" width="94" height="10" fill={d} />
      <path d="M118 58 V150 H200 V58" fill="none" stroke={d} strokeWidth="5" />
      <rect x="122" y="62" width="74" height="62" fill={GLASS} stroke={d} />
      <line x1="158" y1="62" x2="158" y2="124" stroke={d} strokeWidth="3" />
      <rect x="114" y="124" width="92" height="74" fill={g} stroke={d} />
      {tube("M130 95L136 120H153M176 121L188 98M180 94L194 101", 4)}
      {tube("M61 137H100M66 147H85", 4, d)}
      {/* ladder */}
      {[0, 1, 2, 3].map((i) => (
        <line key={i} x1="140" y1={208 + i * 10} x2="160" y2={208 + i * 10} stroke="#555" strokeWidth="2" />
      ))}
      <path d="M140 200 V240 M160 200 V240" stroke="#555" strokeWidth="2" />
      {/* loader arms to the carriage */}
      <path d="M200 136 C232 98 268 104 300 150" fill="none" stroke={g} strokeWidth="14" />
      <path d="M200 136 C232 98 268 104 300 150" fill="none" stroke={d} strokeWidth="1" />
      <path d="M198 165 L298 182" stroke={d} strokeWidth="6" />
      {/* carriage, backrest, forks */}
      <rect x="296" y="98" width="12" height="134" fill={g} stroke={d} />
      <Backrest x={308} y={98} w={52} h={52} color={d} />
      <rect x="306" y="150" width="54" height="46" fill={d} />
      <Forks x={320} color="#4a4a3a" />
      <Lugged cx={84} r={42} />
      <Lugged cx={248} r={44} />
    </g>
  );
};

/**
 * 10K standard forklift in military green: counterweight at the rear, enclosed cab, mast at the
 * front with the grille backrest, big front tires.
 */
const Fork10k = () => {
  const g = "#6b7b4b";
  const d = "#3d4630";
  return (
    <g>
      <path d="M28 226 V130 Q28 118 44 118 H92 V226 Z" fill={g} stroke={d} />
      <rect x="60" y="156" width="200" height="70" fill={g} stroke={d} />
      <rect x="176" y="204" width="30" height="10" fill="#f2c14e" stroke={d} />
      {/* enclosed cab */}
      <rect x="114" y="54" width="146" height="10" rx="3" fill={d} />
      <path d="M120 64 V158 M252 64 V158 M186 64 V158" stroke={d} strokeWidth="5" />
      <rect x="124" y="68" width="58" height="84" fill={GLASS} stroke={d} />
      <rect x="190" y="68" width="58" height="84" fill={GLASS} stroke={d} />
      {tube("M139 109L145 147H177M213 151L228 115M216 110L240 120", 6)}
      {vents(103, 168, 48, 5)}
      {/* mast, carriage, backrest, forks */}
      <rect x="262" y="57" width="10" height="187" fill="#4a4a3a" />
      <rect x="274" y="64" width="6" height="180" fill="#5d5d4a" />
      {disc(267, 63, 4, "#999")}
      <path d="M252 150 L266 120" stroke="#555" strokeWidth="4" />
      <Backrest x={282} y={104} w={44} h={46} color="#4a4a3a" />
      <rect x="280" y="150" width="46" height="46" fill="#4a4a3a" />
      <Forks x={300} color="#5d5d4a" />
      <Wheel cx={78} cy={GROUND - 26} r={26} />
      <Wheel cx={228} cy={GROUND - 34} r={34} />
    </g>
  );
};

/**
 * Warehouse-style forklift (6K, 4K), yellow with a black lower body: enclosed cab, black mast,
 * the backrest and forks (6K black; 4K yellow backrest and red forks), an LPG tank at the rear
 * when it runs on propane. `scale` shrinks it about the front wheel (the 4K is smaller).
 */
const ForkCab = ({ scale = 1, backrest = "#2b2b2b", forks = "#2b2b2b", tall = false, gas, body = "#f2c419", dark = "#7a6200" }) => (
  <g transform={scale === 1 ? undefined : `translate(220 ${GROUND}) scale(${scale}) translate(-220 ${-GROUND})`}>
    {/* body, counterweight, black skirt */}
    <path d="M36 226 V172 Q36 150 60 150 H110 V160 H270 V226 Z" fill={body} stroke={dark} />
    <rect x="70" y="210" width="200" height="22" fill="#222" />
    {gas && <LpgTank x={40} y={130} w={64} />}
    {/* enclosed cab */}
    <path d="M110 170 V70 Q110 60 122 60 H252 V170" fill={body} stroke={dark} strokeWidth="2" />
    <rect x="124" y="74" width="54" height="70" fill={GLASS} stroke={dark} />
    <rect x="186" y="74" width="58" height="70" rx="6" fill={GLASS} stroke={dark} />
    <rect x="194" y="150" width="40" height="20" rx="8" fill="#3a3a3a" />
    {tube("M135 108L141 140H169M207 142L224 111M213 106L235 116", 5)}
    {box(104, 49, 13, 12, "#f0a11d")}
    {vents(49, 161, 45, 5)}
    {tube("M252 75H264V92", 4)}
    {/* mast, carriage, backrest, forks */}
    <rect x="270" y="57" width="12" height="187" fill="#222" />
    <rect x="284" y="66" width="6" height="178" fill="#333" />
    {tall ? (
      <Backrest x={292} y={100} w={44} h={70} color={backrest} />
    ) : (
      <Backrest x={292} y={116} w={36} h={53} color={backrest} />
    )}
    <rect x="290" y="168" width="42" height="30" fill="#222" />
    <Forks x={306} color={forks} />
    <Wheel cx={88} cy={GROUND - 24} r={24} />
    <Wheel cx={236} cy={GROUND - 30} r={30} />
  </g>
);

/** UTV, ATV, MRZR, golf cart, motorcycle: open roll cage on a small chassis. */
const Utv = ({ t, name }) => (
  <g>
    <path d="M70 212 V188 H150 L170 170 H300 L340 192 V212 Z" fill={t.body} stroke={t.dark} />
    <path d="M150 188 L176 116 H274 L300 170" fill="none" stroke="#333" strokeWidth="5" strokeLinejoin="round" />
    <line x1="226" y1="116" x2="236" y2="170" stroke="#333" strokeWidth="4" />
    <rect x="186" y="152" width="30" height="18" rx="4" fill="#2b2b2b" />
    <rect x="70" y="170" width="70" height="18" fill={t.trim} stroke={t.dark} />
    {tube("M247 173L266 151M259 146L275 156",4)}
    {/mrzr 4|d4|alpha/i.test(name) && tube("M150 180L124 117H181M138 147L146 166H164",6)}
    {tube("M78 169V148H139V169",5,t.trim)}
    <Wheel cx={112} cy={GROUND - 26} r={26} />
    <Wheel cx={300} cy={GROUND - 26} r={26} />
  </g>
);

/** Tracked armored vehicle: hull, turret, gun, tracks. */
const Tracked = ({ t, name }) => (
  <g>
    <path d="M44 200 L64 164 H324 L352 200 Z" fill={t.body} stroke={t.dark} />
    <path d="M150 164 V140 H270 L290 164 Z" fill={t.body} stroke={t.dark} />
    <rect x="280" y="146" width="112" height="7" fill={t.dark} />
    <rect x="40" y="200" width="316" height="50" rx="25" fill="#3a3a3a" />
    {Array.from({ length: /abrams/i.test(name) ? 7 : 6 }, (_, i) => (
      <circle key={i} cx={78 + i * (/abrams/i.test(name) ? 40 : 48)} cy="226" r="15" fill="#7a7a7a" stroke="#2b2b2b" />
    ))}
  </g>
);

/** Crane: carrier with a boom raised over it. */
const Crane = ({ t }) => (
  <g>
    <path d="M250 150 L66 64 L56 78 L238 170 Z" fill={t.body} stroke={t.dark} />
    <line x1="62" y1="72" x2="62" y2="140" stroke="#333" strokeWidth="2" />
    <path d="M56 140 h12 l-6 10 z" fill="#333" />
    <rect x="180" y="150" width="100" height="44" fill={t.body} stroke={t.dark} />
    <rect x="290" y="146" width="52" height="48" fill={t.body} stroke={t.dark} />
    <rect x="300" y="154" width="32" height="22" fill={GLASS} stroke={t.dark} />
    {tube("M131 102L246 158",5,"#677780")}
    {vents(195,160,60,4)}
    <rect x="40" y="194" width="316" height="28" fill={t.dark} />
    {[86, 146, 250, 310].map((x) => (
      <Wheel key={x} cx={x} cy={GROUND - 22} r={22} />
    ))}
  </g>
);

const Excavator = ({ t, name }) => (
  <g>
    {/wheeled/i.test(name) ? <>
      <rect x="50" y="203" width="220" height="22" fill={t.dark} />
      <Wheel cx={91} cy={225} r={27} /><Wheel cx={222} cy={225} r={27} />
    </> : <>
    <rect x="50" y="214" width="220" height="36" rx="18" fill="#3a3a3a" />
    {[0, 1, 2, 3, 4].map((i) => (
      <circle key={i} cx={72 + i * 44} cy="232" r="10" fill="#7a7a7a" />
    ))}
    </>}
    <rect x="64" y="164" width="190" height="48" rx="4" fill={t.body} stroke={t.dark} />
    <rect x="196" y="118" width="54" height="46" fill={t.body} stroke={t.dark} />
    <rect x="204" y="126" width="38" height="30" fill={GLASS} stroke={t.dark} />
    <path d="M246 170 L300 76 L314 82 L262 176 Z" fill={t.body} stroke={t.dark} />
    <path d="M304 80 L352 188 L340 194 L294 90 Z" fill={t.body} stroke={t.dark} />
    {/breaker/i.test(name) ? <>
      <rect x="332" y="181" width="27" height="48" fill={t.body} stroke={t.dark} />
      <path d="M345 229V250" stroke="#333" strokeWidth="7" />
    </> : <path d="M336 186 Q366 192 372 228 L342 222 Z" fill="#555" />}
  </g>
);

const Loader = ({ t }) => (
  <g>
    <path d="M60 222 V160 H170 V100 H226 V160 H290 V222 Z" fill={t.body} stroke={t.dark} />
    <rect x="178" y="108" width="40" height="44" fill={GLASS} stroke={t.dark} />
    <path d="M270 172 L340 196" stroke={t.dark} strokeWidth="10" />
    <path d="M326 168 H372 L382 236 H330 Z" fill="#555" stroke="#333" />
    {vents(72,168,61,5)}
    {tube("M190 161L331 203",6,"#83898c")}
    {disc(190,161,7)}
    <Wheel cx={112} cy={GROUND - 30} r={30} />
    <Wheel cx={256} cy={GROUND - 30} r={30} />
  </g>
);

const Dozer = ({ t }) => (
  <g>
    <rect x="50" y="208" width="252" height="42" rx="21" fill="#3a3a3a" />
    {[0, 1, 2, 3, 4].map((i) => (
      <circle key={i} cx={78 + i * 48} cy="229" r="11" fill="#7a7a7a" />
    ))}
    <path d="M70 208 V160 H200 V110 H262 V160 H292 V208 Z" fill={t.body} stroke={t.dark} />
    <rect x="208" y="118" width="46" height="36" fill={GLASS} stroke={t.dark} />
    {vents(90,168,67,5)}
    {tube("M119 160V133L108 126",8)}
    {tube("M270 199L333 208",9,t.dark)}
    <path d="M300 188 L320 172" stroke={t.dark} strokeWidth="8" />
    <path d="M318 150 Q340 196 324 250 H350 V150 Z" fill={t.body} stroke={t.dark} />
  </g>
);

const Roller = ({ t, name }) => (
  <g>
    <path d="M80 214 V160 H150 V110 H214 V160 H276 V214 Z" fill={t.body} stroke={t.dark} />
    <path d="M150 110 V96 H214 V110" fill="none" stroke="#333" strokeWidth="4" />
    <rect x="270" y="176" width="20" height="30" fill={t.dark} />
    {/pneumatic/i.test(name) ? <Wheel cx={302} cy={217} r={35} /> : <>
      <circle cx="318" cy="213" r="36" fill="#9aa1aa" stroke="#333" strokeWidth={/padfoot/i.test(name) ? 6 : 3} strokeDasharray={/padfoot/i.test(name) ? "9 5" : undefined} />
      <circle cx="318" cy="213" r="14" fill={t.dark} />
    </>}
    {/tandem/i.test(name) ? <circle cx="116" cy="215" r="35" fill="#9aa1aa" stroke="#333" strokeWidth="3" /> : <Wheel cx={116} cy={222} r={30} />}
  </g>
);

const ScissorLift = ({ t }) => (
  <g>
    <rect x="80" y="214" width="240" height="20" fill={t.body} stroke={t.dark} />
    {[0, 1, 2].map((i) => (
      <path key={i} d={`M100 ${214 - i * 32} L300 ${182 - i * 32} M300 ${214 - i * 32} L100 ${182 - i * 32}`} stroke="#555" strokeWidth="5" />
    ))}
    <rect x="72" y="112" width="256" height="10" fill={t.body} stroke={t.dark} />
    <path d="M76 112 V84 H324 V112 M160 84 V112 M240 84 V112" fill="none" stroke="#333" strokeWidth="3" />
    <Wheel cx={112} cy={GROUND - 16} r={16} />
    <Wheel cx={288} cy={GROUND - 16} r={16} />
  </g>
);

const BoomLift = ({ t, name }) => (
  <g>
    <rect x="70" y="200" width="240" height="30" fill={t.body} stroke={t.dark} />
    <rect x="110" y="174" width="90" height="26" fill={t.body} stroke={t.dark} />
    {/articulating/i.test(name) ? <>
      {tube("M160 180L95 101L320 74",15,t.trim)}{disc(95,101,10)}
    </> : <path d="M160 180 L320 74 L330 86 L172 192 Z" fill={t.trim} stroke={t.dark} />}
    <path d="M316 54 H372 V80 H316 Z" fill="none" stroke="#333" strokeWidth="3" />
    <Wheel cx={104} cy={GROUND - 20} r={20} />
    <Wheel cx={276} cy={GROUND - 20} r={20} />
  </g>
);

const FarmTractor = ({ t }) => (
  <g>
    <path d="M150 210 V164 H330 Q346 166 346 182 V210 Z" fill={t.body} stroke={t.dark} />
    <rect x="290" y="128" width="8" height="36" fill="#333" />
    <path d="M88 168 V92 H170 V168" fill="none" stroke="#333" strokeWidth="5" />
    <rect x="86" y="86" width="88" height="8" fill="#333" />
    <rect x="104" y="150" width="40" height="22" fill="#2b2b2b" />
    {vents(254,171,62,4)}
    {tube("M156 169L176 139M165 133L187 145",5)}
    <Wheel cx={118} cy={GROUND - 46} r={46} />
    <Wheel cx={312} cy={GROUND - 24} r={24} />
  </g>
);

const Boat = ({ t }) => (
  <g>
    <rect x="40" y="226" width="300" height="8" fill="#555" />
    <Tow x={330} y={226} />
    <Wheel cx={190} cy={GROUND - 16} r={16} />
    <path d="M40 160 H360 L330 222 H74 Z" fill={t.body} stroke={t.dark} />
    <path d="M170 160 V120 H260 L280 160 Z" fill={GLASS} stroke={t.dark} />
    <rect x="22" y="150" width="20" height="54" rx="4" fill="#333" />
  </g>
);

/* ---------------------------------------------------------------- engines and machinery */

/** Generator on a skid (the entry's general picture); a gas one has its cylinder alongside. */
const Generator = ({ t, gas, name }) => (
  <g>
    <rect x="56" y={GROUND - 22} width="292" height="14" fill="#4a4a4a" />
    <rect x="66" y="104" width="254" height="126" rx="4" fill={t.body} stroke={t.dark} />
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <line key={i} x1="84" y1={124 + i * 12} x2="170" y2={124 + i * 12} stroke={t.dark} strokeWidth="2" />
    ))}
    <rect x="200" y="122" width="56" height="40" fill="#2f3a2c" stroke="#1d241b" />
    {[0, 1, 2].map((i) => (
      <circle key={i} cx={214 + i * 14} cy="136" r="4" fill="#9fd3ae" />
    ))}
    <path d="M76 237V252M306 237V252" stroke="#333" strokeWidth="22" />
    <path d="M184 106V228M264 106V228M73 207H173" stroke={t.dark} strokeWidth="2" />
    {/ammps/i.test(name) && <path d="M85 112H165M282 123V209M294 123V209M306 123V209" stroke={t.dark} strokeWidth="6" />}
    <rect x="270" y="80" width="12" height="26" fill="#3a3a3a" />
    {gas && <LpgTank x={324} y={126} w={98} vertical />}
  </g>
);

/**
 * 808 generator (towed 400 Hz ground power unit): tall white enclosure on four wheels, louvered
 * access doors on the side, an open cable basket at the front with the output cables, and the
 * tow bar folded up.
 */
const Gen808 = () => {
  const body = "#eceeef";
  const edge = "#8a9096";
  return (
    <g>
      {/* enclosure */}
      <rect x="34" y="82" width="270" height="138" fill={body} stroke={edge} strokeWidth="1.5" />
      <rect x="34" y="82" width="270" height="10" fill="#f6f7f8" stroke={edge} />
      {/* access doors with louvers */}
      <rect x="58" y="112" width="34" height="46" fill={body} stroke={edge} />
      <rect x="98" y="108" width="96" height="98" fill={body} stroke={edge} />
      <line x1="146" y1="108" x2="146" y2="206" stroke={edge} />
      {Array.from({ length: 14 }, (_, i) => (
        <g key={i}>
          <line x1="104" y1={114 + i * 6.6} x2="140" y2={114 + i * 6.6} stroke="#b4b9be" strokeWidth="2" />
          <line x1="152" y1={114 + i * 6.6} x2="188" y2={114 + i * 6.6} stroke="#b4b9be" strokeWidth="2" />
        </g>
      ))}
      <rect x="74" y="164" width="10" height="16" fill="#f2c14e" stroke={edge} />
      {box(63, 118, 24, 13, "#35424c")}
      {disc(69, 144, 4, "#495d41")}{disc(81, 144, 4, "#aa4537")}
      {tube("M206 200V106H272V200ZM259 144V158", 2, edge)}
      {[117, 184].map(y => <g key={y}>{box(95, y, 5, 12, edge)}{box(191, y, 5, 12, edge)}</g>)}
      {/* output connectors on the front face */}
      <circle cx="292" cy="140" r="9" fill="#6c757d" stroke="#444" />
      <circle cx="292" cy="166" r="9" fill="#6c757d" stroke="#444" />
      {/* cable basket with the coiled cables */}
      <path d="M304 150 H372 V214 H304" fill="none" stroke={edge} strokeWidth="3" />
      <line x1="304" y1="174" x2="372" y2="174" stroke={edge} strokeWidth="1.5" />
      <rect x="304" y="196" width="68" height="18" fill={body} stroke={edge} />
      {[0, 1, 2].map(i => (
        <ellipse key={i} cx="338" cy={172 + i * 7} rx="24" ry="9" fill="none" stroke="#bc8930" strokeWidth="4" />
      ))}
      {tube("M318 151V198M358 151V198", 3, edge)}
      {/* amber reflectors */}
      <rect x="252" y="85" width="9" height="5" fill="#f4a300" />
      <rect x="266" y="85" width="9" height="5" fill="#f4a300" />
      <rect x="40" y="208" width="9" height="5" fill="#f4a300" />
      <rect x="352" y="200" width="9" height="5" fill="#f4a300" />
      {/* chassis, wheels and the folded tow bar */}
      <rect x="60" y="220" width="200" height="12" fill="#2b2b2b" />
      <Wheel cx={88} cy={GROUND - 22} r={22} />
      <Wheel cx={330} cy={GROUND - 22} r={22} />
      <path d="M346 226 L388 156" stroke="#555" strokeWidth="8" strokeLinecap="round" />
      {[0, 1, 2, 3].map((i) => (
        <line key={i} x1={360 + i * 7} y1={204 - i * 12} x2={364 + i * 7} y2={198 - i * 12} stroke="#e63946" strokeWidth="4" />
      ))}
    </g>
  );
};

/**
 * A/M32A-60 generator set (-60): low, wide blue-gray enclosure on four pneumatic tires and a
 * blue chassis, a tray of coiled cables and hoses on top, the raised control box at the rear,
 * red stripes on the side doors, the tow bar folded up at the front.
 */
const Gen60 = () => {
  const body = "#9aa6b6";
  const edge = "#5a6575";
  return (
    <g>
      {/* raised control box at the rear, cable tray on top */}
      <rect x="44" y="98" width="70" height="30" fill={body} stroke={edge} />
      <rect x="114" y="118" width="196" height="10" fill="#aab4c2" stroke={edge} />
      <path d="M126 120 C150 98 200 98 224 114 C244 126 200 128 176 120 C158 114 140 118 132 124" fill="none" stroke="#2b2b2b" strokeWidth="5" />
      <path d="M196 116 C220 104 262 104 280 118" fill="none" stroke="#2b2b2b" strokeWidth="4" />
      <rect x="250" y="106" width="22" height="12" fill="#d9c7a4" stroke="#8a7a5a" />
      {/* main enclosure and its doors */}
      <rect x="36" y="128" width="296" height="74" fill={body} stroke={edge} strokeWidth="1.5" />
      <rect x="36" y="128" width="296" height="8" fill="#aab4c2" stroke={edge} />
      {[94, 158, 252].map((x) => (
        <line key={x} x1={x} y1="136" x2={x} y2="202" stroke={edge} />
      ))}
      <rect x="196" y="140" width="4" height="56" fill="#d62828" />
      <rect x="226" y="140" width="4" height="56" fill="#d62828" />
      <rect x="104" y="146" width="16" height="20" fill="#f4f4f4" stroke="#bbb" />
      <rect x="124" y="146" width="16" height="20" fill="#f4f4f4" stroke="#bbb" />
      <text x="48" y="150" fontSize="8" fontWeight="700" fill="#3d4654">
        A/M32A-60
      </text>
      {/* lower skirt panels and the blue chassis */}
      <rect x="58" y="202" width="250" height="18" fill="#8c98a8" stroke={edge} />
      <rect x="236" y="204" width="46" height="16" fill="#c6ccd4" stroke={edge} />
      <rect x="54" y="220" width="262" height="9" fill="#4f74a8" />
      <Wheel cx={96} cy={GROUND - 22} r={22} />
      <Wheel cx={282} cy={GROUND - 22} r={22} />
      {/* tow bar folded up at the front */}
      <path d="M318 226 L370 148" stroke="#7d8a9c" strokeWidth="9" strokeLinecap="round" />
      <circle cx="318" cy="234" r="7" fill="#7d8a9c" />
    </g>
  );
};

/**
 * A/M32A-86 generator set (-86): gray low bed with fenders cut over the wheels, a tall
 * four-door cabinet on it with the radiator grille at the front, a box and a lifting eye on the
 * roof, the tow bar folded straight up at the front.
 */
const Gen86 = () => {
  const body = "#8e959c";
  const bed = "#a3a9af";
  const edge = "#555c63";
  return (
    <g>
      {/* roof box and lifting eye */}
      <rect x="140" y="72" width="150" height="14" fill={bed} stroke={edge} />
      <circle cx="304" cy="70" r="8" fill="none" stroke="#5a5a5a" strokeWidth="4" />
      <rect x="300" y="76" width="8" height="10" fill="#5a5a5a" />
      {/* cabinet with four doors */}
      <rect x="64" y="86" width="230" height="88" fill={body} stroke={edge} strokeWidth="1.5" />
      {[121, 178, 236].map((x) => (
        <line key={x} x1={x} y1="90" x2={x} y2="160" stroke={edge} />
      ))}
      <line x1="64" y1="160" x2="294" y2="160" stroke={edge} />
      <text x="72" y="102" fontSize="8" fontWeight="700" fill="#33383d">
        A/M32A-86
      </text>
      {/* radiator end with its grille */}
      <rect x="294" y="80" width="30" height="94" fill={body} stroke={edge} strokeWidth="1.5" />
      {Array.from({ length: 9 }, (_, i) => (
        <rect key={i} x="299" y={90 + i * 8.5} width="20" height="4" fill="#2f3337" />
      ))}
      {/* low bed with fenders cut over the wheels */}
      <path
        d="M30 174 H346 V226 H300 A30 30 0 0 0 240 226 H130 A30 30 0 0 0 70 226 H30 Z"
        fill={bed}
        stroke={edge}
        strokeWidth="1.5"
      />
      <path d="M30 174 V164 H64 M294 164 H346 V174" fill="none" stroke={edge} strokeWidth="2" />
      <line x1="150" y1="178" x2="150" y2="226" stroke={edge} />
      <line x1="220" y1="178" x2="220" y2="226" stroke={edge} />
      <text x="168" y="196" fontSize="6" fill="#33383d">
        TIRE PRESSURE 65 PSI
      </text>
      <Wheel cx={100} cy={GROUND - 24} r={24} />
      <Wheel cx={270} cy={GROUND - 24} r={24} />
      {/* tow bar folded straight up */}
      <rect x="352" y="118" width="9" height="122" fill="#6b7177" stroke="#3d4248" />
      <circle cx="356" cy="242" r="5" fill="#3d4248" />
      <path d="M346 220 H352" stroke="#3d4248" strokeWidth="4" />
    </g>
  );
};

/**
 * AGPU (Advanced Ground Power Unit): grey riveted enclosure on four knobby tires; the
 * recessed control panel (screen, display, red E-stop) over a hinged door; red, green and blue
 * lights on the roof; vertical louvers near the front; an open cable bay at the rear with the
 * coiled cables; shackles at the corners; the tow bar folded up with its lifting eye.
 */
const Agpu = () => {
  const body = "#8f969d";
  const edge = "#4f565d";
  const rivets = [];
  for (let x = 44; x <= 324; x += 14) rivets.push([x, 98], [x, 206]);
  for (let y = 112; y <= 196; y += 14) rivets.push([104, y], [212, y], [324, y]);
  return (
    <g>
      {/* roof lights */}
      {[
        ["#d62828", 158],
        ["#2a9d48", 172],
        ["#2f6fd6", 186],
      ].map(([c, x]) => (
        <rect key={x} x={x} y="86" width="8" height="7" rx="2" fill={c} />
      ))}
      {/* enclosure */}
      <rect x="36" y="92" width="294" height="120" rx="3" fill={body} stroke={edge} strokeWidth="1.5" />
      {/* cable bay at the rear with the coiled cables */}
      <rect x="40" y="102" width="60" height="104" fill="#33383d" stroke={edge} />
      {[0, 1, 2, 3, 4].map((i) => (
        <ellipse key={i} cx="70" cy={124 + i * 16} rx="24" ry="10" fill="none" stroke="#111" strokeWidth="3" />
      ))}
      <path d="M48 108 L94 200 M60 104 L98 170" stroke="#5d646b" strokeWidth="1" />
      {/* door seams */}
      {[104, 212, 280].map((x) => (
        <line key={x} x1={x} y1="96" x2={x} y2="208" stroke={edge} />
      ))}
      {/* recessed control panel and the hinged door under it */}
      <rect x="140" y="104" width="62" height="46" fill="#737a81" stroke={edge} />
      <rect x="144" y="108" width="28" height="22" fill="#9fb6c8" stroke="#222" />
      <rect x="176" y="120" width="20" height="10" fill="#222" stroke="#222" />
      <circle cx="188" cy="111" r="5" fill="#f2c14e" />
      <circle cx="188" cy="111" r="3.2" fill="#d62828" />
      <circle cx="152" cy="141" r="3" fill="#ccc" />
      <rect x="146" y="156" width="50" height="40" fill={body} stroke={edge} />
      <rect x="152" y="162" width="38" height="28" fill="none" stroke={edge} />
      {/* vertical louvers near the front */}
      {Array.from({ length: 7 }, (_, i) => (
        <line key={i} x1={286 + i * 4.5} y1="106" x2={286 + i * 4.5} y2="198" stroke="#33383d" strokeWidth="2" />
      ))}
      {rivets.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="1.2" fill="#dfe2e5" />
      ))}
      {/* chassis, shackles, knobby tires */}
      <rect x="50" y="212" width="272" height="10" fill="#2b2b2b" />
      <circle cx="44" cy="216" r="4" fill="none" stroke="#bbb" strokeWidth="2" />
      <circle cx="322" cy="216" r="4" fill="none" stroke="#bbb" strokeWidth="2" />
      {[94, 280].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy={GROUND - 24} r="24" fill="none" stroke="#2b2b2b" strokeWidth="4" strokeDasharray="5 3" />
          <Wheel cx={cx} cy={GROUND - 24} r={22} />
        </g>
      ))}
      {/* tow bar folded up, lifting eye at its top */}
      <path d="M330 226 L346 132" stroke="#5d646b" strokeWidth="9" strokeLinecap="round" />
      <circle cx="347" cy="120" r="8" fill="none" stroke="#5d646b" strokeWidth="4" />
      <line x1="300" y1="226" x2="340" y2="226" stroke="#5d646b" strokeWidth="4" />
    </g>
  );
};

/**
 * A/M32A-95 gas turbine compressor (-95), in grey: riveted enclosure with the hot-exhaust box on
 * the roof at the rear, the air outlet and its braided hose on the rear deck, latch handles on
 * the rear door, red danger stripes and DANGER plates, the lube oil reservoir door, the large
 * control panel / forms door, the battery box underneath, the tow bar at the front.
 */
const Gt95 = () => {
  const body = "#8f969d";
  const edge = "#4f565d";
  const danger = (x, y) => (
    <g>
      <rect x={x} y={y} width="36" height="11" rx="5.5" fill="#e63946" />
      <text x={x + 18} y={y + 8.5} textAnchor="middle" fontSize="7" fontWeight="700" fill="#fff">
        DANGER
      </text>
    </g>
  );
  const rivets = [];
  for (let x = 80; x <= 336; x += 14) rivets.push([x, 110], [x, 204]);
  for (let y = 122; y <= 196; y += 14) rivets.push([108, y], [234, y], [336, y]);
  return (
    <g>
      {/* hot-exhaust box on the roof at the rear */}
      <rect x="104" y="80" width="86" height="26" fill={body} stroke={edge} />
      <text x="120" y="96" fontSize="5.5" fontWeight="700" fill="#e63946">
        HOT EXHAUST
      </text>
      {/* rear deck with the air outlet and its braided hose */}
      <rect x="30" y="168" width="44" height="42" fill={body} stroke={edge} />
      <path d="M40 166 H66 L60 150 H46 Z" fill="#c9a227" stroke="#7a6418" />
      <rect x="46" y="134" width="14" height="16" fill="#cfd4d8" stroke="#6c757d" />
      <path d="M53 134 C50 118 62 112 74 116" fill="none" stroke="#6b4a2a" strokeWidth="8" />
      {/* main enclosure */}
      <rect x="74" y="104" width="266" height="106" fill={body} stroke={edge} strokeWidth="1.5" />
      {[108, 234].map((x) => (
        <line key={x} x1={x} y1="104" x2={x} y2="210" stroke={edge} strokeWidth="1.5" />
      ))}
      {/* latch handles on the rear door */}
      <path d="M86 150 L100 132 M86 184 L100 166" stroke="#3d4248" strokeWidth="4" strokeLinecap="round" />
      {/* red stripes with DANGER plates */}
      <rect x="148" y="106" width="3" height="16" fill="#e63946" />
      <rect x="148" y="134" width="3" height="72" fill="#e63946" />
      {danger(132, 122)}
      <rect x="216" y="106" width="3" height="30" fill="#e63946" />
      <rect x="216" y="160" width="3" height="46" fill="#e63946" />
      {danger(199, 148)}
      {/* lube oil reservoir door */}
      <rect x="158" y="160" width="48" height="40" fill={body} stroke={edge} />
      <rect x="176" y="164" width="12" height="9" fill="#6c757d" />
      <text x="182" y="186" textAnchor="middle" fontSize="4.6" fontWeight="700" fill="#3d4248">
        LUBE OIL
      </text>
      <text x="182" y="192" textAnchor="middle" fontSize="4.6" fontWeight="700" fill="#3d4248">
        RESERVOIR
      </text>
      {/* control panel / forms door */}
      <rect x="244" y="114" width="86" height="76" fill={body} stroke={edge} />
      <text x="287" y="182" textAnchor="middle" fontSize="5" fontWeight="700" fill="#3d4248">
        FORMS INSIDE
      </text>
      {rivets.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="1.2" fill="#dfe2e5" />
      ))}
      {/* battery box and chassis */}
      <rect x="100" y="210" width="150" height="26" fill="#80878e" stroke={edge} />
      <rect x="120" y="212" width="54" height="22" fill="#80878e" stroke={edge} />
      <text x="147" y="220" textAnchor="middle" fontSize="4.6" fontWeight="700" fill="#3d4248">
        BATTERY INSIDE
      </text>
      <rect x="30" y="208" width="312" height="6" fill="#5d646b" />
      <Wheel cx={70} cy={GROUND - 28} r={28} />
      <Wheel cx={300} cy={GROUND - 28} r={28} />
      {/* tow bar at the front */}
      <path d="M340 214 V234 H386" fill="none" stroke="#5d646b" strokeWidth="6" />
      <circle cx="390" cy="234" r="5" fill="none" stroke="#5d646b" strokeWidth="3" />
    </g>
  );
};

/** Towed unit: an enclosure on one axle with a tow bar (compressor, trailer generator, pump). */
const TowedUnit = ({ t, gas }) => (
  <g>
    <rect x="60" y="112" width="252" height="102" rx="6" fill={t.body} stroke={t.dark} />
    {[0, 1, 2, 3, 4].map((i) => (
      <line key={i} x1="80" y1={130 + i * 12} x2="150" y2={130 + i * 12} stroke={t.dark} strokeWidth="2" />
    ))}
    <rect x="230" y="90" width="10" height="22" fill="#3a3a3a" />
    <rect x="56" y="212" width="262" height="10" fill="#444" />
    <Tow x={312} y={216} />
    <rect x="70" y="222" width="8" height={GROUND - 222} fill="#555" />
    <Wheel cx={190} cy={GROUND - 24} r={24} />
    {gas && <LpgTank x={160} y={92} w={64} />}
  </g>
);

/** Light cart / light tower: towed base with a mast of lamps. */
const LightCart = ({ t }) => (
  <g>
    <rect x="190" y="52" width="8" height="120" fill="#555" />
    <rect x="140" y="40" width="108" height="14" fill="#444" />
    {[0, 1, 2, 3].map((i) => (
      <rect key={i} x={146 + i * 26} y="26" width="20" height="16" rx="2" fill="#fff6c2" stroke="#444" />
    ))}
    <rect x="70" y="168" width="240" height="50" rx="4" fill={t.body} stroke={t.dark} />
    <rect x="66" y="216" width="248" height="8" fill="#444" />
    <Tow x={312} y={218} />
    <Wheel cx={190} cy={GROUND - 22} r={22} />
    <rect x="80" y="224" width="8" height={GROUND - 224} fill="#555" />
  </g>
);

/** AGE cart: enclosure on four wheels with a tow bar; heaters and air conditioners trail a duct. */
const AgeCart = ({ t, duct, name }) => (
  <g>
    <rect x="50" y="108" width="270" height="104" rx="5" fill={t.body} stroke={t.dark} />
    <rect x="200" y="122" width="96" height="44" fill="#2f3a2c" stroke="#1d241b" />
    {[0, 1, 2].map((i) => (
      <circle key={i} cx={222 + i * 26} cy="144" r="9" fill="#fff" stroke="#333" strokeWidth="1.5" />
    ))}
    {[0, 1, 2, 3, 4].map((i) => (
      <line key={i} x1="68" y1={128 + i * 12} x2="140" y2={128 + i * 12} stroke={t.dark} strokeWidth="2" />
    ))}
    {/hydraulic|ground power|compressor|air start|start cart/i.test(name) && <>
      {[30, 23, 16].map(r => <circle key={r} cx="157" cy="156" r={r} fill="none" stroke="#28343d" strokeWidth="5" />)}
      <path d="M157 186Q166 205 187 195L223 190" stroke="#28343d" strokeWidth="5" fill="none" />
    </>}
    {/heater/i.test(name) && <path d="M146 108V85H161" fill="none" stroke="#333" strokeWidth="12" />}
    {duct && <path d="M80 108 C70 70 30 80 26 130 V210" fill="none" stroke="#b8b8b8" strokeWidth="16" strokeLinecap="round" />}
    <rect x="46" y="210" width="280" height="10" fill="#444" />
    <Tow x={320} y={214} />
    <Wheel cx={96} cy={GROUND - 18} r={18} />
    <Wheel cx={276} cy={GROUND - 18} r={18} />
  </g>
);

/** Small engine-driven tool or portable generator in a tube frame. */
const PortableUnit = ({ t, gas }) => (
  <g>
    <path d="M110 240 V130 H290 V240 M110 130 L96 118 M290 130 L304 118" fill="none" stroke="#333" strokeWidth="6" strokeLinejoin="round" />
    <rect x="150" y="104" width="110" height="34" rx="10" fill={t.body} stroke={t.dark} />
    <rect x="130" y="160" width="90" height="70" rx="6" fill="#5b5b5b" stroke="#333" />
    {[0, 1, 2, 3].map((i) => (
      <line key={i} x1="140" y1={172 + i * 14} x2="210" y2={172 + i * 14} stroke="#888" strokeWidth="3" />
    ))}
    <circle cx="250" cy="196" r="22" fill={t.trim} stroke={t.dark} />
    <rect x="104" y="240" width="192" height="8" fill="#333" />
    {gas && <LpgTank x={300} y={150} w={96} vertical />}
  </g>
);

/**
 * Chainsaw, side view: engine housing with the rear handle and trigger, the wrap-around top
 * handle, the chain brake / front hand guard, the starter grip, muffler, and the guide bar with
 * its chain running to a rounded nose.
 */
const Chainsaw = () => {
  const body = "#e8641b";
  const dark = "#9c3f0c";
  return (
    <g>
      {/* guide bar and chain */}
      <path d="M214 176 H360 A16 16 0 0 1 360 208 H214 Z" fill="#c9ced3" stroke="#6c757d" strokeWidth="1.5" />
      <path d="M214 172 H360 A20 20 0 0 1 360 212 H214" fill="none" stroke="#2b2b2b" strokeWidth="3" strokeDasharray="4 2" />
      <circle cx="360" cy="192" r="5" fill="#8a9096" />
      <line x1="230" y1="192" x2="340" y2="192" stroke="#a9afb5" strokeWidth="2" />
      {/* engine housing */}
      <path d="M96 236 V170 Q96 140 126 136 H200 Q222 138 222 160 V236 Z" fill={body} stroke={dark} strokeWidth="1.5" />
      <rect x="96" y="214" width="126" height="22" fill="#3a3a3a" />
      {[0, 1, 2, 3].map((i) => (
        <line key={i} x1={150 + i * 10} y1="150" x2={150 + i * 10} y2="176" stroke={dark} strokeWidth="3" />
      ))}
      <rect x="198" y="178" width="20" height="26" rx="3" fill="#5a5a5a" />
      {/* rear handle with trigger */}
      <path d="M100 176 H54 Q40 176 40 192 V218 Q40 232 56 232 H100" fill="none" stroke="#2b2b2b" strokeWidth="10" strokeLinejoin="round" />
      <path d="M78 186 L86 202" stroke="#d62828" strokeWidth="4" strokeLinecap="round" />
      {/* wrap-around top handle */}
      <path d="M122 140 Q130 96 178 96 Q212 98 214 132" fill="none" stroke="#2b2b2b" strokeWidth="9" strokeLinecap="round" />
      {/* front hand guard (chain brake) */}
      <path d="M210 96 L230 102 L226 154 L214 150 Z" fill="#2b2b2b" />
      {/* starter grip */}
      <rect x="104" y="146" width="18" height="8" rx="3" fill="#2b2b2b" />
    </g>
  );
};

/**
 * Hand-held cut-off saw: engine housing, the rear handle, the tube front handle over the top,
 * the arm out to the blade, the large abrasive or diamond blade with its guard over the top half.
 */
const CutoffSaw = () => {
  const body = "#e8641b";
  const dark = "#9c3f0c";
  return (
    <g>
      {/* blade */}
      <circle cx="306" cy="176" r="62" fill="#c9ced3" stroke="#6c757d" strokeWidth="2" />
      {Array.from({ length: 24 }, (_, i) => {
        const a = (i * Math.PI) / 12;
        return <line key={i} x1={306 + 56 * Math.cos(a)} y1={176 + 56 * Math.sin(a)} x2={306 + 62 * Math.cos(a)} y2={176 + 62 * Math.sin(a)} stroke="#555" strokeWidth="3" />;
      })}
      <circle cx="306" cy="176" r="14" fill="#8a9096" stroke="#444" />
      {/* guard over the top half */}
      <path d="M238 176 A68 68 0 0 1 374 176 L362 176 A56 56 0 0 0 250 176 Z" fill={body} stroke={dark} />
      <path d="M238 176 A68 68 0 0 1 266 122" fill="none" stroke={dark} strokeWidth="6" />
      {/* arm from the engine to the blade */}
      <path d="M200 168 L306 168 L306 186 L200 196 Z" fill="#5a5a5a" stroke="#333" />
      {/* engine housing */}
      <path d="M84 238 V176 Q84 146 112 142 H196 Q214 144 214 166 V238 Z" fill={body} stroke={dark} strokeWidth="1.5" />
      <rect x="84" y="220" width="130" height="18" fill="#3a3a3a" />
      {[0, 1, 2, 3].map((i) => (
        <line key={i} x1={130 + i * 10} y1="156" x2={130 + i * 10} y2="184" stroke={dark} strokeWidth="3" />
      ))}
      {/* rear handle and tube front handle */}
      <path d="M90 170 H50 Q36 170 36 186 V214 Q36 228 52 228 H86" fill="none" stroke="#2b2b2b" strokeWidth="10" strokeLinejoin="round" />
      <path d="M112 144 Q118 98 170 96 Q214 98 222 150" fill="none" stroke="#2b2b2b" strokeWidth="9" strokeLinecap="round" />
      <path d="M66 180 L74 196" stroke="#d62828" strokeWidth="4" strokeLinecap="round" />
    </g>
  );
};

/**
 * Walk-behind concrete saw: wheeled frame, engine on top, the water tank, handlebars back to the
 * operator, the depth-control crank, and the blade under its guard at the front.
 */
const WalkSaw = () => {
  const body = "#c8102e";
  const dark = "#7a0a1c";
  return (
    <g>
      {/* blade and guard at the front */}
      <circle cx="316" cy="204" r="48" fill="#c9ced3" stroke="#6c757d" strokeWidth="2" />
      <circle cx="316" cy="204" r="10" fill="#8a9096" />
      <path d="M262 204 A54 54 0 0 1 370 204 V214 H262 Z" fill={body} stroke={dark} />
      <rect x="344" y="152" width="8" height="14" fill="#2f6fd6" />
      {/* frame on four wheels */}
      <rect x="84" y="206" width="196" height="12" fill="#3a3a3a" />
      <circle cx="112" cy={GROUND - 16} r="16" fill="#2b2b2b" />
      <circle cx="112" cy={GROUND - 16} r="6" fill="#8a9096" />
      <circle cx="246" cy={GROUND - 16} r="16" fill="#2b2b2b" />
      <circle cx="246" cy={GROUND - 16} r="6" fill="#8a9096" />
      {/* engine and water tank */}
      <rect x="120" y="140" width="130" height="66" rx="5" fill={body} stroke={dark} strokeWidth="1.5" />
      {[0, 1, 2, 3, 4].map((i) => (
        <line key={i} x1="134" y1={152 + i * 10} x2="196" y2={152 + i * 10} stroke={dark} strokeWidth="2.5" />
      ))}
      <rect x="208" y="150" width="34" height="24" rx="3" fill="#5a5a5a" />
      <rect x="150" y="104" width="84" height="36" rx="6" fill="#e9ecef" stroke="#6c757d" />
      <line x1="160" y1="118" x2="224" y2="118" stroke="#9fb6c8" strokeWidth="3" />
      {/* handlebars back to the operator, depth crank */}
      <path d="M124 196 L52 108 H30" fill="none" stroke="#2b2b2b" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="96" cy="164" r="12" fill="none" stroke="#2b2b2b" strokeWidth="4" />
      <line x1="96" y1="176" x2="104" y2="206" stroke="#2b2b2b" strokeWidth="4" />
    </g>
  );
};

/** Piston engine on a stand. Turbines are drawn in aviationArt. */
const Engine = () => (
  <g>
    <rect x="110" y="128" width="170" height="96" rx="4" fill="#5b5b5b" stroke="#333" />
    {[0, 1, 2, 3].map((i) => (
      <rect key={i} x={122 + i * 40} y="104" width="28" height="26" rx="3" fill="#777" stroke="#333" />
    ))}
    <circle cx="292" cy="190" r="22" fill="#777" stroke="#333" />
    <path d="M130 224 L120 246 M260 224 L270 246" stroke="#444" strokeWidth="6" />
    <rect x="104" y="244" width="182" height="6" fill="#444" />
  </g>
);

/* ---------------------------------------------------------------- choosing the picture */

// [silhouette, test on "name category aliases" (lower case)], first match wins
const equipment = [...mheArt, ...ageArt, ...generatorArt, ...aviation, ...fleet];
const RULES = [
  ...equipment,
  ["ageCartDuct", /aircraft heater|aircraft air conditioner/],
  // assets drawn from photos of the real thing
  ["gen808", /\b808\b/],
  ["gen60", /a\/m32a-60|\(-60\)|^-60\b|\s-60\b/],
  ["gen86", /a\/m32a-86|\(-86\)|^-86\b|\s-86\b/],
  ["agpu", /agpu|advanced ground power/],
  ["chainsaw", /chainsaw|chain saw/],
  ["cutoffSaw", /cut-off|cutoff|hand-held.*saw|saw, hand/],
  ["walkSaw", /walk-behind.*saw|saw, walk-behind|concrete saw|floor saw|road saw/],
  ["gt95", /a\/m32a-95|\(-95\)|^-95\b|\s-95\b|gas turbine compressor/],
  ["ageCart", /start cart|air start|ground control station/],
  ["kLoader", /tunner|halvorsen|\bngsl\b|k-loader|elevator loader|deck loader|aircraft loader|aircraft cargo loader|(?:25|40|60)k loader/],
  ["fork10kAT", /10k at\b|all terrain\)|\batfl\b|rough terrain forklift|lcrtf/],
  ["fork10k", /\b10k forklift\b/],
  ["fork6k", /\b6k forklift\b/],
  ["fork4k", /\b4k forklift\b/],
  ["forklift", /forklift|telehandler|container handler|pallet jack|reach truck|order picker|\batlas\b|\btram\b|lcrtf|rtch/],
  ["tug", /\bmb-?[24]\b|tow tractor|\btug\b|bobtail|tltv|yard tractor|terminal tractor|burden carrier/],
  ["crane", /crane|derrick/],
  ["excavator", /excavator|backhoe|hmee|trencher|drill|pile driver/],
  ["loader", /front-end loader|skid steer|track loader|wheel loader/],
  ["dozer", /bulldozer|dozer|scraper|grader|arresting/],
  ["roller", /roller|paver|cold planer|milling|chip spreader/],
  ["scissor", /scissor lift|mast lift|personnel lift|maintenance lift/],
  ["boom", /boom lift|bucket truck/],
  ["tracked", /abrams|bradley|m113|paladin|aav-7|snowmobile/],
  ["humvee", /hmmwv|humvee|jltv|mrap|m-atv|maxxpro|cougar|rg-31|ground mobility|gmv|infantry squad|\bisv\b|light strike|fast attack|stryker|amphibious combat/],
  ["utv", /mrzr|ranger|gator|mule|defender|growler|\butv\b|\batv\b|side-by-side|motorcycle|dirt bike|golf cart|utility cart|flightline cart|sess cart|scooter|segway/],
  ["farmTractor", /farm|compact tractor|utility tractor|mower deck|riding mower/],
  ["boat", /\bboat|\brib\b|zodiac|\bcraft\b|jet ski|watercraft|outboard|kayak/],
  ["tanker", /tanker|refueler|fuel truck|water truck|water distributor|hydrant servicing|deicing truck|lavatory|water service|asphalt distributor|septic|vacuum truck|sewer|m978/],
  ["van", /\bbus\b|\bvan\b|minivan|step van|ambulance|command vehicle/],
  ["pickup", /pickup|6-pax|crew cab|\bsuv\b|sedan|hybrid|electric vehicle|\bcar\b/],
  ["lightCart", /light cart|light tower|nf-2|fl-1/],
  ["ageCartDuct", /heater|air conditioner|cooling unit|c-10|c-17|ma-3/],
  ["ageCart", /ground power|\bgpu\b|agpu|generator set|-60|-86|-95|nitrogen|hydraulic test stand|test stand|mc-1a|mc-2a|mc-7|coolant cart|oil servicing|deicer cart|wash cart|defuel|hose cart|aerospace ground equipment/],
  ["towedUnit", /towable|trailer-mounted|trailer mounted|pu-80|wood chipper|stump grinder|crack sealer|\bplant\b/],
  ["portable", /portable generator|welder|chainsaw|trimmer|blower|push mower|trash pump|pressure washer|compactor|rammer|\bsaw\b|trowel|vibrator|auger|power pack|power unit|fuel pump|snow blower|space heater/],
  ["generator", /generator|\bmep-|ammps/],
  ["engine", /\bengine\b|motor\b/],
];

const tone = (hay, key, kind) => {
  if (/tactical and military|hmmwv|mrap|hemtt|lmtv|\bmtv|mtvr|jltv|stryker|bradley|abrams|m113|paladin|mrzr|growler|m-gator|\bmep-|ammps|pu-80|military/.test(hay)) return "mil";
  if (/aerospace ground equipment|flightline|aircraft|\bage\b/.test(hay) || ["ageCart", "ageCartDuct", "lightCart", "kLoader", "tug", "helicopter", "aircraft"].includes(key)) return key === "kLoader" || key === "tug" ? "civ" : "age";
  if (/construction|civil engineering|\bce\b|crane|lift|forklift|material handling/.test(hay) || ["excavator", "loader", "dozer", "roller", "crane", "scissor", "boom", "forklift"].includes(key)) return "ce";
  if (["vehicleLiquid", "vehicleGas"].includes(kind) && ["truck", "humvee", "tracked"].includes(key)) return "mil";
  if (key === "gen808") return "civ";
  if (["generator", "towedUnit"].includes(key)) return "mil";
  return "civ";
};

/**
 * The picture for an article: { key, tone } from the asset in the description (or the words
 * typed), falling back on the entry's general picture.
 */
export function artFor(description, kind) {
  const asset = findAsset(description);
  const hay = (asset ? `${asset.name} ${asset.category} ${asset.aliases}` : description || "").toLowerCase();
  const vehicle = kind === "vehicleLiquid" || kind === "vehicleGas";
  const fallback = kind === "battery" ? "forklift" : vehicle ? "truck" : "generator";
  // the name decides first, then its aliases, then its category ("Aircraft loaders and
  // flightline vehicles" mustn't make a tow tractor a loader)
  const tries = asset ? [asset.name, `${asset.name} ${asset.aliases}`, hay].map((x) => x.toLowerCase()) : [hay];
  // Other categories include truck-mounted snow blowers and aircraft wash carts.
  const ce = !asset || asset.category === "CE tools and support equipment";
  const find = (text) => (ce && ceTools.find(([, re]) => re.test(text))) || RULES.find(([, re]) => re.test(text));
  const hit = hay.trim() && tries.reduce((found, text) => found || find(text), null);
  let key = hit ? hit[0] : fallback;
  // an asset named as a generic vehicle part ("engine") on a vehicle entry still reads as the vehicle
  if (vehicle && ["engine", "jetEngine", "portable", "generator"].includes(key) && !asset) key = fallback;
  return { key, tone: tone(hay, key, kind), name: asset?.name || (description || "").trim() };
}

const SHAPES = {
  ...Object.fromEntries(equipment.map(([key, , Shape]) => [key, Shape])),
  ...Object.fromEntries(ceTools.map(([key, , Shape]) => [key, Shape])),
  truck: Truck,
  tanker: Tanker,
  humvee: Humvee,
  pickup: Pickup,
  van: Van,
  forklift: counterbalance,
  fork10kAT: Fork10kAT,
  fork10k: Fork10k,
  fork6k: (p) => <ForkCab gas={p.gas} />,
  fork4k: (p) => <ForkCab gas={p.gas} scale={0.82} backrest="#f2c419" forks="#d62828" tall />,
  kLoader: cargoLoader,
  tug,
  utv: Utv,
  tracked: Tracked,
  crane: Crane,
  excavator: Excavator,
  loader: Loader,
  dozer: Dozer,
  roller: Roller,
  scissor: ScissorLift,
  boom: BoomLift,
  farmTractor: FarmTractor,
  boat: Boat,
  generator: Generator,
  gen808: Gen808,
  gen60: Gen60,
  gen86: Gen86,
  agpu: Agpu,
  gt95: Gt95,
  towedUnit: TowedUnit,
  lightCart: LightCart,
  ageCart: AgeCart,
  ageCartDuct: (p) => <AgeCart {...p} duct />,
  portable: PortableUnit,
  // the hand-held saws rest on their housings, on the ground
  chainsaw: () => (
    <g transform="translate(0 14)">
      <Chainsaw />
    </g>
  ),
  cutoffSaw: () => (
    <g transform="translate(0 14)">
      <CutoffSaw />
    </g>
  ),
  walkSaw: WalkSaw,
  engine: Engine,
};

// where the marking board goes on each: the front of a vehicle (MIL-STD-129R 5.3.2.9), a flat
// panel on equipment (5.3.2.6)
export const ART_BOARD = {
  ...Object.fromEntries(equipment.map(([key, , , x, y]) => [key, { x, y, w: 38 }])),
  compressor750: { x: 154, y: 95, w: 38 },
  compressor375: { x: 158, y: 95, w: 38 },
  compressor185: { x: 219, y: 147, w: 38 },
  portableCompressor: { x: 167, y: 205, w: 38 },
  trash2: { x: 181, y: 206, w: 38 },
  trash3: { x: 180, y: 206, w: 38 },
  dewatering: { x: 60, y: 148, w: 38 },
  fuelPump: { x: 180, y: 206, w: 38 },
  welder: { x: 60, y: 152, w: 38 },
  trailerWasher: { x: 60, y: 144, w: 38 },
  washer: { x: 185, y: 205, w: 38 },
  trowel: { x: 167, y: 205, w: 38 },
  vibrator: { x: 131, y: 205, w: 38 },
  breaker: { x: 143, y: 205, w: 38 },
  compactor: { x: 180, y: 205, w: 38 },
  rammer: { x: 191, y: 94, w: 38 },
  hydraulic: { x: 143, y: 205, w: 38 },
  auger: { x: 198, y: 94, w: 38 },
  grinder: { x: 195, y: 205, w: 38 },
  chipper: { x: 60, y: 130, w: 38 },
  snowBlower: { x: 197, y: 205, w: 38 },
  leafBlower: { x: 119, y: 205, w: 38 },
  trimmer: { x: 60, y: 124, w: 38 },
  mower: { x: 192, y: 205, w: 38 },
  crusher: { x: 60, y: 96, w: 38 },
  screen: { x: 60, y: 96, w: 38 },
  batch: { x: 60, y: 96, w: 38 },
  asphalt: { x: 166, y: 96, w: 38 },
  cordless: { x: 96, y: 205, w: 38 },
  torpedo: { x: 179, y: 96, w: 38 },
  tentHeater: { x: 175, y: 96, w: 38 },
  outboard: { x: 182, y: 85, w: 38 },
  truck: { x: 300, y: 168, w: 44 },
  tanker: { x: 300, y: 168, w: 44 },
  humvee: { x: 302, y: 168, w: 42 },
  pickup: { x: 300, y: 174, w: 42 },
  van: { x: 300, y: 170, w: 42 },
  forklift: { x: 148, y: 171, w: 40 },
  fork10kAT: { x: 50, y: 140, w: 46 },
  fork10k: { x: 36, y: 128, w: 48 },
  fork6k: { x: 136, y: 166, w: 44 },
  fork4k: { x: 152, y: 172, w: 40 },
  kLoader: { x: 279, y: 162, w: 40 },
  tug: { x: 300, y: 182, w: 44 },
  utv: { x: 296, y: 178, w: 40 },
  tracked: { x: 296, y: 166, w: 44 },
  crane: { x: 292, y: 150, w: 44 },
  excavator: { x: 196, y: 168, w: 48 },
  loader: { x: 236, y: 164, w: 44 },
  dozer: { x: 216, y: 164, w: 44 },
  roller: { x: 220, y: 164, w: 44 },
  scissor: { x: 268, y: 136, w: 44 },
  boom: { x: 236, y: 112, w: 44 },
  farmTractor: { x: 284, y: 166, w: 40 },
  boat: { x: 290, y: 166, w: 44 },
  generator: { x: 196, y: 168, w: 60 },
  gen808: { x: 206, y: 116, w: 56 },
  gen60: { x: 262, y: 140, w: 48 },
  gen86: { x: 186, y: 108, w: 46 },
  agpu: { x: 220, y: 116, w: 52 },
  gt95: { x: 262, y: 120, w: 50 },
  towedUnit: { x: 240, y: 150, w: 56 },
  lightCart: { x: 250, y: 172, w: 44 },
  ageCart: { x: 240, y: 168, w: 56 },
  ageCartDuct: { x: 240, y: 168, w: 56 },
  portable: { x: 300, y: 150, w: 44 },
  chainsaw: { x: 156, y: 196, w: 40 },
  cutoffSaw: { x: 140, y: 200, w: 40 },
  walkSaw: { x: 130, y: 150, w: 40 },
  engine: { x: 300, y: 110, w: 44 },
};

/** The silhouette itself, with a title naming the asset. */
export const ArticleArt = ({ art, kind }) => {
  const Shape = SHAPES[art.key] || Truck;
  const t = TONES[art.tone] || TONES.civ;
  const gas = kind === "vehicleGas" || kind === "engineGas";
  return (
    <g>
      <title>{art.name || (gas ? "Flammable gas powered" : "Flammable liquid powered")}</title>
      <Shape t={t} gas={gas} name={art.name} battery={kind === "battery"} />
    </g>
  );
};
