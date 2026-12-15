import { test } from "node:test";
import assert from "node:assert/strict";
import { Window } from "happy-dom";
import { shareMessage, copyMessage } from "../src/delivery.js";
test("delivery shares text plus photo, respects cancellation and falls back to WhatsApp text link", async () => {
  const win = new Window();
  globalThis.document = win.document;
  let shared, clicked;
  Object.defineProperty(globalThis, "navigator", {
    value: {
      canShare: () => true,
      share: async (data) => (shared = data),
      clipboard: { writeText: async (text) => (shared = text) },
    },
    configurable: true,
  });
  assert.equal(await shareMessage("original", { name: "foto.jpg" }), "shared");
  assert.equal(shared.text, "original");
  assert.equal(shared.files.length, 1);
  await copyMessage("parole originali");
  assert.equal(shared, "parole originali");
  navigator.share = async () => {
    const e = Error();
    e.name = "AbortError";
    throw e;
  };
  assert.equal(await shareMessage("original", {}), "cancelled");
  navigator.canShare = () => false;
  win.HTMLAnchorElement.prototype.click = function () {
    clicked = this.href;
  };
  assert.equal(await shareMessage("Ciao & foto", {}), "text-only");
  assert.equal(clicked, "https://wa.me/?text=Ciao%20%26%20foto");
  await win.happyDOM.abort();
});
