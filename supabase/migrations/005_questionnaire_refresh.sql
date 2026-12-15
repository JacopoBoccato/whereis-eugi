-- Apply the revised questionnaire to future weeks; keep historical snapshots.
begin;
alter table public.questions drop constraint questions_type_check;
alter table public.questions add constraint questions_type_check check(type in ('short','long','rating','number','choice','yesno','date'));
update public.questions set label='Highlight della settimana' where id='best';
delete from public.questions where id='available';
insert into public.questions(id,label,type,required,min,max,position)
values('partners_count','Fighe chiavate questa settimana','number',true,0,null,6)
on conflict(id) do update set label=excluded.label,type=excluded.type,required=excluded.required,min=excluded.min,max=excluded.max,position=excluded.position;
update public.questions set label='Di qualcosa alla PDB.',required=true where id='group';
create or replace function public.save_submission(p_user uuid,p_week int,p_answers jsonb,p_path text,p_bytes int) returns uuid language plpgsql security definer set search_path=public as $$
declare w weeks; sid uuid; q jsonb; v jsonb;
begin
 select * into w from weeks where id=p_week for update;
 if w.id is null or now()<w.opens_at or now()>=w.closes_at then raise exception 'Questionario chiuso'; end if;
 if not exists(select 1 from profiles where id=p_user and role='participant') then raise exception 'Non autorizzato'; end if;
 if p_path not like p_user::text||'/'||p_week::text||'/%' or not exists(select 1 from storage.objects where bucket_id='weekly-photos' and name=p_path) then raise exception 'Foto mancante'; end if;
 for q in select * from jsonb_array_elements(w.questions) loop
 v:=p_answers->(q->>'id');
 if (q->>'required')::boolean and (v is null or v='null'::jsonb or trim(v#>>'{}')='') then raise exception 'Risposta obbligatoria: %',q->>'label'; end if;
 if length(coalesce(v#>>'{}',''))>6000 then raise exception 'Risposta troppo lunga'; end if;
 if v is not null and v<>'null'::jsonb and v<>'""'::jsonb then
 if jsonb_typeof(v) not in ('string','number') then raise exception 'Tipo risposta non valido'; end if;
 if q->>'type'='rating' and ((v#>>'{}') !~ '^\d+$' or (v#>>'{}')::numeric<coalesce((q->>'min')::int,1) or (v#>>'{}')::numeric>coalesce((q->>'max')::int,10)) then raise exception 'Valutazione non valida'; end if;
 if q->>'type'='number' and ((v#>>'{}') !~ '^\d+$' or (v#>>'{}')::numeric<coalesce((q->>'min')::numeric,0) or (v#>>'{}')::numeric>coalesce((q->>'max')::numeric,9007199254740991)) then raise exception 'Conteggio non valido'; end if;
 if q->>'type'='choice' and not (q->'options' @> jsonb_build_array(v)) then raise exception 'Scelta non valida'; end if;
 if q->>'type'='yesno' and v#>>'{}' not in ('Sì','No') then raise exception 'Risposta non valida'; end if;
 if q->>'type'='date' and (v#>>'{}') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Data non valida'; end if;
 end if;
 end loop;
 insert into submissions(week_id,user_id) values(p_week,p_user) on conflict(week_id,user_id) do update set updated_at=now() returning id into sid;
 delete from answers where submission_id=sid;
 insert into answers select sid,elem->>'id',p_answers->(elem->>'id') from jsonb_array_elements(w.questions) elem where p_answers ? (elem->>'id');
 insert into photos values(sid,p_path,p_bytes,'image/jpeg') on conflict(submission_id) do update set path=excluded.path,bytes=excluded.bytes;
 return sid;
end $$;

revoke execute on function public.save_submission(uuid,int,jsonb,text,int) from public,anon,authenticated;
grant execute on function public.save_submission(uuid,int,jsonb,text,int) to service_role;
select public.sync_weeks();
commit;
