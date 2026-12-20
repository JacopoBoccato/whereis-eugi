import { formatRecap } from "./format.js";
import { recapHtml, mailWithPhoto } from "./email.js";

// Test emails never consult the group roster or add Buddha thoughts.
export function personalTestMail({
  from,
  recipient,
  week,
  questions,
  answers,
  image,
}) {
  if (!Number.isInteger(week) || week < 1 || week > 104)
    throw Error("Settimana non valida.");
  if (!answers || typeof answers !== "object" || Array.isArray(answers))
    throw Error("Risposte non valide.");
  for (const q of questions) {
    const value = answers[q.id];
    if (q.required && (value == null || String(value).trim() === ""))
      throw Error(`Completa la risposta: ${q.label}`);
    if (
      value != null &&
      (!["string", "number"].includes(typeof value) ||
        String(value).length > 6000)
    )
      throw Error("Risposta non valida o troppo lunga.");
  }
  if (
    typeof image !== "string" ||
    image.length > 2000030 ||
    !image.startsWith("data:image/jpeg;base64,")
  )
    throw Error("Salva prima una foto JPEG nel questionario.");
  let photo;
  try {
    photo = Uint8Array.from(
      atob(image.slice("data:image/jpeg;base64,".length)),
      (c) => c.charCodeAt(0),
    );
  } catch {
    throw Error("Foto non valida.");
  }
  if (
    photo.length > 1500000 ||
    photo[0] !== 255 ||
    photo[1] !== 216 ||
    photo[2] !== 255
  )
    throw Error("Foto JPEG non valida o troppo grande.");
  const text =
    "PROVA PERSONALE · Questa email è stata inviata solo a te.\n\n" +
    formatRecap(week, questions, answers);
  const payload = {
    from,
    to: [recipient],
    subject: `PDB · prova personale · settimana ${week}`,
    text,
    html: recapHtml(text, week, true),
  };
  return { payload, withPhoto: mailWithPhoto(payload, photo, week) };
}
