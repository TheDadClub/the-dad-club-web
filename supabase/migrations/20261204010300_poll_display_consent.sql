begin;

-- Prior votes had no explicit permission to appear in a chart.
alter table public.session_polls
  add column display_counts bigint[] not null default array[0,0,0,0]::bigint[];

create function public.cast_session_poll_vote_with_consent(
  p_session_number integer, p_question_key text, p_code text,
  p_choice integer, p_token_hash text, p_show_in_session boolean
) returns text language plpgsql security definer set search_path = '' as $$
declare
  outcome text;
begin
  outcome := public.cast_session_poll_vote(
    p_session_number, p_question_key, p_code, p_choice, p_token_hash
  );
  if outcome = 'accepted' and p_show_in_session is true then
    update public.session_polls
    set display_counts[p_choice] = display_counts[p_choice] + 1
    where group_code = p_code;
  end if;
  return outcome;
end;
$$;

revoke all on function public.cast_session_poll_vote_with_consent(integer, text, text, integer, text, boolean)
  from public, anon, authenticated;
grant execute on function public.cast_session_poll_vote_with_consent(integer, text, text, integer, text, boolean)
  to service_role;

create or replace function public.get_session_poll_snapshot(p_id uuid)
returns bigint[] language sql stable security definer set search_path = '' as $$
  select display_counts from public.session_polls
  where id = p_id and status = 'revealed'
    and (select sum(n) from unnest(display_counts) n) >= 5
    and (select count(*) from unnest(display_counts) n where n >= 2) >= 2
    and not (1 = any(display_counts));
$$;

commit;
