-- =====================================================================
-- Sofort-Meldung bei neuem Lead
-- =====================================================================
-- Julian, 17. Dezember («Ja» zum Sofort-Alarm per SMS): ein neuer Lead
-- der Check-Seiten soll in unter einer Minute auf seinem Handy stehen.
-- Die Check-Seite ruft nach dem Speichern /api/lead-alarm auf (Zweig
-- akquise). Diese Funktion vertraut dem Aufrufer nicht: was gemeldet
-- wird, holt sie hier.
--
--   * Herausgegeben werden nur Art, Webseite, Gemeinde, Kanton,
--     Priorität und Quelle, nie Name, Nummer, E-Mail oder Adresse.
--   * Jeder Lead höchstens einmal (alarm_am), auch wenn die Seite die
--     Funktion mehrfach aufruft; nur Leads der letzten 30 Minuten, damit
--     alte Leads nach dem Einspielen keine SMS-Welle auslösen.
--   * Der Schlüssel steht nur bei Vercel (LEAD_ALARM_SCHLUESSEL), hier
--     nur sein Prüfwert (sha256). Er ist zufällig und lang, darum reicht
--     sha256; bcrypt wie bei anfrage_loeschen würde bei jedem Aufruf die
--     kleine Datenbank belasten.
alter table public.anfrage add column if not exists alarm_am timestamptz;

create extension if not exists pgcrypto with schema extensions;

create or replace function public.lead_alarm_holen(p_schluessel text)
returns table (lead uuid, art text, marke text, domain text, gemeinde text, kanton text, prioritaet text, quelle text, erstellt_am timestamptz)
language plpgsql security definer set search_path = public, extensions as $$
#variable_conflict use_column
begin
  set local statement_timeout = '5s';
  if p_schluessel is null
     or encode(digest(p_schluessel, 'sha256'), 'hex') <> '4ad8323cafd687b896262798b67342e834f27b18736f672aebd2eca1d61692c0' then
    return;
  end if;
  return query
  with neu as (
    select a.id from public.anfrage a
    where a.alarm_am is null and a.erstellt_am > now() - interval '30 minutes'
    order by a.erstellt_am
    limit 5
    for update skip locked
  )
  update public.anfrage a set alarm_am = now()
  from neu where a.id = neu.id
  returning a.id, a.art, a.angaben->>'marke', a.angaben->>'domain', a.angaben->>'gemeinde', a.angaben->>'kanton',
    a.angaben->>'prioritaet',
    case
      when coalesce(a.angaben->>'gclid', a.angaben->>'gbraid', a.angaben->>'wbraid') is not null then 'Google'
      when a.angaben->>'fbclid' is not null
        or lower(coalesce(a.angaben->>'utm_source', '')) in ('facebook', 'fb', 'instagram', 'ig', 'meta') then 'Meta'
      else coalesce(nullif(a.angaben->>'utm_source', ''), 'direkt')
    end,
    a.erstellt_am;
end $$;

revoke all on function public.lead_alarm_holen(text) from public;
grant execute on function public.lead_alarm_holen(text) to anon, authenticated;
