-- Instalasi baru: jalankan di Supabase (SQL Editor -> New query -> Run)
-- Sudah punya tabel dari versi lama? Jalankan migration-2.sql saja.
create table if not exists public.questions (
  id                text primary key default gen_random_uuid()::text,
  subject           text not null check (subject in ('matematika', 'bahasa-indonesia')),
  type              text not null default 'pg' check (type in ('pg', 'pg_kompleks', 'benar_salah')),
  text              text not null,
  image             text not null default '',
  options           jsonb not null,
  answer            text not null default '',
  answers           jsonb not null default '[]'::jsonb,
  statements        jsonb not null default '[]'::jsonb,
  explanation       text not null default '',
  explanation_image text not null default '',
  created_at        timestamptz not null default now()
);
create index if not exists questions_subject_idx on public.questions (subject, created_at);
alter table public.questions enable row level security;
