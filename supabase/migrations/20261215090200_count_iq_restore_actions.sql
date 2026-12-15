create or replace function public.offer_results()
returns table(variant text, exposed bigint, priced bigint, selected bigint, checkouts bigint,
  premium bigint, iq bigint, restored bigint, unresolved bigint, pending bigint, errors bigint)
language sql stable security invoker set search_path='' as $$
  with views as (
    select e.variant,
      count(distinct e.journey_id) filter(where stage='paywall_view') exposed,
      count(distinct e.journey_id) filter(where stage='prices_ready' and source<>'/iq') priced,
      count(distinct e.journey_id) filter(where stage='plan_select' and plan in ('weekly','monthly','lifetime')) selected,
      count(distinct e.journey_id) filter(where stage='checkout_start' and source<>'/iq') checkouts
    from public.premium_funnel_events e
    where (select public.is_app_admin()) and e.platform='ios' and e.variant<>'' and e.created_at>=now()-interval '30 days'
    group by e.variant
  ), results as (
    select o.variant,
      count(distinct transaction_id) filter(where outcome='success' and action='purchase' and kind='premium') premium,
      count(distinct transaction_id) filter(where outcome='success' and action='purchase' and kind='iq') iq,
      count(distinct (user_id,regexp_replace(operation_id,'_(logic|sequences|spatial)$',''))) filter(where action='restore' and outcome='success') restored,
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
