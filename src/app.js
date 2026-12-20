import {
  decorateWeek,
  collectOnly,
  rotationSlot,
} from "../supabase/functions/_shared/weekly.js";
import { noUpdateMessage } from "../supabase/functions/_shared/format.js";
import { copyMessage, shareMessage } from "./delivery.js";
import {
  api,
  configured,
  loggedIn,
  login,
  requestCode,
  logout,
  compress,
  base64,
} from "./api.js";
import {
  defaults,
  questions,
  weekAt,
  romeInstant,
  recap,
  validate,
  csv,
  zip,
} from "./core.js";
const $ = (s) => document.querySelector(s),
  app = $("#app");
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const demo = new URLSearchParams(location.search).has("demo");
const presentation =
  demo && new URLSearchParams(location.search).has("present");
const demoStorageKey = presentation ? "eugi-presentation-v1" : "eugi-demo";
let state,
  photoBlob,
  photoPreview,
  draft = {},
  selectedWeek =
    (presentation
      ? undefined
      : Number(new URLSearchParams(location.search).get("week"))) || undefined,
  selectedReport;
let demoNow = new Date("2027-01-08T17:00:00Z");
function notice(message, error = false) {
  const t = $("#toast");
  t.textContent = message;
  t.className = error ? "error" : "";
  t.hidden = false;
  setTimeout(() => (t.hidden = true), 6500);
}
async function run(fn, button) {
  if (button) button.disabled = true;
  try {
    return await fn();
  } catch (e) {
    notice(e.message, true);
  } finally {
    if (button) button.disabled = false;
  }
}
function download(blob, name) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function demoWeeks(settings, qs) {
  return Array.from({ length: settings.weeks }, (_, i) => {
    const d = Date.parse(settings.start) + i * 604800000;
    const date = (n) => new Date(d + n * 86400000).toISOString().slice(0, 10);
    return {
      id: i + 1,
      opens_at: romeInstant(date(0), "00:00"),
      invite_at: romeInstant(date(4), settings.invite),
      reminder_at: romeInstant(date(5), settings.reminder),
      closes_at: romeInstant(date(6), settings.close),
      questions: structuredClone(qs),
    };
  });
}
function demoState() {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(demoStorageKey) || "null");
  } catch {}
  if (
    saved &&
    saved.questions.some(
      (q) =>
        q.id === "available" ||
        (q.id === "group" && q.label === "Hai qualcosa da dire al gruppo?"),
    )
  ) {
    const revise = (qs) => {
      const next = qs
        .filter((q) => q.id !== "available")
        .map((q) =>
          q.id === "best"
            ? { ...q, label: "Highlight della settimana" }
            : q.id === "group"
              ? { ...q, label: "Di qualcosa alla PDB.", required: true }
              : q,
        );
      if (!next.some((q) => q.id === "partners_count"))
        next.splice(
          Math.min(5, next.length),
          0,
          structuredClone(questions.find((q) => q.id === "partners_count")),
        );
      return next;
    };
    saved.questions = revise(saved.questions);
    for (const w of saved.weeks)
      if (Date.parse(w.closes_at) > +demoNow) w.questions = revise(w.questions);
    localStorage.setItem(demoStorageKey, JSON.stringify(saved));
  }
  if (saved) {
    saved.settings.recapMode ??= "year_end";
    for (const id of ["weekly_question", "special_message"]) {
      if (!saved.questions.some((q) => q.id === id))
        saved.questions.push(
          structuredClone(questions.find((q) => q.id === id)),
        );
      for (const w of saved.weeks)
        if (
          Date.parse(w.closes_at) > +demoNow &&
          !w.questions.some((q) => q.id === id)
        )
          w.questions.push(structuredClone(questions.find((q) => q.id === id)));
    }
  }
  const weeks = demoWeeks(defaults, questions);
  return (
    saved || {
      profile: { role: "participant", display_name: "Eugi" },
      settings: structuredClone(defaults),
      questions: structuredClone(questions),
      weeks,
      submissions: [],
      reports: [],
      notifications: [],
      logs: [],
      delivery: { mode: "email", groupRecipients: 0, emailEnabled: false },
    }
  );
}
function persistDemo() {
  localStorage.setItem(demoStorageKey, JSON.stringify(state));
}
async function refresh() {
  state = demo ? demoState() : await api("state");
  state.weeks = state.weeks.map((w) => decorateWeek(w));
  if (collectOnly(state.settings)) state.reports = [];
}
function current() {
  return state.weeks.find(
    (w) =>
      w.id ===
      (selectedWeek || weekAt(demo ? demoNow : new Date(), state.settings)),
  );
}
function submission(id) {
  return state.submissions.find((s) => s.week_id === id);
}
function answersFor(s) {
  return Object.fromEntries(
    (s?.answers || []).map((a) => [a.question_id, a.value]),
  );
}
function dateLabel(date) {
  return new Intl.DateTimeFormat("it-IT", {
    day: "numeric",
    month: "long",
    timeZone: "Europe/Rome",
  }).format(new Date(date));
}
function navigation(active) {
  return `<nav aria-label="Navigazione"><a href="#home" class="${active === "home" ? "active" : ""}">La tua settimana</a>${collectOnly(state.settings) ? "" : `<a href="#history" class="${active === "history" ? "active" : ""}">Il tuo anno <span class="small">${state.submissions.length}</span></a>`}${state.profile.role === "admin" ? `<a href="#admin" class="${active === "admin" ? "active" : ""}">Dashboard</a>` : ""}</nav>`;
}
function demoBar() {
  if (presentation)
    return `<div class="demo presentation-demo"><span>ANTEPRIMA · dati di prova solo su questo dispositivo</span><button class="quiet" id="reset-demo">Ricomincia</button></div>`;
  return demo
    ? `<div class="demo"><span>MODALITÀ DEMO · dati solo su questo browser · nessun invio</span><select id="demo-role" aria-label="Ruolo demo"><option value="participant" ${state.profile.role === "participant" ? "selected" : ""}>Partecipante</option><option value="admin" ${state.profile.role === "admin" ? "selected" : ""}>Amministratore</option></select><input id="demo-date" aria-label="Data simulata" type="datetime-local" value="${demoNow.toISOString().slice(0, 16)}"><button class="quiet" id="reset-demo">Azzera</button></div>`
    : "";
}
function bindDemo() {
  if (!demo) return;
  if (!presentation) {
    $("#demo-role").onchange = (e) => {
      state.profile.role = e.target.value;
      persistDemo();
      location.hash = e.target.value === "admin" ? "admin" : "home";
      render();
    };
    $("#demo-date").onchange = (e) => {
      demoNow = new Date(e.target.value + "Z");
      selectedWeek = null;
      render();
    };
  }
  $("#reset-demo").onclick = async () => {
    localStorage.removeItem(demoStorageKey);
    selectedWeek = undefined;
    await refresh();
    location.hash = "home";
    render();
  };
}
function displayWeek() {
  return (
    selectedWeek ||
    Math.max(
      1,
      Math.min(
        state.settings.weeks,
        weekAt(demo ? demoNow : new Date(), state.settings),
      ),
    )
  );
}
function collectionFields(w) {
  const ordinary = w.questions.filter(
    (q) => !["weekly_question", "special_message"].includes(q.id),
  );
  const weekly = w.questions.find((q) => q.id === "weekly_question"),
    special = w.questions.find((q) => q.id === "special_message");
  const recipient = w.special_recipient;
  return (
    ordinary.map((q, i) => questionField(q, i, draft[q.id])).join("") +
    (weekly
      ? `<section class="weekly-feature"><div class="eyebrow">SOLO QUESTA SETTIMANA</div>${questionField(weekly, 7, draft[weekly.id])}</section>`
      : "") +
    (special
      ? `<section class="special-letter"><div class="eyebrow">UN MESSAGGIO PER UNA PERSONA SOLA</div><div class="recipient-avatar">${recipient?.name ? esc(recipient.name.slice(0, 1).toUpperCase()) : "?"}</div><h2>${esc(recipient?.name || "Il destinatario della settimana")}</h2><p class="small">${recipient?.name ? "Questo messaggio arriverà via email solo a questa persona." : `Posto ${recipient?.slot || rotationSlot(w.id) + 1} di 9 nella rotazione. Nome ed email saranno assegnati prima dell’avvio.`}</p>${questionField(special, 8, draft[special.id])}</section>`
      : "")
  );
}
function collectionAdmin() {
  return `${navigation("admin")}<div class="intro"><div><div class="eyebrow">RACCOLTA RISERVATA</div><h1>Un anno da <em>mettere da parte.</em></h1><p>Promemoria a Eugi, foto e messaggi custoditi, un messaggio personale a turno.</p></div></div><div class="stats"><div class="card"><strong>${state.submissions.length}</strong><p>Settimane salvate</p></div><div class="card"><strong>9</strong><p>Destinatari nella rotazione</p></div><div class="card"><strong>${state.notifications.filter((n) => n.kind === "special" && n.status === "sent").length}</strong><p>Messaggi speciali inviati</p></div></div><section class="card"><h2>La rotazione PDB</h2><p class="small">Nomi ed email saranno configurati insieme. Gli indirizzi non saranno visibili agli altri membri.</p><div class="rotation-grid">${Array.from({ length: 9 }, (_, i) => `<div><span>${String(i + 1).padStart(2, "0")}</span><strong>${esc(state.members?.[i]?.name || "Nome da assegnare")}</strong></div>`).join("")}</div></section><section class="card"><h2>Materiale raccolto</h2><p>Foto, risposte e messaggi salvati. Nessun recap settimanale viene inviato.</p><div class="actions"><button class="btn secondary" id="export-json">Esporta raccolta JSON</button><button class="btn secondary" id="export-csv">Risposte CSV</button><button class="btn secondary" id="export-zip">Foto ZIP</button></div></section><section class="card" id="week-tools"><h2>Controllo della raccolta</h2><div class="actions"><select id="admin-week" aria-label="Seleziona settimana" style="width:auto">${state.weeks.map((w) => `<option value="${w.id}" ${w.id === displayWeek() ? "selected" : ""}>Settimana ${w.id} · ${submission(w.id) ? "salvata" : "in attesa"}</option>`).join("")}</select><button class="btn secondary" id="manual-reminder">Accoda promemoria</button></div><details><summary>Test automazione</summary><input id="sim-date" type="datetime-local" value="2027-01-08T10:00" aria-label="Data simulazione UTC"><button class="btn secondary" id="simulate">Simula senza inviare</button><pre id="simulation" class="recap" hidden></pre></details></section><section class="card"><details><summary>Impostazioni calendario e domande</summary><form id="settings-form"><label for="schedule-json">Calendario</label><textarea id="schedule-json" class="settings-json">${esc(JSON.stringify(state.settings, null, 2))}</textarea><label for="questions-json">Domande</label><textarea id="questions-json" class="settings-json">${esc(JSON.stringify(state.questions, null, 2))}</textarea><button class="btn">Salva impostazioni</button></form></details></section>`;
}
function progress() {
  const n = state.submissions.length;
  return `<div class="card progress-card"><h2>Un anno, con presenza.</h2><p>Ogni settimana, un pezzetto di storia.</p><div class="progress-n">${n.toString().padStart(2, "0")} <span>/ ${state.settings.weeks}</span></div><div class="dots" aria-label="${n} settimane completate su ${state.settings.weeks}">${state.weeks.map((w) => `<span title="Settimana ${w.id}" class="dot ${submission(w.id) ? "done" : ""} ${w.id === current()?.id ? "current" : ""}"></span>`).join("")}</div><div class="legend"><span>● Completata</span><span>□ Questa settimana</span></div></div><div class="aside-note"><h3>◷ &nbsp; Il nostro piccolo appuntamento</h3><p>Hai tempo fino a domenica sera. Bastano pochi minuti per sentirci un po’ più vicini.</p><div class="side-line"></div><h3>♧ &nbsp; Un messaggio, una persona</h3><p>Ogni settimana dedichi un messaggio a una persona diversa: lo riceverà solo lei.</p></div>`;
}
function questionField(q, i, value) {
  let control;
  const attrs = `id="q-${esc(q.id)}" name="${esc(q.id)}" ${q.required ? "required" : ""}`;
  if (q.type === "rating") {
    control = `<input type="hidden" ${attrs} value="${esc(value)}"><div class="rating" role="group" aria-label="${esc(q.label)}">${Array.from(
      { length: (q.max ?? 10) - (q.min ?? 1) + 1 },
      (_, n) => n + (q.min ?? 1),
    )
      .map(
        (n) =>
          `<button type="button" data-rating="${esc(q.id)}" data-value="${n}" aria-pressed="${Number(value) === n}" class="${Number(value) === n ? "selected" : ""}">${n}</button>`,
      )
      .join(
        "",
      )}</div><div class="range-ends"><span>Una settimana difficile</span><span>Alla grande</span></div>`;
  } else if (q.type === "number")
    control = `<input ${attrs} type="number" inputmode="numeric" min="${q.min ?? 0}" max="${q.max ?? Number.MAX_SAFE_INTEGER}" step="1" value="${esc(value)}" placeholder="0">`;
  else if (q.type === "long")
    control = `<textarea ${attrs} maxlength="6000" placeholder="Raccontaci un po’…">${esc(value)}</textarea>`;
  else if (["choice", "yesno"].includes(q.type))
    control = `<select ${attrs}><option value="">Scegli una risposta</option>${(q.type === "yesno" ? ["Sì", "No"] : q.options).map((o) => `<option ${value === o ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
  else
    control = `<input ${attrs} type="${q.type === "date" ? "date" : "text"}" maxlength="6000" value="${esc(value)}" placeholder="Scrivi qui…">`;
  return `<div class="field"><label for="q-${esc(q.id)}"><span class="number">${String(i + 1).padStart(2, "0")}</span>${esc(q.label)}${!q.required ? '<span class="optional">facoltativo</span>' : ""}</label>${control}</div>`;
}
function home() {
  const w = current();
  if (!w)
    return `${navigation("home")}<div class="intro"><div><div class="eyebrow">UN PICCOLO RITUALE DI PRESENZA</div><h1>Un anno per <em>restare vicini.</em></h1><p>${weekAt(demo ? demoNow : new Date(), state.settings) < 1 ? `Si comincia il ${dateLabel(state.weeks[0].opens_at)}.` : "Il nostro anno è terminato. Tutti i tuoi ricordi sono nell’archivio."}</p></div></div><div class="layout"><section class="card empty"><h2>Una settimana alla volta.</h2><p>Riceverai il link al questionario ogni venerdì.</p><a class="btn secondary" href="#history">Sfoglia il tuo anno</a></section><aside>${progress()}</aside></div>`;
  const sub = submission(w.id),
    open =
      +(demo ? demoNow : new Date()) >= Date.parse(w.opens_at) &&
      +(demo ? demoNow : new Date()) < Date.parse(w.closes_at);
  draft = answersFor(sub);
  photoBlob = null;
  if (photoPreview) URL.revokeObjectURL(photoPreview);
  photoPreview = null;
  return `${navigation("home")}<div class="intro"><div><div class="eyebrow">UN PICCOLO RITUALE DI PRESENZA</div><h1>Ciao ${esc(state.profile.display_name)}, <em>come va?</em></h1></div><span class="date-pill">◷ &nbsp; ${dateLabel(w.opens_at)} – ${dateLabel(w.closes_at)}</span></div><div class="layout"><section><div class="card"><div class="card-head"><div><h2>La tua settimana <span class="small">/ ${String(w.id).padStart(2, "0")}</span></h2><span class="small">${open ? "Puoi modificare le risposte fino a domenica alle " + state.settings.close + "." : "Questo questionario è chiuso."}</span></div><span class="badge">${sub ? "✓ Completata" : "● Da raccontare"}</span></div><form id="questionnaire"><fieldset ${!open || state.profile.role === "admin" ? "disabled" : ""} style="border:0;padding:0;margin:0">${collectionFields(w)}<div class="field"><label><span class="number">${String(w.questions.length + 1).padStart(2, "0")}</span>Foto della settimana <span class="optional">una foto, un ricordo</span></label><div class="photo-drop"><div id="photo-preview">${demo && /^data:image\/jpeg;base64,/.test(sub?.photos?.[0]?.path || "") ? `<img class="preview-photo" src="${esc(sub.photos[0].path)}" alt="Foto della settimana salvata"><p class="small">Foto salvata. Puoi sostituirla.</p>` : sub?.photos?.length ? '<span class="small">✓ Foto già caricata. Puoi sostituirla.</span>' : '<span class="symbol">▧</span><strong>Un piccolo scorcio della tua settimana</strong>'}</div><input id="photo-file" type="file" accept="image/*" aria-label="Scegli una foto"><div class="actions" style="justify-content:center"><button type="button" class="quiet" id="camera-button">◎ Scatta una foto</button></div><input id="camera" type="file" accept="image/*" capture="environment" hidden style="display:none"><p>JPEG, PNG, WebP, HEIC · compressa e privata · max 25 MB in ingresso</p></div></div><div class="save-row"><button class="btn" type="submit">Salva la settimana &nbsp; ✓</button></div></fieldset></form></div><div id="review"></div></section><aside>${progress()}</aside></div>`;
}
async function fileChosen(file) {
  photoBlob = await compress(file);
  if (photoPreview) URL.revokeObjectURL(photoPreview);
  photoPreview = URL.createObjectURL(photoBlob);
  $("#photo-preview").innerHTML =
    `<img class="preview-photo" src="${photoPreview}" alt="Anteprima della foto della settimana"><p>Foto pronta · ${Math.round(photoBlob.size / 1024)} KB · metadati rimossi</p>`;
}
function bindHome() {
  if (!$("#questionnaire")) return;
  for (const b of document.querySelectorAll("[data-rating]"))
    b.onclick = () => {
      const id = b.dataset.rating;
      document.getElementById("q-" + id).value = b.dataset.value;
      for (const other of document.querySelectorAll("[data-rating]"))
        if (other.dataset.rating === id) {
          other.classList.toggle("selected", other === b);
          other.setAttribute("aria-pressed", String(other === b));
        }
    };
  $("#photo-file").onchange = (e) => run(() => fileChosen(e.target.files[0]));
  $("#camera").onchange = (e) => run(() => fileChosen(e.target.files[0]));
  $("#camera-button").onclick = () => $("#camera").click();
  $("#questionnaire").onsubmit = (e) => {
    e.preventDefault();
    run(async () => {
      const w = current();
      draft = Object.fromEntries(new FormData(e.target));
      validate(w.questions, draft);
      if (!photoBlob && !submission(w.id)?.photos?.length)
        throw Error("Aggiungi la foto della settimana");
      await save();
    });
  };
  if (presentation && submission(current().id)) {
    $("#review").innerHTML =
      `<section class="card" style="margin-top:24px"><h2>Prova l’email, solo per te.</h2><p class="small">Verranno inviate le risposte e la foto che hai salvato. Nessuna email al gruppo. Verifica prima il tuo indirizzo con un codice.</p><form id="test-email-form"><label for="test-email-address">La tua email di accesso</label><input id="test-email-address" type="email" autocomplete="username" required><div id="test-email-code-step" hidden><label for="test-email-code">Codice ricevuto via email</label><input id="test-email-code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" maxlength="10"></div><button class="btn secondary" type="submit" style="margin-top:16px">Verifica la mia email</button></form></section>`;
    $("#test-email-form").onsubmit = (e) => {
      e.preventDefault();
      run(async () => {
        const address = $("#test-email-address").value.trim();
        if ($("#test-email-code-step").hidden) {
          await requestCode(address);
          $("#test-email-code-step").hidden = false;
          $("#test-email-address").readOnly = true;
          $("#test-email-code").required = true;
          $("#test-email-code").focus();
          $("#test-email-form button").textContent =
            "Invia prova solo a questa email";
          notice(
            "Inserisci il codice ricevuto per inviare la prova solo a te.",
          );
          return;
        }
        await login(address, $("#test-email-code").value);
        const sub = submission(current().id);
        const sent = await api("test_email", {
          week: current().id,
          answers: answersFor(sub),
          image: sub.photos[0].path,
        });
        $("#review").innerHTML =
          `<section class="card" style="margin-top:24px"><h2>Prova inviata.</h2><p>Destinatario unico: ${esc(sent.to)}.</p><p class="small">Le risposte sono nel messaggio e la foto è allegata. Nessun invio al gruppo.</p></section>`;
        notice("Email di prova inviata solo a te.");
      }, e.submitter);
    };
  }
}
async function save() {
  const w = current();
  if (demo) {
    const sub = {
      week_id: w.id,
      submitted_at: new Date().toISOString(),
      answers: Object.entries(draft).map(([question_id, value]) => ({
        question_id,
        value,
      })),
      photos: photoBlob
        ? [
            {
              path: await new Promise((r) => {
                const f = new FileReader();
                f.onload = () => r(f.result);
                f.readAsDataURL(photoBlob);
              }),
            },
          ]
        : submission(w.id)?.photos || [],
    };
    state.submissions = state.submissions
      .filter((s) => s.week_id !== w.id)
      .concat(sub);
    persistDemo();
  } else {
    let p = submission(w.id)?.photos?.[0];
    if (photoBlob)
      p = await api("upload", { week: w.id, image: await base64(photoBlob) });
    await api("submit", { week: w.id, answers: draft, path: p.path });
    await refresh();
  }
  render();
  notice("La tua settimana è salvata. Grazie per esserci!");
}
function history() {
  if (collectOnly(state.settings)) return home();
  return `${navigation("history")}<div class="intro"><div><div class="eyebrow">IL TUO ALBUM, UNA SETTIMANA ALLA VOLTA</div><h1>Un anno di <em>piccole cose.</em></h1><p>${state.submissions.length} aggiornamenti, tutti da ritrovare.</p></div></div>${
    state.submissions.length
      ? `<div class="gallery">${[...state.submissions]
          .reverse()
          .map(
            (s) =>
              `<article class="card"><img data-photo="${esc(s.photos?.[0]?.path || "")}" alt="Foto della settimana ${s.week_id}" loading="lazy"><h3>Settimana ${String(s.week_id).padStart(2, "0")}</h3><p class="small">${esc(answersFor(s).place || dateLabel(s.submitted_at))}</p><button class="quiet" data-view="${s.week_id}">Rileggi la settimana ↗</button></article>`,
          )
          .join("")}</div>`
      : '<div class="card empty"><h2>Le tue storie iniziano qui.</h2><p>La prima foto apparirà dopo il tuo primo aggiornamento.</p></div>'
  }<div id="history-detail"></div><div class="privacy"><details><summary>Privacy e dati personali</summary><p>Le risposte e le foto sono visibili a te e all’amministratore e vengono inviate automaticamente via email ai membri del gruppo configurati. Le copie già consegnate nelle caselle email o condivise altrove non possono essere rimosse da questa applicazione.</p>${state.profile.role === "participant" ? '<button id="delete-data" class="btn danger">Elimina il mio account e tutti i miei dati</button>' : ""}</details></div>`;
}
async function photoUrl(path) {
  return demo ? path : (await api("photo", { path })).url;
}
async function loadPhotos() {
  for (const img of document.querySelectorAll("[data-photo]"))
    if (img.dataset.photo)
      run(async () => {
        img.src = await photoUrl(img.dataset.photo);
      });
}
function bindHistory() {
  for (const b of document.querySelectorAll("[data-view]"))
    b.onclick = () => {
      const w = state.weeks.find((w) => w.id === Number(b.dataset.view)),
        s = submission(w.id);
      $("#history-detail").innerHTML =
        `<div class="card"><h2>Settimana ${w.id}</h2><div class="recap">${esc(recap(w.id, w.questions, answersFor(s)))}</div></div>`;
      $("#history-detail").scrollIntoView({ behavior: "smooth" });
    };
  if ($("#delete-data"))
    $("#delete-data").onclick = (e) =>
      run(async () => {
        const confirm = prompt(
          "Questa operazione elimina definitivamente account, risposte, foto e riepiloghi. Scrivi ELIMINA per confermare.",
        );
        if (confirm !== "ELIMINA") return;
        if (demo) {
          localStorage.removeItem("eugi-demo");
          state = demoState();
          render();
        } else {
          await api("delete", { confirm });
          await logout();
          location.reload();
        }
      }, e.target);
}
function adminPage() {
  if (collectOnly(state.settings)) return collectionAdmin();
  const selected =
    state.weeks.find(
      (w) =>
        w.id ===
        (selectedWeek ||
          Math.max(
            1,
            Math.min(
              state.settings.weeks,
              weekAt(demo ? demoNow : new Date(), state.settings),
            ),
          )),
    ) || state.weeks[0];
  return `${navigation("admin")}<div class="intro"><div><div class="eyebrow">DIETRO LE QUINTE</div><h1>Il nostro anno, <em>a colpo d’occhio.</em></h1><p>Promemoria e recap via email: una volta configurati, partono automaticamente.</p></div><span class="badge">Amministratore</span></div><div class="automation-note"><strong>✉ Recap automatico via email</strong><p>${state.delivery?.emailEnabled ? `Attivo · ${state.delivery.groupRecipients} destinatari del gruppo, più l’amministratore se non già incluso. Foto allegata, indirizzi separati, nessun inoltro richiesto.` : "Invii disattivati durante la configurazione e i test. Imposta RECAP_RECIPIENTS nei segreti del backend e abilita EMAIL_ENABLED solo quando sei pronto."}</p><span class="small">Gli strumenti WhatsApp qui sotto restano facoltativi.</span></div><div class="stats"><div class="card"><strong>${state.submissions.length}</strong><p>Questionari completati</p></div><div class="card"><strong>${state.notifications.filter((n) => n.kind === "recap" && n.status === "sent").length}</strong><p>Recap email inviati</p></div><div class="card"><strong>${state.notifications.filter((n) => ["failed", "uncertain"].includes(n.status)).length}</strong><p>Invii da controllare</p></div></div><div class="card"><div class="card-head"><h2>Le settimane</h2><div class="actions"><button class="quiet" id="export-csv">↓ CSV</button><button class="quiet" id="export-json">↓ JSON</button><button class="quiet" id="export-zip">↓ Foto ZIP</button></div></div><div class="table-wrap" style="max-height:450px"><table><thead><tr><th>Settimana</th><th>Questionario</th><th>Promemoria</th><th>Riepilogo</th><th>Recap email</th><th></th></tr></thead><tbody>${state.weeks
    .map((w) => {
      const r = state.reports.find((r) => r.week_id === w.id),
        n = state.notifications.find(
          (n) => n.week_id === w.id && n.kind === "reminder",
        );
      const recaps = state.notifications.filter(
        (n) => n.week_id === w.id && n.kind === "recap",
      );
      return `<tr><td>${String(w.id).padStart(2, "0")} · ${dateLabel(w.opens_at)}</td><td>${submission(w.id) ? "✓ Completato" : "— In attesa"}</td><td>${esc(n?.status || "—")}</td><td>${r ? "✓ Generato" : "—"}</td><td>${recaps.length ? `${recaps.filter((n) => n.status === "sent").length}/${recaps.length} inviati` : "—"}</td><td><button class="quiet" data-admin-week="${w.id}">Apri ↗</button></td></tr>`;
    })
    .join(
      "",
    )}</tbody></table></div></div><div class="card" id="week-tools"><div class="card-head"><h2>Settimana ${selected.id}</h2><select id="admin-week" aria-label="Seleziona settimana" style="width:auto">${state.weeks.map((w) => `<option value="${w.id}" ${w.id === selected.id ? "selected" : ""}>Settimana ${w.id}</option>`).join("")}</select></div><div class="actions"><button class="btn secondary" id="manual-reminder">Accoda promemoria</button><button class="btn secondary" id="manual-recap">Genera riepilogo finale</button><button class="btn" id="open-recap">Apri riepilogo / anteprima</button></div><div id="recap-panel"></div><details><summary>Laboratorio · anteprima automazione senza invii</summary><p class="small">La simulazione non modifica le date reali, non genera report persistenti e non invia email.</p><div class="actions"><input id="sim-date" type="datetime-local" value="2027-01-10T20:00" aria-label="Data simulazione UTC" style="width:auto"><span class="small">UTC</span><button class="btn secondary" id="simulate">Simula e mostra email</button></div><pre id="simulation" class="recap" hidden></pre></details></div><div class="card"><h2>Impostazioni</h2><p class="small">Le modifiche si applicano alle settimane future non ancora iniziate. Le domande delle settimane aperte e passate rimangono invariate. Data iniziale: lunedì; fuso: Europe/Rome.</p><details><summary>Calendario e domande configurabili</summary><form id="settings-form"><label for="schedule-json"><h3>Calendario (JSON)</h3></label><textarea id="schedule-json" class="settings-json">${esc(JSON.stringify(state.settings, null, 2))}</textarea><label for="questions-json"><h3>Domande (JSON) · short, long, rating, number, choice, yesno, date</h3></label><textarea id="questions-json" class="settings-json">${esc(JSON.stringify(state.questions, null, 2))}</textarea><button class="btn" style="margin-top:16px">Salva impostazioni</button></form></details></div><div class="card"><h2>Invii ed esecuzioni</h2><p class="small">Gli invii “uncertain” richiedono una verifica nella posta del mittente o nel pannello del provider. Non vengono reinviati automaticamente.</p><div class="table-wrap"><table><thead><tr><th>Settimana</th><th>Tipo</th><th>Destinatario</th><th>Stato</th><th>Tentativi</th><th>Errore</th></tr></thead><tbody>${state.notifications.map((n) => `<tr><td>${n.week_id}</td><td>${esc(n.kind)}</td><td>${esc(n.recipient || "—")}</td><td>${esc(n.status)}</td><td>${n.attempts || 0}</td><td>${esc(n.last_error || "—")}</td></tr>`).join("")}</tbody></table></div><details><summary>Log recenti (${state.logs.length})</summary><div class="recap">${state.logs.map((l) => esc(`${l.created_at} · ${l.level} · ${l.event} ${l.detail || ""}`)).join("\n") || "Nessuna esecuzione registrata."}</div></details></div>`;
}
async function action(name, week) {
  if (demo) {
    if (name === "recap") {
      if (!state.reports.some((r) => r.week_id === week)) {
        const w = state.weeks.find((w) => w.id === week),
          s = submission(week);
        state.reports.push({
          week_id: week,
          body: s
            ? recap(week, w.questions, answersFor(s))
            : noUpdateMessage(week),
          photo_path: s?.photos?.[0]?.path,
        });
      }
    } else if (
      name === "reminder" &&
      !state.notifications.some(
        (n) => n.week_id === week && n.kind === "reminder",
      )
    )
      state.notifications.push({
        week_id: week,
        kind: "reminder",
        status: "pending",
        attempts: 0,
      });
    persistDemo();
  } else await api(name, { week });
  await refresh();
  render();
  notice(
    name === "recap"
      ? "Riepilogo generato; email individuali accodate."
      : "Promemoria accodato (una sola volta per settimana).",
  );
}
async function openRecap(id) {
  const w = state.weeks.find((w) => w.id === id),
    s = submission(id);
  selectedReport = state.reports.find((r) => r.week_id === id) || {
    week_id: id,
    body: s ? recap(id, w.questions, answersFor(s)) : noUpdateMessage(id),
    photo_path: s?.photos?.[0]?.path,
  };
  const r = selectedReport;
  $("#recap-panel").innerHTML =
    `<h3>${state.reports.includes(r) ? "Riepilogo finale" : "Anteprima · le risposte possono ancora cambiare"}</h3><div class="recap">${esc(r.body)}</div>${r.photo_path ? `<img style="margin:20px 0" class="preview-photo" data-photo="${esc(r.photo_path)}" alt="Foto del riepilogo">` : ""}<div class="actions" style="margin-top:18px"><button class="btn secondary" id="copy-message">Copia messaggio</button>${r.photo_path ? '<button class="btn secondary" id="download-photo">Scarica foto</button>' : ""}<button class="btn" id="share-whatsapp">Condividi su WhatsApp ↗</button>${state.reports.includes(r) ? `<button class="btn secondary" id="mark-shared">${r.shared_at ? "✓ Invio confermato" : "Conferma invio al gruppo"}</button>` : ""}</div><p class="small">Scegli tu il gruppo. Se la condivisione con foto non è disponibile, scarica la foto e allegala al messaggio in WhatsApp.</p>`;
  $("#copy-message").onclick = (e) =>
    run(async () => {
      await copyMessage(r.body);
      notice("Messaggio copiato");
    }, e.target);
  if ($("#download-photo"))
    $("#download-photo").onclick = (e) =>
      run(
        async () =>
          download(await getPhoto(r.photo_path), `eugi-settimana-${id}.jpg`),
        e.target,
      );
  $("#share-whatsapp").onclick = (e) =>
    run(async () => {
      let file;
      if (r.photo_path)
        file = new File(
          [await getPhoto(r.photo_path)],
          `eugi-settimana-${id}.jpg`,
          { type: "image/jpeg" },
        );
      const delivery = await shareMessage(r.body, file);
      if (delivery !== "text-only") return;
      if (file) notice("Scarica e allega la foto al messaggio.");
    }, e.target);
  if ($("#mark-shared"))
    $("#mark-shared").onclick = (e) =>
      run(async () => {
        if (demo) {
          r.shared_at = new Date().toISOString();
          persistDemo();
        } else await api("shared", { week: id });
        await refresh();
        notice("Invio al gruppo confermato");
        render();
      }, e.target);
  await loadPhotos();
}
async function getPhoto(path) {
  const res = await fetch(await photoUrl(path));
  if (!res.ok) throw Error("Download della foto non riuscito");
  return await res.blob();
}
function bindAdmin() {
  const id = () => Number($("#admin-week").value);
  $("#admin-week").onchange = (e) => {
    selectedWeek = Number(e.target.value);
    render();
  };
  for (const b of document.querySelectorAll("[data-admin-week]"))
    b.onclick = () => {
      selectedWeek = Number(b.dataset.adminWeek);
      render();
      $("#week-tools").scrollIntoView({ behavior: "smooth" });
    };
  $("#manual-reminder").onclick = (e) =>
    run(() => action("reminder", id()), e.target);
  if ($("#manual-recap"))
    $("#manual-recap").onclick = (e) =>
      run(() => action("recap", id()), e.target);
  if ($("#open-recap"))
    $("#open-recap").onclick = (e) => run(() => openRecap(id()), e.target);
  $("#export-json").onclick = () =>
    download(
      new Blob(
        [
          JSON.stringify(
            {
              settings: state.settings,
              weeks: state.weeks,
              submissions: state.submissions,
              reports: state.reports,
            },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
      "eugi-risposte.json",
    );
  $("#export-csv").onclick = () => {
    const rows = [["settimana", "data", "domanda", "risposta"]];
    for (const s of state.submissions) {
      const w = state.weeks.find((w) => w.id === s.week_id),
        a = answersFor(s);
      for (const q of w.questions)
        rows.push([w.id, s.submitted_at, q.label, a[q.id]]);
    }
    download(
      new Blob([csv(rows)], { type: "text/csv;charset=utf-8" }),
      "eugi-risposte.csv",
    );
  };
  $("#export-zip").onclick = (e) =>
    run(async () => {
      const files = [];
      for (const s of state.submissions)
        if (s.photos?.[0])
          files.push({
            name: `settimana-${String(s.week_id).padStart(2, "0")}.jpg`,
            data: await (await getPhoto(s.photos[0].path)).arrayBuffer(),
          });
      download(zip(files), "eugi-foto.zip");
    }, e.target);
  $("#settings-form").onsubmit = (e) => {
    e.preventDefault();
    run(async () => {
      const settings = JSON.parse($("#schedule-json").value),
        qs = JSON.parse($("#questions-json").value);
      const { validateSettings } =
        await import("../supabase/functions/_shared/schedule.js");
      validateSettings(settings, qs);
      if (demo) {
        state.settings = settings;
        state.questions = qs;
        persistDemo();
      } else await api("settings", { settings, questions: qs });
      await refresh();
      render();
      notice("Impostazioni salvate");
    }, e.submitter);
  };
  $("#simulate").onclick = (e) =>
    run(async () => {
      const now = new Date($("#sim-date").value + "Z").toISOString();
      let result;
      if (demo) {
        const { due } =
          await import("../supabase/functions/_shared/schedule.js");
        const w = state.weeks.find((w) => w.id === id());
        result = {
          dryRun: true,
          due: due(w, !!submission(id()), now, state.settings.recapMode),
          email: {
            subject: `Eugi · settimana ${id()}`,
            text: collectOnly(state.settings)
              ? "Raccolta riservata: nessun recap settimanale."
              : recap(id(), w.questions, answersFor(submission(id()))),
          },
        };
      } else result = await api("simulate", { week: id(), now });
      $("#simulation").hidden = false;
      $("#simulation").textContent = JSON.stringify(result, null, 2);
    }, e.target);
}
function render() {
  const requestedRoute = location.hash.slice(1) || "home";
  const route =
    requestedRoute === "quotes" ||
    (requestedRoute === "history" && collectOnly(state.settings))
      ? "home"
      : requestedRoute;
  app.innerHTML =
    demoBar() +
    (route === "admin" && state.profile.role === "admin"
      ? adminPage()
      : route === "history"
        ? history()
        : home());
  bindDemo();
  if (route === "admin" && state.profile.role === "admin") {
    bindAdmin();
    if (
      !collectOnly(state.settings) &&
      new URLSearchParams(location.search).has("week")
    )
      run(() => openRecap(Number($("#admin-week").value)));
  } else if (route === "history") {
    bindHistory();
    loadPhotos();
  } else bindHome();
}
function loginPage() {
  app.innerHTML = `<div class="login"><div class="welcome-art"><img src="assets/buddha.svg" alt="Buddha in meditazione" width="160" height="160"></div><div class="eyebrow">52 SETTIMANE DI PRESENZA E AMICIZIA</div><h1>Fermati un momento.<br><em>Ritroviamoci qui.</em></h1><p>Un respiro, una foto e la tua settimana da condividere.</p>${configured ? `<form id="login-form"><label for="email">Email</label><input id="email" type="email" required autocomplete="username"><div id="otp-step" hidden><label for="code">Codice ricevuto via email</label><input id="code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" maxlength="10"></div><button class="btn" id="login-button">Ricevi il codice di accesso ↗</button><p class="small">Accesso riservato agli account invitati.<br>Per recuperare l’accesso contatta l’amministratore.</p></form>` : `<div class="card"><h3>Il tuo spazio è quasi pronto.</h3><p class="small">Configura le chiavi pubbliche Supabase in config.js seguendo il README.</p></div>`}<p class="small"><a href="?demo=1">Esplora la demo locale ↗</a></p></div>`;
  if ($("#login-form"))
    $("#login-form").onsubmit = (e) => {
      e.preventDefault();
      run(async () => {
        if ($("#otp-step").hidden) {
          await requestCode($("#email").value);
          $("#otp-step").hidden = false;
          $("#email").readOnly = true;
          $("#code").required = true;
          $("#code").focus();
          $("#login-button").textContent = "Entra nel tuo spazio ↗";
          notice("Controlla la tua email e inserisci il codice.");
          return;
        }
        await login($("#email").value, $("#code").value);
        await start();
      }, e.submitter);
    };
}
async function start() {
  if (!demo && !loggedIn()) {
    loginPage();
    return;
  }
  app.innerHTML = '<div class="loading">Apriamo il tuo spazio…</div>';
  try {
    await refresh();
    $("#logout").hidden = demo;
    render();
  } catch (e) {
    loginPage();
    notice(e.message, true);
  }
}
$("#logout").onclick = () =>
  run(async () => {
    await logout();
    state = null;
    $("#logout").hidden = true;
    loginPage();
  });
window.addEventListener("hashchange", () => {
  if (state) render();
});
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("./sw.js").catch(() => {});
await start();
