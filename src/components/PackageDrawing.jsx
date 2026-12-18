import React from "react";
import { ArticleArt, ART_BOARD, artFor, GROUND, Wheel } from "./articleArt";
import { assetUrl, getHazardClass } from "../utils/hazard";

// An illustration of the package from packagingPlan(): a fiberboard box (front, top
// and right side) or a gas cylinder, with the markings and labels where they go.
// Numbered callouts match the numbered lists beside it.

const wrap = (text, max) => {
  const out = [];
  let line = "";
  text.split(/\s+/).forEach((w) => {
    if ((line + " " + w).trim().length > max && line) {
      out.push(line);
      line = w;
    } else line = (line + " " + w).trim();
  });
  if (line) out.push(line);
  return out;
};

// Marks and labels never touch: each is placed as a box, kept GAP apart from the others.
const GAP = 6;
export const touches = (a, b, gap = 0) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
// rough width of bold Arial text
const textWidth = (text, size, k = 0.6) => String(text).length * size * k;
// data-box="key:x,y,w,h" on each mark or label, so tests can check that none touch
const boxAttr = (key, r) => ({ "data-box": `${key}:${[r.x, r.y, r.w, r.h].map((v) => Math.round(v * 10) / 10).join(",")}` });

const Callout = ({ n, x, y, r = 8 }) =>
  n ? (
    <g className="pkg-callout" aria-hidden="true">
      <circle cx={x} cy={y} r={r} />
      <text x={x} y={y + r * 0.44} textAnchor="middle" style={r === 8 ? undefined : { fontSize: `${r * 1.25}px` }}>
        {n}
      </text>
    </g>
  ) : null;

/** Hazard label (diamond image), or a drawn diamond when there's no image. */
const HazardLabel = ({ code, x, y, size }) => {
  if (code === "9L") return <LithiumLabel x={x} y={y} size={size} />;
  if (code === "MAG") return <MagnetLabel x={x} y={y} size={size} />;
  const info = getHazardClass(code);
  return (
    <g>
      <title>{info ? `${info.Label} label` : `Class ${code} label`}</title>
      {info?.LabelImage ? (
        <image href={assetUrl(info.LabelImage)} x={x} y={y} width={size} height={size} />
      ) : (
        <g>
          <rect x={x + size * 0.15} y={y + size * 0.15} width={size * 0.7} height={size * 0.7} transform={`rotate(45 ${x + size / 2} ${y + size / 2})`} fill="#fff" stroke="#000" />
          <text x={x + size / 2} y={y + size / 2 + 4} textAnchor="middle" fontSize="12" fontWeight="700">
            {code}
          </text>
        </g>
      )}
      {/1\.[1-6][A-Z]/.test(code) && (
        <text x={x + size / 2} y={y + size * 0.78} textAnchor="middle" fontSize={size * 0.13} fontWeight="700">
          {code}
        </text>
      )}
    </g>
  );
};

/** Class 9 lithium battery label (§ 172.447): 7 stripes on top, batteries below, "9" at the bottom. */
const LithiumLabel = ({ x, y, size }) => {
  const c = size / 2;
  const s = size / 100;
  return (
    <g transform={`translate(${x} ${y})`}>
      <title>Class 9 lithium battery label</title>
      <polygon points={`${c},0 ${size},${c} ${c},${size} 0,${c}`} fill="#fff" stroke="#000" strokeWidth="1.2" />
      <clipPath id={`li9-top-${Math.round(x)}-${Math.round(y)}`}>
        <polygon points={`${c},${4 * s} ${size - 4 * s},${c} ${4 * s},${c}`} />
      </clipPath>
      <g clipPath={`url(#li9-top-${Math.round(x)}-${Math.round(y)})`}>
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <rect key={i} x={(22 + i * 8.6) * s} y={0} width={4.3 * s} height={c} fill="#000" />
        ))}
      </g>
      {/* two batteries, one cracked with a flame */}
      <rect x={30 * s} y={56 * s} width={16 * s} height={10 * s} fill="none" stroke="#000" strokeWidth={1.2 * s} />
      <rect x={46 * s} y={59 * s} width={2.5 * s} height={4 * s} fill="#000" />
      <rect x={53 * s} y={56 * s} width={16 * s} height={10 * s} fill="none" stroke="#000" strokeWidth={1.2 * s} />
      <path d={`M${60 * s} ${56 * s} l${-2 * s} ${5 * s} l${3 * s} 0 l${-2 * s} ${5 * s}`} fill="none" stroke="#000" strokeWidth={1 * s} />
      <path d={`M${73 * s} ${55 * s} q${3 * s} ${-6 * s} ${0} ${-10 * s} q${4 * s} ${4 * s} ${2 * s} ${10 * s} z`} fill="#000" />
      <text x={c} y={size * 0.88} textAnchor="middle" fontSize={size * 0.16} fontWeight="800">
        9
      </text>
    </g>
  );
};

/** Lithium battery mark (§ 173.185(c)(3), AFMAN A14.4.8.5): red hatched border, battery symbol, UN number. */
const LithiumMark = ({ x, y, w, un, phone }) => {
  const h = w * 0.9;
  const id = `li-hatch-${Math.round(x)}-${Math.round(y)}`;
  return (
    <g transform={`translate(${x} ${y})`}>
      <title>Lithium battery mark {un}</title>
      <defs>
        <pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="3" height="6" fill="#d0021b" />
          <rect x="3" width="3" height="6" fill="#fff" />
        </pattern>
      </defs>
      <rect width={w} height={h} fill={`url(#${id})`} stroke="#000" strokeWidth="0.8" />
      <rect x={w * 0.07} y={h * 0.07} width={w * 0.86} height={h * 0.86} fill="#fff" />
      {/* battery symbols */}
      {[0, 1].map((i) => (
        <g key={i}>
          <rect x={w * (0.2 + i * 0.32)} y={h * 0.2} width={w * 0.24} height={h * 0.16} fill="none" stroke="#000" strokeWidth="1" />
          <rect x={w * (0.44 + i * 0.32)} y={h * 0.25} width={w * 0.03} height={h * 0.06} fill="#000" />
        </g>
      ))}
      <path d={`M${w * 0.36} ${h * 0.2} l${-w * 0.04} ${h * 0.08} l${w * 0.05} 0 l${-w * 0.04} ${h * 0.08}`} fill="none" stroke="#000" strokeWidth="1" />
      <text x={w / 2} y={h * 0.6} textAnchor="middle" fontSize={w * 0.15} fontWeight="800">
        {un}
      </text>
      {phone && (
        <text x={w / 2} y={h * 0.78} textAnchor="middle" fontSize={w * 0.09}>
          Tel: ________
        </text>
      )}
    </g>
  );
};

/** A long text mark, wrapped into a bordered box. */
const WrapBox = ({ x, y, w, text, title }) => {
  const lines = wrap(text, Math.max(10, Math.floor(w / 5)));
  return (
    <g>
      <title>{title || text}</title>
      <rect x={x} y={y} width={w} height={lines.length * 10 + 6} fill="#fff" stroke="#000" strokeWidth="1" />
      {lines.map((l, i) => (
        <text key={i} x={x + 4} y={y + 11 + i * 10} fontSize="8" fontWeight="700">
          {l}
        </text>
      ))}
    </g>
  );
};

const CaoLabel = ({ x, y, w }) => (
  <g>
    <title>Cargo Aircraft Only label</title>
    <image href={assetUrl("images/Cargo Aircraft Only.png")} x={x} y={y} width={w} height={w * 0.9} preserveAspectRatio="xMidYMid meet" />
  </g>
);

/** Magnetized Material handling label (AFMAN A15.3.3): blue on white, square. */
const MagnetLabel = ({ x, y, size }) => (
  <g>
    <title>Magnetized Material label</title>
    <rect x={x + 1} y={y + 1} width={size - 2} height={size - 2} fill="#fff" stroke="#1f4fa3" strokeWidth="2" />
    <path
      d={`M${x + size * 0.32} ${y + size * 0.2} v${size * 0.22} a${size * 0.18} ${size * 0.18} 0 0 0 ${size * 0.36} 0 v-${size * 0.22}`}
      fill="none"
      stroke="#1f4fa3"
      strokeWidth={size * 0.08}
    />
    <text x={x + size / 2} y={y + size * 0.78} textAnchor="middle" fontSize={size * 0.11} fontWeight="800" fill="#1f4fa3">
      MAGNETIZED
    </text>
    <text x={x + size / 2} y={y + size * 0.9} textAnchor="middle" fontSize={size * 0.11} fontWeight="800" fill="#1f4fa3">
      MATERIAL
    </text>
  </g>
);

/** UN3373 mark: "UN3373" in a square-on-point border (Category B biological substances). */
const Un3373Mark = ({ x, y, size }) => {
  const c = size / 2;
  return (
    <g transform={`translate(${x} ${y})`}>
      <title>UN3373 mark, with BIOLOGICAL SUBSTANCE, CATEGORY B</title>
      <polygon points={`${c},1 ${size - 1},${c} ${c},${size - 1} 1,${c}`} fill="#fff" stroke="#000" strokeWidth="2" />
      <text x={c} y={c + size * 0.06} textAnchor="middle" fontSize={size * 0.17} fontWeight="800">
        UN3373
      </text>
    </g>
  );
};

/** Limited quantity mark: square-on-point, black top and bottom, optional Y for air. */
const LqMark = ({ x, y, size, air }) => {
  const c = size / 2;
  const b = size * 0.2; // half-height of the white centre band
  return (
    <g transform={`translate(${x} ${y})`}>
      <title>{air ? "Limited quantity Y mark" : "Limited quantity mark"}</title>
      <polygon points={`${c},0 ${size},${c} ${c},${size} 0,${c}`} fill="#000" />
      <polygon points={`${b},${c - b} ${size - b},${c - b} ${size},${c} ${size - b},${c + b} ${b},${c + b} 0,${c}`} fill="#fff" />
      <polygon points={`${c},0 ${size},${c} ${c},${size} 0,${c}`} fill="none" stroke="#000" strokeWidth="1.5" />
      {air && (
        <text x={c} y={c + size * 0.12} textAnchor="middle" fontSize={size * 0.34} fontWeight="800">
          Y
        </text>
      )}
    </g>
  );
};

/**
 * Excepted quantity mark (AFMAN Figure A19.1, § 173.4a(g)): a square with a hatched
 * border, the circled "E" symbol, the class or division where the figure shows "*" and
 * the shipper or consignee where it shows "**".
 */
