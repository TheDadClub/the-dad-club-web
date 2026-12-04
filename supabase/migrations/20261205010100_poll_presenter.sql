begin;

create function public.close_and_reveal_session_poll_room(
  p_session_number integer, p_question_key text, p_room integer
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
begin
  if p_room is null or p_room not between 1 and 3 then
    return jsonb_build_object('status', 'unavailable');
  end if;

  target := public.resolve_session_poll_room(p_session_number, p_question_key, p_room, false);
  if target is null then return jsonb_build_object('status', 'unavailable'); end if;

  -- Lock and recheck the exact poll selected above. Never fall through to a
  -- different delivery if it was closed or changed while waiting.
  perform 1
  from public.session_polls p
  join public.program_sessions s on s.id = p.session_id
  where p.id = target and s.status = 'published' and s.session_number = p_session_number
    and p.question_key = p_question_key and p.room = p_room
    and p.status = 'open' and p.closes_at > pg_catalog.clock_timestamp()
  for update of p, s;

  if not found then return jsonb_build_object('status', 'unavailable'); end if;
  perform public.control_session_poll(target, 'close');
  perform public.control_session_poll(target, 'reveal');

  return jsonb_build_object('status', 'revealed', 'counts', public.get_session_poll_snapshot(target));
end;
$$;

revoke all on function public.close_and_reveal_session_poll_room(integer, text, integer) from public, anon, authenticated;
grant execute on function public.close_and_reveal_session_poll_room(integer, text, integer) to service_role;

commit;
