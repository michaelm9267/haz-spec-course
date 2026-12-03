import fs from "fs";
import path from "path";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "./App";
import { dodaacsInZip, dsnFor, formatAddress, formatPhone, isPlaceholder, loadDodaacDb, lookupDodaac, milesBetween, nearbyDodaacs, popularDodaacs, searchDodaacs } from "./utils/dodaac";
import zipPoints from "./data-file/dodaac-zip-points.json";

// Open the real bundled database with sql.js under Node. The wasm binary is
// passed in directly because jsdom makes sql.js think it is in a browser.
const ROOT = path.join(__dirname, "..");
const initSqlJs = () =>
  require("sql.js")({ wasmBinary: fs.readFileSync(path.join(ROOT, "node_modules/sql.js/dist/sql-wasm.wasm")) });
const fetchImpl = async () => {
  const buf = fs.readFileSync(path.join(ROOT, "public/data/DODAACs.sqlite"));
  return { ok: true, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) };
};

let db;
beforeAll(async () => {
  db = await loadDodaacDb({ initSqlJs, fetchImpl });
});
beforeEach(() => {
  window.location.hash = "";
  localStorage.clear();
});

describe("lookupDodaac", () => {
  test("returns the address for a code, case-insensitively, with clean ports", () => {
    const [a, ...rest] = lookupDodaac(db, "fb2029");
    expect(rest).toHaveLength(0);
    expect(a).toMatchObject({ dodaac: "FB2029", city: "HILL AFB", state: "UT", zip: "84056", overseas: false });
    expect(lookupDodaac(db, "FB4486")[0].apoe).toBe("WRI");
  });

  test("collapses duplicate rows and puts the most-used address first", () => {
    const list = lookupDodaac(db, "FB4486");
    expect(list[0]).toMatchObject({ name: "FB4486 65 LRS LGRDDC", city: "TERCEIRA ISLAND", country: "PT", overseas: true });
    expect(list[0].records).toBeGreaterThan(1); // identical rows become one address
    expect(list.length).toBeLessThan(5);
  });

  test("ignores malformed rows and rejects non-codes", () => {
    expect(lookupDodaac(db, "")).toEqual([]);
    expect(lookupDodaac(db, "x' OR 1=1--")).toEqual([]);
    expect(lookupDodaac(db, "ZZZZZZ")).toEqual([]);
  });

  test("flags generic codes shared by many organizations", () => {
    const shared = ["1 LRS", "2 LRS", "3 LRS", "4 LRS", "5 LRS"].map((name) => ({ dodaac: "FB0000", name }));
    expect(isPlaceholder(shared)).toBe(true);
    expect(isPlaceholder(shared.slice(0, 4))).toBe(false);
    expect(isPlaceholder(lookupDodaac(db, "FB2029"))).toBe(false);
  });
});

describe("searchDodaacs", () => {
  test("code prefixes come first, in code order", () => {
    const codes = searchDodaacs(db, "FB20", 5).map((a) => a.dodaac);
    expect(codes).toEqual([...codes].sort());
    expect(codes.every((c) => c.startsWith("FB20"))).toBe(true);
  });

  test("finds by base name, most-used DoDAACs first", () => {
    const hits = searchDodaacs(db, "hill afb", 5);
    expect(hits.every((a) => a.city === "HILL AFB")).toBe(true);
    expect(searchDodaacs(db, "hill afb", 50).map((a) => a.dodaac)).toContain("FB2029");
  });

  test("treats LIKE wildcards literally and needs two characters", () => {
    expect(searchDodaacs(db, "%%")).toEqual([]);
    expect(searchDodaacs(db, "F")).toEqual([]);
  });
});

test("formatAddress builds a shipper/consignee block", () => {
  expect(formatAddress(lookupDodaac(db, "FB4486")[0])).toBe(
    "FB4486 65 LRS LGRDDC\nCP 011 351 295 573 365\nLAJES FIELD BLDG T 605\nTERCEIRA ISLAND, 9760 998 PT"
  );
  expect(formatAddress(lookupDodaac(db, "FB2029")[0]).split("\n").pop()).toBe("HILL AFB, UT 84056");
});

test("the DoDAAC page looks a code up from the URL", async () => {
  window.location.hash = "#/dodaac?code=fb2029";
  render(<App />);
  expect(await screen.findByText("FB2029 OO ALC DDHU CNTRL RCV")).toBeInTheDocument();
  expect(screen.getAllByText(/HILL AFB/).length).toBeGreaterThan(0);
});

