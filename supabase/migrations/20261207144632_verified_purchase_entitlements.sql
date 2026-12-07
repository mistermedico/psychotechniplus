-- Store grants are separate from existing manual/admin profile grants. Clients
-- can read only their own records and can never insert/update an entitlement.
create table public.purchase_entitlements (
  user_id uuid not null references auth.users(id) on delete cascade,
  entitlement_key text not null check (entitlement_key in ('premium','iq_logic','iq_sequences','iq_spatial')),
  product_id text,
  active boolean not null default false,
  expires_at timestamptz,
  verified_at timestamptz not null default now(),
  source text not null default 'revenuecat' check (source = 'revenuecat'),
  primary key (user_id, entitlement_key),
  constraint purchase_entitlement_product_identity check (
    product_id is null or
    (entitlement_key = 'premium' and product_id in ('com.psychotechniplus.premium.weekly','com.psychotechniplus.premium.monthly','com.psychotechniplus.premium.lifetime')) or
    (entitlement_key = 'iq_logic' and product_id = 'com.psychotechniplus.iq.logic') or
    (entitlement_key = 'iq_sequences' and product_id = 'com.psychotechniplus.iq.sequences') or
    (entitlement_key = 'iq_spatial' and product_id = 'com.psychotechniplus.iq.spatial')
  )
);
alter table public.purchase_entitlements enable row level security;
revoke all on public.purchase_entitlements from public, anon, authenticated;
grant select on public.purchase_entitlements to authenticated;
grant select, insert, update, delete on public.purchase_entitlements to service_role;
create policy purchase_entitlements_read_own on public.purchase_entitlements
  for select to authenticated using ((select auth.uid()) = user_id);

-- Keep all existing manual/admin grants. Newly verified store subscriptions
-- expire independently instead of permanently setting user_profiles.is_premium.
create or replace function private.has_server_premium()
returns boolean language sql stable security definer
set search_path = public, private
as $function$
  select auth.uid() is not null and (
    coalesce((select p.is_premium from public.user_profiles p where p.id = auth.uid()::text), false)
    or coalesce(auth.jwt()->>'email','') = 'mrmedico111@gmail.com'
    or exists (
      select 1 from public.purchase_entitlements e
      where e.user_id = auth.uid() and e.entitlement_key = 'premium' and e.active
        and (e.expires_at is null or e.expires_at > now())
        and e.verified_at > now() - interval '24 hours'
    )
  );
$function$;
