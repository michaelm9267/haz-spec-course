// The account screens in Settings and My declarations on the Shipper's Dec page, with the real
// account service handler (accounts-worker/) answering on an in-memory database.
import fs from "fs";
import path from "path";
import { cleanup as cleanupAll, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { SCHEMA, handle } from "../accounts-worker/src/handler";
import { AccountProvider } from "./utils/account";
import { RegulationProvider } from "./regulations/RegulationContext";
import Settings from "./components/Settings";
import ShippersDeclaration from "./components/ShippersDeclaration";
import { AccountPrompt } from "./components/AccountPanel";
import { loadSettings } from "./utils/settings";

const BASE = "https://accounts.example";
let db;
let realFetch;

beforeAll(async () => {
  const SQL = await require("sql.js")({ wasmBinary: fs.readFileSync(path.join(__dirname, "..", "node_modules/sql.js/dist/sql-wasm.wasm")) });
  db = new SQL.Database();
  SCHEMA.forEach((s) => db.run(s));
  realFetch = global.fetch;
  const exec = async (sql, args = []) => {
    const st = db.prepare(sql);
    st.bind(args);
    const rows = [];
    while (st.step()) rows.push(st.getAsObject());
    st.free();
    return rows;
  };
  global.fetch = async (url, init = {}) => {
    if (!String(url).startsWith(BASE)) return realFetch(url, init);
    const out = await handle(
      { method: init.method || "GET", url, authorization: init.headers?.Authorization, ip: "198.51.100.7", body: init.body ? JSON.parse(init.body) : null },
      exec,
      { PEPPER: "ui-test-pepper-0123456789" }
    );
    return { ok: out.status < 400, status: out.status, json: async () => out.body };
  };
});
afterAll(() => {
  global.fetch = realFetch;
});
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.confirm = jest.fn(() => true);
});

const renderAt = (url, element) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <AccountProvider base={BASE}>
        <RegulationProvider>
          <Routes>
            <Route path="*" element={element} />
          </Routes>
        </RegulationProvider>
      </AccountProvider>
    </MemoryRouter>
  );

const type = (label, value, scope) => fireEvent.change((scope ? within(scope) : screen).getByLabelText(label), { target: { value } });

