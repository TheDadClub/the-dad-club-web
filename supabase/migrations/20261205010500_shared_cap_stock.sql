begin;

create table public.cap_stock (
  id boolean primary key default true check (id),
  units integer not null check (units between 0 and 100000)
);
create table public.cap_stock_claims (
  order_id uuid primary key references public.purchase_orders(id) on delete restrict,
  held_until timestamptz,
  allocated boolean not null default false,
  queued_at timestamptz
);
alter table public.cap_stock enable row level security;
alter table public.cap_stock_claims enable row level security;
revoke all on public.cap_stock, public.cap_stock_claims from public, anon, authenticated;
grant select (order_id, allocated, queued_at) on public.cap_stock_claims to service_role;

create function public.get_cap_stock() returns jsonb
language sql security definer set search_path = '' as $$
  select jsonb_build_object(
    'units', s.units,
    'available', greatest(s.units - (
      select count(*) from public.cap_stock_claims c join public.purchase_orders o on o.id = c.order_id
      where c.held_until > now() and o.status in ('awaiting_payment', 'paid')
    ), 0),
    'waiting', (
      select count(*) from public.cap_stock_claims c join public.purchase_orders o on o.id = c.order_id
      where not c.allocated and c.queued_at is not null and o.status = 'fulfilled' and o.hat_status = 'ready'
    )
  ) from public.cap_stock s where s.id;
$$;

create function public.set_cap_stock(p_units integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  remaining integer := p_units;
  held integer;
  waiting uuid;
begin
  if p_units is null or p_units not between 0 and 100000 then raise exception 'Invalid cap stock count'; end if;
  insert into public.cap_stock(id, units) values (true, p_units)
    on conflict (id) do update set units = excluded.units;
  select count(*) into held
    from public.cap_stock_claims c join public.purchase_orders o on o.id = c.order_id
    where c.held_until > now() and o.status in ('awaiting_payment', 'paid');
  if remaining < held then raise exception 'Count cannot be lower than the active checkout holds'; end if;
  for waiting in
    select c.order_id from public.cap_stock_claims c join public.purchase_orders o on o.id = c.order_id
    where not c.allocated and c.queued_at is not null and o.status = 'fulfilled' and o.hat_status = 'ready'
    order by c.queued_at, c.order_id
    limit greatest(remaining - held, 0)
  loop
    update public.cap_stock_claims set allocated = true where order_id = waiting;
    remaining := remaining - 1;
  end loop;
  update public.cap_stock set units = remaining where id;
end;
$$;

create function public.apply_cap_stock() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  available integer;
  claim public.cap_stock_claims%rowtype;
begin
  if new.stripe_environment <> 'live' then return new; end if;
  if tg_op = 'INSERT' and new.purchase_kind = 'gift' then return new; end if;
  if tg_op = 'UPDATE' and new.hat_status is not distinct from old.hat_status then return new; end if;
  perform 1 from public.cap_stock where id for update;
  if not found then return new; end if;
  available := (public.get_cap_stock()->>'available')::integer;
  if tg_op = 'INSERT' then
    -- AFTER INSERT: the foreign key can now see the order.
    insert into public.cap_stock_claims (order_id, held_until)
    values (new.id, case when available > 0 then clock_timestamp() + interval '2 hours' end);
    if available = 0 and new.terms_snapshot is not null then
      update public.purchase_orders
      set terms_snapshot = coalesce(terms_snapshot, '{}'::jsonb) ||
        '{"cap_preorder":true}'::jsonb
      where id = new.id;
    end if;
    return new;
  end if;
  select * into claim from public.cap_stock_claims where order_id = new.id;
  if new.hat_status = 'dispatched' and found and not claim.allocated then
    raise exception 'This cap is waiting for stock';
  end if;
  if new.hat_status <> 'ready' or claim.allocated is true then return new; end if;
  -- Do not allocate historical orders already ready before stock tracking began.
  if old.hat_status = 'dispatched' then return new; end if;
  available := available + case when claim.held_until > now() and old.status in ('awaiting_payment','paid') then 1 else 0 end;
  insert into public.cap_stock_claims(order_id, allocated, queued_at)
    values (new.id, available > 0, case when available = 0 then clock_timestamp() end)
    on conflict (order_id) do update set held_until = null,
      allocated = excluded.allocated, queued_at = coalesce(cap_stock_claims.queued_at, excluded.queued_at);
  if available > 0 then
    update public.cap_stock set units = units - 1 where id;
  elsif new.purchase_kind <> 'gift' and new.terms_snapshot is not null then
    new.terms_snapshot := new.terms_snapshot || '{"cap_preorder":true}'::jsonb;
  end if;
  return new;
end;
$$;

create trigger claim_cap_on_checkout after insert on public.purchase_orders
for each row execute function public.apply_cap_stock();
create trigger allocate_cap_on_fulfilment before update of hat_status on public.purchase_orders
for each row execute function public.apply_cap_stock();

revoke all on function public.get_cap_stock(), public.set_cap_stock(integer), public.apply_cap_stock()
from public, anon, authenticated;
grant execute on function public.get_cap_stock(), public.set_cap_stock(integer) to service_role;

commit;
