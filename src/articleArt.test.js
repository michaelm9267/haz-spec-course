import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadRegulation } from "./regulations/RegulationContext";
import { newPackage, packagingPlan } from "./utils/packaging";
import { articleKind } from "./utils/articles";
import { ASSETS, usualEntry } from "./data-file/assets";
import { ArticleDrawing, touches } from "./components/PackageDrawing";
import { ArticleArt, artFor } from "./components/articleArt";

// The article picture follows the asset named in the description.
test.each([
  ["Personal Watercraft (Jet Ski)", "vehicleLiquid", "jetSki"],
  ["jet ski", "vehicleLiquid", "jetSki"],
  ["JetSki", "vehicleLiquid", "jetSki"],
  ["Combat Rubber Raiding Craft (CRRC) with Outboard", "vehicleLiquid", "raider"],
  ["Zodiac", "vehicleLiquid", "raider"],
  ["Rigid Hull Inflatable Boat (RHIB)", "vehicleLiquid", "rhib"],
  ["RHIB", "vehicleLiquid", "rhib"],
  ["Bridge Erection Boat", "vehicleLiquid", "bridgeBoat"],
  ["Outboard Motor", "engineLiquid", "outboard"],
  ["Small Boat with Outboard", "vehicleLiquid", "marine"],
  ["MRAP M-ATV", "vehicleLiquid", "armor"],
  ["Polaris Sportsman ATV", "vehicleLiquid", "bike"],
  ["CH-47 Chinook", "vehicleLiquid", "chinook"],
  ["Aircraft Deicing Truck", "vehicleLiquid", "serviceTruck"],
  ["Aircraft Heater, Diesel", "engineLiquid", "flightHeater"],
  ["Aircraft Wash Cart / Pressure Washer", "engineLiquid", "fluidCart"],
  ["Electric Pallet Jack", "battery", "palletJack"],
  ["EOD Robot (PackBot)", "battery", "robot"],
  ["Skydio X2D", "battery", "quad"],
  ["6-PAX Truck", "vehicleLiquid", "pickup"],
  ["HMMWV M1097", "vehicleLiquid", "humvee"],
  ["10K AT Forklift (All Terrain)", "vehicleLiquid", "fork10kAT"],
  ["10K Forklift", "vehicleLiquid", "fork10k"],
  ["6K Forklift", "vehicleLiquid", "fork6k"],
  ["4K Forklift", "vehicleLiquid", "fork4k"],
  ["6K Variable Reach Forklift", "vehicleLiquid", "reachHandler"],
  ["LCRTF", "vehicleLiquid", "reachHandler"],
  ["ATLAS II", "vehicleLiquid", "reachHandler"],
  ["TRAM 624KR", "vehicleLiquid", "tram"],
  ["RTCH", "vehicleLiquid", "containerHandler"],
  ["Order Picker, Electric", "battery", "aisleTruck"],
  ["Belt Loader", "vehicleLiquid", "beltLoader"],
  ["Halvorsen Loader Trailer", "vehicleLiquid", "loaderTrailer"],
  ["25K Halvorsen Aircraft Loader (NGSL)", "vehicleLiquid", "kLoader"],
  ["Propane Forklift", "vehicleGas", "forklift"],
  ["60K Tunner Aircraft Cargo Loader", "vehicleLiquid", "kLoader"],
  ["Aircraft Tow Tractor MB-4", "vehicleLiquid", "tug"],
  ["R-11 Refueler", "vehicleLiquid", "tanker"],
  ["HEMTT M978 Fuel Tanker", "vehicleLiquid", "tanker"],
  ["MTV M1083 (5-ton)", "vehicleLiquid", "truck"],
  ["Polaris MRZR 4", "vehicleLiquid", "utv"],
  ["UH-60 Black Hawk", "vehicleLiquid", "helicopter"],
  ["Rough Terrain Crane (RTC)", "vehicleLiquid", "crane"],
  ["Bulldozer D6", "vehicleLiquid", "dozer"],
  ["M1 Abrams", "vehicleLiquid", "tracked"],
  ["808 Generator", "engineLiquid", "gen808"],
  ["MEP-806A/B Generator (60 kW)", "engineLiquid", "tqg"],
  ["MEP-1030 AMMPS Generator (5 kW)", "engineLiquid", "ammps"],
  ["MEP-012A", "engineLiquid", "primePower"],
  ["PU-803B", "engineLiquid", "powerTrailer"],
  ["PU-802 Trailer-Mounted Generator", "engineLiquid", "powerTrailer"],
  ["Propane Generator", "engineGas", "openGenerator"],
  ["MEP-012 BEAR Generator (750 kW)", "engineLiquid", "primePower"],
  ["A/M32A-60A Generator Set (-60)", "engineLiquid", "gen60"],
  ["-60 generator", "engineLiquid", "gen60"],
  ["A/M32A-86D Generator Set (-86)", "engineLiquid", "gen86"],
  ["-86 generator", "engineLiquid", "gen86"],
  ["AGPU (Advanced Ground Power Unit)", "engineLiquid", "agpu"],
  ["agpu", "engineLiquid", "agpu"],
  ["A/M32A-95 Gas Turbine Compressor (-95)", "engineLiquid", "gt95"],
  ["-95", "engineLiquid", "gt95"],
  ["Jet Engine Start Cart", "engineLiquid", "airStart"],
  ["MC-1A High Pressure Air Compressor", "engineLiquid", "flightCompressor"],
  ["NAN-4", "engineLiquid", "nitrogenCart"],
  ["A/M32C-17 Air Conditioner", "engineLiquid", "flightCooling"],
  ["Bomb / Weapons Load Trailer, Powered", "engineLiquid", "loadTrailer"],
  ["Ground Power Unit, 90 kVA 400 Hz", "engineLiquid", "gpu"],
  ["NF-2D Light Cart", "engineLiquid", "flightLight"],
  ["H-1 Heater", "engineLiquid", "flightHeater"],
  ["MJ-2A Hydraulic Test Stand", "engineLiquid", "hydraulicStand"],
  ["Air Compressor, Towable (185 CFM)", "engineLiquid", "compressor185"],
  ["Chainsaw", "engineLiquid", "chainsaw"],
  ["Concrete Saw, Hand-Held (Cut-off)", "engineLiquid", "cutoffSaw"],
  ["Concrete Saw, Walk-Behind", "engineLiquid", "walkSaw"],
  ["Pressure Washer, Engine-Driven", "engineLiquid", "washer"],
  ["Aircraft Engine (uninstalled)", "engineLiquid", "jetEngine"],
  ["Diesel Engine", "engineOther", "engine"],
  ["", "vehicleLiquid", "truck"],
  ["", "engineLiquid", "generator"],
  ["my unit's forklift", "vehicleLiquid", "forklift"],
])("%s (%s) → %s", (description, kind, key) => {
  expect(artFor(description, kind).key).toBe(key);
});

