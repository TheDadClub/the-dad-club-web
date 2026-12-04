begin;

alter table public.session_polls
  alter column session_id drop not null,
  add column rehearsal_session_number integer,
  add column rehearsal_created_at timestamptz not null default now(),
  add constraint session_poll_delivery_kind check (
    (session_id is not null and rehearsal_session_number is null) or
    (session_id is null and rehearsal_session_number is not null and rehearsal_session_number between 1 and 5)
  );

grant select (rehearsal_session_number, rehearsal_created_at),
      insert (rehearsal_session_number) on public.session_polls to service_role;

create or replace function public.cast_session_poll_vote(
  p_session_number integer, p_question_key text, p_code text,
  p_choice integer, p_token_hash text
) returns text language plpgsql security definer set search_path = '' as $$
declare
  poll public.session_polls%rowtype;
begin
  if p_choice is null or p_choice not between 1 and 4
     or p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    return 'unavailable';
  end if;

  select p.* into poll
  from public.session_polls p
  where p.group_code = p_code and p.question_key = p_question_key
    and (p.rehearsal_session_number = p_session_number or exists (
      select 1 from public.program_sessions s where s.id = p.session_id
        and s.session_number = p_session_number and s.status = 'published'
    ))
  for update of p;

  if not found or poll.status <> 'open'
     or poll.closes_at <= pg_catalog.clock_timestamp() then
    return 'unavailable';
  end if;

  insert into public.session_poll_receipts (poll_id, token_hash)
    values (poll.id, p_token_hash) on conflict do nothing;
  if not found then return 'already_voted'; end if;

  update public.session_polls
  set counts[p_choice] = counts[p_choice] + 1 where id = poll.id;
  return 'accepted';
end;
$$;

create or replace function public.control_session_poll(p_id uuid, p_action text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_action = 'open' then
    update public.session_polls p
    set status = 'open', closes_at = pg_catalog.clock_timestamp() + interval '4 hours'
    where p.id = p_id and p.status = 'draft'
      and (p.rehearsal_session_number is not null or exists (
        select 1 from public.program_sessions s
        where s.id = p.session_id and s.status = 'published'
      ));
  elsif p_action = 'close' then
    update public.session_polls set status = 'closed' where id = p_id and status = 'open';
    if not found then return false; end if;
    delete from public.session_poll_receipts where poll_id = p_id;
    return true;
  elsif p_action = 'reveal' then
    update public.session_polls set status = 'revealed' where id = p_id and status = 'closed';
  else
    return false;
  end if;
  return found;
end;
$$;

commit;
