> Modalità attuale: raccolta riservata, non recap settimanali al gruppo. Queste istruzioni descrivono la precedente opzione `recapMode: weekly`. Per foto riservate, edizione finale e messaggi personali a rotazione vedi [Raccolta PDB](RACCOLTA_PDB.md).

# Configurare una volta, inviare automaticamente ogni settimana

Il percorso scelto è **email a Eugi → questionario → email individuale a ogni amico**. Non occorre aprire WhatsApp né inoltrare il recap. L’accesso Gmail di ChatGPT non è necessario al funzionamento del sito.

Orari: venerdì alle **11:00**, promemoria sabato alle **11:00**, chiusura e recap domenica alle **20:00**, sempre Europe/Rome. Se aggiorni un database già configurato, applica anche `004_morning_schedule.sql` per aggiornare le settimane future.

1. Completa la configurazione Supabase, utenti, Resend e dominio verificato descritta nel README.
2. In una nuova installazione, esegui la migrazione 001. Se il database esiste già, esegui `supabase/migrations/003_automatic_recap_email.sql` prima di aggiornare la funzione. Non rieseguire la 001 su un database esistente.
3. Configura questi **segreti Edge**, mai in `config.js` o nel repository pubblico:

```dotenv
EMAIL_FROM=Eugi <aggiornamenti@TUO_DOMINIO_VERIFICATO>
PARTICIPANT_EMAIL=INDIRIZZO_DI_EUGI
ADMIN_EMAIL=INDIRIZZO_AMMINISTRATORE
RECAP_RECIPIENTS=amico1@example.com,amico2@example.com,amico3@example.com
RESEND_API_KEY=CHIAVE_API_RESEND
APP_URL=https://TUO_UTENTE.github.io/TUO_REPO/
CRON_SECRET=SEGRETO_CASUALE_FORTE
EMAIL_ENABLED=false
```

4. L’elenco deve contenere indirizzi semplici, senza nomi tra parentesi; sono accettati virgole, punti e virgola o righe separate. Sono eliminati spazi e duplicati. Massimo 49 amici; l’amministratore riceve una copia ed è contato una sola volta se già presente. Gli indirizzi non sono inseriti nei file del sito né mostrati agli altri destinatari.
5. Aggiorna la funzione `api` e il sito statico; prepara i segreti Vault e il Cron come nel README. Verifica gli orari, gli indirizzi e le anteprime con email disabilitate. La dashboard indica quanti membri sono configurati e lo stato dell’invio automatico.
6. Quando vuoi attivare davvero le notifiche, controlla prima che la coda non contenga vecchi test e imposta `EMAIL_ENABLED=true`. Se manca `RECAP_RECIPIENTS`, il worker rifiuta l’invio invece di spedire soltanto all’amministratore per errore.

Ogni domenica vengono creati un solo report e una voce di coda per ciascun destinatario. Ogni email contiene le risposte integrali, il pensiero della settimana e, quando Eugi ha risposto, la foto JPEG allegata. Se non risponde, arriva una semplice notifica con il pensiero, senza foto inventate. La copia dell’amministratore include anche il collegamento al suo archivio privato; agli amici non serve un account sul sito.

Il tema HTML riprende colori terra e zafferano; è presente anche la versione testo. Gli allegati vengono letti dallo Storage privato al momento dell’invio. Il database conserva solo il percorso della foto, così la stessa immagine non viene duplicata nella coda per ogni amico.

Il worker invia al massimo cinque email a ogni esecuzione, ogni cinque minuti. Per esempio, un gruppo con dieci destinatari riceve il recap in circa due esecuzioni, salvo ritardi del provider. Gli errori temporanei hanno tentativi automatici; gli invii ambigui fuori dalla finestra di idempotenza si fermano per evitare duplicati. Questo non richiede un tuo passaggio settimanale, ma guasti ai servizi o un progetto Free sospeso possono richiedere manutenzione, come spiegato nel README.

Cambiare l’elenco modifica le nuove code settimanali; non riscrive destinatari e contenuti già accodati. Prima di rimuovere un amico controlla anche le voci ancora pendenti per quell’indirizzo. Le email già consegnate non possono essere richiamate dall’app.

Per l’email dimostrativa puoi aprire [l’anteprima HTML locale](email-example.html). È generata con dati inventati dallo stesso template usato dal backend e non invia nulla. Il comando `npm run preview:email` la rigenera. Un invio reale tramite Resend richiede prima la configurazione del provider; i precedenti tentativi tramite il connettore Gmail erano bloccati dall’autenticazione, non dal destinatario.
