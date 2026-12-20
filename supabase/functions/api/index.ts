import {
  createMailSender,
  mailProvider,
  sendingAddress,
  failureStatus,
} from "../_shared/mail-transport.js";
import { weeklyMailJobs, weeklyMailKey } from "../_shared/weekly-mail.js";
import {
  pdbMembers,
  memberForWeek,
  decorateWeek,
  collectOnly,
} from "../_shared/weekly.js";
import {
  recipientList,
  recapJobs,
  mailWithPhoto,
  recapHtml,
} from "../_shared/email.js";
import { withWeeklyQuote, noUpdateMessage } from "../_shared/quotes.js";
import { createClient } from "npm:@supabase/supabase-js@2.49.8";
import { message, due, validateSettings } from "../_shared/logic.js";
import { personalTestMail } from "../_shared/test-email.js";
const env = (k: string) => Deno.env.get(k) || "";
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { persistSession: false },
});
const origin = () => new URL(env("APP_URL")).origin;
const headers = () => ({
  "Access-Control-Allow-Origin": origin(),
  "Access-Control-Allow-Headers":
    "authorization, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  Vary: "Origin",
  "Content-Type": "application/json",
});
function check(r: any) {
  if (r.error) throw Error(r.error.message);
  return r.data;
}
// PostgREST caps each response; fetch all queue metadata for the full year.
async function allRows(makeQuery: () => any) {
  const rows: any[] = [];
  for (let offset = 0; ; offset += 500) {
    const page = check(await makeQuery().range(offset, offset + 499));
    rows.push(...page);
    if (page.length < 500) return rows;
  }
}
async function log(level: string, event: string, detail = "") {
  check(
    await db
      .from("execution_logs")
      .insert({ level, event, detail: detail.slice(0, 2000) }),
  );
}
function photoOf(value: any) {
  return Array.isArray(value) ? value[0] : value;
}
async function signed(path: string) {
  return check(
    await db.storage.from("weekly-photos").createSignedUrl(path, 900),
  ).signedUrl;
}
async function report(w: any, persist = true) {
  const sub = check(
    await db
      .from("submissions")
      .select("*,answers(*),photos(*)")
      .eq("week_id", w.id)
      .maybeSingle(),
  );
  const answers = Object.fromEntries(
    (sub?.answers || []).map((a: any) => [a.question_id, a.value]),
  );
  const participant = check(
    await db.from("profiles").select("id").eq("role", "participant").single(),
  );
  const r = {
    user_id: participant.id,
    week_id: w.id,
    body: sub ? message(w.id, w.questions, answers) : noUpdateMessage(w.id),
    photo_path: photoOf(sub?.photos)?.path || null,
  };
  if (persist) {
    const prior = check(
      await db.from("reports").select("*").eq("week_id", w.id).maybeSingle(),
    );
    if (prior) return { ...prior, body: withWeeklyQuote(prior.body, w.id) };
    check(
      await db
        .from("reports")
        .upsert(r, { onConflict: "week_id", ignoreDuplicates: true }),
    );
    return check(
      await db.from("reports").select("*").eq("week_id", w.id).single(),
    );
  }
  return r;
}
async function payload(w: any, kind: string, persist = true) {
  if (kind === "recap") {
    const r = await report(w, persist);
    return {
      from: sendingAddress(env),
      to: [env("ADMIN_EMAIL")],
      subject: `Eugi · riepilogo settimana ${w.id}`,
      text:
        r.body +
        `\n\nApri la foto privata e il riepilogo (accesso amministratore richiesto): ${env("APP_URL")}?week=${w.id}#admin`,
    };
  }
  return {
    from: sendingAddress(env),
    to: [env("PARTICIPANT_EMAIL")],
    subject: `Eugi · ${kind === "invite" ? "il tuo aggiornamento" : "promemoria"} · settimana ${w.id}`,
    text: `Ciao Eugi, raccontaci la tua settimana e aggiungi una foto. Puoi modificare le risposte fino a domenica alle ${new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit" }).format(new Date(w.closes_at))}.\n${env("APP_URL")}?week=${w.id}`,
  };
}
async function enqueue(w: any, kind: string) {
  const participant = check(
    await db.from("profiles").select("id").eq("role", "participant").single(),
  );
  if (kind === "recap") {
    const r = await report(w);
    const jobs = await recapJobs({
      week: w.id,
      report: r,
      from: sendingAddress(env),
      adminEmail: env("ADMIN_EMAIL"),
      groupRecipients: env("RECAP_RECIPIENTS"),
      appUrl: env("APP_URL"),
      userId: participant.id,
    });
    check(
      await db
        .from("notifications")
        .upsert(jobs, { onConflict: "key", ignoreDuplicates: true }),
    );
  } else {
    const p = await payload(w, kind);
    check(
      await db.from("notifications").upsert(
        {
          user_id: participant.id,
          week_id: w.id,
          kind,
          key: `week-${w.id}-${kind}`,
          payload: p,
        },
        { onConflict: "key", ignoreDuplicates: true },
      ),
    );
  }
}