test("create an account, keep the recovery code, sync, sign out and back in", async () => {
  localStorage.setItem("hazref.homeShipper", JSON.stringify({ shipper: "65 LRS" }));
  renderAt("/settings", <Settings />);
  const card = screen.getByRole("region", { name: /Account/ });
  expect(within(card).getByText(/Don't enter classified information/)).toBeInTheDocument();
  fireEvent.click(within(card).getByRole("button", { name: "Create account" }));

  let dialog = screen.getByRole("dialog", { name: "Create an account" });
  type("Username", "SrA.Smith", dialog);
  type("Password", "short", dialog);
  type("Confirm password", "short", dialog);
  const submit = within(dialog).getByRole("button", { name: "Create account" });
  expect(submit).toBeDisabled(); // until the no-reset warning is acknowledged
  fireEvent.click(within(dialog).getByRole("checkbox"));
  fireEvent.click(submit);
  expect(await within(dialog).findByRole("alert")).toHaveTextContent("at least 10 characters");

  type("Password", "four random words here", dialog);
  type("Confirm password", "four random words here", dialog);
  fireEvent.click(submit);
  dialog = await screen.findByRole("dialog", { name: "Your recovery code" }, { timeout: 10000 });
  expect(within(dialog).getByLabelText("Recovery code").textContent).toMatch(/^([0-9A-Z]{4}-){7}[0-9A-Z]{4}$/);
  const done = within(dialog).getByRole("button", { name: "Done" });
  expect(done).toBeDisabled();
  fireEvent.click(within(dialog).getByRole("checkbox"));
  fireEvent.click(done);

  expect(within(card).getByText("sra.smith")).toBeInTheDocument();
  expect(await within(card).findByText(/Synced just now/, {}, { timeout: 10000 })).toBeInTheDocument();
  expect(db.exec("SELECT COUNT(*) FROM items")[0].values[0][0]).toBe(1); // the home station, encrypted

  // sign out, removing this device's copy (shared computer)
  fireEvent.click(within(card).getByRole("button", { name: "Sign out" }));
  dialog = screen.getByRole("dialog", { name: "Sign out" });
  fireEvent.click(within(dialog).getByRole("checkbox"));
  fireEvent.click(within(dialog).getByRole("button", { name: "Sign out" }));
  expect(await within(card).findByRole("button", { name: "Sign in" })).toBeInTheDocument();
  expect(localStorage.getItem("hazref.homeShipper")).toBeNull();

  // a wrong password, then the right one brings the data back
  fireEvent.click(within(card).getByRole("button", { name: "Sign in" }));
  dialog = screen.getByRole("dialog", { name: "Sign in" });
  type("Username", "sra.smith", dialog);
  type("Password", "not my password", dialog);
  fireEvent.click(within(dialog).getByRole("button", { name: "Sign in" }));
  expect(await within(dialog).findByRole("alert", {}, { timeout: 10000 })).toHaveTextContent("Wrong username or password.");
  type("Password", "four random words here", dialog);
  fireEvent.click(within(dialog).getByRole("button", { name: "Sign in" }));
  await waitFor(() => expect(localStorage.getItem("hazref.homeShipper")).toBe(JSON.stringify({ shipper: "65 LRS" })), { timeout: 10000 });
}, 30000);

test("My declarations: save the form by name and open a saved one", async () => {
  localStorage.setItem("hazref.homeShipper", JSON.stringify({ shipper: "65 LRS" })); // no home station prompt
  localStorage.setItem("hazref.declaration.afman", JSON.stringify({ lines: [], consignee: "1 SOW HURLBURT FIELD" }));
  localStorage.setItem(
    "hazref.saved.decl.x1",
    JSON.stringify({ id: "x1", name: "Monthly battery turn-in", reg: "afman", savedAt: Date.now() - 60000, decl: { lines: [], consignee: "DLA DISPOSITION" } })
  );
  renderAt("/declaration", <ShippersDeclaration />);
  fireEvent.click(await screen.findByRole("button", { name: /My declarations/ }, { timeout: 10000 }));
  const dialog = screen.getByRole("dialog", { name: "My declarations" });
  expect(within(dialog).getByText("Monthly battery turn-in")).toBeInTheDocument();
  expect(within(dialog).getByText(/Sign in/)).toBeInTheDocument(); // accounts are on, signed out

  // the name starts as the consignee; saving adds it to the list
  expect(within(dialog).getByLabelText(/Save this AFMAN 24-604 form as/).value).toBe("1 SOW HURLBURT FIELD");
  type(/Save this AFMAN 24-604 form as/, "Hurlburt resupply", dialog);
  fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
  expect(within(dialog).getByText("Hurlburt resupply")).toBeInTheDocument();

  fireEvent.click(within(dialog).getByRole("button", { name: "Open Monthly battery turn-in" }));
  expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining("replaces your current AFMAN 24-604 draft"));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByText(/Opened “Monthly battery turn-in”/)).toBeInTheDocument();
  await waitFor(() => expect(JSON.parse(localStorage.getItem("hazref.declaration.afman")).consignee).toBe("DLA DISPOSITION"));
}, 30000);

describe("the account invitation when the site opens", () => {
  test("shows the benefits; Don't show this again sticks", async () => {
    const view = renderAt("/afman", <AccountPrompt delay={0} />);
    const dialog = await screen.findByRole("dialog", { name: "Keep your work with a free account" });
    expect(within(dialog).getByText("Your declarations on every device")).toBeInTheDocument();
    expect(within(dialog).getByText("Private by design")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Don't show this again" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(loadSettings().accountPrompt).toBe(false);
    view.unmount();

    sessionStorage.clear(); // even on a new visit
    renderAt("/afman", <AccountPrompt delay={0} />);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("Not now waits for the next visit; Create account opens sign-up", async () => {
    const view = renderAt("/afman", <AccountPrompt delay={0} />);
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Not now" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(loadSettings().accountPrompt).toBe(true);
    view.unmount();

    renderAt("/afman", <AccountPrompt delay={0} />); // same visit: stays closed
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    cleanupAll();

    sessionStorage.clear(); // next visit
    renderAt("/afman", <AccountPrompt delay={0} />);
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Create account" }));
    expect(screen.getByRole("dialog", { name: "Create an account" })).toBeInTheDocument();
  });

  test("never shown on the Settings page, or when accounts are off", async () => {
    renderAt("/settings", <AccountPrompt delay={0} />);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole("dialog", { name: /free account/ })).not.toBeInTheDocument();
    cleanupAll();
    render(
      <MemoryRouter>
        <AccountProvider base="">
          <AccountPrompt delay={0} />
        </AccountProvider>
      </MemoryRouter>
    );
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
