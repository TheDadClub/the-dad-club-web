begin;

create function public.count_occupied_session_seats(p_session_id uuid)
returns bigint
language sql
volatile
security definer
set search_path = ''
as $$
  select
    (select count(*)
     from public.session_bookings
     where session_id = p_session_id
       and status in ('booked', 'attended'))
    +
    (select count(*)
     from public.session_ticket_reservations
     where session_id = p_session_id
       and status in ('held', 'confirmed'));
$$;

create function public.check_member_booking_shared_capacity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  seat_limit integer;
begin
  -- Use the same lock as the existing booking validation.
  select capacity into strict seat_limit
  from public.program_sessions
  where id = new.session_id
  for update;

  if public.count_occupied_session_seats(new.session_id) >= seat_limit then
    raise exception 'This session is full.';
  end if;

  return new;
end;
$$;

create trigger zz_check_member_booking_shared_capacity
before insert on public.session_bookings
for each row
execute function public.check_member_booking_shared_capacity();

create function public.check_guest_ticket_shared_capacity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  selected_session public.program_sessions%rowtype;
begin
  if tg_op = 'UPDATE' then
    if new.session_id is distinct from old.session_id then
      raise exception 'A guest reservation cannot change session.';
    end if;

    if old.status = 'released' and new.status <> 'released' then
      raise exception 'A released reservation cannot be reopened.';
    end if;

    -- Confirming an existing hold does not consume a second seat.
    return new;
  end if;

  if new.status <> 'held' then
    raise exception 'A guest reservation must start as a hold.';
  end if;

  select * into strict selected_session
  from public.program_sessions
  where id = new.session_id
  for update;

  if selected_session.status <> 'published'
     or selected_session.starts_at <= pg_catalog.clock_timestamp()
     or pg_catalog.lower(pg_catalog.btrim(selected_session.venue_name)) not in (
       'duke of brunswick',
       'the duke of brunswick',
       'duke of brunswick hotel',
       'the duke of brunswick hotel'
     ) then
    raise exception 'This session is not open for guest tickets.';
  end if;

  if public.count_occupied_session_seats(new.session_id)
      >= selected_session.capacity then
    raise exception 'This session is full.';
  end if;

  return new;
end;
$$;

create trigger check_guest_ticket_shared_capacity
before insert or update on public.session_ticket_reservations
for each row
execute function public.check_guest_ticket_shared_capacity();

create function public.protect_guest_ticket_session()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.capacity < public.count_occupied_session_seats(old.id) then
    raise exception 'Capacity cannot be lower than the occupied seats.';
  end if;

  if exists (
    select 1
    from public.session_ticket_reservations
    where session_id = old.id
      and status in ('held', 'confirmed')
  ) and (
    new.status is distinct from old.status
    or new.session_number is distinct from old.session_number
    or new.starts_at is distinct from old.starts_at
    or new.ends_at is distinct from old.ends_at
    or new.venue_name is distinct from old.venue_name
    or new.venue_address is distinct from old.venue_address
  ) then
    raise exception 'Manage existing guest tickets and holds before changing this session.';
  end if;

  return new;
end;
$$;

create trigger protect_guest_ticket_session_before_update
before update on public.program_sessions
for each row
execute function public.protect_guest_ticket_session();

revoke all on function public.count_occupied_session_seats(uuid)
  from public, anon, authenticated;
revoke all on function public.check_member_booking_shared_capacity()
  from public, anon, authenticated;
revoke all on function public.check_guest_ticket_shared_capacity()
  from public, anon, authenticated;
revoke all on function public.protect_guest_ticket_session()
  from public, anon, authenticated;

commit;
