import React from "react";
import { box, disc, panel, tube, wheel, vents, iron, steel, silver, olive, gold, red } from "./equipmentParts";

const glass = "#a9d5e1",
  navy = "#354e61",
  green = "#465439",
  sand = "#bcab80",
  orange = "#d56825";
const repeat = (n, draw) => Array.from({ length: n }, (_, i) => <g key={i}>{draw(i)}</g>);
const beacon = (x, y) => (
  <>
    {box(x, y - 9, 10, 10, gold)}
    {box(x - 2, y, 14, 4)}
  </>
);
const tire = (x, r, c = steel, rough = false) => (
  <g transform={`translate(${x} ${252 - r})`}>
    {disc(0, 0, r, iron)}
    {rough && <circle r={r - 2} fill="none" stroke="#141c21" strokeWidth="4" strokeDasharray="7 4" />}
    {disc(0, 0, r * 0.59, c)}
    {disc(0, 0, r * 0.43, steel)}
    {disc(0, 0, r * 0.2, iron)}
    {repeat(6, (i) => (
      <circle transform={`rotate(${60 * i})`} cy={-r * 0.32} r={r * 0.055} fill={iron} />
    ))}
  </g>
);
const cab = (x, y, c, w = 86, h = 98) => (
  <g transform={`translate(${x} ${y}) scale(${w / 86} ${h / 98})`}>
    {panel("M0 98V0H69L86 61V98Z", c)}
    {panel("M6 6H63L77 59H6Z", glass)}
    {tube("M37 4V60M10 70H21", 4)}
    {tube("M52 58L69 23", 2, navy)}
    {tube("M10 35L14 57H31M55 59L61 46M55 44L67 48", 4)}
    {box(-4, -4, 77, 7)}
    {beacon(9, -7)}
    {box(7, 86, 57, 6, steel)}
  </g>
);
const mast = (x, top) => (
  <>
    {box(x, top, 10, 233 - top)}
    {box(x + 12, top + 7, 7, 226 - top, steel)}
    {box(x - 2, top, 21, 7)}
    {disc(x + 6, top + 6, 3, silver)}
    {tube(`M${x + 8} ${top + 10}V209`, 2, steel)}
  </>
);
const forks = (x, y, length, c = iron) => (
  <g transform={`translate(${x} ${y})`}>
    {tube("M0 -9V-76H17V-9ZM0 -45H17M0 -59H17", 4, c)}
    {box(-7, -50, 28, 41, c)}
    {panel(`M14 -36H22V-5H${length - 10}L${length} 1H14Z`, iron)}
    {disc(6, -29, 5, steel)}
  </g>
);

