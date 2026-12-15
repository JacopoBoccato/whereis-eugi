export function due(week, submitted, now, recapMode = "weekly") {
  const t = +new Date(now);
  const result = [];
  if (t >= +new Date(week.closes_at))
    return recapMode === "weekly" ? ["recap"] : [];
  if (t >= +new Date(week.invite_at)) result.push("invite");
  if (!submitted && t >= +new Date(week.reminder_at)) result.push("reminder");
  return result;
}
export function validateSettings(s, qs) {
  if (
    s.timezone !== "Europe/Rome" ||
    !Number.isInteger(s.weeks) ||
    s.weeks < 1 ||
    s.weeks > 104
  )
    throw Error("Durata o fuso orario non valido");
  for (const k of ["start", "end"])
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s[k]) || isNaN(Date.parse(s[k])))
      throw Error("Data non valida");
  if (new Date(s.start).getUTCDay() !== 1)
    throw Error("La data iniziale deve essere un lunedì");
  if (
    s.end < s.start ||
    Date.parse(s.end) < Date.parse(s.start) + (s.weeks * 7 - 1) * 86400000
  )
    throw Error("La data finale deve comprendere tutte le settimane");
  for (const k of ["invite", "reminder", "close"])
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s[k]))
      throw Error("Orario non valido");
  if (!Array.isArray(qs) || !qs.length || qs.length > 30)
    throw Error("Configura da 1 a 30 domande");
  const ids = new Set();
  for (const q of qs) {
    if (
      !/^[a-z][a-z0-9_]{0,40}$/.test(q.id) ||
      ids.has(q.id) ||
      !q.label ||
      q.label.length > 300 ||
      ![
        "short",
        "long",
        "rating",
        "number",
        "choice",
        "yesno",
        "date",
      ].includes(q.type)
    )
      throw Error("Domanda non valida");
    ids.add(q.id);
    if (
      q.type === "number" &&
      ((q.min != null && (!Number.isSafeInteger(q.min) || q.min < 0)) ||
        (q.max != null &&
          (!Number.isSafeInteger(q.max) || q.max < (q.min ?? 0))))
    )
      throw Error("Intervallo numerico non valido");
    if (
      q.type === "choice" &&
      (!Array.isArray(q.options) ||
        !q.options.length ||
        q.options.some((x) => typeof x !== "string"))
    )
      throw Error("Opzioni mancanti");
    if (
      q.type === "rating" &&
      (!Number.isInteger(q.min) ||
        !Number.isInteger(q.max) ||
        q.min >= q.max ||
        q.max - q.min > 20)
    )
      throw Error("Intervallo non valido");
  }
  return true;
}
