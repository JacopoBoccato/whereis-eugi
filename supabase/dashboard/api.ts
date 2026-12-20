// @ts-nocheck -- Generated JavaScript; typed source: functions/api/index.ts.
// Rebuild with npm run bundle:edge. No credentials are included.
// supabase/functions/_shared/mail-transport.js
var MailDeliveryError = class extends Error {
  constructor(message2, retrySafe) {
    super(message2);
    this.name = "MailDeliveryError";
    this.retrySafe = retrySafe;
  }
};
function mailProvider(env2) {
  const provider = (env2("MAIL_PROVIDER") || "resend").trim().toLowerCase();
  if (![
    "gmail",
    "resend"
  ].includes(provider)) throw Error("MAIL_PROVIDER deve essere gmail o resend.");
  return provider;
}
function sendingAddress(env2) {
  return env2("EMAIL_FROM") || (mailProvider(env2) === "gmail" && env2("GMAIL_USER") ? `PDB <${env2("GMAIL_USER").trim()}>` : "");
}
function mailbox(value) {
  if (typeof value !== "string" || /[\r\n]/.test(value)) throw Error("Indirizzo mittente non valido.");
  const address = (value.match(/<([^<>]+)>\s*$/)?.[1] || value).trim().toLowerCase();
  if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(address)) throw Error("Indirizzo mittente non valido.");
  return address;
}
function gmailOptions(env2) {
  const user = mailbox(env2("GMAIL_USER"));
  if (!/@(?:gmail|googlemail)\.com$/.test(user)) throw Error("GMAIL_USER deve essere l\u2019account Gmail dedicato.");
  const pass = env2("GMAIL_APP_PASSWORD").replace(/\s/g, "");
  if (!/^[a-zA-Z]{16}$/.test(pass)) throw Error("Configura la password per le app Gmail di 16 caratteri nei segreti Edge.");
  if (mailbox(sendingAddress(env2)) !== user) throw Error("EMAIL_FROM deve corrispondere a GMAIL_USER.");
  return {
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: {
      user,
      pass
    },
    tls: {
      minVersion: "TLSv1.2"
    },
    connectionTimeout: 1e4,
    greetingTimeout: 1e4,
    socketTimeout: 2e4,
    logger: false,
    debug: false,
    disableFileAccess: true,
    disableUrlAccess: true
  };
}
function smtpRetrySafe(error) {
  const response = Number(error?.responseCode);
  if (Number.isInteger(response) && response >= 400 && response <= 599) return true;
  const command = String(error?.command || "").toUpperCase();
  return [
    "CONN",
    "EHLO",
    "HELO",
    "STARTTLS",
    "MAIL FROM",
    "RCPT TO"
  ].includes(command) || command.startsWith("AUTH");
}
function failureStatus(provider, error, started = false) {
  return provider === "gmail" && started && error?.retrySafe !== true ? "uncertain" : "failed";
}
async function defaultSmtpFactory(options) {
  const { default: nodemailer } = await import("npm:nodemailer@10.6.7");
  return nodemailer.createTransport(options);
}
async function createMailSender(env2, { smtpFactory = defaultSmtpFactory, fetchImpl = globalThis.fetch } = {}) {
  const provider = mailProvider(env2);
  if (provider === "resend") {
    const key = env2("RESEND_API_KEY");
    if (!key) throw Error("Configura RESEND_API_KEY nei segreti Edge.");
    return {
      provider,
      async send(notification, payload2) {
        try {
          const response = await fetchImpl("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${key}`,
              "Content-Type": "application/json",
              "Idempotency-Key": notification.key
            },
            body: JSON.stringify(payload2),
            signal: AbortSignal.timeout(15e3)
          });
          if (!response.ok) throw new MailDeliveryError(`Resend: invio rifiutato (HTTP ${response.status}).`, true);
          const result = await response.json();
          if (!result.id) throw new MailDeliveryError("Resend: ricevuta non valida.", true);
          return {
            id: result.id
          };
        } catch (error) {
          if (error instanceof MailDeliveryError) throw error;
          throw new MailDeliveryError("Resend: connessione interrotta; nuovo tentativo con la stessa chiave.", true);
        }
      }
    };
  }
  const options = gmailOptions(env2), transport = await smtpFactory(options);
  return {
    provider,
    async send(notification, payload2) {
      if (!Array.isArray(payload2.to) || payload2.to.length !== 1) throw new MailDeliveryError("Gmail: \xE8 richiesto un destinatario per messaggio.", true);
      const to = mailbox(payload2.to[0]);
      if (mailbox(payload2.from || sendingAddress(env2)) !== options.auth.user) throw new MailDeliveryError("Gmail: mittente diverso dall\u2019account dedicato.", true);
      if (!/^[a-zA-Z0-9_-]{1,100}$/.test(notification.id)) throw new MailDeliveryError("Identificatore notifica non valido.", true);
      const id = `<eugi-${notification.id}@gmail.com>`;
      try {
        const message2 = {
          from: payload2.from || sendingAddress(env2),
          to: [
            to
          ],
          envelope: {
            from: options.auth.user,
            to: [
              to
            ]
          },
          subject: payload2.subject,
          text: payload2.text,
          html: payload2.html,
          messageId: id,
          disableFileAccess: true,
          disableUrlAccess: true,
          attachments: (payload2.attachments || []).map((a) => ({
            filename: a.filename,
            content: a.content,
            encoding: "base64"
          }))
        };
        const result = await transport.sendMail(message2);
        if (!result.accepted?.length || result.rejected?.length) throw new MailDeliveryError("Gmail: messaggio non accettato dal destinatario.", true);
        return {
          id: result.messageId || id
        };
      } catch (error) {
        if (error instanceof MailDeliveryError) throw error;
        const safe = smtpRetrySafe(error);
        const code = Number(error?.responseCode);
        throw new MailDeliveryError(`Gmail SMTP: ${Number.isInteger(code) ? `risposta ${code}` : "connessione interrotta"}. ${safe ? "Verifica account e password per le app." : "Esito incerto: controlla Posta inviata prima di reinviare."}`, safe);
      }
    }
  };
}

