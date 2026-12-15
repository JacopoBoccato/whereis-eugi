-- Enable pg_cron, pg_net and Vault in the dashboard first.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
-- Before running the schedule below create Vault secrets named app_url and cron_secret.
-- app_url = https://PROJECT.supabase.co (NOT the GitHub Pages URL)
select cron.schedule('eugi-weekly-worker','*/5 * * * *', $$
 select net.http_post(
 url := (select decrypted_secret from vault.decrypted_secrets where name='app_url') || '/functions/v1/api',
 headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',(select decrypted_secret from vault.decrypted_secrets where name='cron_secret')),
 body := '{"action":"tick"}'::jsonb, timeout_milliseconds := 120000
 );
$$);
-- UTC polling; actual due timestamps are created with AT TIME ZONE Europe/Rome.
