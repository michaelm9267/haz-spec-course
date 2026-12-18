import React from "react";
import { iron, steel, silver, gold, red, box, disc, panel, tube, wheel, vents } from "./equipmentParts";

const army = "#536046",
  dark = "#394438",
  gray = "#82909b",
  light = "#bac6ce",
  glass = "#183849",
  shine = "#77b1c7";
const repeat = (n, draw) => Array.from({ length: n }, (_, i) => <g key={i}>{draw(i)}</g>);
const rotor = (x, y, r) => (
  <g transform={`translate(${x} ${y})`}>
    {tube("M0 0V33", 7, steel)}
    {tube("M-10 0L-5 17H5L10 0", 3)}
    {tube(`M${-r} 5 Q-80 -1 0 0T${r} 5`, 4)}
    {box(-r, 3, 9, 4, gold)}
    {box(r - 9, 3, 9, 4, gold)}
    {box(-14, -4, 28, 8)}
    {disc(0, 0, 5, steel)}
  </g>
);
const tailFan = (x, y, n = 4, r = 24) => (
  <g transform={`translate(${x} ${y}) rotate(28)`}>
    {repeat(n, (i) => (
      <g transform={`rotate(${(i * 360) / n})`}>
        {box(-2, -r, 4, r, iron, 1)}
        {box(-2, -r, 4, 5, silver, 0)}
      </g>
    ))}
    {disc(0, 0, 5, steel)}
  </g>
);
const gear = (x, y, dx = 0, r = 10) => (
  <>
    {tube(`M${x} ${y}l${dx} ${252 - r - y}`, 5, iron)}
    {wheel(x + dx, r)}
  </>
);
const skids = (
  <>
    {tube("M190 197L174 239H307L326 232", 4, steel)}
    {tube("M183 197L165 249H307Q322 249 336 239M277 212L288 249", 5)}
  </>
);
const windowRow = (x, y, n, w = 17, h = 18) =>
  repeat(n, (i) => (
    <g transform={`translate(${x + i * (w + 6)} ${y})`}>
      {box(0, 0, w, h, glass, 4)}
      {tube(`M3 ${h - 5}V4H${w - 4}`, 1.6, shine)}
    </g>
  ));
const nacelle = (x, y, c) => (
  <g transform={`translate(${x} ${y})`}>
    {box(-12, 4, 30, 15, iron, 6)}
    {box(0, 0, 76, 24, c, 12)}
    {box(53, 4, 20, 16, iron, 8)}
    {tube("M10 6H45", 2, light)}
    {vents(13, 11, 25, 2)}
  </g>
);
const cockpit = (
  <>
    {panel("M270 160H296Q316 164 334 192L276 190Z", glass)}
    {tube("M298 160L308 192", 4, gray)}
    {tube("M276 165H291M305 166L322 185", 2, shine)}
    {panel("M315 196L340 197L331 207H318Z", glass)}
  </>
);