// supabase/functions/_shared/quotes.js
var weeklyQuotes = Object.freeze([
  {
    week: 1,
    verse: 5,
    text: "L\u2019odio non si placa con l\u2019odio: si placa con l\u2019amore."
  },
  {
    week: 2,
    verse: 2,
    text: "Quando parli e agisci con mente limpida, la felicit\xE0 ti segue come un\u2019ombra fedele."
  },
  {
    week: 3,
    verse: 25,
    text: "Con impegno, attenzione e disciplina, il saggio costruisce un\u2019isola che nessuna piena pu\xF2 sommergere."
  },
  {
    week: 4,
    verse: 33,
    text: "Come chi costruisce frecce ne raddrizza l\u2019asta, il saggio raddrizza la propria mente inquieta."
  },
  {
    week: 5,
    verse: 35,
    text: "Una mente difficile da trattenere pu\xF2 essere educata: una mente educata porta felicit\xE0."
  },
  {
    week: 6,
    verse: 36,
    text: "Custodisci la mente, sottile e sfuggente: una mente ben custodita porta felicit\xE0."
  },
  {
    week: 7,
    verse: 49,
    text: "Come l\u2019ape prende il nettare senza danneggiare colore e profumo del fiore, cos\xEC il saggio attraversi il villaggio."
  },
  {
    week: 8,
    verse: 50,
    text: "Non soffermarti sulle mancanze altrui: osserva ci\xF2 che tu stesso fai e trascuri."
  },
  {
    week: 9,
    verse: 51,
    text: "Le belle parole senza azioni sono come un fiore dai bei colori, ma senza profumo."
  },
  {
    week: 10,
    verse: 52,
    text: "Le belle parole accompagnate dalle azioni sono come un fiore ricco di colore e profumo."
  },
  {
    week: 11,
    verse: 53,
    text: "Come da molti fiori si intrecciano ghirlande, cos\xEC in una vita si possono compiere molte buone azioni."
  },
  {
    week: 12,
    verse: 54,
    text: "Il profumo dei fiori non va controvento; quello di chi agisce bene si diffonde in ogni direzione."
  },
  {
    week: 13,
    verse: 55,
    text: "Tra tutti i profumi, quello della virt\xF9 non ha eguali."
  },
  {
    week: 14,
    verse: 63,
    text: "Chi riconosce la propria stoltezza \xE8 gi\xE0, almeno in questo, saggio."
  },
  {
    week: 15,
    verse: 68,
    text: "\xC8 ben compiuta l\u2019azione di cui non ci si pente e il cui frutto si accoglie con gioia."
  },
  {
    week: 16,
    verse: 78,
    text: "Cerca l\u2019amicizia di persone virtuose e la compagnia di chi coltiva il bene."
  },
  {
    week: 17,
    verse: 80,
    text: "Chi scava canali guida l\u2019acqua, chi lavora il legno lo modella: i saggi formano se stessi."
  },
  {
    week: 18,
    verse: 81,
    text: "Come una roccia salda non \xE8 scossa dal vento, il saggio non vacilla tra biasimo e lode."
  },
  {
    week: 19,
    verse: 82,
    text: "Ascoltando l\u2019insegnamento, i saggi diventano sereni come un lago profondo, limpido e quieto."
  },
  {
    week: 20,
    verse: 83,
    text: "Nella gioia e nel dolore, il saggio non si lascia trascinare dall\u2019esaltazione o dall\u2019abbattimento."
  },
  {
    week: 21,
    verse: 96,
    text: "Chi trova libert\xE0 attraverso la comprensione rende quieti pensieri, parole e azioni."
  },
  {
    week: 22,
    verse: 100,
    text: "Meglio una sola parola che porti pace di mille parole prive di significato."
  },
  {
    week: 23,
    verse: 103,
    text: "Pi\xF9 grande di chi vince mille battaglie \xE8 chi conquista se stesso."
  },
  {
    week: 24,
    verse: 109,
    text: "In chi saluta con rispetto e onora gli anziani crescono vita, bellezza, felicit\xE0 e forza."
  },
  {
    week: 25,
    verse: 158,
    text: "Prima orienta te stesso verso ci\xF2 che \xE8 giusto; poi insegna agli altri."
  },
  {
    week: 26,
    verse: 159,
    text: "Diventa tu stesso ci\xF2 che insegni agli altri: governare se stessi \xE8 difficile."
  },
  {
    week: 27,
    verse: 160,
    text: "Tu sei il tuo stesso sostegno: chi altro potrebbe esserlo al posto tuo?"
  },
  {
    week: 28,
    verse: 165,
    text: "La purificazione dipende da te: nessuno pu\xF2 compierla al tuo posto."
  },
  {
    week: 29,
    verse: 168,
    text: "Destati, non vivere nella negligenza: percorri la via di una condotta buona."
  },
  {
    week: 30,
    verse: 172,
    text: "Chi prima era distratto e poi diventa attento illumina il mondo come la luna libera dalle nuvole."
  },
  {
    week: 31,
    verse: 177,
    text: "Il saggio si rallegra della generosit\xE0."
  },
  {
    week: 32,
    verse: 183,
    text: "Non fare il male, coltiva il bene, purifica la mente: questo \xE8 l\u2019insegnamento dei risvegliati."
  },
  {
    week: 33,
    verse: 184,
    text: "La pazienza \xE8 la pi\xF9 alta disciplina: chi ferisce gli altri non vive da vero asceta."
  },
  {
    week: 34,
    verse: 185,
    text: "Non insultare, non ferire, vivi con misura e coltiva la meditazione."
  },
  {
    week: 35,
    verse: 194,
    text: "Gioioso \xE8 il sorgere dei risvegliati; gioiose sono l\u2019armonia della comunit\xE0 e la pratica condivisa."
  },
  {
    week: 36,
    verse: 197,
    text: "Viviamo felici, senza odio, anche tra coloro che ci odiano."
  },
  {
    week: 37,
    verse: 199,
    text: "Viviamo felici, liberi dall\u2019avidit\xE0, anche in mezzo all\u2019avidit\xE0."
  },
  {
    week: 38,
    verse: 201,
    text: "La vittoria genera ostilit\xE0 e la sconfitta dolore: vive felice chi lascia andare entrambe."
  },
  {
    week: 39,
    verse: 202,
    text: "Non c\u2019\xE8 felicit\xE0 pi\xF9 alta della pace."
  },
  {
    week: 40,
    verse: 204,
    text: "La salute \xE8 il dono pi\xF9 grande; l\u2019appagamento, la ricchezza migliore; la fiducia, il legame migliore."
  },
  {
    week: 41,
    verse: 205,
    text: "Chi assapora la dolcezza della solitudine e della quiete gusta la gioia dell\u2019insegnamento."
  },
  {
    week: 42,
    verse: 208,
    text: "Segui chi \xE8 saggio, paziente e retto, come la luna segue il cammino delle stelle."
  },
  {
    week: 43,
    verse: 217,
    text: "Chi coltiva virt\xF9 e comprensione, agisce con giustizia e dice il vero, \xE8 caro al mondo."
  },
  {
    week: 44,
    verse: 221,
    text: "Lascia la rabbia, abbandona l\u2019orgoglio, sciogli i legami dell\u2019attaccamento."
  },
  {
    week: 45,
    verse: 222,
    text: "Chi trattiene la collera che sorge guida davvero il proprio carro; gli altri tengono soltanto le redini."
  },
  {
    week: 46,
    verse: 223,
    text: "Vinci la collera con l\u2019amore, il male con il bene, l\u2019avarizia con il dono e la menzogna con la verit\xE0."
  },
  {
    week: 47,
    verse: 224,
    text: "Di\u2019 la verit\xE0, non cedere alla rabbia e dona quando ti viene chiesto, anche se hai poco."
  },
  {
    week: 48,
    verse: 228,
    text: "Non \xE8 mai esistita, n\xE9 esister\xE0, una persona sempre biasimata o sempre lodata."
  },
  {
    week: 49,
    verse: 234,
    text: "Saggi sono coloro che custodiscono il corpo, la parola e la mente."
  },
  {
    week: 50,
    verse: 276,
    text: "L\u2019impegno spetta a te: i risvegliati possono soltanto indicare la via."
  },
  {
    week: 51,
    verse: 277,
    text: "Tutte le cose composte sono impermanenti: comprenderlo apre la via alla purificazione."
  },
  {
    week: 52,
    verse: 290,
    text: "Se rinunciando a una piccola gioia ne scorgi una pi\xF9 grande, abbi la saggezza di scegliere la pi\xF9 grande."
  }
].map((q) => Object.freeze(q)));
function quoteForWeek(week = 1) {
  const value = Number(week);
  const index = Number.isInteger(value) && value > 0 ? (value - 1) % weeklyQuotes.length : 0;
  return weeklyQuotes[index];
}
function quoteAttribution(quote) {
  return `Buddha \xB7 Dhammapada, v. ${quote.verse}`;
}
function withWeeklyQuote(body, week) {
  const quote = quoteForWeek(week);
  const footer = `

\u2638 Il pensiero della settimana
\u201C${quote.text}\u201D
\u2014 ${quoteAttribution(quote)}`;
  return body.endsWith(footer) ? body : body + footer;
}
function noUpdateMessage(week) {
  return withWeeklyQuote(`Settimana ${week}: nessun aggiornamento ricevuto.`, week);
}

