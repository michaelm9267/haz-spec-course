import React from "react";
import { iron, steel, silver, gold, red, olive, box, disc, panel, tube, wheel, vents } from "./equipmentParts";

const glass = "#b8e1eb",
  navy = "#314f64",
  sand = "#ad986d";
const repeat = (n, draw) => Array.from({ length: n }, (_, i) => <g key={i}>{draw(i)}</g>);
const tires = (xs, r) => xs.map((x) => <g key={x}>{wheel(x, r)}</g>);
const track = (x, w, h = 48) => (
  <>
    {box(x, 252 - h, w, h, iron, h / 2)}
    {repeat(6, (i) => wheel(x + h / 2 + (i * (w - h)) / 5, h * 0.36, 252 - h / 2))}
  </>
);
const cab = (x, y, w, h, c) => (
  <g transform={`translate(${x} ${y}) scale(${w / 80} ${h / 90})`}>
    {panel("M0 90V0H62L80 36V90Z", c)}
    {panel("M6 6H57L70 36H6Z", glass)}
    {tube("M43 6V36M6 46H17", 4)}
    {box(71, 61, 9, 11, gold)}
    {box(5, 76, 45, 5, steel)}
    {box(0, 0, 62, 4, iron)}
  </g>
);
const reel = (x, y, r) => (
  <>
    {disc(x, y, r)}
    {disc(x, y, r * 0.8, steel)}
    {disc(x, y, r * 0.66)}
    {disc(x, y, r * 0.3, gold)}
    {disc(x, y, r * 0.14)}
  </>
);
const seat = (x, y) => (
  <g transform={`translate(${x} ${y})`}>
    {tube("M0 0L8 35H45", 12)}
    {box(11, 38, 25, 22, steel)}
  </g>
);
const robot = ({ name }) => (
  <>
    {track(61, 226, 60)}
    {box(89, 164, 172, 31, olive)}
    {/packbot|andros/i.test(name) && (
      <g transform="rotate(-26 262 220)">
        {box(245, 202, 120, 37, iron, 18)}
        {wheel(348, 14, 220)}
      </g>
    )}
    {!/unmanned/i.test(name) && (
      <>
        {tube("M186 167L128 90L294 132", 17, steel)}
        {tube("M175 169L119 103M143 109L238 134", 5)}
        {disc(128, 90, 14)}
        {disc(186, 163, 15)}
        {disc(294, 132, 10)}
        {tube("M294 132L321 112H348M294 132L321 151H348", 7)}
      </>
    )}
    {tube("M96 170V116M80 168L62 70", 4)}
    {box(79, 105, 39, 24)}
    {disc(106, 117, 7, glass)}
  </>
);
const bike = ({ name }) => {
  const atv = /atv|grizzly/i.test(name),
    electric = /electric/i.test(name);
  return (
    <>
      {tires([94, 300], atv ? 46 : 41)}
      {tube("M94 209L189 198L236 141L133 146L94 209M133 146L189 198", 10, steel)}
      {tube("M300 209L245 103H216", 9)}
      {tube("M296 199L267 146", 7, steel)}
      {panel("M70 134L154 137L206 118L245 134L219 160L154 175Z", electric ? navy : red)}
      {box(94, 125, 87, 16, iron, 8)}
      {box(158, 159, 60, 40, iron, 9)}
      {vents(170, 164, 36, 4)}
      {disc(266, 120, 11, gold)}
      {atv ? (
        <>
          {tube("M43 157H138L159 202H235L260 156H353", 15, olive)}
          {tube("M43 135H93M60 135V157M280 132H349M330 132V156", 7)}
        </>
      ) : (
        tube("M199 192L138 183L60 160", 10, steel)
      )}
    </>
  );
};
const cart = ({ name }) => {
  const utility = /utility|flightline|sess/i.test(name);
  return (
    <>
      {tube("M137 186V86H264L305 193", 6)}
      {box(111, 78, 174, 12, iron, 6)}
      {seat(149, 130)}
      {tube("M275 194L250 154M235 164L268 144", 6)}
      {panel("M52 216V184H208V207H263V179L337 189V226H52Z", utility ? olive : steel)}
      {utility && box(48, 147, 90, 47, olive)}
      {tires([104, 299], 26)}
    </>
  );
};
// Common chassis, with the body and axle layout selected by equipment type.
const road = (body, c = steel, axles = [70, 121, 302]) => (
  <>
    {box(37, 205, 318, 20)}
    {cab(254, 122, 93, 94, c)}
    {body}
    {tires(axles, 22)}
  </>
);
const equipmentTruck = ({ name }) => {
  const is = (re) => re.test(name);
  const c = is(/hemtt|m107|m112|wrecker m|pl[s]|lvsr|lmtv/i)
    ? olive
    : is(/dump|snow|mixer|derrick|broom|sweeper|knuckle|drilling|concrete|deicer/i)
      ? gold
      : steel;
  const axles = is(/hemtt|m1070|m1120/i)
    ? [66, 116, 250, 302]
    : is(/lvsr|pls /i)
      ? [61, 109, 157, 254, 305]
      : is(/lmtv|maintenance|stairs|catering|yard/i)
        ? [85, 302]
        : undefined;
  let body;
  if (is(/hmmwv/i))
    return road(
      <>
        {box(44, 98, 214, 114, olive)}
        {box(117, 111, 69, 69, silver)}
        {tube("M151 120V170M127 145H175", 13, red)}
      </>,
      olive,
      [90, 295],
    );
  if (is(/fire|pumper/i))
    return road(
      <>
        {box(36, 124, 222, 88, red)}
        {repeat(3, (i) => (
          <g>
            {box(45 + i * 62, 145, 55, 57, silver)}
            {vents(50 + i * 62, 151, 45, 8)}
          </g>
        ))}
        {box(264, 114, 41, 8, red)}
        {tube("M194 126V105L249 92", 10)}
        {box(47, 130, 205, 6, silver)}
      </>,
      red,
      is(/p-19/i) ? [88, 301] : axles,
    );
  if (is(/mixer/i) && !is(/volumetric/i))
    body = (
      <>
        {panel("M43 117L108 94L200 126L237 179L178 207L83 178Z", silver)}
        {tube("M118 105L92 175M181 125L152 195", 12, red)}
        {tube("M47 122V170L25 208M77 170V207M218 181V207", 9, steel)}
      </>
    );
  else if (is(/dump|volumetric|chemical spreader/i))
    body = (
      <>
        {panel("M30 126H224V102H250V207H67Z", c)}
        {repeat(5, (i) => tube(`M${58 + i * 37} 135l20 63`, 6, iron))}
        {box(28, 120, 200, 8)}
      </>
    );
  else if (is(/wrecker|knuckle|digger|bucket|deicing|pump truck|m985|m977/i) && !is(/septic/i))
    body = (
      <>
        {box(45, 166, 205, 44, c)}
        {tube("M209 173L120 84L55 119", 17, c)}
        {tube("M193 170L110 97", 6)}
        {disc(120, 84, 9)}
        {is(/bucket|deicing/i) ? box(30, 105, 46, 40, navy) : tube("M55 119V151q0 12 9 4", 4)}
        {vents(168, 178, 55, 4)}
      </>
    );
  else if (is(/stairs/i))
    body = (
      <>
        {tube("M62 194L178 150M201 204L112 113", 9, steel)}
        {tube("M33 76L244 201", 18, iron)}
        {repeat(12, (i) => box(26 + i * 17, 61 + i * 10, 21, 9, silver))}
        {tube("M36 70V41L240 162V201", 4)}
      </>
    );
  else if (is(/catering/i))
    body = (
      <>
        {tube("M61 208L220 134M222 208L61 134", 9)}
        {box(40, 60, 204, 82, silver)}
        {box(231, 129, 116, 9, steel)}
        {box(54, 86, 162, 8, navy)}
      </>
    );
  else if (is(/sweep|broom|rubber removal|snow|striper/i))
    body = (
      <>
        {box(45, 132, 191, 78, c)}
        {vents(65, 146, 65, 8)}
        {is(/blower/i) ? (
          <>
            {tube("M352 210V128L380 113", 15)}
            {reel(350, 220, 31)}
          </>
        ) : is(/plow/i) ? (
          panel("M340 190H372Q350 220 389 251H353Z", red)
        ) : (
          <>
            {reel(188, 228, 24)}
            {reel(357, 227, 25)}
          </>
        )}
      </>
    );
  else if (is(/lowboy/i))
    return (
      <>
        {tube("M24 211H80L98 237H226L250 201H351", 14)}
        {cab(279, 113, 79, 97, steel)}
        {tires([45, 78, 255, 330], 16)}
      </>
    );
  else if (is(/tractor|m1070|m915/i))
    body = (
      <>
        {box(86, 187, 77, 16)}
        {box(164, 179, 77, 30, steel)}
        {tube("M234 175V106L225 96", 9)}
      </>
    );
  else if (is(/hydrant|r-12|lavatory|water service/i))
    body = (
      <>
        {box(48, 148, 194, 61, silver)}
        {reel(100, 162, 42)}
        {reel(193, 168, 34)}
        {tube("M50 111H228V147", 5)}
      </>
    );
  else if (is(/well drilling/i))
    body = (
      <>
        {box(60, 153, 186, 54, gold)}
        {tube("M60 205V58H83V200M76 64L220 167", 10, iron)}
        {vents(155, 163, 72)}
      </>
    );
  else if (is(/refuse/i))
    body = (
      <>
        {panel("M28 180L62 110H234V209H53Z", olive)}
        {tube("M45 187L76 125H198", 9, silver)}
      </>
    );
  else if (is(/pls|lhs|lvsr|flatbed/i))
    body = (
      <>
        {box(34, 191, 213, 15, c)}
        {!is(/flatbed/i) && tube("M137 186H219V123H195", 11, c)}
      </>
    );
  else
    body = (
      <>
        {box(38, 137, 207, 74, c)}
        {repeat(6, (i) => box(47 + 32 * i, 139, 5, 66, iron))}
        {box(35, 160, 211, 6, steel)}
      </>
    );
  return road(body, c, axles);
};
const passenger = ({ name }) => {
  const bus = /bus|ambulance|command|box truck|passenger van/i.test(name),
    medical = /ambulance/i.test(name);
  const tall = /suv|minivan/i.test(name);
  return (
    <>
      {bus ? (
        <>
          {panel("M34 219V109Q34 96 49 96H320L357 147V219Z", medical ? silver : steel)}
          {box(40, 160, 308, 10, medical ? red : navy)}
          {panel("M277 109H314L343 148H277Z", glass)}
          {/bus|passenger van/i.test(name) && repeat(6, (i) => box(44 + 38 * i, 108, 33, 39, glass))}
          {medical && (
            <>
              {tube("M107 111V149M88 130H126", 11, red)}
              {box(260, 88, 45, 9, red)}
            </>
          )}
          {/command/i.test(name) && tube("M77 99V51M109 99V61", 4)}
        </>
      ) : (
        <>
          {panel(
            tall
              ? "M38 216V134L55 110H233L288 164L348 177V222H38Z"
              : "M34 217V176L99 163L151 122H226L289 165L348 180V220Z",
            navy,
          )}
          {panel(tall ? "M54 125H226L270 163H54Z" : "M119 162L155 131H222L270 162Z", glass)}
          {tube("M185 126V213M112 175H130M203 175H221", 4)}
        </>
      )}
      {box(332, 186, 16, 9, gold)}
      {box(34, 188, 10, 15, red)}
      {tires(bus && !medical ? [80, 130, 299] : [92, 299], 25)}
    </>
  );
};
const armor = ({ name }) => {
  const eight = /stryker|acv/i.test(name),
    protectedCab = /mrap|jltv/i.test(name);
  return (
    <>
      {panel(
        protectedCab ? "M48 116H237L276 157L340 169V207L244 230H98L48 196Z" : "M33 183L56 140H259L361 182L331 219H61Z",
        sand,
      )}
      {repeat(protectedCab ? 3 : 5, (i) =>
        box(69 + i * (protectedCab ? 58 : 39), protectedCab ? 127 : 151, 30, 17, iron),
      )}
      {tube("M84 143V77M99 143V95", 3)}
      {!protectedCab && box(126, 118, 86, 26, olive)}
      {protectedCab
        ? tires(/cougar/i.test(name) ? [85, 162, 295] : [85, 295], 36)
        : eight
          ? tires([80, 156, 232, 308], 31)
          : track(49, 283)}
    </>
  );
};
const liftTruck = ({ name }) => {
  const trailer = /trailer/i.test(name);
  return (
    <>
      {box(46, 199, 281, 30, olive)}
      {trailer ? (
        <>
          {tube("M321 212L366 228", 8)}
          {repeat(4, (i) => box(64 + i * 69, 182, 32, 17, steel))}
        </>
      ) : (
        <>
          {box(47, 151, 102, 62, olive)}
          {vents(58, 160, 52)}
          {seat(153, 141)}
          {tube("M241 205L307 133", 16, olive)}
          {tube("M259 208L304 145", 7, steel)}
          {box(253, 123, 108, 13)}
          {tube("M268 107V121H344V107", 7, steel)}
        </>
      )}
      {tires([90, 290], 24)}
    </>
  );
};
const grader = ({ name }) => (
  <>
    {box(38, 155, 150, 54, gold)}
    {vents(50, 166, 57)}
    {cab(128, 90, 66, 91, gold)}
    {tube("M159 189Q242 122 324 198V215", 17, gold)}
    {/scraper/i.test(name) ? (
      panel("M168 164H286L266 231H183Z", gold)
    ) : (
      <>
        {tube("M224 161V215M258 166L240 214", 7)}
        {panel("M187 208L282 218L274 246L177 234Z", steel)}
      </>
    )}
    {tires(/scraper/i.test(name) ? [89, 322] : [68, 132, 322], 30)}
  </>
);
const earth = ({ name }) => {
  if (/trencher/i.test(name))
    return (
      <>
        {box(128, 163, 198, 53, gold)}
        {seat(170, 108)}
        {vents(255, 173, 50)}
        {tires([160, 293], 34)}
        {tube("M137 177L40 231", 30, iron)}
        {tube("M137 177L40 231", 16, gold)}
        {repeat(8, (i) => disc(42 + 13 * i, 229 - i * 7, 4))}
      </>
    );
  if (/directional/i.test(name))
    return (
      <>
        {track(77, 218)}
        {box(73, 139, 108, 70, gold)}
        {vents(92, 153, 66)}
        {seat(202, 148)}
        {tube("M48 101L319 221", 22, iron)}
        {tube("M55 98L322 216", 10, gold)}
        {tube("M300 214L365 247", 5)}
      </>
    );
  const mini = /skid|compact track/i.test(name),
    rig = /pile|crawler crane/i.test(name),
    pave = /paver|planer|spreader/i.test(name);
  return (
    <>
      {rig || pave || /compact track/i.test(name) ? track(73, 215) : tires([108, 246], 34)}
      {box(63, 169, 220, 44, gold)}
      {vents(81, 176, 54, 4)}
      {cab(149, 99, 78, 88, gold)}
      {rig ? (
        <>
          {tube("M239 179L321 57", 19, gold)}
          {tube("M237 169L302 57H321V206", 5)}
          {box(309, 191, 24, 40)}
        </>
      ) : pave ? (
        <>
          {panel("M218 161H359L326 218H261Z", gold)}
          {box(38, 211, 70, 35)}
          {box(113, 86, 147, 13, iron)}
          {/planer/i.test(name) && tube("M235 194L370 95", 14)}
        </>
      ) : (
        <>
          {mini ? tube("M82 180L126 129L298 216", 15, gold) : tube("M100 184L62 112L38 205", 17, gold)}
          {tube("M218 181L305 215", 16, gold)}
          {panel("M292 192L313 219L371 239H291Z", iron)}
          {!mini && panel("M26 198H53L73 234H28Z", iron)}
        </>
      )}
    </>
  );
};
const mast = () => (
  <>
    {box(77, 181, 218, 52, gold)}
    {tires([109, 267], 22)}
    {tube("M150 187V67M167 187V67", 11, steel)}
    {box(142, 124, 130, 11, iron)}
    {tube("M172 124V69H269V124M172 94H269M219 69V124", 5, gold)}
  </>
);

