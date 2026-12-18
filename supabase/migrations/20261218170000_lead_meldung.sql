-- =====================================================================
-- Jeder neue Lead meldet sich per Mail
-- =====================================================================
-- 18. Dezember, Julian: «wenn ein Lead reinkommt über Google oder Meta,
-- soll direkt ein Mail ausgehen ... automatisiertes Mail», an ihn.
-- Leads kommen auf zwei Wegen in «anfrage»: die Check-Seiten fügen mit dem
-- öffentlichen Schlüssel ein, api/meta-leads.js ebenso. Darum meldet die
-- Datenbank selbst jeden neuen Eintrag an api/lead-meldung (über pg_net,
-- nur die Kennung). Die Funktion holt den Lead mit anfrage_meldung genau
-- einmal und nur in den ersten 15 Minuten; wer eine Kennung rät, bekommt
-- nichts, und kein Lead geht zweimal hinaus.

set statement_timeout to '30s';

create extension if not exists pg_net with schema extensions;

alter table public.anfrage add column if not exists eingetragen_am timestamptz not null default now();
alter table public.anfrage add column if not exists gemeldet_am timestamptz;

create or replace function public.anfrage_melden()
returns trigger
language plpgsql security definer set search_path = public, extensions
as $$
begin
  perform net.http_post(
    url := 'https://www.wohntraums.life/api/lead-meldung',
    body := jsonb_build_object('id', new.id),
    headers := '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds := 10000
  );
  return new;
exception when others then
  -- Ein Fehler beim Melden darf den Lead nie verhindern.
  return new;
end;
$$;

drop trigger if exists anfrage_melden on public.anfrage;
create trigger anfrage_melden after insert on public.anfrage
  for each row execute function public.anfrage_melden();

create or replace function public.anfrage_meldung(p_id uuid)
returns table (id uuid, art text, name text, email text, telefon text, adresse text, angaben jsonb, erstellt_am timestamptz)
language sql volatile security definer set search_path = public
set statement_timeout to '5s'
as $$
  update public.anfrage a
     set gemeldet_am = now()
   where a.id = p_id and a.gemeldet_am is null and a.eingetragen_am > now() - interval '15 minutes'
  returning a.id, a.art, a.name, a.email, a.telefon, a.adresse, a.angaben, a.erstellt_am;
$$;
revoke all on function public.anfrage_meldung(uuid) from public;
grant execute on function public.anfrage_meldung(uuid) to anon, authenticated;
