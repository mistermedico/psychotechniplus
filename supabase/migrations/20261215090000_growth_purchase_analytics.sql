-- Compatible with 1.2 clients. Existing events stay in place.
alter table public.premium_funnel_events
  add column app_version text not null default '' check(app_version ~ '^[0-9.]{0,24}$'),
  add column variant text not null default '' check(variant in ('','control','monthly_first')),
  drop constraint premium_funnel_events_stage_check,
  drop constraint premium_funnel_events_source_check,
  drop constraint premium_funnel_events_plan_check,
  add constraint funnel_stage_v2 check (stage in (
    'upgrade_click','paywall_view','plan_select','auth_required','checkout_start','checkout_cancel',
    'checkout_error','checkout_success','paywall_close','restore_start','restore_success','restore_error',
    'prices_ready','prices_failed','auth_start','auth_success','auth_error','auth_return','iq_view',
    'guest_entered','starter_view','starter_start','starter_result','day_plan_view','day_plan_start',
    'day_goal_met','first_answer','starter_error','intro_weekly','intro_monthly')),
  add constraint funnel_source_v2 check (source in ('/','/practice','/progress','/profile','/targets',
    '/results','/practice-session','/cognitive-lab','/reasoning-tests','/landing','/performance-plan','/iq','/paywall','other')),
  add constraint funnel_plan_v2 check (plan in ('','weekly','monthly','lifetime','logic','sequences','spatial'));

-- This is client telemetry, never an authority for entitlements or revenue.
create table public.store_outcomes (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  operation_id text not null check(operation_id ~ '^purchase_[a-z0-9_]{6,90}$'),
  action text not null check(action in ('purchase','restore')),
  kind text not null check(kind in ('iq','premium')),
  outcome text not null check(outcome in ('success','cancelled','pending','error')),
  provider text not null check(provider in ('revenuecat','apple_storekit2')),
  product_id text,
  transaction_id text check(transaction_id ~ '^[A-Za-z0-9._:-]{1,150}$'),
  sandbox boolean,
  error_code text check(error_code ~ '^[a-z0-9_]{1,60}$'),
  app_version text not null check(app_version ~ '^[0-9.]{1,24}$'),
  variant text not null check(variant in ('control','monthly_first')),
  platform text not null check(platform in ('ios','android','web','other')),
  created_at timestamptz not null default now(),
  primary key(user_id,operation_id,outcome),
  check(product_id is null or
    (kind='iq' and product_id in ('com.psychotechniplus.iq.logic','com.psychotechniplus.iq.sequences','com.psychotechniplus.iq.spatial')) or
    (kind='premium' and product_id in ('com.psychotechniplus.premium.weekly','com.psychotechniplus.premium.monthly','com.psychotechniplus.premium.lifetime')))
);
-- Conflicts only within an authenticated account, so other users can't probe a transaction.
create unique index store_purchase_once on public.store_outcomes(user_id,platform,transaction_id)
  where transaction_id is not null and action='purchase' and outcome='success';
create index store_outcome_period on public.store_outcomes(created_at desc);
alter table public.store_outcomes enable row level security;
revoke all on public.store_outcomes from public,anon,authenticated;
grant insert(user_id,operation_id,action,kind,outcome,provider,product_id,transaction_id,sandbox,error_code,app_version,variant,platform)
  on public.store_outcomes to authenticated;
grant select on public.store_outcomes to authenticated,service_role;
create policy store_outcomes_insert on public.store_outcomes for insert to authenticated
  with check ((select auth.uid())=user_id);
create policy store_outcomes_admin on public.store_outcomes for select to authenticated
  using ((select public.is_app_admin()));

-- Only aggregated counts, no user or transaction IDs. RLS still applies.
create function public.offer_results()
returns table(variant text, exposed bigint, priced bigint, selected bigint, checkouts bigint,
  premium bigint, iq bigint, restored bigint, unresolved bigint, pending bigint, errors bigint)
language sql stable security invoker set search_path='' as $$
  with views as (
    select e.variant,
      count(distinct e.journey_id) filter(where stage='paywall_view') exposed,
      count(distinct e.journey_id) filter(where stage='prices_ready' and source<>'/iq') priced,
      count(distinct e.journey_id) filter(where stage='plan_select') selected,
      count(distinct e.journey_id) filter(where stage='checkout_start' and source<>'/iq') checkouts
    from public.premium_funnel_events e
    where (select public.is_app_admin()) and e.platform='ios' and e.variant<>'' and e.created_at>=now()-interval '30 days'
    group by e.variant
  ), results as (
    select o.variant,
      count(distinct transaction_id) filter(where outcome='success' and action='purchase' and kind='premium') premium,
      count(distinct transaction_id) filter(where outcome='success' and action='purchase' and kind='iq') iq,
      count(*) filter(where action='restore' and outcome='success') restored,
      count(*) filter(where outcome='success' and action='purchase' and transaction_id is null) unresolved,
      count(*) filter(where outcome='pending') pending,
      count(*) filter(where outcome='error') errors
    from public.store_outcomes o
    where (select public.is_app_admin()) and o.platform='ios' and o.sandbox is not true and o.created_at>=now()-interval '30 days'
    group by o.variant
  )
  select coalesce(v.variant,r.variant),coalesce(v.exposed,0),coalesce(v.priced,0),coalesce(v.selected,0),coalesce(v.checkouts,0),
    coalesce(r.premium,0),coalesce(r.iq,0),coalesce(r.restored,0),coalesce(r.unresolved,0),coalesce(r.pending,0),coalesce(r.errors,0)
  from views v full join results r using (variant)
$$;
revoke all on function public.offer_results() from public,anon;
grant execute on function public.offer_results() to authenticated;