const field = ({ name }) => {
  const trailer = /mobile kitchen/i.test(name);
  return (
    <>
      {trailer ? (
        <>
          {box(45, 185, 274, 31)}
          {tube("M307 203L365 221", 8)}
          {tires([110, 251], 28)}
        </>
      ) : (
        box(50, 233, 301, 19)
      )}
      <g transform={trailer ? "translate(0 5) scale(1 .8)" : undefined}>
        {box(57, 102, 286, 132, olive)}
        {repeat(10, (i) => box(66 + 27 * i, 110, 5, 117, "#4c5735"))}
        {/control unit|reefer/i.test(name) ? (
          <>
            {box(66, 113, 129, 110, steel)}
            {vents(75, 122, 110, 15)}
            {reel(261, 165, 50)}
            {disc(261, 165, 33)}
            {repeat(6, (i) => (
              <path transform={`rotate(${60 * i} 261 165)`} d="M261 165Q240 133 261 135Z" fill={silver} />
            ))}
          </>
        ) : /purification|refueling|fssp|shower/i.test(name) ? (
          <>
            {box(64, 110, 271, 117, iron)}
            {repeat(4, (i) => box(78 + 37 * i, 122, 29, 92, silver, 13))}
            {tube("M93 131V117H278V158M93 206V221H279V187", 6, steel)}
            {reel(276, 171, 44)}
          </>
        ) : /kitchen/i.test(name) ? (
          <>
            {box(74, 123, 188, 68, iron)}
            {box(63, 181, 210, 12, steel)}
            {tube("M55 120H267L243 94H74Z", 12, sand)}
            {box(288, 113, 38, 111, sand)}
            {box(286, 65, 23, 41)}
          </>
        ) : /laundry/i.test(name) ? (
          repeat(3, (i) => (
            <g>
              {box(68 + i * 89, 122, 82, 94, steel)}
              {reel(109 + i * 89, 175, 34)}
            </g>
          ))
        ) : (
          <>
            {box(77, 117, 52, 109, sand)}
            {box(87, 131, 32, 28, glass)}
            {box(163, 128, 148, 55, navy)}
            {tube("M198 108V72M277 108V50", 5)}
            {/satellite/i.test(name) && panel("M103 56Q131 130 212 94Z", silver)}
          </>
        )}
      </g>
    </>
  );
};
const support = ({ name }) => {
  const nitrogen = /nitrogen servicing/i.test(name),
    reels = /hose|maas|arresting/i.test(name);
  return (
    <>
      {tube("M293 208L365 227", 9)}
      {box(50, 200, 260, 20, steel)}
      {nitrogen ? (
        repeat(3, (i) => (
          <g>
            {box(75, 97 + 34 * i, 196, 32, olive, 16)}
            {box(268, 107 + 34 * i, 21, 10)}
          </g>
        ))
      ) : reels ? (
        <>
          {reel(134, 142, 66)}
          {reel(245, 156, 45)}
        </>
      ) : (
        <>
          {box(61, 115, 173, 86, /fuel|defuel/i.test(name) ? olive : steel, 23)}
          {box(122, 105, 42, 11)}
          {reel(270, 161, 42)}
          {tube("M95 120V196M196 120V196", 7)}
        </>
      )}
      {tires([93, 262], 23)}
    </>
  );
};
// Sit-down personal watercraft, with a stepped saddle above a recessed footwell.
const jetSki = () => (
  <>
    {/* Jet nozzle and lower hull */}
    {box(36, 225, 36, 17, iron)}
    {box(35, 224, 6, 19, steel)}
    {panel("M44 205L367 180Q339 224 265 243Q228 252 167 252H73L54 239Z", navy)}
    {panel("M61 235Q239 250 338 207Q299 244 191 252H73Z", iron)}
    {tube("M82 231Q211 240 276 224", 3, steel)}
    {box(62, 217, 71, 9, iron, 4)}
    {disc(73, 221, 2, steel)}
    {disc(121, 221, 2, steel)}

    {/* Rear boarding platform, deck and bumper */}
    {panel("M32 201L82 193L110 160L235 146L252 145Q310 147 368 182Q311 212 48 214Z", "#f3f5f6")}
    {tube("M36 201L87 197", 6)}
    {panel("M83 197L117 161L235 146L254 152L217 198Z", red)}
    {panel("M105 184L203 190L241 164L221 201H93Z", iron)}
    {tube("M108 198H210", 3, steel)}
    {tube("M34 206Q234 219 365 184", 7)}
    {tube("M48 211Q227 224 348 193", 2, silver)}

    {/* Passenger grip, two-level seat and steering column */}
    {tube("M86 177L75 163H109", 6)}
    {panel("M86 171Q89 148 107 148H145Q155 148 162 158Q172 168 198 164L239 148L218 175Q190 185 150 176Z", iron)}
    {tube("M99 154H141Q149 154 155 162", 3, steel)}
    {tube("M252 160L231 129L209 124", 11)}
    {tube("M201 123L221 127", 8, steel)}
    {disc(205, 124, 6)}

    {/* Hood, mirror and sculpted bow */}
    {panel("M213 198L242 143L263 135Q309 145 365 180L318 188L263 171Z", red)}
    {panel("M235 152L248 129L277 133L305 150L265 143Z", iron)}
    {panel("M252 158L283 152L347 180L304 174Z", "#ff7941")}
    {panel("M237 192L268 174L322 186L269 184Z", navy)}
    {tube("M277 157L265 148", 5)}
    {box(248, 140, 23, 12, iron, 5)}
    {box(251, 142, 14, 6, glass)}
  </>
);