const hawk = ({ name }) => {
  const rescue = /hh-?60|pave|jolly/i.test(name),
    sea = /mh-?60|seahawk/i.test(name);
  const c = sea ? light : rescue ? gray : army;
  return (
    <>
      {rotor(223, 107, 151)}
      {gear(sea ? 166 : 81, sea ? 192 : 169, sea ? 0 : -9, 8)}
      {gear(276, 211, 12, 12)}
      {panel(
        "M171 201L56 175L37 108H51L80 157L179 168L190 143H269L296 153Q318 158 339 187Q365 207 335 216L294 222H186Z",
        c,
      )}
      {panel("M49 165L97 163L104 172L40 172Z", dark)}
      {tailFan(49, 120)}
      {nacelle(160, 133, c)}
      {tube("M152 173L171 209H262V157H181", 2, iron)}
      {windowRow(172, 164, 4, 17, 19)}
      {cockpit}
      {tube("M187 194H198M252 194H258M267 158L274 215", 2, iron)}
      {box(184, 212, 81, 6, dark)}
      {sea && (
        <>
          {box(225, 220, 48, 12, steel, 6)}
          {tube("M184 144H258V161", 5, iron)}
          {box(113, 164, 6, 19, steel)}
        </>
      )}
      {rescue && (
        <>
          {tube("M312 209L383 200", 5)}
          {box(377, 195, 12, 9, steel)}
          {disc(327, 219, 9)}
          {disc(331, 220, 4, shine)}
        </>
      )}
    </>
  );
};
const chinook = () => (
  <>
    {rotor(109, 84, 100)}
    {rotor(285, 113, 103)}
    {gear(132, 210, -6, 12)}
    {gear(309, 213, 4, 11)}
    {panel("M65 197L85 107H127L163 150H248L265 136H304L316 153Q346 158 361 190L358 210Q346 226 305 226H131Z", army)}
    {nacelle(78, 136, dark)}
    {panel("M300 161H321L338 171L353 193H300Z", glass)}
    {tube("M322 163L327 196M342 180L334 194", 3, army)}
    {repeat(6, (i) => (
      <g>
        {disc(149 + i * 24, 181, 8, dark)}
        {disc(149 + i * 24, 181, 6, glass)}
        {disc(147 + i * 24, 179, 2, shine)}
      </g>
    ))}
    {tube("M105 197L137 215H294M257 157V205H292V157Z", 2, dark)}
    {box(126, 203, 181, 22, dark, 11)}
    {tube("M139 209H294", 2, steel)}
    {box(165, 145, 64, 6, dark)}
    {disc(348, 201, 4, gold)}
  </>
);
const attack = ({ name }) => {
  const apache = /apache|ah-?64/i.test(name),
    c = apache ? army : gray;
  return (
    <>
      {rotor(219, 104, 147)}
      {apache ? (
        <>
          {gear(79, 164, -11, 8)}
          {gear(270, 202, 20, 12)}
          {box(190, 88, 36, 12, iron, 6)}
        </>
      ) : (
        skids
      )}
      {panel(
        "M47 167L32 112H47L71 151L159 164L186 130H232L272 156L316 178L340 198L364 203L354 216L215 221L156 195Z",
        c,
      )}
      {tailFan(46, 124)}
      {nacelle(142, 138, c)}
      {panel("M217 139L244 144L271 165L295 171L324 196H231Z", glass)}
      {tube("M223 146L241 149L266 169M279 173L294 177L312 192", 2, shine)}
      {tube("M264 160L275 198M227 158L236 195", 4, c)}
      {panel("M155 176H219L238 199L165 193Z", apache ? dark : steel)}
      {tube("M146 182H209", 6)}
      {disc(348, 215, 10)}
      {disc(352, 215, 4, shine)}
      {box(239, 214, 55, 8, iron)}
    </>
  );
};
const utility = ({ name }) => {
  const little = /little bird|mh-?6\b/i.test(name),
    lakota = /lakota|uh-?72/i.test(name),
    wolf = /wolf|139/i.test(name),
    huey = /huey|uh-?1[ny]/i.test(name);
  const c = little ? dark : lakota ? army : wolf ? "#626f79" : gray;
  return (
    <>
      {rotor(223, little ? 99 : 101, 147)}
      {wolf ? (
        <>
          {gear(172, 205, -10)}
          {gear(301, 209, 6, 9)}
        </>
      ) : (
        skids
      )}
      {panel(little ? "M170 175L56 152L38 104H52L71 141L178 157Z" : "M175 200L53 168L35 108H51L80 148L174 160Z", c)}
      {lakota ? (
        <>
          {disc(60, 146, 32, c)}
          {disc(60, 146, 22, silver)}
          {tailFan(60, 146, 10, 21)}
        </>
      ) : (
        tailFan(49, little ? 121 : 126, huey ? 2 : 4)
      )}
      {little ? (
        <>
          {panel("M151 161Q168 120 225 123Q306 119 320 190Q321 223 274 228H207Q157 222 151 161", c)}
          {panel("M235 130Q303 131 313 188Q311 215 260 218L234 190Z", glass)}
          {tube("M249 134Q286 136 301 167", 4, shine)}
          {tube("M269 138L282 211", 3, gray)}
          {box(181, 148, 43, 60, iron, 11)}
          {box(157, 207, 84, 9, steel)}
        </>
      ) : (
        <>
          {panel(
            huey
              ? "M129 170L175 143H287Q326 144 342 195L337 218H170Z"
              : "M130 171Q166 123 244 134Q294 131 321 169L355 200Q353 226 288 226H195Z",
            c,
          )}
          {nacelle(164, 126, c)}
          {tube("M173 154H259V213H173Z", 2, iron)}
          {windowRow(180, 160, huey ? 2 : 3, huey ? 32 : 20, 28)}
          {cockpit}
          {tube("M269 159L273 216M186 197H199", 2, iron)}
          {wolf && tube("M184 210L307 215L342 203", 4, silver)}
          {lakota && tube("M123 161L187 217H276", 4, dark)}
          {huey && box(145, 131, 34, 13, iron, 6)}
        </>
      )}
    </>
  );
};
const stallion = () => (
  <>
    {rotor(229, 88, 145)}
    {gear(176, 214, 0, 13)}
    {gear(319, 211, 5, 10)}
    {panel("M53 165L32 86H54L84 145L137 150L177 119H241L296 147Q331 153 354 191L358 210L309 225H176Z", gray)}
    {tailFan(49, 104, 4, 33)}
    {nacelle(140, 139, steel)}
    {nacelle(177, 115, gray)}
    {windowRow(169, 168, 4, 17, 16)}
    {cockpit}
    {panel("M111 187L220 192L238 215H142Z", iron)}
    {box(118, 197, 137, 26, steel, 13)}
    {tube("M132 204H237", 3, light)}
    {tube("M321 210L386 198", 5)}
    {box(381, 194, 10, 8)}
  </>
);

