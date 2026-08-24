-- Optional, account-level Stripe Identity status. No document images, biometric
-- data, or personally identifying verification details are stored in ROVAH.
create table if not exists public.identity_verifications (
  user_id uuid primary key references auth.users(id) on delete cascade,
  stripe_verification_session_id text unique,
  status text not null default 'not_started' check (status in (
    'not_started', 'requires_input', 'processing', 'verified', 'canceled', 'redacted'
  )),
  mode text not null default 'live' check (mode = 'live'),
  verified_at timestamptz,
  attempt_window_started_at timestamptz,
  attempt_count integer not null default 0 check (attempt_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.identity_verifications enable row level security;

drop policy if exists "Users can read their own identity verification status" on public.identity_verifications;
create policy "Users can read their own identity verification status"
  on public.identity_verifications for select to authenticated
  using (
    (select auth.uid()) = user_id
    and coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') = 'false'
  );

grant select on public.identity_verifications to authenticated;

create or replace function public.set_identity_verification_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists identity_verifications_set_updated_at on public.identity_verifications;
create trigger identity_verifications_set_updated_at
  before update on public.identity_verifications
  for each row execute function public.set_identity_verification_updated_at();

-- The table has no client write policies. Only the authenticated Edge Function
-- and Stripe-signed webhook use the service-role key to create or update rows.
