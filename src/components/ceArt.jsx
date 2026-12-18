import React from "react";
import {iron, steel, silver, gold, red, olive, box, disc, panel, tube, wheel, vents} from "./equipmentParts";
const engine = (x, y, s = 1) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    {box(5, 26, 84, 57)}
    {box(61, 34, 36, 42, steel)}
    {vents(68, 39, 22)}
    {box(0, 5, 85, 27, silver, 7)}
    {box(13, 0, 24, 7)}
    {box(2, 34, 60, 51, red, 12)}
    {disc(32, 59, 23)}
    {disc(32, 59, 17, steel)}
    {disc(32, 59, 12)}
    {disc(32, 59, 5, silver)}
    {tube("M12 48L-1 37M-6 42L4 32", 4)}
    {box(0, 82, 97, 5)}
  </g>
);
const trailer = (tandem = false) => (
  <>
    {box(47, 193, 240, 15)}
    {tube("M280 201L354 218", 9)}
    {disc(358, 218, 8)}
    {disc(358, 218, 4, silver)}
    {tube("M306 208V248M295 248H317")}
    {tandem && wheel(109, 25)}
    {wheel(165, 25)}
    {tube(tandem ? "M74 217L86 194H188L199 217" : "M130 217L142 194H188L199 217", 7, steel)}
  </>
);
const compressor = (width, height, tandem) => (
  <g>
    <g transform={`translate(${167 - width / 2} ${194 - height})`}>
      {box(0, 0, width, height, gold, 9)}
      {box(0, height - 15, width, 15, iron)}
      {box(9, 9, 49, height - 31, "#b97b1a")}
      {vents(15, 15, 37, Math.floor((height - 40) / 6))}
      {box(65, 9, width - 123, height - 31, "#ffbf43")}
      {box(72, 19, 12, 6)}
      {box(width - 50, 12, 42, 44)}
      {disc(width - 29, 27, 10, silver)}
      {tube(`M${width - 29} 27l5 -5`, 2)}
      {disc(width - 39, 46, 4, red)}
      {disc(width - 20, 46, 4, olive)}
      {tube("M86 0V-11H108V0", 5)}
      {tube("M24 0V-14L14 -18", 8)}
    </g>
    {trailer(tandem)}
  </g>
);
const pump = (x, y, r) => (
  <g transform={`translate(${x} ${y}) scale(${r / 40})`}>
    {box(-14, -65, 28, 44, steel)}
    {box(-19, -70, 38, 8)}
    {box(0, -13, 58, 26, steel)}
    {box(52, -18, 8, 36)}
    {disc(0, 0, 40, steel)}
    {disc(0, 0, 34, silver)}
    {disc(0, 0, 23, iron)}
    {disc(0, 0, 18, steel)}
    {disc(0, 0, 13)}
    {disc(-21, -21, 3)}
    {disc(21, -21, 3)}
    {disc(-21, 21, 3)}
    {disc(21, 21, 3)}
  </g>
);
const cage = (
  <>
    {tube("M85 247V127Q85 108 104 108H294Q314 108 314 127V247Z", 9)}
    {box(88, 236, 222, 10, steel)}
  </>
);
const trash = (r) => (
  <>
    {cage}
    {engine(101, 139, 1.12)}
    {pump(247, 236 - r, r)}
    {tube("M206 111V236", 5)}
  </>
);
const hose = (x, y, r) => (
  <>
    {[r, r - 7, r - 14].map((a) => (
      <circle key={a} cx={x} cy={y} r={a} stroke={iron} strokeWidth="5" fill="none" />
    ))}
  </>
);
const handle = tube("M175 216L83 92H48", 8);
const deck = (
  <>
    {handle}
    {box(114, 207, 189, 22, gold)}
    {wheel(137, 23)}
    {wheel(287, 18)}
  </>
);
const plant = (body) => (
  <>
    {tube("M74 115V190L161 112V190L74 115H263V190L161 112", 5, steel)}
    {body}
    {trailer(true)}
  </>
);
const conveyor = (
  <>
    {tube("M190 178L353 83", 17)}
    {tube("M190 178L353 83", 10, gold)}
    {disc(353, 83, 5)}
    {tube("M268 191L315 105L328 236", 5, steel)}
  </>
);

