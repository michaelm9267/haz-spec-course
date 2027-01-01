// The account screens in Settings and My declarations on the Shipper's Dec page, with the real
// account service handler (accounts-worker/) answering on an in-memory database.
import fs from "fs";
import path from "path";
import { cleanup as cleanupAll, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { SCHEMA, handle } from "../accounts-worker/src/handler";
import { AccountProvider, SESSION_KEY, createAccount, signIn } from "./utils/account";
import SharedLibrary from "./components/SharedLibrary";
import HelpDialog from "./components/HelpDialog";
import Admin from "./components/Admin";
import { Forum, ForumPost } from "./components/Forum";
import { RegulationProvider } from "./regulations/RegulationContext";
import Settings from "./components/Settings";
import ShippersDeclaration from "./components/ShippersDeclaration";
import { AccountMenu, AccountPrompt } from "./components/AccountPanel";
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
      { PEPPER: "ui-test-pepper-0123456789", ADMIN_USERNAMES: "the.boss" }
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
  renderAt(
    "/settings",
    <>
      <AccountMenu />
      <Settings />
    </>
  );
  expect(screen.queryByRole("button", { name: /Signed in as/ })).not.toBeInTheDocument();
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
  // Show / Hide lets people check what they typed
  const pw = within(dialog).getByLabelText("Password");
  expect(pw).toHaveAttribute("type", "password");
  fireEvent.click(within(dialog).getByRole("button", { name: "Show password" }));
  expect(pw).toHaveAttribute("type", "text");
  expect(within(dialog).getByLabelText("Confirm password")).toHaveAttribute("type", "password"); // each box on its own
  fireEvent.click(within(dialog).getByRole("button", { name: "Hide password" }));
  expect(pw).toHaveAttribute("type", "password");
  fireEvent.click(submit);
  dialog = await screen.findByRole("dialog", { name: "Your recovery code" }, { timeout: 10000 });
  expect(within(dialog).getByLabelText("Recovery code").textContent).toMatch(/^([0-9A-Z]{4}-){7}[0-9A-Z]{4}$/);
  const done = within(dialog).getByRole("button", { name: "Done" });
  expect(done).toBeDisabled();
  fireEvent.click(within(dialog).getByRole("checkbox"));
  fireEvent.click(done);

  expect(within(card).getByText("sra.smith")).toBeInTheDocument();
  expect(await within(card).findByText(/Synced just now/, {}, { timeout: 10000 })).toBeInTheDocument();
  // the header shows who's signed in; its menu has the sync status and account links
  const chip = screen.getByRole("button", { name: /Signed in as sra\.smith/ });
  expect(chip).toHaveTextContent("S");
  fireEvent.click(chip);
  const menu = screen.getByRole("menu", { name: "Account" });
  expect(within(menu).getByText(/Synced just now/)).toBeInTheDocument();
  expect(within(menu).getByRole("menuitem", { name: "Account settings" })).toHaveAttribute("href", "/settings");
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  expect(db.exec("SELECT COUNT(*) FROM items")[0].values[0][0]).toBe(1); // the home station, encrypted

  // sign out, removing this device's copy (shared computer)
  fireEvent.click(within(card).getByRole("button", { name: "Sign out" }));
  dialog = screen.getByRole("dialog", { name: "Sign out" });
  fireEvent.click(within(dialog).getByRole("checkbox"));
  fireEvent.click(within(dialog).getByRole("button", { name: "Sign out" }));
  expect(await within(card).findByRole("button", { name: "Sign in" })).toBeInTheDocument();
  expect(localStorage.getItem("hazref.homeShipper")).toBeNull();
  expect(screen.queryByRole("button", { name: /Signed in as/ })).not.toBeInTheDocument();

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

/** Signs in as a new account on this "device". */
const signedInAs = async (username) => {
  const o = { base: BASE, iterations: 100000 };
  const session = await createAccount(username, "correct horse battery", o).then(
    (r) => r.session,
    () => signIn(username, "correct horse battery", o) // already made by an earlier test
  );
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
};

const renderApp = (url) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <AccountProvider base={BASE}>
        <RegulationProvider>
          <Routes>
            <Route path="/declaration" element={<ShippersDeclaration />} />
            <Route path="/shared" element={<SharedLibrary />} />
            <Route path="/admin" element={<Admin />} />
          </Routes>
        </RegulationProvider>
      </AccountProvider>
    </MemoryRouter>
  );

