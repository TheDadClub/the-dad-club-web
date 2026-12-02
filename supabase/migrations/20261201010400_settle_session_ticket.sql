begin;

create function public.settle_session_ticket(
  p_reservation_id uuid,
  p_stripe_environment text,
  p_checkout_session_id text,
  p_checkout_expires_at timestamptz,
  p_action text,
  p_payment_intent_id text default null,
  p_purchaser_email text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_session_id uuid;
  ticket public.session_ticket_reservations%rowtype;
  buyer_email text := pg_catalog.btrim(p_purchaser_email);
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Server access required.';
  end if;

  if p_reservation_id is null
     or p_stripe_environment is null
     or p_stripe_environment not in ('sandbox', 'live')
     or p_action is null
     or p_action not in ('link', 'confirm_paid', 'release_expired')
     or p_checkout_session_id is null
     or p_checkout_expires_at is null
     or p_checkout_session_id !~ (
       case when p_stripe_environment = 'live'
         then '^cs_live_[A-Za-z0-9]+$'
         else '^cs_test_[A-Za-z0-9]+$'
       end
     ) then
    raise exception 'Invalid ticket settlement details.';
  end if;

  if p_action = 'confirm_paid' and (
    p_payment_intent_id is null
    or p_payment_intent_id !~ '^pi_[A-Za-z0-9]+$'
    or buyer_email is null
    or buyer_email = ''
    or pg_catalog.char_length(buyer_email) > 254
  ) then
    raise exception 'Paid ticket details are incomplete.';
  end if;

  select session_id into strict target_session_id
  from public.session_ticket_reservations
  where id = p_reservation_id;

  -- Lock the session first, consistent with the seat-hold function.
  perform id
  from public.program_sessions
  where id = target_session_id
  for update;

  select * into strict ticket
  from public.session_ticket_reservations
  where id = p_reservation_id
  for update;

  if ticket.stripe_environment is distinct from p_stripe_environment
     or (
       ticket.stripe_checkout_session_id is not null
       and ticket.stripe_checkout_session_id <> p_checkout_session_id
     )
     or (
       ticket.checkout_expires_at is not null
       and ticket.checkout_expires_at <> p_checkout_expires_at
     ) then
    raise exception 'Stripe checkout does not match the seat hold.';
  end if;

  if ticket.status = 'confirmed' then
    if p_action = 'confirm_paid'
       and ticket.stripe_payment_intent_id is distinct from p_payment_intent_id then
      raise exception 'Payment does not match the confirmed ticket.';
    end if;

    return 'confirmed';
  end if;

  if ticket.status = 'refunded' then
    -- An older Checkout notification must not reopen a refunded seat.
    return case when p_action = 'confirm_paid' then 'review' else 'released' end;
  end if;

  if ticket.status = 'released' then
    if p_action = 'confirm_paid' then
      return 'review';
    end if;

    return 'released';
  end if;

  -- The server verifies Stripe's payment or expiry state before calling this.
  -- A local expiry timestamp by itself never frees a seat.
  update public.session_ticket_reservations
  set stripe_checkout_session_id = p_checkout_session_id,
      checkout_expires_at = p_checkout_expires_at,
      status = case p_action
        when 'confirm_paid' then 'confirmed'
        when 'release_expired' then 'released'
        else 'held'
      end,
      stripe_payment_intent_id = case
        when p_action = 'confirm_paid' then p_payment_intent_id
      end,
      purchaser_email = case
        when p_action = 'confirm_paid' then buyer_email
      end,
      confirmed_at = case
        when p_action = 'confirm_paid' then pg_catalog.clock_timestamp()
      end,
      released_at = case
        when p_action = 'release_expired' then pg_catalog.clock_timestamp()
      end
  where id = p_reservation_id
  returning status into ticket.status;

  return ticket.status;
end;
$$;

revoke all on function public.settle_session_ticket(
  uuid, text, text, timestamptz, text, text, text
) from public, anon, authenticated;

grant execute on function public.settle_session_ticket(
  uuid, text, text, timestamptz, text, text, text
) to service_role;

commit;