const counterbalance = ({ name, gas, battery }) => {
  const lithium = /lithium/i.test(name),
    electric = battery || /electric/i.test(name);
  const c = lithium ? navy : electric ? orange : gold;
  return (
    <>
      {mast(254, 63)}
      {forks(279, 244, 103)}
      {tube("M226 184L258 137", 9, steel)}
      {tube("M118 171V85H213L243 172", 8)}
      {box(108, 78, 118, 10)}
      {beacon(122, 76)}
      {tube("M139 121L147 158H181", 12)}
      {tube("M206 169L220 132M209 128L232 136", 6)}
      {panel("M51 217V177Q51 151 77 151H131L159 169H194V190H219V166H253V223H51Z", c)}
      {box(63, 208, 167, 17)}
      {electric ? (
        <>
          {box(117, 172, 75, 37, iron)}
          {box(125, 179, 58, 23, lithium ? steel : navy)}
          {repeat(lithium ? 4 : 6, (i) => box(130 + i * (lithium ? 13 : 8), 183, 5, 14, lithium ? "#89dac5" : steel))}
        </>
      ) : (
        vents(69, 164, 49, 5)
      )}
      {gas && (
        <>
          {box(49, 120, 68, 31, silver, 14)}
          {tube("M67 121V150M99 121V150", 5, steel)}
          {tube("M49 136Q38 136 50 177", 4)}
        </>
      )}
      {tire(91, 24)}
      {tire(227, 32)}
    </>
  );
};
const jack = ({ name }) => {
  const lithium = /lithium/i.test(name),
    c = lithium ? orange : red;
  return (
    <>
      {tube("M114 195L68 91", 11, steel)}
      {tube("M68 94L48 90Q34 68 55 68H83Q99 68 91 89Z", 7)}
      {box(59, 75, 21, 22)}
      {disc(69, 81, 5, red)}
      {panel("M77 235V175Q77 153 99 153H155L178 216H334L361 234H148Z", c)}
      {box(95, 144, 56, 21)}
      {disc(105, 151, 4, gold)}
      {lithium ? (
        <>
          {box(109, 167, 43, 45, iron)}
          {box(116, 173, 28, 9, "#82d3c4")}
        </>
      ) : (
        vents(106, 175, 36, 4)
      )}
      {tube("M153 220L181 237H354", 9, c)}
      {disc(112, 226, 24)}
      {tire(112, 18)}
      {wheel(319, 10)}
      {wheel(342, 10)}
    </>
  );
};
const aisle = ({ name }) => {
  const picker = /picker/i.test(name);
  return (
    <>
      {box(72, 222, 236, 17, iron)}
      {box(73, 172, 97, 57, orange)}
      {tire(106, 18)}
      {wheel(292, 12)}
      {mast(169, 58)}
      {vents(86, 182, 45)}
      {box(142, 184, 19, 32)}
      {picker ? (
        <>
          {tube("M191 91H277V97M199 94V184M199 127H264V184M199 152H264", 5, steel)}
          {box(189, 176, 91, 17, gold)}
          {box(193, 115, 27, 47, iron)}
          {tube("M274 147V190H373", 7)}
        </>
      ) : (
        <>
          {tube("M81 173V91H166M87 146H118L135 172", 7)}
          {box(73, 85, 94, 9, orange)}
          {tube("M146 174V139H161", 6)}
          {tube("M185 135L259 203M185 203L259 135", 8, steel)}
          {disc(224, 169, 7)}
          {box(256, 125, 9, 86)}
          {forks(269, 211, 105)}
        </>
      )}
    </>
  );
};
const telehandler = ({ name }) => {
  const light = /lcrtf|light capability/i.test(name),
    atlas = /atlas|all terrain lifter/i.test(name),
    extended = /ebfl|extended boom/i.test(name),
    variable = /variable reach|vrfl/i.test(name);
  const c = atlas || extended ? olive : light ? sand : variable ? gold : orange;
  const y = extended ? 75 : atlas ? 86 : light ? 124 : variable ? 105 : 94;
  const r = light ? 29 : atlas ? 39 : extended ? 37 : 34;
  return (
    <>
      {panel("M38 204V137H89L119 175H271V214H54Z", c)}
      {tube(`M89 193L234 ${y + (151 - y) * 0.28}`, 9, steel)}
      {tube(`M63 151L299 ${y}`, 17, steel)}
      {tube(`M63 151L200 ${151 + (y - 151) * 0.58}`, 26, c)}
      {(atlas || extended) && tube(`M202 ${151 + (y - 151) * 0.59}L254 ${y + (151 - y) * 0.19}`, 21, green)}
      {disc(63, 151, 10)}
      {tube(`M298 ${y}l-9 25L306 ${y + 66}`, 11, c)}
      {disc(298, y, 7)}
      {forks(306, y + 86, 78)}
      {cab(105, light ? 122 : atlas ? 99 : 107, c, light ? 71 : 87, light ? 76 : 95)}
      {box(42, 170, 62, 34, c)}
      {vents(53, 174, 37, 4)}
      {box(124, 203, 70, 12)}
      {tube("M138 211V227H184V211M138 217H184", 4, steel)}
      {extended && tube("M267 179L289 240H302", 9, olive)}
      {tire(83, r, c, true)}
      {tire(242, r, c, true)}
    </>
  );
};
const tram = () => (
  <>
    {box(27, 131, 98, 75, olive)}
    {vents(38, 140, 61, 6)}
    {tube("M100 134V91L94 83", 8)}
    {cab(119, 78, olive, 77, 106)}
    {box(39, 179, 143, 31, green)}
    {box(175, 186, 99, 24, olive)}
    {disc(182, 193, 12)}
    {disc(182, 193, 6, steel)}
    {tube("M190 182L219 122L286 157L305 208", 17, olive)}
    {tube("M200 176L271 151M231 121L303 174", 6, steel)}
    {disc(220, 122, 8)}
    {disc(286, 157, 8)}
    {forks(305, 244, 81)}
    {tire(78, 42, olive, true)}
    {tire(247, 42, olive, true)}
  </>
);
const containerHandler = ({ name }) => {
  const top = /top loader/i.test(name),
    kalmar = /kalmar|rt240/i.test(name);
  const c = top ? red : kalmar ? sand : olive;
  const h = top ? 102 : kalmar ? 82 : 98;
  return (
    <>
      {box(30, 154, 233, 56, c)}
      {box(35, 194, 222, 19, iron)}
      {vents(40, 160, 56, 4)}
      {top ? (
        <>
          {mast(244, 59)}
          {tube("M212 182L247 114", 10, steel)}
          {box(261, 90, 23, 92, iron)}
        </>
      ) : (
        <>
          {tube(`M51 156L314 ${h - 14}`, 18, steel)}
          {tube(`M51 156L218 ${156 + (h - 170) * 0.635}`, 27, c)}
          {tube(`M88 187L223 ${h + 26}`, 10, steel)}
          {disc(51, 156, 10)}
          {tube(`M313 ${h - 14}V${h + 2}`, 11)}
        </>
      )}
      {cab(top ? 121 : 104, top ? 82 : 121, c, top ? 100 : 81, top ? 104 : 72)}
      {box(267, h, 109, 13, iron)}
      {tube(`M273 ${h + 20}V${h + 9}H371V${h + 20}`, 6, gold)}
      {kalmar ? (
        <>
          {box(273, h + 16, 98, 105, navy)}
          {repeat(7, (i) => box(279 + i * 13, h + 22, 6, 92, steel))}
        </>
      ) : (
        repeat(2, (i) => box(274 + i * 88, h + 18, 10, 10, iron))
      )}
      {tire(74, 36, c, !top)}
      {tire(222, 40, c, !top)}
    </>
  );
};

