begin;

create table public.session_polls (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.program_sessions(id) on delete restrict,
  question_key text not null check (question_key ~ '^[a-z][a-z0-9-]{0,63}$'),
  group_code text not null unique check (group_code ~ '^[0-9a-f]{10}$'),
  status text not null default 'draft' check (status in ('draft', 'open', 'closed', 'revealed')),
  closes_at timestamptz,
  counts bigint[] not null default array[0,0,0,0]::bigint[],
  unique (session_id, question_key)
);

-- No individual choice or vote timestamp is retained.
create table public.session_poll_receipts (
  poll_id uuid not null references public.session_polls(id) on delete cascade,
  token_hash text not null check (token_hash ~ '^[0-9a-f]{64}$'),
  primary key (poll_id, token_hash)
);

alter table public.session_polls enable row level security;
alter table public.session_poll_receipts enable row level security;
revoke all on public.session_polls, public.session_poll_receipts from public, anon, authenticated, service_role;
grant select (id, session_id, question_key, group_code, status, closes_at)
  on public.session_polls to service_role;
grant insert (session_id, question_key, group_code) on public.session_polls to service_role;

create function public.cast_session_poll_vote(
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
  join public.program_sessions s on s.id = p.session_id
  where p.group_code = p_code and p.question_key = p_question_key
    and s.session_number = p_session_number and s.status = 'published'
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

create function public.control_session_poll(p_id uuid, p_action text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_action = 'open' then
    update public.session_polls p
    set status = 'open', closes_at = pg_catalog.clock_timestamp() + interval '4 hours'
    from public.program_sessions s
    where p.id = p_id and p.status = 'draft'
      and s.id = p.session_id and s.status = 'published';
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

create function public.get_session_poll_snapshot(p_id uuid)
returns bigint[] language sql stable security definer set search_path = '' as $$
  select counts from public.session_polls
  where id = p_id and status = 'revealed'
    and (select sum(n) from unnest(counts) n) >= 5
    and (select count(*) from unnest(counts) n where n >= 2) >= 2
    and not (1 = any(counts));
$$;

revoke all on function public.cast_session_poll_vote(integer, text, text, integer, text),
  public.control_session_poll(uuid, text), public.get_session_poll_snapshot(uuid)
  from public, anon, authenticated;
grant execute on function public.cast_session_poll_vote(integer, text, text, integer, text),
  public.control_session_poll(uuid, text), public.get_session_poll_snapshot(uuid)
  to service_role;

commit;
