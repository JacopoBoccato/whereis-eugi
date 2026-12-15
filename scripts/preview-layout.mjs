// Snapshot the actual demo DOM for visual review. Does not send or fetch anything.
import { Window } from "happy-dom";
import { readFile, writeFile } from "node:fs/promises";
const win = new Window({ url: "http://localhost:5173/?demo=1" });
win.document.write(
  await readFile(new URL("../index.html", import.meta.url), "utf8"),
);
for (const key of [
  "window",
  "document",
  "localStorage",
  "location",
  "FormData",
  "FileReader",
  "File",
  "Blob",
  "navigator",
])
  Object.defineProperty(globalThis, key, {
    value: key === "window" ? win : win[key],
    configurable: true,
  });
globalThis.fetch = async () => {
  throw Error("Network disabled for layout preview");
};
await import("../src/app.js");
for (const script of win.document.querySelectorAll("script")) script.remove();
const base = win.document.createElement("base");
base.href = "../";
win.document.head.prepend(base);
win.document.title = "Anteprima layout · Dove sei, Eugi?";
win.document.querySelector(".demo")?.remove();
await writeFile(
  new URL("../docs/layout-preview.html", import.meta.url),
  "<!doctype html>\n" + win.document.documentElement.outerHTML,
);
await win.happyDOM.abort();
console.log("Anteprima del layout reale: docs/layout-preview.html");
