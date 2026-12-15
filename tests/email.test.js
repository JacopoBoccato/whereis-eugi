import { test } from "node:test";
import assert from "node:assert/strict";
import {
  recipientList,
  recapJobs,
  mailWithPhoto,
  recapHtml,
} from "../supabase/functions/_shared/email.js";
const args = {
  week: 4,
  report: {
    body: "Risposte originali e pensiero del Buddha",
    photo_path: "private/4/photo.jpg",
  },
  from: "Eugi <sender@example.test>",
  adminEmail: "admin@example.test",
  groupRecipients:
    "first@example.test,second@example.test,ADMIN@example.test,first@example.test",
  appUrl: "https://example.test/",
  userId: "participant",
};
test("recipient configuration validates and deduplicates addresses", () => {
  assert.deepEqual(
    recipientList(" A@example.test ; b@example.test\nA@example.test "),
    ["a@example.test", "b@example.test"],
  );
  assert.throws(() => recipientList("invalid address"));
  assert.throws(() =>
    recipientList(
      Array.from({ length: 50 }, (_, i) => `friend${i}@example.test`).join(","),
    ),
  );
});
test("each group member receives one independent durable email, with no exposed other recipients", async () => {
  const jobs = await recapJobs(args);
  assert.equal(jobs.length, 3);
  assert.equal(new Set(jobs.map((j) => j.key)).size, 3);
  for (const job of jobs) {
    assert.equal(job.payload.to.length, 1);
    assert.equal(job.payload.cc, undefined);
    assert.equal(job.payload.bcc, undefined);
    assert.ok(job.payload.text.includes(args.report.body));
    assert.equal(job.attachment_path, args.report.photo_path);
    assert.ok(
      !JSON.stringify(job.payload).includes(
        "first@example.test,second@example.test",
      ),
    );
    assert.equal(job.user_id, args.userId);
    assert.equal(job.payload.attachments, undefined);
  }
  assert.equal(
    jobs.find((j) => j.payload.to[0] === args.adminEmail).key,
    "week-4-recap",
  );
  const repeated = await recapJobs({
    ...args,
    groupRecipients:
      "admin@example.test,second@example.test,first@example.test",
  });
  assert.deepEqual(
    jobs.map((j) => j.key).sort(),
    repeated.map((j) => j.key).sort(),
  );
});
test("JPEG attachment is reconstructed exactly at dispatch without mutating frozen queue payload", () => {
  const payload = { text: "Originale", to: ["friend@example.test"] },
    bytes = new Uint8Array([255, 216, 255, 1, 2, 3]);
  const mail = mailWithPhoto(payload, bytes, 4);
  assert.equal(mail.attachments[0].filename, "eugi-settimana-04.jpg");
  assert.ok(mail.attachments[0].filename.endsWith(".jpg"));
  assert.deepEqual(
    Uint8Array.from(atob(mail.attachments[0].content), (c) => c.charCodeAt(0)),
    bytes,
  );
  assert.equal(payload.attachments, undefined);
  assert.deepEqual(mailWithPhoto(payload, bytes, 4), mail);
  assert.equal(mailWithPhoto(payload, null, 4), payload);
});
test("missing response still generates individual messages without a photo reference", async () => {
  const jobs = await recapJobs({
    ...args,
    report: {
      body: "Nessun aggiornamento · pensiero del Buddha",
      photo_path: null,
    },
  });
  assert.equal(jobs.length, 3);
  assert.ok(jobs.every((j) => j.attachment_path === null));
});

test("Buddha email HTML escapes answers and includes a readable plain-text alternative in each job", async () => {
  const html = recapHtml(
    "<script>alert(1)</script>\n\n☸ Il pensiero della settimana\nAmore e gentilezza",
    1,
    true,
  );
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes("IL PENSIERO DELLA SETTIMANA"));
  assert.ok(html.includes("La foto della settimana"));
  const jobs = await recapJobs(args);
  assert.ok(jobs.every((j) => j.payload.html && j.payload.text));
});
