begin;

-- Existing open code-based polls can finish; only newly opened rooms use QR routing.
alter table public.session_polls add column room integer check (room between 1 and 3);
grant select (room) on public.session_polls to service_role;

create function public.open_session_poll_room(p_id uuid, p_room integer)
returns text language plpgsql security definer set search_path = '' as $$
declare
  target public.session_polls%rowtype;
begin
  if p_room is null or p_room not between 1 and 3 then return 'invalid'; end if;
  select * into target from public.session_polls where id = p_id and status = 'draft' for update;
  if not found then return 'invalid'; end if;
  if target.session_id is not null and not exists (
    select 1 from public.program_sessions where id = target.session_id and status = 'published'
  ) then return 'invalid'; end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'dad-club-poll:' || target.question_key || ':' || p_room::text || ':' ||
    (target.rehearsal_session_number is not null)::text, 0));
  if exists (
    select 1 from public.session_polls p
    where p.question_key = target.question_key and p.room = p_room
      and (p.rehearsal_session_number is not null) = (target.rehearsal_session_number is not null)
      and p.status = 'open' and p.closes_at > pg_catalog.clock_timestamp()
  ) then return 'occupied'; end if;
  update public.session_polls set room = p_room, status = 'open',
    closes_at = pg_catalog.clock_timestamp() + interval '4 hours' where id = p_id;
  return 'opened';
end;
$$;

create function public.resolve_session_poll_room(
  p_session_number integer, p_question_key text, p_room integer, p_rehearsal boolean
) returns uuid language sql stable security definer set search_path = '' as $$
  select case when count(*) = 1 then (array_agg(p.id))[1] end
  from public.session_polls p
  where p.question_key = p_question_key and p.room = p_room
    and p.status = 'open' and p.closes_at > pg_catalog.statement_timestamp()
    and case when p_rehearsal then p.rehearsal_session_number = p_session_number
      else exists (select 1 from public.program_sessions s
        where s.id = p.session_id and s.session_number = p_session_number and s.status = 'published')
    end;
$$;

revoke all on function public.open_session_poll_room(uuid, integer),
  public.resolve_session_poll_room(integer, text, integer, boolean) from public, anon, authenticated;
grant execute on function public.open_session_poll_room(uuid, integer),
  public.resolve_session_poll_room(integer, text, integer, boolean) to service_role;

commit;
