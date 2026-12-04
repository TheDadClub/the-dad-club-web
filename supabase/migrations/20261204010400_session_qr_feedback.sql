begin;

-- Allow seven choices on the new polls without changing historical counts.
alter table public.session_polls
  alter column counts set default array[0,0,0,0,0,0,0]::bigint[],
  alter column display_counts set default array[0,0,0,0,0,0,0]::bigint[];

create or replace function public.cast_session_poll_vote(
  p_session_number integer, p_question_key text, p_code text,
  p_choice integer, p_token_hash text
) returns text language plpgsql security definer set search_path = '' as $$
declare
  poll public.session_polls%rowtype;
begin
  if p_choice is null or p_choice not between 1 and (case when p_question_key in ('one-year-in-v1','the-next-chapter-v1') then 7 else 4 end)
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

create table public.session_qr_feedback (
  session_id uuid not null references public.program_sessions(id) on delete cascade,
  receipt_hash text not null check (receipt_hash ~ '^[0-9a-f]{64}$'),
  rating smallint not null check (rating between 1 and 5),
  primary key (session_id, receipt_hash)
);
alter table public.session_qr_feedback enable row level security;
revoke all on public.session_qr_feedback from public, anon, authenticated, service_role;

-- A stable QR can only identify a delivery when precisely one window matches.
create function public.resolve_session_qr_feedback(p_session_number integer)
returns uuid language sql stable security definer set search_path = '' as $$
  select case when count(*) = 1 then (array_agg(id))[1] end
  from public.program_sessions
  where session_number = p_session_number and status = 'published'
    and starts_at <= statement_timestamp() and ends_at > statement_timestamp() - interval '24 hours';
$$;

create function public.submit_session_qr_feedback(p_session_number integer, p_session_id uuid, p_receipt_hash text, p_rating smallint)
returns text language plpgsql security definer set search_path = '' as $$
begin
  if p_session_id is null or p_session_id is distinct from public.resolve_session_qr_feedback(p_session_number)
    or p_receipt_hash is null or p_receipt_hash !~ '^[0-9a-f]{64}$'
    or p_rating is null or p_rating not between 1 and 5 then return 'unavailable'; end if;
  insert into public.session_qr_feedback values (p_session_id, p_receipt_hash, p_rating)
    on conflict do nothing;
  return case when found then 'accepted' else 'duplicate' end;
end;
$$;

create function public.get_session_qr_feedback_summary(p_session_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when count(*) >= 5 then jsonb_build_object('responses',count(*),'average',round(avg(f.rating),1)) end
  from public.session_qr_feedback f join public.program_sessions s on s.id = f.session_id
  where s.id = p_session_id and s.ends_at <= statement_timestamp() - interval '24 hours';
$$;

revoke all on function public.resolve_session_qr_feedback(integer),
 public.submit_session_qr_feedback(integer, uuid, text, smallint),
 public.get_session_qr_feedback_summary(uuid) from public, anon, authenticated;
grant execute on function public.resolve_session_qr_feedback(integer),
 public.submit_session_qr_feedback(integer, uuid, text, smallint),
 public.get_session_qr_feedback_summary(uuid) to service_role;

commit;
