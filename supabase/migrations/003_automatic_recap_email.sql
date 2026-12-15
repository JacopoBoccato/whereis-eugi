-- Apply to existing installations before updating the Edge Function.
-- One separate email per recipient; photos stay in private Storage, not the queue JSON.
alter table public.notifications add column if not exists attachment_path text;