// Specific tools precede broad terms like "heater", "plant" and "engine".
export const ceTools = [
  ["compressor750", /compressor.*750/, () => compressor(242, 112, true)],
  ["compressor375", /compressor.*375/, () => compressor(218, 94, false)],
  ["compressor185", /air compressor.*towable|185 cfm.*compressor/, () => compressor(184, 76, false)],
  [
    "portableCompressor",
    /air compressor.*portable|portable air compressor/,
    () => (
      <>
        {tube("M136 216L82 134H55", 8)}
        {box(90, 172, 226, 65, red, 32)}
        {box(120, 181, 164, 5, "#fb845d")}
        {wheel(116, 21)}
        {box(277, 234, 20, 18)}
        {engine(131, 95, 0.9)}
        {tube("M251 164L235 119M251 164L275 119", 19, steel)}
        {disc(253, 153, 20)}
        {vents(222, 112, 25, 3)}
        {vents(262, 112, 25, 3)}
        {tube("M275 125Q305 119 294 175", 4)}
      </>
    ),
  ],
  ["trash3", /trash pump.*3|3.inch trash pump/, () => trash(44)],
  ["trash2", /trash pump/, () => trash(33)],
  [
    "dewatering",
    /water pump.*towable|dewatering pump/,
    () => (
      <>
        {engine(62, 94, 1.15)}
        {pump(224, 150, 45)}
        {trailer()}
      </>
    ),
  ],
  [
    "fuelPump",
    /fuel pump.*engine.driven|350 gpm.*pump/,
    () => (
      <>
        {cage}
        {engine(101, 145)}
        {box(198, 159, 94, 76, olive)}
        {pump(242, 193, 31)}
        {tube("M113 145V128H221V149", 8, steel)}
        {disc(273, 143, 14)}
        {disc(273, 143, 10, silver)}
        {tube("M273 143l4 -6", 2)}
      </>
    ),
  ],
  [
    "welder",
    /welder/,
    () => (
      <>
        {tube("M171 116V92H217V116M111 119V91L99 85", 9)}
        {box(68, 112, 255, 131, red, 9)}
        {box(64, 236, 265, 16)}
        {vents(81, 132, 52, 11)}
        {box(229, 121, 85, 108)}
        {disc(253, 149, 14, steel)}
        {disc(290, 149, 14, steel)}
        {box(241, 175, 58, 14, silver)}
        {disc(253, 210, 8, red)}
        {disc(290, 210, 8, steel)}
        {tube("M253 210Q342 288 351 204L340 164", 5)}
        {tube("M333 172L346 151", 10)}
      </>
    ),
  ],
  [
    "trailerWasher",
    /pressure washer.*trailer|trailer.*pressure washer/,
    () => (
      <>
        {box(49, 93, 127, 104, silver, 25)}
        {box(92, 84, 36, 10)}
        {tube("M79 97V193M146 97V193", 6, steel)}
        {engine(181, 125, 0.8)}
        {hose(257, 122, 36)}
        {trailer()}
      </>
    ),
  ],
  [
    "washer",
    /pressure washer/,
    () => (
      <>
        {tube("M244 246H268V221H142L91 104Q85 90 107 90H134", 9)}
        {engine(146, 134)}
        {wheel(139, 28)}
        {box(243, 180, 39, 39, gold)}
        {hose(116, 132, 36)}
        {tube("M267 208Q310 264 326 222L276 123", 4)}
        {tube("M282 134L262 96H242L267 111", 9)}
        {tube("M262 96L246 64", 4)}
      </>
    ),
  ],
  [
    "trowel",
    /power trowel/,
    () => (
      <>
        {tube("M187 207L80 87H44", 9)}
        {engine(156, 104)}
        {tube("M103 243L140 203H270L312 243M205 190V243M82 229H328", 6, steel)}
        {box(75, 240, 260, 12)}
        {panel("M205 221L301 237H111Z", iron)}
      </>
    ),
  ],
  [
    "vibrator",
    /concrete vibrator/,
    () => (
      <>
        {engine(84, 139, 1.17)}
        {box(71, 239, 141, 13)}
        {tube("M192 208C339 317 374 103 280 136S188 204 278 189", 10)}
        {tube("M270 190L348 179", 16, steel)}
      </>
    ),
  ],
  [
    "breaker",
    /rock drill|breaker.*power pack/,
    () => (
      <>
        {powerPack()}
        {tube("M217 151C281 95 231 234 307 137", 5)}
        {tube("M305 197V249", 6)}
        {box(291, 112, 28, 99, gold)}
        {tube("M276 111H335M305 111V135", 10)}
        {vents(296, 154, 18)}
      </>
    ),
  ],
  [
    "compactor",
    /plate compactor/,
    () => (
      <>
        {handle}
        {engine(148, 122, 1.1)}
        {box(115, 214, 166, 22, gold)}
        {disc(266, 221, 20)}
        {tube("M99 232L117 246H294L310 232", 11)}
      </>
    ),
  ],
  [
    "rammer",
    /rammer|jumping jack/,
    () => (
      <>
        {tube("M195 152L124 113V73H235L255 131Z", 8)}
        {engine(154, 84, 0.85)}
        {box(183, 155, 51, 30, gold)}
        {box(189, 184, 40, 45, steel)}
        {vents(184, 186, 50, 7)}
        {box(191, 225, 36, 15, gold)}
        {box(164, 239, 99, 13)}
      </>
    ),
  ],
  ["hydraulic", /hydraulic power unit/, powerPack],
  [
    "auger",
    /earth auger/,
    () => (
      <>
        {tube("M57 108H341M65 101V115M334 101V115", 9)}
        {engine(158, 64, 0.86)}
        {tube("M200 137V249", 6)}
        {[144, 169, 194, 219].map((y) => (
          <path
            key={y}
            transform={`translate(200 ${y})`}
            d="M-36 0Q0 14 36 0V10L-36 26Z"
            fill={steel}
            stroke={iron}
            strokeWidth="2"
          />
        ))}
      </>
    ),
  ],
  [
    "grinder",
    /stump grinder/,
    () => (
      <>
        {handle}
        {engine(129, 114)}
        {tube("M135 191L303 207", 24, steel)}
        {wheel(161, 39)}
        {disc(300, 211, 40)}
        {disc(300, 211, 31, steel)}
        {disc(300, 211, 10)}
        {panel("M243 208A57 57 0 0 1 357 208Z")}
        {vents(284, 173, 32, 4)}
      </>
    ),
  ],
  [
    "chipper",
    /wood chipper/,
    () => (
      <>
        {panel("M45 99L140 144V188H93L45 163Z")}
        {tube("M45 99V163", 8)}
        {tube("M162 155V94Q162 68 190 68H239L269 84", 24, gold)}
        {disc(159, 159, 46, iron)}
        {disc(159, 159, 37, gold)}
        {disc(159, 159, 11)}
        {engine(200, 119, 0.86)}
        {trailer()}
      </>
    ),
  ],
  [
    "snowBlower",
    /snow blower/,
    () => (
      <>
        {handle}
        {engine(122, 115)}
        {box(114, 197, 157, 31, red)}
        {wheel(155, 38)}
        {tube("M255 161V90L298 76", 24)}
        {panel("M220 248V174Q220 148 253 148H338L314 248Z", red)}
        {disc(292, 201, 38)}
        {disc(292, 201, 31, steel)}
        {tube("M269 218L315 184M292 172V231", 8)}
        {box(216, 244, 128, 8)}
      </>
    ),
  ],
  [
    "leafBlower",
    /leaf blower/,
    () => (
      <>
        {tube("M92 144L113 97H182L195 141", 11)}
        {panel("M151 139L246 177L360 224L351 252L154 198Z", iron)}
        {tube("M239 175L226 211", 10, steel)}
        {box(77, 215, 98, 37, silver)}
        {disc(136, 179, 65, red)}
        {disc(136, 179, 49)}
        {disc(136, 179, 41, steel)}
        {vents(107, 153, 58, 10)}
        {disc(136, 179, 11)}
      </>
    ),
  ],
  [
    "trimmer",
    /string trimmer|weed eater/,
    () => (
      <>
        {tube("M111 132L318 222", 9, steel)}
        {engine(49, 83, 0.78)}
        {tube("M174 159L185 119Q234 112 210 174M122 136L150 148", 9)}
        {panel("M255 232Q268 190 330 218L329 232Z", red)}
        {box(304, 222, 35, 27)}
        {tube("M266 250H367", 3)}
      </>
    ),
  ],
  [
    "mower",
    /push mower|lawn mower/,
    () => (
      <>
        {panel("M72 160L151 174L176 221H74Z", iron)}
        {deck}
        {engine(177, 135, 0.85)}
        {tube("M55 101L79 101L177 204", 3, steel)}
      </>
    ),
  ],
  [
    "crusher",
    /rock crusher/,
    () =>
      plant(
        <>
          {conveyor}
          {panel("M33 76H174L135 150H84Z")}
          {box(82, 139, 102, 53, steel)}
          {wheel(125, 34, 156)}
          {tube("M48 92H161", 5)}
        </>,
      ),
  ],
  [
    "screen",
    /screening plant/,
    () =>
      plant(
        <>
          {conveyor}
          <g transform="rotate(16 145 120)">
            {box(48, 87, 192, 63, gold)}
            {vents(57, 96, 172, 3)}
            {vents(57, 122, 172, 3)}
            {disc(145, 118, 17, steel)}
            {disc(145, 118, 7)}
          </g>
        </>,
      ),
  ],
  [
    "batch",
    /concrete batch plant/,
    () =>
      plant(
        <>
          {panel("M65 70H144V129L106 174L65 129Z", silver)}
          {box(63, 64, 83, 10, steel)}
          {tube("M102 175L215 99", 15, steel)}
          {panel("M171 78H282L254 148H199Z")}
          {box(207, 148, 43, 32)}
          {tube("M226 85V144", 5)}
        </>,
      ),
  ],
  [
    "asphalt",
    /asphalt plant/,
    () =>
      plant(
        <>
          {box(60, 92, 183, 65, steel, 24)}
          {tube("M92 94V155M197 94V155", 12)}
          {box(235, 73, 42, 103, gold)}
          {box(247, 52, 18, 28)}
          {box(235, 51, 42, 7)}
          {disc(71, 126, 26, iron)}
          {disc(71, 126, 16, red)}
          {vents(122, 108, 46)}
        </>,
      ),
  ],
  [
    "cordless",
    /cordless power tool/,
    () => (
      <>
        {[66, 211].map((x, i) => (
          <g key={x} transform={`translate(${x} ${i * 40.32}) scale(${i ? 0.84 : 1})`}>
            {panel("M31 133H73L62 213H20Z", iron)}
            {box(30, 151, 23, 52, gold)}
            {box(62, 144, 14, 18)}
            {box(7, 208, 88, 44)}
            {box(16, 222, 70, 18, gold)}
            {box(0, 87, i ? 74 : 95, 60, gold, 11)}
            {vents(8, 99, 21)}
            {box(i ? 69 : 88, 92, 23, 50)}
            {box(i ? 92 : 111, 102, 19, 30, steel)}
            {tube(i ? "M111 117H146" : "M129 117H142", 6)}
          </g>
        ))}
      </>
    ),
  ],
  [
    "torpedo",
    /space heater.*kerosene|torpedo heater/,
    () => (
      <>
        {tube("M96 205L65 144H40M270 211V248H295", 8)}
        {box(81, 184, 224, 40)}
        {wheel(124, 28)}
        {box(83, 96, 231, 87, gold, 25)}
        {box(292, 96, 33, 87, iron, 12)}
        {box(307, 104, 16, 71, steel, 8)}
        {vents(100, 116, 45, 9)}
        {tube("M158 96V81H220V96")}
      </>
    ),
  ],
  [
    "tentHeater",
    /h-45|tent heater/,
    () => (
      <>
        {box(175, 59, 49, 43)}
        {box(169, 54, 61, 9, steel)}
        {box(123, 97, 154, 135, olive, 17)}
        {box(118, 108, 164, 9)}
        {box(119, 220, 162, 11)}
        {box(136, 230, 15, 22)}
        {box(249, 230, 15, 22)}
        {box(167, 144, 66, 63, iron)}
        {vents(175, 153, 49, 6)}
        {tube("M277 164H302V210", 6, steel)}
        {box(292, 172, 20, 20, red)}
      </>
    ),
  ],
  [
    "outboard",
    /outboard motor/,
    () => (
      <>
        {tube("M167 115L68 93", 11)}
        {panel("M157 122Q134 65 175 61H251Q288 61 263 122Z", iron)}
        {tube("M164 103H264", 6, red)}
        {vents(213, 75, 45, 4)}
        {panel("M165 120H245L216 202L225 225L194 252L186 182Z", steel)}
        {tube("M178 144H146V180M171 201H247", 8)}
        {box(182, 211, 69, 18)}
        {panel("M246 220Q220 174 262 188L253 219Q282 251 245 250Z", iron)}
      </>
    ),
  ],
];

function powerPack() {
  return (
    <>
      {tube("M86 220V102H211V240H97Z", 9)}
      {box(91, 189, 117, 47, gold)}
      {engine(97, 113, 0.88)}
      {wheel(93, 25)}
      {box(195, 225, 20, 27)}
      {disc(210, 145, 10, steel)}
      {disc(210, 170, 10, red)}
      {hose(119, 166, 41)}
    </>
  );
}