const lens = (x, y, r) => (
  <>
    {disc(x, y, r, iron)}
    {disc(x, y, r * 0.72, shine)}
    {disc(x, y, r * 0.5, glass)}
    {disc(x + r * 0.2, y - r * 0.2, r * 0.16, silver)}
  </>
);
const nano = () => (
  <>
    {rotor(228, 95, 146)}
    {panel("M49 160L188 155L208 123H248L260 152L320 164Q348 167 351 191V215L257 218L193 178L49 171Z", gray)}
    {panel("M71 163L30 112H47L93 159Z", gray)}
    {tailFan(48, 136, 2, 31)}
    {box(263, 183, 85, 36, iron, 12)}
    {lens(332, 201, 14)}
    {tube("M223 184L210 249H301L315 239M290 218V246", 5)}
    {vents(216, 150, 29, 3)}
  </>
);

// Oblique view keeps all four motor pods visible.
const quad = ({ name }) => {
  const skydio = /skydio|x2d/i.test(name),
    eye = /instant/i.test(name),
    c = eye ? "#e87026" : skydio ? "#344b63" : steel;
  return (
    <>
      {tube("M149 178L122 247H151M253 178L277 247H248", 7)}
      {[
        [128, 104],
        [272, 104],
        [76, 181],
        [324, 181],
      ].map(([x, y], i) => (
        <g key={x}>
          {tube(`M${x} ${y}L${x < 200 ? 175 : 225} 160`, 14, c)}
          {box(x - 13, y - 21, 26, 28, iron, 6)}
          {box(x - 12, y - 9, 24, 6, c)}
          <g transform={`translate(${x} ${y - 23}) rotate(${i % 2 ? 8 : -8})`}>
            {panel("M-59 -5L0 -2L57 0L61 6L0 2L-61 1Z", iron)}
            {disc(0, 0, 6, steel)}
            {box(-59, -5, 7, 6, gold)}
            {box(52, 0, 7, 6, gold)}
          </g>
        </g>
      ))}
      {panel(skydio ? "M128 157L160 118H240L272 157L243 198H157Z" : "M137 158L169 129H231L263 158L242 193H158Z", c)}
      {box(169, 129, 62, 27, iron, 6)}
      {vents(176, 158, 48, 3)}
      {box(171, 181, 58, 45, iron, 11)}
      {lens(skydio ? 189 : 200, 205, 16)}
      {skydio && (
        <>
          {lens(216, 205, 10)}
          {lens(151, 160, 9)}
          {lens(249, 160, 9)}
        </>
      )}
      {eye && tube("M218 139L239 77", 4)}
    </>
  );
};
const prop = (y) => (
  <>
    {tube(`M165 ${y - 4}L235 ${y + 4}`, 5)}
    {disc(200, y, 6, steel)}
  </>
);
const wings = (outline, c) =>
  [1, -1].map((sign) => (
    <g key={sign} transform={`translate(200 0) scale(${sign} 1)`}>
      {panel(outline, c)}
    </g>
  ));