// supabase/functions/_shared/email.js
function recipientList(raw = "") {
  const recipients = [
    ...new Set(raw.split(/[,;\n]/).map((s) => s.trim().toLowerCase()).filter(Boolean))
  ];
  if (recipients.length > 49) throw Error("Massimo 49 destinatari del gruppo per restare entro la quota giornaliera gratuita.");
  for (const email of recipients) if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) throw Error("Indirizzo destinatario non valido nei segreti del backend.");
  return recipients;
}
async function recapJobs({ week, report: report2, from, adminEmail, groupRecipients, appUrl, userId }) {
  const admins = recipientList(adminEmail);
  if (admins.length !== 1) throw Error("Configura un solo ADMIN_EMAIL.");
  const admin = admins[0];
  const group = recipientList(groupRecipients);
  const recipients = [
    .../* @__PURE__ */ new Set([
      ...group,
      admin
    ])
  ];
  return await Promise.all(recipients.map(async (email) => {
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(email))), (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 24);
    const text = report2.body + (email === admin ? `

Foto e archivio privato (accesso amministratore): ${appUrl}?week=${week}#admin` : "");
    return {
      user_id: userId,
      week_id: week,
      kind: "recap",
      key: email === admin ? `week-${week}-recap` : `week-${week}-recap-${hash}`,
      attachment_path: report2.photo_path || null,
      payload: {
        from,
        to: [
          email
        ],
        subject: `Eugi \xB7 riepilogo settimana ${week}`,
        text,
        html: recapHtml(text, week, !!report2.photo_path)
      }
    };
  }));
}
function mailWithPhoto(payload2, bytes, week) {
  if (!bytes) return payload2;
  let binary = "";
  for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return {
    ...payload2,
    attachments: [
      {
        filename: `eugi-settimana-${String(week).padStart(2, "0")}.jpg`,
        content: btoa(binary)
      }
    ]
  };
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[c]);
}
function recapHtml(text, week, hasPhoto = false) {
  const marker = "\n\n\u2638 Il pensiero della settimana";
  const index = text.lastIndexOf(marker);
  const body = index < 0 ? text : text.slice(0, index);
  const thought = index < 0 ? "" : text.slice(index + marker.length).trim();
  const format = (s) => escapeHtml(s).replace(/^\*([^*\n]+)\*$/gm, "<strong>$1</strong>").replace(/\n/g, "<br>");
  return `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;padding:24px 12px;background:#f6efe3;color:#48382e;font-family:Arial,sans-serif"><table role="presentation" style="width:100%;max-width:620px;margin:auto;border-collapse:separate;border-spacing:0;background:#fffcf5;border:1px solid #e6d9c5;border-radius:20px;overflow:hidden"><tr><td style="padding:28px 30px;background:#683e2f;color:#f6e5ba"><div style="font-size:30px;margin-bottom:12px">\u2638</div><div style="font-size:11px;letter-spacing:2px">PRESENZA E AMICIZIA \xB7 SETTIMANA ${Number(week)}</div><h1 style="font:normal 30px Georgia,serif;margin:14px 0 0">Dove sei, Eugi?</h1></td></tr><tr><td style="padding:28px 30px;font-size:15px;line-height:1.8;overflow-wrap:anywhere">${format(body)}${hasPhoto ? '<p style="font-size:12px;color:#846a48;border-top:1px solid #e6d9c5;padding-top:18px">La foto della settimana \xE8 allegata a questa email.</p>' : ""}</td></tr>${thought ? `<tr><td style="padding:24px 30px;background:#f5e7c9;border-top:1px solid #e1cc9e"><div style="font-size:10px;letter-spacing:1.5px;color:#946927;margin-bottom:14px">\u2638 IL PENSIERO DELLA SETTIMANA</div><div style="font:italic 20px/1.6 Georgia,serif;color:#68472a">${format(thought)}</div></td></tr>` : ""}</table></body></html>`;
}

// supabase/functions/_shared/weekly-mail.js
function weeklyMailKey(week, memberId) {
  return `week-${week}-pdb-${memberId}`;
}
function weeklyMailJobs({ week, members, submission, from, userId }) {
  const special = submission?.answers?.find((a) => a.question_id === "special_message")?.value;
  return members.map((member) => {
    const personal = submission?.special_recipient_id === member.id && typeof special === "string" && special.trim();
    const body = withWeeklyQuote(personal ? `Ciao ${member.name},

Eugi ti ha lasciato un messaggio speciale:

${special}` : `Ciao ${member.name},

Il pensiero di questa settimana per la PDB.`, week);
    return {
      user_id: userId,
      week_id: week,
      kind: personal ? "special" : "wisdom",
      key: weeklyMailKey(week, member.id),
      payload: {
        from,
        to: [
          member.email
        ],
        subject: personal ? `Un messaggio di Eugi per ${member.name}` : `PDB \xB7 il pensiero della settimana ${week}`,
        text: body,
        html: recapHtml(body, week, false)
      }
    };
  });
}

