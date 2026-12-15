begin;
update public.settings set value=value || '{"recapMode":"year_end"}'::jsonb where id;
update public.notifications set status='cancelled',last_error='Recap settimanali disattivati: edizione finale riservata' where kind='recap' and status in ('pending','failed','sending','uncertain');
drop policy reports_read on public.reports;
create policy reports_read on public.reports for select to authenticated using(public.is_admin() and exists(select 1 from public.settings where value->>'recapMode'='weekly'));
commit;
