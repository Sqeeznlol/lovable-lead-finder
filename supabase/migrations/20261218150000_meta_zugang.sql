-- =====================================================================
-- Der Seitenschlüssel von Meta, verschlüsselt
-- =====================================================================
-- 18. Dezember: der Assistent im Browser setzt keine Schlüssel ein, und
-- Julian wollte keinen mehr kopieren («du machst mir jetzt einen Prompt,
-- der alles erledigt»). Darum holt api/meta-verbinden.js den
-- Seitenschlüssel selbst (Anmeldung bei Facebook, ein Klick) und legt ihn
-- hier ab, verschlüsselt mit einem Schlüssel aus dem App-Geheimcode, der
-- nur bei Vercel liegt. Ohne ihn ist der Eintrag wertlos: darum darf der
-- öffentliche Schlüssel einfügen und den neuesten Eintrag lesen. Wer etwas
-- Falsches einfügt, schadet nicht: api/meta-leads.js nimmt den neuesten
-- Eintrag, der sich entschlüsseln lässt.

create table if not exists public.meta_zugang (
  id          uuid primary key default gen_random_uuid(),
  erstellt_am timestamptz not null default now(),
  seite_id    text not null check (seite_id ~ '^[0-9]{5,25}$'),
  seite_name  text check (seite_name is null or length(seite_name) <= 120),
  geheim      text not null check (length(geheim) between 40 and 4000)
);

alter table public.meta_zugang enable row level security;

drop policy if exists meta_zugang_einfuegen on public.meta_zugang;
create policy meta_zugang_einfuegen on public.meta_zugang for insert to anon, authenticated with check (true);
grant insert on public.meta_zugang to anon, authenticated;

create or replace function public.meta_zugang_neueste(p_seite text default null)
returns table (seite_id text, seite_name text, geheim text, erstellt_am timestamptz)
language sql stable security definer set search_path = public
set statement_timeout to '5s'
as $$
  select z.seite_id, z.seite_name, z.geheim, z.erstellt_am
    from public.meta_zugang z
   where p_seite is null or z.seite_id = p_seite
   order by z.erstellt_am desc
   limit 10;
$$;
revoke all on function public.meta_zugang_neueste(text) from public;
grant execute on function public.meta_zugang_neueste(text) to anon, authenticated;
