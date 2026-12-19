# Gmail dedicato per la PDB

La modalità scelta usa un account Gmail dedicato al progetto. Il tuo account personale non viene usato come mittente; può restare destinatario degli avvisi amministrativi. Non serve comprare o verificare un dominio per questa modalità.

## 1. Crea l’account personalmente

Apri https://accounts.google.com/signup e scegli un indirizzo dedicato, per esempio `pdb.eugi@gmail.com` se disponibile. La password, l’eventuale verifica telefonica/CAPTCHA e l’accettazione delle condizioni devono essere completati da te. Non condividere password o codici in chat. Non è stato creato alcun account automaticamente.

Attiva la **Verifica in due passaggi** nelle impostazioni di sicurezza Google. Poi apri https://myaccount.google.com/apppasswords e genera una password per le app chiamata “PDB Supabase”. Google mostra una password di 16 caratteri: è diversa dalla password normale dell’account. Salvala soltanto nel tuo gestore di password e nei segreti dei servizi configurati. Se la voce non è disponibile per il tuo account, non disattivare le protezioni: occorre valutare la configurazione OAuth alternativa.

## 2. Configura i segreti Edge

In Supabase → Edge Functions → Secrets imposta:

```dotenv
MAIL_PROVIDER=gmail
GMAIL_USER=INDIRIZZO_GMAIL_DEDICATO
GMAIL_APP_PASSWORD=PASSWORD_PER_LE_APP
EMAIL_FROM=PDB <INDIRIZZO_GMAIL_DEDICATO>
EMAIL_ENABLED=false
```

Il valore di `EMAIL_FROM` è facoltativo: se manca, viene usato `PDB <GMAIL_USER>`. Se lo imposti, l’indirizzo deve coincidere con l’account dedicato, altrimenti il backend rifiuta l’invio. Non usare la password normale di Google. Non inserire questi valori in `config.js`, negli script pubblici o in GitHub.

Restano necessari `PARTICIPANT_EMAIL`, `ADMIN_EMAIL`, `APP_URL`, `CRON_SECRET` e la rubrica privata `PDB_MEMBERS` dei nove amici, Eugi escluso. I promemoria partono venerdì e sabato alle 11:00 Europe/Rome; alla chiusura domenicale, ciascun amico riceve il pensiero e solo la persona di turno anche il messaggio speciale. Foto, conteggio e messaggio generale restano materiale riservato per l’edizione finale.

Il collegamento Gmail nelle app di ChatGPT non è usato dal sito. Il precedente errore `redirect_uri_mismatch` di quel collegamento non si risolve cambiando destinatario e non è necessario per questa modalità SMTP.

## 3. Applica la migrazione e aggiorna la funzione

Esegui le migrazioni mancanti in ordine; per il nuovo trasporto serve `supabase/migrations/008_mail_provider.sql`, che registra il provider delle notifiche. Non rieseguire la migrazione iniziale su un database esistente.

Poi aggiorna `api` con la procedura del README. Se preferisci un file `.env` locale, è ignorato da Git e si carica con `supabase secrets set --env-file .env`; la UI dei segreti evita di mettere password nella cronologia del terminale. Nessuna credenziale reale è inclusa nel progetto.

Le funzioni Edge inviano su **smtp.gmail.com:465 con TLS**, mantenendo attiva la verifica dei certificati. Non vengono usate le porte SMTP 25 o 587, bloccate nelle Edge Functions ospitate.

## 4. Configura le email di accesso Supabase

In Authentication → SMTP Settings abilita il server personalizzato:

| Campo | Valore |
| --- | --- |
| Host | `smtp.gmail.com` |
| Porta | `465` |
| Username | L’indirizzo Gmail dedicato completo |
| Password | La password per le app, conservata privatamente |
| Sender email | Lo stesso indirizzo dedicato |
| Sender name | `PDB` |

Il server Auth è distinto dalla funzione Edge: i segreti Edge non configurano da soli l’SMTP di Auth. Mantieni il template email con `{{ .Token }}` per l’accesso tramite codice e disabilita la registrazione pubblica come nel README.

## 5. Verifica e attiva

I test automatici non contattano Gmail. Usano trasporti simulati e il compilatore MIME di Nodemailer, anche nel runtime Deno, per verificare testo, HTML, allegati e header. Il modulo SMTP rimane escluso dalla build GitHub Pages.

Quando account, utenti Supabase e rubrica sono pronti, controlla prima la coda: attivare `EMAIL_ENABLED=true` può spedire le notifiche ancora pendenti. Se hai cambiato provider dopo un tentativo, controlla lo stato prima di riattivare; la coda conserva il provider originario e non tenta un cambio automatico su un esito sconosciuto. La prima verifica reale con l’account Gmail dedicato deve ancora essere eseguita.

Le email Gmail hanno un `Message-ID` stabile, utile per ritrovarle nella Posta inviata (`rfc822msgid:eugi-ID_NOTIFICA@gmail.com`). **Non è una garanzia di deduplicazione di Gmail.** Se la connessione si interrompe durante l’invio o il worker si arresta dopo una possibile accettazione, lo stato diventa `uncertain` e non viene reinviato automaticamente. I rifiuti SMTP espliciti e gli errori precedenti all’invio possono invece essere ritentati con il normale backoff. Per un esito incerto controlla la Posta inviata prima di qualsiasi recupero manuale.

## Affidabilità e manutenzione

Gmail può applicare limiti o bloccare accessi SMTP ritenuti sospetti, anche da server cloud. La frequenza del progetto è bassa, ma non è una garanzia di consegna o di disponibilità per un anno. Controlla gli avvisi del nuovo account e della dashboard. Cambiare la password principale Google può revocare le password per le app; in quel caso aggiorna sia i segreti Edge sia l’SMTP di Auth.

`MAIL_PROVIDER=resend` mantiene disponibile il vecchio adattatore, con le sue credenziali e un dominio verificato. Non è necessario per la configurazione Gmail e non viene selezionato come ripiego automatico per messaggi che potrebbero già essere stati accettati.

Fonti ufficiali e del maintainer:

- Google, password per le app: https://support.google.com/accounts/answer/185833
- Supabase, SMTP personalizzato: https://supabase.com/docs/guides/auth/auth-smtp
- Supabase, limiti Edge e porte vietate: https://supabase.com/docs/guides/functions/limits
- Nodemailer, Gmail: https://nodemailer.com/guides/using-gmail
