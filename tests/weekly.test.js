import { test } from "node:test";
import assert from "node:assert/strict";
import {
  weeklyPrompts,
  weeklyPrompt,
  rotationSlot,
  pdbMembers,
  memberForWeek,
  decorateWeek,
  collectOnly,
} from "../supabase/functions/_shared/weekly.js";
import { due } from "../supabase/functions/_shared/logic.js";
const roster = Array.from({ length: 9 }, (_, i) => ({
  id: `member-${String(i + 1).padStart(2, "0")}`,
  name: `Membro ${i + 1}`,
  email: `person${i + 1}@example.test`,
}));
test("52 distinct weekly prompts and nine-person rotation cover the whole year", () => {
  assert.equal(weeklyPrompts.length, 52);
  assert.equal(new Set(weeklyPrompts).size, 52);
  const counts = Array(9).fill(0);
  for (let week = 1; week <= 52; week++) {
    counts[rotationSlot(week)]++;
    assert.equal(memberForWeek(roster, week), roster[rotationSlot(week)]);
    assert.equal(weeklyPrompt(week), weeklyPrompts[week - 1]);
  }
  assert.deepEqual(counts, [6, 6, 6, 6, 6, 6, 6, 5, 5]);
  assert.equal(memberForWeek([], 1), null);
});
test("roster requires nine distinct identities and emails; public week data hides email addresses", () => {
  assert.throws(() =>
    pdbMembers(JSON.stringify(roster), "person1@example.test"),
  );
  assert.deepEqual(pdbMembers(""), []);
  assert.equal(pdbMembers(JSON.stringify(roster)).length, 9);
  assert.throws(() => pdbMembers(JSON.stringify(roster.slice(0, 8))));
  assert.throws(() =>
    pdbMembers(JSON.stringify([...roster.slice(0, 8), roster[0]])),
  );
  assert.throws(() =>
    pdbMembers(
      JSON.stringify(
        roster.map((m, i) =>
          i === 0
            ? { ...m, email: "other@example.test,extra@example.test" }
            : m,
        ),
      ),
    ),
  );
  const decorated = decorateWeek(
    { id: 10, questions: [{ id: "weekly_question", label: "generica" }] },
    roster,
  );
  assert.equal(decorated.special_recipient.name, roster[0].name);
  assert.equal(decorated.questions[0].label, weeklyPrompt(10));
  assert.equal(decorated.special_recipient.email, undefined);
  assert.equal(decorateWeek(decorated).special_recipient.name, roster[0].name);
});
test("collection mode fails closed and never schedules a weekly recap", () => {
  assert.ok(collectOnly(undefined));
  assert.ok(collectOnly({ recapMode: "year_end" }));
  assert.equal(collectOnly({ recapMode: "weekly" }), false);
  const week = {
    invite_at: "2027-01-08T10:00:00Z",
    reminder_at: "2027-01-09T10:00:00Z",
    closes_at: "2027-01-10T19:00:00Z",
  };
  assert.deepEqual(due(week, true, "2027-01-10T19:00:00Z", "year_end"), []);
  assert.deepEqual(due(week, false, "2027-01-09T10:00:00Z", "year_end"), [
    "invite",
    "reminder",
  ]);
});
