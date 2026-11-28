# Training reports rollout

Additive, owner-only table for personal training analytics. Existing canonical grading, subscriptions, XP, and quota triggers are unchanged. Reports intentionally contain no question text or solutions. Special labs are self-reported practice metrics, not IQ/clinical results. The client retries locally queued reports using the same ID. Verify RLS before rollout.

```sql
create table public.training_attempt_reports (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  report_id text not null check (length(report_id) between 8 and 120),
  kind text not null check (kind in ('practice','cognitive','reasoning','visual','construction')),
  payload jsonb not null check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 180000),
  created_at timestamptz not null default now(),
  primary key (user_id, report_id),
  constraint training_report_owner_matches check (payload->>'userId'=user_id::text and payload->>'id'=report_id and payload->>'kind'=kind)
);
alter table public.training_attempt_reports enable row level security;
revoke all on public.training_attempt_reports from public, anon, authenticated;
grant select, insert (user_id,report_id,kind,payload) on public.training_attempt_reports to authenticated;
create policy training_reports_own_insert on public.training_attempt_reports for insert to authenticated with check ((select auth.uid())=user_id);
create policy training_reports_own_read on public.training_attempt_reports for select to authenticated using ((select auth.uid())=user_id);
create index training_reports_owner_date_idx on public.training_attempt_reports(user_id,created_at desc);
comment on table public.training_attempt_reports is 'Personal, client-reported training analytics only. Does not affect canonical practice_sessions, XP, quotas, entitlements or scores. No question text or payment data.';
```
