# Auitekt für die ganze Zentralschweiz

Julian, 19. Dezember: «finde eine Lösung, dass alles perfekt ist, ich will
ganz Zentralschweiz haben: Luzern, Zug, Zürich, Schwyz, Thurgau».

Grundlage sind die Abfragen vom 19. Dezember 2026 (curl, je Kanton ein
Leser). «offen» heisst: nicht abgefragt, also auch nicht hingeschrieben.
Die Zahlen aus `CLAUDE.md` sind dort gemessen (19. November) und wurden hier
nicht neu gezählt.

## (a) Stand je Kanton

### Daten

| Kanton | Vermessung (Umriss, Bodenbedeckung) | Nutzungsplanung | ÖREB-Auszug |
|---|---|---|---|
| ZH | frei, `maps.zh.ch/wfs/OGDZHWFS`, CORS gibt die Origin zurück | frei, gleicher WFS; Zonen mit Feldern für AZ, BMZ, ÜZ, Vollgeschosse, Höhen, Link `dokument` auf oerebdocs.zh.ch (27'720 Flächen; Füllgrad der Felder ungezählt) | `maps.zh.ch/oereb/v2`, 200, CORS `*` |
| SZ | frei, geodienste.ch `av_0`, CORS `*` (LCSF in Lachen 200) | frei, geodienste `npl_nutzungsplanung_v1_2_0`, CORS `*`; keine Ziffern, Höhen | `map.geo.sz.ch/oereb`, 200, CORS nur für app.luucy.ch: über `api/oereb-sz.js` |
| ZG | frei, geodienste `av_0`, CORS `*` (LCSF liefert; 24'646 Parzellen, 100 % Umriss laut CLAUDE.md) | frei, geodienste npl; keine Ziffern; AZ am Zonentyp nur in der INTERLIS-Lieferung (119 von 2'447 Typen mit AZ, 37 mit BMZ, 115 «vgl. Bauordnung») | gesperrt: `oereb.zg.ch` 500 «Anfrage blockiert»; Abruf über Server ungeprüft |
| TG | frei, geodienste `av_0`, CORS `*` (RESF Frauenfeld mit Geometrie) | über geodienste **0 Treffer** in TG; kantonaler Dienst map.geo.tg.ch aus dieser Umgebung nicht erreichbar | `map.geo.tg.ch/services/oereb/` eingeführt, aus dieser Umgebung keine Antwort; CORS offen |
| LU | **nicht frei**: geodienste liefert 0 Merkmale, «Freigabe erforderlich», Vertrag; nur Karte (WMS) oder Kauf (120'601 Liegenschaften) | frei, geodienste npl, CORS `*`; keine Ziffern (Stadt Luzern: Höhe im Zonennamen, «Wohnzone bis 14m») | `svc.geo.lu.ch/oereb`, 200, CORS `*`, mit Link auf das Reglement-PDF |

Baulinien und Gewässerraum sind nur in ZH nachgesehen (eigene Ebenen im WFS).
In SZ, ZG, LU und TG offen; vermutlich in den überlagernden Ebenen der npl.

### Recht

| Kanton | Gesetz | IVHB | Ziffer, Höhe, Abstand |
|---|---|---|---|
| ZH | PBG ZH (Fassung bis 28.2.2017 oder neu, je Gemeinde; siehe `smart-architekt.md`) | je Gemeinde: harmonisiert oder nicht | AZ/BMZ, Vollgeschosse; Ersatzabstand 3.5 m nach § 270 PBG |
| SZ | offen | offen | Masse nur im Baureglement |
| ZG | PBG, vermutlich BGS 721.11 (nicht abgefragt) | offen | Daten zeigen AZ (Wohnen), BMZ (Arbeit, Misch) |
| TG | PBG RB 700 (seit 1.1.2013), PBV RB 700.1, über rechtsbuch.tg.ch gelesen | übernommen; Gemeinden passen innert 5 (+5) Jahren an | BMZ, GFZ, ÜZ, Nutzungsziffer; AZ nur als Umrechnung (Anhang § 57); Höhe in m oder Vollgeschossen; Grenzabstand legt die Gemeinde fest, **kein kantonaler Mindestwert gefunden** (Volltext offen) |
| LU | PBG 1989 laut BZR Stadt Luzern (SRL-Nummer nicht abgefragt) | offen | Stadt Luzern begrenzt über die Höhe (Zonenname); Rest offen |

### Gemeinden

| Kanton | Zahl | eingelesen | Reglemente wo | lesbar |
|---|---|---|---|---|
| ZH | offen (nicht abgefragt) | 3: Kloten, Bülach, Maur; Stadt Zürich Q- und Kernzonen in Arbeit (`zuerich-q.ts` liegt noch nicht im Zweig) | Feld `dokument` jeder Zonenfläche → oerebdocs.zh.ch | Text-PDF (die drei eingelesenen) |
| SZ | offen | 1: Lachen | Feld `dokument` der npl, ÖREB-Auszug | offen |
| ZG | offen (11 nach Landeswissen, nicht belegt) | 0 | offen: ÖREB gesperrt, `dokument` leer; zugmap.ch und Gemeinden prüfen | offen |
| TG | offen | 0 | ÖREB-Auszug je Parzelle (nicht erreicht) | offen |
| LU | offen | 0 | ÖREB-Auszug, Muster `geo.lu.ch/doc/ZONPLANX_COL/ZONPLANX_COL_V3/<kürzel>_BZR.pdf` (belegt: Stadt Luzern) | Stadt Luzern: Text-PDF |

## (b) Architektur der Lösung

1. **Eine Datenschicht je Kanton, eine Schnittstelle.** `lage-daten.ts`
   (ZH) und `schwyz-daten.ts` (SZ) werden zu Umsetzungen von
   `KantonDaten { parzelle, nachbarn, bodenbedeckung, zone, baulinien,
   gewaesserraum, oereb }`. Die Studie fragt nur die Schnittstelle. ZG und TG
   nutzen geodienste `av_0` wie SZ; LU liefert ohne Vertrag nur Zone und
   ÖREB und sagt das. Jede Methode darf «nicht verfügbar» mit Grund melden,
   die Seite zeigt den Satz.
2. **Ein Rechtsmodul je Kanton.** Höhenbegriff, Attika, Ersatzabstand,
   welche Ziffer, Umrechnung (TG: AZ → GFZ), alte oder neue Fassung. Jede
   Regel mit Paragraph und Quelle. Gibt es keinen Ersatzwert (TG), rechnet
   die Studie kein Baufeld und sagt warum.
3. **Gemeindereglemente als Daten.** Je Gemeinde eine JSON-Datei
   (`public/reglemente/<kanton>/<bfs>.json`): Erlass, Stand, ÖREB-Dokument-ID,
   je Zone Ziffer, Geschosse, Höhen, Abstände, Boni, Arealüberbauung, jede
   Angabe mit Artikel und Seite, dazu `status` (`eingelesen`,
   `in_pruefung`, `nicht_eingelesen`), Leser und Gegenleser. `bzo.ts` liest
   diese Dateien; neue Gemeinden brauchen keinen Code.
4. **Ablauf zum Einlesen** (Werkzeug, nicht von Hand):
   - Laden: geltendes Reglement aus dem ÖREB-Auszug oder Feld `dokument`
     (nie die Gemeindeseite), Dokument-ID und Stand festhalten.
   - Lesen: erster Leser füllt die JSON mit Artikel und Seite.
   - Zweiter Leser: Angabe für Angabe gegen das PDF; erst dann `eingelesen`.
   - Tests: je Gemeinde zwei echte Parzellen (EGRID), Zone des Kantons gegen
     JSON, Zahlen von Hand gerechnet (wie `bzo.test.ts`, `gegenpruefung.test.ts`).
   - Wache: ein Lauf prüft monatlich, ob die Dokument-ID im ÖREB noch gilt;
     sonst zurück auf `in_pruefung` und rot.
   - Sichtbar: in der Studie und unter «Mehr» je Gemeinde der Status.
5. **Rückfall, wenn nicht eingelesen.** ZH: 3.5 m nach § 270 PBG, Hinweis
   «Baufeld eher zu gross» (wie heute). Wo der Kanton Masse liefert (ZH-Felder,
   ZG-AZ, LU-Höhe im Namen): als Rohdaten mit Vermerk «nicht gegengeprüft».
   Wo nichts ist (TG, SZ ohne Reglement): kein Baufeld, nur Lage, Zone,
   ÖREB und der Satz, was fehlt. Nie eine Zahl ohne Quelle.

## (c) Reihenfolge

| Paket | Inhalt | Aufwand | Von Julian |
|---|---|---|---|
| 1 | Schnittstelle `KantonDaten`, ZH und SZ umhängen, Reglement-JSON mit Status, Kloten, Bülach, Maur, Lachen übertragen, Abdeckung messen | 2–3 Tage | – |
| 2 | ZG: `av_0` anbinden, ÖREB über Vercel-Funktion testen, sonst PDF-Upload; AZ am Zonentyp als Rohdaten | 2 Tage | – |
| 3 | Einleseablauf als Werkzeug (Laden, Lesen, Gegenlesen, Tests, Wache) | 3 Tage | – |
| 4 | Gemeinden einlesen nach Prioritätsliste, je Gemeinde rund ½ Tag inkl. Gegenlesen | laufend | **Prioritätsliste der Gemeinden** (Leads, Akquisegebiet) |
| 5 | TG: kantonalen WFS und ÖREB über Vercel erreichen, Volltext PBG/PBV auf Mindestabstand prüfen | 2 Tage | – |
| 6 | LU: ohne Vermessung nur Zone und ÖREB | 1 Tag | **Kauf oder Vertrag Amtliche Vermessung Luzern** (Geodatenshop) – ohne das kein Baufeld in LU |

## (d) Messgrösse «Abdeckung»

`Abdeckung = Parzellen in Bauzonen von Gemeinden mit Status «eingelesen» /
alle Parzellen in Bauzonen`, je Kanton und gesamt. Gerechnet vom Ablauf
«Zählen» (nicht beim Öffnen), gelesen über `daten_stand`, im Cockpit als
Satz mit Zahl. Zweite Zahl daneben: Anteil mit Umriss (LU heute 0). Ein Test
wird rot, wenn eine Gemeinde `eingelesen` ohne Gegenleser oder ohne Testparzelle
führt.
