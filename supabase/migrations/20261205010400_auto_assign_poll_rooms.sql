begin;

create or replace function public.ensure_program_session_poll()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  question text := public.session_poll_question_key(new.session_number);
  assigned_room integer := 1;
begin
  if question is null then return new; end if;

  if tg_op = 'INSERT' and new.status in ('draft', 'published') then
    -- Serialise new assignments so two simultaneous saves can't choose the same room.
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('dad-club-poll-room-allocation', 0));

    select min(candidate.room) into assigned_room
    from pg_catalog.generate_series(1, 3) as candidate(room)
    where not exists (
      select 1
      from public.program_sessions s
      join public.session_polls p on p.session_id = s.id
        and p.question_key = public.session_poll_question_key(s.session_number)
      where s.id <> new.id and s.status in ('draft', 'published')
        and s.starts_at < new.ends_at and s.ends_at > new.starts_at
        and coalesce(p.room, p.scheduled_room) = candidate.room
    );

    if assigned_room is null then
      raise exception using errcode = 'PDR01', message = 'All three poll rooms are booked for this time.';
    end if;
  end if;

  insert into public.session_polls (session_id, question_key, group_code, scheduled_room)
  values (new.id, question, left(replace(gen_random_uuid()::text, '-', ''), 10), assigned_room)
  on conflict (session_id, question_key) do nothing;

  return new;
end;
$$;

commit;
