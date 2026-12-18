import React from "react";
import { box, disc, panel, tube, wheel, vents, iron, steel, silver, olive, gold, red } from "./equipmentParts";

const forest = "#45533d",
  sand = "#c2ae83",
  tan = "#a38f66",
  black = "#182227",
  blue = "#35546a";
const repeat = (n, draw) => Array.from({ length: n }, (_, i) => <g key={i}>{draw(i)}</g>);
const grille = (x, y, w, h, c = iron) => (
  <>
    {box(x, y, w, h, c)}
    {repeat(Math.floor((h - 4) / 5), (i) => box(x + 3, y + 3 + 5 * i, w - 6, 2, black))}
    {w > 48 && box(x + w / 2 - 1, y, 3, h, c)}
  </>
);
const door = (x, y, w, h, c) => (
  <g transform={`translate(${x} ${y})`}>
    {box(0, 0, w, h, iron)}
    {box(1.5, 1.5, w - 3, h - 3, c)}
    {box(4, 4, w - 8, 1, silver)}
    {box(-1, 8, 4, 10, steel)}
    {box(-1, h - 18, 4, 10, steel)}
    {box(w - 12, h / 2 - 6, 7, 12, iron)}
    {box(w - 10, h / 2 - 4, 3, 7, steel)}
  </g>
);
const controls = (x, y, digital = false) => (
  <g transform={`translate(${x} ${y})`}>
    {box(0, 0, 60, 48, iron)}
    {digital ? (
      <>
        {box(5, 5, 33, 21, black)}
        {box(8, 8, 27, 15, "#8abbaa")}
        {repeat(3, (i) => box(11, 10 + i * 4, 12 + i * 3, 2, forest))}
        {disc(49, 14, 7, red)}
      </>
    ) : (
      repeat(3, (i) => (
        <g>
          {disc(12 + 18 * i, 14, 7, silver)}
          {tube(`M${12 + 18 * i} 14l${i * 3 - 3} -4`, 1.5, black)}
        </g>
      ))
    )}
    {repeat(4, (i) => (
      <g>
        {disc(10 + 13 * i, 35, 5, black)}
        {disc(10 + 13 * i, 35, 3, [gold, steel, steel, red][i])}
      </g>
    ))}
  </g>
);
const skid = (x, y, w, c) => (
  <g transform={`translate(${x} ${y})`}>
    {box(0, 0, w, 21, c)}
    {box(0, 18, w, 4, iron)}
    {[w * 0.27, w * 0.73].map((p) => (
      <g key={p}>
        {box(p - 14, 3, 28, 14, steel)}
        {box(p - 12, 5, 24, 10, black)}
      </g>
    ))}
    {disc(11, 10, 4, iron)}
    {disc(w - 11, 10, 4, iron)}
  </g>
);
const liftingEye = (x, y) => (
  <>
    {disc(x, y - 5, 8, iron)}
    {disc(x, y - 5, 4, silver)}
    {box(x - 12, y - 2, 24, 5, forest)}
  </>
);

// TQG length and height in inches, USACE Illustrated Equipment Data, p. 184.
// Fit each side view into the illustration independently, preserving its aspect ratio.
const tqgSizes = {
  831: [39, 30],
  802: [51, 37],
  803: [62, 37],
  804: [70, 55],
  805: [80, 55],
  806: [87, 59],
  807: [106, 65],
};
const tactical = ({ name }) => {
  const code = Number(name.match(/831|80[2-7]/)[0]);
  const [length, height] = tqgSizes[code];
  const w = Math.min(317, Math.round((length / height) * (code === 831 ? 143 : 171)));
  const y = 252 - Math.round((w * height) / length);
  const h = 224 - y;
  const c = code === 804 || code === 806 ? sand : olive;
  const trim = c === sand ? tan : forest;
  const intake = Math.round(w * 0.25);
  const count = code === 831 ? 1 : code >= 806 ? 3 : 2;
  const span = (w - intake - 87) / count;
  return (
    <g transform={`translate(${200 - w / 2} 0)`}>
      {box(1, y, w - 2, 232 - y, trim)}
      {box(-1, y, w + 2, 6, c)}
      {liftingEye(w / 2, y)}
      {code !== 831 && box(w - 51, y - 7, 31, 8, iron)}
      {door(7, y + 9, intake, h - 6, c)}
      {grille(12, y + 16, intake - 10, h - 24, trim)}
      {repeat(count, (i) => (
        <g>
          {door(intake + 11 + i * span, y + 9, span - 3, h - 6, c)}
          {i === 0 && code >= 804 && code !== 831 && vents(intake + 18, y + 18, span - 19, 4)}
        </g>
      ))}
      {controls(w - 70, y + 12)}
      {door(w - 70, y + 65, 60, h - 63, c)}
      {code === 831 ? (
        <>{tube(`M4 ${y + 25}h-10v38H4M${w - 4} ${y + 25}h10v38h-10`, 5)}</>
      ) : (
        <>
          {box(w - 62, y + 77, 27, 13, iron)}
          {disc(w - 49, 208, 9, trim)}
          {disc(w - 49, 208, 5, iron)}
        </>
      )}
      {skid(-4, 230, w + 8, trim)}
    </g>
  );
};

