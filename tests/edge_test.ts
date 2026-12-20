// Exercise the real handler and SDK against deterministic HTTP stubs. No real network.
import { defaults, questions } from "../src/core.js";
const participant = "11111111-1111-4111-8111-111111111111";
const admin = "22222222-2222-4222-8222-222222222222";
for (const [k, v] of Object.entries({
  SUPABASE_URL: "https://test.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "server-only-test-key",
  APP_URL: "https://example.test/eugi/",
  CRON_SECRET: "test-cron-secret",
  EMAIL_ENABLED: "false",
  MAIL_PROVIDER: "resend",
  RESEND_API_KEY: "test-key-never-used-outside-stubs",
  EMAIL_FROM: "sender@example.test",
  ADMIN_EMAIL: "admin@example.test",
  PARTICIPANT_EMAIL: "participant@example.test",
}))
  Deno.env.set(k, v);
let handler: (req: Request) => Promise<Response>;
Deno.serve = ((fn: any) => {
  handler = fn;
  return {};
}) as typeof Deno.serve;
let runtimeMode = "weekly";
let actor = participant;
let savedReport: any = null;
const queue: any[] = [];
const deliveries: any[] = [];
const calls: { path: string; method: string; body: any }[] = [];
const week = {
  id: 1,
  opens_at: new Date(Date.now() - 86400000).toISOString(),
  invite_at: new Date(Date.now() - 3600000).toISOString(),
  reminder_at: new Date(Date.now() + 3600000).toISOString(),
  closes_at: new Date(Date.now() + 86400000).toISOString(),
  questions,
};
function json(value: any) {
  return Response.json(value);
}
globalThis.fetch = (async (input: any, init: any = {}) => {
  const url = new URL(
    typeof input === "string" ? input : input.url || input.href,
  );
  const method = init.method || "GET";
  const body = init.body ? JSON.parse(init.body) : undefined;
  calls.push({ path: url.pathname, method, body });
  if (url.pathname === "/auth/v1/user") {
    const token = new Headers(init.headers).get("authorization");
    if (token === "Bearer admin-token") {
      actor = admin;
      return json({ id: admin, email: "admin@example.test" });
    }
    if (token === "Bearer participant-token") {
      actor = participant;
      return json({ id: participant, email: "participant@example.test" });
    }
    return Response.json(
      { message: "Invalid token", code: "bad_jwt" },
      { status: 401 },
    );
  }
  if (url.origin === "https://api.resend.com") {
    deliveries.push({
      body,
      key: new Headers(init.headers).get("idempotency-key"),
    });
    return json({ id: `delivery-${deliveries.length}` });
  }
  const table = url.pathname.split("/").at(-1);
  if (url.pathname.startsWith("/rest/v1/")) {
    if (table === "claim_notification") {
      const next = queue.find((n) => n.status === "pending");
      if (!next) return json([]);
      next.status = "sending";
      next.attempts++;
      return json([next]);
    }
    if (method === "POST" && table === "reports") {
      if (!savedReport) savedReport = { ...body };
      return new Response(null, { status: 201 });
    }
    if (method === "POST" && table === "notifications") {
      const inserted: any[] = [];
      for (const row of Array.isArray(body) ? body : [body])
        if (!queue.some((n) => n.key === row.key)) {
          const created = {
            ...row,
            id: row.id || `queue-${queue.length}`,
            status: row.status || "pending",
            attempts: row.attempts || 0,
          };
          queue.push(created);
          inserted.push(created);
        }
      if (
        new Headers(init.headers)
          .get("prefer")
          ?.includes("return=representation")
      )
        return json(inserted);
      return new Response(null, { status: 201 });
    }
    if (method === "PATCH" && table === "notifications") {
      const id = url.searchParams.get("id");
      if (id) {
        const row = queue.find((n) => `eq.${n.id}` === id);
        if (row) Object.assign(row, body);
      }
      return new Response(null, { status: 204 });
    }
    if (method !== "GET") return new Response(null, { status: 201 });
    switch (table) {
      case "profiles":
        return json(
          url.searchParams.has("role")
            ? { id: participant }
            : {
                id: actor,
                role: actor === admin ? "admin" : "participant",
                display_name: "Eugi",
              },
        );
      case "settings":
        return json({ value: { ...defaults, recapMode: runtimeMode } });
      case "questions":
        return json(questions);
      case "weeks":
        return json(url.searchParams.has("id") ? week : [week]);
      case "submissions": {
        const sub = {
          id: "submission",
          week_id: 1,
          user_id: participant,
          answers: [
            { question_id: "place", value: "Roma originale" },
            { question_id: "group", value: "Materiale generale riservato" },
            {
              question_id: "special_message",
              value: "Un pensiero solo per te",
            },
          ],
          special_recipient_id: "member-01",
          photos: { path: `${participant}/1/foto.jpg` },
        };
        return json(url.searchParams.has("week_id") ? sub : [sub]);
      }
      case "photos":
        return json({
          path: `${participant}/1/foto.jpg`,
          submissions: { user_id: participant },
        });
      case "reports":
        return json(
          url.searchParams.has("week_id")
            ? savedReport
            : savedReport
              ? [savedReport]
              : [],
        );
      case "notifications": {
        const offset = Number(url.searchParams.get("offset") || 0);
        const limit = Number(url.searchParams.get("limit") || 1000);
        return json(queue.slice(offset, offset + limit));
      }
      case "execution_logs":
        return json([]);
    }
  }
  if (url.pathname.startsWith("/storage/v1/object/sign/"))
    return json({
      signedURL: "/object/sign/weekly-photos/photo.jpg?token=short-lived-test",
    });
  if (url.pathname.startsWith("/storage/v1/object/"))
    return new Response(new Uint8Array([255, 216, 255, 1, 2, 3]), {
      headers: { "Content-Type": "image/jpeg" },
    });
  throw Error(`Unexpected external request: ${url}`);
}) as typeof fetch;
await import("../supabase/functions/api/index.ts");
function assert(value: unknown, message = "assertion failed") {
  if (!value) throw Error(message);
}
async function invoke(
  action: string,
  data: any = {},
  token = "participant-token",
  secret?: string,
) {
  const response = await handler(
    new Request("https://test.supabase.co/functions/v1/api", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...(secret ? { "x-cron-secret": secret } : {}),
      },
      body: JSON.stringify({ action, ...data }),
    }),
  );
  return { response, data: await response.json() };
}
Deno.test(
  "actual Edge handler: authenticates and normalizes one-to-one photo relation",
  async () => {
    const result = await invoke("state");
    assert(result.response.ok);
    assert(result.data.profile.role === "participant");
    assert(Array.isArray(result.data.submissions[0].photos));
    assert(result.data.submissions[0].photos[0].path.endsWith("foto.jpg"));
    assert(
      !result.data.logs && !result.data.notifications && !result.data.reports,
    );
  },
);
Deno.test(
  "actual Edge handler: participant cannot invoke any administrator operation",
  async () => {
    for (const action of [
      "settings",
      "reminder",
      "recap",
      "shared",
      "simulate",
    ]) {
      const result = await invoke(action, { week: 1 });
      assert(!result.response.ok);
      assert(result.data.error === "Non autorizzato");
    }
  },
);
Deno.test(
  "actual Edge handler: missing/invalid user and cron secret are rejected",
  async () => {
    const invalid = await invoke("state", {}, "invalid");
    assert(!invalid.response.ok);
    const cron = await invoke("tick");
    assert(!cron.response.ok);
    assert(cron.data.error === "Non autorizzato");
  },
);
Deno.test(
  "actual Edge handler: participant cannot submit another user photo or upload arbitrary bytes",
  async () => {
    const submit = await invoke("submit", {
      week: 1,
      path: `${admin}/1/foto.jpg`,
      answers: {},
    });
    assert(!submit.response.ok);
    assert(submit.data.error === "Percorso foto non valido");
    const upload = await invoke("upload", {
      week: 1,
      image: btoa("not-a-jpeg"),
    });
    assert(!upload.response.ok);
    assert(upload.data.error.includes("JPEG"));
  },
);
Deno.test(
  "actual Edge handler: authorized photo is signed for fifteen minutes",
  async () => {
    const result = await invoke("photo", { path: `${participant}/1/foto.jpg` });
    assert(result.response.ok);
    assert(result.data.url.includes("short-lived-test"));
    assert(calls.at(-1)?.body.expiresIn === 900);
  },
);
Deno.test(
  "actual Edge handler: admin email simulation preserves text and writes nothing",
  async () => {
    const before = calls.length;
    const result = await invoke(
      "simulate",
      { week: 1, now: new Date(Date.now() + 2 * 86400000).toISOString() },
      "admin-token",
    );
    assert(result.response.ok);
    assert(result.data.dryRun);
    assert(result.data.emails[0].text.includes("Roma originale"));
    assert(calls.slice(before).every((c) => c.method === "GET"));
    assert(!calls.some((c) => c.path.includes("resend")));
  },
);

