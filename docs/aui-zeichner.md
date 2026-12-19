# Wer zeichnet wie ein Architekturbüro? (Auitekt)

Stand 19. Dezember 2026. Julian: «wer zeichnet dann so? finde eine Lösung,
müssen echte Projekte sein». Nur Nachgesehenes steht als Fakt da; der Rest
ist als «nicht nachgesehen» bezeichnet.

Grenzen dieser Sitzung: GitHub-API gesperrt (Lizenzen, Aktivität der Repos
nicht nachgesehen), Websuche zeitweise ohne Guthaben, autodesk.com 403,
digitalblue.ch gesperrt.

## Vergleich

| Werkzeug | Was nachgesehen ist | Zeichnet | SIA 400 | Anbindung an Aurora | Kosten |
|---|---|---|---|---|---|
| IfcOpenShell `ifcopenshell.draw` (offen) | PyPI 0.9.0.post1, selbst ausprobiert: IFC-Haus 10 × 8 m → Grundriss-SVG 1:100 auf A3, geschnittene Wände schwarz | Grundriss, Schnitt, Ansicht aus dem Modell (Optionen `--auto-floorplan`, `--auto-section`, `--auto-elevation`, Türbögen, Raumnamen und -flächen) | nein; Stil über CSS | Python auf Runner oder Vercel-Python; Aurora schreibt IFC | frei (Lizenz auf PyPI leer, LGPL nicht nachgesehen) |
| Bonsai (früher BlenderBIM) | PyPI 1.6.0, docs.bonsaibim.org antwortet | laut Unterlagen Pläne mit Massen, Beschriftung, Plansätzen; nicht ausprobiert | nicht nachgesehen | Blender ohne Oberfläche auf dem Runner | frei |
| FreeCAD BIM/TechDraw | nur freecad.org antwortet | nicht ausprobiert | nicht nachgesehen | Python ohne Oberfläche (nicht geprüft) | frei |
| That Open, xeokit, Speckle | nur: Seiten antworten | Betrachter/Datenaustausch; Planblätter nicht nachgesehen | – | Browser | xeokit-Lizenz nicht nachgesehen |
| PlanFinder (NL) | Preisseite: Pro €192/Jahr, «Generate API» ab €99/Monat (5'000 Versuche) | KI-Wohnungsgrundrisse aus Umriss + Programm | nicht erwähnt | öffentliche API, Vercel-Funktion | ab €99/Mt. |
| Amenti (CH) | Startseite: Machbarkeit je Schweizer Parzelle, Volumen, Varianten, SIA 416, PDF-Bericht, CAD-Export | Grundrisse/Schnitte nicht erwähnt | nicht erwähnt | keine API erwähnt | Preis nicht nachgesehen (/preise 404) |
| Archilyse (CH, ETH) | archilyse.standfest.science: Pipeline AGPL, Datensätze Swiss Dwellings/MSD CC BY 4.0 | analysiert Grundrisse, erzeugt keine | – | Daten als Vergleich | frei mit Quellenangabe |
| Finch3D (SE) | Basic €79/Mt., Enterprise ab €14'500/Jahr | Layouts, Erschliessung | nicht erwähnt | keine öffentliche API erwähnt | s. links |
| TestFit (US) | ab $75/Mt., Site Solver ab $15'000/Jahr | Layouts, Parkierung (US-Logik) | nicht erwähnt | keine öffentliche API erwähnt | s. links |
| Snaptrude | Pro $50–60/Mt. mit PDF-Plansätzen, API nur Enterprise | Planblätter | nicht erwähnt | nur Enterprise | s. links |
| Maket | $0–100/Mt., API nur «Scale» | Grundrisse (Einfamilienhaus) | nein | nur Scale | s. links |
| Archistar (AU) | A$95–595/Mt., Daten nur Australien | – | – | für CH nicht nutzbar | – |
| Hypar, Autodesk Forma | Preise/API nicht lesbar (403 bzw. leer) | nicht nachgesehen | – | – | – |

Befund: Kein Anbieter wirbt mit Plangrafik nach SIA 400. Fertige Büropläne
per API für Schweizer Parzellen liefert nachweislich keiner.

## Im Versuch gefunden (IfcOpenShell 0.9.0)

* Mit Vorgaben Abbruch (`AttributeError: 'SwigPyObject' object has no
  attribute 'is_a'`); läuft mit `--no-cells`.
* Ein Geschoss ohne Elevation ergibt NaN-Ebenen und kein Bild.
* Keine Massketten, keine Beschriftung, kein Plankopf; Grundriss und
  Schnitte liegen als Gruppen (`ifc:name` «EG», «Section East West») auf
  einem Blatt.

## Empfehlung: IfcOpenShell schneidet, Aurora zeichnet nach SIA

Das Modell wird zur echten Quelle (IFC, offener Standard, jedes Büro kann es
öffnen), die Schnittgeometrie rechnet ein erprobtes offenes Werkzeug, die
Plangrafik nach Schweizer Norm bleibt bei Aurora, weil sie niemand liefert.

1. **Aurora schreibt IFC** (selbst bauen): Volumen und Grundriss aus
   `src/lib/architekt/` als IFC4 mit `ifcopenshell.api` auf dem Runner;
   Geschosse immer mit Elevation.
2. **Schneiden übernehmen**: `python -m ifcopenshell.draw --no-cells
   --auto-floorplan --auto-section --auto-elevation` auf dem Runner (nicht
   in der Datenbank), Ergebnis-SVG je Gruppe trennen.
3. **Plangrafik selbst**: SIA-400-Ebene in `src/components/architekt/`
   darüber (Strichstärken, Massketten, Koten, Nordpfeil, Plankopf) –
   die heutigen Regeln aus `docs/architekt-wissen.md` gelten weiter.
4. **Prüfen an echten Plänen**: Swiss Dwellings (CC BY 4.0) als Vergleich
   für Grundrisse; je Befund ein Test.
5. **Später, wenn nötig**: Bonsai mit Blender ohne Oberfläche für ganze
   Plansätze; PlanFinder-API (ab €99/Mt.) nur, wenn eigene Grundrisse nicht
   reichen – das entscheidet Julian.

Kosten: Werkzeuge frei; Rechenzeit auf dem Runner. Lizenz von IfcOpenShell
vor dem Einbau auf GitHub nachsehen (heute gesperrt).

## Noch offen

Lizenzen und Aktivität der Repos, Beispielbilder von Bonsai und FreeCAD,
Preise von Amenti, Hypar und Forma.
