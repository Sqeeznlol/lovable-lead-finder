-- =====================================================================
-- Die ersten Facebook-Leads berichtigen
-- =====================================================================
-- 18. Dezember, Julian zu den nachgetragenen Leads: «wieso kommen die
-- Facebook-Leads nicht gut rein?». Die ersten zwei kamen über die Datei
-- des Leads-Centers, bevor das Nachtragen diese drei Dinge konnte:
--   * Eingang: stand die Zeit des Nachtragens da. Die Datei schreibt die
--     Zeit der Pazifikküste («12/17/2026 2:37am» = 11:37 Uhr in Zürich).
--   * Adresse im Namen: «Vorname Name. Strasse 20» wird zu Name und Adresse.
--   * Kennung: die Datei hat keine Kennung von Meta; ohne sie trüge ein
--     zweites Hochladen doppelt ein. Seither Eingang, Telefon und E-Mail,
--     genau wie api/_lib/meta-lead.js sie bildet.
-- Dazu fallen die Spalten des Leads-Centers weg (Phase, Zuständige), und der
-- bevorzugte Kanal steht als angaben.kanal. Betrifft nur Zeilen aus dem
-- Formular ohne Kennung; ein zweiter Lauf ändert nichts.

set statement_timeout to '30s';

with alt as (
  select id, name, telefon, email, angaben,
         (to_timestamp(angaben->>'eingegangen', 'MM/DD/YYYY HH12:MIam')::timestamp at time zone 'America/Los_Angeles') as eingang,
         regexp_match(regexp_replace(name, '\s+', ' ', 'g'), '^(.{2,80}?)\s*[.,;/–-]\s+([[:alpha:]'' .-]{3,60}\s[0-9]{1,4}\s?[a-zA-Z]?(\s.*)?)$') as teile
    from public.anfrage
   where angaben->>'domain' = 'Facebook-Formular'
     and angaben->>'meta_lead' is null
     and angaben->>'eingegangen' ~ '^\d{1,2}/\d{1,2}/\d{4} \d{1,2}:\d{2}[ap]m$'
)
update public.anfrage a
   set erstellt_am = alt.eingang,
       name = coalesce(rtrim(alt.teile[1], '.,; '), a.name),
       adresse = coalesce(a.adresse, left(trim(alt.teile[2]), 200)),
       angaben = (a.angaben
                  || jsonb_build_object('meta_lead', 'datei:' || to_char(alt.eingang at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') || ':' || coalesce(a.telefon, '') || ':' || coalesce(a.email, ''))
                  || case when a.angaben->'formular'->>'Kanal' is not null
                          then jsonb_build_object('kanal', case when a.angaben->'formular'->>'Kanal' ilike '%mail%' then 'E-Mail' when a.angaben->'formular'->>'Kanal' ~* 'tele|phone' then 'Telefon' else a.angaben->'formular'->>'Kanal' end)
                          else '{}'::jsonb end
                  || case when alt.teile is not null and a.adresse is null then '{"adresse_aus_name": true}'::jsonb else '{}'::jsonb end)
                 || jsonb_build_object('formular', (a.angaben->'formular') - 'Phase' - 'Eigentümer')
  from alt
 where a.id = alt.id;
