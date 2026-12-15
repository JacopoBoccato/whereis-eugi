-- Existing installations: update settings and regenerate future, unopened weeks.
-- Europe/Rome timestamps preserve local 11:00 through daylight saving changes.
begin;
update public.settings
set value = value || '{"invite":"11:00","reminder":"11:00"}'::jsonb
where id = true;
select public.sync_weeks();
commit;
