begin;

alter table public.session_ticket_reservations
  add column stripe_refund_id text unique,
  add column refunded_at timestamptz,
  drop constraint session_ticket_reservations_status_check,
  drop constraint session_ticket_state_consistency;

alter table public.session_ticket_reservations
  add constraint session_ticket_reservations_status_check
    check (status in ('held', 'confirmed', 'released', 'refunded')),
  add constraint session_ticket_state_consistency check (
    (
      status = 'held'
      and confirmed_at is null
      and released_at is null
    )
    or (
      status in ('confirmed', 'refunded')
      and stripe_checkout_session_id is not null
      and stripe_payment_intent_id is not null
      and purchaser_email is not null
      and confirmed_at is not null
      and released_at is null
    )
    or (
      status = 'released'
      and confirmed_at is null
      and released_at is not null
    )
  ),
  add constraint session_ticket_refund_fields_check check (
    (status = 'refunded' and stripe_refund_id is not null and refunded_at is not null)
    or (status <> 'refunded' and stripe_refund_id is null and refunded_at is null)
  );

create function public.record_guest_session_ticket_refund(
  p_reservation_id uuid,
  p_payment_intent_id text,
  p_stripe_environment text,
  p_refund_id text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_session_id uuid;
  ticket public.session_ticket_reservations%rowtype;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Server access required.';
  end if;

  if p_refund_id is null or p_refund_id !~ '^re_[A-Za-z0-9]+$'
     or p_payment_intent_id is null
     or p_payment_intent_id !~ '^pi_[A-Za-z0-9]+$' then
    raise exception 'Invalid ticket refund details.';
  end if;

  select session_id into strict target_session_id
  from public.session_ticket_reservations
  where id = p_reservation_id;

  perform id from public.program_sessions
  where id = target_session_id
  for update;

  select * into strict ticket
  from public.session_ticket_reservations
  where id = p_reservation_id
  for update;

  if ticket.stripe_environment is distinct from p_stripe_environment
     or ticket.stripe_payment_intent_id is distinct from p_payment_intent_id then
    raise exception 'Refund does not match the confirmed ticket.';
  end if;

  if ticket.status = 'refunded' and ticket.stripe_refund_id = p_refund_id then
    return 'recorded';
  end if;

  if ticket.status <> 'confirmed' then
    raise exception 'Ticket is not ready to record a refund.';
  end if;

  update public.session_ticket_reservations
  set status = 'refunded',
      stripe_refund_id = p_refund_id,
      refunded_at = pg_catalog.clock_timestamp()
  where id = p_reservation_id;

  return 'recorded';
end;
$$;

revoke all on function public.record_guest_session_ticket_refund(
  uuid, text, text, text
) from public, anon, authenticated;
grant execute on function public.record_guest_session_ticket_refund(
  uuid, text, text, text
) to service_role;

commit;
