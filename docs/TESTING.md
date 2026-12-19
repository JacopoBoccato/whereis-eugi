# Verification and staging checklist

## Automated checks

```bash
npm ci
npm test
npm run check
npm run check:edge
npm run test:edge
npm run build
```

`tests/core.test.js` checks Rome week boundaries, both DST transitions, validation, exact recap text, due events, settings, CSV formula mitigation and ZIP CRC/directory records. `tests/database.test.js` executes migration 001 in actual PostgreSQL via PGlite with local roles and Auth/Storage stubs. It checks RLS across anonymous/unknown/participant/admin identities, uniqueness, atomic answer updates, invalid photo ownership, deadline enforcement, queue claim exclusion and cascading deletion. `tests/auth.test.js` mocks OTP and simultaneous token refresh. `tests/interface.test.js` fills the participant form, adds a mocked decoded photo, reviews, saves, views history, switches to admin and generates/confirms a recap. All network calls in that UI test are blocked. Delivery tests mock the share sheet, clipboard and WhatsApp link; they do not send anything.

The test harness is not a hosted Supabase integration test. It does not validate SMTP delivery, real HEIC decoding, managed Storage policies, Cron extensions or phone browser APIs. `tests/edge_test.ts` exercises the actual Edge handler and SDK with deterministic HTTP stubs: authorization, forbidden admin actions, photo ownership/signing, response relation shapes and mutation-free email previews. No real network requests are permitted. Deno also type-checks the actual Edge entrypoint and pinned Supabase SDK. The static build deliberately excludes backend credentials and dependencies.

## Staging without messages

Use a separate project, disposable synthetic answers and `.env` with `EMAIL_ENABLED=false`. Do not copy production Cron/Vault secrets. Auth OTP tests send a login code if you use real hosted SMTP; for entirely message-free checks, use local Supabase mail capture or the demo. Do not use the WhatsApp button during message-free testing; its unit test covers that code with a fake adapter.

To test participant saves today while preserving production's real dates, run this **only in staging** after migration 001:

```sql
-- Open week 1 now, close it in an hour. Do not use this on real data.
update public.weeks set
 opens_at = now() - interval '1 day',
 invite_at = now() - interval '10 minutes',
 reminder_at = now() + interval '30 minutes',
 closes_at = now() + interval '1 hour'
where id=1;
```

Open `/?week=1`, enter answers and choose one image. Review and save, reload, edit, replace photo. Verify one submission row and one photo reference, and that the old active Storage object was removed. An abandoned temporary upload must not create a completed submission. Temporarily close week 1 in staging with `closes_at=now()-interval '1 minute'`; submitting must fail on the server even if the form was previously opened.

Use the admin laboratory with instants before/at Friday invite, Saturday reminder and Sunday deadline. It only returns previews. Repeat: no new notification or report rows should appear. Use instants around `2027-03-28T18:00:00Z` and `2027-10-31T19:00:00Z`, both Sunday 20:00 in Rome.

To exercise the real worker, invoke the local function using a secret from your own `.env` (do not paste secrets into committed scripts or shared logs): POST `/functions/v1/api` with JSON `{"action":"tick"}` and header `x-cron-secret: YOUR_TEST_SECRET`. Keep email disabled. Repeat twice; SQL queries below must show no duplicate keys. Once closed, report generation uses original answers and the active photo path. A second tick must not overwrite an existing report or its sharing confirmation.

```sql
select key,count(*) from public.notifications group by key having count(*)>1;
select week_id,count(*) from public.reports group by week_id having count(*)>1;
select week_id,user_id,count(*) from public.submissions group by week_id,user_id having count(*)>1;
select * from public.execution_logs order by id desc limit 20;
select id,week_id,kind,status,attempts,last_error from public.notifications;
```

Before enabling production mail, inspect the queue. Enabling sends pending entries. On disposable staging data, remove test reports/notifications deliberately using SQL; production records should never be reset merely to test duplicates.

## Hosted authorization probes

Use test JWTs only, kept out of the repo. In a REST client:

| Request | Expected |
| --- | --- |
| API `state` with only public key/no JWT | 401; no private data |
| API `tick` without/with wrong secret | Rejected |
| API `settings`, `reminder`, `recap`, `shared`, `simulate` with participant JWT | Rejected |
| API `photo` using another user's or arbitrary path | Rejected |
| Direct REST update `profiles.role` with participant JWT | Denied by grants/RLS |
| Direct RPC `save_submission`, `sync_weeks`, `claim_notification`, `replace_configuration` with public/participant/admin JWT | Denied; Edge service only |
| Direct anonymous REST read of submissions/answers/photos | Denied |
| Unknown authenticated user reading weeks/settings/submissions | Empty/denied; no profile |
| Public Storage URL / direct upload / direct signed-URL creation with ordinary client JWT | Denied |
| API `upload`/`submit` outside opening/deadline window | Rejected |
| Admin API `photo` for real submitted photo | 15-minute signed URL |

