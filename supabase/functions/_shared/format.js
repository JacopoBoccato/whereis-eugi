export function formatRecap(week, questions, answers) {
  return (
    `*Una settimana di Eugi · ${week}*\n\n` +
    questions.map((q) => `*${q.label}*\n${answers[q.id] ?? "—"}`).join("\n\n")
  );
}
export function noUpdateMessage(week) {
  return `Settimana ${week}: nessun aggiornamento ricevuto.`;
}
