import { test } from "node:test";
import assert from "node:assert/strict";
import nodemailer from "nodemailer";
import {
  createMailSender,
  gmailOptions,
  mailProvider,
  sendingAddress,
  failureStatus,
  staleDeliveryStatus,
  MailDeliveryError,
} from "../supabase/functions/_shared/mail-transport.js";
const values = {
  MAIL_PROVIDER: "gmail",
  GMAIL_USER: "dedicated@example.gmail.com",
  GMAIL_APP_PASSWORD: "abcd efgh ijkl mnop",
};
// Synthetic credentials only; SMTP is replaced in every test.
values.GMAIL_USER = "pdb-test@gmail.com";
const env = (k) => values[k] || "";
const notification = {
  id: "11111111-1111-4111-8111-111111111111",
  key: "week-1-pdb-member-01",
};
const payload = {
  from: "PDB <pdb-test@gmail.com>",
  to: ["friend@example.test"],
  subject: "Un messaggio personale",
  text: "Messaggio personale originale\nSeconda riga.",
  html: "<p>Messaggio personale originale</p>",
  attachments: [{ filename: "foto.jpg", content: "/9j/AQID" }],
};
test("Gmail uses verified TLS on port 465 and the dedicated sender only", () => {
  const options = gmailOptions(env);
  assert.equal(options.host, "smtp.gmail.com");
  assert.equal(options.port, 465);
  assert.equal(options.secure, true);
  assert.equal(options.auth.pass, "abcdefghijklmnop");
  assert.equal(options.tls.rejectUnauthorized, undefined);
  assert.equal(options.debug, false);
  assert.equal(options.disableFileAccess, true);
  assert.equal(options.disableUrlAccess, true);
  assert.equal(sendingAddress(env), "PDB <pdb-test@gmail.com>");
  assert.throws(() =>
    gmailOptions((k) =>
      k === "EMAIL_FROM" ? "someone-else@gmail.com" : env(k),
    ),
  );
  assert.throws(() =>
    gmailOptions((k) => (k === "GMAIL_APP_PASSWORD" ? "wrong" : env(k))),
  );
  assert.throws(() => mailProvider(() => "unsupported"));
});
test("SMTP adapter preserves personal text and attachments and uses one recipient", async () => {
  let message;
  const sender = await createMailSender(env, {
    smtpFactory: async () => ({
      sendMail: async (m) => {
        message = m;
        return { accepted: [m.to[0]], rejected: [], messageId: m.messageId };
      },
    }),
  });
  const result = await sender.send(notification, payload);
  assert.equal(sender.provider, "gmail");
  assert.equal(message.text, payload.text);
  assert.equal(message.html, payload.html);
  assert.deepEqual(message.to, ["friend@example.test"]);
  assert.deepEqual(message.envelope, {
    from: "pdb-test@gmail.com",
    to: ["friend@example.test"],
  });
  assert.equal(message.attachments[0].content, "/9j/AQID");
  assert.equal(message.attachments[0].encoding, "base64");
  assert.equal(result.id, `<eugi-${notification.id}@gmail.com>`);
  assert.equal(payload.messageId, undefined);
  await assert.rejects(
    sender.send(notification, {
      ...payload,
      to: ["a@example.test", "b@example.test"],
    }),
  );
  await assert.rejects(
    sender.send(notification, { ...payload, from: "personal@gmail.com" }),
  );
});
test("real MIME compiler produces text, HTML and JPEG without using any network", async () => {
  let raw = "";
  const compiler = nodemailer.createTransport({
    streamTransport: true,
    buffer: true,
    newline: "unix",
  });
  const sender = await createMailSender(env, {
    smtpFactory: async () => ({
      sendMail: async (m) => {
        const result = await compiler.sendMail(m);
        raw = result.message.toString();
        return { accepted: m.to, rejected: [], messageId: result.messageId };
      },
    }),
  });
  await sender.send(notification, payload);
  assert.ok(raw.includes("Content-Type: multipart/mixed;"));
  assert.ok(raw.includes("Content-Type: multipart/alternative;"));
  assert.ok(raw.includes("Content-Type: image/jpeg; name=foto.jpg"));
  assert.ok(raw.includes("Messaggio personale originale"));
  assert.ok(raw.includes("/9j/AQID"));
  assert.ok(raw.includes(`Message-ID: <eugi-${notification.id}@gmail.com>`));
});
test("explicit SMTP rejection retries safely and an ambiguous DATA timeout stops as uncertain", async () => {
  for (const [error, expected] of [
    [
      {
        responseCode: 535,
        command: "AUTH PLAIN",
        message: "secret abcdefghijklmnop",
      },
      "failed",
    ],
    [{ command: "CONN", code: "ETIMEDOUT" }, "failed"],
    [
      {
        command: "DATA",
        code: "ETIMEDOUT",
        message: "secret abcdefghijklmnop",
      },
      "uncertain",
    ],
  ]) {
    const sender = await createMailSender(env, {
      smtpFactory: async () => ({
        sendMail: async () => {
          throw error;
        },
      }),
    });
    await assert.rejects(sender.send(notification, payload), (e) => {
      assert.equal(failureStatus("gmail", e, true), expected);
      assert.ok(!e.message.includes("abcdefghijklmnop"));
      return true;
    });
  }
  assert.equal(
    failureStatus("gmail", Error("database acknowledgement failed"), true),
    "uncertain",
  );
  assert.equal(
    failureStatus("gmail", Error("photo download failed"), false),
    "failed",
  );
  assert.equal(
    staleDeliveryStatus({ delivery_provider: "gmail" }, "resend"),
    "uncertain",
  );
  assert.equal(
    staleDeliveryStatus({ delivery_provider: "resend" }, "gmail"),
    "failed",
  );
  assert.equal(staleDeliveryStatus({}, "gmail"), "uncertain");
});
test("Resend fallback retains provider idempotency without opening SMTP", async () => {
  let request;
  const sender = await createMailSender(
    (k) =>
      ({ MAIL_PROVIDER: "resend", RESEND_API_KEY: "synthetic-key" })[k] || "",
    {
      smtpFactory: () => {
        throw Error("SMTP must not be used");
      },
      fetchImpl: async (url, options) => {
        request = { url, options };
        return Response.json({ id: "provider-id" });
      },
    },
  );
  assert.deepEqual(await sender.send(notification, payload), {
    id: "provider-id",
  });
  assert.equal(request.options.headers["Idempotency-Key"], notification.key);
  assert.deepEqual(JSON.parse(request.options.body), payload);
  assert.equal(
    failureStatus("resend", new MailDeliveryError("network", true), true),
    "failed",
  );
});