async function enqueueWeekMail(w: any, members: any[]) {
  const sub = check(
    await db
      .from("submissions")
      .select("*,answers(*)")
      .eq("week_id", w.id)
      .maybeSingle(),
  );
  const participant = check(
    await db.from("profiles").select("id").eq("role", "participant").single(),
  );
  const jobs = weeklyMailJobs({
    week: w.id,
    members,
    submission: sub,
    from: sendingAddress(env),
    userId: participant.id,
  });
  check(
    await db
      .from("notifications")
      .upsert(jobs, { onConflict: "key", ignoreDuplicates: true }),
  );
}
async function worker() {
  const provider = mailProvider(env);
  const settings = check(
    await db.from("settings").select("value").single(),
  ).value;
  const collection = collectOnly(settings),
    members = pdbMembers(env("PDB_MEMBERS"), env("PARTICIPANT_EMAIL"));
  if (collection)
    check(
      await db
        .from("notifications")
        .update({
          status: "cancelled",
          last_error: "Recap settimanali disattivati",
        })
        .eq("kind", "recap")
        .in("status", ["pending", "failed", "uncertain", "sending"]),
    );
  const group = recipientList(env("RECAP_RECIPIENTS"));
  if (!collection && env("EMAIL_ENABLED") === "true" && !group.length)
    throw Error(
      "Configura RECAP_RECIPIENTS prima di abilitare le email automatiche.",
    );

  if (
    !check(
      await db
        .from("profiles")
        .select("id")
        .eq("role", "participant")
        .maybeSingle(),
    )
  )
    return;
  const weeks = check(
    await db
      .from("weeks")
      .select("*")
      .lte("opens_at", new Date().toISOString()),
  );
  const submissions = check(await db.from("submissions").select("week_id"));
  const completed = new Set(submissions.map((s: any) => s.week_id));
  const notifications = await allRows(() =>
    db.from("notifications").select("key").order("id"),
  );
  const queued = new Set(notifications.map((n: any) => n.key));
  for (const w of weeks)
    for (const kind of due(
      w,
      completed.has(w.id),
      new Date(),
      settings.recapMode || "year_end",
    )) {
      if (!queued.has(`week-${w.id}-${kind}`)) await enqueue(w, kind);
    }
  if (collection && members.length)
    for (const w of weeks)
      if (
        Date.now() >= Date.parse(w.closes_at) &&
        members.some((m) => !queued.has(weeklyMailKey(w.id, m.id)))
      )
        await enqueueWeekMail(w, members);
  // Do not retry an ambiguous send beyond provider's 24h idempotency window.
  check(
    await db
      .from("notifications")
      .update({
        status: "uncertain",
        last_error:
          "Finestra di recupero scaduta: verificare il provider prima di reinviare",
      })
      .in("status", ["sending", "failed"])
      .lt("first_attempt", new Date(Date.now() - 23 * 3600000).toISOString()),
  );
  const staleBefore = new Date(Date.now() - 10 * 60000).toISOString();
  check(
    await db
      .from("notifications")
      .update({
        status: "uncertain",
        last_error:
          "Esito Gmail non confermato: controlla Posta inviata prima di reinviare.",
      })
      .eq("status", "sending")
      .or(
        provider === "gmail"
          ? "delivery_provider.eq.gmail,delivery_provider.is.null"
          : "delivery_provider.eq.gmail",
      )
      .lt("locked_at", staleBefore),
  );
  check(
    await db
      .from("notifications")
      .update({ status: "failed", next_attempt: new Date().toISOString() })
      .eq("status", "sending")
      .or(
        provider === "resend"
          ? "delivery_provider.eq.resend,delivery_provider.is.null"
          : "delivery_provider.eq.resend",
      )
      .lt("locked_at", staleBefore),
  );
  if (env("EMAIL_ENABLED") !== "true") {
    await log(
      "info",
      "email_disabled",
      "Nessuna email inviata; coda conservata",
    );
    return;
  }
  const sender = await createMailSender(env);
  const photoCache = new Map<string, Uint8Array>();
  for (let i = 0; i < 5; i++) {
    const rows = check(await db.rpc("claim_notification"));
    const n = rows?.[0];
    if (!n) break;
    let deliveryStarted = false;
    try {
      if (n.kind === "test") {
        check(
          await db
            .from("notifications")
            .update({
              status: "uncertain",
              last_error: "Prova personale: nessun reinvio automatico.",
            })
            .eq("id", n.id),
        );
        continue;
      }
      if (
        (n.delivery_provider && n.delivery_provider !== provider) ||
        (!n.delivery_provider && n.attempts > 1 && provider === "gmail")
      ) {
        check(
          await db
            .from("notifications")
            .update({
              status: "uncertain",
              last_error:
                "Provider modificato o precedente esito sconosciuto: controlla la posta prima di reinviare.",
            })
            .eq("id", n.id),
        );
        await log("error", "mail_provider_changed", n.id);
        continue;
      }
      check(
        await db
          .from("notifications")
          .update({ delivery_provider: provider })
          .eq("id", n.id),
      );
      if (
        ["recap", "special", "wisdom"].includes(n.kind) &&
        n.payload.to.some(
          (email: string) =>
            email.trim().toLowerCase() ===
            env("PARTICIPANT_EMAIL").trim().toLowerCase(),
        )
      ) {
        check(
          await db
            .from("notifications")
            .update({
              status: "cancelled",
              last_error: "Eugi escluso dai destinatari delle frasi",
            })
            .eq("id", n.id),
        );
        continue;
      }
      if (collection && n.kind === "recap") {
        check(
          await db
            .from("notifications")
            .update({ status: "cancelled" })
            .eq("id", n.id),
        );
        continue;
      }
      if (["invite", "reminder"].includes(n.kind)) {
        const w = check(
          await db
            .from("weeks")
            .select("closes_at")
            .eq("id", n.week_id)
            .single(),
        );
        const completed =
          n.kind === "reminder" &&
          check(
            await db
              .from("submissions")
              .select("id")
              .eq("week_id", n.week_id)
              .maybeSingle(),
          );
        if (Date.now() >= Date.parse(w.closes_at) || completed) {
          check(
            await db
              .from("notifications")
              .update({
                status: "cancelled",
                last_error: "Questionario completato o scadenza superata",
              })
              .eq("id", n.id),
          );
          continue;
        }
      }
      if (
        !check(
          await db
            .from("profiles")
            .select("id")
            .eq("id", n.user_id)
            .maybeSingle(),
        )
      )
        continue;
      let photo: Uint8Array | undefined;
      if (n.attachment_path) {
        photo = photoCache.get(n.attachment_path);
        if (!photo) {
          const blob = check(
            await db.storage.from("weekly-photos").download(n.attachment_path),
          );
          photo = new Uint8Array(await blob.arrayBuffer());
          photoCache.set(n.attachment_path, photo);
        }
      }
      const outgoing = mailWithPhoto(n.payload, photo, n.week_id);
      if (i > 0) await new Promise((resolve) => setTimeout(resolve, 550));
      deliveryStarted = true;
      const data = await sender.send(n, outgoing);
      check(
        await db
          .from("notifications")
          .update({
            status: "sent",
            sent_at: new Date().toISOString(),
            provider_id: data.id,
            last_error: null,
          })
          .eq("id", n.id),
      );
    } catch (e) {
      check(
        await db
          .from("notifications")
          .update({
            status: failureStatus(provider, e, deliveryStarted),
            last_error: String(e),
            next_attempt: new Date(
              Date.now() + Math.min(3600, 60 * 2 ** n.attempts) * 1000,
            ).toISOString(),
          })
          .eq("id", n.id),
      );
      await log("error", "email_failed", `${n.id}: ${e}`);
      if (n.kind !== "alert")
        check(
          await db.from("notifications").upsert(
            {
              user_id: n.user_id,
              kind: "alert",
              key: `alert-${new Date().toISOString().slice(0, 10)}`,
              payload: {
                from: sendingAddress(env),
                to: [env("ADMIN_EMAIL")],
                subject: "Eugi · errore automazione",
                text: `Un invio richiede attenzione. Controlla la dashboard e la posta del mittente. ${env("APP_URL")}#admin`,
              },
            },
            { onConflict: "key", ignoreDuplicates: true },
          ),
        );
    }
  }
  await log("info", "tick_complete");
  // Bounded retention; email failures remain visible in notifications.
  check(
    await db
      .from("execution_logs")
      .delete()
      .lt("created_at", new Date(Date.now() - 90 * 86400000).toISOString()),
  );
}
Deno.serve(async (req) => {
  try {
    if (req.method === "OPTIONS")
      return new Response(null, { headers: headers() });
    if (req.method !== "POST")
      return new Response("Method not allowed", {
        status: 405,
        headers: headers(),
      });
    const b = await req.json();
    if (b.action === "tick") {
      if (
        !env("CRON_SECRET") ||
        req.headers.get("x-cron-secret") !== env("CRON_SECRET")
      )
        throw Error("Non autorizzato");
      try {
        await worker();
      } catch (error) {
        await log("error", "tick_failed", String(error));
        throw error;
      }
      return Response.json({ ok: true }, { headers: headers() });
    }
    const token = (req.headers.get("authorization") || "").replace(
      /^Bearer /,
      "",
    );
    const {
      data: { user },
      error,
    } = await db.auth.getUser(token);
    if (error || !user?.id)
      return Response.json(
        { error: "Sessione scaduta" },
        { status: 401, headers: headers() },
      );
    const profile = check(
      await db.from("profiles").select("*").eq("id", user.id).single(),
    );
    const admin = profile.role === "admin";
    const adminActions = [
      "settings",
      "reminder",
      "recap",
      "shared",
      "simulate",
    ];
    if (adminActions.includes(b.action) && !admin)
      throw Error("Non autorizzato");
    const settings = check(
      await db.from("settings").select("value").single(),
    ).value;
    if (collectOnly(settings) && ["recap", "shared"].includes(b.action))
      throw Error("Il recap è riservato all’edizione finale.");
    const members = pdbMembers(env("PDB_MEMBERS"), env("PARTICIPANT_EMAIL"));
    let result: any = { ok: true };
    switch (b.action) {
      case "test_email": {
        const recipient = (user.email || "").trim().toLowerCase();
        // The prototype owner can send only to their verified login address,
        // even while their profile is temporarily the test participant.
        if (!recipient || recipient !== env("ADMIN_EMAIL").trim().toLowerCase())
          throw Error("La prova email è riservata all’organizzatore.");
        const w = check(
          await db.from("weeks").select("*").eq("id", b.week).single(),
        );
        const { payload: testPayload, withPhoto } = personalTestMail({
          from: sendingAddress(env),
          recipient,
          week: w.id,
          questions: decorateWeek(w, []).questions,
          answers: b.answers,
          image: b.image,
        });
        const notification = {
          id: crypto.randomUUID(),
          user_id: user.id,
          week_id: null,
          kind: "test",
          key: `test-${user.id}-${Math.floor(Date.now() / 120000)}`,
          payload: testPayload,
          status: "sending",
          attempts: 1,
          delivery_provider: mailProvider(env),
          first_attempt: new Date().toISOString(),
          locked_at: new Date().toISOString(),
        };
        // Reserve once per two-minute window. Never queue a pending test that
        // Cron could later deliver. Binary photo data is not persisted here.
        const inserted = check(
          await db
            .from("notifications")
            .upsert(notification, { onConflict: "key", ignoreDuplicates: true })
            .select("id"),
        );
        if (!inserted?.length)
          throw Error(
            "Una prova è già stata richiesta. Controlla la posta e attendi due minuti prima di riprovare.",
          );
        let started = false;
        try {
          const sender = await createMailSender(env);
          started = true;
          const sent = await sender.send(notification, withPhoto);
          check(
            await db
              .from("notifications")
              .update({
                status: "sent",
                sent_at: new Date().toISOString(),
                provider_id: sent.id,
                locked_at: null,
              })
              .eq("id", notification.id),
          );
        } catch (error) {
          const status =
            started && (error as any)?.retrySafe !== true
              ? "uncertain"
              : "cancelled";
          check(
            await db
              .from("notifications")
              .update({
                status,
                locked_at: null,
                last_error: String(error).slice(0, 1000),
              })
              .eq("id", notification.id),
          );
          if (status === "uncertain")
            throw Error(
              "Esito dell’invio non confermato. Controlla la posta prima di riprovare.",
            );
          throw error;
        }
        result = { ok: true, to: recipient };
        break;
      }
      case "state": {
        result = {
          profile,
          settings: check(await db.from("settings").select("value").single())
            .value,
          questions: check(
            await db.from("questions").select("*").order("position"),
          ),
          weeks: check(await db.from("weeks").select("*").order("id")).map(
            (w: any) => decorateWeek(w, members),
          ),
          submissions: check(
            await (
              admin
                ? db.from("submissions").select("*,answers(*),photos(*)")
                : db
                    .from("submissions")
                    .select("*,answers(*),photos(*)")
                    .eq("user_id", user.id)
            ).order("week_id"),
          ),
        };
        result.submissions = result.submissions.map((s: any) => ({
          ...s,
          photos: photoOf(s.photos) ? [photoOf(s.photos)] : [],
        }));
        if (admin) {
          result.members = members.map(({ id, name }: any) => ({ id, name }));
          result.delivery = {
            mode: "email",
            provider: mailProvider(env),
            groupRecipients: recipientList(env("RECAP_RECIPIENTS")).length,
            emailEnabled: env("EMAIL_ENABLED") === "true",
          };
          result.reports = collectOnly(settings)
            ? []
            : check(await db.from("reports").select("*").order("week_id"));
          result.reports = result.reports.map((r: any) => ({
            ...r,
            body: withWeeklyQuote(r.body, r.week_id),
          }));
          result.notifications = await allRows(() =>
            db
              .from("notifications")
              .select(
                "id,week_id,kind,status,attempts,sent_at,last_error,recipient:payload->to->>0",
              )
              .order("week_id")
              .order("id"),
          );
          result.logs = check(
            await db
              .from("execution_logs")
              .select("*")
              .order("id", { ascending: false })
              .limit(150),
          );
        }
        break;
      }
      case "photo": {
        const p = check(
          await db
            .from("photos")
            .select("*,submissions!inner(user_id)")
            .eq("path", b.path)
            .single(),
        );
        if (!admin && p.submissions.user_id !== user.id)
          throw Error("Non autorizzato");
        result = { url: await signed(b.path) };
        break;
      }
      case "upload": {
        if (profile.role !== "participant")
          throw Error("Solo il partecipante può inviare foto");
        const w = check(
          await db.from("weeks").select("*").eq("id", b.week).single(),
        );
        if (
          Date.now() < Date.parse(w.opens_at) ||
          Date.now() >= Date.parse(w.closes_at)
        )
          throw Error("Questionario chiuso");
        if (typeof b.image !== "string" || b.image.length > 2000000)
          throw Error("Foto troppo grande");
        const raw = Uint8Array.from(atob(b.image), (c) => c.charCodeAt(0));
        if (
          raw.length > 1500000 ||
          raw[0] !== 255 ||
          raw[1] !== 216 ||
          raw[2] !== 255
        )
          throw Error("È richiesta una foto JPEG");
        const directory = `${user.id}/${w.id}`;
        const files = check(
          await db.storage
            .from("weekly-photos")
            .list(directory, { limit: 100 }),
        );
        const existing = check(
          await db
            .from("submissions")
            .select("photos(path)")
            .eq("user_id", user.id)
            .eq("week_id", w.id)
            .maybeSingle(),
        );
        const active = photoOf(existing?.photos)?.path;
        const unused = files.filter(
          (f: any) =>
            `${directory}/${f.name}` !== active &&
            Date.now() - Date.parse(f.created_at) > 3600000,
        );
        if (unused.length)
          check(
            await db.storage
              .from("weekly-photos")
              .remove(unused.map((f: any) => `${directory}/${f.name}`)),
          );
        if (files.length - unused.length >= 6)
          throw Error("Troppi caricamenti temporanei: riprova fra un’ora");
        const path = `${directory}/${crypto.randomUUID()}.jpg`;
        check(
          await db.storage
            .from("weekly-photos")
            .upload(path, raw, { contentType: "image/jpeg", upsert: false }),
        );
        result = { path, bytes: raw.length };
        break;
      }
      case "submit": {
        const old = check(
          await db
            .from("submissions")
            .select("id,photos(path)")
            .eq("user_id", user.id)
            .eq("week_id", b.week)
            .maybeSingle(),
        );
        if (
          typeof b.path !== "string" ||
          !b.path.startsWith(`${user.id}/${b.week}/`)
        )
          throw Error("Percorso foto non valido");
        const parts = b.path.split("/");
        const objects = check(
          await db.storage
            .from("weekly-photos")
            .list(parts.slice(0, -1).join("/"), {
              search: parts.at(-1),
              limit: 10,
            }),
        );
        const obj = objects.find((x: any) => x.name === parts.at(-1));
        if (!obj?.metadata?.size) throw Error("Foto mancante");
        check(
          await db.rpc("save_submission", {
            p_user: user.id,
            p_week: b.week,
            p_answers: {
              ...b.answers,
              _special_recipient_id: memberForWeek(members, b.week)?.id || null,
              _special_recipient_name:
                memberForWeek(members, b.week)?.name || null,
            },
            p_path: b.path,
            p_bytes: obj.metadata.size,
          }),
        );
        const oldPath = photoOf(old?.photos)?.path;
        if (oldPath && oldPath !== b.path)
          check(await db.storage.from("weekly-photos").remove([oldPath]));
        break;
      }
      case "reminder":
      case "recap": {
        const w = check(
          await db.from("weeks").select("*").eq("id", b.week).single(),
        );
        if (b.action === "recap" && Date.now() < Date.parse(w.closes_at))
          throw Error("Prima della chiusura usa Anteprima test");
        if (
          b.action === "reminder" &&
          (Date.now() < Date.parse(w.opens_at) ||
            Date.now() >= Date.parse(w.closes_at))
        )
          throw Error("Settimana non aperta");
        if (
          b.action === "reminder" &&
          check(
            await db
              .from("submissions")
              .select("id")
              .eq("week_id", w.id)
              .maybeSingle(),
          )
        )
          throw Error("Questionario già completato");
        await enqueue(w, b.action);
        await log("info", `manual_${b.action}`, `Settimana ${w.id}`);
        break;
      }
      case "simulate": {
        const w = check(
          await db.from("weeks").select("*").eq("id", b.week).single(),
        );
        const date = new Date(b.now);
        if (isNaN(+date)) throw Error("Data non valida");
        const sub = check(
          await db
            .from("submissions")
            .select("id")
            .eq("week_id", w.id)
            .maybeSingle(),
        );
        result = {
          dryRun: true,
          due: due(w, !!sub, date, settings.recapMode || "year_end"),
          emails: (
            await Promise.all(
              due(w, !!sub, date, settings.recapMode || "year_end").map(
                async (k) => {
                  if (k !== "recap") return [await payload(w, k, false)];
                  const r = await report(w, false);
                  return (
                    await recapJobs({
                      week: w.id,
                      report: r,
                      from: sendingAddress(env),
                      adminEmail: env("ADMIN_EMAIL"),
                      groupRecipients: env("RECAP_RECIPIENTS"),
                      appUrl: env("APP_URL"),
                      userId: profile.id,
                    })
                  ).map((job) => ({
                    ...job.payload,
                    photoAttachment: job.attachment_path
                      ? `eugi-settimana-${String(w.id).padStart(2, "0")}.jpg`
                      : null,
                  }));
                },
              ),
            )
          ).flat(),
        };
        break;
      }
      case "shared":
        check(
          await db
            .from("reports")
            .update({ shared_at: new Date().toISOString(), shared_by: user.id })
            .eq("week_id", b.week),
        );
        break;
      case "settings":
        validateSettings(b.settings, b.questions);
        const previous = check(
          await db.from("settings").select("value").single(),
        ).value;
        if (
          b.settings.start !== previous.start &&
          Date.now() >= Date.parse(previous.start)
        )
          throw Error("Non puoi spostare l’inizio di un anno già avviato");
        check(
          await db.rpc("replace_configuration", {
            p_settings: b.settings,
            p_questions: b.questions,
          }),
        );
        await log("info", "configuration_updated");
        break;
      case "delete": {
        if (profile.role !== "participant" || b.confirm !== "ELIMINA")
          throw Error("Conferma richiesta");
        const folders = check(
          await db.storage.from("weekly-photos").list(user.id, { limit: 1000 }),
        );
        for (const folder of folders) {
          const objects = check(
            await db.storage
              .from("weekly-photos")
              .list(`${user.id}/${folder.name}`, { limit: 1000 }),
          );
          if (objects.length)
            check(
              await db.storage
                .from("weekly-photos")
                .remove(
                  objects.map(
                    (x: any) => `${user.id}/${folder.name}/${x.name}`,
                  ),
                ),
            );
        }
        check(await db.from("reports").delete().gte("week_id", 0));
        check(await db.from("notifications").delete().gte("attempts", 0));
        check(await db.auth.admin.deleteUser(user.id));
        break;
      }
      default:
        throw Error("Azione sconosciuta");
    }
    return Response.json(result, { headers: headers() });
  } catch (e) {
    console.error(String(e));
    return Response.json(
      { error: String(e instanceof Error ? e.message : e) },
      { status: 400, headers: headers() },
    );
  }
});