// AMMPS enclosures have a recessed digital panel, side access doors and a skid base.
const ammps = ({ name }) => {
  const index = Number(name.match(/10([3-7])0/)[1]) - 3;
  const w = 214 + index * 24,
    y = [117, 114, 98, 91, 83][index];
  const n = index < 2 ? 1 : index < 4 ? 2 : 3;
  const span = (w - 156) / n;
  const c = index === 1 || index === 3 ? olive : sand,
    trim = c === olive ? forest : tan;
  return (
    <g transform={`translate(${200 - w / 2} 0)`}>
      {box(0, y, w, 234 - y, trim, 6)}
      {panel(`M0 ${y + 13}L10 ${y - 2}H${w - 9}L${w} ${y + 13}Z`, c)}
      {liftingEye(w * 0.5, y - 2)}
      {box(8, y + 17, 68, 209 - y, c)}
      {controls(12, y + 21, true)}
      {box(14, y + 76, 55, 19, iron)}
      {repeat(3, (i) => disc(23 + i * 18, y + 85, 5, steel))}
      {repeat(n, (i) => (
        <g>
          {door(81 + i * span, y + 17, span - 4, 207 - y, c)}
          {i === 0 && index > 1 && grille(86, y + 24, span - 15, 29, trim)}
        </g>
      ))}
      {grille(w - 71, y + 17, 61, 207 - y, trim)}
      {repeat(3, (i) => box(w - 64 + 21 * i, y + 17, 3, 207 - y, c))}
      {skid(-4, 230, w + 8, trim)}
    </g>
  );
};