// Tiller outboard, shown from the port side with its clamp against the transom.
const sternMotor = (color) => (
  <>
    {tube("M58 178L100 162", 6)}
    {tube("M90 166L107 160", 7, iron)}
    {box(54, 174, 28, 24, steel)}
    {panel("M32 168H64L55 217L59 232L42 251L39 223Z", iron)}
    {tube("M29 215H62", 4, steel)}
    {box(26, 224, 35, 10, iron, 5)}
    {panel("M29 229Q11 204 26 213L31 228Q46 251 28 245Z", steel)}
    {panel("M24 175L20 148Q20 137 34 137H54Q70 137 70 155L65 175Z", color)}
    {tube("M26 159L63 152", 3, silver)}
    {box(28, 144, 18, 4, iron)}
  </>
);

const raider = () => (
  <>
    {sternMotor("#414b42")}
    {panel("M75 204L361 181Q338 236 254 250H86Z", iron)}
    {panel("M71 186H265Q310 186 340 163Q362 150 374 174Q384 197 352 210Q315 234 249 235H74Q60 233 54 220Z", "#515e43")}
    {tube("M74 215H260Q321 213 367 181", 7)}
    {tube("M83 192H264Q311 192 348 167", 3, "#8b9875")}
    {repeat(3, (i) => (
      <g transform={`translate(${101 + i * 74} 0)`}>
        {tube("M0 187Q-7 205 0 234", 3, "#333f30")}
        {box(5, 194, 13, 12, iron)}
        {tube("M11 197Q49 217 85 197", 2, silver)}
      </g>
    ))}
    {box(328, 188, 12, 12)}
    {tube("M334 193L355 172", 3, silver)}
    {tube("M133 226H156M216 226H239", 5)}
  </>
);

