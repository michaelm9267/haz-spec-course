// Printing the Shipper's Declaration from a phone or tablet.
//
// Mobile browsers (Safari on iPhone/iPad in particular) lay a page out at the device width
// (about 390 CSS px) and print it from that layout, shrinking it to the paper: the phone
// layout rules stay in force and the 8.5 × 11 in form pages no longer line up with the
// sheets. Just before printing, the viewport is switched to the width of a letter page
// (8.5 in = 816 CSS px) so the form is laid out exactly as on a desktop; it's put back
// afterwards. This runs for the Print button and for the browser's own Share → Print
// (beforeprint / afterprint, or the print media query on older Safari).

export const PAGE_WIDTH_PX = 816;

const meta = () => document.querySelector('meta[name="viewport"]');

/** Lay the page out at letter width for printing. */
export function enterPrintLayout() {
  const m = meta();
  document.documentElement.classList.add("printing");
  if (!m || m.dataset.printSaved !== undefined) return;
  m.dataset.printSaved = m.getAttribute("content") || "";
  m.setAttribute("content", `width=${PAGE_WIDTH_PX}, initial-scale=1`);
}

/** Back to the normal (device-width) layout. */
export function exitPrintLayout() {
  const m = meta();
  document.documentElement.classList.remove("printing");
  if (!m || m.dataset.printSaved === undefined) return;
  m.setAttribute("content", m.dataset.printSaved);
  delete m.dataset.printSaved;
}

/** The Print button: switch the layout first, give the browser a moment to re-lay it out, then print. */
export function printLetter() {
  enterPrintLayout();
  setTimeout(() => {
    window.print();
    // most browsers return from print() when the dialog closes; afterprint also restores it
    setTimeout(exitPrintLayout, 500);
  }, 150);
}

/** Restore the layout around prints the page didn't start (Share → Print, Ctrl/Cmd+P). Returns a cleanup. */
export function watchPrinting() {
  window.addEventListener("beforeprint", enterPrintLayout);
  window.addEventListener("afterprint", exitPrintLayout);
  const mq = window.matchMedia?.("print");
  const onChange = (e) => (e.matches ? enterPrintLayout() : exitPrintLayout());
  mq?.addEventListener?.("change", onChange);
  return () => {
    window.removeEventListener("beforeprint", enterPrintLayout);
    window.removeEventListener("afterprint", exitPrintLayout);
    mq?.removeEventListener?.("change", onChange);
    exitPrintLayout();
  };
}
