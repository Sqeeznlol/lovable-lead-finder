-- =====================================================================
-- Leads aus dem Sofortformular von Facebook nur einmal
-- =====================================================================
-- 18. Dezember, Julian: «wieso sind diese Leads nicht in Aurora?». Leads
-- aus dem Formular in Facebook kommen über api/meta-leads.js (Meta meldet
-- jeden neuen Lead) und über «Aus dem Leads-Center nachtragen» im Reiter
-- «Leads». Meta schickt eine Meldung bei Fehlern mehrmals, und dieselbe
-- Datei kann zweimal hochgeladen werden: die Kennung von Meta steht darum
-- nur einmal in der Tabelle. Der öffentliche Schlüssel darf weiter nur
-- einfügen; ein zweiter Eintrag scheitert an diesem Index (409).

create unique index if not exists anfrage_meta_lead_einmal
  on public.anfrage ((angaben->>'meta_lead'))
  where angaben->>'meta_lead' is not null;
