// Backend-only recipient configuration. Never include these addresses in the static site.
export function recipientList(raw = "") {
  const recipients = [
    ...new Set(
      raw
        .split(/[,;\n]/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
  if (recipients.length > 49)
    throw Error(
      "Massimo 49 destinatari del gruppo per restare entro la quota giornaliera gratuita.",
    );
  for (const email of recipients)
    if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email))
      throw Error("Indirizzo destinatario non valido nei segreti del backend.");
  return recipients;
}
export async function recapJobs({
  week,
  report,
  from,
  adminEmail,
  groupRecipients,
  appUrl,
  userId,
}) {
  const admins = recipientList(adminEmail);
  if (admins.length !== 1) throw Error("Configura un solo ADMIN_EMAIL.");
  const admin = admins[0];
  const group = recipientList(groupRecipients);
  const recipients = [...new Set([...group, admin])];
  return await Promise.all(
    recipients.map(async (email) => {
      const hash = Array.from(
        new Uint8Array(
          await crypto.subtle.digest(
            "SHA-256",
            new TextEncoder().encode(email),
          ),
        ),
        (b) => b.toString(16).padStart(2, "0"),
      )
        .join("")
        .slice(0, 24);
      const text =
        report.body +
        (email === admin
          ? `\n\nFoto e archivio privato (accesso amministratore): ${appUrl}?week=${week}#admin`
          : "");
      return {
        user_id: userId,
        week_id: week,
        kind: "recap",
        key:
          email === admin ? `week-${week}-recap` : `week-${week}-recap-${hash}`,
        attachment_path: report.photo_path || null,
        payload: {
          from,
          to: [email],
          subject: `Eugi · riepilogo settimana ${week}`,
          text,
          html: recapHtml(text, week, !!report.photo_path),
        },
      };
    }),
  );
}
export function mailWithPhoto(payload, bytes, week) {
  // The immutable final JPEG is read at dispatch, keeping binary data out of PostgreSQL.
  if (!bytes) return payload;
  let binary = "";
  for (let i = 0; i < bytes.length; i += 32768)
    binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return {
    ...payload,
    attachments: [
      {
        filename: `eugi-settimana-${String(week).padStart(2, "0")}.jpg`,
        content: btoa(binary),
      },
    ],
  };
}

function escapeHtml(value) {
  return String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
}
export function recapHtml(text, week, hasPhoto = false) {
  const marker = "\n\n☸ Il pensiero della settimana";
  const index = text.lastIndexOf(marker);
  const body = index < 0 ? text : text.slice(0, index);
  const thought = index < 0 ? "" : text.slice(index + marker.length).trim();
  const format = (s) =>
    escapeHtml(s)
      .replace(/^\*([^*\n]+)\*$/gm, "<strong>$1</strong>")
      .replace(/\n/g, "<br>");
  return `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;padding:24px 12px;background:#f6efe3;color:#48382e;font-family:Arial,sans-serif"><table role="presentation" style="width:100%;max-width:620px;margin:auto;border-collapse:separate;border-spacing:0;background:#fffcf5;border:1px solid #e6d9c5;border-radius:20px;overflow:hidden"><tr><td style="padding:28px 30px;background:#683e2f;color:#f6e5ba"><div style="font-size:30px;margin-bottom:12px">☸</div><div style="font-size:11px;letter-spacing:2px">PRESENZA E AMICIZIA · SETTIMANA ${Number(week)}</div><h1 style="font:normal 30px Georgia,serif;margin:14px 0 0">Dove sei, Eugi?</h1></td></tr><tr><td style="padding:28px 30px;font-size:15px;line-height:1.8;overflow-wrap:anywhere">${format(body)}${hasPhoto ? '<p style="font-size:12px;color:#846a48;border-top:1px solid #e6d9c5;padding-top:18px">La foto della settimana è allegata a questa email.</p>' : ""}</td></tr>${thought ? `<tr><td style="padding:24px 30px;background:#f5e7c9;border-top:1px solid #e1cc9e"><div style="font-size:10px;letter-spacing:1.5px;color:#946927;margin-bottom:14px">☸ IL PENSIERO DELLA SETTIMANA</div><div style="font:italic 20px/1.6 Georgia,serif;color:#68472a">${format(thought)}</div></td></tr>` : ""}</table></body></html>`;
}
