# Raccolta PDB ed edizione speciale

Il layout attuale è consultabile in [layout-preview.html](layout-preview.html); [layout-mobile.png](layout-mobile.png) è lo schema visivo della disposizione, non uno screenshot del browser. La grafica definitiva verrà definita successivamente.

Le domande fisse sono: stato d’animo, luogo, attività, highlight, prossima settimana, conteggio richiesto e **“Di qualcosa alla PDB.”**, obbligatorio. Seguono una domanda diversa per ogni settimana, il messaggio speciale e la foto obbligatoria. Il vecchio campo disponibilità e i sottotitoli rimossi non fanno più parte dell’interfaccia. Non c’è un’anteprima del recap prima del salvataggio.

La pagina **Edizione speciale** è riservata fino alla fine. Foto, risposte e messaggi generali sono materiale per il futuro prompt dell’organizzatore. Non vengono generati né inviati recap settimanali, neppure dal pulsante amministratore o tramite una richiesta costruita a mano. I vecchi recap già presenti sono nascosti dall’API e dalle policy per gli utenti autenticati; i vecchi invii ancora pendenti vengono annullati dalla migrazione di raccolta. Gli strumenti di esportazione dell’amministratore conservano l’accesso al materiale grezzo per backup e lavorazione finale.

## Rotazione dei messaggi personali

La PDB comprende dieci membri, ma solo i nove amici sono destinatari: Eugi è escluso. La settimana 1 usa il primo nome, la 2 il secondo, … la 9 il nono, la 10 riparte dal primo. Su 52 settimane i primi sette posti ricevono sei messaggi personali e gli ultimi due cinque. L’ordine definitivo verrà scelto quando saranno forniti nomi ed email.

Configura il segreto Edge `PDB_MEMBERS` come array JSON di **esattamente 9** oggetti con ID stabili, nome ed email. Usa `member-01` … `member-09` come ID. Non commettere dati personali in questo repository pubblico. Il frontend riceve solo nome e posto di turno, mai la rubrica email. Non sono stati inseriti indirizzi reali o nomi inventati.

La rubrica va configurata prima dell’avvio reale. Al salvataggio il backend associa il messaggio all’ID del destinatario; non si fida di un indirizzo passato dal browser. Dopo la chiusura, il Cron accoda una sola email per ciascuno dei nove amici, contenente la frase del Buddha. Solo il destinatario di turno riceve anche il testo originale del messaggio speciale. Nessuna di queste email include foto, risposte al questionario, conteggio o messaggio generale alla PDB. Se la rubrica o l’associazione mancano, non viene scelto un destinatario per tentativi. I messaggi di una demo o salvati senza destinatario vanno rivisti prima di un eventuale invio.

## Orari e attivazione

Europe/Rome, inclusi i cambi d’ora: invito venerdì alle **11:00**, promemoria sabato alle **11:00**, chiusura e messaggio speciale domenica alle **20:00**. Il computer può restare spento. Configura Supabase e il Gmail dedicato come nella [guida Gmail](GMAIL_SETUP.md); Resend con dominio verificato resta un’alternativa; in raccolta non serve `RECAP_RECIPIENTS`. Mantieni `EMAIL_ENABLED=false` nei test. Attivalo solo dopo la configurazione reale di destinatari e rubrica.

Per aggiornare un database già esistente esegui le migrazioni mancanti in ordine: 005 aggiorna domande e conteggio; 006 attiva la raccolta riservata; 007 aggiunge domanda settimanale e associazione del destinatario. Non rieseguire la 001 su un database esistente. Tutte le migrazioni sono incluse nel repository; nessuna è stata applicata a servizi esterni.

Gli archivi delle settimane già chiuse restano storici. Le nuove domande vengono applicate alle settimane future. La demo aggiorna anche le settimane ancora aperte per consentire di provare il nuovo layout.

I test dell’API verificano anche che il messaggio speciale vada a un solo destinatario, non contenga gli altri dati della settimana e non sia reinviato a un secondo passaggio del Cron. I test DOM verificano il salvataggio, la pagina finale bloccata e l’assenza dei comandi per il recap settimanale.

Il conteggio settimanale resta salvato nelle risposte ed esportato in JSON/CSV per il recap finale. Nessuna frase del Buddha appare nel sito di Eugi: il frontend e la build pubblica non includono il catalogo delle frasi. Il fondo della pagina del questionario resta vuoto; lo schema mobile termina al pulsante di salvataggio, senza aggiungere una seconda schermata di esempio dell’edizione finale.