const chassis = (axles, c) => (
  <>
    {box(36, 192, 265, 19, c)}
    {box(42, 208, 252, 6, iron)}
    {tube("M296 201L363 221", 9, c)}
    {disc(370, 223, 9)}
    {disc(370, 223, 4, silver)}
    {tube("M321 205V249M311 249H331", 6, steel)}
    {axles.map((x) => (
      <g key={x}>
        {wheel(x, 26)}
        {repeat(6, (i) => (
          <circle transform={`rotate(${i * 60} ${x} 226)`} cx={x} cy="216" r="1.5" fill={iron} />
        ))}
        {tube(`M${x - 31} 217l10 -21h42l10 21`, 6, c)}
      </g>
    ))}
    {box(38, 197, 10, 8, red)}
    {box(285, 197, 10, 8, gold)}
  </>
);
const towable = ({ name }) => {
  const small = /802/.test(name),
    mil = /pu[- ]?80[23]/i.test(name);
  const c = mil ? (small ? sand : olive) : gold;
  const x = small ? 70 : 48,
    w = small ? 167 : 221,
    y = small ? 98 : mil ? 79 : 100;
  return (
    <>
      {box(x, y, w, 194 - y, c, 6)}
      {box(x - 2, y, w + 4, 6, iron)}
      {liftingEye(x + w / 2, y)}
      {grille(x + 8, y + 13, 52, 170 - y, mil ? forest : iron)}
      {door(x + 67, y + 12, w - 78, 172 - y, c)}
      {!small && controls(x + 147, y + 18, !mil)}
      {small ? (
        <>
          {box(242, 147, 51, 46, tan)}
          {tube("M242 158H293", 4)}
        </>
      ) : (
        box(275, 137, 20, 56, steel)
      )}
      {tube("M48 182V248M38 248H58", 6, steel)}
      {chassis([small ? 140 : 161], mil ? forest : iron)}
    </>
  );
};
const prime = ({ name }) => {
  const legacy = /012/.test(name),
    c = legacy ? sand : olive;
  return (
    <>
      {box(32, 85, 274, 112, c)}
      {box(30, 81, 278, 7, legacy ? tan : forest)}
      {repeat(legacy ? 3 : 2, (i) => grille(40 + i * 36, 96, 32, 89, legacy ? tan : forest))}
      {door(154, 96, 65, 89, c)}
      {door(222, 96, 74, 89, c)}
      {legacy ? (
        <>
          {box(117, 72, 115, 10, iron)}
          {box(34, 135, 15, 48, red, 6)}
          {box(36, 128, 12, 9, iron)}
        </>
      ) : (
        <>
          {box(116, 94, 31, 94, forest)}
          {vents(122, 100, 19, 13)}
          {controls(229, 105, true)}
          {tube("M253 82V63H235", 10)}
        </>
      )}
      {chassis(legacy ? [78, 140, 264] : [74, 136, 254], legacy ? tan : forest)}
    </>
  );
};
const socket = (x, y, r = 11) => (
  <g transform={`translate(${x} ${y}) scale(${r / 11})`}>
    {disc(0, 0, 11, black)}
    {disc(0, 0, 9, steel)}
    {box(-5, -5, 3, 6, black)}
    {box(2, -5, 3, 6, black)}
    {disc(0, 5, 2, black)}
  </g>
);
const inverter = () => (
  <>
    {box(105, 232, 44, 20, iron, 6)}
    {box(252, 232, 44, 20, iron, 6)}
    {tube("M143 124L166 84H236L257 124", 18, red)}
    {tube("M172 84H229", 14)}
    {box(110, 97, 35, 17, iron, 5)}
    {panel("M96 229L89 145Q90 115 121 108H267Q299 110 308 148L315 225Q315 241 292 241H117Q99 241 96 229Z", red)}
    {box(110, 132, 76, 91, iron, 13)}
    {vents(201, 141, 77, 11)}
    {socket(131, 163)}
    {socket(164, 163)}
    {disc(146, 199, 11, steel)}
    {disc(146, 199, 6, black)}
    {tube("M109 232H303", 6)}
  </>
);
const portable = ({ name }) => {
  const gas = /propane|lpg/i.test(name);
  return (
    <>
      <g transform={gas ? "translate(-44 0)" : undefined}>
        {box(96, 235, 50, 17)}
        {box(101, 109, 192, 39, gas ? blue : gold, 8)}
        {box(132, 100, 35, 10)}
        {box(111, 151, 87, 75, steel)}
        {disc(153, 188, 36)}
        {disc(153, 188, 29, steel)}
        {repeat(10, (i) => (
          <rect transform={`rotate(${i * 36} 153 188)`} x="150" y="163" width="6" height="15" rx="2" fill={iron} />
        ))}
        {disc(153, 188, 9)}
        {box(202, 153, 78, 68)}
        {socket(222, 175)}
        {socket(253, 175)}
        {box(214, 196, 42, 11, blue)}
        {disc(272, 203, 4, red)}
        {tube("M88 232V118Q88 97 107 97H281Q305 97 305 120V232Z", 9)}
        {tube("M186 150V231", 6)}
        {wheel(276, 23)}
      </g>
      {gas && (
        <>
          {tube("M245 187C272 207 272 103 323 132", 5)}
          {box(300, 122, 44, 28, steel, 6)}
          {box(309, 129, 25, 11, iron)}
          {box(299, 232, 47, 20, steel)}
          {box(282, 144, 80, 98, silver, 25)}
          {box(280, 190, 84, 6, steel)}
          {box(302, 164, 41, 15, blue)}
        </>
      )}
    </>
  );
};
const batteryStation = () => (
  <>
    {tube("M151 118V89H248V118", 15)}
    {box(80, 110, 240, 142, iron, 17)}
    {box(88, 119, 224, 119, blue, 10)}
    {box(103, 133, 96, 38, black)}
    {repeat(4, (i) => box(114 + 12 * i, 145, 8, 14, "#90dbbd"))}
    {disc(178, 152, 8, steel)}
    {vents(215, 137, 78, 5)}
    {box(102, 180, 194, 47)}
    {repeat(3, (i) => socket(124 + i * 40, 204, 14))}
    {box(237, 192, 42, 8, gold)}
    {box(237, 207, 42, 8, steel)}
  </>
);
const tower = ({ name }) => {
  const solar = /solar|battery/i.test(name);
  return (
    <>
      {tube("M170 192V82", 11, steel)}
      {tube("M170 113V79M77 87H263", 6)}
      {repeat(4, (i) => (
        <g transform={`translate(${81 + i * 48} 60)`}>
          {box(0, 0, 36, 31, iron, 4)}
          {box(4, 4, 28, 22, "#fff4bc")}
          {repeat(3, (j) => box(7 + j * 9, 7, 4, 16, "#ebc76a"))}
        </g>
      ))}
      {box(62, 145, 206, 51, solar ? steel : gold)}
      {solar ? (
        <g transform="translate(42 104) skewX(23)">
          {box(0, 0, 200, 74, blue)}
          {repeat(11, (i) => box(2 + i * 19, 0, 2, 73, silver))}
          {repeat(4, (i) => box(0, i * 24, 200, 2, silver))}
        </g>
      ) : (
        <>
          {tube("M116 146L170 117L223 146", 6, steel)}
          {grille(75, 151, 83, 36)}
          {door(169, 150, 91, 39, gold)}
        </>
      )}
      {tube("M74 204L40 248H57M258 205L291 248H277", 6)}
      {chassis([167], iron)}
    </>
  );
};
export const generatorArt = [
  ["tqg", /\bmep[- ]?(831|80[2-7])(?=[ab\s]|$)/, tactical, 173, 165],
  ["ammps", /\bmep[- ]?10[3-7]0[ab]?\b/, ammps, 177, 162],
  ["powerTrailer", /\bpu[- ]?80[23][ab]?\b|trailer[- ]mounted generator/, towable, 148, 144],
  ["primePower", /bear power unit|mep[- ]?012a?\b|\bbpu\b/, prime, 166, 144],
  ["inverter", /portable generator,? gasoline|gasoline portable generator|eu2200i/, inverter, 212, 178],
  [
    "openGenerator",
    /portable generator,? diesel|portable diesel generator|propane generator|lpg generator/,
    portable,
    172,
    167,
  ],
  ["powerStation", /solar generator|battery power station/, batteryStation, 180, 143],
  ["generatorTower", /^light tower|solar light tower/, tower, 178, 152],
];