// supabase/functions/_shared/weekly.js
var weeklyPrompts = Object.freeze([
  "Quale piccola cosa vuoi portarti in questo nuovo anno?",
  "Quale abitudine vorresti cambiare, anche solo un po\u2019?",
  "Che cosa ti ha fatto ridere davvero questa settimana?",
  "Quale posto ti ha fatto sentire a casa?",
  "Quale canzone descrive meglio questi giorni?",
  "Quale cosa hai rimandato e vorresti finalmente fare?",
  "Quale gesto gentile hai ricevuto di recente?",
  "Quale ricordo con la PDB ti \xE8 tornato in mente?",
  "Che cosa hai imparato su di te questo mese?",
  "Quale giornata rifaresti identica?",
  "Che cosa ti ha sorpreso di pi\xF9 ultimamente?",
  "Quale piccolo traguardo merita di essere festeggiato?",
  "Con chi hai fatto la chiacchierata pi\xF9 bella del mese?",
  "Quale cosa nuova vorresti provare questa primavera?",
  "Che cosa ti aiuta a staccare quando la settimana pesa?",
  "Quale profumo, sapore o suono ti ha riportato un ricordo?",
  "Quale consiglio daresti al te stesso di un anno fa?",
  "Quale oggetto racconta qualcosa di te in questo momento?",
  "Che cosa hai fatto questa settimana solo per il gusto di farlo?",
  "Quale viaggio vorresti organizzare con la PDB?",
  "Quale pensiero ti occupa la testa pi\xF9 spesso in questi giorni?",
  "Quale persona ti ha insegnato qualcosa senza saperlo?",
  "Quale imprevisto si \xE8 trasformato in una bella occasione?",
  "Quale cosa semplice rende migliore la tua giornata?",
  "Che cosa vorresti lasciare andare prima dell\u2019estate?",
  "A met\xE0 anno, di che cosa vai pi\xF9 fiero?",
  "Quale sarebbe la tua giornata estiva ideale?",
  "Quale luogo vorresti farci conoscere?",
  "Quale serata della PDB meriterebbe un bis?",
  "Quale cosa ti riesce meglio di quanto pensassi?",
  "Che cosa ti ha fatto cambiare idea di recente?",
  "Quale momento vorresti mettere in una bottiglia e conservare?",
  "Quale cibo assocerai a questa estate?",
  "Quale messaggio ti ha fatto piacere ricevere?",
  "Che cosa vorresti riprendere dopo le vacanze?",
  "Quale piccola sfida ti scegli per settembre?",
  "Quale incontro ti ha lasciato qualcosa?",
  "Quale paura si \xE8 rivelata pi\xF9 piccola del previsto?",
  "Che cosa vorresti che gli amici capissero meglio di te?",
  "Quale film, libro o serie consiglieresti alla PDB?",
  "Quale cosa hai fatto per la prima volta quest\u2019anno?",
  "Che cosa ti fa sentire parte del gruppo, anche da lontano?",
  "Quale qualit\xE0 apprezzi di pi\xF9 nei tuoi amici?",
  "Quale momento ordinario si \xE8 rivelato speciale?",
  "Quale cosa ti fa stare bene quando fuori piove?",
  "Che cosa vorresti fare insieme prima che finisca l\u2019anno?",
  "Quale scelta di quest\u2019anno rifaresti subito?",
  "Quale persona vorresti ringraziare e per che cosa?",
  "Quale foto di quest\u2019anno racconteresti a qualcuno che non c\u2019era?",
  "Che cosa vuoi portarti nell\u2019anno prossimo?",
  "Quale titolo daresti al tuo anno con la PDB?",
  "Quale momento di quest\u2019anno vorresti rivivere con tutti noi?"
]);
function weeklyPrompt(week) {
  return weeklyPrompts[(Math.max(1, Number(week) || 1) - 1) % 52];
}
function rotationSlot(week) {
  return (Math.max(1, Number(week) || 1) - 1) % 9;
}
function pdbMembers(raw = "", excludedEmail = "") {
  if (!raw.trim()) return [];
  const members = JSON.parse(raw);
  if (!Array.isArray(members) || members.length !== 9) throw Error("PDB_MEMBERS deve contenere esattamente 9 destinatari, senza Eugi.");
  const ids = /* @__PURE__ */ new Set(), emails = /* @__PURE__ */ new Set();
  for (const m of members) {
    if (!/^[a-zA-Z0-9_-]{1,60}$/.test(m.id || "") || ids.has(m.id) || typeof m.name !== "string" || !m.name.trim() || m.name.length > 100 || !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(m.email || "") || emails.has(m.email.toLowerCase())) throw Error("Lista PDB non valida: controlla nomi, ID e email univoci.");
    if (m.email.trim().toLowerCase() === excludedEmail.trim().toLowerCase() || m.name.trim().toLowerCase() === "eugi") throw Error("Eugi non pu\xF2 essere un destinatario della rotazione.");
    ids.add(m.id);
    emails.add(m.email.toLowerCase());
  }
  return members;
}
function memberForWeek(members, week) {
  return members[rotationSlot(week)] || null;
}
function collectOnly(settings) {
  return settings?.recapMode !== "weekly";
}
function decorateWeek(week, members = []) {
  const member = memberForWeek(members, week.id);
  return {
    ...week,
    special_recipient: member ? {
      id: member.id,
      name: member.name,
      slot: rotationSlot(week.id) + 1
    } : week.special_recipient || {
      id: member?.id || `member-${String(rotationSlot(week.id) + 1).padStart(2, "0")}`,
      name: member?.name || null,
      slot: rotationSlot(week.id) + 1
    },
    questions: week.questions.map((q) => q.id === "weekly_question" ? {
      ...q,
      label: weeklyPrompt(week.id)
    } : q)
  };
}

// supabase/functions/api/index.ts
import { createClient } from "npm:@supabase/supabase-js@2.49.8";

// supabase/functions/_shared/format.js
function formatRecap(week, questions, answers) {
  return `*Una settimana di Eugi \xB7 ${week}*

` + questions.map((q) => `*${q.label}*
${answers[q.id] ?? "\u2014"}`).join("\n\n");
}

