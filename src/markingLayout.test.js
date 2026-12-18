import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadRegulation } from "./regulations/RegulationContext";
import { containersFor, isCylinderGas, modesFor, newPackage, packagingPlan } from "./utils/packaging";
import { articleKind } from "./utils/articles";
import PackageDrawing, { ArticleDrawing, touches } from "./components/PackageDrawing";

// Every mark and label in a drawing carries data-box="key:x,y,w,h". None may touch another.
const boxes = (html) =>
  [...html.matchAll(/data-box="([^:"]+):([^"]+)"/g)].map(([, key, v]) => {
    const [x, y, w, h] = v.split(",").map(Number);
    return { key, x, y, w, h };
  });
const touching = (html) => {
  const list = boxes(html);
  const out = [];
  list.forEach((a, i) => list.slice(i + 1).forEach((b) => touches(a, b, 2) && out.push(`${a.key} × ${b.key}`)));
  return out;
};

let A;
let C;
beforeAll(async () => {
  [A, C] = await Promise.all([loadRegulation("afman"), loadRegulation("cfr")]);
});

// packages to try for an item: each container, plain and with the options that add marks
const variants = (item, regKey) => {
  const base = newPackage(item);
  const out = [];
  containersFor(base.state, { item, regKey }).forEach((container) => {
    const p = { ...base, container, innerQty: "1", inners: "4", description: "Test", fuelAmount: "1" };
    out.push(p, { ...p, rq: true, flashPoint: "-4" }, { ...p, limitedQuantity: true, innerQty: "0.1" }, { ...p, exceptedQuantity: true, innerQty: "0.001" });
    if (isCylinderGas(item)) out.push({ ...p, cylSpec: "DOT 3AA", cylRole: "overpack", count: "2" });
    if (container === "cryoCart") ["tmu70", "tmu24e", "c1"].forEach((cryoCart) => out.push({ ...p, cryoCart }));
    if (base.liUnit) out.push({ ...p, liDamaged: true }, { ...p, liUnit: "cell", liRating: "10" });
  });
  return out;
};

const check = (data, regKey, pick) => {
  const bad = [];
  let n = 0;
  data.items
    .filter((i) => i.hazardClass && i.un)
    .filter(pick)
    .forEach((item) =>
      variants(item, regKey).forEach((pkg) =>
        Object.keys(modesFor(regKey)).forEach((mode) => {
          const plan = packagingPlan(item, pkg, { regKey, mode });
          const kind = articleKind(item, pkg);
          const view = renderToStaticMarkup(
            kind && plan.container?.kind === "article" ? <ArticleDrawing plan={plan} kind={kind} item={item} /> : <PackageDrawing plan={plan} item={item} air={mode.startsWith("air")} />
          );
          n++;
          touching(view).forEach((t) => bad.push(`${regKey} ${item.un} ${pkg.container}${pkg.rq ? " rq" : ""}${pkg.limitedQuantity ? " lq" : ""}${pkg.exceptedQuantity ? " eq" : ""}${pkg.cylRole ? " overpack" : ""}${pkg.liDamaged ? " damaged" : ""}: ${t}`));
        })
      )
    );
  return { n, bad: [...new Set(bad)] };
};

const MUST = ["UN1073", "UN1977", "UN3363", "UN1090", "UN1993", "UN1263", "UN1005", "UN1017", "UN1066", "UN3480", "UN3481", "UN3090", "UN3091", "UN3166", "UN3171", "UN3528", "UN3530", "UN2794", "UN1203", "UN1950", "UN3077", "UN2814", "UN1845", "UN3373", "UN2807", "UN2915", "UN2910", "UN0012", "UN3316", "UN2810", "UN1072", "UN1013"];

test("AFMAN drawings: no mark or label touches another", () => {
  const { n, bad } = check(A, "afman", (i, k) => MUST.includes(i.un) || k % 9 === 0);
  expect(n).toBeGreaterThan(500);
  expect(bad.slice(0, 40)).toEqual([]);
});

test("49 CFR drawings: no mark or label touches another", () => {
  const { n, bad } = check(C, "cfr", (i, k) => MUST.includes(i.un) || k % 13 === 0);
  expect(n).toBeGreaterThan(500);
  expect(bad.slice(0, 40)).toEqual([]);
});
