// Server-only: quotes never ship with the participant website.
import { withWeeklyQuote } from "./quotes.js";
import { recapHtml } from "./email.js";
export function weeklyMailKey(week, memberId) {
  return `week-${week}-pdb-${memberId}`;
}
export function weeklyMailJobs({ week, members, submission, from, userId }) {
  const special = submission?.answers?.find(
    (a) => a.question_id === "special_message",
  )?.value;
  return members.map((member) => {
    const personal =
      submission?.special_recipient_id === member.id &&
      typeof special === "string" &&
      special.trim();
    const body = withWeeklyQuote(
      personal
        ? `Ciao ${member.name},\n\nEugi ti ha lasciato un messaggio speciale:\n\n${special}`
        : `Ciao ${member.name},\n\nIl pensiero di questa settimana per la PDB.`,
      week,
    );
    return {
      user_id: userId,
      week_id: week,
      kind: personal ? "special" : "wisdom",
      key: weeklyMailKey(week, member.id),
      payload: {
        from,
        to: [member.email],
        subject: personal
          ? `Un messaggio di Eugi per ${member.name}`
          : `PDB · il pensiero della settimana ${week}`,
        text: body,
        html: recapHtml(body, week, false),
      },
    };
  });
}
