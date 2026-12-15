# Implementation plan

1. Verify provider limits and record operational constraints.
2. Static mobile Italian PWA: authenticated participant, history, administrator, local-only demo.
3. PostgreSQL schema, roles/RLS, transactional submission, private images, settings and durable outbox.
4. Authenticated Edge API and secret-protected Cron worker with Rome scheduling, retries and audit logs.
5. Manual WhatsApp delivery, data exports and privacy deletion.
6. Local unit/security checks and step-by-step setup/maintenance documentation.

Structure: `src/` browser ES modules; `assets/` icons; `supabase/migrations/` SQL; `supabase/functions/` backend; `tests/` Node tests; `docs/` deployment/security checks. No frontend build or runtime dependencies. Supabase client is used only server-side; frontend uses REST/Auth APIs directly.
