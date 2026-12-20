-- FC Tarmat Non-Destructive Schema Migration (MVP Tie-Breaker + Admin Dashboard)
-- Run these ALTER TABLE statements in Supabase SQL Editor without wiping existing data.

-- 1. Add nullable MVP tie-breaker column to dream_teams
alter table public.dream_teams
  add column if not exists mvp_player_id int references public.players(id) on delete set null;

-- 2. Add admin flag to players and promote slot #1 as admin
alter table public.players
  add column if not exists is_admin boolean not null default false;

update public.players
  set is_admin = true
  where id = 1;

-- 3. Track manual admin poll reopen so lazy 5:00 PM lock does not immediately re-lock
alter table public.match_state
  add column if not exists manual_override boolean not null default false;
