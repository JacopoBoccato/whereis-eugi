-- Run once in a new project. No automatic registration/profile trigger.
create extension if not exists pgcrypto;
create table public.profiles(id uuid primary key references auth.users on delete cascade, role text not null check(role in ('participant','admin')), display_name text not null default 'Eugi');
create unique index one_participant on public.profiles(role) where role='participant';
create function public.is_admin() returns boolean language sql stable security definer set search_path=public as $$select exists(select 1 from profiles where id=auth.uid() and role='admin')$$;
create table public.settings(id boolean primary key default true check(id), value jsonb not null);
insert into public.settings values(true,'{"start":"2027-01-04","end":"2028-01-02","weeks":52,"timezone":"Europe/Rome","invite":"11:00","reminder":"11:00","close":"20:00","recapMode":"year_end"}');
create table public.questions(id text primary key, label text not null, type text not null check(type in ('short','long','rating','number','choice','yesno','date')), required boolean not null default true, options jsonb, min integer, max integer, position integer not null);
insert into public.questions(id,label,type,required,min,max,position) values
('mood','Come stai questa settimana?','rating',true,1,10,1),('place','Dove ti trovi?','short',true,null,null,2),('activities','Cosa hai fatto questa settimana?','long',true,null,null,3),('best','Highlight della settimana','short',true,null,null,4),('next','Cosa farai la prossima settimana?','long',true,null,null,5),('partners_count','Fighe chiavate questa settimana','number',true,0,null,6),('group','Di qualcosa alla PDB.','long',true,null,null,7),('weekly_question','La domanda della settimana','long',true,null,null,8),('special_message','Il messaggio speciale','long',true,null,null,9);
create table public.weeks(id integer primary key check(id>0), opens_at timestamptz not null, invite_at timestamptz not null, reminder_at timestamptz not null, closes_at timestamptz not null, questions jsonb not null);
create table public.submissions(id uuid primary key default gen_random_uuid(),week_id integer not null references weeks on delete cascade,user_id uuid not null references profiles on delete cascade,submitted_at timestamptz not null default now(),updated_at timestamptz not null default now(),special_recipient_id text,special_recipient_name text,unique(week_id,user_id));
create table public.answers(submission_id uuid references submissions on delete cascade,question_id text not null,value jsonb not null,primary key(submission_id,question_id));
create table public.photos(submission_id uuid primary key references submissions on delete cascade,path text unique not null,bytes integer not null check(bytes>0 and bytes<=1500000),mime text not null check(mime='image/jpeg'));
create table public.reports(user_id uuid not null references profiles on delete cascade,week_id integer primary key references weeks on delete cascade,body text not null,photo_path text,generated_at timestamptz not null default now(),shared_at timestamptz,shared_by uuid references profiles on delete set null);
create table public.notifications(user_id uuid not null references profiles on delete cascade,id uuid primary key default gen_random_uuid(),week_id integer references weeks on delete cascade,kind text not null,key text unique not null,payload jsonb not null,attachment_path text,status text not null default 'pending' check(status in ('pending','sending','sent','failed','uncertain','cancelled')),attempts integer not null default 0,next_attempt timestamptz not null default now(),first_attempt timestamptz,locked_at timestamptz,sent_at timestamptz,last_error text,provider_id text,delivery_provider text check(delivery_provider in ('gmail','resend')));
create table public.execution_logs(id bigint generated always as identity primary key,created_at timestamptz not null default now(),level text not null,event text not null,detail text);

