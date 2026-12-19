# Deploy tramite editor Supabase

Il file `supabase/dashboard/api.ts` contiene il backend completo in un solo file,
senza credenziali. È generato da `npm run bundle:edge`; modifica i sorgenti in
`supabase/functions/`, non il file generato. Le dipendenze npm restano esterne e
versionate. Il file generato non viene incluso nella build pubblica GitHub Pages.

Prima del deploy, nei segreti Edge configura `APP_URL` con l'URL completo del sito,
`PARTICIPANT_EMAIL` con il destinatario degli inviti e `ADMIN_EMAIL` con il
destinatario degli avvisi. Per una prova puoi usare la tua email in entrambi i
campi, con il tuo profilo impostato come partecipante. Mantieni `EMAIL_ENABLED=false`.
Le credenziali Gmail sono descritte in `GMAIL_SETUP.md`.

In Edge Functions scegli **Deploy a new function → Via Editor**. Sostituisci tutto
il contenuto iniziale di `index.ts` con il file generato. Usa esattamente il nome
`api`, poi premi **Deploy function**. Nelle impostazioni della funzione disattiva
**Verify JWT with legacy secret**, se presente: il backend valida i token utente
con `auth.getUser` e usa un segreto separato per Cron. Le chiavi pubbliche non
autorizzano l'accesso ai dati.

Il nome visualizzato e lo slug dell'URL possono differire. Il progetto attuale
è stato pubblicato all'URL `/functions/v1/rapid-service`: `config.js` imposta
`apiFunction: "rapid-service"` per usare questo indirizzo. Se il campo manca, il
frontend usa `api`. Prima di eseguire `002_cron.sql` su questo progetto, sostituisci
`/functions/v1/api` con `/functions/v1/rapid-service` anche nel job Cron: il nome
visualizzato della funzione non modifica il suo indirizzo effettivo.

Questo deploy non configura Cron e non attiva l'invio settimanale. Per ora il sito
può autenticare un profilo autorizzato e caricare lo stato del questionario; il
calendario di produzione parte il 4 gennaio 2027, quindi una prova anticipata
richiede un ambiente di test o una configurazione temporanea del calendario.

Prima di attivare gli invii, completa la rubrica privata dei nove destinatari,
configura Cron e controlla la coda come descritto nel README. Non attivare invii
mentre sono presenti dati o destinatari di prova.