Deno.test(
  "actual Cron worker automatically sends an individual recap and JPEG to every member, only once",
  async () => {
    Deno.env.set("EMAIL_ENABLED", "true");
    Deno.env.set(
      "RECAP_RECIPIENTS",
      "first@example.test,second@example.test,ADMIN@example.test,first@example.test",
    );
    week.closes_at = new Date(Date.now() - 60000).toISOString();
    const first = await invoke("tick", {}, "ignored", "test-cron-secret");
    assert(first.response.ok, JSON.stringify(first.data));
    assert(
      deliveries.length === 3,
      "one separate delivery per unique member including admin",
    );
    assert(queue.length === 3 && queue.every((n) => n.status === "sent"));
    assert(new Set(deliveries.map((d) => d.key)).size === 3);
    for (const delivery of deliveries) {
      assert(delivery.body.to.length === 1);
      assert(delivery.body.cc === undefined && delivery.body.bcc === undefined);
      assert(delivery.body.text.includes("Roma originale"));
      assert(delivery.body.text.includes("Il pensiero della settimana"));
      assert(delivery.body.html.includes("PRESENZA E AMICIZIA"));
      assert(delivery.body.attachments.length === 1);
      assert(
        delivery.body.attachments[0].content ===
          btoa(String.fromCharCode(255, 216, 255, 1, 2, 3)),
      );
    }
    assert(
      queue.every((n) => n.payload.attachments === undefined),
      "no binary photo in database queue",
    );
    const second = await invoke("tick", {}, "ignored", "test-cron-secret");
    assert(second.response.ok, JSON.stringify(second.data));
    assert(
      deliveries.length === 3,
      "repeated Cron must not send duplicate recaps",
    );
    Deno.env.set("EMAIL_ENABLED", "false");
  },
);