test("the declaration fills the consignee from a DoDAAC", async () => {
  window.location.hash = "#/declaration";
  render(<App />);
  const box = await screen.findByLabelText("Fill consignee from a DoDAAC");
  fireEvent.change(box, { target: { value: "FB4486" } });
  const [first] = await screen.findAllByRole("option", { name: /FB4486/ });
  expect(first).toHaveTextContent(/^FB4486\s*65 LRS LGRDDC/);
  fireEvent.mouseDown(first);
  await waitFor(() =>
    expect(screen.getByLabelText("Consignee (name and address)").value).toMatch(/^FB4486 65 LRS LGRDDC\n.*TERCEIRA ISLAND/s)
  );
});

describe("searchable DoDAAC dropdown", () => {
  const { within } = require("@testing-library/react");

  test("search is ranked in SQLite: a short prefix stays fast; most-used list for an empty box", () => {
    const t = Date.now();
    const fb = searchDodaacs(db, "FB", 50); // the dropdown lists up to 50
    expect(Date.now() - t).toBeLessThan(250);
    expect(fb.map((a) => a.dodaac)).toEqual([...fb.map((a) => a.dodaac)].sort());
    expect(fb.every((a) => a.dodaac.startsWith("FB"))).toBe(true);
    const top = popularDodaacs(db, 8);
    expect(top.length).toBeGreaterThan(3);
    expect(top.map((a) => a.records)).toEqual([...top.map((a) => a.records)].sort((x, y) => y - x));
    expect(top.every((a) => !a.placeholder)).toBe(true);
  });

  test("opens on focus with the most-used DoDAACs; narrows as you type; highlights; arrow + Enter picks; remembers it", async () => {
    window.location.hash = "#/dodaac";
    render(<App />);
    const box = await screen.findByRole("combobox", { name: "Look up a DoDAAC" });
    fireEvent.focus(box);
    const list = await screen.findByRole("listbox");
    expect(await within(list).findByText("Most used")).toBeInTheDocument();
    expect(within(list).getAllByRole("option").length).toBeGreaterThan(3);

    fireEvent.change(box, { target: { value: "65 lrs" } });
    await waitFor(() => expect(within(screen.getByRole("listbox")).getAllByRole("option")[0]).toHaveTextContent(/FB4486/));
    const marks = [...screen.getByRole("listbox").querySelectorAll("mark")].map((m) => m.textContent.toUpperCase());
    expect(marks).toEqual(expect.arrayContaining(["65", "LRS"])); // each typed word is highlighted

    fireEvent.keyDown(box, { key: "Enter" });
    expect(await screen.findByRole("heading", { name: "FB4486" })).toBeInTheDocument();

    // the next time it opens, FB4486 is under "Recently used"
    fireEvent.focus(box);
    const again = screen.getByRole("listbox");
    expect(within(again).getByText("Recently used")).toBeInTheDocument();
    expect(within(again).getAllByRole("option")[0]).toHaveTextContent(/FB4486/);
    expect(JSON.parse(localStorage.getItem("hazref.dodaac.recent"))[0].dodaac).toBe("FB4486");
  });

  test("the ▾ button opens and closes the list; Escape closes it", async () => {
    window.location.hash = "#/dodaac";
    render(<App />);
    const box = await screen.findByRole("combobox", { name: "Look up a DoDAAC" });
    fireEvent.mouseDown(screen.getByRole("button", { name: "Open the DoDAAC list" }));
    expect(box).toHaveAttribute("aria-expanded", "true");
    fireEvent.keyDown(box, { key: "Escape" });
    expect(box).toHaveAttribute("aria-expanded", "false");
  });
});