const EqMark = ({ x, y, size, cls }) => {
  const b = size * 0.07; // hatched border width
  const key = `${Math.round(x)}-${Math.round(y)}`;
  // the circled E
  const cx = size / 2;
  const cy = size * 0.36;
  const rx = size * 0.27;
  const ry = size * 0.18;
  const ring = ry * 0.22;
  const bar = ry * 0.16; // E strokes
  const spine = cx - rx * 0.45;
  return (
    <g transform={`translate(${x} ${y})`}>
      <title>Excepted quantity mark</title>
      <defs>
        <pattern id={`eq-hatch-${key}`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="2.5" height="5" fill="#d0021b" />
          <rect x="2.5" width="2.5" height="5" fill="#fff" />
        </pattern>
        <clipPath id={`eq-in-${key}`}>
          <ellipse cx={cx} cy={cy} rx={rx - ring} ry={ry - ring} />
        </clipPath>
      </defs>
      <rect width={size} height={size} fill={`url(#eq-hatch-${key})`} stroke="#d0021b" strokeWidth="0.6" />
      <rect x={b} y={b} width={size - 2 * b} height={size - 2 * b} fill="#fff" />
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#000" />
      <ellipse cx={cx} cy={cy} rx={rx - ring} ry={ry - ring} fill="#fff" />
      <g clipPath={`url(#eq-in-${key})`} fill="#000">
        <rect x={spine} y={cy - ry} width={bar * 1.3} height={ry * 2} />
        {[-0.62, 0, 0.62].map((f) => (
          <rect key={f} x={spine} y={cy + f * (ry - ring) - bar / 2} width={rx * 2} height={bar} />
        ))}
      </g>
      <text x={cx} y={size * 0.7} textAnchor="middle" fontSize={size * 0.15} fontWeight="800">
        {cls}
      </text>
      <text x={cx} y={size * 0.84} textAnchor="middle" fontSize={size * 0.075}>
        Shipper/consignee
      </text>
    </g>
  );
};

/** Two up-arrows over a bar, inside a border (package orientation marking). */
const Arrows = ({ x, y, w }) => {
  const h = w * 0.9;
  const arrow = (cx) => (
    <path
      d={`M${cx} ${y + 6} l${w * 0.16} ${h * 0.28} h${-w * 0.09} v${h * 0.4} h${-w * 0.14} v${-h * 0.4} h${-w * 0.09} z`}
      fill="#000"
    />
  );
  return (
    <g>
      <title>Orientation arrows</title>
      <rect x={x} y={y} width={w} height={h} fill="none" stroke="#000" strokeWidth="1.2" />
      {arrow(x + w * 0.3)}
      {arrow(x + w * 0.7)}
      <rect x={x + w * 0.12} y={y + h * 0.8} width={w * 0.76} height={h * 0.07} fill="#000" />
    </g>
  );
};

const TextBox = ({ x, y, text, title, size = 9, bold = true }) => {
  const w = text.length * size * 0.62 + 10;
  return (
    <g>
      <title>{title || text}</title>
      <rect x={x} y={y} width={w} height={size + 8} fill="#fff" stroke="#000" strokeWidth="1" />
      <text x={x + 5} y={y + size + 2.5} fontSize={size} fontWeight={bold ? 700 : 400}>
        {text}
      </text>
    </g>
  );
};

/** Military shipping label (MIL-STD-129R 5.2): drawn simply as a box marked "MSL". */
const MslCard = ({ x, y, w, h, n }) => (
  <g>
    <title>Military shipping label (MSL)</title>
    <rect x={x} y={y} width={w} height={h} fill="#fff" stroke="#000" strokeWidth="1.2" />
    <text x={x + w / 2} y={y + h / 2 + Math.min(h * 0.45, w * 0.3) * 0.36} textAnchor="middle" fontSize={Math.min(h * 0.45, w * 0.3)} fontWeight="800">
      MSL
    </text>
    <Callout n={n} x={x + w - 2} y={y + 2} />
  </g>
);

/** Identification marking (MIL-STD-129R 5.1.2): a box that says what it is; w × w/3. */
const IdentTag = ({ x, y, w, n, title }) => {
  const h = w / 3;
  const size = Math.min(h * 0.3, w / 13);
  return (
    <g>
      <title>{title || "Identification marking: NSN, nomenclature, quantity and weight"}</title>
      <rect x={x} y={y} width={w} height={h} fill="#fff" stroke="#000" strokeWidth="1.2" />
      <text x={x + w / 2} y={y + h / 2 - size * 0.2} textAnchor="middle" fontSize={size} fontWeight="800">
        IDENTIFICATION
      </text>
      <text x={x + w / 2} y={y + h / 2 + size * 0.95} textAnchor="middle" fontSize={size} fontWeight="800">
        MARKING
      </text>
      <Callout n={n} x={x + w} y={y + h / 2} />
    </g>
  );
};

const AddressCard = ({ x, y, w, h, n, msl }) =>
  msl ? (
    <MslCard x={x} y={y} w={w} h={h} n={n} />
  ) : (
  <g>
    <title>Shipper and consignee name and address</title>
    <rect x={x} y={y} width={w} height={h} fill="#fff" stroke="#8a8a8a" />
    <text x={x + 5} y={y + 11} fontSize="7" fontWeight="700">
      FROM:
    </text>
    {[0, 1].map((i) => (
      <rect key={`f${i}`} x={x + 30} y={y + 6 + i * 7} width={w - 38 - i * 12} height="2.5" fill="#9aa1aa" />
    ))}
    <text x={x + 5} y={y + h / 2 + 10} fontSize="7" fontWeight="700">
      TO:
    </text>
    {[0, 1, 2].map((i) => (
      <rect key={`t${i}`} x={x + 30} y={y + h / 2 + 5 + i * 7} width={w - 38 - (i % 2) * 14} height="2.5" fill="#9aa1aa" />
    ))}
    <Callout n={n} x={x + w - 2} y={y + 2} />
  </g>
  );

const MATERIALS = {
  fiberboard: { front: "#d8ae74", side: "#c39657", top: "#e5c28f", edge: "#8a6a3c", tape: "#c9a46a" },
  wood: { front: "#c8945a", side: "#a8773f", top: "#d9a96d", edge: "#6e4a22", tape: null },
  plastic: { front: "#3d6fb6", side: "#2f5b97", top: "#5a8ad0", edge: "#1f3f6e", tape: null },
  steel: { front: "#5b7fa6", side: "#4a6b8f", top: "#7d9cc0", edge: "#2d4560", tape: null },
  fiber: { front: "#b98b55", side: "#9b7243", top: "#cfa26b", edge: "#6b4a25", tape: null },
  aluminum: { front: "#b9c2cc", side: "#9aa5b1", top: "#d3dae1", edge: "#5d6873", tape: null },
  metal: { front: "#8c949c", side: "#737b84", top: "#a7aeb5", edge: "#454c53", tape: null },
  plywood: { front: "#d6b27a", side: "#bf9860", top: "#e4c592", edge: "#7c5a2c", tape: null },
  reconstituted: { front: "#c9a77c", side: "#b08e63", top: "#d8b98f", edge: "#6f5434", tape: null },
  foam: { front: "#eef1f4", side: "#d9dee4", top: "#f7f9fa", edge: "#8a94a0", tape: null },
  wovenPlastic: { front: "#e8e4d8", side: "#d3cdbd", top: "#f1eee5", edge: "#8d8670", tape: null },
  textile: { front: "#d9ccb0", side: "#c4b593", top: "#e6dcc6", edge: "#82714c", tape: null },
  paper: { front: "#d7b98d", side: "#c2a273", top: "#e3caa5", edge: "#80643c", tape: null },
};

/**
 * Shipping name, address, labels and the small text marks laid out on a flat face
 * (x0, y0, W, H). `narrow` (a drum or jerrican) stacks the address under the labels.
 */
function Front({ plan, num, air, x0, y0, W, H, narrow, avoid = [] }) {
  const marks = Object.fromEntries(plan.marks.map((m) => [m.key, m]));
  const hazard = plan.labels.filter((l) => l.code && l.code !== "CAO");
  const cao = plan.labels.find((l) => l.code === "CAO");
  const psn = marks.psn;
  const rq = !!psn && psn.text.startsWith("RQ ");
  const [idNo, ...rest] = psn ? psn.text.replace(/^RQ /, "").split(" ") : [""];
  const max = narrow ? 26 : 20;
  const all = wrap(rest.join(" "), max);
  const lines = all.slice(0, 3);
  if (all.length > 3) lines[2] = `${lines[2].slice(0, max - 2)}…`;
  // the flash point goes on the line under the UN number and shipping name
  const fp = marks.flashPoint;
  const fpY = y0 + 37 + lines.length * 12;
  const taken = [...avoid];
  const clear = (r) => !taken.some((t) => touches(r, t, GAP));

  // ---- top: the shipping name block (and, on a box, the address at the top right)
  const psnBox = psn && {
    x: x0 + 16,
    y: y0 + 8,
    w: Math.max((rq ? 30 : 0) + textWidth(idNo, 17), ...lines.map((l) => textWidth(l, 10.5)), fp ? textWidth(fp.text, 10.5) + 14 : 0) + 4,
    h: (fp ? fpY : lines.length ? y0 + 37 + (lines.length - 1) * 12 : y0 + 22) + 4 - (y0 + 8),
  };
  if (psnBox) taken.push(psnBox);
  const msl = !!marks.address && marks.address.text.startsWith("Military");
  const addr = marks.address && { w: msl ? 64 : 102, h: msl ? 32 : narrow ? 46 : 50 };
  if (addr && !narrow) {
    Object.assign(addr, { x: x0 + W - addr.w - 12, y: y0 + 10 });
    // a long name pushes the address down under it
    if (!clear(addr)) addr.y = psnBox.y + psnBox.h + GAP;
    taken.push(addr);
  }

  // ---- bottom, upward: long lithium text marks, then rows of small marks
  let floor = y0 + H - 6;
  // a long radioactive package mark ("RADIOACTIVE MATERIAL, EXCEPTED PACKAGE") wraps too
  const longRad = !!marks.radType && marks.radType.text.length > 20;
  const wraps = ["liPax", "liAirVessel", "liDamaged", "innerSpec", ...(longRad ? ["radType"] : [])]
    .filter((k) => marks[k])
    .reverse()
    .map((k) => {
      const h = wrap(marks[k].text, Math.max(10, Math.floor((W - 30) / 5))).length * 10 + 6;
      const r = { key: k, x: x0 + 12, y: floor - h, w: W - 30, h };
      floor = r.y - GAP;
      taken.push(r);
      return r;
    });
  const identBeside = narrow && !!addr;
  const small = [];
  if (marks.ident && !identBeside) small.push({ key: "ident", w: 84, h: 28 });
  if (marks.spec) small.push({ key: "spec", w: 22 + marks.spec.text.length * 5.2, h: 18 });
  ["airEligible", "inhalation", "heat", "ex", ...(longRad ? [] : ["radType"]), "responsible", "dryIce", "kit", "poison"].forEach((key) => marks[key] && small.push({ key, w: textWidth(marks[key].draw || marks[key].text, 9, 0.62) + 10, h: 17 }));
  // "OVERPACK" is at least 12 mm (½ in) high: drawn larger than the other marks
  if (marks.overpack) small.push({ key: "overpack", w: marks.overpack.text.length * 15 * 0.78 + 16, h: 26 });
  const placed = [];
  let bx = x0 + 12;
  let rowH = 0;
  small.forEach((m) => {
    for (let tries = 0; tries < 40; tries++) {
      const r = { ...m, x: bx, y: floor - m.h };
      if (bx > x0 + 12 && bx + m.w > x0 + W - 8) {
        // next row up
        floor -= rowH + GAP;
        bx = x0 + 12;
        rowH = 0;
        continue;
      }
      const hit = taken.find((t) => touches(r, t, GAP));
      if (hit) {
        bx = hit.x + hit.w + GAP + 2;
        continue;
      }
      placed.push(r);
      taken.push(r);
      rowH = Math.max(rowH, m.h);
      bx += m.w + GAP + 14; // room for the callout
      return;
    }
  });
  const bottomTop = Math.min(y0 + H - 6, ...taken.filter((t) => t.y > y0 + 40).map((t) => t.y));

  // ---- the label row, as large as fits between the name and the bottom marks
  const n = hazard.length + (cao ? 1 : 0) + (marks.lq ? 1 : 0) + (marks.eq ? 1 : 0) + (marks.liMark ? 1 : 0) + (marks.bioB ? 1 : 0);
  const ly = Math.max(y0 + (narrow ? 72 : 82), psnBox ? psnBox.y + psnBox.h + GAP + 4 : 0, !narrow && addr ? Math.min(addr.y + addr.h + GAP, y0 + 82) : 0);
  const identW = Math.min(96, W - 100);
  const addrRow = identBeside ? Math.max(addr.h, marks.ident ? identW / 3 : 0) + GAP : 0;
  const size = Math.max(
    24,
    Math.min(narrow ? 62 : 78, (W - 24 - (GAP + 2) * Math.max(0, n - 1)) / Math.max(1, n), bottomTop - GAP - ly - addrRow)
  );
  const row = [];
  let lx = x0 + 12;
  const slot = (key) => {
    let r = { key, x: lx, y: ly, w: size, h: size };
    // step past anything already there (a box's address card)
    for (let i = 0; i < 20 && !clear(r); i++) r = { ...r, x: r.x + 6 };
    taken.push(r);
    lx = r.x + size + GAP + 2;
    return r;
  };
  hazard.forEach((l) => {
    const r = slot(l.key);
    row.push(
      <g key={l.key} {...boxAttr(l.key, r)}>
        <HazardLabel code={l.code} x={r.x} y={r.y} size={size} />
        <Callout n={num[l.key]} x={r.x + 4} y={r.y + 4} />
      </g>
    );
  });
  if (cao) {
    const r = slot("cao");
    row.push(
      <g key="cao" {...boxAttr("cao", { ...r, y: r.y + size * 0.05, h: size * 0.9 })}>
        <CaoLabel x={r.x} y={r.y + size * 0.05} w={size} />
        <Callout n={num.cao} x={r.x + 2} y={r.y + 2} />
      </g>
    );
  }
  if (marks.lq) {
    const r = slot("lq");
    row.push(
      <g key="lq" {...boxAttr("lq", r)}>
        <LqMark x={r.x} y={r.y} size={size} air={air} />
        <Callout n={num.lq} x={r.x + 4} y={r.y + 4} />
      </g>
    );
  }
  if (marks.eq) {
    const r = slot("eq");
    row.push(
      <g key="eq" {...boxAttr("eq", r)}>
        <EqMark x={r.x} y={r.y} size={size} cls={marks.eq.cls} />
        <Callout n={num.eq} x={r.x + 4} y={r.y + 4} />
      </g>
    );
  }
  if (marks.bioB) {
    const r = slot("bioB");
    row.push(
      <g key="bioB" {...boxAttr("bioB", r)}>
        <Un3373Mark x={r.x} y={r.y} size={r.w} />
        <Callout n={num.bioB} x={r.x + 4} y={r.y + 4} />
      </g>
    );
  }
  if (marks.liMark) {
    const r = slot("liMark");
    row.push(
      <g key="liMark" {...boxAttr("liMark", { ...r, h: size * 0.9 })}>
        <LithiumMark x={r.x} y={r.y} w={size} un={marks.liMark.un} phone={marks.liMark.phone} />
        <Callout n={num.liMark} x={r.x + 4} y={r.y + 4} />
      </g>
    );
  }
  // a drum, jerrican or bag: the address (MSL) and identification under the labels
  if (addr && narrow) Object.assign(addr, { x: x0 + 12, y: ly + size + GAP });
  const ident = identBeside && marks.ident && { x: x0 + 12 + addr.w + GAP + 12, y: addr.y, w: identW, h: identW / 3 };

  return (
    <g>
      {wraps.map((r) => (
        <g key={r.key} {...boxAttr(r.key, r)}>
          <WrapBox x={r.x} y={r.y} w={r.w} text={marks[r.key].text} title={marks[r.key].detail} />
          <Callout n={num[r.key]} x={x0 + W - 16} y={r.y} />
        </g>
      ))}
      {psn && (
        <g {...boxAttr("psn", psnBox)}>
          <title>{psn.text}</title>
          {rq && (
            <text x={x0 + 18} y={y0 + 22} fontSize="15" fontWeight="800">
              RQ
            </text>
          )}
          <text x={x0 + 18 + (rq ? 30 : 0)} y={y0 + 22} fontSize="17" fontWeight="800">
            {idNo}
          </text>
          {lines.map((l, i) => (
            <text key={i} x={x0 + 18} y={y0 + 37 + i * 12} fontSize="10.5" fontWeight="700">
              {l}
            </text>
          ))}
          <Callout n={num.psn} x={x0 + 8} y={y0 + 8} />
        </g>
      )}
      {psn && fp && (
        <g>
          <title>{fp.detail}</title>
          <text x={x0 + 18} y={fpY} fontSize="10.5" fontWeight="800">
            {fp.text}
          </text>
          <Callout n={num.flashPoint} x={x0 + 18 + textWidth(fp.text, 10.5) + 8} y={fpY - 4} r={6} />
        </g>
      )}

      {addr && (
        <g {...boxAttr("address", addr)}>
          <AddressCard x={addr.x} y={addr.y} w={addr.w} h={addr.h} n={num.address} msl={msl} />
        </g>
      )}
      {ident && (
        <g {...boxAttr("ident", ident)}>
          <IdentTag x={ident.x} y={ident.y} w={ident.w} n={num.ident} title={marks.ident.detail} />
        </g>
      )}

      {row}

      {placed.map((m) => (
        <g key={m.key} {...boxAttr(m.key, m)}>
          {m.key === "ident" ? (
            <IdentTag x={m.x} y={m.y} w={m.w} n={num.ident} title={marks.ident.detail} />
          ) : m.key === "overpack" ? (
            // the usual OVERPACK label: white lettering on red with a thin white border
            <g>
              <title>{marks.overpack.detail}</title>
              <rect x={m.x} y={m.y} width={m.w} height={26} rx="2" fill="#c8102e" stroke="#7a0a1c" strokeWidth="0.8" />
              <rect x={m.x + 2.5} y={m.y + 2.5} width={m.w - 5} height={21} rx="1" fill="none" stroke="#fff" strokeWidth="1" />
              <text x={m.x + m.w / 2} y={m.y + 19} textAnchor="middle" fontSize="15" fontWeight="900" fill="#fff" letterSpacing="1.2" fontFamily="'Arial Black', Impact, sans-serif">
                {marks.overpack.text}
              </text>
              <Callout n={num.overpack} x={m.x + m.w} y={m.y} />
            </g>
          ) : m.key === "spec" ? (
            <g>
              <title>{marks.spec.detail}</title>
              <circle cx={m.x + 9} cy={m.y + 9} r="9" fill="none" stroke="#000" strokeWidth="1.2" />
              <text x={m.x + 9} y={m.y + 8} textAnchor="middle" fontSize="6.5" fontWeight="700">
                u
              </text>
              <text x={m.x + 9} y={m.y + 14} textAnchor="middle" fontSize="6.5" fontWeight="700">
                n
              </text>
              <text x={m.x + 22} y={m.y + 12} fontSize="8.5" fontFamily="monospace">
                {marks.spec.text}
              </text>
              <Callout n={num.spec} x={m.x} y={m.y - 2} />
            </g>
          ) : (
            <g>
              <TextBox x={m.x} y={m.y} text={marks[m.key].draw || marks[m.key].text} title={marks[m.key].detail} />
              <Callout n={num[m.key]} x={m.x + m.w} y={m.y} />
            </g>
          )}
        </g>
      ))}
    </g>
  );
}

function Box({ plan, num, air }) {
  const x0 = 24;
  const y0 = 104;
  const W = 270;
  const H = 210;
  const dx = 104;
  const dy = -64;
  const k = dy / dx;
  const c = MATERIALS[plan.container.material] || MATERIALS.fiberboard;
  const arrows = plan.marks.find((m) => m.key === "arrows");
  return (
    <g>
      <polygon points={`${x0},${y0} ${x0 + dx},${y0 + dy} ${x0 + W + dx},${y0 + dy} ${x0 + W},${y0}`} fill={c.top} stroke={c.edge} />
      {c.tape && (
        <polygon
          points={`${x0 + W / 2 - 14},${y0} ${x0 + W / 2 - 14 + dx},${y0 + dy} ${x0 + W / 2 + 14 + dx},${y0 + dy} ${x0 + W / 2 + 14},${y0}`}
          fill={c.tape}
          opacity="0.8"
        />
      )}
      {plan.container.material === "wood" &&
        [1, 2, 3].map((i) => (
          <line key={i} x1={x0} y1={y0 + (H / 4) * i} x2={x0 + W} y2={y0 + (H / 4) * i} stroke={c.edge} strokeOpacity="0.35" />
        ))}
      <polygon points={`${x0 + W},${y0} ${x0 + W + dx},${y0 + dy} ${x0 + W + dx},${y0 + H + dy} ${x0 + W},${y0 + H}`} fill={c.side} stroke={c.edge} />
      <rect x={x0} y={y0} width={W} height={H} fill={c.front} stroke={c.edge} />
      {plan.container.material === "wood" &&
        [1, 2, 3].map((i) => (
          <line key={i} x1={x0} y1={y0 + (H / 4) * i} x2={x0 + W} y2={y0 + (H / 4) * i} stroke={c.edge} strokeOpacity="0.35" />
        ))}
      <Front plan={plan} num={num} air={air} x0={x0} y0={y0} W={W} H={H} />
      {arrows && (
        <g transform={`matrix(1 ${k} 0 1 ${x0 + W} ${y0})`}>
          <Arrows x={dx / 2 - 30} y={40} w={60} />
          <Callout n={num.arrows} x={dx / 2 - 30} y={38} />
        </g>
      )}
    </g>
  );
}

/** Drum seen from slightly above: lid ellipse, body with two rolling hoops. */
function Drum({ plan, num, air }) {
  const cx = 200;
  const bw = 236;
  const x0 = cx - bw / 2;
  const top = 46;
  const bottom = 322;
  const ry = 18;
  const c = MATERIALS[plan.container.material] || MATERIALS.steel;
  const openHead = plan.container.code.endsWith("2");
  const arrows = plan.marks.find((m) => m.key === "arrows");
  const id = `drum-${plan.container.material}`;
  return (
    <g>
      <defs>
        <linearGradient id={id} x1="0" x2="1">
          <stop offset="0" stopColor={c.side} />
          <stop offset="0.35" stopColor={c.top} />
          <stop offset="1" stopColor={c.side} />
        </linearGradient>
      </defs>
      <path d={`M${x0} ${top} V${bottom} A${bw / 2} ${ry} 0 0 0 ${x0 + bw} ${bottom} V${top}`} fill={`url(#${id})`} stroke={c.edge} />
      {[0.36, 0.7].map((f) => (
        <path key={f} d={`M${x0} ${top + (bottom - top) * f} A${bw / 2} ${ry} 0 0 0 ${x0 + bw} ${top + (bottom - top) * f}`} fill="none" stroke={c.edge} strokeWidth="3" strokeOpacity="0.55" />
      ))}
      <ellipse cx={cx} cy={top} rx={bw / 2} ry={ry} fill={c.top} stroke={c.edge} />
      {openHead ? (
        <ellipse cx={cx} cy={top} rx={bw / 2 - 4} ry={ry - 3} fill="none" stroke={c.edge} strokeWidth="4" strokeOpacity="0.7">
          <title>Removable lid with a closing ring</title>
        </ellipse>
      ) : (
        <g>
          <title>Closed head with bungs</title>
          <ellipse cx={cx - 60} cy={top + 2} rx="11" ry="5" fill={c.side} stroke={c.edge} />
          <ellipse cx={cx + 66} cy={top + 1} rx="7" ry="3.5" fill={c.side} stroke={c.edge} />
        </g>
      )}
      <rect x={x0 + 14} y={top + 26} width={bw - 28} height={bottom - top - 40} rx="6" fill="#fff" fillOpacity="0.12" />
      <Front
        plan={plan}
        num={num}
        air={air}
        x0={x0 + 10}
        y0={top + 24}
        W={bw - 20}
        H={bottom - top - 30}
        narrow
        avoid={arrows ? [{ x: x0 + bw - 58, y: bottom - 78, w: 38, h: 38 * 0.9 }] : []}
      />
      {arrows && (
        <g {...boxAttr("arrows", { x: x0 + bw - 58, y: bottom - 78, w: 38, h: 38 * 0.9 })}>
          <Arrows x={x0 + bw - 58} y={bottom - 78} w={38} />
          <Callout n={num.arrows} x={x0 + bw - 58} y={bottom - 80} />
        </g>
      )}
    </g>
  );
}

/** Jerrican: flat front with a three-hole handle and a spout. */
function Jerrican({ plan, num, air }) {
  const x0 = 82;
  const W = 236;
  const top = 64;
  const bottom = 326;
  const c = MATERIALS[plan.container.material] || MATERIALS.plastic;
  return (
    <g>
      <rect x={x0 + W - 70} y={top - 34} width="26" height="30" rx="4" fill={c.side} stroke={c.edge}>
        <title>Spout with screw cap</title>
      </rect>
      <path d={`M${x0 + 20} ${top} V${top - 30} H${x0 + 140} V${top}`} fill={c.side} stroke={c.edge} />
      {[0, 1, 2].map((i) => (
        <rect key={i} x={x0 + 30 + i * 37} y={top - 24} width="26" height="16" rx="6" fill="#eef2f7" stroke={c.edge} />
      ))}
      <rect x={x0} y={top} width={W} height={bottom - top} rx="16" fill={c.front} stroke={c.edge} />
      <rect x={x0 + 10} y={top + 10} width={W - 20} height={bottom - top - 20} rx="10" fill="none" stroke={c.edge} strokeOpacity="0.4" />
      <Front plan={plan} num={num} air={air} x0={x0 + 6} y0={top + 8} W={W - 12} H={bottom - top - 14} narrow />
    </g>
  );
}

/** Bag (sack): tied neck, slightly bulging body. */
function Bag({ plan, num, air }) {
  const x0 = 78;
  const W = 244;
  const top = 58;
  const bottom = 328;
  const c = MATERIALS[plan.container.material] || MATERIALS.paper;
  return (
    <g>
      <path d={`M${x0 + 70} ${top + 4} L${x0 + 96} ${top - 30} H${x0 + W - 96} L${x0 + W - 70} ${top + 4} Z`} fill={c.side} stroke={c.edge}>
        <title>Closed neck (sewn, tied or folded)</title>
      </path>
      <rect x={x0 + 92} y={top - 14} width={W - 184} height="8" fill={c.edge} opacity="0.6" />
      <path
        d={`M${x0 + 10} ${top} Q${x0 + W / 2} ${top - 12} ${x0 + W - 10} ${top} Q${x0 + W + 8} ${(top + bottom) / 2} ${x0 + W - 6} ${bottom} H${x0 + 6} Q${x0 - 8} ${(top + bottom) / 2} ${x0 + 10} ${top} Z`}
        fill={c.front}
        stroke={c.edge}
      />
      {plan.container.material === "wovenPlastic" &&
        [1, 2, 3, 4, 5].map((i) => <line key={i} x1={x0 + 6} y1={top + i * 45} x2={x0 + W - 6} y2={top + i * 45} stroke={c.edge} strokeOpacity="0.2" />)}
      <Front plan={plan} num={num} air={air} x0={x0 + 14} y0={top + 12} W={W - 28} H={bottom - top - 22} narrow />
    </g>
  );
}

function Cylinder({ plan, num }) {
  const cx = 200;
  const bw = 150; // body width
  const top = 118;
  const bottom = 330;
  const marks = Object.fromEntries(plan.marks.map((m) => [m.key, m]));
  const hazard = plan.labels.filter((l) => l.code && l.code !== "CAO");
  const cao = plan.labels.find((l) => l.code === "CAO");
  const psn = marks.psn;
  const [idNo, ...rest] = psn ? psn.text.replace(/^RQ /, "").split(" ") : [""];
  const lines = psn ? wrap(rest.join(" "), 20).slice(0, 3) : [];
  const size = Math.min(52, (bw - 10) / Math.max(1, hazard.length));
  // the stack under the name tag; the CAO label takes the room that's left
  const stack = [];
  let sy = psn ? 150 + 20 + lines.length * 11 + GAP : 150;
  const push = (key, w, h) => {
    stack.push({ key, x: cx - w / 2, y: sy, w, h });
    sy += h + GAP;
  };
  if (marks.address) push("address", 60, 30);
  if (marks.ident) push("ident", 72, 24);
  if (marks.inhalation) push("inhalation", textWidth("INHALATION HAZARD", 9, 0.62) + 10, 17);
  if (cao) {
    const w = Math.max(24, Math.min(50, (bottom - 6 - sy) / 0.9));
    push("cao", w, w * 0.9);
  }
  return (
    <g>
      <defs>
        <linearGradient id="pkg-steel" x1="0" x2="1">
          <stop offset="0" stopColor="#7d8894" />
          <stop offset="0.35" stopColor="#c9d1d9" />
          <stop offset="1" stopColor="#6b7580" />
        </linearGradient>
      </defs>
      {/* valve cap and neck */}
      <rect x={cx - 22} y="22" width="44" height="40" rx="8" fill="url(#pkg-steel)" stroke="#4b5563" />
      <rect x={cx - 15} y="60" width="30" height="16" fill="url(#pkg-steel)" stroke="#4b5563" />
      {/* shoulder and body */}
      <path
        d={`M${cx - bw / 2} ${top} Q${cx - bw / 2} 76 ${cx - 15} 76 H${cx + 15} Q${cx + bw / 2} 76 ${cx + bw / 2} ${top} V${bottom - 10} Q${cx + bw / 2} ${bottom} ${cx + bw / 2 - 10} ${bottom} H${cx - bw / 2 + 10} Q${cx - bw / 2} ${bottom} ${cx - bw / 2} ${bottom - 10} Z`}
        fill="url(#pkg-steel)"
        stroke="#4b5563"
      />
      {marks.spec && (
        <g>
          <title>{marks.spec.detail}</title>
          <text x={cx} y="72" textAnchor="middle" fontSize="6" fontFamily="monospace" fill="#1f2933">
            DOT-3AA ···· / RETEST
          </text>
          <Callout n={num.spec} x={cx + 30} y={66} />
        </g>
      )}
      {/* labels on the shoulder */}
      {hazard.map((l, i) => {
        const x = cx - (hazard.length * size) / 2 + i * size + (i ? GAP / 2 : 0) - ((hazard.length - 1) * GAP) / 4;
        const sz = size - (hazard.length > 1 ? GAP / 2 : 0);
        return (
          <g key={l.key} {...boxAttr(l.key, { x, y: 86, w: sz, h: sz })}>
            <HazardLabel code={l.code} x={x} y={86} size={sz} />
            <Callout n={num[l.key]} x={x + 4} y={90} />
          </g>
        );
      })}
      {/* shipping name tag */}
      {psn && (
      <g {...boxAttr("psn", { x: cx - bw / 2 + 12, y: 150, w: bw - 24, h: 20 + lines.length * 11 })}>
        <title>{psn.text}</title>
        <rect x={cx - bw / 2 + 12} y={150} width={bw - 24} height={20 + lines.length * 11} fill="#fff" stroke="#000" />
        <text x={cx} y={164} textAnchor="middle" fontSize="13" fontWeight="800">
          {psn.text.startsWith("RQ ") ? "RQ " : ""}
          {idNo}
        </text>
        {lines.map((l, i) => (
          <text key={i} x={cx} y={177 + i * 11} textAnchor="middle" fontSize="9" fontWeight="700">
            {l}
          </text>
        ))}
        <Callout n={num.psn} x={cx - bw / 2 + 12} y={150} />
      </g>
      )}
      {/* below the name tag, top to bottom, GAP apart: address (MSL), identification, inhalation hazard, CAO */}
      {stack.map((r) => (
        <g key={r.key} {...boxAttr(r.key, r)}>
          {r.key === "address" ? (
            <AddressCard x={r.x} y={r.y} w={r.w} h={r.h} n={num.address} msl={marks.address.text.startsWith("Military")} />
          ) : r.key === "ident" ? (
            <IdentTag x={r.x} y={r.y} w={r.w} n={num.ident} title={marks.ident.detail} />
          ) : r.key === "inhalation" ? (
            <g>
              <TextBox x={r.x} y={r.y} text="INHALATION HAZARD" title={marks.inhalation.detail} />
              <Callout n={num.inhalation} x={r.x} y={r.y} />
            </g>
          ) : (
            <g>
              <CaoLabel x={r.x} y={r.y} w={r.w} />
              <Callout n={num.cao} x={r.x} y={r.y} />
            </g>
          )}
        </g>
      ))}
    </g>
  );
}

// ---------- vehicles, engines, equipment and machinery ----------


/** A wheel: tyre, rim and hub. */
/** Battery-powered forklift: mast and forks at the front, battery under the seat. */
const Forklift = () => (
  <g>
    <title>Battery-powered vehicle or equipment</title>
    <rect x="128" y="58" width="12" height="176" fill="#5b5b5b" />
    <rect x="144" y="58" width="6" height="176" fill="#7a7a7a" />
    <rect x="66" y="222" width="80" height="8" fill="#4a4a4a" />
    <rect x="132" y="190" width="8" height="40" fill="#4a4a4a" />
    <path d="M160 92 H262 V150" fill="none" stroke="#333" strokeWidth="5" />
    <line x1="160" y1="92" x2="160" y2="150" stroke="#333" strokeWidth="5" />
    <path d="M152 150 H300 Q316 150 316 170 V232 H152 Z" fill="#e2a72e" stroke="#8a6416" />
    <rect x="196" y="160" width="62" height="40" rx="3" fill="#3a3a3a" stroke="#222" />
    <text x="227" y="185" textAnchor="middle" fontSize="11" fill="#fff" fontWeight="700">
      + −
    </text>
    <rect x="236" y="128" width="20" height="24" rx="4" fill="#2b2b2b" />
    <Wheel cx={180} cy={GROUND - 20} r={20} />
    <Wheel cx={286} cy={GROUND - 18} r={18} />
  </g>
);

/** Machinery or apparatus: a test stand with gauges and lines. */
const Machinery = () => (
  <g>
    <title>Dangerous goods in machinery or apparatus</title>
    <rect x="96" y="86" width="208" height="142" rx="4" fill="#8a96a3" stroke="#4d5966" />
    {[0, 1, 2].map((i) => (
      <g key={i}>
        <circle cx={132 + i * 46} cy="118" r="14" fill="#fff" stroke="#333" strokeWidth="2" />
        <line x1={132 + i * 46} y1="118" x2={140 + i * 46} y2="110" stroke="#c8102e" strokeWidth="2" />
      </g>
    ))}
    <path d="M110 160 H290 M150 160 V210 M250 160 V210" stroke="#3a3a3a" strokeWidth="5" fill="none" />
    <rect x="108" y="228" width="10" height={GROUND - 228} fill="#4d5966" />
    <rect x="282" y="228" width="10" height={GROUND - 228} fill="#4d5966" />
  </g>
);

// Fallbacks for unnamed battery equipment and general machinery.
const ARTICLE_SHAPES = {
  battery: () => <Forklift />,
  machinery: () => <Machinery />,
};
const ASSET_KINDS = ["vehicleLiquid", "vehicleGas", "engineLiquid", "engineGas", "engineOther"];

/** The shipping name and UN number, wrapped into a box. */
const PsnPlate = ({ text, x, y, w, n, title }) => {
  const lines = wrap(text, Math.floor((w - 12) / 6.6));
  return (
    <g>
      <title>{title || text}</title>
      <rect x={x} y={y} width={w} height={lines.length * 12 + 8} fill="#fff" stroke="#000" />
      {lines.map((l, i) => (
        <text key={i} x={x + 6} y={y + 15 + i * 12} fontSize="10" fontWeight="700">
          {l}
        </text>
      ))}
      <Callout n={n} x={x} y={y} />
    </g>
  );
};

// Where the MIL-STD-129 marking board goes on an unpacked item: the front of a vehicle (5.3.2.9;
// the truck faces right), near the rear of a forklift, a suitable flat panel on equipment (5.3.2.6).
const BOARD_AT = {
  vehicleLiquid: { x: 300, y: 168, w: 44 },
  vehicleGas: { x: 300, y: 168, w: 44 },
  battery: { x: 266, y: 156, w: 46 },
  engineLiquid: { x: 196, y: 168, w: 60 },
  engineGas: { x: 196, y: 168, w: 60 },
  engineOther: { x: 196, y: 168, w: 60 },
  machinery: { x: 246, y: 90, w: 54 },
};

/** Marking board with the MSL (top) and the identification marking (bottom); its height follows w. */
const MarkingBoard = ({ x, y, w, nAddress, nIdent }) => {
  const iw = w - 4;
  const mh = iw * 0.45;
  const ih = iw / 3;
  return (
    <g>
      <title>Marking board: military shipping label and identification marking</title>
      <rect x={x} y={y} width={w} height={mh + ih + 7} fill="#fff" stroke="#333" />
      <MslCard x={x + 2} y={y + 2} w={iw} h={mh} />
      <IdentTag x={x + 2} y={y + mh + 5} w={iw} title="Identification marking: NSN, nomenclature, quantity and weight" />
      <Callout n={nAddress} x={x} y={y} r={6} />
      <Callout n={nIdent} x={x} y={y + mh + 5} r={6} />
    </g>
  );
};

/**
 * A vehicle, engine, piece of equipment or machinery as prepared: unpackaged, on a pallet or
 * skid, or in a crate — with the marks and labels articleMarking() calls for, numbered like
 * the lists beside it, or a note that none are required.
 */
export const ArticleDrawing = ({ plan, kind, item }) => {
  const num = calloutNumbers(plan);
  const description = plan.article?.description;
  const art = ASSET_KINDS.includes(kind) || (kind === "battery" && description?.trim()) ? artFor(description, kind) : null;
  const shape = art ? () => <ArticleArt art={art} kind={kind} /> : ARTICLE_SHAPES[kind] || ARTICLE_SHAPES.machinery;
  const crate = plan.container?.shape === "box";
  const pallet = plan.container?.declarationType === "On a pallet";
  const marks = Object.fromEntries(plan.marks.map((m) => [m.key, m]));
  const label = plan.labels[0];
  // the DoD identification and address marking (MIL-STD-129R) isn't a hazmat mark
  const hazmatMarks = plan.marks.filter((m) => !["address", "ident"].includes(m.key));
  const none = !hazmatMarks.length && !plan.labels.length;
  const board = !crate && (marks.address || marks.ident) ? (art && ART_BOARD[art.key]) || BOARD_AT[kind] || BOARD_AT.machinery : null;
  const cites = [...new Set([plan.exempt?.marks?.cite, plan.exempt?.labels?.cite].filter(Boolean))].join(" · ");

  // keep the label, the marking board and the name plate apart
  const lift = pallet && !crate ? 14 : 0;
  const plateY = pallet ? 124 : 138;
  const boardBox = board && { x: board.x, y: board.y - lift, w: board.w, h: (board.w - 4) * (0.45 + 1 / 3) + 7 };
  let labelBox = label && (crate ? { x: 286, y: 140, w: 72, h: 72 } : { x: 242, y: plateY, w: 56, h: 56 });
  if (labelBox && boardBox && touches(labelBox, boardBox, GAP)) {
    const options = [
      { ...labelBox, y: boardBox.y + boardBox.h + GAP + 2 }, // under the board
      { ...labelBox, x: boardBox.x - GAP - 2 - labelBox.w }, // beside it
      { ...labelBox, y: boardBox.y - GAP - 2 - labelBox.h }, // above it
    ];
    labelBox = options.find((o) => o.y + o.h <= GROUND - lift - 2 && o.y >= 50 && o.x - 104 >= 110 + GAP && !touches(o, boardBox, GAP)) || options[1];
  }
  // the plate runs up to whatever is level with it on the right
  const band = (r) => r && r.y < plateY + 60 + GAP && r.y + r.h + GAP > plateY;
  const plateRight = Math.min(292, ...[labelBox, boardBox].filter((r) => !crate && band(r)).map((r) => r.x - GAP - 2));
  const plate = crate ? { x: 40, y: 64, w: 210 } : { x: 104, y: plateY, w: plateRight - 104 };
  if (marks.psn) plate.h = wrap(marks.psn.text, Math.floor((plate.w - 12) / 6.6)).length * 12 + 8;
  return (
    <svg className="pkg-drawing" viewBox="0 0 400 300" role="img" aria-label={`Illustration of ${art?.name ? `${art.name}, ` : ""}${item.un} ${item.name} as prepared, with its markings and labels`}>
      <line x1="10" y1={GROUND} x2="390" y2={GROUND} stroke="#b9b9b9" strokeWidth="2" />
      {pallet && !crate && (
        <g>
          <title>Pallet or skid</title>
          <rect x="30" y={GROUND - 6} width="340" height="6" fill="#c9a77c" stroke="#8d6a3f" />
          {[0, 1, 2].map((i) => (
            <rect key={i} x={34 + i * 160} y={GROUND - 14} width="20" height="8" fill="#b08e63" />
          ))}
        </g>
      )}
      <g transform={pallet && !crate ? "translate(0 -14)" : undefined} opacity={crate ? 0.18 : 1}>
        {shape()}
      </g>
      {crate && (
        <g>
          <title>Strong, rigid outer packaging (crate)</title>
          <rect x="24" y="50" width="352" height={GROUND - 50} fill="#d8b98f" fillOpacity="0.55" stroke="#6f5434" strokeWidth="3" />
          {[1, 2, 3, 4].map((i) => (
            <line key={i} x1="24" y1={50 + i * 40} x2="376" y2={50 + i * 40} stroke="#8d6a3f" strokeOpacity="0.5" />
          ))}
          <path d={`M24 50 L376 ${GROUND} M376 50 L24 ${GROUND}`} stroke="#8d6a3f" strokeOpacity="0.35" strokeWidth="6" />
        </g>
      )}
      {marks.psn && (
        <g {...boxAttr("psn", plate)}>
          <PsnPlate text={marks.psn.text} title={marks.psn.detail} x={plate.x} y={plate.y} w={plate.w} n={num.psn} />
        </g>
      )}
      {crate && marks.address && (
        <g {...boxAttr("address", { x: 290, y: 64, w: 70, h: 34 })}>
          <AddressCard x={290} y={64} w={70} h={34} n={num.address} msl />
        </g>
      )}
      {crate && marks.ident && (
        <g {...boxAttr("ident", { x: 40, y: 206, w: 102, h: 34 })}>
          <IdentTag x={40} y={206} w={102} n={num.ident} title={marks.ident.detail} />
        </g>
      )}
      {board && (
        <g {...boxAttr("board", boardBox)}>
          <MarkingBoard x={boardBox.x} y={boardBox.y} w={boardBox.w} nAddress={num.address} nIdent={num.ident} />
        </g>
      )}
      {label && (
        <g {...boxAttr(label.key, labelBox)}>
          <HazardLabel code={label.code} x={labelBox.x} y={labelBox.y} size={labelBox.w} />
          <Callout n={num[label.key]} x={labelBox.x + 4} y={labelBox.y + 4} />
        </g>
      )}
      {none && (
        <g>
          <rect x="60" y="10" width="280" height={cites ? 38 : 26} rx="13" fill="#e3f4e8" stroke="#9fd3ae" />
          <text x="200" y="27" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1f5c33">
            {board ? "No hazmat marks or labels required as prepared" : "No marks or labels required as prepared"}
          </text>
          {cites && (
            <text x="200" y="41" textAnchor="middle" fontSize="9" fill="#1f5c33">
              {cites}
            </text>
          )}
        </g>
      )}
    </svg>
  );
};

/** A servicing cart chassis: two big wheels, a caster wheel under the tow bar and its ring (front at the right). */
const TowChassis = ({ frameY, ground }) => (
  <g>
    <title>Cart chassis: two wheels, a caster wheel under the tow bar</title>
    <path d={`M350 ${frameY + 8} L382 ${frameY + 12}`} stroke="#6b737b" strokeWidth="7" strokeLinecap="round" />
    <circle cx="389" cy={frameY + 12} r="7" fill="none" stroke="#6b737b" strokeWidth="3.5" />
    <path d={`M332 ${frameY + 12} L340 ${ground - 18}`} stroke="#6b737b" strokeWidth="5" />
    <Wheel cx={340} cy={ground - 16} r={16} />
    <Wheel cx={150} cy={ground - 34} r={34} />
  </g>
);

/**
 * Compressed gas cylinders (a nitrogen "bottle cart") secured in the racks of a servicing cart:
 * the bottles with their valves and straps, the gauge and regulator panel, the side panel with the
 * marks and labels (AFMAN A3.3.2.13), on the cart chassis.
 */
function GasCart({ plan, num, count = 1 }) {
  const marks = Object.fromEntries(plan.marks.map((m) => [m.key, m]));
  const hazard = plan.labels.filter((l) => l.code && l.code !== "CAO");
  const cao = plan.labels.find((l) => l.code === "CAO");
  const frameY = 228;
  const ground = 300;
  const rows = count > 1 ? 2 : 1;
  const bottleH = 30;
  const rackTop = 134 - rows * (bottleH + 4);
  const panel = { x: 64, y: 142, w: 272, h: frameY - 2 - 142 };
  // the marks on the side panel, the spec marking on a bottle
  const plate = marks.psn && { x: 72, y: 150, w: 120 };
  if (plate) plate.h = wrap(marks.psn.text, Math.floor((plate.w - 12) / 6.6)).length * 12 + 8;
  const size = 36;
  let lx = 200;
  const labelBoxes = [...hazard, ...(cao ? [cao] : [])].map((l) => {
    const r = { l, x: lx, y: 150, w: l.code === "CAO" ? 34 : size, h: l.code === "CAO" ? 34 * 0.9 : size };
    lx += r.w + GAP + 2;
    return r;
  });
  const row2 = Math.max(150 + size, plate ? plate.y + plate.h : 0) + GAP + 2;
  const msl = marks.address && { x: 72, y: row2, w: 46, h: 26 };
  const ident = marks.ident && { x: 126 + 6, y: row2, w: 78, h: 26 };
  const specText = "DOT-3AA ···· / RETEST";
  const spec = marks.spec && { x: 214, y: rackTop + 7, w: textWidth(specText, 7, 0.62) + 10, h: 15 };
  return (
    <g>
      <title>Gas cylinders mounted on a servicing cart</title>
      <defs>
        <linearGradient id="gas-bottle" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#b9c0c7" />
          <stop offset="0.4" stopColor="#e3e7ea" />
          <stop offset="1" stopColor="#7c858e" />
        </linearGradient>
      </defs>
      <line x1="0" y1={ground} x2="400" y2={ground} stroke="#b9b9b9" strokeWidth="2" />
      {/* rack posts */}
      {[64, 200, 336].map((x) => (
        <rect key={x} x={x - 3} y={rackTop - 6} width="6" height={frameY - rackTop + 6} fill="#5d6873" />
      ))}
      {/* bottles, valves to the right; the near ones of {count} */}
      {[...Array(rows)].map((_, r) => {
        const y = rackTop + r * (bottleH + 4);
        return (
          <g key={r}>
            <rect x="70" y={y} width="252" height={bottleH} rx="15" fill="url(#gas-bottle)" stroke="#4b5563" />
            <rect x="322" y={y + bottleH / 2 - 4} width="10" height="8" fill="#8a6d3b" stroke="#4b3a1c" />
            <circle cx="336" cy={y + bottleH / 2} r="5" fill="none" stroke="#2f343a" strokeWidth="2" />
            {[120, 280].map((x) => (
              <rect key={x} x={x} y={y - 1} width="7" height={bottleH + 2} fill="#2f343a" />
            ))}
          </g>
        );
      })}
      {/* manifold line along the valves */}
      <line x1="336" y1={rackTop + bottleH / 2} x2="336" y2={rackTop + (rows - 1) * (bottleH + 4) + bottleH / 2} stroke="#8a6d3b" strokeWidth="2.5" />
      {/* gauge and regulator panel at the rear, with the hose reel */}
      <g>
        <title>Gauges, regulator and charging hose</title>
        <rect x="18" y="112" width="44" height={frameY - 112} rx="3" fill="#8f99a3" stroke="#4b5563" />
        {[132, 156].map((cy) => (
          <g key={cy}>
            <circle cx="40" cy={cy} r="9" fill="#fff" stroke="#2f343a" strokeWidth="1.5" />
            <line x1="40" y1={cy} x2="45" y2={cy - 5} stroke="#c8102e" strokeWidth="1.5" />
          </g>
        ))}
        <rect x="30" y="178" width="20" height="10" fill="#2f343a" />
        <circle cx="40" cy="206" r="12" fill="#3d4650" stroke="#23292f" />
        <circle cx="40" cy="206" r="5" fill="#e0b000" />
      </g>
      {/* side panel and frame */}
      <rect x={panel.x} y={panel.y} width={panel.w} height={panel.h} fill="#d5dade" stroke="#6b737b" />
      <TowChassis frameY={frameY} ground={ground} />
      <rect x="18" y={frameY} width="334" height="12" fill="#3d4650" stroke="#23292f" />
      <text x="24" y={frameY + 9.5} fontSize="8" fontWeight="800" fill="#e8edf2">
        {count} cylinder{count === 1 ? "" : "s"} · A3.3.2.13
      </text>

      {spec && (
        <g {...boxAttr("spec", spec)}>
          <TextBox x={spec.x} y={spec.y} text={specText} title={marks.spec.detail} size={7} bold={false} />
          <Callout n={num.spec} x={spec.x + spec.w} y={spec.y} r={6} />
        </g>
      )}
      {plate && (
        <g {...boxAttr("psn", plate)}>
          <PsnPlate text={marks.psn.text} title={marks.psn.detail} x={plate.x} y={plate.y} w={plate.w} n={num.psn} />
        </g>
      )}
      {labelBoxes.map(({ l, x, y, w, h }) => (
        <g key={l.key} {...boxAttr(l.key, { x, y, w, h })}>
          {l.code === "CAO" ? <CaoLabel x={x} y={y} w={w} /> : <HazardLabel code={l.code} x={x} y={y} size={w} />}
          <Callout n={num[l.key]} x={x + 4} y={y + 4} r={6} />
        </g>
      ))}
      {msl && (
        <g {...boxAttr("address", msl)}>
          <AddressCard x={msl.x} y={msl.y} w={msl.w} h={msl.h} n={num.address} msl={marks.address.text.startsWith("Military")} />
        </g>
      )}
      {ident && (
        <g {...boxAttr("ident", ident)}>
          <IdentTag x={ident.x} y={ident.y} w={ident.w} n={num.ident} title={marks.ident.detail} />
        </g>
      )}
    </g>
  );
}

/**
 * A LOX/LIN cart, trailer or tank (AFMAN A6.11.2): insulated tank, control cabinet with gauges,
 * the vent line to the aircraft's overboard vent, on wheels with a tow bar, a cargo pallet or a
 * skid. Marks and labels on the tank side, GAP apart.
 */
function CryoCart({ plan, num, cart }) {
  const marks = Object.fromEntries(plan.marks.map((m) => [m.key, m]));
  const hazard = plan.labels.filter((l) => l.code && l.code !== "CAO");
  const cao = plan.labels.find((l) => l.code === "CAO");
  const mount = cart?.mount || "trailer";
  const frameY = 228;
  const ground = mount === "trailer" ? 300 : mount === "pallet" ? 254 : 266;
  // the marks
  const tankTop = 80;
  const plate = marks.psn && { x: 104, y: tankTop + 12, w: 120 };
  if (plate) plate.h = wrap(marks.psn.text, Math.floor((plate.w - 12) / 6.6)).length * 12 + 8;
  const size = 40;
  const labelBoxes = hazard.map((l, i) => ({ l, x: 232 + i * (size + GAP + 2), y: tankTop + 12, w: size, h: size }));
  // second row under the name plate and the labels
  const row2 = Math.max(tankTop + 12 + size, plate ? plate.y + plate.h : 0) + GAP + 2;
  const vent = marks.ventRate && { x: 104, y: row2, w: textWidth(marks.ventRate.text, 9, 0.62) + 10, h: 17 };
  const arrowsBox = marks.arrows && { x: 222, y: row2, w: 30, h: 27 };
  const msl = marks.address && { x: 260, y: row2, w: 46, h: 26 };
  const caoBox = cao && { x: 312, y: row2, w: 38, h: 38 * 0.9 };
  const ident = marks.ident && { x: 104, y: row2 + 17 + GAP + 2, w: 84, h: 28 };
  return (
    <g>
      <title>{cart ? cart.short : "LOX/LIN cart"}</title>
      <defs>
        <linearGradient id="cryo-tank" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#f4f6f8" />
          <stop offset="0.45" stopColor="#d9dee3" />
          <stop offset="1" stopColor="#9aa4ad" />
        </linearGradient>
      </defs>
      {/* mount */}

      {mount === "pallet" && (
        <g>
          <title>Aircraft cargo pallet</title>
          <rect x="14" y={frameY + 14} width="358" height="10" fill="#c7ccd1" stroke="#6b737b" />
          {[...Array(9)].map((_, i) => (
            <circle key={i} cx={26 + i * 42} cy={frameY + 19} r="2.6" fill="none" stroke="#3f464c" strokeWidth="1.4" />
          ))}
        </g>
      )}
      {mount === "skid" && (
        <g>
          <title>Skid with forklift pockets</title>
          <rect x="24" y={frameY + 12} width="334" height="24" fill="#5b636b" stroke="#2f343a" />
          {[70, 260].map((x) => (
            <rect key={x} x={x} y={frameY + 18} width="56" height="14" fill="#23272b" />
          ))}
        </g>
      )}
      <line x1="0" y1={ground} x2="400" y2={ground} stroke="#b9b9b9" strokeWidth="2" />
      {mount === "trailer" && <TowChassis frameY={frameY} ground={ground} />}
      {/* frame */}
      <rect x="24" y={frameY} width="334" height="14" fill="#3d4650" stroke="#23292f" />
      {cart && (
        <text x="30" y={frameY + 10.5} fontSize="8" fontWeight="800" fill="#e8edf2">
          {cart.short}
        </text>
      )}

      {/* insulated tank */}
      <rect x="64" y={tankTop} width="290" height={frameY - tankTop} rx="34" ry="74" fill="url(#cryo-tank)" stroke="#5d6873" strokeWidth="1.5" />
      {[0.25, 0.75].map((f) => (
        <rect key={f} x={64 + 290 * f - 3} y={tankTop} width="6" height={frameY - tankTop} fill="#b7c0c8" opacity="0.6" />
      ))}
      {[120, 250].map((x) => (
        <circle key={x} cx={x} cy={tankTop - 4} r="6" fill="none" stroke="#8a5a2b" strokeWidth="2.5">
          <title>Lifting ring</title>
        </circle>
      ))}
      {/* vent line to the aircraft's overboard vent */}
      <g>
        <title>Vent line to the aircraft overboard vent (A3.3.2.16.2)</title>
        <rect x="300" y={tankTop - 30} width="9" height="32" fill="#9aa4ad" stroke="#5d6873" />
        <path d={`M304 ${tankTop - 30} C 304 ${tankTop - 58}, 350 ${tankTop - 62}, 368 ${tankTop - 48} S 388 ${tankTop - 22}, 392 ${tankTop - 8}`} fill="none" stroke="#e07b1f" strokeWidth="5" strokeLinecap="round" />
        <text x="396" y="20" textAnchor="end" fontSize="8" fontWeight="800" fill="#7a3f0a">
          TO AIRCRAFT OVERBOARD VENT
        </text>
      </g>
      {/* control cabinet with gauges and valves */}
      <g>
        <title>Control cabinet: pressure and contents gauges, fill, drain and vent valves</title>
        <rect x="24" y="104" width="64" height={frameY - 104} rx="4" fill="#8f99a3" stroke="#4b5563" />
        {[
          [44, 134],
          [70, 134],
        ].map(([cx, cy]) => (
          <g key={cx}>
            <circle cx={cx} cy={cy} r="9" fill="#fff" stroke="#2f343a" strokeWidth="1.5" />
            <line x1={cx} y1={cy} x2={cx + 5} y2={cy - 5} stroke="#c8102e" strokeWidth="1.5" />
          </g>
        ))}
        {[160, 190].map((y) => (
          <g key={y}>
            <rect x="34" y={y} width="44" height="6" fill="#2f343a" />
            <circle cx="56" cy={y + 3} r="6" fill="#1f5fa8" stroke="#123a66" />
          </g>
        ))}
      </g>

      {/* marks and labels on the tank side */}
      {plate && (
        <g {...boxAttr("psn", plate)}>
          <PsnPlate text={marks.psn.text} title={marks.psn.detail} x={plate.x} y={plate.y} w={plate.w} n={num.psn} />
        </g>
      )}
      {labelBoxes.map(({ l, x, y }) => (
        <g key={l.key} {...boxAttr(l.key, { x, y, w: size, h: size })}>
          <HazardLabel code={l.code} x={x} y={y} size={size} />
          <Callout n={num[l.key]} x={x + 4} y={y + 4} r={6} />
        </g>
      ))}
      {vent && (
        <g {...boxAttr("ventRate", vent)}>
          <TextBox x={vent.x} y={vent.y} text={marks.ventRate.text} title={marks.ventRate.detail} />
          <Callout n={num.ventRate} x={vent.x} y={vent.y} r={6} />
        </g>
      )}
      {arrowsBox && (
        <g {...boxAttr("arrows", arrowsBox)}>
          <Arrows x={arrowsBox.x} y={arrowsBox.y} w={arrowsBox.w} />
          <Callout n={num.arrows} x={arrowsBox.x} y={arrowsBox.y} r={6} />
        </g>
      )}
      {msl && (
        <g {...boxAttr("address", msl)}>
          <AddressCard x={msl.x} y={msl.y} w={msl.w} h={msl.h} n={num.address} msl={marks.address.text.startsWith("Military")} />
        </g>
      )}
      {ident && (
        <g {...boxAttr("ident", ident)}>
          <IdentTag x={ident.x} y={ident.y} w={ident.w} n={num.ident} title={marks.ident.detail} />
        </g>
      )}
      {caoBox && (
        <g {...boxAttr("cao", caoBox)}>
          <CaoLabel x={caoBox.x} y={caoBox.y} w={caoBox.w} />
          <Callout n={num.cao} x={caoBox.x + caoBox.w / 2} y={caoBox.y + caoBox.h + 4} r={6} />
        </g>
      )}
    </g>
  );
}

// ---------- freight container (ISU, CONEX …) ----------

/**
 * ISU door end in three-quarter view, as an ISU-90 looks: a near-cubic tan aluminum box,
 * full-height double doors with hinge brackets and lock rods, corner fittings, a placard
 * holder, and a skid base with forklift pockets. Lower ISUs (70, 60) are the same box, shorter.
 * The marking board with the labels goes on the doors.
 */
const ISU = { faceW: 196, depthX: 84, depthY: 36, skid: 16 };

/** Door latch: escutcheon plate on the lock rod, a lever handle swung down into its keeper. */
const Latch = ({ x, y, dir }) => (
  <g>
    <rect x={x - 5} y={y - 10} width="10" height="20" rx="2" fill="#9b8964" stroke="#5f5238" />
    <circle cx={x} cy={y - 5} r="2.2" fill="#3f372a" />
    <path d={`M${x} ${y - 5} L${x + dir * 9} ${y + 10}`} stroke="#3f372a" strokeWidth="3.5" strokeLinecap="round" />
    <rect x={x + dir * 9 - 4} y={y + 9} width="8" height="5" rx="1" fill="none" stroke="#5f5238" strokeWidth="1.5" />
  </g>
);

/** Hasp across the door seam with a padlock through it. */
const Hasp = ({ x, y }) => (
  <g>
    <rect x={x - 7} y={y - 4} width="14" height="7" rx="1.5" fill="#9b8964" stroke="#5f5238" />
    <path d={`M${x - 3} ${y + 3} v-5 a3 3 0 0 1 6 0 v5`} fill="none" stroke="#4a4a4a" strokeWidth="1.6" />
    <rect x={x - 4.5} y={y + 3} width="9" height="8" rx="1.5" fill="#5b5b5b" />
    <circle cx={x} cy={y + 7} r="1" fill="#222" />
  </g>
);

const IsuBody = ({ x0, top, base, name, latchY }) => {
  const { faceW, depthX, depthY, skid } = ISU;
  const x1 = x0 + faceW;
  const body = base - skid;
  const h = body - top;
  const pt = (...p) => p.map(([x, y]) => `${x},${y}`).join(" ");
  const side = (x, y) => [x1 + (x / 1) * depthX, y - (x / 1) * depthY]; // x: 0..1 along the depth
  const mid = x0 + faceW / 2;
  const rib = (f) => top + h * f;
  return (
    <g>
      <title>{name}: Internal airlift/helicopter Slingable Unit</title>
      {/* roof and side */}
      <polygon points={pt([x0, top], [x0 + depthX, top - depthY], [x1 + depthX, top - depthY], [x1, top])} fill="#e6dcc3" stroke="#8c7b58" strokeWidth="1.5" />
      <polygon points={pt([x1, top], side(1, top), side(1, base), [x1, base])} fill="#c4b28c" stroke="#8c7b58" strokeWidth="1.5" />
      {/* side: horizontal ribs and the stencil */}
      {[0.33, 0.66].map((f) => (
        <polyline key={f} points={pt([x1, rib(f)], side(1, rib(f)))} fill="none" stroke="#a8966f" strokeWidth="3" />
      ))}
      <text
        x={x1 + depthX / 2}
        y={top + Math.min(26, h * 0.2) - depthY / 2}
        textAnchor="middle"
        fontSize="10"
        fontWeight="800"
        fill="#6e5f40"
        transform={`skewY(${(-Math.atan(depthY / depthX) * 180) / Math.PI})`}
        style={{ transformOrigin: `${x1 + depthX / 2}px ${top}px` }}
      >
        {name}
      </text>
      {/* side skid with forklift pockets */}
      <polygon points={pt([x1, body], side(1, body), side(1, base), [x1, base])} fill="#a99672" stroke="#8c7b58" />
      {[0.15, 0.6].map((f) => (
        <polygon key={f} points={pt(side(f, body + 4), side(f + 0.25, body + 4), side(f + 0.25, base - 3), side(f, base - 3))} fill="#2f2a22" />
      ))}
      {/* door end */}
      <rect x={x0} y={top} width={faceW} height={base - top} fill="#d9cba9" stroke="#8c7b58" strokeWidth="2" />
      <rect x={x0 + 4} y={top + 4} width={faceW - 8} height={h - 6} fill="none" stroke="#b9a77f" strokeWidth="3" />
      {/* two door leaves */}
      {[x0 + 8, mid + 2].map((dx) => (
        <rect key={dx} x={dx} y={top + 8} width={faceW / 2 - 10} height={h - 14} fill="#ddd0b0" stroke="#a8966f" />
      ))}
      <line x1={mid} y1={top + 6} x2={mid} y2={body - 4} stroke="#8c7b58" strokeWidth="2" />
      {/* hinge brackets on the outer edges */}
      {[x0 + 2, x1 - 10].map((hx) =>
        [0.12, 0.5, 0.88].map((f) => <rect key={`${hx}-${f}`} x={hx} y={top + h * f - 6} width="8" height="12" rx="1" fill="#a8966f" stroke="#7c6c4c" />)
      )}
      {/* lock rods, either side of the seam, each with its latch; a padlocked hasp across the seam */}
      {[mid - 14, mid + 14].map((rx) => (
        <line key={rx} x1={rx} y1={top + 10} x2={rx} y2={body - 6} stroke="#9b8964" strokeWidth="3" />
      ))}
      <Latch x={mid - 14} y={latchY} dir={-1} />
      <Latch x={mid + 14} y={latchY} dir={1} />
      <Hasp x={mid} y={latchY - 2} />
      {/* placard holder on the left door */}
      <rect x={x0 + 22} y={top + Math.min(30, h * 0.22)} width="16" height="9" fill="#5a5040" />
      {/* corner fittings */}
      {[
        [x0, top],
        [x1, top],
        [x0, body],
        [x1, body],
      ].map(([cx, cy]) => (
        <rect key={`${cx}-${cy}`} x={cx - 4} y={cy - 4} width="8" height="8" fill="#a8966f" stroke="#7c6c4c" />
      ))}
      {/* skid with forklift pockets */}
      <rect x={x0} y={body} width={faceW} height={skid} fill="#b9a77f" stroke="#8c7b58" />
      {[0.12, 0.6].map((f) => (
        <rect key={f} x={x0 + faceW * f} y={body + 4} width={faceW * 0.28} height={skid - 7} fill="#2f2a22" />
      ))}
    </g>
  );
};

/** A CONEX / MILVAN style container: corrugated steel. */
const ConexBody = ({ x0, w, top, base, name }) => (
  <g>
    <title>{name}</title>
    <rect x={x0} y={top} width={w} height={base - top} fill="#8d9a86" stroke="#4b5546" strokeWidth="2" />
    {Array.from({ length: 16 }, (_, i) => (
      <line key={i} x1={x0 + 12 + i * 21} y1={top + 6} x2={x0 + 12 + i * 21} y2={base - 6} stroke="#6f7b69" strokeWidth="3" />
    ))}
    <rect x={x0 - 4} y={base - 2} width={w + 8} height="10" fill="#4b5546" />
    {[0, 1].map((i) => (
      <rect key={i} x={x0 + 60 + i * 180} y={base} width="40" height="6" fill="#222" />
    ))}
    {[x0, x0 + w].map((cx) => (
      <rect key={cx} x={cx - 6} y={top - 6} width="12" height="12" fill="#4b5546" />
    ))}
    <text x={x0 + 10} y={top + 18} fontSize="13" fontWeight="800" fill="#2e352b" letterSpacing="1">
      {name.toUpperCase()}
    </text>
  </g>
);

/**
 * A 463L pallet (88 × 108 in aluminum, balsa core, tie-down rings on the rails) built up with
 * cases and drums under its top and side nets, in three-quarter view.
 */
const PALLET = { x0: 36, W: 250, thick: 9, dx: 90, dy: -40 };
const Pallet463Body = ({ base, loadTop }) => {
  const { x0, W, thick, dx, dy } = PALLET;
  const x1 = x0 + W;
  const deck = base - thick;
  const pt = (...p) => p.map(([x, y]) => `${x},${y}`).join(" ");
  const lx0 = x0 + 8;
  const lx1 = x1 - 8;
  const ldx = dx - 16;
  const ldy = dy + 7;
  // cases on the front face: rows of differing widths
  const rows = [
    [0.22, 0.3, 0.18, 0.3],
    [0.35, 0.25, 0.4],
    [0.28, 0.22, 0.26, 0.24],
  ];
  const rowH = (deck - loadTop) / rows.length;
  const shades = ["#c9a26b", "#b9925c", "#8f9a6a", "#c2a070"];
  const net = "#3d4a2a";
  return (
    <g>
      <title>463L pallet under its cargo nets</title>
      {/* pallet: top deck, side and front rails */}
      <polygon points={pt([x0, deck], [x0 + dx, deck + dy], [x1 + dx, deck + dy], [x1, deck])} fill="#c7ccd1" stroke="#6b737b" />
      <polygon points={pt([x1, deck], [x1 + dx, deck + dy], [x1 + dx, base + dy], [x1, base])} fill="#9aa3ab" stroke="#6b737b" />
      <rect x={x0} y={deck} width={W} height={thick} fill="#b4bbc2" stroke="#6b737b" />
      {/* load: top, side, front */}
      <polygon points={pt([lx0, loadTop], [lx0 + ldx, loadTop + ldy], [lx1 + ldx, loadTop + ldy], [lx1, loadTop])} fill="#d8bd8c" stroke="#8a6a3c" />
      <polygon points={pt([lx1, loadTop], [lx1 + ldx, loadTop + ldy], [lx1 + ldx, deck + ldy], [lx1, deck])} fill="#a98552" stroke="#8a6a3c" />
      {rows.map((row, r) => {
        let x = lx0;
        return row.map((f, i) => {
          const w = (lx1 - lx0) * f;
          const el = <rect key={`${r}-${i}`} x={x} y={loadTop + r * rowH} width={w} height={rowH} fill={shades[(r + i) % shades.length]} stroke="#7a5c33" />;
          x += w;
          return el;
        });
      })}
      {/* side and top nets */}
      <g stroke={net} strokeWidth="2.2" fill="none" opacity="0.9">
        {[...Array(9)].map((_, i) => {
          const x = lx0 + ((lx1 - lx0) / 8) * i;
          return <polyline key={`v${i}`} points={pt([x + ldx, loadTop + ldy], [x, loadTop], [x, deck])} />;
        })}
        {[...Array(6)].map((_, i) => {
          const y = loadTop + ((deck - loadTop) / 5) * i;
          return <polyline key={`h${i}`} points={pt([lx0, y], [lx1, y], [lx1 + ldx, y + ldy])} />;
        })}
        {[0.33, 0.66].map((f) => (
          <line key={`t${f}`} x1={lx0 + ldx * f} y1={loadTop + ldy * f} x2={lx1 + ldx * f} y2={loadTop + ldy * f} />
        ))}
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={`s${f}`} x1={lx1 + ldx * f} y1={loadTop + ldy * f} x2={lx1 + ldx * f} y2={deck + ldy * f} />
        ))}
      </g>
      {/* tie-down rings along the front rail, the net hooked to them */}
      {[...Array(9)].map((_, i) => {
        const x = lx0 + ((lx1 - lx0) / 8) * i;
        return <circle key={i} cx={x} cy={deck + thick / 2} r="2.6" fill="none" stroke="#3f464c" strokeWidth="1.4" />;
      })}
      <text x={x0 + 6} y={base + 14} fontSize="10" fontWeight="800" fill="#4b5563">
        463L
      </text>
    </g>
  );
};

