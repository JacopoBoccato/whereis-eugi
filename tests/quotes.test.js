import { test } from "node:test";
import assert from "node:assert/strict";
import {
  weeklyQuotes,
  quoteForWeek,
  withWeeklyQuote,
  noUpdateMessage,
} from "../supabase/functions/_shared/quotes.js";
import { message } from "../supabase/functions/_shared/logic.js";
import { recap } from "../src/core.js";
test("all 52 weekly thoughts are selected, unique and have canonical verse references", () => {
  assert.equal(weeklyQuotes.length, 52);
  assert.equal(new Set(weeklyQuotes.map((q) => q.text)).size, 52);
  assert.equal(new Set(weeklyQuotes.map((q) => q.verse)).size, 52);
  for (let week = 1; week <= 52; week++) {
    const quote = quoteForWeek(week);
    assert.equal(quote.week, week);
    assert.ok(
      Number.isInteger(quote.verse) && quote.verse > 0 && quote.verse <= 423,
    );
    assert.ok(quote.text.length > 20);
    assert.equal(quoteForWeek(String(week)), quote);
  }
  assert.equal(quoteForWeek(0), quoteForWeek(1));
  assert.equal(quoteForWeek(NaN), quoteForWeek(1));
  assert.equal(quoteForWeek(53), quoteForWeek(1));
});
test("email recap uses the fixed thought while frontend formatting contains no thought", () => {
  const answers = { original: "Le mie parole originali.\nFoto e ricordi 🪷" },
    qs = [{ id: "original", label: "La tua settimana?" }];
  for (let week = 1; week <= 52; week++) {
    const text = message(week, qs, answers);
    assert.ok(text.startsWith(recap(week, qs, answers)));
    assert.ok(
      !recap(week, qs, answers).includes("Il pensiero della settimana"),
    );
    assert.ok(text.includes(answers.original));
    assert.ok(text.includes(quoteForWeek(week).text));
    assert.ok(text.includes(`Dhammapada, v. ${quoteForWeek(week).verse}`));
    assert.ok(!text.includes("adattamento italiano"));
    assert.equal(withWeeklyQuote(text, week), text);
  }
  assert.equal(answers.original, "Le mie parole originali.\nFoto e ricordi 🪷");
});
test("no-response reports and legacy reports also include one weekly thought", () => {
  const text = noUpdateMessage(52);
  assert.ok(text.includes("nessun aggiornamento ricevuto"));
  assert.ok(text.includes(quoteForWeek(52).text));
  assert.equal((text.match(/Il pensiero della settimana/g) || []).length, 1);
  const legacy = "Riepilogo originale";
  assert.ok(withWeeklyQuote(legacy, 3).startsWith(legacy));
});
