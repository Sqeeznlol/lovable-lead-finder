-- =====================================================================
-- Die Baugesuche im Umkreis einer Adresse, als Liste, für CALC
-- =====================================================================
-- Julian, 15. Dezember, zu Parzelle 8087: «da steht, dass 3 Baugesuche
-- eingereicht sind; perfekt wäre, wenn da noch die Dokumente direkt da
-- wären, also die 3 Baugesuche und um was es geht». CALC zählte sie mit
-- baugesuche_umkreis (nur Zahlen, auch für den öffentlichen Check); diese
-- Funktion liefert dieselben Gesuche mit Adresse, Beschreibung und den
-- Angaben zur Publikation im Amtsblatt.
--
-- Dieselbe Auswahl wie baugesuche_umkreis (Punkt des Gesuchs, sonst Umriss
-- seiner Parzelle; zwölf Monate; ohne Proben), damit Satz und Liste
-- dieselbe Zahl nennen. Nur für Angemeldete und mit den Rechten des
-- Fragenden: die Liste nennt Adressen, die der Check nie zeigt.
-- Bauherrschaften gibt sie nicht heraus; CALC zeigt sie nicht.

create or replace function public.baugesuche_umkreis_liste(p_e double precision, p_n double precision, p_kanton text, p_meter integer default 300)
returns table (
  id uuid, publiziert_am date, gemeinde text, adresse text, parzelle_nr text, beschreibung text, quelle text,
  publikation_nr text, publikation_id text, einsprache_bis date, publiziert_bis date, quelle_url text, meter integer
)
language sql stable security invoker set search_path = public, extensions
set statement_timeout to '5s'
as $$
  with punkt as (
    select st_setsrid(st_makepoint(p_e, p_n), 2056) as g, least(greatest(coalesce(p_meter, 300), 50), 1000) as r
     where p_e between 2480000 and 2840000 and p_n between 1070000 and 1300000
  ),
  treffer as (
    select b.id, st_distance(b.geometrie, punkt.g) as d
      from public.baugesuch b, punkt
     where b.geometrie is not null and st_dwithin(b.geometrie, punkt.g, punkt.r)
       and b.publiziert_am > current_date - 365 and b.quelle <> 'probe'
    union
    select b.id, st_distance(p.geometrie, punkt.g) as d
      from public.properties p
      join public.baugesuch b on b.parzelle_id = p.id, punkt
     where b.geometrie is null and st_dwithin(p.geometrie, punkt.g, punkt.r)
       and b.publiziert_am > current_date - 365 and b.quelle <> 'probe'
  ),
  naechst as (select t.id, min(t.d) as d from treffer t group by t.id)
  select b.id, b.publiziert_am::date, b.gemeinde, b.adresse, b.parzelle_nr, b.beschreibung, b.quelle,
         b.publikation_nr, b.publikation_id::text, b.einsprache_bis::date, b.publiziert_bis::date, b.quelle_url,
         round(n.d)::integer
    from naechst n join public.baugesuch b on b.id = n.id
   order by b.publiziert_am desc, n.d
   limit 50;
$$;
revoke all on function public.baugesuche_umkreis_liste(double precision, double precision, text, integer) from public, anon;
grant execute on function public.baugesuche_umkreis_liste(double precision, double precision, text, integer) to authenticated;
