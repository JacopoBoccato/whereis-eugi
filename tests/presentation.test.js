import { test } from "node:test";
import assert from "node:assert/strict";
import { Window } from "happy-dom";
import { readFile } from "node:fs/promises";

test("presentation saves a sample photo and answers, resets separately, and never contacts the backend", async () => {
  const win = new Window({ url: "https://example.test/?demo=1&present=1" });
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
  localStorage.setItem("eugi-demo", "unrelated-demo-state");
  localStorage.setItem(
    "eugi-session",
    JSON.stringify({ access_token: "existing-private-session" }),
  );
  let requests = 0;
  globalThis.fetch = async () => {
    requests++;
    throw Error("No network in presentation");
  };
  URL.createObjectURL = () => "blob:sample-photo";
  URL.revokeObjectURL = () => {};
  globalThis.createImageBitmap = async () => ({
    width: 1400,
    height: 900,
    close() {},
  });
  const create = win.document.createElement.bind(win.document);
  win.document.createElement = (name, ...args) =>
    name === "canvas"
      ? {
          getContext: () => ({ fillRect() {}, drawImage() {} }),
          toBlob: (callback) =>
            callback(
              new win.Blob([new Uint8Array([255, 216, 255, 1])], {
                type: "image/jpeg",
              }),
            ),
        }
      : create(name, ...args);
  try {
    await import("../src/app.js");
    const $ = (value) => document.querySelector(value);
    assert.ok($("#questionnaire"));
    assert.ok(!$("#questionnaire fieldset").disabled);
    assert.equal($("#demo-role"), null);
    assert.equal($("#demo-date"), null);
    assert.ok($(".presentation-demo").textContent.includes("ANTEPRIMA"));
    assert.ok(
      !document.body.textContent.includes("La rotazione comprende i 9 amici"),
    );
    $('[data-rating][data-value="7"]').click();
    for (const id of [
      "place",
      "activities",
      "best",
      "next",
      "group",
      "weekly_question",
      "special_message",
    ])
      $("#q-" + id).value = "Esempio per la presentazione";
    $("#q-partners_count").value = "0";
    await $("#photo-file").onchange({
      target: {
        files: [new win.File(["sample"], "sample.png", { type: "image/png" })],
      },
    });
    $("#questionnaire").dispatchEvent(
      new win.Event("submit", { cancelable: true }),
    );
    for (
      let i = 0;
      i < 100 && !localStorage.getItem("eugi-presentation-v1");
      i++
    )
      await new Promise((resolve) => setTimeout(resolve, 10));
    const saved = JSON.parse(localStorage.getItem("eugi-presentation-v1"));
    assert.equal(saved.submissions.length, 1);
    assert.ok(
      saved.submissions[0].photos[0].path.startsWith("data:image/jpeg;base64,"),
    );
    assert.ok($(".preview-photo").src.startsWith("data:image/jpeg;base64,"));
    assert.ok(document.body.textContent.includes("Completata"));
    location.hash = "history";
    win.dispatchEvent(new win.Event("hashchange"));
    assert.equal($(".finale-locked"), null);
    assert.ok($("#questionnaire"));
    assert.equal($('a[href="#history"]'), null);
    assert.ok(
      !document.body.textContent.toLowerCase().includes("edizione speciale"),
    );
    assert.ok(!document.body.textContent.includes("La sorpresa si aspetta"));
    assert.ok(!document.body.textContent.includes("prompt dell’organizzatore"));
    await $("#reset-demo").onclick();
    assert.equal(location.hash, "#home");
    assert.ok($("#questionnaire"));
    assert.equal($(".preview-photo"), null);
    assert.equal(localStorage.getItem("eugi-presentation-v1"), null);
    assert.equal(localStorage.getItem("eugi-demo"), "unrelated-demo-state");
    assert.ok(
      localStorage.getItem("eugi-session").includes("existing-private-session"),
    );
    assert.equal(requests, 0);
  } finally {
    await win.happyDOM.abort();
  }
});
