// Editable editorial prompts and a nine-person rotation. Personal emails stay in Edge secrets.
export const weeklyPrompts = Object.freeze([
  "Quale piccola cosa vuoi portarti in questo nuovo anno?",
  "Quale abitudine vorresti cambiare, anche solo un po’?",
  "Che cosa ti ha fatto ridere davvero questa settimana?",
  "Quale posto ti ha fatto sentire a casa?",
  "Quale canzone descrive meglio questi giorni?",
  "Quale cosa hai rimandato e vorresti finalmente fare?",
  "Quale gesto gentile hai ricevuto di recente?",
  "Quale ricordo con la PDB ti è tornato in mente?",
  "Che cosa hai imparato su di te questo mese?",
  "Quale giornata rifaresti identica?",
  "Che cosa ti ha sorpreso di più ultimamente?",
  "Quale piccolo traguardo merita di essere festeggiato?",
  "Con chi hai fatto la chiacchierata più bella del mese?",
  "Quale cosa nuova vorresti provare questa primavera?",
  "Che cosa ti aiuta a staccare quando la settimana pesa?",
  "Quale profumo, sapore o suono ti ha riportato un ricordo?",
  "Quale consiglio daresti al te stesso di un anno fa?",
  "Quale oggetto racconta qualcosa di te in questo momento?",
  "Che cosa hai fatto questa settimana solo per il gusto di farlo?",
  "Quale viaggio vorresti organizzare con la PDB?",
  "Quale pensiero ti occupa la testa più spesso in questi giorni?",
  "Quale persona ti ha insegnato qualcosa senza saperlo?",
  "Quale imprevisto si è trasformato in una bella occasione?",
  "Quale cosa semplice rende migliore la tua giornata?",
  "Che cosa vorresti lasciare andare prima dell’estate?",
  "A metà anno, di che cosa vai più fiero?",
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
  "Quale paura si è rivelata più piccola del previsto?",
  "Che cosa vorresti che gli amici capissero meglio di te?",
  "Quale film, libro o serie consiglieresti alla PDB?",
  "Quale cosa hai fatto per la prima volta quest’anno?",
  "Che cosa ti fa sentire parte del gruppo, anche da lontano?",
  "Quale qualità apprezzi di più nei tuoi amici?",
  "Quale momento ordinario si è rivelato speciale?",
  "Quale cosa ti fa stare bene quando fuori piove?",
  "Che cosa vorresti fare insieme prima che finisca l’anno?",
  "Quale scelta di quest’anno rifaresti subito?",
  "Quale persona vorresti ringraziare e per che cosa?",
  "Quale foto di quest’anno racconteresti a qualcuno che non c’era?",
  "Che cosa vuoi portarti nell’anno prossimo?",
  "Quale titolo daresti al tuo anno con la PDB?",
  "Quale momento di quest’anno vorresti rivivere con tutti noi?",
]);
export function weeklyPrompt(week) {
  return weeklyPrompts[(Math.max(1, Number(week) || 1) - 1) % 52];
}
export function rotationSlot(week) {
  return (Math.max(1, Number(week) || 1) - 1) % 9;
}
export function pdbMembers(raw = "", excludedEmail = "") {
  if (!raw.trim()) return [];
  const members = JSON.parse(raw);
  if (!Array.isArray(members) || members.length !== 9)
    throw Error(
      "PDB_MEMBERS deve contenere esattamente 9 destinatari, senza Eugi.",
    );
  const ids = new Set(),
    emails = new Set();
  for (const m of members) {
    if (
      !/^[a-zA-Z0-9_-]{1,60}$/.test(m.id || "") ||
      ids.has(m.id) ||
      typeof m.name !== "string" ||
      !m.name.trim() ||
      m.name.length > 100 ||
      !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(m.email || "") ||
      emails.has(m.email.toLowerCase())
    )
      throw Error("Lista PDB non valida: controlla nomi, ID e email univoci.");
    if (
      m.email.trim().toLowerCase() === excludedEmail.trim().toLowerCase() ||
      m.name.trim().toLowerCase() === "eugi"
    )
      throw Error("Eugi non può essere un destinatario della rotazione.");
    ids.add(m.id);
    emails.add(m.email.toLowerCase());
  }
  return members;
}
export function memberForWeek(members, week) {
  return members[rotationSlot(week)] || null;
}
export function collectOnly(settings) {
  return settings?.recapMode !== "weekly";
}
export function decorateWeek(week, members = []) {
  const member = memberForWeek(members, week.id);
  return {
    ...week,
    special_recipient: member
      ? { id: member.id, name: member.name, slot: rotationSlot(week.id) + 1 }
      : week.special_recipient || {
          id:
            member?.id ||
            `member-${String(rotationSlot(week.id) + 1).padStart(2, "0")}`,
          name: member?.name || null,
          slot: rotationSlot(week.id) + 1,
        },
    questions: week.questions.map((q) =>
      q.id === "weekly_question" ? { ...q, label: weeklyPrompt(week.id) } : q,
    ),
  };
}