const rhib = () => (
  <>
    {box(29, 211, 35, 18, steel)}
    {box(26, 214, 11, 13)}
    {panel("M51 186L367 150Q326 238 238 252H66Z", navy)}
    {tube("M75 234Q233 249 312 205", 4, steel)}
    {/* Stern arch, navigation light and jockey seats */}
    {tube("M68 191L84 104H101L121 189M81 122H105", 6, steel)}
    {tube("M93 105V67", 3)}
    {box(82, 95, 23, 9, iron)}
    {box(86, 89, 15, 7, silver)}
    {repeat(2, (i) => (
      <g transform={`translate(${116 + i * 42} 0)`}>
        {tube("M0 151L7 168H30", 10)}
        {box(10, 172, 17, 21, steel)}
      </g>
    ))}
    {panel("M192 193L206 145H253L268 191Z", steel)}
    {panel("M204 146V111H235L252 146Z", glass)}
    {tube("M201 146V108H237L256 146", 4)}
    {tube("M206 167L182 151M178 158L188 144", 4)}
    {tube("M275 177V150L338 131V159", 4, steel)}
    {/* Inflatable collar with wear strips and grab handles */}
    {tube("M51 197H251Q303 197 356 156", 37, steel)}
    {tube("M51 200H251Q303 200 357 159", 8)}
    {repeat(4, (i) => (
      <g transform={`translate(${73 + 55 * i} 0)`}>
        {tube("M0 179V215", 3, navy)}
        {tube("M12 189V184H36V189", 3)}
      </g>
    ))}
    {tube("M294 173L307 206M330 155L346 185", 3, navy)}
    {disc(355, 157, 6, iron)}
  </>
);

