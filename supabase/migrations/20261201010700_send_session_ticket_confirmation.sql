begin;

alter table public.session_ticket_confirmation_emails
  add column attempted_at timestamptz;

create function public.claim_session_ticket_confirmation(p_reservation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  details jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Server access required.';
  end if;

  update public.session_ticket_confirmation_emails as q
  set attempted_at = pg_catalog.clock_timestamp()
  from public.session_ticket_reservations as r
  join public.program_sessions as s on s.id = r.session_id
  where q.reservation_id = p_reservation_id
    and r.id = q.reservation_id
    and r.status = 'confirmed'
    and q.attempted_at is null
    and q.accepted_at is null
  returning pg_catalog.jsonb_build_object(
    'email', r.purchaser_email,
    'session_number', s.session_number,
    'starts_at', s.starts_at,
    'ends_at', s.ends_at,
    'venue_name', s.venue_name,
    'venue_address', s.venue_address,
    'stripe_environment', r.stripe_environment
  ) into details;

  return details;
end;
$$;

create function public.accept_session_ticket_confirmation(
  p_reservation_id uuid,
  p_provider_email_id text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Server access required.';
  end if;

  if p_provider_email_id is null
     or pg_catalog.char_length(pg_catalog.btrim(p_provider_email_id))
        not between 1 and 200 then
    raise exception 'Invalid provider email ID.';
  end if;

  update public.session_ticket_confirmation_emails
  set accepted_at = pg_catalog.clock_timestamp(),
      provider_email_id = p_provider_email_id
  where reservation_id = p_reservation_id
    and attempted_at is not null
    and accepted_at is null;

  return found;
end;
$$;

revoke all on function public.claim_session_ticket_confirmation(uuid),
  public.accept_session_ticket_confirmation(uuid, text)
  from public, anon, authenticated;

grant execute on function public.claim_session_ticket_confirmation(uuid),
  public.accept_session_ticket_confirmation(uuid, text)
  to service_role;

commit;
