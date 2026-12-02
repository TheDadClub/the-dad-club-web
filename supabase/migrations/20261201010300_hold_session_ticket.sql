begin;

create function public.hold_session_ticket(
  p_reservation_id uuid,
  p_session_id uuid,
  p_stripe_environment text,
  p_stripe_price_id text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing public.session_ticket_reservations%rowtype;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Server access required.';
  end if;

  if p_reservation_id is null
     or p_session_id is null
     or p_stripe_environment is null
     or p_stripe_environment not in ('sandbox', 'live')
     or p_stripe_price_id is null
     or p_stripe_price_id !~ '^price_[A-Za-z0-9]+$' then
    raise exception 'Invalid ticket reservation.';
  end if;

  -- Serialize with member bookings, admin bookings, and other guest holds.
  perform id
  from public.program_sessions
  where id = p_session_id
  for update;

  if not found then
    raise exception 'Session not found.';
  end if;

  select *
  into existing
  from public.session_ticket_reservations
  where id = p_reservation_id;

  if found then
    if existing.session_id is distinct from p_session_id
       or existing.stripe_environment is distinct from p_stripe_environment
       or existing.stripe_price_id is distinct from p_stripe_price_id
       or existing.status <> 'held' then
      raise exception 'Reservation cannot be reused.';
    end if;

    return existing.id;
  end if;

  -- The capacity trigger checks that this date is published,
  -- in the future, at the Duke, and has a seat left.
  insert into public.session_ticket_reservations (
    id,
    session_id,
    stripe_environment,
    stripe_price_id,
    amount_cents
  )
  values (
    p_reservation_id,
    p_session_id,
    p_stripe_environment,
    p_stripe_price_id,
    5900
  );

  return p_reservation_id;
end;
$$;

revoke all on function public.hold_session_ticket(uuid, uuid, text, text)
  from public, anon, authenticated;

grant execute on function public.hold_session_ticket(uuid, uuid, text, text)
  to service_role;

commit;