// Roller decks, lift links and operator stations for cargo transfer.
const deck = (x, y, w, n, c) => (
  <g transform={`translate(${x} ${y})`}>
    {box(0, 0, w, 17, c)}
    {box(0, 13, w, 5, iron)}
    {repeat(n, (i) => (
      <g>
        {disc(7 + (i * (w - 14)) / (n - 1), 0, 4, iron)}
        {disc(7 + (i * (w - 14)) / (n - 1), 0, 2, steel)}
      </g>
    ))}
    {repeat(4, (i) => box(5 + (i * (w - 19)) / 3, 6, 9, 5, gold))}
  </g>
);
const scissors = (x, y, w, c) => (
  <g transform={`translate(${x} ${y})`}>
    {tube(`M0 0L${w} ${210 - y}M${w} 0L0 ${210 - y}`, 10, c)}
    {tube(`M${w * 0.25} ${210 - y}L${w * 0.62} ${(210 - y) * 0.34}`, 6, steel)}
    {disc(w / 2, (210 - y) / 2, 7)}
    {disc(w / 2, (210 - y) / 2, 3, silver)}
  </g>
);
const cargoLoader = ({ name }) => {
  const tunner = /tunner|60k/i.test(name),
    hal = /halvorsen|ngsl|25k/i.test(name);
  const c = tunner ? green : hal ? olive : steel;
  const x = hal ? 50 : 25,
    y = tunner ? 139 : hal ? 126 : 153;
  const wheels = tunner ? [49, 92, 174, 256, 318] : hal ? [85, 127, 297] : [69, 115, 305];
  return (
    <>
      {box(x, 205, 355 - x, 19, c)}
      {box(x + 6, 222, 340 - x, 5)}
      {scissors(x + 24, y + 15, 232 - x, c)}
      {deck(x, y, 340 - x, tunner ? 21 : hal ? 13 : 17, c)}
      {tube(`M${x + 4} ${y - 3}v-24h59v24m-30 0v-24`, 3, iron)}
      {box(137, 187, 98, 35, c)}
      {vents(145, 193, 33, 4)}
      {box(189, 195, 36, 19, iron)}
      {cab(268, y - 27, c, 80, 236 - y)}
      {box(343, 191, 16, 14, gold)}
      {wheels.map((p) => (
        <g key={p}>{tire(p, tunner ? 17 : 20, c)}</g>
      ))}
    </>
  );
};
const deckLoader = ({ name }) => {
  const lower = /lower/i.test(name),
    wide = /wide|wbel/i.test(name);
  const y = lower ? 157 : wide ? 114 : 99,
    front = lower ? 147 : 101;
  const c = wide ? navy : steel;
  return (
    <>
      {box(37, 207, 318, 20, c)}
      {scissors(55, y + 15, 161, c)}
      {deck(29, y, 207, 12, silver)}
      {tube(`M258 210V${front + 12}M326 210V${front + 12}`, 10, iron)}
      {tube(`M257 205L326 ${front + 15}M326 205L257 ${front + 15}`, 6, steel)}
      {deck(238, front, 133, 8, wide ? gold : silver)}
      {tube(`M248 ${front}v-35h65v35m-65 -17h65`, 4, c)}
      {box(322, front - 21, 33, 20, navy)}
      {beacon(336, front - 22)}
      {box(146, 185, 88, 38, c)}
      {vents(155, 192, 45, 4)}
      {tire(68, 17)}
      {tire(105, 17)}
      {tire(292, 21)}
      {wide && tire(336, 20)}
    </>
  );
};
const loaderTrailer = () => (
  <>
    {deck(37, 165, 274, 15, olive)}
    {box(47, 183, 255, 25, green)}
    {tube("M304 184L365 211M326 199V247H342", 8, steel)}
    {disc(370, 213, 9)}
    {disc(370, 213, 4, silver)}
    {tube("M67 204V225H131V204M223 205V224H277V205", 8)}
    {tire(88, 25, olive)}
    {tire(255, 25, olive)}
  </>
);
const beltLoader = () => (
  <>
    {box(62, 185, 247, 37, steel)}
    {box(53, 218, 268, 9)}
    {tire(98, 21)}
    {tire(276, 21)}
    {tube("M159 189L291 105M273 190L212 131", 10)}
    {box(204, 175, 48, 42, silver)}
    {vents(212, 185, 32, 4)}
    {cab(73, 125, steel, 68, 76)}
    <g transform="translate(36 188) rotate(-18)">
      {box(0, -10, 337, 20)}
      {box(2, -5, 333, 10, gold)}
      {disc(10, 0, 6, steel)}
      {disc(327, 0, 6, steel)}
      {tube("M176 -10V-41H326V-10M253 -41V-10", 4, steel)}
    </g>
  </>
);
const tug = ({ name }) => {
  const large = /mb-?2/i.test(name),
    open = /30a/i.test(name),
    bob = /bobtail/i.test(name),
    electric = /electric/i.test(name),
    lift = /towbarless|tltv/i.test(name);
  const c = electric ? navy : large ? olive : bob ? green : steel;
  return (
    <>
      {box(38, 198, 325, 18)}
      {box(49, 159, 302, 63, c, 7)}
      {box(47, 211, 305, 12, iron)}
      {lift ? (
        <>
          {panel("M48 156H188L166 199H48Z", silver)}
          {tube("M48 206L115 185H165L179 169", 10)}
          {disc(120, 185, 10, gold)}
        </>
      ) : (
        <>
          {vents(62, 170, 59, 5)}
          {box(54, 151, 72, 9, c)}
        </>
      )}
      {open ? (
        <>
          {tube("M157 119L164 158H199M221 158L231 130M219 125L243 135", 8)}
          {tube("M259 158L240 98H253L270 158", 6, navy)}
          {beacon(131, 151)}
        </>
      ) : (
        <>
          {cab(
            lift ? 207 : bob ? 171 : 135,
            bob ? 87 : large ? 104 : 114,
            c,
            bob ? 107 : 100,
            bob ? 115 : large ? 96 : 87,
          )}
          {box(181, 207, 40, 6, steel)}
        </>
      )}
      {box(316, 172, 22, 12, silver)}
      {box(49, 198, 11, 8, red)}
      {electric ? box(185, 174, 41, 16, "#86d2bd") : !lift && vents(282, 164, 27, 3)}
      {tire(101, large ? 33 : 26, c)}
      {tire(297, large ? 33 : 26, c)}
    </>
  );
};
const carrier = () => (
  <>
    {box(42, 195, 298, 29, navy)}
    {box(39, 165, 171, 35, steel)}
    {repeat(5, (i) => box(50 + 35 * i, 169, 4, 28))}
    {tube("M226 127L233 168H265", 11)}
    {box(222, 172, 46, 23)}
    {tube("M310 195L290 144M279 151L301 137", 6)}
    {panel("M292 208L311 157L344 168V213Z", navy)}
    {tire(87, 23)}
    {tire(311, 23)}
  </>
);

export const mheArt = [
  ["palletJack", /pallet jack|walkie pallet/, jack, 111, 190],
  ["aisleTruck", /order picker|reach truck/, aisle, 98, 180],
  ["containerHandler", /container handler|\brtch\b|rt-?240/, containerHandler, 140, 165],
  ["tram", /\btram\b|624kr/, tram, 140, 143],
  [
    "reachHandler",
    /variable reach|extended boom forklift|extendable boom forklift|telehandler|all terrain lifter|\b(atlas|vrfl|ebfl|lcrtf)\b|light capability rough terrain/,
    telehandler,
    139,
    158,
  ],
  ["loaderTrailer", /halvorsen.*trailer/, loaderTrailer, 165, 170],
  ["deckLoader", /wide body elevator|\bwbel\b|main deck loader|lower deck loader/, deckLoader, 166, 183],
  ["beltLoader", /belt loader/, beltLoader, 211, 181],
  ["carrier", /burden carrier/, carrier, 134, 168],
];
export { counterbalance, cargoLoader, tug };