test("every catalog item draws with nothing touching", async () => {
  const A = await loadRegulation("afman");
  const bad = [];
  ASSETS.forEach((asset) => {
    const entry = usualEntry(asset);
    const item = A.items.find(
      (i) =>
        i.un === entry.un &&
        (entry.kind !== "vehicleGas" || /gas/i.test(i.name)) &&
        (entry.kind !== "vehicleLiquid" || /liquid/i.test(i.name)),
    );
    [
      { fuel: "residual" },
      { fuel: "full", fuelAmount: "10" },
      { container: "pallet", fuel: "half" },
      { container: "crate", fuel: "full" },
    ].forEach((extra) => {
      const pkg = { ...newPackage(item), description: asset.name, ...extra };
      const plan = packagingPlan(item, pkg, { regKey: "afman", mode: "air" });
      const view = renderToStaticMarkup(<ArticleDrawing plan={plan} kind={articleKind(item, pkg)} item={item} />);
      expect(view).toContain(`<title>${asset.name}</title>`);
      const list = [...view.matchAll(/data-box="([^:"]+):([^"]+)"/g)].map(([, key, v]) => {
        const [x, y, w, h] = v.split(",").map(Number);
        return { key, x, y, w, h };
      });
      list.forEach((p, i) =>
        list
          .slice(i + 1)
          .forEach((q) => touches(p, q, 2) && bad.push(`${asset.name} ${JSON.stringify(extra)}: ${p.key} × ${q.key}`)),
      );
    });
  });
  expect(bad).toEqual([]);
});

test("each CE tool has a distinct equipment drawing", () => {
  const assets = ASSETS.filter((a) => a.category === "CE tools and support equipment");
  expect(assets).toHaveLength(35);
  const shapes = assets.map((asset) => {
    const kind = usualEntry(asset).kind;
    const art = artFor(asset.name, kind);
    expect(["portable", "generator", "engine", "towedUnit", "ageCartDuct"]).not.toContain(art.key);
    return renderToStaticMarkup(<ArticleArt art={art} kind={kind} />).replace(/<title>.*?<\/title>/, "");
  });
  expect(new Set(shapes).size).toBe(assets.length);
});

test.each([
  ["aviation", ["Helicopters and aircraft", "Drones (UAS)"], 26],
  ["AGE", ["AGE (Aerospace Ground Equipment)"], 37],
  ["generators", ["Generators"], 22],
  ["MHE", ["Forklifts and material handling"], 20],
])("%s entries remain visually distinct without their titles", (_, categories, count) => {
  const assets = ASSETS.filter(({ category }) => categories.includes(category));
  expect(assets).toHaveLength(count);
  const shapes = assets.map((asset) => {
    const kind = usualEntry(asset).kind;
    const art = artFor(asset.name, kind);
    return renderToStaticMarkup(<ArticleArt art={art} kind={kind} />).replace(/<title>.*?<\/title>/, "");
  });
  expect(new Set(shapes).size).toBe(assets.length);
});