const bridgeBoat = () => (
  <>
    {/* Short workboat hull, stern jet and vertical bow fenders */}
    {box(24, 211, 46, 26, iron)}
    {box(34, 207, 14, 34, steel)}
    {panel("M56 175H361L347 232L296 252H75L56 233Z", olive)}
    {panel("M59 221H351L346 232L296 252H75L58 233Z", "#404e37")}
    {tube("M61 186H353", 8)}
    {box(338, 124, 23, 101, olive)}
    {box(356, 120, 15, 111, iron)}
    {panel("M283 175L338 135V175Z", olive)}
    {tube("M294 173L337 145", 5, iron)}
    {repeat(4, (i) => box(79 + i * 67, 195, 39, 9, iron, 4))}
    {box(64, 147, 74, 29, olive)}
    {vents(74, 151, 50, 3)}
    {tube("M61 174V125H136M98 125V150M240 132H305V161", 4, steel)}
    {panel("M135 176V99H238L260 176Z", olive)}
    {panel("M144 109H188V144H144ZM196 109H232L243 144H196Z", glass)}
    {tube("M147 109V143H188M198 109V143H242", 3, iron)}
    {box(126, 92, 121, 11, iron)}
    {tube("M155 92V54M198 92V66H215M198 75H180", 4)}
    {box(210, 61, 16, 9, steel)}
    {box(150, 152, 20, 5)}
    {disc(246, 110, 6, gold)}
  </>
);

