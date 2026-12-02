begin;

create function public.list_admin_guest_session_tickets()
returns table (
  reservation_id uuid,
  session_number integer,
  starts_at timestamptz,
  venue_name text,
  ticket_status text,
  purchaser_email text,
  stripe_environment text,
  checkout_expires_at timestamptz,
  email_status text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Server access required.';
  end if;

  return query
  select
    r.id,
    s.session_number::integer,
    s.starts_at,
    s.venue_name,
    r.status,
    r.purchaser_email,
    r.stripe_environment,
    r.checkout_expires_at,
    case
      when q.accepted_at is not null then 'accepted'
      when q.attempted_at is not null then 'review'
      when q.reservation_id is not null then 'pending'
      else 'not queued'
    end
  from public.session_ticket_reservations as r
  join public.program_sessions as s on s.id = r.session_id
  left join public.session_ticket_confirmation_emails as q
    on q.reservation_id = r.id
  order by r.created_at desc, r.id
  limit 100;
end;
$$;

revoke all on function public.list_admin_guest_session_tickets()
  from public, anon, authenticated;
grant execute on function public.list_admin_guest_session_tickets()
  to service_role;

commit;