After sign-out, navigate back, reload and verify that no answers appear without signing in. The service worker must never cache `/auth`, `/rest`, `/functions` or `/storage` responses. Inspect DevTools → Application → Cache Storage. HTTPS and auth tokens in local storage depend on controlling repository access and avoiding injected scripts; no analytics/third-party fonts are loaded.

## Device acceptance before gifting

- Android Chrome and iPhone Safari: OTP login survives restart, sign-out works, long answers and rating work at 320–430px width without horizontal overflow.
- Upload a landscape and portrait JPEG, PNG, WebP and actual HEIC; check correct orientation, one preview, output ≤1.5 MB. Inspect the downloaded JPEG with a metadata inspector: no EXIF/GPS. Corrupt and >25 MiB inputs must show errors. Very old/unsupported HEIC variants should offer camera/JPEG fallback.
- Camera action opens the camera where supported and album action still allows the gallery. No camera permission is requested on page load.
- PWA installation on Android and Add to Home Screen on iOS; installed app launches on the proper repository subpath. Shell can reopen offline; private data is fetched after login when online.
- Administrator can see a photo, copy unchanged text, download it, export JSON/CSV and open the ZIP in an OS archiver.
- On a disposable target conversation you control (only when deliberately authorized to send), verify the native text+file share. Cancel the sheet: no sharing confirmation appears. Unsupported browsers open WhatsApp text with a clear instruction to attach the downloaded photo. Existing group selection remains a human action.
- Existing final reports remain unchanged when future question settings change. A missing response yields the plain no-update report.

## Recovery and maintenance SQL

Review Resend before handling `uncertain`: a send may already have succeeded. Mark it `sent` with the provider ID if confirmed. Only after verifying no delivery occurred should an administrator deliberately reset a specific queue row; doing so outside the provider's idempotency window can duplicate mail. There is intentionally no blind “retry everything” UI.

```sql
-- Inspect errors and stalled invocations.
select * from public.execution_logs where level='error' order by id desc;
select id,key,status,first_attempt,locked_at,last_error from public.notifications
 where status in ('failed','uncertain','sending');
select * from cron.job_run_details order by start_time desc limit 20;
select id,status_code,error_msg from net._http_response order by created desc limit 20;
-- Run periodically after inspection; keeps scheduler history bounded.
delete from cron.job_run_details where end_time < now()-interval '30 days';
-- At year end, after all pending work is resolved:
-- select cron.unschedule('eugi-weekly-worker');
```

Participant deletion also cascades outbox/reports by their subject user ID, preventing a concurrent worker from reinserting data after the account has been removed. An email already handed to a provider cannot be recalled. Provider logs, backups and previously shared WhatsApp messages need their own deletion workflow.

## Automatic individual emails and attachment checks

`tests/email.test.js` validates recipient parsing/deduplication, separate private recipient jobs, stable per-recipient keys, JPEG bytes reconstructed at dispatch, no-response messages and escaped HTML plus plain-text alternatives. The final test in `tests/edge_test.ts` invokes the **actual Cron handler twice**, using deterministic local HTTP stubs. It checks exactly one delivery per unique member, the attached JPEG, matching weekly thought, an empty second delivery pass and no base64 photo in PostgreSQL. The fake Resend endpoint never contacts a real provider. Database tests also apply migration 003 twice to verify it is safe to rerun.

In staging set `RECAP_RECIPIENTS` to synthetic test addresses and keep `EMAIL_ENABLED=false`. The admin simulation shows one payload per recipient plus an attachment filename, without dispatching messages. On a deliberately authorized live mail test, inspect the photo in the received email, the HTML and plain-text versions, individual To headers and the per-recipient queue statuses. Never use a real group for routine automated tests. Gmail/OAuth connection failures in ChatGPT do not affect Resend: the app does not use Gmail OAuth.

La rotazione attuale usa nove destinatari ed esclude l’indirizzo di Eugi. I test verificano nove email con il pensiero, un solo messaggio personale, assenza di altre risposte o foto e idempotenza delle esecuzioni ripetute. Le frasi sono server-only; la build pubblica non contiene il loro catalogo.

## Gmail senza invii reali

`tests/mail-transport.test.js` usa SMTP simulato e il vero compilatore MIME per controllare mittente dedicato, TLS/porta 465, destinatario singolo, allegati e header, errori privi di credenziali e gestione degli esiti incerti. `tests/gmail_test.ts` verifica la generazione MIME anche nel runtime Deno, senza permesso di rete. I test Resend restano esplicitamente sul trasporto simulato Resend. Il test database applica anche la migrazione 008. Nessuno di questi test crea un account Google o invia un’email. La prova Gmail reale richiede ancora l’account e i segreti configurati.