// supabase/functions/_shared/schedule.js
function due(week, submitted, now, recapMode = "weekly") {
  const t = +new Date(now);
  const result = [];
  if (t >= +new Date(week.closes_at)) return recapMode === "weekly" ? [
    "recap"
  ] : [];
  if (t >= +new Date(week.invite_at)) result.push("invite");
  if (!submitted && t >= +new Date(week.reminder_at)) result.push("reminder");
  return result;
}
function validateSettings(s, qs) {
  if (s.timezone !== "Europe/Rome" || !Number.isInteger(s.weeks) || s.weeks < 1 || s.weeks > 104) throw Error("Durata o fuso orario non valido");
  for (const k of [
    "start",
    "end"
  ]) if (!/^\d{4}-\d{2}-\d{2}$/.test(s[k]) || isNaN(Date.parse(s[k]))) throw Error("Data non valida");
  if (new Date(s.start).getUTCDay() !== 1) throw Error("La data iniziale deve essere un luned\xEC");
  if (s.end < s.start || Date.parse(s.end) < Date.parse(s.start) + (s.weeks * 7 - 1) * 864e5) throw Error("La data finale deve comprendere tutte le settimane");
  for (const k of [
    "invite",
    "reminder",
    "close"
  ]) if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s[k])) throw Error("Orario non valido");
  if (!Array.isArray(qs) || !qs.length || qs.length > 30) throw Error("Configura da 1 a 30 domande");
  const ids = /* @__PURE__ */ new Set();
  for (const q of qs) {
    if (!/^[a-z][a-z0-9_]{0,40}$/.test(q.id) || ids.has(q.id) || !q.label || q.label.length > 300 || ![
      "short",
      "long",
      "rating",
      "number",
      "choice",
      "yesno",
      "date"
    ].includes(q.type)) throw Error("Domanda non valida");
    ids.add(q.id);
    if (q.type === "number" && (q.min != null && (!Number.isSafeInteger(q.min) || q.min < 0) || q.max != null && (!Number.isSafeInteger(q.max) || q.max < (q.min ?? 0)))) throw Error("Intervallo numerico non valido");
    if (q.type === "choice" && (!Array.isArray(q.options) || !q.options.length || q.options.some((x) => typeof x !== "string"))) throw Error("Opzioni mancanti");
    if (q.type === "rating" && (!Number.isInteger(q.min) || !Number.isInteger(q.max) || q.min >= q.max || q.max - q.min > 20)) throw Error("Intervallo non valido");
  }
  return true;
}

// supabase/functions/_shared/logic.js
function message(week, questions, answers) {
  return withWeeklyQuote(formatRecap(week, questions, answers), week);
}

// supabase/functions/_shared/test-email.js
function personalTestMail({ from, recipient, week, questions, answers, image }) {
  if (!Number.isInteger(week) || week < 1 || week > 104) throw Error("Settimana non valida.");
  if (!answers || typeof answers !== "object" || Array.isArray(answers)) throw Error("Risposte non valide.");
  for (const q of questions) {
    const value = answers[q.id];
    if (q.required && (value == null || String(value).trim() === "")) throw Error(`Completa la risposta: ${q.label}`);
    if (value != null && (![
      "string",
      "number"
    ].includes(typeof value) || String(value).length > 6e3)) throw Error("Risposta non valida o troppo lunga.");
  }
  if (typeof image !== "string" || image.length > 2000030 || !image.startsWith("data:image/jpeg;base64,")) throw Error("Salva prima una foto JPEG nel questionario.");
  let photo;
  try {
    photo = Uint8Array.from(atob(image.slice("data:image/jpeg;base64,".length)), (c) => c.charCodeAt(0));
  } catch {
    throw Error("Foto non valida.");
  }
  if (photo.length > 15e5 || photo[0] !== 255 || photo[1] !== 216 || photo[2] !== 255) throw Error("Foto JPEG non valida o troppo grande.");
  const text = "PROVA PERSONALE \xB7 Questa email \xE8 stata inviata solo a te.\n\n" + formatRecap(week, questions, answers);
  const payload2 = {
    from,
    to: [
      recipient
    ],
    subject: `PDB \xB7 prova personale \xB7 settimana ${week}`,
    text,
    html: recapHtml(text, week, true)
  };
  return {
    payload: payload2,
    withPhoto: mailWithPhoto(payload2, photo, week)
  };
}

