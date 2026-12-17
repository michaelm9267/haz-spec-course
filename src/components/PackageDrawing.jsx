import React from "react";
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

const Callout = ({ n, x, y }) =>
  n ? (
    <g className="pkg-callout" aria-hidden="true">
      <circle cx={x} cy={y} r="8" />
      <text x={x} y={y + 3.5} textAnchor="middle">
        {n}
      </text>
    </g>
  ) : null;

/** Hazard label (diamond image), or a drawn diamond when there's no image. */
const HazardLabel = ({ code, x, y, size }) => {
  if (code === "9L") return <LithiumLabel x={x} y={y} size={size} />;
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

const AddressCard = ({ x, y, w, h, n }) => (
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
function Front({ plan, num, air, x0, y0, W, H, narrow }) {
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

  const n = hazard.length + (cao ? 1 : 0) + (marks.lq ? 1 : 0) + (marks.eq ? 1 : 0) + (marks.liMark ? 1 : 0);
  const size = Math.min(narrow ? 62 : 78, (W - 24 - 8 * Math.max(0, n - 1)) / Math.max(1, n));
  const ly = y0 + (narrow ? 72 : 82);
  const row = [];
  let lx = x0 + 12;
  hazard.forEach((l) => {
    const x = lx;
    row.push(
      <g key={l.key}>
        <HazardLabel code={l.code} x={x} y={ly} size={size} />
        <Callout n={num[l.key]} x={x + 4} y={ly + 4} />
      </g>
    );
    lx += size + 8;
  });
  if (cao) {
    const x = lx;
    row.push(
      <g key="cao">
        <CaoLabel x={x} y={ly + size * 0.05} w={size} />
        <Callout n={num.cao} x={x + 2} y={ly + 2} />
      </g>
    );
    lx += size + 8;
  }
  if (marks.lq) {
    const x = lx;
    row.push(
      <g key="lq">
        <LqMark x={x} y={ly} size={size} air={air} />
        <Callout n={num.lq} x={x + 4} y={ly + 4} />
      </g>
    );
    lx += size + 8;
  }
  if (marks.eq) {
    const x = lx;
    row.push(
      <g key="eq">
        <EqMark x={x} y={ly} size={size} cls={marks.eq.cls} />
        <Callout n={num.eq} x={x + 4} y={ly + 4} />
      </g>
    );
    lx += size + 8;
  }
  if (marks.liMark) {
    const x = lx;
    row.push(
      <g key="liMark">
        <LithiumMark x={x} y={ly} w={size} un={marks.liMark.un} phone={marks.liMark.phone} />
        <Callout n={num.liMark} x={x + 4} y={ly + 4} />
      </g>
    );
  }
  // long lithium text marks, wrapped, above the small marks
  const wraps = ["liPax", "liAirVessel", "liDamaged", "innerSpec"].filter((k) => marks[k]);

  // small marks along the bottom, wrapping upward when a row is full
  const small = [];
  if (marks.spec) small.push({ key: "spec", w: 22 + marks.spec.text.length * 5.2 });
  ["airEligible", "inhalation", "heat"].forEach((key) => marks[key] && small.push({ key, w: marks[key].text.length * 9 * 0.62 + 10 }));
  // "OVERPACK" is at least 12 mm (½ in) high: drawn larger than the other marks
  if (marks.overpack) small.push({ key: "overpack", w: marks.overpack.text.length * 15 * 0.78 + 16 });
  const placed = [];
  let bx = x0 + 12;
  let by = y0 + H - 28 - wraps.length * 30;
  small.forEach((m) => {
    if (bx + m.w > x0 + W - 8 && bx > x0 + 12) {
      bx = x0 + 12;
      by -= 24;
    }
    placed.push({ ...m, x: bx, y: by });
    bx += m.w + 12;
  });

  return (
    <g>
      {wraps.map((k, i) => (
        <g key={k}>
          <WrapBox x={x0 + 12} y={y0 + H - 32 - (wraps.length - 1 - i) * 30} w={W - 30} text={marks[k].text} title={marks[k].detail} />
          <Callout n={num[k]} x={x0 + W - 16} y={y0 + H - 32 - (wraps.length - 1 - i) * 30} />
        </g>
      ))}
      {psn && (
      <g>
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

      {marks.address &&
        (narrow ? (
          <AddressCard x={x0 + 12} y={ly + size + 8} w={102} h={46} n={num.address} />
        ) : (
          <AddressCard x={x0 + W - 112} y={y0 + 10} w={102} h={50} n={num.address} />
        ))}

      {row}

      {placed.map((m) =>
        m.key === "overpack" ? (
          // the usual OVERPACK label: white lettering on red with a thin white border
          <g key="overpack">
            <title>{marks.overpack.detail}</title>
            <rect x={m.x} y={m.y - 1} width={m.w} height={26} rx="2" fill="#c8102e" stroke="#7a0a1c" strokeWidth="0.8" />
            <rect x={m.x + 2.5} y={m.y + 1.5} width={m.w - 5} height={21} rx="1" fill="none" stroke="#fff" strokeWidth="1" />
            <text x={m.x + m.w / 2} y={m.y + 18} textAnchor="middle" fontSize="15" fontWeight="900" fill="#fff" letterSpacing="1.2" fontFamily="'Arial Black', Impact, sans-serif">
              {marks.overpack.text}
            </text>
            <Callout n={num.overpack} x={m.x + m.w} y={m.y} />
          </g>
        ) : m.key === "spec" ? (
          <g key="spec">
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
          <g key={m.key}>
            <TextBox x={m.x} y={m.y + 1} text={marks[m.key].text} title={marks[m.key].detail} size={m.size} />
            <Callout n={num[m.key]} x={m.x + m.w} y={m.y} />
          </g>
        )
      )}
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
      <Front plan={plan} num={num} air={air} x0={x0 + 10} y0={top + 24} W={bw - 20} H={bottom - top - 30} narrow />
      {arrows && (
        <g>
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
  const [idNo, ...rest] = psn.text.replace(/^RQ /, "").split(" ");
  const lines = wrap(rest.join(" "), 20).slice(0, 3);
  const size = Math.min(52, (bw - 10) / Math.max(1, hazard.length));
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
        const x = cx - (hazard.length * size) / 2 + i * size;
        return (
          <g key={l.key}>
            <HazardLabel code={l.code} x={x} y={86} size={size} />
            <Callout n={num[l.key]} x={x + 4} y={90} />
          </g>
        );
      })}
      {/* shipping name tag */}
      <g>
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
      {marks.address && <AddressCard x={cx - 51} y={214} w={102} h={50} n={num.address} />}
      {cao && (
        <g>
          <CaoLabel x={cx - 30} y={270} w={60} />
          <Callout n={num.cao} x={cx - 30} y={270} />
        </g>
      )}
      {marks.inhalation && (
        <g>
          <TextBox x={cx - 56} y={cao ? 228 + 0 : 274} text="INHALATION HAZARD" title={marks.inhalation.detail} />
          <Callout n={num.inhalation} x={cx - 56} y={cao ? 228 : 274} />
        </g>
      )}
    </g>
  );
}

// ---------- vehicles, engines, equipment and machinery ----------

const GROUND = 252;

/** A wheel: tyre, rim and hub. */
const Wheel = ({ cx, cy, r }) => (
  <g>
    <circle cx={cx} cy={cy} r={r} fill="#2b2b2b" />
    <circle cx={cx} cy={cy} r={r * 0.55} fill="#9aa1aa" />
    <circle cx={cx} cy={cy} r={r * 0.18} fill="#555" />
  </g>
);

/** Side view of a truck; a gas-powered one carries its fuel tank under the bed. */
const Truck = ({ gas }) => (
  <g>
    <title>{gas ? "Vehicle, flammable gas powered" : "Vehicle, flammable liquid powered"}</title>
    <rect x="40" y="140" width="205" height="82" rx="3" fill="#6b7b4b" stroke="#3d4630" />
    {[0, 1, 2, 3].map((i) => (
      <line key={i} x1={70 + i * 45} y1="146" x2={70 + i * 45} y2="216" stroke="#55623b" />
    ))}
    <path d="M250 222 V128 H312 L342 168 V222 Z" fill="#6b7b4b" stroke="#3d4630" />
    <path d="M258 136 H308 L330 166 H258 Z" fill="#cfe3ef" stroke="#3d4630" />
    <rect x="336" y="196" width="10" height="10" fill="#f2c14e" />
    <rect x="36" y="214" width="314" height="10" fill="#3d4630" />
    {gas && (
      <g>
        <rect x="150" y="205" width="80" height="22" rx="11" fill="#e8e8e8" stroke="#555" />
        <text x="190" y="220" textAnchor="middle" fontSize="9" fontWeight="700">
          LPG
        </text>
      </g>
    )}
    <rect x="318" y="182" width="16" height="22" rx="2" fill="#4d5838" stroke="#3d4630" />
    <Wheel cx={88} cy={GROUND - 22} r={22} />
    <Wheel cx={142} cy={GROUND - 22} r={22} />
    <Wheel cx={300} cy={GROUND - 22} r={22} />
  </g>
);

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

/** Engine-driven generator on a skid; a gas-powered one has its cylinder alongside. */
const Generator = ({ gas }) => (
  <g>
    <title>{gas ? "Engine, flammable gas powered" : "Engine or machinery, internal combustion"}</title>
    <rect x="56" y={GROUND - 22} width="292" height="14" fill="#4a4a4a" />
    <rect x="66" y="104" width="254" height="126" rx="4" fill="#5f7a5a" stroke="#34442f" />
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <line key={i} x1="84" y1={124 + i * 12} x2="170" y2={124 + i * 12} stroke="#34442f" strokeWidth="2" />
    ))}
    <rect x="200" y="122" width="56" height="40" fill="#2f3a2c" stroke="#1d241b" />
    {[0, 1, 2].map((i) => (
      <circle key={i} cx={214 + i * 14} cy="136" r="4" fill="#9fd3ae" />
    ))}
    <rect x="270" y="80" width="12" height="26" fill="#3a3a3a" />
    <rect x="84" y="200" width="120" height="16" rx="3" fill="#47603f" stroke="#34442f" />
    {gas && (
      <g>
        <rect x="324" y="126" width="34" height="98" rx="14" fill="#e8e8e8" stroke="#555" />
        <text x="341" y="180" textAnchor="middle" fontSize="8" fontWeight="700" transform="rotate(-90 341 180)">
          PROPANE
        </text>
      </g>
    )}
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

const ARTICLE_SHAPES = {
  vehicleLiquid: () => <Truck />,
  vehicleGas: () => <Truck gas />,
  battery: () => <Forklift />,
  engineLiquid: () => <Generator />,
  engineGas: () => <Generator gas />,
  engineOther: () => <Generator />,
  machinery: () => <Machinery />,
};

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

/**
 * A vehicle, engine, piece of equipment or machinery as prepared: unpackaged, on a pallet or
 * skid, or in a crate — with the marks and labels articleMarking() calls for, numbered like
 * the lists beside it, or a note that none are required.
 */
export const ArticleDrawing = ({ plan, kind, item }) => {
  const num = calloutNumbers(plan);
  const shape = ARTICLE_SHAPES[kind] || ARTICLE_SHAPES.machinery;
  const crate = plan.container?.shape === "box";
  const pallet = plan.container?.declarationType === "On a pallet";
  const marks = Object.fromEntries(plan.marks.map((m) => [m.key, m]));
  const label = plan.labels[0];
  const none = !plan.marks.length && !plan.labels.length;
  const cites = [...new Set([plan.exempt?.marks?.cite, plan.exempt?.labels?.cite].filter(Boolean))].join(" · ");
  return (
    <svg className="pkg-drawing" viewBox="0 0 400 300" role="img" aria-label={`Illustration of ${item.un} ${item.name} as prepared, with its markings and labels`}>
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
      {marks.psn &&
        (crate ? (
          <PsnPlate text={marks.psn.text} title={marks.psn.detail} x={40} y={64} w={210} n={num.psn} />
        ) : (
          <PsnPlate text={marks.psn.text} title={marks.psn.detail} x={104} y={pallet ? 124 : 138} w={label ? 132 : 188} n={num.psn} />
        ))}
      {marks.address && <AddressCard x={264} y={64} w={100} h={50} n={num.address} />}
      {label && (
        <g>
          <HazardLabel code={label.code} x={crate ? 286 : 242} y={crate ? 140 : pallet ? 124 : 138} size={crate ? 72 : 56} />
          <Callout n={num[label.key]} x={crate ? 290 : 246} y={crate ? 144 : pallet ? 128 : 142} />
        </g>
      )}
      {none && (
        <g>
          <rect x="60" y="10" width="280" height={cites ? 38 : 26} rx="13" fill="#e3f4e8" stroke="#9fd3ae" />
          <text x="200" y="27" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1f5c33">
            No marks or labels required as prepared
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
      {plan.shape === "cylinder" ? (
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
