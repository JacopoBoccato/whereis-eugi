# Dove sei, Eugi?

Applicazione privata in italiano per raccogliere un anno di Eugi. Ogni settimana: questionario, domanda dedicata, foto, messaggio alla PDB e messaggio speciale per un membro a rotazione. La configurazione attuale è **raccolta riservata (`recapMode: year_end`)**: nessun recap settimanale viene generato, mostrato o inviato agli amici. Il messaggio speciale, invece, viene recapitato soltanto al destinatario di turno.

Il recap finale in stile Spotify è un’edizione speciale da costruire con il prompt dell’organizzatore, che verrà fornito più avanti. La pagina è bloccata durante l’anno; non è stata inventata una presentazione finale al posto di quel prompt. [Flusso aggiornato e rotazione PDB](docs/RACCOLTA_PDB.md). [Anteprima del layout](docs/layout-preview.html).

**Codice e demo mobile pubblicati.** Repository: [JacopoBoccato/whereis-eugi](https://github.com/JacopoBoccato/whereis-eugi). [Apri la demo dal telefono](https://jacopoboccato.github.io/whereis-eugi/?demo=1). La demo salva solo sul browser; Supabase, Resend e la rubrica reale restano da configurare. Nessuna email reale è stata inviata. Read [provider limits](docs/PROVIDERS.md) before choosing Free: Supabase can pause Free projects, including their automation. A guarantee of uninterrupted, unattended operation is incompatible with the Free tier.

## Mittente Gmail dedicato

Il percorso scelto ora è un nuovo account Gmail dedicato alla PDB. Il backend supporta `MAIL_PROVIDER=gmail`, SMTP TLS sulla porta 465 e password per le app conservata nei segreti Edge. Il tuo account personale non è usato come mittente. [Guida Gmail passo passo](docs/GMAIL_SETUP.md). La creazione dell’account e la prima prova reale richiedono ancora il tuo intervento; nessuna password va inviata in chat.

Per aggiornare un database esistente applica la migrazione **008_mail_provider.sql** prima della nuova funzione. Le istruzioni Resend sotto restano valide per l’opzione alternativa `MAIL_PROVIDER=resend`; non occorre un dominio verificato per usare l’account Gmail. Configura anche l’SMTP di Supabase Auth separatamente per i codici di accesso.

## Tema Buddha e 52 pensieri

Il sito usa colori zafferano, oro e terra, illustrazioni del Buddha in meditazione e una raccolta già completa di **52 pensieri**, riservati alle email. Ogni settimana tutti i nove amici ricevono il pensiero; solo il destinatario di turno riceve anche il messaggio speciale. Le frasi non sono incluse nel sito pubblicato e non compaiono nell’interfaccia di Eugi. Le risposte del partecipante restano intatte.

La raccolta è in `supabase/functions/_shared/quotes.js`; [tutte le 52 frasi con i riferimenti](docs/52_FRASI.md) sono disponibili per la revisione. Si tratta di adattamenti italiani di versi del Dhammapada, chiaramente indicati come tali. Non vengono scaricate o generate frasi durante l’uso. Il tema non richiede modifiche allo schema; per aggiornare una vecchia installazione alla consegna automatica con foto applica `003_automatic_recap_email.sql`. Per un’installazione già pubblicata servono l’aggiornamento dei file statici e della funzione `api`; questo progetto non esegue pubblicazioni automatiche.

## Flusso attuale

Venerdì **11:00**: link a Eugi. Sabato **11:00**: promemoria se manca la risposta. Domenica **20:00**: chiusura, archiviazione della settimana e invio del solo messaggio personale al destinatario di turno. Foto e messaggio generale alla PDB restano nella raccolta per l’edizione finale.

La rotazione ha 9 posti, senza Eugi. Nomi, email e ordine verranno definiti con l’organizzatore. Si configurano nel segreto `PDB_MEMBERS`, senza pubblicare gli indirizzi nel sito. Fino alla configurazione non partono messaggi speciali verso destinatari inventati. La raccolta contiene 52 domande editoriali modificabili nel file `supabase/functions/_shared/weekly.js`.

Le sezioni storiche sotto relative alla consegna del recap a tutti gli amici descrivono soltanto l’opzione precedente, attivabile esplicitamente con `recapMode: weekly`; **non è la modalità attuale**. Per l’avvio usa le istruzioni della [raccolta PDB](docs/RACCOLTA_PDB.md).

## Quick local start in VS Code

Install Node 20.19+ (Node 22+ recommended) and Python 3. Open this directory in VS Code, then use its terminal:

```bash
npm ci
npm test
npm run check
npm run check:edge
npm run test:edge
npm run dev
```

Open <http://localhost:5173/?demo=1>. The demo uses only your browser's local storage; it has a participant/admin switch and a simulated UTC clock. Try rating, answers, a real photo, review and save, history, dashboard, recap and export. Demo recap/reminder buttons never send emails. Reset clears demo data. The ordinary URL shows login once Supabase public configuration is supplied. The UI works without installing npm dependencies; npm packages are development tools except the vendored, lazy-loaded HEIC decoder.

No browser connection was available in the implementation environment. Automated DOM interaction tests cover the form-to-dashboard workflow; native camera, Web Share, installability and actual HEIC files still need device checks in the checklist below.

## Project map

- `index.html`, `styles.css`, `src/`: vanilla browser application; `config.js` contains public connection information only.
- `src/delivery.js`: replaceable manual delivery adapter (copy, native file share, WhatsApp link).
- `supabase/migrations/001_schema.sql`: complete schema, settings, questions, 52 calendar rows, constraints, RLS, private bucket and service-only transactions.
- `supabase/migrations/002_cron.sql`: five-minute Supabase Cron invocation using Vault secrets.
- `supabase/migrations/003_automatic_recap_email.sql`: idempotent photo-reference upgrade for existing queues.
- `supabase/migrations/004_morning_schedule.sql`: moves Friday/Saturday notifications to 11:00 for existing installations and future weeks.
- `supabase/migrations/005_questionnaire_refresh.sql`: updates the questionnaire and adds validated integer counts for existing installations.
- `supabase/functions/_shared/email.js`: independent recipient jobs, HTML/plain-text email template and JPEG attachments.
- `supabase/functions/_shared/mail-transport.js`: server-only Gmail SMTP and Resend transports, safe failure classification and sender checks.
- `supabase/migrations/008_mail_provider.sql`: provider tracking for notification attempts.
- `supabase/functions/api/index.ts`: authenticated participant/admin endpoints and secret-protected worker.
- `supabase/functions/_shared/logic.js`: schedule, configuration validation and recap formatting.
- `tests/`: date/DST, questionnaire, ZIP/CSV, auth refresh, delivery, PostgreSQL/RLS, and DOM workflow tests.
- `scripts/build-site.mjs`: copies an explicit public-file allowlist to `dist/`.
- `PLAN.md`: implementation plan written before implementation.

## 1. Create a GitHub repository

When ready to publish, create a **public** repository in GitHub (e.g. `whereis-eugi`). GitHub Free Pages supports public repositories. This source directory may be supplied with a read-only placeholder `.git`; use a fresh working copy if `git status` reports that it is not a repository. Never delete or overwrite a real existing Git history. In a normal writable checkout, initialize Git if needed, add the source files, commit and connect the remote using the commands GitHub provides. Do not commit `.env`, exported answers, photos or provider secrets.

Use a separate private location for backups. The public website contains no personal responses; answers and photos stay behind Supabase authorization.

## 2. Create Supabase

Create a project in an EU region, save the database password in a password manager, and note the project reference, project URL and **publishable key** (or legacy anon key). The frontend key is intentionally public. The secret/service-role key must never be in the browser or repository.

In `config.js`, enter only:

```js
export const config = {
  supabaseUrl: 'https://PROJECT.supabase.co',
  anonKey: 'YOUR_PUBLIC_PUBLISHABLE_OR_ANON_KEY'
};
```

## 3. Execute database migrations

Open Supabase → SQL Editor. Run **only** `supabase/migrations/001_schema.sql` first, once on a new project. It creates all tables and a private `weekly-photos` bucket. Do not rerun this migration as a configuration update. Change settings through the dashboard after creating accounts. For an existing installation apply `003_automatic_recap_email.sql` before deploying the updated API; it is safe on new installations too. Run the Cron migration later, after Vault is ready.

Alternatively, install the official Supabase CLI and use `supabase link --project-ref PROJECT_REF`, then `supabase db push` **only after preparing Vault and reviewing all migrations**. This command applies all migrations. The SQL Editor route makes the initial dependency order clearer.

The initial calendar starts **Monday 4 January 2027** and contains **52 weeks**, ending Sunday 2 January 2028 at 20:00 Europe/Rome. Weeks are prepared in advance: a new week's questionnaire becomes available at its stored opening time without needing a computer or a midnight job. All answers and questions belong to a numbered week. There is one submission and one active photo reference per week, and one final recap per week.

## 4. Configure authentication

In Authentication settings:

1. Enable the Email provider and **disable new user signups**. There is no public registration form; the OTP request also specifies `create_user: false`.
2. Set Site URL to `https://YOUR_USER.github.io/YOUR_REPO/`. Add `http://localhost:5173/` to allowed redirect URLs for development.
3. Under Email Templates → **Magic Link**, replace the link template with a code template, for example `<h2>Il tuo codice di accesso</h2><p>{{ .Token }}</p>`. The app uses email OTP verification rather than a redirect or password form.
4. Configure custom SMTP using the verified sending domain from step 8. Supabase's default email service is restricted and unsuitable for arbitrary invited recipients. Follow the SMTP host, port and credentials in your Resend dashboard; use the Resend API key as the SMTP password. Keep the provider rate limits enabled; do not make verification codes long-lived.
5. The frontend stores access and refresh tokens in local storage and refreshes access automatically. Use trusted devices and the **Esci** button on shared devices. Shell-only service-worker caches never contain API responses or photographs.

## 5. Create the participant and administrator

In Authentication → Users → Add user, create the two accounts manually and mark email confirmed. If the UI requires a password, generate a unique random one; the app signs in with an emailed code. Do not use an invitation option unless you intend to send an actual email. Copy their user UUIDs and run:

```sql
insert into public.profiles(id, role, display_name) values
('PARTICIPANT_AUTH_UUID', 'participant', 'Eugi'),
('ADMIN_AUTH_UUID', 'admin', 'Amministratore');
```

A partial unique index allows only one participant. Only SQL/service operations can create or change roles. An authenticated user without an authorized profile has no application access. The administrator opens `#admin`; the participant cannot execute admin actions even by constructing HTTP requests.

## 6. Storage and photo handling

Migration 001 creates the bucket with `public=false`, JPEG-only content type and a **1,500,000-byte** output limit. Do not make it public and do not add anonymous read policies. The browser uploads through the checked Edge API; clients have no direct Storage write access. The API issues 15-minute signed download URLs only after checking ownership or administrator role. Signed URLs are bearer links: anyone you give one to can use it until expiry.

JPEG, PNG and WebP are decoded locally; HEIC/HEIF first use native decoding, then the bundled `heic2any` decoder when needed. Camera capture is offered separately. Maximum input is 25 MiB. Images are resized to a 1600-pixel longest side, drawn to a fresh canvas and re-encoded as JPEG: original EXIF/GPS metadata is not copied. Unsupported/corrupted HEIC variants give a clear conversion error; camera/JPEG is a fallback. Animated/multi-image input becomes one still photo. Heavy HEIC decoding can take time on older phones.

Each save atomically replaces the answers and active photo reference. The old active photo is then removed. Uncommitted uploads are bounded to six files per week, with temporary files older than an hour cleared on the next upload. A failed cleanup can leave an orphan; backups include only referenced photos. See maintenance for orphan removal. At maximum size, 52 active photographs occupy **78 MB decimal**, below the 1 GB allowance; they are usually smaller.

## 7. Deploy the Edge API

Install the official Supabase CLI using its [installation documentation](https://supabase.com/docs/guides/local-development/cli/getting-started). Copy `.env.example` to `.env`, enter the actual emails and sending domain, and generate a strong random `CRON_SECRET` (for example `openssl rand -hex 32`). Use the same secret in Vault. Set `APP_URL` to the final Pages URL, including trailing `/`. For a local-only backend test, set it to `http://localhost:5173/`.

Keep `EMAIL_ENABLED=false` throughout testing. Supabase automatically supplies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions; do not put those in `config.js`.

```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase secrets set --env-file .env
supabase functions deploy api --no-verify-jwt
```

`verify_jwt=false` is intentional: the single endpoint accepts a custom Cron secret for scheduled calls, and all other actions independently validate the bearer token through `auth.getUser`. A public key alone never authorizes data access. Keep the checks in the handler intact.

For local Supabase with Docker, use `supabase start`, run migration 001 through the local Studio SQL editor, create the test accounts/profiles there, and `supabase functions serve api --env-file .env --no-verify-jwt`. Use the printed local project URL/public key in `config.js`. Local SMTP goes to the local mail capture service; never put production mail credentials into this test setup.

## 8. Configure Resend

Create a free Resend account, verify a domain you control using its DNS records, and generate an API key restricted to sending where available. `EMAIL_FROM` must use that verified domain. The test domain is restricted to testing recipients and cannot reliably deliver to your friend. Domain registration, if you do not already own one, is a separate annual expense. Use the same provider's SMTP configuration for OTP login.

Disable open/click tracking for these private personal messages. Confirm the sender, participant and administrator addresses carefully. Weekly messages use the REST API, independently of Supabase Auth SMTP. Recap emails include all original answers, the fixed weekly Buddha thought and the **JPEG photo as an attachment**. They have a themed HTML version and a plain-text alternative. Every group member gets an individual message without needing a site account. Only the administrator copy also includes the private dashboard link. The queue stores the immutable final photo path; the worker reads the JPEG at dispatch rather than storing base64 photos in PostgreSQL.

## 9. Configure Supabase Cron

Enable `pg_cron`, `pg_net` and Vault in Database → Extensions if not already available. In Vault create these secrets through the dashboard, keeping their values out of committed SQL:

| Vault name | Value |
| --- | --- |
| `app_url` | `https://YOUR_PROJECT.supabase.co` (backend, not Pages) |
| `cron_secret` | Exactly the same random value as Edge `CRON_SECRET` |

Then run `supabase/migrations/002_cron.sql` once. Cron polls every five minutes (UTC), and the Edge worker compares stored `timestamptz` deadlines. PostgreSQL constructs them using `AT TIME ZONE 'Europe/Rome'`, so Friday 11:00, Saturday 11:00 and Sunday 20:00 follow daylight saving automatically. A job is detected within five minutes; each worker invocation dispatches at most five emails, so larger groups drain over subsequent five-minute polls, plus provider delay. No GitHub Actions schedule is used.

Inspect Cron → Jobs/History and Edge Function logs. `net.http_post` is asynchronous: a successful Cron SQL execution alone does not prove the HTTP request succeeded; inspect `net._http_response` and the application's `tick_complete` log. A paused or unavailable database cannot execute Cron or send its own outage alert.

## 10. Test the complete weekly workflow without real messages

Keep `EMAIL_ENABLED=false`. See [the full checklist and security probes](docs/TESTING.md).

- Run the local demo with the January sample clock. Save/edit an answer, replace the photo, review history, switch to admin, generate a recap, export JSON/CSV/ZIP and confirm a simulated share. Do not press the WhatsApp share button when you do not intend to open the actual WhatsApp composer.
- Run `npm test`, `npm run test:edge` and `npm run check:edge`. Tests use fake data and block/mock network calls. Database tests run actual PostgreSQL in PGlite with local Auth/Storage table stubs, exercising the migration, RLS, service-only RPC restrictions, constraints, deadline and rollback behavior. Hosted GoTrue/Storage are not emulated by these stubs.
- On a **separate staging project**, sign in as each role. The admin laboratory accepts a simulated UTC timestamp, evaluates the real week's deadlines and returns exact email payloads without sending or persisting reports/notifications. This does not bypass production deadlines for participant submission.
- To test actual submission and week rollover in staging now, move `start`, `end` and `weeks` through settings to a calendar including today before its first week begins, or use the controlled SQL fixture in `docs/TESTING.md`. Never change production timestamps for tests.
- Invoke the worker with its Cron secret twice while mail is disabled. Expect one durable queue row per `(week, kind, recipient)` key, one final report per week, and no outbound email. Inspect statuses and logs. Delete these staging fixtures before enabling live mail. Never copy a production database's live Cron job/secrets into a test project.

## 11. Configure questions and schedule

Admin → Impostazioni contains two editable, validated JSON documents: calendar and questions. This is the single live source for configuration; `src/core.js` defaults are demo/initial reference data. To change the initial production seed before first setup, edit migration 001 consistently.

Question types: `short`, `long`, `rating` (`min`, `max`, span ≤20), `number` (non-negative integer count, optional `min`/`max`), `choice` (`options` array), `yesno` (Sì/No), and `date`. Give each question a unique stable `id`, `label` and `required` boolean. Keep at least one question. Answers allow up to 6000 characters each. The photo is always a separate required field, exactly one active photo per submission.

`start` must be a Monday, `end` must include all configured weeks, `weeks` is 1–104, and times are `HH:mm`. The schedule's days remain Friday/Saturday/Sunday; their times are configurable. The timezone is intentionally fixed to Europe/Rome. Once the year has begun, its start date cannot be moved. Changes affect only future unopened weeks without submissions; opened/history question snapshots and deadlines remain intact. Increasing duration creates more calendar rows; decreasing it removes only future empty weeks. Never reuse this database for a second participant or year without exporting and planning the archive.

## 12. Enable GitHub Pages and deploy the static site

Only do this when you intend to publish. The source does not contain a workflow that deploys automatically.

```bash
npm run build
```

The `dist/` allowlist includes only public frontend files, public configuration, icons, the licensed HEIC decoder and the shared pure validation module. Do not upload `.env`, `node_modules`, backups, SQL or backend source as site assets. Publish the contents of `dist/` at the root of a `gh-pages` branch in your normal writable Git repository (you may use GitHub's web upload interface for a first deployment). In repository Settings → Pages choose **Deploy from a branch**, `gh-pages`, `/ (root)`, then Save. `.nojekyll` preserves the `_shared` directory. Wait for the Pages deployment and enable HTTPS. The default Pages deployment workflow is just static publishing, not weekly automation.

The app uses relative paths and supports project URLs such as `/whereis-eugi/`. Verify `config.js`, Supabase Site URL, Edge `APP_URL` and OTP SMTP settings. Sign in as both roles. On Android choose Install app; on iPhone Safari choose Share → Add to Home Screen. The PWA caches only its shell; submitting answers requires internet. It does not silently keep offline answer drafts or private photo caches.

## 13. Go live, sharing and reliability

After staging tests pass and you explicitly decide to start delivery, in the old weekly-recap mode configure `RECAP_RECIPIENTS` and then set `EMAIL_ENABLED=true` using the Supabase secrets UI/CLI and verify the first Friday notification. **Enabling email drains pending queued messages**, so inspect/delete disposable staging queue rows first. A manual reminder uses the same durable weekly key as Saturday's reminder: it can consume that week's single reminder. A final recap can only be generated after the deadline; use the preview button beforehand.

Queue claims use `FOR UPDATE SKIP LOCKED`; unique keys prevent duplicate queue rows and reports. Provider requests reuse the same idempotency key and frozen payload. Five attempts use exponential backoff; stale locks recover after ten minutes. Ambiguous failures older than 23 hours become `uncertain` rather than risking a duplicate beyond Resend's 24-hour key lifetime. A process could have sent successfully before its database acknowledgement failed: exact-once delivery across two services is not guaranteed. Inspect Resend delivery history before any manual recovery; `sent` means Resend accepted the email, not that it reached the inbox. Use the provider's bounce/delivery view for that.

Errors appear in dashboard logs and notification rows; email failures enqueue at most one admin error alert per UTC day. If the email provider itself is down, its error email cannot arrive; inspect the dashboard/provider alerts. Worker-level errors are logged and Cron history is another diagnostic. Application execution logs retain 90 days. Reports and notification records persist for the year or until personal-data deletion.

Automatic group emails need no weekly action or sharing confirmation. To additionally share on WhatsApp, open the final recap, use **Copia messaggio**, **Scarica foto**, or **Condividi su WhatsApp**. On capable devices the Web Share API opens the system sheet with text and the JPEG. Otherwise the WhatsApp composer opens with the text; attach the downloaded photo yourself and select the existing group. Press **Conferma invio al gruppo** only after you have sent it. A native share-sheet success is not proof of WhatsApp delivery, so it never automatically sets the confirmation.

## 14. Back up and restore

Export all answers as JSON and CSV and photographs as ZIP from the admin dashboard at least monthly. JSON includes question snapshots, week timestamps and final reports; CSV is convenient for reading but not a full restore. A full ZIP can use considerable browser memory (up to ~78 MB active JPEGs plus overhead).

For a database backup use the official CLI: `supabase db dump --linked --file backup-schema.sql` and `supabase db dump --linked --data-only --use-copy --file backup-data.sql`, following Supabase's current restore guide for Auth roles and managed schemas. **Database dumps do not include Storage file bytes**; keep the photo ZIP too. Encrypt backups and keep them outside this public repository. Test restoration into an isolated project with Cron unscheduled and email disabled, then recreate authorized users/profiles and restore object paths carefully. Auth users/passwords/keys and bucket files require their own migration steps; a JSON export alone is not a one-click database restore.

## 15. Maintain for the year and delete data

Once a month: inspect the last `tick_complete`, queue failures, Cron HTTP responses, Resend bounces, quota use, project pause emails, SSL/domain/DNS and backups. Test on a phone after major OS updates. Recheck provider terms/prices periodically. Rotate leaked secrets immediately and update Vault and Edge secrets together. Do not rely on Cron activity as a guaranteed anti-pause workaround. An independent uptime monitor can warn about a stalled backend, but does not restore a paused project.

Inspect orphan objects by comparing bucket paths against `photos.path` and `reports.photo_path`. Remove only unreferenced objects older than 24 hours after backing up; a participant can still be editing a current photo. Remove old `cron.job_run_details` rows regularly (example in `docs/TESTING.md`) to avoid unbounded scheduler history. After week 52 is complete and all emails are settled, unschedule the worker with `select cron.unschedule('eugi-weekly-worker');`; archive/export the data and agree with the participant when to delete it.

Participant → Il tuo anno → Privacy e dati personali → Elimina requires typing `ELIMINA`. The backend removes that participant's photos (including temporary uploads), reports, notification payloads and Auth user; submissions/answers/profile cascade. With no participant profile, the worker stops creating messages. If a provider/storage operation fails, the app reports the failure and the operation can be retried. Email copies already delivered to friends, copies shared to WhatsApp, provider email logs, administrator exports and database backups require separate deletion according to your retention agreement. No location is collected automatically. Use the gift with the participant's informed agreement about sharing with the group.

## Costs and known limits

See [verified provider limits and sources](docs/PROVIDERS.md). For N distinct recap recipients including the administrator, the maximum regular volume is `52 × (N + 2)` emails/year, plus OTP/errors (for 10 recipients: 624 emails/year), 52 JPEGs ≤78 MB and roughly 8,640 scheduled invocations in a 30-day month. Free quotas comfortably cover these volumes, **but free service availability is not guaranteed**. Resend needs a verified domain for real recipients; buying a domain may be the only routine expense if you accept Free's pause risk. Supabase Pro starts at US$25/month at the time checked, before taxes/extras, and removes inactivity pausing. No paid upgrade has been ordered.