/**
 * An ISU or other freight container, its height to scale by type (ISU-90, -70, -60), with the
 * hazard and Cargo Aircraft Only labels for its contents on a marking board by the door.
 * labels: [{ key, code }] in list order, numbered from 1.
 */
export const FreightContainerDrawing = ({ container, labels }) => {
  const isu = /^ISU/.test(container.name);
  const pallet = Boolean(container.pallet);
  const base = pallet ? 268 : isu ? 270 : 262;
  // a built-up 463L load, short of its 96 in maximum so the top shows
  const loadTop = 84;
  // an ISU-90's door end is about as tall as it is wide (88 × 90 in); lower ones scale down
  const h = isu ? Math.round((container.height / 90) * 200) : Math.round((container.height / 90) * 170);
  const top = base - h;
  const x0 = isu ? 40 : 30;
  const w = isu ? ISU.faceW : 340;
  const n = labels.length;
  // the marking board: on the right-hand door of an ISU (the left one has the placard holder),
  // on the side of a CONEX; the largest labels that fit
  const doorX = x0 + w / 2 + 2;
  const doorW = w / 2 - 10;
  const doorTop = top + 8;
  const bodyH = h - ISU.skid;
  // latches at about mid-height; on a low ISU, near the bottom of the doors
  const latchY = top + (bodyH >= 120 ? bodyH * 0.6 : bodyH - 18);
  const room = pallet ? 130 : isu ? doorW - 4 : 220;
  const usable = pallet ? 120 : isu ? latchY - 14 - doorTop - 3 : h - 12;
  const fit = (size) => {
    const gap = size >= 24 ? 6 : 4;
    const head = size >= 24 ? 18 : 12;
    const perRow = Math.max(1, Math.min(n, Math.floor((room - 2 * gap) / (size + gap))));
    const rows = Math.ceil(n / perRow) || 1;
    return { size, gap, head, perRow, bw: perRow * (size + gap) + gap + 2, bh: rows * (size + gap) + head + 2 };
  };
  const sizes = [48, 44, 40, 36, 32, 28, 24, 20, 16, 14, 12];
  const { size, gap, head, perRow, bw, bh } = sizes.map(fit).find((f) => f.bh <= usable) || fit(12);
  // on a pallet the board hangs on the side net, at the front right
  const bx = pallet ? PALLET.x0 + PALLET.W - 22 - bw : isu ? doorX + (doorW - bw) / 2 : x0 + w - bw - 16;
  // high on the door, so the lock handle stays clear where there's room
  const by = pallet ? loadTop + 16 : isu ? doorTop + 3 + Math.max(0, (usable - bh) / 2) : top + (h - bh) / 2;
  return (
    <svg
      className="pkg-drawing"
      viewBox="0 0 400 300"
      role="img"
      aria-label={pallet ? `Illustration of a ${container.name} built up under its nets, with the hazard labels that must show` : `Illustration of a ${container.name} with its hazard labels`}
    >
      <line x1="10" y1={base} x2="390" y2={base} stroke="#b9b9b9" strokeWidth="2" />
      {pallet ? (
        <Pallet463Body base={base} loadTop={loadTop} />
      ) : isu ? (
        <IsuBody x0={x0} top={top} base={base} name={container.name} latchY={latchY} />
      ) : (
        <ConexBody x0={x0} w={w} top={top} base={base} name={container.name} />
      )}
      {n > 0 ? (
        <g>
          <title>Marking board with the hazard labels of the contents</title>
          <rect x={bx} y={by} width={bw} height={bh} fill="#fff" stroke="#333" />
          <text x={bx + bw / 2} y={by + head - 5} textAnchor="middle" fontSize={Math.min(8, (bw - 4) / 8, head - 5)} fontWeight="700">
            MARKING BOARD
          </text>
          {labels.map((l, i) => {
            const lx = bx + gap + 1 + (i % perRow) * (size + gap);
            const ly = by + head + Math.floor(i / perRow) * (size + gap);
            return (
              <g key={l.key} {...boxAttr(l.key, { x: lx, y: ly, w: size, h: l.code === "CAO" ? size * 0.9 : size })}>
                {l.code === "CAO" ? <CaoLabel x={lx} y={ly} w={size} /> : <HazardLabel code={l.code} x={lx} y={ly} size={size} />}
                <Callout n={i + 1} x={lx + 3} y={ly + 3} r={size >= 28 ? 8 : Math.max(4.5, size * 0.28)} />
              </g>
            );
          })}
        </g>
      ) : (
        <g>
          <rect x="70" y="4" width="260" height="26" rx="13" fill="#e3f4e8" stroke="#9fd3ae" />
          <text x="200" y="21" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1f5c33">
            {pallet ? "No hazard labels needed on the pallet" : "No hazard labels needed on the container"}
          </text>
        </g>
      )}
    </svg>
  );
};

