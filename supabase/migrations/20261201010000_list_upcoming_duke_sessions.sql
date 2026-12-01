begin;

create function public.list_upcoming_duke_sessions()
returns table (
  session_id uuid,
  session_number integer,
  starts_at timestamptz,
  ends_at timestamptz,
  venue_name text,
  venue_address text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    s.id,
    s.session_number::integer,
    s.starts_at,
    s.ends_at,
    s.venue_name::text,
    s.venue_address::text
  from public.program_sessions as s
  where s.status = 'published'
    and s.starts_at > now()
    and pg_catalog.lower(pg_catalog.btrim(s.venue_name)) in (
      'duke of brunswick',
      'the duke of brunswick',
      'duke of brunswick hotel',
      'the duke of brunswick hotel'
    )
  order by s.starts_at, s.id;
$$;

revoke all on function public.list_upcoming_duke_sessions() from public;
grant execute on function public.list_upcoming_duke_sessions()
  to anon, authenticated;

commit;