-- Noel Lumina — Supabase Database Schema
-- Run this SQL in your Supabase Project SQL Editor.

-- 1. Ornaments & Greeting Cards Table
create table if not exists public.ornaments (
  id uuid primary key default gen_random_uuid(),
  sender_name text not null check (char_length(sender_name) between 1 and 40),
  message text not null check (char_length(message) between 1 and 280),
  ornament_type text not null check (ornament_type in ('gold_bauble','crimson_bauble','crystal_snowflake','silver_bell','mini_star','ribbon_card','candy_cane','christmas_stocking')),
  color_hex text not null default '#F5C76B',
  pos_x real not null,
  pos_y real not null,
  pos_z real not null,
  likes integer not null default 0,
  created_at timestamptz not null default now()
);

-- 2. Public & Private Chat Messages Table
create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  room_id text not null default 'public' check (char_length(room_id) between 1 and 120),
  sender_id text not null check (char_length(sender_id) between 1 and 80),
  sender_name text not null check (char_length(sender_name) between 1 and 40),
  sender_avatar text not null default '🎄' check (char_length(sender_avatar) between 1 and 12),
  content text not null check (char_length(content) between 1 and 300),
  created_at timestamptz not null default now()
);

-- 3. Christmas Pairing / Match Requests Table
create table if not exists public.match_requests (
  id uuid primary key default gen_random_uuid(),
  from_user_id text not null check (char_length(from_user_id) between 1 and 80),
  from_name text not null check (char_length(from_name) between 1 and 40),
  from_avatar text not null default '🎄' check (char_length(from_avatar) between 1 and 12),
  to_user_id text not null check (char_length(to_user_id) between 1 and 80),
  to_name text not null check (char_length(to_name) between 1 and 40),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now()
);

-- 4. Enable Row Level Security (RLS)
alter table public.ornaments enable row level security;
alter table public.chat_messages enable row level security;
alter table public.match_requests enable row level security;

-- 5. Public RLS Policies
create policy "Public read ornaments" on public.ornaments for select using (true);
create policy "Public insert ornaments" on public.ornaments for insert with check (true);
create policy "Public like ornaments" on public.ornaments for update using (true) with check (true);

create policy "Public read chat_messages" on public.chat_messages for select using (true);
create policy "Public insert chat_messages" on public.chat_messages for insert with check (true);

create policy "Public read match_requests" on public.match_requests for select using (true);
create policy "Public insert match_requests" on public.match_requests for insert with check (true);
create policy "Public update match_requests" on public.match_requests for update using (true) with check (true);

-- 6. Enable Supabase Realtime
alter publication supabase_realtime add table public.ornaments;
alter publication supabase_realtime add table public.chat_messages;
alter publication supabase_realtime add table public.match_requests;

-- 7. Helpful Indexes
create index if not exists idx_ornaments_created_at on public.ornaments (created_at desc);
create index if not exists idx_chat_messages_room_created on public.chat_messages (room_id, created_at desc);
create index if not exists idx_match_requests_users on public.match_requests (from_user_id, to_user_id, created_at desc);