alter table profiles enable row level security; alter table settings enable row level security; alter table questions enable row level security; alter table weeks enable row level security; alter table submissions enable row level security; alter table answers enable row level security; alter table photos enable row level security; alter table reports enable row level security; alter table notifications enable row level security; alter table execution_logs enable row level security;
create policy profile_read on profiles for select to authenticated using(id=auth.uid() or public.is_admin());
create policy settings_read on settings for select to authenticated using(exists(select 1 from profiles where id=auth.uid()));
create policy questions_read on questions for select to authenticated using(exists(select 1 from profiles where id=auth.uid()));
create policy weeks_read on weeks for select to authenticated using(exists(select 1 from profiles where id=auth.uid()));
create policy submission_read on submissions for select to authenticated using(user_id=auth.uid() or public.is_admin());
create policy answers_read on answers for select to authenticated using(exists(select 1 from submissions s where s.id=submission_id and (s.user_id=auth.uid() or public.is_admin())));
create policy photos_read on photos for select to authenticated using(exists(select 1 from submissions s where s.id=submission_id and (s.user_id=auth.uid() or public.is_admin())));
create policy reports_read on reports for select to authenticated using(public.is_admin() and exists(select 1 from public.settings where value->>'recapMode'='weekly'));
create policy notifications_read on notifications for select to authenticated using(public.is_admin());
create policy logs_read on execution_logs for select to authenticated using(public.is_admin());
-- All mutations go through the checked Edge API; clients have no write privileges.
revoke all on all tables in schema public from anon,authenticated;
grant select on profiles,settings,questions,weeks,submissions,answers,photos,reports,notifications,execution_logs to authenticated;
grant all on all tables in schema public to service_role;
grant usage,select on all sequences in schema public to service_role;
revoke create on schema public from public,anon,authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('weekly-photos','weekly-photos',false,1500000,array['image/jpeg']);
-- No direct Storage policies: only Edge service client signs URLs after authorization.

create function public.sync_weeks() returns void language plpgsql security definer set search_path=public as $$
declare s jsonb; q jsonb; d date; n integer;
begin
 select value into s from settings where id; select jsonb_agg(to_jsonb(x) order by position) into q from questions x;
 for n in 1..(s->>'weeks')::int loop
 d:=(s->>'start')::date + (n-1)*7;
 if d>(s->>'end')::date then exit; end if;
 insert into weeks values(n,d::timestamp at time zone 'Europe/Rome', (d+4+(s->>'invite')::time) at time zone 'Europe/Rome',(d+5+(s->>'reminder')::time) at time zone 'Europe/Rome', (least(d+6,(s->>'end')::date)+(s->>'close')::time) at time zone 'Europe/Rome',q)
 on conflict(id) do update set opens_at=excluded.opens_at,invite_at=excluded.invite_at,reminder_at=excluded.reminder_at,closes_at=excluded.closes_at,questions=excluded.questions where weeks.opens_at>now() and not exists(select 1 from submissions where week_id=weeks.id);
 end loop;
 delete from weeks where id>(s->>'weeks')::int and opens_at>now() and not exists(select 1 from submissions where week_id=weeks.id);
end $$;
select public.sync_weeks();

create function public.save_submission(p_user uuid,p_week int,p_answers jsonb,p_path text,p_bytes int) returns uuid language plpgsql security definer set search_path=public as $$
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
 insert into submissions(week_id,user_id,special_recipient_id,special_recipient_name) values(p_week,p_user,p_answers->>'_special_recipient_id',p_answers->>'_special_recipient_name') on conflict(week_id,user_id) do update set updated_at=now(),special_recipient_id=excluded.special_recipient_id,special_recipient_name=excluded.special_recipient_name returning id into sid;
 delete from answers where submission_id=sid;
 insert into answers select sid,elem->>'id',p_answers->(elem->>'id') from jsonb_array_elements(w.questions) elem where p_answers ? (elem->>'id');
 insert into photos values(sid,p_path,p_bytes,'image/jpeg') on conflict(submission_id) do update set path=excluded.path,bytes=excluded.bytes;
 return sid;
end $$;

create function public.claim_notification() returns setof public.notifications language sql security definer set search_path=public as $$
 update notifications set status='sending',locked_at=now(),attempts=attempts+1,first_attempt=coalesce(first_attempt,now()) where id=(select id from notifications where status in ('pending','failed') and attempts<5 and next_attempt<=now() order by next_attempt for update skip locked limit 1) returning *;
$$;
create function public.replace_configuration(p_settings jsonb,p_questions jsonb) returns void language plpgsql security definer set search_path=public as $$
begin
 update settings set value=p_settings where id;
 delete from questions;
 insert into questions(id,label,type,required,options,min,max,position) select x->>'id',x->>'label',x->>'type',coalesce((x->>'required')::boolean,false),x->'options',(x->>'min')::int,(x->>'max')::int,ord::int from jsonb_array_elements(p_questions) with ordinality as a(x,ord);
 perform sync_weeks();
end $$;
revoke execute on function public.sync_weeks(),public.save_submission(uuid,int,jsonb,text,int),public.claim_notification(),public.replace_configuration(jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.sync_weeks(),public.save_submission(uuid,int,jsonb,text,int),public.claim_notification(),public.replace_configuration(jsonb,jsonb) to service_role;
