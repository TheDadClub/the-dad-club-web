begin;

create function public.list_upcoming_duke_ticket_availability()
returns table (
  session_id uuid,
  session_number integer,
  starts_at timestamptz,
  ends_at timestamptz,
  venue_name text,
  venue_address text,
  seats_available boolean
)
language sql
volatile
security definer
set search_path = ''
as $$
  select
    listed.session_id,
    listed.session_number,
    listed.starts_at,
    listed.ends_at,
    listed.venue_name,
    listed.venue_address,
    public.count_occupied_session_seats(listed.session_id) < s.capacity
  from public.list_upcoming_duke_sessions() as listed
  join public.program_sessions as s on s.id = listed.session_id
  order by listed.starts_at, listed.session_id;
$$;

revoke all on function public.list_upcoming_duke_ticket_availability()
  from public;
grant execute on function public.list_upcoming_duke_ticket_availability()
  to anon, authenticated;

commit;
