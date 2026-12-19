import { test } from "node:test";
import assert from "node:assert/strict";
import { Window } from "happy-dom";
import { config } from "../config.js";
test("OTP disables registration, session refresh is single-flight, logout clears local credentials", async () => {
  const win = new Window();
  globalThis.localStorage = win.localStorage;
  config.supabaseUrl = "https://test.invalid";
  config.anonKey = "public-test-key";
  config.apiFunction = "rapid-service";
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options, body: JSON.parse(options.body) });
    if (url.includes("/otp")) return Response.json({});
    if (url.includes("/verify"))
      return Response.json({
        access_token: "expired",
        refresh_token: "refresh",
        expires_at: 1,
      });
    if (url.includes("grant_type=refresh_token"))
      return Response.json({
        access_token: "fresh",
        refresh_token: "next",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
      });
    return Response.json({ ok: true });
  };
  const { requestCode, login, loggedIn, api, logout } =
    await import("../src/api.js");
  await requestCode("eugi@example.test");
  assert.equal(calls[0].body.create_user, false);
  await login("eugi@example.test", "123456");
  assert.ok(loggedIn());
  await Promise.all([api("state"), api("state")]);
  assert.equal(
    calls.filter((c) => c.url.includes("grant_type=refresh_token")).length,
    1,
  );
  assert.equal(
    calls.find((c) => c.url.includes("/functions/")).options.headers
      .Authorization,
    "Bearer fresh",
  );
  assert.equal(
    calls.find((c) => c.url.includes("/functions/")).url,
    "https://test.invalid/functions/v1/rapid-service",
  );
  delete config.apiFunction;
  await api("state");
  assert.equal(calls.at(-1).url, "https://test.invalid/functions/v1/api");
  await logout();
  assert.equal(loggedIn(), false);
  assert.equal(localStorage.getItem("eugi-session"), null);
  await assert.rejects(api("state"));
  await win.happyDOM.abort();
});
