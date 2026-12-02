begin;

create table public.session_ticket_confirmation_emails (
  reservation_id uuid primary key
    references public.session_ticket_reservations(id) on delete restrict,
  queued_at timestamptz not null default now(),
  accepted_at timestamptz,
  provider_email_id text unique,
  constraint session_ticket_confirmation_acceptance_check check (
    (accepted_at is null) = (provider_email_id is null)
  )
);

alter table public.session_ticket_confirmation_emails
  enable row level security;

revoke all on table public.session_ticket_confirmation_emails
  from public, anon, authenticated;

create function public.queue_session_ticket_confirmation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.session_ticket_confirmation_emails (reservation_id)
  values (new.id)
  on conflict (reservation_id) do nothing;

  return new;
end;
$$;

create trigger queue_session_ticket_confirmation_after_update
after update of status on public.session_ticket_reservations
for each row
when (old.status = 'held' and new.status = 'confirmed')
execute function public.queue_session_ticket_confirmation();

revoke all on function public.queue_session_ticket_confirmation()
  from public, anon, authenticated;

commit;