// supabase/functions/api/index.ts
var env = (k) => Deno.env.get(k) || "";
var db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: {
    persistSession: false
  }
});
var origin = () => new URL(env("APP_URL")).origin;
var headers = () => ({
  "Access-Control-Allow-Origin": origin(),
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  Vary: "Origin",
  "Content-Type": "application/json"
});
function check(r) {
  if (r.error) throw Error(r.error.message);
  return r.data;
}
async function allRows(makeQuery) {
  const rows = [];
  for (let offset = 0; ; offset += 500) {
    const page = check(await makeQuery().range(offset, offset + 499));
    rows.push(...page);
    if (page.length < 500) return rows;
  }
}
async function log(level, event, detail = "") {
  check(await db.from("execution_logs").insert({
    level,
    event,
    detail: detail.slice(0, 2e3)
  }));
}
function photoOf(value) {
  return Array.isArray(value) ? value[0] : value;
}
async function signed(path) {
  return check(await db.storage.from("weekly-photos").createSignedUrl(path, 900)).signedUrl;
}
async function report(w, persist = true) {
  const sub = check(await db.from("submissions").select("*,answers(*),photos(*)").eq("week_id", w.id).maybeSingle());
  const answers = Object.fromEntries((sub?.answers || []).map((a) => [
    a.question_id,
    a.value
  ]));
  const participant = check(await db.from("profiles").select("id").eq("role", "participant").single());
  const r = {
    user_id: participant.id,
    week_id: w.id,
    body: sub ? message(w.id, w.questions, answers) : noUpdateMessage(w.id),
    photo_path: photoOf(sub?.photos)?.path || null
  };
  if (persist) {
    const prior = check(await db.from("reports").select("*").eq("week_id", w.id).maybeSingle());
    if (prior) return {
      ...prior,
      body: withWeeklyQuote(prior.body, w.id)
    };
    check(await db.from("reports").upsert(r, {
      onConflict: "week_id",
      ignoreDuplicates: true
    }));
    return check(await db.from("reports").select("*").eq("week_id", w.id).single());
  }
  return r;
}
async function payload(w, kind, persist = true) {
  if (kind === "recap") {
    const r = await report(w, persist);
    return {
      from: sendingAddress(env),
      to: [
        env("ADMIN_EMAIL")
      ],
      subject: `Eugi \xB7 riepilogo settimana ${w.id}`,
      text: r.body + `

Apri la foto privata e il riepilogo (accesso amministratore richiesto): ${env("APP_URL")}?week=${w.id}#admin`
    };
  }
  return {
    from: sendingAddress(env),
    to: [
      env("PARTICIPANT_EMAIL")
    ],
    subject: `Eugi \xB7 ${kind === "invite" ? "il tuo aggiornamento" : "promemoria"} \xB7 settimana ${w.id}`,
    text: `Ciao Eugi, raccontaci la tua settimana e aggiungi una foto. Puoi modificare le risposte fino a domenica alle ${new Intl.DateTimeFormat("it-IT", {
      timeZone: "Europe/Rome",
      hour: "2-digit",
      minute: "2-digit"
    }).format(new Date(w.closes_at))}.
${env("APP_URL")}?week=${w.id}`
  };
}
async function enqueue(w, kind) {
  const participant = check(await db.from("profiles").select("id").eq("role", "participant").single());
  if (kind === "recap") {
    const r = await report(w);
    const jobs = await recapJobs({
      week: w.id,
      report: r,
      from: sendingAddress(env),
      adminEmail: env("ADMIN_EMAIL"),
      groupRecipients: env("RECAP_RECIPIENTS"),
      appUrl: env("APP_URL"),
      userId: participant.id
    });
    check(await db.from("notifications").upsert(jobs, {
      onConflict: "key",
      ignoreDuplicates: true
    }));
  } else {
    const p = await payload(w, kind);
    check(await db.from("notifications").upsert({
      user_id: participant.id,
      week_id: w.id,
      kind,
      key: `week-${w.id}-${kind}`,
      payload: p
    }, {
      onConflict: "key",
      ignoreDuplicates: true
    }));
  }
}
async function enqueueWeekMail(w, members) {
  const sub = check(await db.from("submissions").select("*,answers(*)").eq("week_id", w.id).maybeSingle());
  const participant = check(await db.from("profiles").select("id").eq("role", "participant").single());
  const jobs = weeklyMailJobs({
    week: w.id,
    members,
    submission: sub,
    from: sendingAddress(env),
    userId: participant.id
  });
  check(await db.from("notifications").upsert(jobs, {
    onConflict: "key",
    ignoreDuplicates: true
  }));
}
async function worker() {
  const provider = mailProvider(env);
  const settings = check(await db.from("settings").select("value").single()).value;
  const collection = collectOnly(settings), members = pdbMembers(env("PDB_MEMBERS"), env("PARTICIPANT_EMAIL"));
  if (collection) check(await db.from("notifications").update({
    status: "cancelled",
    last_error: "Recap settimanali disattivati"
  }).eq("kind", "recap").in("status", [
    "pending",
    "failed",
    "uncertain",
    "sending"
  ]));
  const group = recipientList(env("RECAP_RECIPIENTS"));
  if (!collection && env("EMAIL_ENABLED") === "true" && !group.length) throw Error("Configura RECAP_RECIPIENTS prima di abilitare le email automatiche.");
  if (!check(await db.from("profiles").select("id").eq("role", "participant").maybeSingle())) return;
  const weeks = check(await db.from("weeks").select("*").lte("opens_at", (/* @__PURE__ */ new Date()).toISOString()));
  const submissions = check(await db.from("submissions").select("week_id"));
  const completed = new Set(submissions.map((s) => s.week_id));
  const notifications = await allRows(() => db.from("notifications").select("key").order("id"));
  const queued = new Set(notifications.map((n) => n.key));
  for (const w of weeks) for (const kind of due(w, completed.has(w.id), /* @__PURE__ */ new Date(), settings.recapMode || "year_end")) {
    if (!queued.has(`week-${w.id}-${kind}`)) await enqueue(w, kind);
  }
  if (collection && members.length) {
    for (const w of weeks) if (Date.now() >= Date.parse(w.closes_at) && members.some((m) => !queued.has(weeklyMailKey(w.id, m.id)))) await enqueueWeekMail(w, members);
  }
  check(await db.from("notifications").update({
    status: "uncertain",
    last_error: "Finestra di recupero scaduta: verificare il provider prima di reinviare"
  }).in("status", [
    "sending",
    "failed"
  ]).lt("first_attempt", new Date(Date.now() - 23 * 36e5).toISOString()));
  const staleBefore = new Date(Date.now() - 10 * 6e4).toISOString();
  check(await db.from("notifications").update({
    status: "uncertain",
    last_error: "Esito Gmail non confermato: controlla Posta inviata prima di reinviare."
  }).eq("status", "sending").or(provider === "gmail" ? "delivery_provider.eq.gmail,delivery_provider.is.null" : "delivery_provider.eq.gmail").lt("locked_at", staleBefore));
  check(await db.from("notifications").update({
    status: "failed",
    next_attempt: (/* @__PURE__ */ new Date()).toISOString()
  }).eq("status", "sending").or(provider === "resend" ? "delivery_provider.eq.resend,delivery_provider.is.null" : "delivery_provider.eq.resend").lt("locked_at", staleBefore));
  if (env("EMAIL_ENABLED") !== "true") {
    await log("info", "email_disabled", "Nessuna email inviata; coda conservata");
    return;
  }
  const sender = await createMailSender(env);
  const photoCache = /* @__PURE__ */ new Map();
  for (let i = 0; i < 5; i++) {
    const rows = check(await db.rpc("claim_notification"));
    const n = rows?.[0];
    if (!n) break;
    let deliveryStarted = false;
    try {
      if (n.kind === "test") {
        check(await db.from("notifications").update({
          status: "uncertain",
          last_error: "Prova personale: nessun reinvio automatico."
        }).eq("id", n.id));
        continue;
      }
      if (n.delivery_provider && n.delivery_provider !== provider || !n.delivery_provider && n.attempts > 1 && provider === "gmail") {
        check(await db.from("notifications").update({
          status: "uncertain",
          last_error: "Provider modificato o precedente esito sconosciuto: controlla la posta prima di reinviare."
        }).eq("id", n.id));
        await log("error", "mail_provider_changed", n.id);
        continue;
      }
      check(await db.from("notifications").update({
        delivery_provider: provider
      }).eq("id", n.id));
      if ([
        "recap",
        "special",
        "wisdom"
      ].includes(n.kind) && n.payload.to.some((email) => email.trim().toLowerCase() === env("PARTICIPANT_EMAIL").trim().toLowerCase())) {
        check(await db.from("notifications").update({
          status: "cancelled",
          last_error: "Eugi escluso dai destinatari delle frasi"
        }).eq("id", n.id));
        continue;
      }
      if (collection && n.kind === "recap") {
        check(await db.from("notifications").update({
          status: "cancelled"
        }).eq("id", n.id));
        continue;
      }
      if ([
        "invite",
        "reminder"
      ].includes(n.kind)) {
        const w = check(await db.from("weeks").select("closes_at").eq("id", n.week_id).single());
        const completed2 = n.kind === "reminder" && check(await db.from("submissions").select("id").eq("week_id", n.week_id).maybeSingle());
        if (Date.now() >= Date.parse(w.closes_at) || completed2) {
          check(await db.from("notifications").update({
            status: "cancelled",
            last_error: "Questionario completato o scadenza superata"
          }).eq("id", n.id));
          continue;
        }
      }
      if (!check(await db.from("profiles").select("id").eq("id", n.user_id).maybeSingle())) continue;
      let photo;
      if (n.attachment_path) {
        photo = photoCache.get(n.attachment_path);
        if (!photo) {
          const blob = check(await db.storage.from("weekly-photos").download(n.attachment_path));
          photo = new Uint8Array(await blob.arrayBuffer());
          photoCache.set(n.attachment_path, photo);
        }
      }
      const outgoing = mailWithPhoto(n.payload, photo, n.week_id);
      if (i > 0) await new Promise((resolve) => setTimeout(resolve, 550));
      deliveryStarted = true;
      const data = await sender.send(n, outgoing);
      check(await db.from("notifications").update({
        status: "sent",
        sent_at: (/* @__PURE__ */ new Date()).toISOString(),
        provider_id: data.id,
        last_error: null
      }).eq("id", n.id));
    } catch (e) {
      check(await db.from("notifications").update({
        status: failureStatus(provider, e, deliveryStarted),
        last_error: String(e),
        next_attempt: new Date(Date.now() + Math.min(3600, 60 * 2 ** n.attempts) * 1e3).toISOString()
      }).eq("id", n.id));
      await log("error", "email_failed", `${n.id}: ${e}`);
      if (n.kind !== "alert") check(await db.from("notifications").upsert({
        user_id: n.user_id,
        kind: "alert",
        key: `alert-${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}`,
        payload: {
          from: sendingAddress(env),
          to: [
            env("ADMIN_EMAIL")
          ],
          subject: "Eugi \xB7 errore automazione",
          text: `Un invio richiede attenzione. Controlla la dashboard e la posta del mittente. ${env("APP_URL")}#admin`
        }
      }, {
        onConflict: "key",
        ignoreDuplicates: true
      }));
    }
  }
  await log("info", "tick_complete");
  check(await db.from("execution_logs").delete().lt("created_at", new Date(Date.now() - 90 * 864e5).toISOString()));
}
Deno.serve(async (req) => {
  try {
    if (req.method === "OPTIONS") return new Response(null, {
      headers: headers()
    });
    if (req.method !== "POST") return new Response("Method not allowed", {
      status: 405,
      headers: headers()
    });
    const b = await req.json();
    if (b.action === "tick") {
      if (!env("CRON_SECRET") || req.headers.get("x-cron-secret") !== env("CRON_SECRET")) throw Error("Non autorizzato");
      try {
        await worker();
      } catch (error2) {
        await log("error", "tick_failed", String(error2));
        throw error2;
      }
      return Response.json({
        ok: true
      }, {
        headers: headers()
      });
    }
    const token = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
    const { data: { user }, error } = await db.auth.getUser(token);
    if (error || !user?.id) return Response.json({
      error: "Sessione scaduta"
    }, {
      status: 401,
      headers: headers()
    });
    const profile = check(await db.from("profiles").select("*").eq("id", user.id).single());
    const admin = profile.role === "admin";
    const adminActions = [
      "settings",
      "reminder",
      "recap",
      "shared",
      "simulate"
    ];
    if (adminActions.includes(b.action) && !admin) throw Error("Non autorizzato");
    const settings = check(await db.from("settings").select("value").single()).value;
    if (collectOnly(settings) && [
      "recap",
      "shared"
    ].includes(b.action)) throw Error("Il recap \xE8 riservato all\u2019edizione finale.");
    const members = pdbMembers(env("PDB_MEMBERS"), env("PARTICIPANT_EMAIL"));
    let result = {
      ok: true
    };
    switch (b.action) {
      case "test_email": {
        const recipient = (user.email || "").trim().toLowerCase();
        if (!recipient || recipient !== env("ADMIN_EMAIL").trim().toLowerCase()) throw Error("La prova email \xE8 riservata all\u2019organizzatore.");
        const w = check(await db.from("weeks").select("*").eq("id", b.week).single());
        const { payload: testPayload, withPhoto } = personalTestMail({
          from: sendingAddress(env),
          recipient,
          week: w.id,
          questions: decorateWeek(w, []).questions,
          answers: b.answers,
          image: b.image
        });
        const notification = {
          id: crypto.randomUUID(),
          user_id: user.id,
          week_id: null,
          kind: "test",
          key: `test-${user.id}-${Math.floor(Date.now() / 12e4)}`,
          payload: testPayload,
          status: "sending",
          attempts: 1,
          delivery_provider: mailProvider(env),
          first_attempt: (/* @__PURE__ */ new Date()).toISOString(),
          locked_at: (/* @__PURE__ */ new Date()).toISOString()
        };
        const inserted = check(await db.from("notifications").upsert(notification, {
          onConflict: "key",
          ignoreDuplicates: true
        }).select("id"));
        if (!inserted?.length) throw Error("Una prova \xE8 gi\xE0 stata richiesta. Controlla la posta e attendi due minuti prima di riprovare.");
        let started = false;
        try {
          const sender = await createMailSender(env);
          started = true;
          const sent = await sender.send(notification, withPhoto);
          check(await db.from("notifications").update({
            status: "sent",
            sent_at: (/* @__PURE__ */ new Date()).toISOString(),
            provider_id: sent.id,
            locked_at: null
          }).eq("id", notification.id));
        } catch (error2) {
          const status = started && error2?.retrySafe !== true ? "uncertain" : "cancelled";
          check(await db.from("notifications").update({
            status,
            locked_at: null,
            last_error: String(error2).slice(0, 1e3)
          }).eq("id", notification.id));
          if (status === "uncertain") throw Error("Esito dell\u2019invio non confermato. Controlla la posta prima di riprovare.");
          throw error2;
        }
        result = {
          ok: true,
          to: recipient
        };
        break;
      }
      case "state": {
        result = {
          profile,
          settings: check(await db.from("settings").select("value").single()).value,
          questions: check(await db.from("questions").select("*").order("position")),
          weeks: check(await db.from("weeks").select("*").order("id")).map((w) => decorateWeek(w, members)),
          submissions: check(await (admin ? db.from("submissions").select("*,answers(*),photos(*)") : db.from("submissions").select("*,answers(*),photos(*)").eq("user_id", user.id)).order("week_id"))
        };
        result.submissions = result.submissions.map((s) => ({
          ...s,
          photos: photoOf(s.photos) ? [
            photoOf(s.photos)
          ] : []
        }));
        if (admin) {
          result.members = members.map(({ id, name }) => ({
            id,
            name
          }));
          result.delivery = {
            mode: "email",
            provider: mailProvider(env),
            groupRecipients: recipientList(env("RECAP_RECIPIENTS")).length,
            emailEnabled: env("EMAIL_ENABLED") === "true"
          };
          result.reports = collectOnly(settings) ? [] : check(await db.from("reports").select("*").order("week_id"));
          result.reports = result.reports.map((r) => ({
            ...r,
            body: withWeeklyQuote(r.body, r.week_id)
          }));
          result.notifications = await allRows(() => db.from("notifications").select("id,week_id,kind,status,attempts,sent_at,last_error,recipient:payload->to->>0").order("week_id").order("id"));
          result.logs = check(await db.from("execution_logs").select("*").order("id", {
            ascending: false
          }).limit(150));
        }
        break;
      }
      case "photo": {
        const p = check(await db.from("photos").select("*,submissions!inner(user_id)").eq("path", b.path).single());
        if (!admin && p.submissions.user_id !== user.id) throw Error("Non autorizzato");
        result = {
          url: await signed(b.path)
        };
        break;
      }
      case "upload": {
        if (profile.role !== "participant") throw Error("Solo il partecipante pu\xF2 inviare foto");
        const w = check(await db.from("weeks").select("*").eq("id", b.week).single());
        if (Date.now() < Date.parse(w.opens_at) || Date.now() >= Date.parse(w.closes_at)) throw Error("Questionario chiuso");
        if (typeof b.image !== "string" || b.image.length > 2e6) throw Error("Foto troppo grande");
        const raw = Uint8Array.from(atob(b.image), (c) => c.charCodeAt(0));
        if (raw.length > 15e5 || raw[0] !== 255 || raw[1] !== 216 || raw[2] !== 255) throw Error("\xC8 richiesta una foto JPEG");
        const directory = `${user.id}/${w.id}`;
        const files = check(await db.storage.from("weekly-photos").list(directory, {
          limit: 100
        }));
        const existing = check(await db.from("submissions").select("photos(path)").eq("user_id", user.id).eq("week_id", w.id).maybeSingle());
        const active = photoOf(existing?.photos)?.path;
        const unused = files.filter((f) => `${directory}/${f.name}` !== active && Date.now() - Date.parse(f.created_at) > 36e5);
        if (unused.length) check(await db.storage.from("weekly-photos").remove(unused.map((f) => `${directory}/${f.name}`)));
        if (files.length - unused.length >= 6) throw Error("Troppi caricamenti temporanei: riprova fra un\u2019ora");
        const path = `${directory}/${crypto.randomUUID()}.jpg`;
        check(await db.storage.from("weekly-photos").upload(path, raw, {
          contentType: "image/jpeg",
          upsert: false
        }));
        result = {
          path,
          bytes: raw.length
        };
        break;
      }
      case "submit": {
        const old = check(await db.from("submissions").select("id,photos(path)").eq("user_id", user.id).eq("week_id", b.week).maybeSingle());
        if (typeof b.path !== "string" || !b.path.startsWith(`${user.id}/${b.week}/`)) throw Error("Percorso foto non valido");
        const parts = b.path.split("/");
        const objects = check(await db.storage.from("weekly-photos").list(parts.slice(0, -1).join("/"), {
          search: parts.at(-1),
          limit: 10
        }));
        const obj = objects.find((x) => x.name === parts.at(-1));
        if (!obj?.metadata?.size) throw Error("Foto mancante");
        check(await db.rpc("save_submission", {
          p_user: user.id,
          p_week: b.week,
          p_answers: {
            ...b.answers,
            _special_recipient_id: memberForWeek(members, b.week)?.id || null,
            _special_recipient_name: memberForWeek(members, b.week)?.name || null
          },
          p_path: b.path,
          p_bytes: obj.metadata.size
        }));
        const oldPath = photoOf(old?.photos)?.path;
        if (oldPath && oldPath !== b.path) check(await db.storage.from("weekly-photos").remove([
          oldPath
        ]));
        break;
      }
      case "reminder":
      case "recap": {
        const w = check(await db.from("weeks").select("*").eq("id", b.week).single());
        if (b.action === "recap" && Date.now() < Date.parse(w.closes_at)) throw Error("Prima della chiusura usa Anteprima test");
        if (b.action === "reminder" && (Date.now() < Date.parse(w.opens_at) || Date.now() >= Date.parse(w.closes_at))) throw Error("Settimana non aperta");
        if (b.action === "reminder" && check(await db.from("submissions").select("id").eq("week_id", w.id).maybeSingle())) throw Error("Questionario gi\xE0 completato");
        await enqueue(w, b.action);
        await log("info", `manual_${b.action}`, `Settimana ${w.id}`);
        break;
      }
      case "simulate": {
        const w = check(await db.from("weeks").select("*").eq("id", b.week).single());
        const date = new Date(b.now);
        if (isNaN(+date)) throw Error("Data non valida");
        const sub = check(await db.from("submissions").select("id").eq("week_id", w.id).maybeSingle());
        result = {
          dryRun: true,
          due: due(w, !!sub, date, settings.recapMode || "year_end"),
          emails: (await Promise.all(due(w, !!sub, date, settings.recapMode || "year_end").map(async (k) => {
            if (k !== "recap") return [
              await payload(w, k, false)
            ];
            const r = await report(w, false);
            return (await recapJobs({
              week: w.id,
              report: r,
              from: sendingAddress(env),
              adminEmail: env("ADMIN_EMAIL"),
              groupRecipients: env("RECAP_RECIPIENTS"),
              appUrl: env("APP_URL"),
              userId: profile.id
            })).map((job) => ({
              ...job.payload,
              photoAttachment: job.attachment_path ? `eugi-settimana-${String(w.id).padStart(2, "0")}.jpg` : null
            }));
          }))).flat()
        };
        break;
      }
      case "shared":
        check(await db.from("reports").update({
          shared_at: (/* @__PURE__ */ new Date()).toISOString(),
          shared_by: user.id
        }).eq("week_id", b.week));
        break;
      case "settings":
        validateSettings(b.settings, b.questions);
        const previous = check(await db.from("settings").select("value").single()).value;
        if (b.settings.start !== previous.start && Date.now() >= Date.parse(previous.start)) throw Error("Non puoi spostare l\u2019inizio di un anno gi\xE0 avviato");
        check(await db.rpc("replace_configuration", {
          p_settings: b.settings,
          p_questions: b.questions
        }));
        await log("info", "configuration_updated");
        break;
      case "delete": {
        if (profile.role !== "participant" || b.confirm !== "ELIMINA") throw Error("Conferma richiesta");
        const folders = check(await db.storage.from("weekly-photos").list(user.id, {
          limit: 1e3
        }));
        for (const folder of folders) {
          const objects = check(await db.storage.from("weekly-photos").list(`${user.id}/${folder.name}`, {
            limit: 1e3
          }));
          if (objects.length) check(await db.storage.from("weekly-photos").remove(objects.map((x) => `${user.id}/${folder.name}/${x.name}`)));
        }
        check(await db.from("reports").delete().gte("week_id", 0));
        check(await db.from("notifications").delete().gte("attempts", 0));
        check(await db.auth.admin.deleteUser(user.id));
        break;
      }
      default:
        throw Error("Azione sconosciuta");
    }
    return Response.json(result, {
      headers: headers()
    });
  } catch (e) {
    console.error(String(e));
    return Response.json({
      error: String(e instanceof Error ? e.message : e)
    }, {
      status: 400,
      headers: headers()
    });
  }
});
