export const ACTIVITY_UNITS = { Bq: 1e-12, kBq: 1e-9, MBq: 1e-6, GBq: 1e-3, TBq: 1, "µCi": 3.7e-8, mCi: 3.7e-5, Ci: 0.037 };

const numeric = (raw) => {
  const value = raw.trim() ? Number(raw) : NaN;
  return Number.isFinite(value) && value >= 0 ? value : null;
};

const tabulated = (raw) => {
  if (raw.trim().toLowerCase() === "unlimited") return Infinity;
  const value = raw.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, (digit) => "⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(digit))
    .replace(/ × 10[−⁻]/g, "e-").replace(/ × 10/g, "e");
  return numeric(value);
};

const options = (rows) => rows.filter(({ a1, a2 }) => a1 !== null || a2 !== null);

export function afmanNuclides(container) {
  const table = container.nodes.find((node) => node.type === "table" && node.number === "A11.1");
  const rows = [];
  for (const page of table.rows) {
    for (const cells of page.rows.slice(4)) {
      const symbol = cells.slice(0, 3).filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
      if (!symbol) continue;
      const special = cells.slice(6, 9).filter(Boolean).join(" ");
      const other = cells.slice(9, 12).filter(Boolean).join(" ");
      if (special || other) {
        rows.push({ name: symbol, a1: tabulated(special), a2: tabulated(other) });
      } else if (rows.at(-1)?.name.includes("(") && !rows.at(-1).name.includes(")")) {
        rows.at(-1).name += ` ${symbol}`;
      }
    }
  }
  for (const row of rows) {
    row.name = row.name.replace(/^(\w+-\d+m?)\s*a$/, "$1")
      .replace(/^T \(All Forms\).*$/, "H-3 (Tritium)");
  }
  return options(rows);
}

export function cfrNuclides(section) {
  return options(section.tables[0].rows.filter((row) => row.length >= 5).map((row) => {
    const symbol = row[0].t;
    return {
      name: symbol === "T(H-3)" ? "H-3 (Tritium)" : symbol.replace(/\s*\([a-z](?:,\s*[a-z])*\)$/i, ""),
      a1: /\(c\)$/.test(symbol) ? null : tabulated(row[2].t),
      a2: tabulated(row[4].t),
    };
  }));
}

export function activityFraction(raw, unit, limit) {
  const amount = numeric(raw);
  if (amount === null || !(limit > 0)) return null;
  const result = amount * ACTIVITY_UNITS[unit] / limit;
  return Number.isFinite(result) ? result : null;
}

export const LIMITED_CONTENTS = {
  "solid-special": { label: "Solid, special form", form: "a1", factor: 0.001 },
  "solid-other": { label: "Solid, other form", form: "a2", factor: 0.001 },
  liquid: { label: "Liquid other than tritiated water", form: "a2", factor: 0.0001 },
  "gas-special": { label: "Gas, special form", form: "a1", factor: 0.001 },
  "gas-other": { label: "Gas, other form", form: "a2", factor: 0.001 },
  "tritium-gas": { label: "Tritium gas", form: "a2", factor: 0.02 },
  "tritiated-water": { label: "Tritiated water" },
};

export function limitedActivity(contents, limit, concentration = "") {
  if (contents === "tritiated-water") {
    const tbqPerLiter = numeric(concentration);
    if (tbqPerLiter === null || tbqPerLiter === 0) return null;
    if (tbqPerLiter < 0.0037) return 37;
    return tbqPerLiter <= 0.037 ? 3.7 : 0.037;
  }
  return limit > 0 ? limit * LIMITED_CONTENTS[contents].factor : null;
}

export function transportIndex(oneMeter, unit, surface, controlled = false) {
  const reading = numeric(oneMeter);
  if (reading === null) return null;
  const raw = unit === "mSv/h" ? Number((reading * 100).toPrecision(15)) : reading;
  if (!Number.isFinite(raw)) return null;
  const index = raw <= 0.05 ? 0 : Math.ceil(Number((raw * 10).toPrecision(15))) / 10;
  if (!Number.isFinite(index)) return null;
  const surfaceRate = numeric(surface);
  const surfaceMsv = unit === "mSv/h" ? surfaceRate : surfaceRate / 100;
  let category = null;
  if (surfaceRate !== null) {
    if (controlled || index > 1 || surfaceMsv > 0.5) category = "III-Yellow";
    else if (index > 0 || surfaceMsv > 0.005) category = "II-Yellow";
    else category = "I-White";
  }
  return { index, category, surfaceMsv: surfaceRate === null ? null : surfaceMsv };
}