const drone = ({ name }) => {
  const scan = /scaneagle/i.test(name),
    shadow = /shadow|rq-?7/i.test(name),
    grayEagle = /gr[ae]y eagle|mq-?1c/i.test(name),
    large = grayEagle || /reaper|mq-?9/i.test(name),
    puma = /puma|rq-?20/i.test(name);
  if (/target/i.test(name))
    return (
      <>
        {wings("M0 114L115 166L115 188L0 160Z", "#e35e29")}
        {wings("M0 203L54 230V244L0 230Z", red)}
        {panel("M200 53Q224 82 218 181L210 241H190L182 181Q176 82 200 53", red)}
        {box(186, 112, 28, 11, silver)}
        {box(187, 226, 26, 19, iron)}
        {tube("M200 157V232", 7, gold)}
      </>
    );
  if (scan)
    return (
      <>
        {wings("M0 113L171 165L172 191L0 157Z", light)}
        {tube("M29 164L24 196M371 164L376 196", 6, iron)}
        {tube("M46 180L174 154M354 180L226 154", 2, steel)}
        {panel("M200 69Q226 69 216 145L207 211H193L184 145Q174 69 200 69", gray)}
        {lens(200, 86, 12)}
        {prop(214)}
      </>
    );
  if (shadow)
    return (
      <>
        {tube("M133 116L154 225H246L267 116", 8, gray)}
        {box(36, 105, 328, 35, light)}
        {tube("M45 131H355", 2, steel)}
        {panel("M200 57Q228 74 212 167H188Q172 74 200 57", silver)}
        {box(192, 88, 16, 41, gray)}
        {prop(171)}
        {panel("M145 213L200 198L255 213V233L200 220L145 233Z", steel)}
      </>
    );
  if (large)
    return (
      <>
        {wings(grayEagle ? "M0 111L166 118L171 134L0 149Z" : "M0 109L179 125L179 140L0 148Z", light)}
        {tube("M45 130L159 136M355 130L241 136", 2, steel)}
        {wings(grayEagle ? "M0 195L39 215V239L0 221Z" : "M0 193L58 223V240L0 220Z", gray)}
        {panel("M200 55Q225 62 218 134L209 226H191L182 134Q175 62 200 55", steel)}
        {box(189, 68, 22, 47, silver, 11)}
        {tube("M88 119L87 135M312 119L313 135M148 115L146 141M252 115L254 141", 1.5, gray)}
        {tube("M195 77Q200 71 205 77", 2, gray)}
        {box(192, 169, 16, 43, gray, 8)}
        {tube("M197 132H203M197 143H203", 3, iron)}
        {prop(231)}
        {grayEagle && tube("M200 184V249", 5, iron)}
      </>
    );
  return (
    <>
      {tube("M200 126V220", 9, gray)}
      {wings(puma ? "M0 113L165 116Q188 120 177 146L0 151Z" : "M0 111H106L169 102L175 130L109 145H0Z", light)}
      {tube("M40 133L112 139H288L360 133", 2, steel)}
      {wings("M0 207L48 212L54 232L0 227Z", steel)}
      {box(184, 75, 32, 89, gray, 16)}
      {box(189, 96, 22, 47, silver, 10)}
      {puma ? (
        prop(73)
      ) : (
        <>
          {lens(200, 85, 10)}
          {prop(163)}
        </>
      )}
      {tube("M200 200V235", 5, iron)}
    </>
  );
};
const fuselage = () => (
  <>
    {gear(176, 193, -7, 13)}
    {gear(314, 193, 4, 10)}
    {panel("M75 159L44 73H65L143 153Z", gray)}
    {panel("M26 153L294 146Q322 146 340 163L367 179Q383 196 342 201L166 208Q113 206 26 166Z", light)}
    {panel("M71 181Q168 200 367 187Q380 202 305 204L165 208Z", gray)}
    {panel("M304 154L324 155L344 170H303Z", glass)}
    {tube("M320 154L328 172", 3, light)}
    {windowRow(116, 161, 12, 6, 9)}
    {panel("M114 192L208 181L246 194L195 199Z", steel)}
    {tube("M267 190V157H285V190ZM92 177V157H106V181Z", 2, gray)}
    {panel("M87 171L33 142H55L126 172Z", steel)}
  </>
);
const turbine = () => (
  <>
    {tube("M75 243L111 176M299 244L268 165", 12, iron)}
    {panel("M134 106L294 122L354 144V176L295 199L132 211Z", gray)}
    {panel("M166 158H352V174L287 197L160 211Z", iron)}
    {repeat(6, (i) => box(191 + 18 * i, 115 + i, 6, 87 - i * 2, steel))}
    {tube("M170 130H248L278 156H315M179 174H217L233 152H260", 4, silver)}
    {box(216, 176, 45, 17, steel)}
    {panel("M91 77H152L186 98V213L152 229H91Z", light)}
    {box(147, 83, 10, 143, gray)}
    <g transform="translate(93 153) scale(.72 1)">
      {disc(0, 0, 76, steel)}
      {disc(0, 0, 67)}
      {repeat(22, (i) => (
        <path transform={`rotate(${(i * 360) / 22})`} d="M0 -10Q-4 -37 8 -64L20 -61Q5 -44 5 -10Z" fill={light} />
      ))}
      {disc(0, 0, 17, gray)}
      {disc(-3, -3, 10)}
    </g>
    {tube("M51 244H341M119 244L171 190L213 244M248 244L308 186", 10, gold)}
    {box(54, 247, 50, 5)}
    {box(282, 247, 50, 5)}
  </>
);
const station = () => (
  <>
    {box(53, 126, 292, 111, gray)}
    {box(48, 233, 303, 19, iron)}
    {box(75, 137, 61, 94, light)}
    {box(85, 149, 41, 32, glass)}
    {box(116, 194, 12, 5)}
    {vents(272, 151, 54, 10)}
    {tube("M168 138V222H251V138Z", 3, iron)}
    {tube("M74 126V64M301 126V50M288 126V74", 4)}
    {tube("M198 127V101L217 80", 8)}
    {panel("M133 62Q155 140 247 99Z", steel)}
    {tube("M151 69L204 57L228 90", 3, iron)}
    {disc(204, 57, 6)}
  </>
);

export const aviation = [
  ["chinook", /chinook|ch-?47/, chinook, 230, 181],
  ["attackHeli", /apache|ah-?64|viper|ah-?1z/, attack, 247, 180],
  ["stallion", /stallion|ch-?53/, stallion, 246, 174],
  ["helicopter", /black hawk|pave hawk|jolly green|seahawk|\b[umh]h-?60/, hawk, 236, 177],
  ["nano", /black hornet/, nano, 261, 175],
  ["rotorcraft", /helicopter|huey|grey wolf|lakota|little bird|mh-?139|uh-?72|mh-?6\b/, utility, 230, 179],
  ["quad", /quadcopter|skydio|instant ?eye/, quad, 181, 142],
  ["groundStation", /uas ground control station/, station, 188, 164],
  [
    "drone",
    /raven|puma|scaneagle|shadow|gr[ae]y eagle|reaper|target drone|rq-?(11|20|7)\b|mq-?(1c|9)\b|\buas\b|drone/,
    drone,
    181,
    121,
  ],
  ["aircraft", /fixed.wing|fuselage|airplane/, fuselage, 244, 158],
  ["jetEngine", /aircraft engine|jet engine|turbine engine/, turbine, 206, 150],
];
