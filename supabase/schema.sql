create table if not exists public.entitlements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  active boolean not null default false,
  product_id text,
  expires_at timestamptz,
  last_event_at_ms bigint not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.entitlements enable row level security;
alter table public.entitlements add column if not exists last_event_at_ms bigint not null default 0;

drop policy if exists "Users can read their own entitlement" on public.entitlements;
create policy "Users can read their own entitlement"
  on public.entitlements for select to authenticated
  using (auth.uid() = user_id);

-- Only the service role (used by the verified billing webhook) writes entitlements.

create or replace function public.apply_entitlement_event(
  p_user_id uuid, p_active boolean, p_product_id text, p_expires_at timestamptz, p_event_at_ms bigint
) returns void language sql security definer set search_path = public as $$
  insert into public.entitlements (user_id, active, product_id, expires_at, last_event_at_ms, updated_at)
  values (p_user_id, p_active, p_product_id, p_expires_at, p_event_at_ms, now())
  on conflict (user_id) do update set
    active = excluded.active,
    product_id = excluded.product_id,
    expires_at = excluded.expires_at,
    last_event_at_ms = excluded.last_event_at_ms,
    updated_at = now()
  where public.entitlements.last_event_at_ms <= excluded.last_event_at_ms;
$$;
revoke all on function public.apply_entitlement_event(uuid, boolean, text, timestamptz, bigint) from public, anon, authenticated;
grant execute on function public.apply_entitlement_event(uuid, boolean, text, timestamptz, bigint) to service_role;
