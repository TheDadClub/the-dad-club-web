begin;

create function public.session_poll_question_key(p_number integer)
returns text language sql immutable set search_path = '' as $$
  select case p_number
    when 1 then 'starting-point-v1'
    when 2 then 'getting-ready-v1'
    when 3 then 'finding-your-feet-v1'
    when 4 then 'one-year-in-v1'
    when 5 then 'the-next-chapter-v1'
  end;
$$;

create function public.ensure_program_session_poll()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  question text := public.session_poll_question_key(new.session_number);
begin
  if question is not null then
    insert into public.session_polls (session_id, question_key, group_code)
    values (new.id, question, left(replace(gen_random_uuid()::text, '-', ''), 10))
    on conflict (session_id, question_key) do nothing;
  end if;
  return new;
end;
$$;

create trigger ensure_program_session_poll
after insert or update of session_number, status on public.program_sessions
for each row execute function public.ensure_program_session_poll();

-- Backfill the drafts without replacing any existing poll or its votes.
insert into public.session_polls (session_id, question_key, group_code)
select id, public.session_poll_question_key(session_number),
       left(replace(gen_random_uuid()::text, '-', ''), 10)
from public.program_sessions
where status = 'published' and public.session_poll_question_key(session_number) is not null
on conflict (session_id, question_key) do nothing;

-- Keep earlier opt-ins under the previous privacy rules. Only the new consent
-- wording authorises displaying an aggregate as small as two responses.
alter table public.session_polls
  add column small_group_display_counts bigint[] not null default array[0,0,0,0,0,0,0]::bigint[];

create function public.cast_session_poll_vote_with_small_group_consent(
  p_session_number integer, p_question_key text, p_code text,
  p_choice integer, p_token_hash text, p_show_in_session boolean
) returns text language plpgsql security definer set search_path = '' as $$
declare
  outcome text;
begin
  outcome := public.cast_session_poll_vote_with_consent(
    p_session_number, p_question_key, p_code, p_choice, p_token_hash, p_show_in_session
  );
  if outcome = 'accepted' and p_show_in_session is true then
    update public.session_polls
    set small_group_display_counts[p_choice] = small_group_display_counts[p_choice] + 1
    where group_code = p_code;
  end if;
  return outcome;
end;
$$;

create or replace function public.get_session_poll_snapshot(p_id uuid)
returns bigint[] language sql stable security definer set search_path = '' as $$
  select case
    when (select sum(n) from unnest(small_group_display_counts) n) >= 2
      then small_group_display_counts
    when (select sum(n) from unnest(display_counts) n) >= 5
      and (select count(*) from unnest(display_counts) n where n >= 2) >= 2
      and not (1 = any(display_counts))
      then display_counts
  end
  from public.session_polls where id = p_id and status = 'revealed';
$$;

revoke all on function public.session_poll_question_key(integer),
  public.ensure_program_session_poll(),
  public.cast_session_poll_vote_with_small_group_consent(integer, text, text, integer, text, boolean)
  from public, anon, authenticated;
grant execute on function public.cast_session_poll_vote_with_small_group_consent(integer, text, text, integer, text, boolean)
  to service_role;

commit;
