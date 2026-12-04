-- =============================================================================
-- Portfolio + Admin CMS + Visitor Log Schema for Supabase
-- Run this entire script in your Supabase Dashboard -> SQL Editor.
-- IMPORTANT: Replace 'YOUR_ADMIN_EMAIL@example.com' below with YOUR email!
-- =============================================================================

-- 1. Portfolio Content & Theme Configuration (single-row state store)
create table if not exists public.portfolio_state (
  id text primary key default 'main',
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.portfolio_state enable row level security;

-- Everyone visiting your GitHub Pages site can read the portfolio content & theme
drop policy if exists "Public can read portfolio_state" on public.portfolio_state;
create policy "Public can read portfolio_state"
  on public.portfolio_state
  for select
  to anon, authenticated
  using (true);

-- ONLY the site owner (matching your email) can create/update/delete portfolio content
drop policy if exists "Owner can write portfolio_state" on public.portfolio_state;
create policy "Owner can write portfolio_state"
  on public.portfolio_state
  for all
  to authenticated
  using ((auth.jwt() ->> 'email') = 'YOUR_ADMIN_EMAIL@example.com')
  with check ((auth.jwt() ->> 'email') = 'YOUR_ADMIN_EMAIL@example.com');


-- 2. Visitor Login Tracking (Name + Email)
create table if not exists public.visitor_logs (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 120),
  email text not null check (char_length(trim(email)) between 3 and 254),
  access_scope text not null default 'site',
  visited_at timestamptz not null default now()
);

alter table public.visitor_logs enable row level security;

-- Visitors can submit their Name + Email
drop policy if exists "Public can insert visitor_logs" on public.visitor_logs;
create policy "Public can insert visitor_logs"
  on public.visitor_logs
  for insert
  to anon, authenticated
  with check (true);

-- ONLY the site owner can view or delete visitor logs
drop policy if exists "Owner can read visitor_logs" on public.visitor_logs;
create policy "Owner can read visitor_logs"
  on public.visitor_logs
  for select
  to authenticated
  using ((auth.jwt() ->> 'email') = 'YOUR_ADMIN_EMAIL@example.com');

drop policy if exists "Owner can delete visitor_logs" on public.visitor_logs;
create policy "Owner can delete visitor_logs"
  on public.visitor_logs
  for delete
  to authenticated
  using ((auth.jwt() ->> 'email') = 'YOUR_ADMIN_EMAIL@example.com');


-- 3. Contact Form Messages
create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 120),
  email text not null check (char_length(trim(email)) between 3 and 254),
  subject text default '',
  message text not null check (char_length(trim(message)) between 1 and 4000),
  created_at timestamptz not null default now()
);

alter table public.contact_messages enable row level security;

drop policy if exists "Public can insert contact_messages" on public.contact_messages;
create policy "Public can insert contact_messages"
  on public.contact_messages
  for insert
  to anon, authenticated
  with check (true);

drop policy if exists "Owner can read contact_messages" on public.contact_messages;
create policy "Owner can read contact_messages"
  on public.contact_messages
  for select
  to authenticated
  using ((auth.jwt() ->> 'email') = 'YOUR_ADMIN_EMAIL@example.com');

drop policy if exists "Owner can delete contact_messages" on public.contact_messages;
create policy "Owner can delete contact_messages"
  on public.contact_messages
  for delete
  to authenticated
  using ((auth.jwt() ->> 'email') = 'YOUR_ADMIN_EMAIL@example.com');


-- 4. Storage Bucket for Photos, Thumbnails, Mentor Portraits & Project PDFs
insert into storage.buckets (id, name, public)
values ('portfolio-media', 'portfolio-media', true)
on conflict (id) do nothing;

-- Public read so portfolio visitors can view images & PDFs
drop policy if exists "Public can view portfolio media" on storage.objects;
create policy "Public can view portfolio media"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'portfolio-media');

-- Owner-only upload/update/delete for media & PDFs
drop policy if exists "Owner can upload portfolio media" on storage.objects;
create policy "Owner can upload portfolio media"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'portfolio-media'
    and (auth.jwt() ->> 'email') = 'YOUR_ADMIN_EMAIL@example.com'
  );

drop policy if exists "Owner can update portfolio media" on storage.objects;
create policy "Owner can update portfolio media"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'portfolio-media'
    and (auth.jwt() ->> 'email') = 'YOUR_ADMIN_EMAIL@example.com'
  );

drop policy if exists "Owner can delete portfolio media" on storage.objects;
create policy "Owner can delete portfolio media"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'portfolio-media'
    and (auth.jwt() ->> 'email') = 'YOUR_ADMIN_EMAIL@example.com'
  );
