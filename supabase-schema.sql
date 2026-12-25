-- Run this once in your Supabase SQL Editor (https://supabase.com/dashboard -> SQL Editor)

create table if not exists public.doomtech_store (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- Keep access restricted to the backend service_role key
alter table public.doomtech_store enable row level security;

-- Create public bucket for uploaded product images
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

-- Allow public read access to product images
drop policy if exists "Public read product images" on storage.objects;
create policy "Public read product images"
on storage.objects for select
using (bucket_id = 'product-images');
