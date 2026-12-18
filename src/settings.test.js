import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "./App";
import { qrMatrix, qrPath } from "./components/QrCode";
import { devicePlatform } from "./utils/install";
import { appLink, clearSaved, describeKey, loadSettings, saveSettings, savedData } from "./utils/settings";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140 Mobile Safari/537.36";
const realUA = navigator.userAgent;
const setUA = (ua) => Object.defineProperty(window.navigator, "userAgent", { value: ua, configurable: true });

beforeEach(() => {
  window.location.hash = "";
  localStorage.clear();
  document.documentElement.style.fontSize = "";
  setUA(realUA);
});

describe("QR code", () => {
  test("encodes the app link with the three finder squares in the corners", () => {
    const m = qrMatrix("https://michaelm9267.github.io/haz-spec-course/");
    expect(m.size).toBeGreaterThanOrEqual(21);
    expect((m.size - 17) % 4).toBe(0); // a real QR version size
    const finder = (r0, c0) => [0, 6].every((i) => [0, 1, 2, 3, 4, 5, 6].every((j) => m.dark(r0 + i, c0 + j) && m.dark(r0 + j, c0 + i)));
    expect(finder(0, 0)).toBe(true);
    expect(finder(0, m.size - 7)).toBe(true);
    expect(finder(m.size - 7, 0)).toBe(true);
  });

  test("the SVG path draws every dark module once", () => {
    const m = qrMatrix("HazRef");
    let dark = 0;
    for (let r = 0; r < m.size; r++) for (let c = 0; c < m.size; c++) if (m.dark(r, c)) dark++;
    const drawn = [...qrPath(m).matchAll(/h(\d+)/g)].reduce((n, x) => n + Number(x[1]), 0);
    expect(drawn).toBe(dark);
  });
});

describe("settings storage", () => {
  test("defaults, saving and text size", () => {
    expect(loadSettings()).toEqual({ textSize: "normal", installHint: true, accountPrompt: true });
    saveSettings({ textSize: "large" });
    expect(loadSettings().textSize).toBe("large");
    expect(document.documentElement.style.fontSize).toBe("112.5%");
    localStorage.setItem("hazref.settings", '{"textSize":"huge"}');
    expect(loadSettings().textSize).toBe("normal");
  });

  test("lists and clears only HazRef's saved data, drafts first", () => {
    localStorage.setItem("hazref.regulation", "cfr");
    localStorage.setItem("hazref.declaration.afman", "{}");
    localStorage.setItem("hazref.homeShipper", "{}");
    localStorage.setItem("someone-else", "keep");
    const list = savedData();
    expect(list.map((d) => d.key)).toEqual(["hazref.homeShipper", "hazref.declaration.afman", "hazref.regulation"]);
    expect(describeKey("hazref.declaration.afman").label).toBe("Shipper's Declaration draft (AFMAN 24-604)");
    clearSaved(["hazref.regulation"]);
    expect(localStorage.getItem("hazref.regulation")).toBeNull();
    clearSaved();
    expect(savedData()).toEqual([]);
    expect(localStorage.getItem("someone-else")).toBe("keep");
  });

  test("app link: the home page, or the page being viewed", () => {
    const loc = { origin: "https://x.github.io", pathname: "/haz-spec-course/", hash: "#/packaging" };
    expect(appLink("home", loc)).toBe("https://x.github.io/haz-spec-course/");
    expect(appLink("page", loc)).toBe("https://x.github.io/haz-spec-course/#/packaging");
    expect(appLink("page", { ...loc, hash: "#/" })).toBe("https://x.github.io/haz-spec-course/");
  });

  test("device detection", () => {
    expect(devicePlatform({ userAgent: IPHONE })).toBe("ios");
    expect(devicePlatform({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari", maxTouchPoints: 5 })).toBe("ios"); // iPad
    expect(devicePlatform({ userAgent: ANDROID })).toBe("android");
    expect(devicePlatform({ userAgent: "Mozilla/5.0 (Windows NT 10.0) Chrome/140" })).toBe("desktop");
  });
});

describe("share, install and settings in the app", () => {
  test("Share in the header opens a QR code and copies the link", async () => {
    const writeText = jest.fn().mockResolvedValue();
    Object.assign(navigator, { clipboard: { writeText } });
    window.location.hash = "#/packaging";
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Share HazRef" }));
    const dialog = screen.getByRole("dialog", { name: "Share HazRef" });
    expect(within(dialog).getByRole("img", { name: /QR code that opens/ })).toBeInTheDocument();
    // on a page other than home, the QR code can point at this page
    fireEvent.click(within(dialog).getByRole("radio", { name: "This page" }));
    expect(within(dialog).getByLabelText("Link").value).toMatch(/#\/packaging$/);
    fireEvent.click(within(dialog).getByRole("button", { name: "Copy link" }));
    expect(await within(dialog).findByText("Link copied.")).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/#\/packaging$/));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("on an iPhone, Add to Home Screen shows Safari's steps, and the reminder can be dismissed", () => {
    setUA(IPHONE);
    window.location.hash = "#/compatibility";
    render(<App />);
    const banner = screen.getByRole("region", { name: "Add to home screen" });
    fireEvent.click(within(banner).getByRole("button", { name: /Add to Home Screen/ }));
    const help = screen.getByRole("dialog", { name: "Add HazRef to your home screen" });
    expect(within(help).getByText("Add to Home Screen")).toBeInTheDocument();
    fireEvent.click(within(help).getByRole("button", { name: "Close" }));
    fireEvent.click(within(banner).getByRole("button", { name: "Not now" }));
    expect(screen.queryByRole("region", { name: "Add to home screen" })).not.toBeInTheDocument();
    expect(loadSettings().installHint).toBe(false);
  });

  test("where the browser offers it, the button shows the browser's install prompt", async () => {
    setUA(ANDROID);
    const prompt = jest.fn();
    const event = new Event("beforeinstallprompt");
    Object.assign(event, { prompt, userChoice: Promise.resolve({ outcome: "accepted" }) });
    act(() => window.dispatchEvent(event));
    window.location.hash = "#/settings";
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /Add to Home Screen/ }));
    await waitFor(() => expect(prompt).toHaveBeenCalled());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("Settings page: text size, default regulation and clearing saved data", () => {
    localStorage.setItem("hazref.dodaac.recent", '[{"dodaac":"FB4486"}]');
    window.location.hash = "#/settings";
    render(<App />);
    expect(screen.getByRole("heading", { name: "Settings", level: 1 })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: "Extra large" }));
    expect(document.documentElement.style.fontSize).toBe("125%");

    const regs = screen.getByRole("radiogroup", { name: "Default regulation" });
    fireEvent.click(within(regs).getByRole("radio", { name: "49 CFR" }));
    expect(localStorage.getItem("hazref.regulation")).toBe("cfr");

    window.confirm = jest.fn(() => true);
    fireEvent.click(screen.getByRole("button", { name: "Delete Recently picked DoDAACs" }));
    expect(window.confirm).toHaveBeenCalled();
    expect(localStorage.getItem("hazref.dodaac.recent")).toBeNull();
    expect(screen.queryByText("Recently picked DoDAACs")).not.toBeInTheDocument();
  });
});
