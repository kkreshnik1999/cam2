create extension if not exists pgcrypto;

create type goal_status as enum ('CREATED', 'ACTIVE', 'COMPLETED', 'ENDED');
create type participant_role as enum ('CREATOR', 'PARTNER');
create type request_status as enum ('PENDING', 'ACCEPTED', 'IN_PROGRESS', 'SUBMITTED', 'COMPLETED', 'REVISION_REQUESTED');

create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  room_id text unique not null,
  invite_token text unique not null,
  title text not null,
  description text not null,
  demo_reward text not null,
  duration_minutes integer not null check (duration_minutes > 0),
  conditions text,
  discord_link text,
  status goal_status not null default 'CREATED',
  creator_identity text not null,
  creator_name text not null,
  partner_identity text,
  partner_name text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.goal_requests (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.goals(id) on delete cascade,
  title text not null,
  sort_order integer not null,
  status request_status not null default 'PENDING',
  revision_note text,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.rate_limits (
  key text primary key,
  window_started timestamptz not null,
  request_count integer not null default 1
);

create index if not exists goal_requests_goal_id_idx on public.goal_requests(goal_id);
create index if not exists goals_invite_token_idx on public.goals(invite_token);

alter table public.goals enable row level security;
alter table public.goal_requests enable row level security;

-- Per-task timers + organizer extensions (see supabase/migrations/001_task_timers.sql)
alter table public.goal_requests add column if not exists duration_minutes integer not null default 10 check (duration_minutes > 0);
alter table public.goal_requests add column if not exists extended_minutes integer not null default 0;
alter table public.goal_requests add column if not exists started_at timestamptz;
alter table public.goal_requests add column if not exists completed_at timestamptz;
alter table public.goals add column if not exists extended_minutes integer not null default 0;