describe("home station (default shipper)", () => {
  const { cleanup, within } = require("@testing-library/react");
  const JBER = [61.25, -149.8];
  afterEach(() => {
    delete navigator.geolocation;
    sessionStorage.clear();
  });

  test("DoDAACs in a ZIP and near a point, nearest first; phones formatted", () => {
    expect(milesBetween([61.25, -149.8], [61.25, -149.8])).toBe(0);
    expect(Math.round(milesBetween([40.7128, -74.006], [34.0522, -118.2437]))).toBe(2446);
    expect(dodaacsInZip(db, "99506", 200).map((a) => a.dodaac)).toContain("FA5030");
    expect(dodaacsInZip(db, "99")).toEqual([]);
    const near = nearbyDodaacs(db, zipPoints, JBER, { limit: 200 });
    expect(near.map((a) => a.dodaac)).toContain("FA5030");
    expect(near.map((a) => a.miles)).toEqual([...near.map((a) => a.miles)].sort((x, y) => x - y));
    expect(near.every((a) => a.miles <= 75 && !a.placeholder)).toBe(true);
    expect(nearbyDodaacs(db, zipPoints, [0, -150])).toEqual([]); // open ocean
    expect(formatPhone("9075522131")).toBe("(907) 552-2131");
    expect(formatPhone("1-907-552-2131")).toBe("(907) 552-2131");
    expect(formatPhone("DSN 314 480")).toBe("DSN 314 480");
    // a placeholder number never wins over a real one
    expect(lookupDodaac(db, "FA5030")[0]).toMatchObject({ phone: "9075522131", apoe: "EDF" });
  });

  test("DSN: Alaska, Hawaii and Guam mirror the commercial number; elsewhere only a recorded DSN is used", () => {
    expect(dsnFor({ state: "AK", country: "US", phone: "9075522131" })).toBe("317-552-2131");
    expect(dsnFor({ state: "HI", country: "US", phone: "(808) 449-1234" })).toBe("315-449-1234");
    expect(dsnFor({ state: "GU", country: "US", phone: "6713661234" })).toBe("315-366-1234");
    expect(dsnFor({ state: "TX", country: "US", phone: "2819292590", dsn: "954 2531" })).toBe("312-954-2531");
    expect(dsnFor({ state: "TX", country: "US", phone: "2819292590" })).toBe("");
    expect(dsnFor({ state: "", country: "PT", overseas: true, phone: "011351295", dsn: "" })).toBe("");
    expect(dsnFor({ state: "", country: "DE", overseas: true, dsn: "314-480-1234" })).toBe("314-480-1234");
  });

  test("first visit asks for the duty ZIP; the DoDAAC picked becomes the default and fills the shipper", async () => {
    window.location.hash = "#/declaration";
    render(<App />);
    const dialog = await screen.findByRole("dialog", { name: "Set your home station" });
    expect(within(dialog).getByText(/Enter your duty ZIP/)).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText("Duty ZIP code"), { target: { value: "99506" } });
    // every DoDAAC in the ZIP is listed (JBER has dozens), and the list can be narrowed
    expect(await within(dialog).findByRole("heading", { name: /^In ZIP 99506 \(\d{2,}\)$/ })).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText("Narrow this list"), { target: { value: "773 LRS" } });
    expect(within(dialog).getByRole("heading", { name: /^In ZIP 99506 \(\d\)$/ })).toBeInTheDocument();
    fireEvent.click(await within(dialog).findByRole("button", { name: /^FA5030/ }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByLabelText("Shipper (name and address)").value).toMatch(/^FA5030 773 LRS LGRT\n.*JBER, AK 99506$/s);
    expect(screen.getByLabelText("Shipper phone number").value).toBe("(907) 552-2131");
    expect(screen.getByLabelText("Shipper DSN").value).toBe("317-552-2131");
    expect(screen.getByLabelText("Airport of departure").value).toBe("EDF");
    expect(screen.getByLabelText("Place").value).toBe("JBER, AK");
    expect(JSON.parse(localStorage.getItem("hazref.homeShipper"))).toMatchObject({ dodaac: "FA5030", departure: "EDF", place: "JBER, AK", shipperDsn: "317-552-2131" });

    // next visit: no question, and the default is shown with a way to change it
    cleanup();
    render(<App />);
    expect(await screen.findByText("FA5030 773 LRS LGRT")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    expect(screen.getByRole("dialog", { name: "Change your home station" })).toBeInTheDocument();
  });

  test("suggests DoDAACs near the user's location; Not now puts it off for this visit", async () => {
    navigator.geolocation = { getCurrentPosition: (ok) => ok({ coords: { latitude: JBER[0], longitude: JBER[1] } }) };
    window.location.hash = "#/declaration";
    render(<App />);
    const dialog = await screen.findByRole("dialog", { name: "Set your home station" });
    expect(await within(dialog).findByRole("heading", { name: /^Near your current location \(\d+\)$/ }, { timeout: 5000 })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: /^FA5030/ })).toHaveTextContent(/mi$/);

    fireEvent.click(within(dialog).getByRole("button", { name: "Not now" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("No default shipper set.")).toBeInTheDocument();
    cleanup();
    render(<App />);
    await screen.findByText("No default shipper set.");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

test("filling the shipper from a DoDAAC fills everything the DoDAAC gives", async () => {
  sessionStorage.setItem("hazref.homeShipper.skipped", "1");
  window.location.hash = "#/declaration";
  render(<App />);
  const box = await screen.findByLabelText("Fill shipper from a DoDAAC");
  fireEvent.change(box, { target: { value: "FA5030" } });
  const [first] = await screen.findAllByRole("option", { name: /FA5030/ });
  fireEvent.mouseDown(first);
  await waitFor(() => expect(screen.getByLabelText("Shipper (name and address)").value).toMatch(/^FA5030 773 LRS LGRT\n/));
  expect(screen.getByLabelText("Shipper phone number").value).toBe("(907) 552-2131");
  expect(screen.getByLabelText("Shipper DSN").value).toBe("317-552-2131");
  expect(screen.getByLabelText("Airport of departure").value).toBe("EDF");
  expect(screen.getByLabelText("Place").value).toBe("JBER, AK");
  sessionStorage.clear();
});
