begin;

create function public.link_session_ticket_hold(
  p_reservation_id uuid,
  p_session_id uuid,
  p_stripe_environment text,
  p_stripe_price_id text,
  p_checkout_session_id text,
  p_checkout_expires_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  session_start timestamptz;
  settlement_status text;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Server access required.';
  end if;

  select starts_at into strict session_start
  from public.program_sessions
  where id = p_session_id
  for update;

  if p_checkout_expires_at is null
     or p_checkout_expires_at <= pg_catalog.clock_timestamp()
     or p_checkout_expires_at >= session_start then
    raise exception 'Checkout must expire before the session starts.';
  end if;

  perform public.hold_session_ticket(
    p_reservation_id,
    p_session_id,
    p_stripe_environment,
    p_stripe_price_id
  );

  settlement_status := public.settle_session_ticket(
    p_reservation_id,
    p_stripe_environment,
    p_checkout_session_id,
    p_checkout_expires_at,
    'link'
  );

  if settlement_status is distinct from 'held' then
    raise exception 'The ticket hold could not be linked.';
  end if;

  return p_reservation_id;
end;
$$;

revoke all on function public.link_session_ticket_hold(
  uuid, uuid, text, text, text, timestamptz
) from public, anon, authenticated;

grant execute on function public.link_session_ticket_hold(
  uuid, uuid, text, text, text, timestamptz
) to service_role;

commit;