test("share a saved declaration; another user finds it and opens it in their form", async () => {
  await signedInAs("share.one");
  localStorage.setItem("hazref.homeShipper", JSON.stringify({ shipper: "65 LRS" }));
  localStorage.setItem(
    "hazref.saved.decl.x1",
    JSON.stringify({ id: "x1", name: "Monthly battery turn-in", reg: "afman", savedAt: Date.now(), decl: { lines: [], consignee: "DLA DISPOSITION", signatory: "SSgt Snuffy" } })
  );
  renderApp("/declaration");
  fireEvent.click(await screen.findByRole("button", { name: /My declarations/ }, { timeout: 10000 }));
  const dialog = screen.getByRole("dialog", { name: "My declarations" });
  fireEvent.click(await within(dialog).findByRole("button", { name: "Share Monthly battery turn-in" }));
  expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining("Your account is private"));
  expect(await within(dialog).findByRole("button", { name: "Stop sharing Monthly battery turn-in" }, { timeout: 10000 })).toHaveAttribute("aria-pressed", "true");
  cleanupAll();

  // someone else, on their own device
  localStorage.clear();
  await signedInAs("share.two");
  localStorage.setItem("hazref.homeShipper", JSON.stringify({ shipper: "4 LRS" }));
  renderApp("/shared");
  expect(await screen.findByText("Monthly battery turn-in", {}, { timeout: 10000 })).toBeInTheDocument();
  expect(screen.getByText(/by share\.one/)).toBeInTheDocument();
  expect(screen.getByText(/Your account is/)).toHaveTextContent("private");
  type("Search", "nothing like it");
  expect(await screen.findByText("Nothing shared matches that.")).toBeInTheDocument();
  type("Search", "dla");
  fireEvent.click(await screen.findByRole("button", { name: "Open Monthly battery turn-in in the form" }));
  expect(await screen.findByText(/Opened “Monthly battery turn-in \(from share\.one\)”/, {}, { timeout: 10000 })).toBeInTheDocument();
  await waitFor(() => expect(JSON.parse(localStorage.getItem("hazref.declaration.afman")).consignee).toBe("DLA DISPOSITION"));
  expect(JSON.parse(localStorage.getItem("hazref.declaration.afman")).signatory).toBe(""); // the sharer's name didn't come along
}, 30000);

