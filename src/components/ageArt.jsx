import React from "react";
import { box, disc, tube, wheel, vents, iron, steel, silver, olive, gold, red } from "./equipmentParts";

const gray = "#94a1af",
  edge = "#505e6b",
  blue = "#47657f",
  light = "#c2cbd2",
  green = "#566649";
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => <g key={i}>{fn(i)}</g>);
const dial = (x, y, r = 8) => (
  <>
    {disc(x, y, r + 2)}
    {disc(x, y, r, silver)}
    {tube(`M${x} ${y}l${r * 0.5} -${r * 0.65}`, 1.6, red)}
  </>
);
const controls = (x, y, n = 2) => (
  <g transform={`translate(${x} ${y})`}>
    {box(0, 0, 12 + n * 22, 45, edge)}
    {repeat(n, (i) => dial(17 + i * 22, 15))}
    {repeat(n + 1, (i) => disc(10 + i * 18, 34, 4, i === 0 ? red : i === 1 ? gold : silver))}
  </g>
);
const door = (x, y, w, h, c = gray) => (
  <g transform={`translate(${x} ${y})`}>
    {box(0, 0, w, h, edge)}
    {box(1.5, 1.5, w - 3, h - 3, c)}
    {box(w - 12, h / 2 - 6, 6, 12)}
    {box(-1, 8, 4, 8, steel)}
    {box(-1, h - 16, 4, 8, steel)}
  </g>
);
const coil = (x, y, r, c = iron) => (
  <>
    {repeat(3, (i) => (
      <circle cx={x} cy={y} r={r - i * 6} stroke={c} strokeWidth="5" fill="none" />
    ))}
    {disc(x, y, 6, steel)}
  </>
);
const fan = (x, y, r) => (
  <g transform={`translate(${x} ${y})`}>
    {disc(0, 0, r + 3, edge)}
    {disc(0, 0, r)}
    {repeat(8, (i) => (
      <path transform={`rotate(${45 * i}) scale(${r / 30})`} d="M0 0Q-20 -20 -4 -27Q9 -21 0 0" fill={steel} />
    ))}
    {disc(0, 0, 6, silver)}
    {repeat(3, (i) => (
      <circle r={r * (0.45 + i * 0.25)} stroke={edge} fill="none" strokeWidth="1.5" />
    ))}
  </g>
);
const base = ({ axles = [91, 270], c = edge, fold = false } = {}) => (
  <>
    {box(47, 200, 270, 17, c)}
    {box(58, 217, 245, 6, iron)}
    {fold ? (
      <>
        {tube("M308 213H327V105", 7, c)}
        {disc(327, 98, 9, c)}
        {disc(327, 98, 4, silver)}
      </>
    ) : (
      <>
        {tube("M310 210L364 226", 8, c)}
        {disc(370, 228, 8, c)}
        {disc(370, 228, 4, silver)}
      </>
    )}
    {axles.length === 1 && tube("M300 215V249M290 249H310", 6)}
    {axles.map((x) => (
      <g key={x}>
        {wheel(x, 24)}
        {tube(`M${x - 32} 223l10 -22h44l10 22`, 6, c)}
        {repeat(5, (i) => (
          <circle transform={`rotate(${72 * i} ${x} 228)`} cx={x} cy="220" r="1.6" fill={iron} />
        ))}
      </g>
    ))}
  </>
);
const cabinet = (y, c = gray) => (
  <>
    {box(57, y, 247, 203 - y, c, 5)}
    {box(54, y - 3, 253, 6, edge)}
    {repeat(12, (i) => disc(66 + i * 21, y + 6, 1.4, edge))}
  </>
);
const hotStack = (x, y) => (
  <g transform={`translate(${x} ${y})`}>
    {tube("M0 0V-26L-13 -32", 10, iron)}
    {box(-8, -20, 16, 20, steel)}
  </g>
);
const cableTray = (x, y, w) => (
  <g transform={`translate(${x} ${y})`}>
    {repeat(3, (i) => (
      <rect x={6 + i * 3} y={i * 5} width={w - 16} height="14" rx="7" stroke={iron} strokeWidth="4" fill="none" />
    ))}
    {tube(`M0 10V26H${w}V10M20 9V26M${w - 20} 9V26`, 5, edge)}
  </g>
);
const gpu = ({ name }) => {
  const dc = /28\s*v/i.test(name),
    large = /140|180/.test(name),
    dual = /combined|ac\/dc/i.test(name);
  const y = dc ? 134 : large ? 87 : dual ? 96 : 108;
  return (
    <>
      {cabinet(y, light)}
      {cableTray(77, y - 29, dual ? 185 : 116)}
      {!dc && hotStack(281, y)}
      {door(65, y + 12, 73, 184 - y, light)}
      {vents(74, y + 21, 45, Math.floor((163 - y) / 6))}
      {door(145, y + 12, 72, 184 - y, gray)}
      {controls(231, y + 12)}
      {!dc && (
        <>
          {box(228, y + 61, 65, 132 - y, edge)}
          {repeat(dual ? 2 : 1, (i) => (
            <g>
              {disc(245 + i * 29, y + 74, 11)}
              {disc(245 + i * 29, y + 74, 5, gold)}
            </g>
          ))}
        </>
      )}
      {large && vents(156, 112, 42, 8)}
      {base({ c: blue, fold: large })}
    </>
  );
};
const airStart = ({ name }) => {
  const jet = /jet/i.test(name);
  return (
    <>
      {cabinet(jet ? 128 : 99)}
      {jet ? (
        <>
          {box(68, 95, 100, 35, edge)}
          {vents(80, 101, 76, 4)}
          {box(204, 113, 70, 14, steel)}
        </>
      ) : (
        <>
          {hotStack(266, 98)}
          {cableTray(82, 69, 144)}
        </>
      )}
      {door(146, jet ? 138 : 109, 79, jet ? 59 : 88)}
      {controls(235, jet ? 140 : 111)}
      {!jet && vents(242, 164, 44, 5)}
      {disc(101, 163, 33, edge)}
      {disc(101, 163, 26)}
      {tube("M101 163C102 100 29 100 29 166V207", 19, iron)}
      {tube("M101 163C102 100 29 100 29 166V207", 16, steel)}
      {repeat(5, (i) => box(18, 161 + i * 9, 22, 3, edge))}
      {box(15, 203, 28, 11)}
      {base({ fold: jet })}
    </>
  );
};
const compressor = ({ name }) => {
  const high = /mc-?1a/i.test(name),
    low = /mc-?2a|lo-pac/i.test(name);
  const c = high ? olive : low ? gray : green;
  const y = high ? 107 : low ? 134 : 95;
  return (
    <>
      {cabinet(y, c)}
      {!low && hotStack(265, y)}
      {low && (
        <>
          {box(93, 104, 164, 29, steel, 14)}
          {tube("M120 106V133M227 106V133", 5, edge)}
        </>
      )}
      {high ? (
        <>
          {box(66, 118, 115, 78)}
          {tube("M76 183V130H140V174H166V129", 5, silver)}
          {box(86, 140, 31, 44, steel)}
          {vents(91, 146, 21, 5)}
          {box(128, 138, 22, 43, "#df762c", 7)}
          {dial(164, 132)}
        </>
      ) : (
        <>
          {door(66, y + 12, 103, 184 - y, c)}
          {vents(75, y + 20, 74, low ? 5 : 11)}
        </>
      )}
      {controls(192, y + 11, 4)}
      {!low && (
        <>
          {tube("M202 179H279", 6, iron)}
          {repeat(3, (i) => disc(214 + i * 27, 179, 7, i === 0 ? red : gold))}
        </>
      )}
      {base({ c: high ? green : edge, fold: !low })}
    </>
  );
};
const nitrogen = ({ name }) => {
  const service = /servic|nan-?4/i.test(name);
  return (
    <>
      {service ? (
        <>
          {repeat(3, (i) => (
            <g transform={`translate(0 ${i * 32})`}>
              {box(62, 104, 176, 30, green, 15)}
              {box(72, 109, 145, 4, olive)}
              {box(235, 114, 15, 10, steel)}
            </g>
          ))}
          {tube("M89 104V201M199 104V201M250 117V182", 6, iron)}
          {box(257, 103, 46, 100, gray)}
          {dial(279, 122, 12)}
          {coil(281, 169, 22)}
        </>
      ) : (
        <>
          {cabinet(87, gray)}
          {door(68, 98, 85, 98)}
          {vents(80, 110, 50, 11)}
          {repeat(3, (i) => (
            <g>
              {box(165 + 25 * i, 105, 20, 88, silver, 10)}
              {box(170 + 25 * i, 99, 10, 11, iron)}
            </g>
          ))}
          {tube("M175 108V96H225V109", 4, edge)}
          {dial(268, 124, 16)}
          {dial(268, 169, 13)}
        </>
      )}
      {base({ fold: service })}
    </>
  );
};
const cooling = ({ name }) => {
  const small = /portable|pcu/i.test(name),
    ma = /ma-?3/i.test(name),
    c17 = /c-?17/i.test(name),
    c10 = /c-?10/i.test(name);
  const y = small ? 135 : ma ? 112 : c17 ? 82 : c10 ? 95 : 105;
  return (
    <>
      {cabinet(y, ma ? olive : gray)}
      {!small && (
        <>
          {box(111, y - 15, 121, 14, edge)}
          {vents(124, y - 12, 95, 2)}
        </>
      )}
      {door(145, y + 12, 77, 184 - y, ma ? olive : gray)}
      {small ? (
        <>
          {coil(101, 169, 25)}
          {controls(236, 146)}
        </>
      ) : (
        <>
          {fan(102, (y + 204) / 2, ma ? 31 : 36)}
          {c17 ? (
            fan(261, 143, 32)
          ) : (
            <>
              {box(233, y + 13, 61, 181 - y, edge)}
              {vents(239, y + 21, 49, Math.floor((166 - y) / 6))}
            </>
          )}
          {c10 && vents(154, 114, 47, 7)}
          {tube("M58 147Q29 147 29 177V209", 23, edge)}
          {repeat(5, (i) => box(16, 173 + i * 7, 26, 3, steel))}
          {box(13, 205, 32, 10, iron)}
        </>
      )}
      {base({ axles: small ? [169] : [92, 269], fold: c10 || ma })}
    </>
  );
};
const heater = ({ name }) => {
  const h1 = /\bh-?1\b/i.test(name),
    ngh = /ngh|new generation/i.test(name);
  const c = h1 ? gold : ngh ? gray : olive;
  return (
    <>
      {box(66, 171, 229, 32, c, 6)}
      {h1 ? (
        <>
          {box(73, 115, 218, 66, c, 22)}
          {box(209, 104, 85, 88, c)}
          {tube("M247 109V65", 15)}
          {box(233, 60, 28, 7, iron)}
          {box(235, 85, 24, 23, steel)}
          {coil(126, 143, 37)}
          {vents(220, 124, 58, 7)}
        </>
      ) : (
        <>
          {cabinet(ngh ? 112 : 130, c)}
          {hotStack(256, ngh ? 112 : 130)}
          {door(145, ngh ? 124 : 143, 75, ngh ? 72 : 53, c)}
          {controls(233, ngh ? 126 : 146)}
          {fan(102, 159, 28)}
          {ngh && cableTray(87, 83, 107)}
        </>
      )}
      {tube("M74 153H42Q29 153 29 171V206", 21, iron)}
      {repeat(6, (i) => box(17, 168 + i * 7, 24, 3, steel))}
      {base({ axles: ngh ? [92, 270] : [172], c: h1 ? gold : edge })}
    </>
  );
};
const hydraulic = ({ name }) => {
  const ttu = /ttu/i.test(name),
    mj = /mj/i.test(name);
  return (
    <>
      {cabinet(ttu ? 93 : 112, mj ? olive : gray)}
      {ttu ? (
        <>
          {controls(72, 109, 4)}
          {controls(187, 109, 4)}
          {repeat(6, (i) => (
            <g>
              {disc(91 + i * 36, 176, 10)}
              {disc(91 + i * 36, 176, 5, i % 2 ? blue : red)}
            </g>
          ))}
        </>
      ) : (
        <>
          {coil(104, 156, 34)}
          {controls(157, 129, mj ? 5 : 3)}
          {tube("M111 189H276", 5)}
          {repeat(4, (i) => disc(170 + i * 30, 188, 7, i % 2 ? blue : red))}
          {!mj && vents(245, 127, 40, 8)}
        </>
      )}
      {cableTray(93, ttu ? 64 : 83, mj ? 148 : 176)}
      {base({ fold: ttu || mj })}
    </>
  );
};
const lights = ({ name }) => {
  const tower = /tower/i.test(name),
    fl = /fl-?1/i.test(name),
    diesel = /nf-?2d/i.test(name);
  const count = tower ? 4 : fl ? 3 : 2;
  const c = diesel || tower ? gray : olive;
  return (
    <>
      {tube("M182 173V86", 10, edge)}
      {tube("M182 119V85", 6, silver)}
      {tube(`M${182 - count * 24} 98H${182 + count * 24}`, 6)}
      {repeat(count, (i) => (
        <g transform={`translate(${182 + (i - (count - 1) / 2) * (tower ? 49 : 60)} 79)`}>
          {tube("M0 0V19", 6)}
          {tower || fl ? (
            <>
              {box(-21, -18, 42, 34, iron, 4)}
              {box(-17, -14, 34, 26, "#fff4bb")}
              {repeat(3, (j) => box(-14 + j * 10, -11, 5, 20, "#e7cd80"))}
            </>
          ) : (
            <>
              {disc(0, 0, 24)}
              {disc(0, 0, 19, steel)}
              {disc(0, 0, 16, "#fff1af")}
              {disc(-4, -3, 9, "#fffbe0")}
            </>
          )}
        </g>
      ))}
      {tube("M153 151L182 123L211 151", 6, edge)}
      {cabinet(148, c)}
      {vents(73, 159, 64, 6)}
      {door(150, 158, 68, 40, c)}
      {controls(234, 154)}
      {tower && tube("M81 195L38 248H57M285 196L324 248H342", 6)}
      {diesel && hotStack(269, 146)}
      {base({ axles: tower || fl ? [178] : [95, 270] })}
    </>
  );
};
const servicing = ({ name }) => {
  const fuel = /bowser|defuel/i.test(name),
    ice = /deicer/i.test(name),
    wash = /wash/i.test(name),
    oil = /oil/i.test(name),
    hose = /hose cart/i.test(name);
  return (
    <>
      {hose ? (
        <>
          {repeat(2, (i) => (
            <g transform={`translate(${117 + i * 126} 140)`}>
              {disc(0, 0, 60, edge)}
              {coil(0, 0, 51)}
              {disc(0, 0, 31, steel)}
              {tube("M-38 61L0 0L38 61", 9, blue)}
              {disc(0, 0, 11, iron)}
              {disc(0, 0, 5, gold)}
            </g>
          ))}
        </>
      ) : fuel ? (
        <>
          {box(58, 100, 220, 105, green, 45)}
          {tube("M110 103V197M218 103V197", 8, iron)}
          {box(140, 91, 46, 11, edge)}
          {box(243, 140, 64, 62, steel)}
          {coil(274, 167, 26)}
          {tube("M63 112V202M81 112V202", 4, edge)}
          {repeat(5, (i) => box(63, 120 + i * 16, 18, 3, edge))}
        </>
      ) : oil ? (
        <>
          {repeat(2, (i) => (
            <g transform={`translate(${64 + i * 71} 0)`}>
              {box(0, 98, 66, 105, gray, 9)}
              {box(0, 119, 66, 6, edge)}
              {box(0, 177, 66, 6, edge)}
              {box(24, 85, 18, 14, iron)}
              {tube("M33 88V74", 5, edge)}
            </g>
          ))}
          {tube("M97 74H253V135", 5, edge)}
          {box(210, 120, 91, 82, green)}
          {coil(255, 157, 31)}
        </>
      ) : (
        <>
          {box(60, ice ? 116 : 127, 144, ice ? 86 : 76, ice ? gold : light, 21)}
          {box(113, ice ? 105 : 117, 41, 12, edge)}
          {tube("M90 129V201M176 129V201", 6, edge)}
          {box(208, 123, 98, 79, gray)}
          {ice ? (
            <>
              {hotStack(271, 122)}
              {vents(227, 141, 54, 7)}
              {tube("M70 103L206 66L232 77", 7, iron)}
              {tube("M92 121V99M169 121V79", 5)}
            </>
          ) : wash ? (
            <>
              {coil(255, 159, 33)}
              {tube("M93 130V104M220 124V104", 5, edge)}
              {tube("M52 104H250L279 123", 6)}
              {tube("M174 104L187 114H222", 8)}
            </>
          ) : (
            <>
              {fan(257, 161, 32)}
              {tube("M89 127V106H233V127", 9, blue)}
              {dial(133, 155, 12)}
            </>
          )}
        </>
      )}
      {base({ c: fuel ? green : edge, fold: hose || oil })}
    </>
  );
};
const loadTrailer = () => (
  <>
    {box(40, 176, 278, 35, green)}
    {tube("M49 182H307", 5, steel)}
    {repeat(3, (i) => (
      <g transform={`translate(${68 + i * 92} 0)`}>
        {box(0, 148, 39, 28, olive)}
        {tube("M-6 131L5 148H34L45 131", 8)}
        {disc(-6, 131, 7, steel)}
        {disc(45, 131, 7, steel)}
      </g>
    ))}
    {base({ c: green })}
  </>
);

