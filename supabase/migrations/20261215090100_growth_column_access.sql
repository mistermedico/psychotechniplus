-- Keep authenticated inserts column-scoped. RLS binds user_id to auth.uid().
grant insert(user_id, app_version, variant) on public.premium_funnel_events to authenticated;
