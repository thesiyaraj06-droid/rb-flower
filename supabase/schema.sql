-- RB Flower Junagadh (v2) — Supabase Schema & RLS Setup
-- Paste and run this once in Supabase Dashboard -> SQL Editor

-- 1. Single-row CMS table holding all 12 website sections
create table if not exists public.rb_flower_site (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz default now()
);

-- 2. Orders / Inquiries table
create table if not exists public.rb_flower_orders (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text,
  phone text,
  event_date text,
  order_type text,
  message text not null,
  status text not null default 'New',
  created_at timestamptz default now()
);

-- 3. Enable Row Level Security (RLS)
alter table public.rb_flower_site enable row level security;
alter table public.rb_flower_orders enable row level security;

-- Public visitors can READ the website content
drop policy if exists "Public can read site" on public.rb_flower_site;
create policy "Public can read site"
  on public.rb_flower_site for select
  using (true);

-- Only authenticated admin users can INSERT/UPDATE site content
-- Tip: In Supabase Auth -> Settings, disable public sign-ups after creating your admin user!
drop policy if exists "Admin can insert site" on public.rb_flower_site;
create policy "Admin can insert site"
  on public.rb_flower_site for insert
  to authenticated
  with check (true);

drop policy if exists "Admin can update site" on public.rb_flower_site;
create policy "Admin can update site"
  on public.rb_flower_site for update
  to authenticated
  using (true)
  with check (true);

-- Public visitors can SUBMIT new orders
drop policy if exists "Public can submit orders" on public.rb_flower_orders;
create policy "Public can submit orders"
  on public.rb_flower_orders for insert
  with check (true);

-- Only authenticated admin can READ, UPDATE, or DELETE orders
drop policy if exists "Admin can manage orders" on public.rb_flower_orders;
create policy "Admin can manage orders"
  on public.rb_flower_orders for all
  to authenticated
  using (true)
  with check (true);

-- 4. Public Storage bucket for uploaded flower & founder photos
insert into storage.buckets (id, name, public)
values ('rb-flowers', 'rb-flowers', true)
on conflict (id) do nothing;

drop policy if exists "Public can view flower images" on storage.objects;
create policy "Public can view flower images"
  on storage.objects for select
  using (bucket_id = 'rb-flowers');

drop policy if exists "Admin can upload flower images" on storage.objects;
create policy "Admin can upload flower images"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'rb-flowers');

drop policy if exists "Admin can delete flower images" on storage.objects;
create policy "Admin can delete flower images"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'rb-flowers');
