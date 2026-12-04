begin;

create or replace function public.resolve_session_poll_room(
  p_session_number integer, p_question_key text, p_room integer, p_rehearsal boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
  locked_poll uuid;
  candidates bigint;
begin
  -- Explicitly opened polls, including Rooms 2 and 3, keep their current routing.
  select count(*), (array_agg(p.id))[1] into candidates, target
  from public.session_polls p
  where p.question_key = p_question_key and p.room = p_room
    and p.status = 'open' and p.closes_at > pg_catalog.clock_timestamp()
    and case when p_rehearsal then p.rehearsal_session_number = p_session_number
      else exists (select 1 from public.program_sessions s
        where s.id = p.session_id and s.session_number = p_session_number and s.status = 'published')
    end;
  if candidates > 0 then
    return case when candidates = 1 then target else null end;
  end if;

  if p_room is distinct from 1 or p_rehearsal is distinct from false
    or p_question_key is null
    or p_question_key is distinct from public.session_poll_question_key(p_session_number) then
    return null;
  end if;

  -- If two deliveries overlap in the standard room, don't guess which one to open.
  select count(*), (array_agg(p.id))[1] into candidates, target
  from public.session_polls p
  join public.program_sessions s on s.id = p.session_id
  where p.question_key = p_question_key and (p.room is null or p.room = 1)
    and s.session_number = p_session_number and s.status = 'published'
    and s.starts_at <= pg_catalog.clock_timestamp() and s.ends_at > pg_catalog.clock_timestamp();
  if candidates <> 1 then return null; end if;

  -- Use the same lock order as manual opening: poll first, then room.
  locked_poll := target;
  perform 1 from public.session_polls p where p.id = locked_poll for update;
  if not found then return null; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'dad-club-poll:' || p_question_key || ':1:false', 0));

  select count(*), (array_agg(p.id))[1] into candidates, target
  from public.session_polls p
  join public.program_sessions s on s.id = p.session_id
  where p.question_key = p_question_key and p.room = 1
    and p.status = 'open' and p.closes_at > pg_catalog.clock_timestamp()
    and s.session_number = p_session_number and s.status = 'published';
  if candidates > 0 then
    return case when candidates = 1 then target else null end;
  end if;

  select count(*), (array_agg(p.id))[1] into candidates, target
  from public.session_polls p
  join public.program_sessions s on s.id = p.session_id
  where p.question_key = p_question_key and (p.room is null or p.room = 1)
    and s.session_number = p_session_number and s.status = 'published'
    and s.starts_at <= pg_catalog.clock_timestamp() and s.ends_at > pg_catalog.clock_timestamp();
  if candidates <> 1 or target is distinct from locked_poll then return null; end if;

  update public.session_polls p
  set room = 1, status = 'open', closes_at = s.ends_at
  from public.program_sessions s
  where p.id = locked_poll and s.id = p.session_id and p.status = 'draft' and p.room is null
    and s.status = 'published' and s.session_number = p_session_number
    and s.starts_at <= pg_catalog.clock_timestamp() and s.ends_at > pg_catalog.clock_timestamp();
  return case when found then locked_poll else null end;
end;
$$;

commit;
