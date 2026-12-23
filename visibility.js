// Runs inside the page: while picture-in-picture is open, the site is told the tab is still visible.
(() => {
  const on = () => document.documentElement?.dataset.reelpilotPip === "1";
  for (const [key, shown] of [["hidden", false], ["visibilityState", "visible"]]) {
    const real = Object.getOwnPropertyDescriptor(Document.prototype, key).get;
    Object.defineProperty(document, key, { configurable: true, get: () => on() ? shown : real.call(document) });
  }
  for (const type of ["visibilitychange", "blur", "pagehide"]) {
    addEventListener(type, e => { if (on() && type !== "pagehide") e.stopImmediatePropagation(); }, true);
  }
})();
