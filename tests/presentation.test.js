import { test } from "node:test";
import assert from "node:assert/strict";
import { Window } from "happy-dom";
import { readFile } from "node:fs/promises";

test("presentation saves samples locally and sends a personal test only after explicit email verification", async () => {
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
    assert.equal(requests, 0);
    assert.ok(
      localStorage.getItem("eugi-session").includes("existing-private-session"),
    );
    const sentRequests = [];
    globalThis.fetch = async (url, options) => {
      requests++;
      const body = JSON.parse(options.body);
      sentRequests.push({ url, body });
      if (url.endsWith("/otp")) return Response.json({});
      if (url.endsWith("/verify"))
        return Response.json({
          access_token: "verified-self-token",
          refresh_token: "refresh-test",
          expires_at: Math.floor(Date.now() / 1000) + 3600,
        });
      if (url.includes("/functions/"))
        return Response.json({ ok: true, to: "owner@example.test" });
      throw Error("Unexpected request");
    };
    $("#test-email-address").value = "owner@example.test";
    $("#test-email-form").dispatchEvent(
      new win.Event("submit", { cancelable: true }),
    );
    for (let i = 0; i < 100 && $("#test-email-code-step").hidden; i++)
      await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal($("#test-email-code-step").hidden, false);
    $("#test-email-code").value = "123456";
    $("#test-email-form").dispatchEvent(
      new win.Event("submit", { cancelable: true }),
    );
    for (let i = 0; i < 100 && $("#test-email-form"); i++)
      await new Promise((resolve) => setTimeout(resolve, 10));
    assert.ok($("#review").textContent.includes("owner@example.test"));
    assert.equal(sentRequests[0].body.create_user, false);
    const send = sentRequests.find((r) => r.body.action === "test_email");
    assert.equal(send.body.answers.place, "Esempio per la presentazione");
    assert.equal(send.body.image, saved.submissions[0].photos[0].path);
    assert.equal(send.body.to, undefined);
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
      localStorage.getItem("eugi-session").includes("verified-self-token"),
    );
    assert.equal(requests, 3);
  } finally {
    await win.happyDOM.abort();
  }
});
