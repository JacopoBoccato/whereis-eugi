import { test } from "node:test";
import assert from "node:assert/strict";
import { Window } from "happy-dom";
import { readFile } from "node:fs/promises";
test("participant saves privately, sees no final-edition page, and can use demo admin tools", async () => {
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
  let network = 0;
  globalThis.fetch = async () => {
    network++;
    throw Error("Network forbidden in demo");
  };
  URL.createObjectURL = () => "blob:demo-photo";
  URL.revokeObjectURL = () => {};
  globalThis.createImageBitmap = async () => ({
    width: 2000,
    height: 1000,
    close() {},
  });
  const originalCreate = win.document.createElement.bind(win.document);
  win.document.createElement = (name, ...args) => {
    if (name === "canvas")
      return {
        getContext: () => ({ fillRect() {}, drawImage() {} }),
        toBlob: (cb) =>
          cb(
            new win.Blob([new Uint8Array([255, 216, 255, 1, 2, 3])], {
              type: "image/jpeg",
            }),
          ),
      };
    return originalCreate(name, ...args);
  };
  await import("../src/app.js");
  const $ = (s) => win.document.querySelector(s);
  assert.ok($("#questionnaire"));
  assert.equal($(".weekly-wisdom"), null);
  assert.ok(
    !win.document.body.textContent.includes(
      "Le tue parole, così come le scrivi.",
    ),
  );
  assert.ok(
    !win.document.body.textContent.includes(
      "Nessuna modifica, solo un po’ di te.",
    ),
  );
  assert.equal(win.document.querySelectorAll("[data-rating]").length, 10);
  $('[data-rating][data-value="8"]').click();
  for (const id of [
    "place",
    "activities",
    "best",
    "next",
    "group",
    "weekly_question",
    "special_message",
  ])
    $("#q-" + id).value =
      id === "place" ? "<script>alert(1)</script>" : "Risposta originale";
  $("#q-partners_count").value = "0";
  assert.equal($("#q-available"), null);
  assert.ok($("#q-group").required);
  assert.ok($(".weekly-feature"));
  assert.ok($(".special-letter"));
  await $("#photo-file").onchange({
    target: {
      files: [new win.File(["fake image"], "photo.png", { type: "image/png" })],
    },
  });
  assert.ok($(".preview-photo"));
  $("#questionnaire").dispatchEvent(
    new win.Event("submit", { cancelable: true }),
  );
  for (
    let i = 0;
    i < 100 &&
    !JSON.parse(localStorage.getItem("eugi-demo") || "null")?.submissions
      .length;
    i++
  )
    await new Promise((r) => setTimeout(r, 10));
  assert.equal($("#review script"), null);
  assert.ok(win.document.body.textContent.includes("Completata"));
  assert.equal(
    JSON.parse(localStorage.getItem("eugi-demo")).submissions.length,
    1,
  );
  location.hash = "quotes";
  win.dispatchEvent(new win.Event("hashchange"));
  assert.equal(win.document.querySelectorAll(".wisdom-entry").length, 0);
  assert.equal($(".weekly-wisdom"), null);
  assert.ok($("#questionnaire"));
  location.hash = "history";
  win.dispatchEvent(new win.Event("hashchange"));
  assert.equal(win.document.querySelectorAll(".gallery article").length, 0);
  assert.equal($(".finale-locked"), null);
  assert.ok($("#questionnaire"));
  assert.equal($('a[href="#history"]'), null);
  assert.equal($("#recap-panel"), null);
  $("#demo-role").value = "admin";
  $("#demo-role").onchange({ target: $("#demo-role") });
  assert.equal($("#manual-recap"), null);
  assert.equal($("#open-recap"), null);
  assert.equal(win.document.querySelectorAll(".rotation-grid>div").length, 9);
  await $("#manual-reminder").onclick({ target: $("#manual-reminder") });
  await $("#manual-reminder").onclick({ target: $("#manual-reminder") });
  assert.equal(
    JSON.parse(localStorage.getItem("eugi-demo")).notifications.length,
    1,
  );
  assert.equal(network, 0);
  await win.happyDOM.abort();
});
