-- FC Tarmat Supabase Schema & One-Time 15-Player Seed
-- Run this entire script once in Supabase SQL Editor for a fresh project.

create extension if not exists pgcrypto;

-- 1. Core Tables
create table if not exists public.players (
  id int primary key check (id between 1 and 15),
  name text,
  secret_token text unique not null,
  is_admin boolean not null default false
);

create table if not exists public.dream_teams (
  player_id int primary key references public.players(id) on delete cascade,
  picked_player_ids int[] not null default '{}',
  mvp_player_id int references public.players(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.match_state (
  id int primary key check (id = 1),
  cycle_date_ist text not null,
  status text not null check (status in ('POLL_OPEN', 'TEAMS_LOCKED')),
  manual_override boolean not null default false,
  yes_player_ids int[] not null default '{}',
  team_a text[] not null default '{}',
  team_b text[] not null default '{}'
);

-- 2. Strict Privacy: Lock down direct anon/client access via RLS.
-- All reads/writes go exclusively through Edge Functions using service_role.
alter table public.players enable row level security;
alter table public.dream_teams enable row level security;
alter table public.match_state enable row level security;

-- 3. Seed 15 player slots with random 12-char alphanumeric tokens (Slot 1 is admin)
insert into public.players (id, name, secret_token, is_admin)
select
  gs as id,
  null as name,
  substr(
    replace(replace(encode(gen_random_bytes(12), 'base64'), '+', 'A'), '/', 'B'),
    1,
    12
  ) as secret_token,
  (gs = 1) as is_admin
from generate_series(1, 15) as gs
on conflict (id) do nothing;

insert into public.dream_teams (player_id, picked_player_ids, mvp_player_id)
select id, '{}'::int[], null from public.players
on conflict (player_id) do nothing;

insert into public.match_state (id, cycle_date_ist, status, manual_override, yes_player_ids, team_a, team_b)
values (
  1,
  to_char((now() at time zone 'Asia/Kolkata') + interval '6 hours', 'YYYY-MM-DD'),
  'POLL_OPEN',
  false,
  '{}',
  '{}',
  '{}'
)
on conflict (id) do nothing;

-- 4. Output the 15 personal magic links (replace YOUR_APP_URL with your deployed URL)
select
  id as slot_number,
  coalesce(name, '(Unclaimed)') as player_name,
  is_admin,
  secret_token,
  'https://YOUR_APP_URL/?key=' || secret_token as personal_invite_link
from public.players
order by id;
