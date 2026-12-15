import { formatRecap } from "../supabase/functions/_shared/format.js";
export const defaults = {
  start: "2027-01-04",
  end: "2028-01-02",
  weeks: 52,
  timezone: "Europe/Rome",
  invite: "11:00",
  reminder: "11:00",
  close: "20:00",
  recapMode: "year_end",
};
export const questions = [
  {
    id: "mood",
    label: "Come stai questa settimana?",
    type: "rating",
    required: true,
    min: 1,
    max: 10,
  },
  { id: "place", label: "Dove ti trovi?", type: "short", required: true },
  {
    id: "activities",
    label: "Cosa hai fatto questa settimana?",
    type: "long",
    required: true,
  },
  {
    id: "best",
    label: "Highlight della settimana",
    type: "short",
    required: true,
  },
  {
    id: "next",
    label: "Cosa farai la prossima settimana?",
    type: "long",
    required: true,
  },
  {
    id: "partners_count",
    label: "Fighe chiavate questa settimana",
    type: "number",
    min: 0,
    required: true,
  },
  { id: "group", label: "Di qualcosa alla PDB.", type: "long", required: true },
  {
    id: "weekly_question",
    label: "La domanda della settimana",
    type: "long",
    required: true,
  },
  {
    id: "special_message",
    label: "Il messaggio speciale",
    type: "long",
    required: true,
  },
];
export function romeParts(date = new Date()) {
  return Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Rome",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .filter((p) => p.type !== "literal")
      .map((p) => [p.type, p.value]),
  );
}
export function localDate(date) {
  const p = romeParts(date);
  return `${p.year}-${p.month}-${p.day}`;
}
export function weekAt(date, settings = defaults) {
  return (
    Math.floor(
      (Date.parse(localDate(date)) - Date.parse(settings.start)) / 604800000,
    ) + 1
  );
}
export function recap(week, qs, answers) {
  return formatRecap(week, qs, answers);
}
export function validate(qs, answers) {
  for (const q of qs) {
    const v = answers[q.id];
    if (
      q.required &&
      (v === undefined || v === null || String(v).trim() === "")
    )
      throw Error(`Completa: ${q.label}`);
    if (v == null || v === "") continue;
    if (String(v).length > 6000) throw Error("Risposta troppo lunga");
    if (
      q.type === "rating" &&
      (!Number.isInteger(Number(v)) ||
        Number(v) < (q.min ?? 1) ||
        Number(v) > (q.max ?? 10))
    )
      throw Error("Valutazione non valida");
    if (
      q.type === "number" &&
      (!/^\d+$/.test(String(v)) ||
        !Number.isSafeInteger(Number(v)) ||
        Number(v) < (q.min ?? 0) ||
        Number(v) > (q.max ?? Number.MAX_SAFE_INTEGER))
    )
      throw Error(`Inserisci un numero intero valido: ${q.label}`);
    if (q.type === "choice" && !q.options.includes(v))
      throw Error("Scelta non valida");
    if (q.type === "yesno" && !["Sì", "No"].includes(v))
      throw Error("Risposta non valida");
    if (q.type === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(v))
      throw Error("Data non valida");
  }
  return true;
}
export function csv(rows) {
  return (
    "\ufeff" +
    rows
      .map((row) =>
        row
          .map(
            (v) =>
              '"' +
              String(v ?? "")
                .replace(/^[=+@\-\t\r]/, "'$&")
                .replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\r\n")
  );
}
// ZIP STORE writer: no external dependency, UTF-8 filenames, CRC32.
export function zip(files) {
  const chunks = [],
    entries = [];
  let offset = 0;
  const enc = new TextEncoder();
  const header = (size) => new DataView(new ArrayBuffer(size));
  for (const f of files) {
    const name = enc.encode(f.name),
      data = new Uint8Array(f.data);
    let crc = 0xffffffff;
    for (const byte of data) {
      crc ^= byte;
      for (let i = 0; i < 8; i++)
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    crc = (crc ^ 0xffffffff) >>> 0;
    const h = header(30);
    h.setUint32(0, 0x04034b50, true);
    h.setUint16(4, 20, true);
    h.setUint16(6, 0x800, true);
    h.setUint32(14, crc, true);
    h.setUint32(18, data.length, true);
    h.setUint32(22, data.length, true);
    h.setUint16(26, name.length, true);
    chunks.push(h.buffer, name, data);
    const c = header(46);
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    c.setUint16(8, 0x800, true);
    c.setUint32(16, crc, true);
    c.setUint32(20, data.length, true);
    c.setUint32(24, data.length, true);
    c.setUint16(28, name.length, true);
    c.setUint32(42, offset, true);
    entries.push(c.buffer, name);
    offset += 30 + name.length + data.length;
  }
  const centralSize = entries.reduce((n, x) => n + x.byteLength, 0);
  const e = header(22);
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, files.length, true);
  e.setUint16(10, files.length, true);
  e.setUint32(12, centralSize, true);
  e.setUint32(16, offset, true);
  return new Blob([...chunks, ...entries, e.buffer], {
    type: "application/zip",
  });
}

// Resolve ordinary Rome wall times (our default 00:00/11:00/20:00 avoid DST gaps).
export function romeInstant(date, time) {
  const approximate = Date.parse(`${date}T${time}:00Z`);
  const p = romeParts(new Date(approximate));
  const displayed = Date.parse(
    `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`,
  );
  return new Date(approximate - (displayed - approximate)).toISOString();
}