// Keep these ahead of generic machinery rules, including "engine" and "wash cart".
export const ageArt = [
  ["gpu", /^ground power unit|\bgpu\b/, gpu, 164, 152],
  ["airStart", /jet engine start|air start unit|\basu\b/, airStart, 169, 152],
  ["flightCompressor", /\bmc-?(1a|2a|7)\b|lo-pac/, compressor, 145, 154],
  ["nitrogenCart", /nitrogen (servicing|generator) cart|nan-?4/, nitrogen, 108, 152],
  [
    "flightCooling",
    /a\/m32c-1[07]|\bc-1[07]\b(?:$| air conditioner)|ma-?3d|aircraft air conditioner|portable cooling unit|\bpcu\b/,
    cooling,
    162,
    149,
  ],
  ["flightHeater", /\bh-?1\b|new generation heater|\bngh\b|aircraft heater/, heater, 167, 152],
  ["hydraulicStand", /hydraulic test stand|ttu-?228|mj-?2a/, hydraulic, 118, 151],
  ["flightLight", /nf-?2d?\b|fl-?1d?\b|flightline light tower/, lights, 165, 159],
  [
    "fluidCart",
    /liquid coolant cart|aircraft deicer cart|aircraft wash cart|oil servicing cart|fuel bowser|hydrant hose cart/,
    servicing,
    142,
    152,
  ],
  ["loadTrailer", /weapons load trailer/, loadTrailer, 166, 176],
];