/** numbering: marks first, then labels, in list order */
export const calloutNumbers = (plan) => {
  const num = {};
  let i = 1;
  plan.marks.forEach((m) => (num[m.key] = i++));
  plan.labels.forEach((l) => (num[l.key] = i++));
  return num;
};

const PackageDrawing = ({ plan, item, air }) => {
  const num = calloutNumbers(plan);
  return (
    <svg
      className="pkg-drawing"
      viewBox="0 0 400 340"
      role="img"
      aria-label={`Illustration of the ${plan.shape === "box" ? "package" : plan.shape} for ${item.un} ${item.name} with its markings and labels`}
    >
      {plan.shape === "gasCart" ? (
        <GasCart plan={plan} num={num} count={plan.gasCartCount || 1} />
      ) : plan.shape === "cart" ? (
        <CryoCart plan={plan} num={num} cart={plan.cryoCart} />
      ) : plan.shape === "cylinder" ? (
        <Cylinder plan={plan} num={num} />
      ) : plan.shape === "drum" ? (
        <Drum plan={plan} num={num} air={air} />
      ) : plan.shape === "jerrican" ? (
        <Jerrican plan={plan} num={num} air={air} />
      ) : plan.shape === "bag" ? (
        <Bag plan={plan} num={num} air={air} />
      ) : (
        <Box plan={plan} num={num} air={air} />
      )}
    </svg>
  );
};

export default PackageDrawing;
