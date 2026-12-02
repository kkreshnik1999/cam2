-- Per-task timers + organizer extensions (idempotent).
alter table public.goal_requests add column if not exists duration_minutes integer not null default 10 check (duration_minutes > 0);
alter table public.goal_requests add column if not exists extended_minutes integer not null default 0;
alter table public.goal_requests add column if not exists started_at timestamptz;
alter table public.goal_requests add column if not exists completed_at timestamptz;
alter table public.goals add column if not exists extended_minutes integer not null default 0;