test("Help: ask a question; the admin answers it; the reply shows in Help", async () => {
  // not signed in, with a contact
  let view = renderAt("/afman", <HelpDialog onClose={() => {}} />);
  type("Your question", "Where is the DoDAAC lookup?");
  type(/How to reach you/, "asker@example.test");
  fireEvent.click(screen.getByRole("button", { name: "Send question" }));
  expect(await screen.findByText(/your question was sent/)).toBeInTheDocument();
  expect(screen.getByText(/You'll get a reply at the contact you gave/)).toBeInTheDocument();
  view.unmount();

  // signed in
  await signedInAs("curious.user");
  const curious = JSON.parse(localStorage.getItem(SESSION_KEY));
  view = renderAt("/afman", <HelpDialog onClose={() => {}} />);
  type("Your question", "Can I share a declaration?");
  fireEvent.click(screen.getByRole("button", { name: "Send question" }));
  expect(await screen.findByText(/The reply will appear here/)).toBeInTheDocument();
  expect(await screen.findByText("No reply yet", { exact: false })).toBeInTheDocument();
  view.unmount();

  // other users can't open Admin
  renderApp("/admin");
  expect(await screen.findByText("This page is for the HazRef admin.", {}, { timeout: 10000 })).toBeInTheDocument();
  cleanupAll();

  localStorage.clear();
  await signedInAs("the.boss");
  renderApp("/admin");
  expect(await screen.findByText("Can I share a declaration?", {}, { timeout: 10000 })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "asker@example.test" })).toHaveAttribute("href", expect.stringContaining("mailto:asker@example.test"));
  expect(screen.getByRole("tab", { name: /Questions/ })).toHaveTextContent("Questions2"); // open-question count
  type(/Reply \(curious\.user/, "Yes: Share in My declarations.");
  fireEvent.click(screen.getByRole("button", { name: "Send reply" }));
  await waitFor(() => expect(screen.queryByText("Can I share a declaration?")).not.toBeInTheDocument()); // answered: off the Open list
  fireEvent.click(screen.getByRole("tab", { name: "Accounts" }));
  expect(await screen.findByRole("cell", { name: "curious.user" })).toBeInTheDocument();
  cleanupAll();

  // the asker sees the reply next time they open Help
  localStorage.clear();
  localStorage.setItem(SESSION_KEY, JSON.stringify(curious));
  renderAt("/afman", <HelpDialog onClose={() => {}} />);
  expect(await screen.findByText("Yes: Share in My declarations.", {}, { timeout: 10000 })).toBeInTheDocument();
}, 40000);

test("Forum: read signed out, ask anonymously, the admin's answer is marked Admin; Help finds it", async () => {
  await signedInAs("forum.asker");
  const asker = localStorage.getItem(SESSION_KEY);
  const routes = (url) =>
    render(
      <MemoryRouter initialEntries={[url]}>
        <AccountProvider base={BASE}>
          <Routes>
            <Route path="/forum" element={<Forum />} />
            <Route path="/forum/:id" element={<ForumPost />} />
          </Routes>
        </AccountProvider>
      </MemoryRouter>
    );
  routes("/forum");
  fireEvent.click(await screen.findByRole("button", { name: "Ask a question" }));
  type("Question", "Hazmat placards on a pallet?");
  type("Details", "Do I need labels on every side?");
  fireEvent.click(screen.getByRole("checkbox", { name: /Post anonymously/ }));
  fireEvent.click(screen.getByRole("button", { name: "Post question" }));
  expect(await screen.findByRole("heading", { name: "Hazmat placards on a pallet?" }, { timeout: 10000 })).toBeInTheDocument();
  expect(screen.getByText(/^Anonymous/)).toBeInTheDocument();
  cleanupAll();

  localStorage.clear();
  await signedInAs("the.boss");
  routes("/forum");
  fireEvent.click(await screen.findByRole("link", { name: "Hazmat placards on a pallet?" }, { timeout: 10000 }));
  expect(await screen.findByText("Posted as", { exact: false })).toBeInTheDocument();
  type("Your answer", "Labels on two opposite sides.");
  fireEvent.click(screen.getByRole("button", { name: "Post answer" }));
  const answer = await screen.findByRole("listitem", {}, { timeout: 10000 });
  expect(answer).toHaveTextContent("Labels on two opposite sides.");
  expect(within(answer).getByText("Admin")).toBeInTheDocument();
  cleanupAll();

  // signed out: readable, with a way to sign in to answer
  localStorage.clear();
  routes("/forum");
  fireEvent.click(screen.getByRole("button", { name: "Answered by admin" }));
  fireEvent.click(await screen.findByRole("link", { name: "Hazmat placards on a pallet?" }, { timeout: 10000 }));
  expect(await screen.findByText("Labels on two opposite sides.")).toBeInTheDocument();
  expect(screen.getByText(/Sign in to answer/)).toBeInTheDocument();
  cleanupAll();

  // Help searches answered questions before the private form
  localStorage.setItem(SESSION_KEY, asker);
  renderAt("/afman", <HelpDialog onClose={() => {}} />);
  type("Search answered questions first", "pallet");
  expect(await screen.findByRole("link", { name: "Hazmat placards on a pallet?" })).toHaveAttribute("href", expect.stringMatching(/\/forum\/\d+$/));
}, 40000);