Deno.test(
  "admin dashboard paginates queue history beyond the API default row limit",
  async () => {
    for (let i = 0; i < 1005; i++)
      queue.push({
        id: `history-${i}`,
        week_id: 2,
        kind: "recap",
        status: "sent",
        key: `history-${i}`,
      });
    const state = await invoke("state", {}, "admin-token");
    assert(state.response.ok, JSON.stringify(state.data));
    assert(state.data.notifications.length === queue.length);
    assert(state.data.notifications.some((n: any) => n.id === "history-1004"));
  },
);

Deno.test(
  "nine friends receive an email thought, only the rotating recipient gets the private message",
  async () => {
    runtimeMode = "year_end";
    Deno.env.set("EMAIL_ENABLED", "true");
    Deno.env.set(
      "PDB_MEMBERS",
      JSON.stringify(
        Array.from({ length: 9 }, (_, i) => ({
          id: `member-${String(i + 1).padStart(2, "0")}`,
          name: `Persona ${i + 1}`,
          email: `person${i + 1}@example.test`,
        })),
      ),
    );
    const before = deliveries.length;
    const tick = await invoke("tick", {}, "ignored", "test-cron-secret");
    assert(tick.response.ok, JSON.stringify(tick.data));
    const second = await invoke("tick", {}, "ignored", "test-cron-secret");
    assert(second.response.ok);
    assert(deliveries.length === before + 9);
    const mails = deliveries.slice(before).map((d) => d.body);
    assert(new Set(mails.map((m) => m.to[0])).size === 9);
    assert(
      mails.every(
        (m) =>
          m.to.length === 1 &&
          m.to[0] !== "participant@example.test" &&
          m.text.includes("Il pensiero della settimana") &&
          !m.text.includes("adattamento italiano"),
      ),
    );
    assert(
      mails.filter((m) => m.text.includes("Un pensiero solo per te")).length ===
        1,
    );
    assert(
      mails.find((m) => m.text.includes("Un pensiero solo per te")).to[0] ===
        "person1@example.test",
    );
    assert(
      mails.every(
        (m) =>
          !m.text.includes("Roma originale") &&
          !m.text.includes("Materiale generale riservato") &&
          !m.attachments,
      ),
    );
    const third = await invoke("tick", {}, "ignored", "test-cron-secret");
    assert(third.response.ok);
    assert(deliveries.length === before + 9);
    const state = await invoke("state", {}, "admin-token");
    assert(state.data.reports.length === 0);
    assert(state.data.members.length === 9);
    assert(state.data.members.every((m: any) => !m.email));
    const denied = await invoke("recap", { week: 1 }, "admin-token");
    assert(!denied.response.ok);
    Deno.env.set("EMAIL_ENABLED", "false");
  },
);

