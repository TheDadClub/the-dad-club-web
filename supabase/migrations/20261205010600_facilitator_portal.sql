begin;
create table public.facilitator_profiles (
  user_id uuid primary key references auth.users(id) on delete restrict,
  display_name text not null check (length(trim(display_name)) between 1 and 100),
  legal_name text check (length(trim(legal_name)) between 1 and 150),
  payment_email text check (length(trim(payment_email)) between 3 and 254),
  active boolean not null default true,
  cleared_to_deliver boolean not null default false,
  payment_setup_complete boolean not null default false
);

create table public.facilitator_assignments (
  facilitator_id uuid not null references public.facilitator_profiles(user_id) on delete restrict,
  session_id uuid not null references public.program_sessions(id) on delete restrict,
  primary key (facilitator_id, session_id)
);

create table public.facilitator_timesheets (
  id uuid primary key default gen_random_uuid(),
  facilitator_id uuid not null references public.facilitator_profiles(user_id) on delete restrict,
  status text not null default 'draft' check (status in ('draft','submitted','returned','approved','paid')),
  review_note text not null default '' check (length(review_note) <= 500),
  changed_at timestamptz not null default now()
);
create unique index facilitator_one_open_sheet on public.facilitator_timesheets(facilitator_id)
where status in ('draft','returned');

create table public.facilitator_time_entries (
  id uuid primary key default gen_random_uuid(),
  sheet_id uuid not null references public.facilitator_timesheets(id) on delete cascade,
  work_date date not null,
  category text not null check (category in ('training','preparation','delivery')),
  minutes integer not null check (minutes between 1 and 1440),
  session_id uuid references public.program_sessions(id) on delete restrict,
  note text not null default '' check (length(note) <= 150)
);

alter table public.facilitator_profiles enable row level security;
alter table public.facilitator_assignments enable row level security;
alter table public.facilitator_timesheets enable row level security;
alter table public.facilitator_time_entries enable row level security;
revoke all on public.facilitator_profiles, public.facilitator_assignments,
  public.facilitator_timesheets, public.facilitator_time_entries from public, anon, authenticated;
grant select, insert, update on public.facilitator_profiles to service_role;
grant select, insert, delete on public.facilitator_assignments to service_role;
grant select on public.facilitator_timesheets, public.facilitator_time_entries to service_role;

create function public.facilitator_sheet_change(
  p_action text, p_id uuid default null, p_date date default null, p_category text default null,
  p_minutes integer default null, p_session uuid default null, p_note text default ''
) returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  profile public.facilitator_profiles%rowtype;
  sheet uuid;
begin
  select * into profile from public.facilitator_profiles
    where user_id = uid and active for update;
  if not found then raise exception 'Facilitator access required'; end if;

  -- Keep one editable sheet and one sheet under review at a time.
  if exists (select 1 from public.facilitator_timesheets
    where facilitator_id=uid and status='submitted') then
    raise exception 'A timesheet is already awaiting review';
  end if;

  select id into sheet from public.facilitator_timesheets
    where facilitator_id=uid and status in ('draft','returned') for update;
  if p_action = 'add' then
    if p_date is null or p_date > (now() at time zone 'Australia/Adelaide')::date
      or p_minutes is null or p_minutes not between 1 and 1440
      or p_category is null or p_category not in ('training','preparation','delivery')
      or p_note is null or length(p_note)>150 then raise exception 'Invalid time entry'; end if;
    if p_category = 'training' then
      if p_session is not null then raise exception 'Training does not require a session'; end if;
    elsif not profile.cleared_to_deliver or not exists (
      select 1 from public.facilitator_assignments where facilitator_id=uid and session_id=p_session
    ) then raise exception 'An assigned session is required'; end if;
    if sheet is null then
      insert into public.facilitator_timesheets(facilitator_id) values (uid) returning id into sheet;
    end if;
    if (select coalesce(sum(minutes),0) from public.facilitator_time_entries
        where sheet_id=sheet and work_date=p_date) + p_minutes > 1440 then
      raise exception 'Time exceeds one day';
    end if;
    insert into public.facilitator_time_entries(sheet_id,work_date,category,minutes,session_id,note)
      values(sheet,p_date,p_category,p_minutes,p_session,p_note);
  elsif p_action = 'remove' and sheet is not null then
    delete from public.facilitator_time_entries where sheet_id=sheet and id=p_id;
    if not found then raise exception 'Entry not found'; end if;
  elsif p_action = 'submit' and sheet=p_id and exists (
    select 1 from public.facilitator_time_entries where sheet_id=sheet
  ) then
    update public.facilitator_timesheets set status='submitted', review_note='', changed_at=now() where id=sheet;
  else
    raise exception 'Invalid timesheet action';
  end if;
end;
$$;

create function public.review_facilitator_sheet(p_id uuid,p_action text,p_note text default '')
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_action='returned' and coalesce(length(trim(p_note)),0)=0 then
    raise exception 'A return note is required';
  end if;
  update public.facilitator_timesheets set status=p_action,review_note=coalesce(p_note,''),changed_at=now()
  where id=p_id and ((status='submitted' and p_action in ('approved','returned'))
    or (status='approved' and p_action='paid'));
  if not found then raise exception 'Invalid review transition'; end if;
end;
$$;

revoke all on function public.facilitator_sheet_change(text,uuid,date,text,integer,uuid,text),
 public.review_facilitator_sheet(uuid,text,text) from public, anon, authenticated;
grant execute on function public.facilitator_sheet_change(text,uuid,date,text,integer,uuid,text) to authenticated;
grant execute on function public.review_facilitator_sheet(uuid,text,text) to service_role;
-- The server validates the PowerPoint signature and passes the authenticated user ID.
create function public.facilitator_close_poll(p_user uuid,p_number integer,p_key text,p_room integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
  delivery uuid;
  matches bigint;
begin
  perform 1 from public.facilitator_profiles
    where user_id=p_user and active and cleared_to_deliver for share;
  if not found then return jsonb_build_object('status','unavailable'); end if;
  select count(*),(array_agg(p.id))[1],(array_agg(s.id))[1]
  into matches,target,delivery
  from public.session_polls p join public.program_sessions s on s.id=p.session_id
  where s.status='published' and s.session_number=p_number
    and p.question_key=p_key and p.room=p_room and p.status='open'
    and p.closes_at>clock_timestamp();
  if matches<>1 then return jsonb_build_object('status','unavailable'); end if;
  perform 1 from public.facilitator_assignments where facilitator_id=p_user and session_id=delivery for share;
  if not found then return jsonb_build_object('status','unavailable'); end if;
  perform 1 from public.session_polls p join public.program_sessions s on s.id=p.session_id
  where p.id=target and s.id=delivery and s.status='published' and s.session_number=p_number
    and p.question_key=p_key and p.room=p_room and p.status='open' and p.closes_at>clock_timestamp()
  for update of p,s;
  if not found then return jsonb_build_object('status','unavailable'); end if;
  perform public.control_session_poll(target,'close');
  perform public.control_session_poll(target,'reveal');
  return jsonb_build_object('status','revealed','counts',public.get_session_poll_snapshot(target));
end;
$$;
revoke all on function public.facilitator_close_poll(uuid,integer,text,integer) from public, anon, authenticated;
grant execute on function public.facilitator_close_poll(uuid,integer,text,integer) to service_role;
commit;
