-- Ricettario: schema del database.
-- Incollare tutto nel SQL Editor di Supabase ed eseguire (Run) una sola volta.

-- 1) Tabella ricette -------------------------------------------------------
create table if not exists public.recipes (
  id            uuid primary key default gen_random_uuid(),
  numero        bigint generated always as identity unique,  -- usato nei link: /r/nome-ricetta-<numero>
  titolo        text not null check (length(trim(titolo)) > 0),
  tags          text[] not null default '{}',
  porzioni      text not null default '',
  ingredienti   jsonb not null default '[]'::jsonb,  -- [{ "nome": "...", "quantita": "..." }]
  passi         text[] not null default '{}',
  note          text not null default '',
  file_origine  text unique,                          -- nome del PDF importato (null per ricette nuove)
  creata_il     timestamptz not null default now(),
  modificata_il timestamptz not null default now(),
  modificata_da text default (auth.jwt() ->> 'email')
);

create index if not exists recipes_tags_idx on public.recipes using gin (tags);

create or replace function public.tocca_ricetta() returns trigger
language plpgsql as $$
begin
  new.modificata_il := now();
  new.modificata_da := coalesce(auth.jwt() ->> 'email', new.modificata_da);
  return new;
end $$;

drop trigger if exists recipes_tocca on public.recipes;
create trigger recipes_tocca before update on public.recipes
  for each row execute function public.tocca_ricetta();

-- 2) Chi può modificare ----------------------------------------------------
-- Solo le email elencate qui possono aggiungere, modificare o eliminare ricette.
create table if not exists public.editors (
  email text primary key
);
alter table public.editors enable row level security;   -- nessuna policy: non leggibile dal sito

create or replace function public.is_editor() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.editors
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- 3) Regole di accesso (Row Level Security) --------------------------------
alter table public.recipes enable row level security;

drop policy if exists "lettura pubblica" on public.recipes;
create policy "lettura pubblica" on public.recipes
  for select to anon, authenticated using (true);

drop policy if exists "inserimento editor" on public.recipes;
create policy "inserimento editor" on public.recipes
  for insert to authenticated with check (public.is_editor());

drop policy if exists "modifica editor" on public.recipes;
create policy "modifica editor" on public.recipes
  for update to authenticated using (public.is_editor()) with check (public.is_editor());

drop policy if exists "eliminazione editor" on public.recipes;
create policy "eliminazione editor" on public.recipes
  for delete to authenticated using (public.is_editor());

-- 4) Aggiungere gli editor (sostituire con le email vere) -------------------
-- insert into public.editors (email) values ('email-della-tua-ragazza@esempio.it');
-- insert into public.editors (email) values ('tua-email@esempio.it');