Deno.test(
  "personal test sends original answers and photo only to the verified owner, without enabling automation",
  async () => {
    const before = deliveries.length;
    const answers = Object.fromEntries(
      questions.map((q: any) => [
        q.id,
        q.type === "rating"
          ? "8"
          : q.type === "number"
            ? "0"
            : "Le mie parole <script>originali</script>",
      ]),
    );
    const input = {
      week: 1,
      answers,
      image: "data:image/jpeg;base64,/9j/",
      to: ["outsider@example.test"],
    };
    const denied = await invoke("test_email", input, "participant-token");
    assert(!denied.response.ok);
    assert(deliveries.length === before);
    const missingPhoto = await invoke(
      "test_email",
      { ...input, image: "not a photo" },
      "admin-token",
    );
    assert(!missingPhoto.response.ok);
    const sent = await invoke("test_email", input, "admin-token");
    assert(sent.response.ok, JSON.stringify(sent.data));
    assert(sent.data.to === "admin@example.test");
    assert(deliveries.length === before + 1);
    const mail = deliveries.at(-1).body;
    assert(mail.to.length === 1 && mail.to[0] === "admin@example.test");
    assert(mail.text.includes("Le mie parole <script>originali</script>"));
    assert(!mail.html.includes("<script>originali</script>"));
    assert(mail.attachments[0].content === "/9j/");
    assert(!mail.text.includes("☸ Il pensiero della settimana"));
    assert(!mail.text.includes("outsider@example.test"));
    const row = queue.find((n) => n.kind === "test");
    assert(row.week_id === null && row.status === "sent");
    assert(!row.payload.attachments);
    const again = await invoke("test_email", input, "admin-token");
    assert(!again.response.ok);
    assert(deliveries.length === before + 1);
    assert(Deno.env.get("EMAIL_ENABLED") === "false");
    queue.push({
      ...row,
      id: "orphan-test",
      key: "orphan-test",
      status: "pending",
    });
    Deno.env.set("EMAIL_ENABLED", "true");
    try {
      const tick = await invoke("tick", {}, "ignored", "test-cron-secret");
      assert(tick.response.ok);
      assert(queue.find((n) => n.id === "orphan-test").status === "uncertain");
      assert(deliveries.length === before + 1);
    } finally {
      Deno.env.set("EMAIL_ENABLED", "false");
    }
  },
);
