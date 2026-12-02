begin;

alter table public.session_ticket_reservations
  add column ticket_terms_version text,
  add column ticket_terms_accepted_at timestamptz,
  add constraint session_ticket_terms_pair_check check (
    (ticket_terms_version is null) = (ticket_terms_accepted_at is null)
  );

create function public.link_reviewed_session_ticket_hold(
  p_reservation_id uuid,
  p_session_id uuid,
  p_stripe_environment text,
  p_stripe_price_id text,
  p_checkout_session_id text,
  p_checkout_expires_at timestamptz,
  p_reviewed_session jsonb,
  p_terms_version text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  selected_session public.program_sessions%rowtype;
  linked_id uuid;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Server access required.';
  end if;

  if p_terms_version is distinct from 'session-ticket-v1' then
    raise exception 'Review and accept the current ticket terms.';
  end if;

  select * into strict selected_session
  from public.program_sessions
  where id = p_session_id
  for update;

  -- Check under the same lock used to claim the seat.
  if pg_catalog.jsonb_typeof(p_reviewed_session) is distinct from 'object'
     or (p_reviewed_session ->> 'session_number')
        is distinct from selected_session.session_number::text
     or (p_reviewed_session ->> 'starts_at')::timestamptz
        is distinct from selected_session.starts_at
     or (p_reviewed_session ->> 'ends_at')::timestamptz
        is distinct from selected_session.ends_at
     or (p_reviewed_session ->> 'venue_name')
        is distinct from selected_session.venue_name
     or (p_reviewed_session ->> 'venue_address')
        is distinct from selected_session.venue_address then
    raise exception 'Session details changed.';
  end if;

  linked_id := public.link_session_ticket_hold(
    p_reservation_id,
    p_session_id,
    p_stripe_environment,
    p_stripe_price_id,
    p_checkout_session_id,
    p_checkout_expires_at
  );

  update public.session_ticket_reservations
  set ticket_terms_version = p_terms_version,
      ticket_terms_accepted_at = pg_catalog.clock_timestamp()
  where id = linked_id
    and ticket_terms_accepted_at is null;

  return linked_id;
end;
$$;

revoke all on function public.link_reviewed_session_ticket_hold(
  uuid, uuid, text, text, text, timestamptz, jsonb, text
) from public, anon, authenticated;

grant execute on function public.link_reviewed_session_ticket_hold(
  uuid, uuid, text, text, text, timestamptz, jsonb, text
) to service_role;

commit;
