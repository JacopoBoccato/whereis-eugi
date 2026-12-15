import { writeFile } from "node:fs/promises";
import { withWeeklyQuote } from "../supabase/functions/_shared/quotes.js";
import { recapHtml } from "../supabase/functions/_shared/email.js";
const body = withWeeklyQuote(
  "EMAIL DIMOSTRATIVA — nome e testo di esempio.\n\nCiao membro della PDB,\n\nEugi ti ha lasciato un messaggio speciale:\n\nMi farebbe piacere rivederti presto e passare una serata insieme.",
  1,
);
await writeFile(
  new URL("../docs/email-example.html", import.meta.url),
  recapHtml(body, 1, false),
);
console.log(
  "Anteprima messaggio speciale: docs/email-example.html. Nessuna email inviata.",
);
