begin;

create table public.session_ticket_reservations (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  session_id uuid not null
    references public.program_sessions(id) on delete restrict,

  stripe_environment text not null
    check (stripe_environment in ('sandbox', 'live')),
  stripe_price_id text not null
    check (stripe_price_id ~ '^price_[A-Za-z0-9]+$'),
  amount_cents integer not null check (amount_cents = 5900),
  currency text not null default 'aud' check (currency = 'aud'),

  status text not null default 'held'
    check (status in ('held', 'confirmed', 'released')),
  stripe_checkout_session_id text unique,
  stripe_payment_intent_id text unique,
  checkout_expires_at timestamptz,
  purchaser_email text,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  released_at timestamptz,

  constraint session_ticket_state_consistency check (
    (status = 'held'
      and confirmed_at is null
      and released_at is null)
    or
    (status = 'confirmed'
      and stripe_checkout_session_id is not null
      and stripe_payment_intent_id is not null
      and purchaser_email is not null
      and confirmed_at is not null
      and released_at is null)
    or
    (status = 'released'
      and confirmed_at is null
      and released_at is not null)
  )
);

create index session_ticket_reservations_occupied_idx
  on public.session_ticket_reservations (session_id, stripe_environment)
  where status in ('held', 'confirmed');

alter table public.session_ticket_reservations enable row level security;

revoke all on table public.session_ticket_reservations
  from public, anon, authenticated;

commit;