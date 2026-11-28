# Premium funnel rollout
The purchase funnel uses a separate append-only table, RLS and an admin-only aggregate. No card numbers, email addresses, error strings or free text are collected. Events are client-reported and must not be treated as verified revenue. Only authenticated sessions (including Supabase guest sessions) can insert their own events. User deletion cascades to the funnel table. The summary counts distinct journeys in the last 30 days per platform and stage; a checkout start without a later success is not necessarily abandonment, so cancellations and errors are shown separately.

Deploy the SQL in this file on the psychotechniplus project before enabling the client. Do not use another project's database. Verify ordinary users cannot select events, cannot insert with another user's ID, and that the admin summary is readable.

```sql
create table public.premium_funnel_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  journey_id text not null check (length(journey_id) between 8 and 100),
  stage text not null check (stage in ('paywall_view','plan_select','auth_required','checkout_start','checkout_cancel','checkout_error','checkout_success','paywall_close','restore_start','restore_success','restore_error')),
  platform text not null check (platform in ('web','ios','android','other')),
  source text not null check (length(source) <= 100),
  plan text not null default '' check (plan in ('','weekly','monthly','lifetime')),
  created_at timestamptz not null default now(),
  unique(user_id,journey_id,stage,plan)
);
alter table public.premium_funnel_events enable row level security;
revoke all on public.premium_funnel_events from public, anon, authenticated;
grant insert (journey_id,stage,platform,source,plan), select on public.premium_funnel_events to authenticated;
create policy premium_funnel_insert_own on public.premium_funnel_events for insert to authenticated with check ((select auth.uid()) = user_id);
create policy premium_funnel_read_admin on public.premium_funnel_events for select to authenticated using ((select public.is_app_admin()));
create index premium_funnel_created_at_idx on public.premium_funnel_events(created_at desc);
comment on table public.premium_funnel_events is 'Client-reported purchase funnel interaction events; not authoritative purchase or revenue records. No emails, card details, or free text.';
create or replace function public.premium_funnel_summary()
returns table(platform text, stage text, journeys bigint)
language sql stable security invoker set search_path = ''
as $$
  select e.platform, e.stage, count(distinct e.journey_id) 
  from public.premium_funnel_events e
  where e.created_at >= now() - interval '30 days'
    and (select public.is_app_admin())
  group by e.platform,e.stage
$$;
revoke all on function public.premium_funnel_summary() from public, anon;
grant execute on function public.premium_funnel_summary() to authenticated;
```