const skiff = () => (
  <>
    {sternMotor(navy)}
    {/* Open riveted aluminum hull, bench seats and chine */}
    {panel("M70 173L285 164L373 148L312 196H75Z", steel)}
    {panel("M78 175L282 169L350 157L302 190H84Z", iron)}
    {repeat(3, (i) => (
      <g transform={`translate(${98 + i * 74} ${171 - i * 3})`}>
        {panel("M0 0H29L44 22H14Z", silver)}
        {tube("M1 0H29", 3, steel)}
      </g>
    ))}
    {panel("M70 182Q230 203 374 148Q330 236 237 252H87Z", silver)}
    {panel("M82 222Q231 245 341 195Q292 246 237 252H87Z", steel)}
    {tube("M70 182Q230 203 374 148", 6, iron)}
    {tube("M78 195Q227 215 359 166", 6, navy)}
    {tube("M87 221Q222 242 334 198", 3, navy)}
    {repeat(13, (i) => disc(93 + i * 19, 213 + 6 * Math.sin(i * 0.34) - i * 0.65, 1.6, steel))}
    {disc(352, 175, 4)}
  </>
);
const personal = ({ name }) =>
  /mobility/i.test(name) ? (
    <>
      {tube("M114 103L132 186H244V224H315", 18)}
      {tube("M145 147H216V183", 6, steel)}
      {wheel(145, 52)}
      {wheel(274, 19)}
    </>
  ) : /segway/i.test(name) ? (
    <>
      {tube("M201 206V70H158M201 70H244", 10, steel)}
      {wheel(200, 51)}
    </>
  ) : (
    <>
      {tube("M86 224H256L290 89H252", 12, navy)}
      {tube("M263 190L302 229", 7)}
      {tires([86, 302], 24)}
    </>
  );
