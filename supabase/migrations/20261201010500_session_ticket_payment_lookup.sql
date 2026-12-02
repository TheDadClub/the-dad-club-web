begin;

grant select (
  id,
  stripe_environment,
  stripe_price_id,
  stripe_checkout_session_id
) on public.session_ticket_reservations to service_role;

commit;
