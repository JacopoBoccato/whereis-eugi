import { test } from "node:test";
import assert from "node:assert/strict";
import {
  defaults,
  questions,
  weekAt,
  romeParts,
  romeInstant,
  validate,
  recap,
  csv,
  zip,
} from "../src/core.js";
import {
  due,
  message,
  validateSettings,
} from "../supabase/functions/_shared/logic.js";
test("52-week boundaries use Rome calendar, not UTC", () => {
  assert.equal(weekAt(new Date("2027-01-03T22:59:59Z")), 0);
  assert.equal(weekAt(new Date("2027-01-03T23:00:00Z")), 1);
  assert.equal(weekAt(new Date("2027-01-10T23:00:00Z")), 2);
  assert.equal(weekAt(new Date("2028-01-02T18:00:00Z")), 52);
  assert.equal(weekAt(new Date("2028-01-02T23:00:00Z")), 53);
});
test("Rome daylight saving and autumn fallback", () => {
  assert.equal(romeParts(new Date("2027-03-28T18:00:00Z")).hour, "20");
  assert.equal(romeParts(new Date("2027-10-31T19:00:00Z")).hour, "20");
});
test("validation handles required, range, choices, dates, booleans and long answers", () => {
  assert.throws(() => validate(questions, {}));
  const a = Object.fromEntries(
    questions.map((q) => [
      q.id,
      q.type === "rating" ? 7 : q.type === "number" ? 0 : "test",
    ]),
  );
  assert.ok(validate(questions, a));
  assert.throws(() => validate(questions, { ...a, mood: 11 }));
  assert.throws(() => validate(questions, { ...a, partners_count: -1 }));
  assert.throws(() => validate(questions, { ...a, partners_count: 1.5 }));
  assert.throws(() => validate(questions, { ...a, group: "" }));
  assert.throws(() =>
    validate(
      [{ id: "x", label: "X", type: "choice", options: ["a"], required: true }],
      { x: "b" },
    ),
  );
  assert.throws(() =>
    validate([{ id: "x", label: "X", type: "yesno" }], { x: "yes" }),
  );
  assert.throws(() =>
    validate([{ id: "x", label: "X", type: "date" }], { x: "tomorrow" }),
  );
  assert.throws(() => validate(questions, { ...a, place: "x".repeat(6001) }));
});
test("recap formatting preserves answers while Buddha thoughts remain server-only", () => {
  const q = [{ id: "a", label: "Dove?" }],
    a = { a: "Torino\nSenza modifiche 🏡" };
  assert.ok(message(2, q, a).startsWith(recap(2, q, a)));
  assert.ok(!recap(2, q, a).includes("Il pensiero della settimana"));
  assert.ok(recap(2, q, a).includes(a.a));
});
test("scheduler catches up and does not send late reminders after close", () => {
  const w = {
    invite_at: "2027-01-08T10:00:00Z",
    reminder_at: "2027-01-09T10:00:00Z",
    closes_at: "2027-01-10T19:00:00Z",
  };
  assert.deepEqual(due(w, false, "2027-01-08T09:59:59Z"), []);
  assert.deepEqual(due(w, false, w.invite_at), ["invite"]);
  assert.deepEqual(due(w, true, w.reminder_at), ["invite"]);
  assert.deepEqual(due(w, false, w.reminder_at), ["invite", "reminder"]);
  assert.deepEqual(due(w, false, w.closes_at), ["recap"]);
});
test("settings require a Monday, coherent year, valid times and questions", () => {
  assert.ok(validateSettings(defaults, questions));
  assert.throws(() =>
    validateSettings({ ...defaults, start: "2027-01-01" }, questions),
  );
  assert.throws(() =>
    validateSettings({ ...defaults, end: "2027-01-10" }, questions),
  );
  assert.throws(() =>
    validateSettings({ ...defaults, close: "25:00" }, questions),
  );
  assert.throws(() => validateSettings(defaults, [...questions, questions[0]]));
});
test("CSV quotes multiline and neutralizes spreadsheet formulas", () => {
  const result = csv([['a,"b\nc', '=HYPERLINK("bad")']]);
  assert.ok(result.includes('"a,""b\nc"'));
  assert.ok(result.includes("\"'=HYPERLINK"));
});
test("ZIP has valid signatures, CRC32 and central directory", async () => {
  const bytes = new Uint8Array(
    await zip([
      { name: "foto.jpg", data: new TextEncoder().encode("123456789") },
    ]).arrayBuffer(),
  );
  const d = new DataView(bytes.buffer);
  assert.equal(d.getUint32(0, true), 0x04034b50);
  assert.equal(d.getUint32(14, true), 0xcbf43926);
  assert.equal(d.getUint32(bytes.length - 22, true), 0x06054b50);
  assert.equal(d.getUint16(bytes.length - 14, true), 1);
});

test("demo schedule resolves summer and winter wall times", () => {
  assert.equal(romeInstant("2027-03-28", "20:00"), "2027-03-28T18:00:00.000Z");
  assert.equal(romeInstant("2027-10-31", "20:00"), "2027-10-31T19:00:00.000Z");
});