const snowmobile = () => (
  <>
    {track(48, 180)}
    {panel("M40 205L165 157L227 111L310 143L334 194L204 217Z", red)}
    {box(72, 160, 102, 24)}
    {tube("M286 176L301 244M254 246H344L367 232M229 146L201 103H173", 9)}
  </>
);
const mowerTractor = () => (
  <>
    {seat(109, 120)}
    {tube("M184 190L214 126M194 116L233 138", 7)}
    {box(83, 175, 227, 38, olive)}
    {box(221, 135, 95, 63, olive, 14)}
    {vents(260, 151, 43)}
    {box(148, 221, 104, 24, gold)}
    {wheel(104, 42)}
    {wheel(286, 29)}
  </>
);
// The identifier, matching rule, drawing and identification panel stay together.
export const fleet = [
  ["mastLift", /vertical mast|personnel lift/, mast, 217, 185],
  ["robot", /robot|unmanned ground/, robot, 213, 184],
  ["bike", /(?:^| )atv\b|motorcycle|grizzly/, bike, 243, 147],
  ["snowmobile", /snowmobile/, snowmobile, 244, 153],
  ["personal", /mobility scooter|segway|electric scooter/, personal, 183, 207],
  ["cart", /golf cart|utility cart|sess cart|flightline cart/, cart, 274, 186],
  ["liftTruck", /munitions|bomb lift|weapons load|mj-40/, liftTruck, 247, 188],
  ["armor", /stryker|amphibious combat|mrap|jltv|m113|aav-7/, armor, 254, 158],
  [
    "passenger",
    /sedan|^suv|hybrid vehicle|electric vehicle|^ambulance|\bbus\b|minivan|passenger van|box truck|command vehicle|friction tester/,
    passenger,
    283,
    174,
  ],
  [
    "serviceTruck",
    /hmmwv.*ambulance|hydrant servicing|deicing truck|lavatory|water service|catering|stairs truck|maintenance truck|lmtv|wrecker|hemtt (?!m978)|^pls |^lvsr|m915|m1070|m1120|stake bed|flatbed|fire truck|fire pumper|dump truck|semi tractor|bucket truck|sweeper|refuse|yard tractor|knuckle boom|mixer|concrete pump|rubber removal|paint striper|snow broom|snow blower, truck|snow plow|runway deicer|well drilling|digger derrick|lowboy/,
    equipmentTruck,
    296,
    170,
  ],
  ["grader", /grader|scraper/, grader, 146, 153],
  [
    "earthworks",
    /skid steer|compact track|backhoe|hmee|crawler crane|pile driver|directional drill|trencher|paver|cold planer|chip spreader/,
    earth,
    180,
    166,
  ],
  ["ridingMower", /riding mower|mower deck/, mowerTractor, 225, 152],
  [
    "field",
    /control unit|reefer|kitchen|purification|laundry|shower|fssp|r-14 |satellite terminal|ground control station/,
    field,
    172,
    170,
  ],
  [
    "serviceCart",
    /nitrogen servicing|coolant cart|deicer cart|wash cart|oil servicing|fuel bowser|hose cart|arresting system/,
    support,
    117,
    155,
  ],
  ["jetSki", /personal watercraft|jet[ -]?ski|wave[ -]?runner|sea[ -]?doo|\bpwc\b/, jetSki, 163, 207],
  ["raider", /rubber raiding|\bcrrc\b|zodiac|fc[- ]?470/, raider, 176, 194],
  ["rhib", /\brhib\b|\brib\b|rigid.hull.*inflatable|inflatable boat/, rhib, 175, 193],
  ["bridgeBoat", /bridge erection|\bbeb\b/, bridgeBoat, 240, 193],
  ["marine", /small boat|skiff|boat with (?:an )?outboard|watercraft/, skiff, 170, 205],
];
