# Smart-Architekt: die Volumenstudie in Aurora

Stand 18. Dezember 2026. Der Plan, was gebaut ist, was jede Zahl stützt und
was als Nächstes kommt. Auftrag von Julian vom 18. Dezember: für jede
Parzelle im Kanton Zürich eine Machbarkeitsstudie, «wie sie ein ganzes
Architektenteam macht», in Metern und aus Regeln gerechnet, jede Zahl mit
Herkunft.

Unter jeder Studie steht: «Volumenstudie, ersetzt kein Baugesuch.
Grundlagen: …»

In Aurora heisst das Werkzeug «Auitekt» (aus Aui und Architekt, Julian am
18. Dezember), nur dort: das gedruckte PDF heisst «Volumenstudie».

## Die vier Stufen

| Stufe | Was sie liefert | Stand |
|---|---|---|
| 1 Baurecht | je Zone jedes Mass der Hülle mit Erlass, Artikel und Seite | gebaut für Kloten, Bülach, Maur |
| 2 Volumen | Baufeld, Häuser, Geschosse als Körper, zwei Varianten, gemeinsames Projekt mit Nachbarn | gebaut |
| 3 Grundriss | Erschliessung, Wohnungsmix, Tiefgarage, Flächen nach SIA 416 | Grundlagen gelesen, nicht gebaut |
| 4 Darstellung | 3D in der Karte, IFC, glTF, PDF | Werkzeuge geprüft, Häuserverzeichnis repariert, sonst nicht gebaut |

Fertig ist eine Stufe erst, wenn Tests und Bau grün sind, sie auf der Seite
und auf dem iPhone geprüft ist, «Was ist live» und «Reiter prüfen» grün sind
und `CLAUDE.md` die neuen Regeln kennt.

## Datenfluss

```
Adresse oder Parzelle
   │
   ▼
Lage (Browser ← Kanton Zürich, WFS)            src/lib/architekt/lage-daten.ts, lage.ts
   Parzelle, Nachbarn, Bodenbedeckung, Baulinien, Gewässerraum,
   Wald- und Gewässerlinien, Festlegungen; Gelände ← Bund
   │
   ▼
Zone (Browser ← Zonenplan des Kantons)         src/lib/architekt/studie-daten.ts
   alle Zonenflächen an der Parzelle mit ihrem Anteil; gerechnet wird
   die Bauzone mit dem grössten Anteil, auf ihrem Teil der Fläche
   │
   ▼
Baurecht (rechnet nur)                         src/lib/architekt/baurecht.ts, src/lib/bzo.ts
   Bauordnung, wo gelesen; sonst Zonenplan und kantonales Recht
   │
   ▼
Baufeld (rechnet nur)                          src/lib/architekt/baufeld.ts, geometrie.ts
   Grundstück ohne Baulinienbereich, Strassenabstand, Grenzabstände,
   Gewässerraum, Wald
   │
   ▼
Volumen (rechnet nur)                          src/lib/architekt/volumen.ts
   Häuser als Rechtecke im Baufeld, Geschosse als Körper
   │
   ▼
Studie                                         src/lib/architekt/studie.ts
   Oberfläche `?studie=<EGRID oder E,N>`       src/components/architekt/
```

### Was im Browser läuft und was auf dem Runner

- **Im Browser: alles, was die Studie zeigt.** Der Kanton liefert die
  Geometrie direkt (`https://maps.zh.ch/wfs/OGDZHWFS`, Abruf von fremden
  Seiten erlaubt, in LV95 auf Millimeter). Ein Abruf der Lage sind 13
  Abfragen, 12 davon nebeneinander: gemessen 0.7 bis 2.7 Sekunden. Die
  Rechnung dauert 0.2 bis 1.5 Sekunden.
- **Die Datenbank wird für die Studie nicht gefragt.** Sie läuft auf der
  kleinsten Instanz; `machbarkeit_grundlage` (ein Abstand rundum, gerechnet
  in der Datenbank) braucht der Smart-Architekt nicht.
- **Auf dem Runner: nur das IFC** (Stufe 4), siehe unten.
- **In die Datenbank kommt vorerst nichts.** Eine Studie entsteht bei jedem
  Öffnen neu aus den amtlichen Daten des Tages. Soll sie gespeichert werden
  (an einer Kalkulation, für das IFC), dann als Ergebnis in einer Zeile:
  Polygone je Geschoss, Höhen, Zahlen. Keine Modelle in Spalten.

### Dienste (alle am 18. Dezember 2026 abgefragt)

| Was | Dienst und Ebene |
|---|---|
| Liegenschaften | Kanton, `ms:ogd-0404_arv_basis_avzh_liegenschaften_f` |
| Bodenbedeckung (Gebäude, Strasse, Trottoir, Gewässer, Wald) | `ms:ogd-0401_arv_basis_avzh_bodenbedeckung_f` |
| unterirdische Gebäude | `ms:ogd-0402_arv_basis_avzh_einzelobjekte_f` |
| Baulinien, kommunal und kantonal | `ms:ogd-0158_arv_basis_abstandslinie_baulinie_l` |
| Waldgrenzen, Wald- und Gewässerabstandslinien | `ms:ogd-0150…`, `ms:ogd-0152…`, `ms:ogd-0153…` |
| Gewässerraum | `ms:ogd-0185_arv_basis_gewaesserraum_f` |
| überlagernde Festlegungen, Quartierpläne | `ms:ogd-0155…_flaeche_f` (auch `_proj_f`), `ms:ogd-0021…` |
| Zonen | `ms:ogd-0156_arv_basis_np_gn_zonenflaeche_f` |
| Gelände an den Ecken | Bund, `api3.geo.admin.ch/rest/services/profile.json` mit `only_requested_points=true` |

Alles im Umkreis von 40 m kommt mit einem Filter `DWithin` um den Umriss.
Lange Umrisse gehen als POST (der Kanton lehnt Adressen ab 8'151 Zeichen
ab). Fällt eine Nebenabfrage aus, rechnet die Studie weiter und sagt in
einem Satz, was fehlt.

## Stufe 1: Baurecht

### Drei Quellen, in dieser Reihenfolge

1. **Bauordnung der Gemeinde** (`src/lib/bzo.ts`, Feld `huelle`): Abstände,
   Mehrlängenzuschlag, Gebäudelänge, mit Artikel und Seite. Nur was im
   rechtskräftigen Erlass gelesen ist. Welche Fassung gilt, sagt der
   ÖREB-Kataster, nicht die Webseite der Gemeinde.
2. **Zonenplan des Kantons**: Ziffern, Geschosse, Höhen.
3. **Kantonales Recht**, wo die Bauordnung schweigt, mit Paragraph.

Was nicht gelesen ist, heisst «nicht eingelesen»: dann rechnet die Studie
mit dem kantonalen Mindestabstand von 3.5 m (§ 270 PBG), ohne grossen
Grundabstand, Mehrlängenzuschlag und Gebäudelänge, und sagt, dass das
Baufeld damit eher zu gross ist.

### Alte oder neue Fassung des kantonalen Rechts

Der Kanton hat die Baubegriffe am 1. März 2017 harmonisiert. Bis eine
Gemeinde ihre Bauordnung angepasst hat, gelten für sie 32 Paragraphen des
PBG, 22 der ABV und 2 der BBV II in der Fassung bis 28. Februar 2017 weiter
(Übergangsbestimmung zur Änderung vom 14. September 2015; Frist seit dem
1. August 2026: 29. Februar 2028). Den Stand je Gemeinde führt der Kanton
im Dienst `wms.zh.ch/AreIVHBZH`.

| Gemeinde | Stand laut Kanton | gilt |
|---|---|---|
| Kloten | «harmonisierte Bauordnung nach IVHB vorgeprüft» | alte Fassung |
| Bülach | «Keine harmonisierte Bauordnung nach IVHB» | alte Fassung |
| Maur | «in Kraft», seit 11. Januar 2025 | neue Fassung |

Das ändert in der Studie: wie die Höhe heisst und gemessen wird (Gebäudehöhe
ab gewachsenem Boden oder Fassadenhöhe ab massgebendem Terrain), und wie
weit das Attikageschoss an den Traufseiten zurückspringt (alt: um seine
ganze Höhe, Dachprofil unter 45°; neu: um die halbe Höhe, § 275 Abs. 4 PBG).
Die Regel für Dach-, Attika- und Untergeschosse steht alt in § 255 Abs. 2,
neu in Abs. 3.

### Was aus dem kantonalen Recht gerechnet wird

| Thema | Regel | Fundstelle |
|---|---|---|
| Grenzabstand | Grundabstand, dann Mehrlänge, dann Mehrhöhe; rechtwinklig zur Fassade und radial über die Ecken | § 260 PBG, §§ 21 bis 26 ABV |
| Mindestabstand | 3.5 m; ab 12 m Höhe hinten und rückwärtig mehr, höchstens 16.5 m | § 270 PBG |
| Strasse ohne Baulinie | 6 m zu Strassen und Plätzen, 3.5 m zu Wegen | § 265 PBG |
| Verkehrsbaulinie | tritt an die Stelle des Strassenabstands | §§ 96 bis 100, 264 PBG |
| Gebäudeabstand | Summe der beiden Grenzabstände | § 271 PBG |
| Wald | Waldabstandslinie des Zonenplans; fehlt sie, 30 m als Annahme | §§ 66, 262 PBG |
| Gewässer | festgelegter Gewässerraum ist gesperrt | Art. 41c GSchV |
| Ausnützung | Fläche innerhalb der Aussenwand in den Vollgeschossen; Dach-, Attika- und Untergeschoss nur über der Fläche eines mittleren Vollgeschosses | § 255 PBG |
| Baumasse | ganzes Volumen über Boden, Dach inbegriffen | § 258 PBG |

Der ganze Wortlaut mit Seiten liegt nicht im Repository; gelesen sind PBG
(LS 700.1), ABV (700.2), BBV I und II in der geltenden Fassung samt den
Anhängen mit der alten.

### Die drei Bauordnungen

Jede ist ganz gelesen und von einem zweiten Leser Angabe für Angabe
gegengeprüft (Kloten 194, Bülach 162, Maur 77 Angaben; kein Zahlenfehler
bei Abständen, Längen und Höhen).

| | Kloten | Bülach | Maur |
|---|---|---|---|
| Dokument | 5484, 19 Seiten | 6576, 42 Seiten | 7860, 17 Seiten |
| sha256 des PDF | `24285e8b…3730107` | `47e51ba3…6fb9f63` | `6b891bfa…0240810` |
| Grundabstand | einer: 5 m (L2 4.5 m), Art. 19 lit. h | klein 4 oder 5 m, gross 8 oder 10 m, Ziff. 4.1.1, 5.1.1 | klein 4 oder 6 m, gross 8 oder 10 m, Art. 13, 15 |
| grosser gilt | – | vor der längeren, am meisten nach Süden gerichteten Seite (Ziff. 11.2) | Hauptwohnseite im Sektor Südost bis Südwest (Art. 29) |
| Mehrlänge | ein Drittel über 12 m (WG3 bis WG5: 14 m), Grenzabstand höchstens 10 m (L2 9 m), Art. 54 | ein Viertel über 25 m, höchstens 5 m, erst ab 10.5 m Höhe (über 13.5 m: ab 20 m), Ziff. 11.1 | ein Drittel über 18 m, höchstens 6 m, Art. 32 |
| an der Strasse | 3.5 m bis 14 m Bautiefe in W3 bis W5, WG3 bis WG5, Art. 56 | – | 6 m zu Strassen, 3.5 m zu Wegen und Plätzen, Art. 28 |
| Gebäudelänge | kein Höchstmass | 20 bis 60 m | 25 bis 45 m |
| Nichtbauzone | 3.5 m ab Zonengrenze, Art. 57 | 3.5 m, Ziff. 11.12 | nicht geregelt |
| unterirdisch | nicht geregelt | 2.5 m zur Strasse, Ziff. 11.10 | 1 m zur Grenze, 2 m zur Strasse, Art. 31, 28 |
| Abstellplätze | Parkplatzreglement, nicht eingelesen | nicht ausgewertet | 1 je 80 m², mindestens 1 je Wohnung, Art. 41 |

## Stufe 2: Volumen

### Baufeld

Jede Strecke der Grenze bekommt ihren eigenen Abstand. Ob sie an einer
Strasse liegt, sagt die Bodenbedeckung einen halben Meter davor: die
Liegenschaft selbst trägt keine Art. Je Nachbarparzelle entscheidet die
Mehrheit ihrer Länge: eine Strassenparzelle ist als Ganzes Strasse, auch wo
vor der Grenze Rabatte liegt (sonst zerfiel die Front in Strasse und
Nachbar im Wechsel). Fehlt die Bodenbedeckung, rechnet die Studie kein
Haus. Der Abstand ist ein Streifen mit runden
Enden um die Strecke (die kürzeste Entfernung); das Baufeld ist das
Grundstück ohne diese Streifen. Ein Versatz der Kanten nach innen wäre an
einspringenden Ecken falsch.

Eine Verkehrsbaulinie gilt für eine Strassenstrecke, wenn sie neben ihr
herläuft (höchstens 60° dazu) und auf dem Grundstück oder davor im
Strassenraum liegt. Wo sie endet, gelten wieder die 6 m zur Strasse; die
Baulinie der Hauptstrasse gilt nicht für die Querstrasse. Linien, die an
der Strassenecke aneinanderstossen, werden zu einer, damit das Eckstück
vor beiden gesperrt ist. Die Baulinie der anderen
Strassenseite läuft auch nebenher und gilt nicht: am 18. Dezember sperrte
sie an der Dietlikerstrasse 50 drei Viertel der Parzelle, bis das Bild es
zeigte. Die Strassenseite einer Baulinie wird an der Bodenbedeckung
gemessen; die Angabe «Wirkseite» des Kantons nennt dieselbe Seite (an 18
von 18 messbaren Linien).

Abgezogen wird der Reihe nach, mit Nachweis in m²: vor der Baulinie,
Strassenabstand, Gewässerraum, Wald und Gewässer, Wald- und
Gewässerabstandslinie, Grenzabstand.

- Ist kein Gewässerraum festgelegt, geht der Uferstreifen der
  Übergangsbestimmungen zur Gewässerschutzverordnung ab (8 m plus Breite der
  Gerinnesohle, über 12 m Breite 20 m), als Annahme: die Breite ist aus der
  Bodenbedeckung geschätzt.
- Auf welcher Seite einer Wald- oder Gewässerabstandslinie nicht gebaut
  wird, misst die Studie am Abstand zum Wald oder Gewässer; gesperrt ist nur
  der Raum bis dorthin (die Linie des anderen Ufers reicht nicht über den
  Bach).
- Über 12 m Höhe wächst der kantonale Mindestabstand rückwärtig immer,
  seitlich erst hinter 20 m ab der Bauflucht (§ 270 Abs. 2 PBG).
- Der Umriss wird für die Rechnung auf 2 cm ausgedünnt (der Kanton liefert
  Bögen als Sehnen von rund einem Meter), und der Schnitt wird je Satz von
  Abständen einmal gerechnet: grosse Fälle brauchen 3 statt 20 Sekunden.

### Häuser setzen

Gesetzt werden Rechtecke, längs oder quer zu den Grundstücksgrenzen. Für
jede Richtung, Länge und Tiefe wird das Baufeld neu gerechnet (längere
Fassaden brauchen wegen des Mehrlängenzuschlags mehr Abstand) und das
grösste Rechteck darin gesucht. Reicht ein Haus für die Ziffer nicht, wird
sie auch auf zwei und drei Häuser verteilt versucht, im Abstand der Summe
beider Grenzabstände (vor einer Hauptwohnseite mit dem grossen
Grundabstand, über 12 m Höhe mit der Mehrhöhe).

Über die Ziffer hinaus wird nie gebaut: braucht schon das kleinste Haus
(rund 10 × 9 m) mit allen Geschossen mehr, als die Ziffer hergibt, baut die
Studie ein Geschoss weniger und sagt es. Erreicht sie die Ziffer nicht,
heisst der Satz «mehr bringt die Studie mit (höchstens drei) rechteckigen
Häusern zwischen den Abständen nicht unter», nicht «mehr hat keinen
Platz»: ein Entwurf findet mehr. Bei mehreren Häusern zeigt die Studie das
Baufeld mit den Grundabständen, in dem alle liegen.

| Variante | Tiefe der Häuser | Geschosse |
|---|---|---|
| realistisch | bis 15 m (Modell des Kantons: 12 m, Spanne 10 bis 15 m) | Vollgeschosse, Attika |
| maximal | bis 22 m | dazu ein Untergeschoss mit Wohnräumen, wo die Zone eines zulässt |

Ein gemeinsames Projekt mit Nachbarn ist dieselbe Rechnung auf dem
zusammengelegten Grundstück.

### Annahmen (jede steht in der Studie als Annahme)

| Annahme | Wert | Quelle |
|---|---|---|
| Geschosshöhe | 3.0 m | Modell des Kantons: Wohnen 2.70 bis 3.30 m |
| Aussenwand | 0.4 m | Modell des Kantons, Kap. 6.3 |
| Hauptnutzfläche | 77 % der Fläche innerhalb der Aussenwand | Julian, wie in CALC; die vier Studienaufträge nennen 74 bis 77 % der Geschossfläche |
| Hauptwohnseite | die Längsseite, die mehr nach Süden schaut | Annahme zur Regel der Bauordnung |
| Vollgeschosse, wo die Bauordnung keine Zahl nennt | so viele in die Höhe passen | Annahme (Bülach) |

Quelle: «Modell zur Berechnung der maximal zulässigen Geschossfläche»,
Amt für Raumentwicklung des Kantons Zürich, 22. Dezember 2021. Es prüft
selbst keine Abstände, Längen oder Baulinien.

Julians Praxisformel rechnet CALC weiter. Die Studie ersetzt sie nicht; sie
zeigt daneben, was zwischen den Abständen Platz hat.

## Prüffälle

Lage vom 18. Dezember 2026, als Testdateien in
`src/lib/architekt/__tests__/faelle/` (nur amtliche Geometrie, keine Namen).
Das Baufeld ist das des gesetzten Hauses (mit seinem Mehrlängenzuschlag);
die letzte Zahl je Variante ist die Hauptnutzfläche.

| Fall | Grundstück | Baufeld | realistisch | maximal | Vergleich |
|---|---|---|---|---|---|
| Neubrunnenstrasse 15, Kloten, W4 | 1'888 m² | 857 m² | ein Haus 37.4 × 15 m, 4 Vollgeschosse und Attika, Ausnützung ausgeschöpft, 1'830 m² Hauptnutzfläche | 2'230 m² | Tim 2'100 m²; Formel 1'695 m² |
| Dietlikerstrasse 50, Kloten, W4 | 834 m² | 312 m² | 13.1 × 9.2 m, 45 % der Ausnützung, 316 m² | 395 m² | allein zu klein |
| Dietlikerstrasse 52, Kloten, W4 | 739 m² | 285 m² | 12.6 × 10.5 m, 57 %, 389 m² | 478 m² | allein zu klein |
| Dietlikerstrasse 50 und 52 zusammen | 1'573 m² | 613 m² | 24 × 15 m, 76 %, 1'161 m² | 23.8 × 17.8 m, 90 %, 1'700 m² | vier Studienaufträge: 1'895 bis 2'058 m², 107 bis 110 % |
| Alte Winterthurerstrasse 5, Bülach, WG 3.0A | 538 m² | 123 m² | 10.9 × 9.6 m, 3 Geschosse, 58 % der Baumasse, 205 m² | wie realistisch | Baumasse ohne Vollgeschosse |
| Kehlhofstrasse 22, Maur, WG2/45 | 1'127 m² | 451 m² | 18.6 × 14.9 m, 2 Vollgeschosse und Attika, Ausnützung ausgeschöpft, 537 m² | 740 m² | neue Fassung, Gewässerraum 5 m² |

Die amtlichen Flächen weichen von den im Auftrag genannten um 1 m² ab:
Dietlikerstrasse 50 hat 834 m² (genannt 833), Neubrunnenstrasse 15 hat
1'888 m² (genannt 1'889).

### Wo die Studie heute zu wenig findet

An der Dietlikerstrasse 50 und 52 erreichen die vier Studienaufträge die
volle Ausnützung; die Studie findet realistisch 76 % und im Höchstfall
90 %. Gründe, soweit gesehen:

- Sie setzt Rechtecke. Architekten gliedern den Baukörper (Mehrlänge wird
  je Fassadenteil gerechnet, § 24 ABV) und folgen der gebogenen Baulinie.
- Der Mehrlängenzuschlag ist radial gerechnet und für jede Grenze, der die
  Fassade zugewandt ist; er fällt über die Gebäudeecken aber ausser Ansatz
  (§ 23 Abs. 2 ABV). Das Baufeld ist damit auf der sicheren Seite.
- Die Studienaufträge haben zwei Untergeschosse; das Gelände fällt dort um
  5 m.

Der Test `volumen.test.ts` hält diese Zahlen fest, damit eine bessere Suche
messbar wird.

### Gegenprüfung vom 18. Dezember 2026

Vier Leser haben die Rechnung in vier Richtungen angegriffen (Recht,
Geometrie, Volumen, Abruf), jeden Befund an einem erfundenen oder echten
Grundstück nachgestellt und erst dann gezählt. Rund vierzig Befunde, unter
anderem: die Baulinie wurde entlang der ganzen Strassenfront vererbt; die
Waldabstandslinie (30 m vor dem Wald) wurde nie eingerechnet; das kleinste
Haus wurde über die Ziffer hinaus gebaut (110 bis 126 %); zwischen zwei
Häusern fehlte der grosse Grundabstand; die Zone wurde an einem Punkt
gelesen (Maur, Parzelle 2982: ganz Kernzone, gelesen «Zone für öffentliche
Bauten»). Je Fehler steht ein Test in `gegenpruefung.test.ts`, mit Zahlen,
die von Hand nachgerechnet sind.

Offen geblieben und in der Studie nicht gerechnet:

- Baulinien in Revision (Ebene `…baulinie_proj_l`, 152 Linien im Kanton,
  82 neue und 70 Aufhebungen) nennt die Studie, wenn eine im Umkreis
  liegt; gerechnet wird mit den geltenden.
- Eingedolte Gewässer (Einzelobjekte) werden nicht genannt.
- Liegt die Parzelle in mehreren Zonen, ist das Baufeld an der Zonengrenze
  nicht geschnitten; die Zone dazugenommener Nachbarn ist nicht geprüft.
- Unter einer Gesamthöhe baut die Studie kein Attika, statt ein
  Vollgeschoss weniger und ein Attika zu versuchen.

## Stufe 3: Grundriss (nicht gebaut)

Gelesen und bereit:

- **SIA 416** aus freien Quellen: Geschossfläche, Nutzfläche, Verkehrsfläche,
  Konstruktionsfläche. Hauptnutzfläche zu Geschossfläche über Boden: rund
  0.75, Spanne 0.70 bis 0.80 (Wüest Partner 2024); Gegenprobe für jeden
  Grundriss.
- **Wohnungsgrössen je Gemeinde und Zimmerzahl** aus dem Gebäuderegister
  (Neubauten ab 2010, Median): Kloten 2 Zimmer 63, 3 Zimmer 90, 4 Zimmer
  112, 5 Zimmer 141 m²; Bülach 63, 92, 117, 132; Maur 66, 94, 120, 153. Das
  Register zählt keine halben Zimmer. Für alle 160 Gemeinden rechenbar,
  noch nicht als Datei im Repository.
- **Abstellplätze**: Wegleitung der Baudirektion (Oktober 1997): 1 Platz je
  80 m² oder je Wohnung, Besucher 10 %, Reduktion nach ÖV-Güteklasse A bis D
  auf 40, 55, 70, 85 %. Güteklasse beim Bund abfragbar (Kloten B, Bülach B,
  Maur C an den Prüfpunkten). Tiefgarage: 26 bis 30 m² je Platz mit
  Erschliessung und Rampe (BWO/Metron 2019). Zuerst gilt die Regel der
  Gemeinde: Maur ist gelesen, Kloten hat ein eigenes Reglement.
- **Hindernisfrei, Lift, Raumhöhe, Belichtung**: §§ 239 a ff., 301 bis 305
  PBG, § 40 BBV I.

## Stufe 4: Darstellung (nicht gebaut, Werkzeuge geprüft)

- **Karte und PDF entstehen im Browser aus den Daten der Studie**, ohne
  Ablage und ohne Runner. Cesium zeichnet die Geschosse als Körper mit
  festen Höhen über Meer (im Modell des Bundes ohne Umrechnung). Umriss und
  Volumen müssen durch dieselbe Umrechnung: die Näherung in
  `koordinaten.ts` liegt in Zürich 0.3 bis 0.5 m neben der des Bundes.
- **IFC mit IfcOpenShell in Python** (0.9.0, LGPL-3.0-or-later; es wird nur
  ausgeführt, nicht weitergegeben). Geprüft: gültiges IFC4 mit
  Georeferenz in LV95 in 0.6 Sekunden, 37 kB; GLB mit dem eingebauten
  Serializer in 0.06 Sekunden. IfcConvert, Blender und Bonsai braucht es
  dafür nicht.
- **Wo der Lauf läuft: zuerst als Vercel-Funktion in Python prüfen.** Die
  Grenze für Python ist dort 500 MB, gemessen sind 264 MB. Dann käme das IFC
  in rund einer Sekunde, ohne Schlüssel für GitHub, ohne Ablage. Geht das
  nicht: Runner von GitHub, ausgelöst über eine Funktion bei Vercel mit
  `workflow_dispatch` (20 bis 60 Sekunden, gemessen an «CALC anlegen»),
  Ablage in einem privaten Bucket von Supabase Storage. Nicht per Push
  auslösen, nicht als Artefakt ablegen: das Repository ist öffentlich.
- **Ein GLB in Cesium** braucht `forwardAxis: Axis.X` und die
  Meridiankonvergenz (0.80°), sonst steht das Haus quer oder 15 cm bis 1.4 m
  daneben.
- **Bilder im PDF** nur aus Daten des Bundes («© swisstopo») und des
  Kantons; die Fotokacheln von Google dürfen nicht in ein PDF.

### Das Häuserverzeichnis

Die Nachbarhäuser kommen aus swissBUILDINGS3D. Der Ablauf «3D-Gebäude» war
seit dem 30. November rot: der Bund hat auf die Fassung 20261116 mit zwei
Unterverzeichnissen umgestellt. Das Werkzeug ist angepasst, das Zürcher
Verzeichnis neu gebaut (66'707 Hauskacheln). Im Prüfbrowser mit Cesium
gemessen: in Kloten tragen jetzt 606 von 638 Gebäudeteilen eine
Gebäudenummer und 621 eine Höhe (vorher keine).

## Lizenzen und Nutzungsbedingungen

| Was | Lizenz | Folge |
|---|---|---|
| polygon-clipping 0.15.7 | MIT | im Programmteil der Studie |
| IfcOpenShell | LGPL-3.0-or-later | nur ausführen; das eigene Skript bleibt eigen |
| web-ifc | MPL-2.0 | nur Ausweichweg; bräuchte einen Hinweis im Browser |
| CesiumJS | Apache-2.0 | schon ausgeliefert |
| swisstopo (Gelände, Häuser, Luftbild) | offene Daten seit 1. März 2021 | Quellenangabe «© swisstopo» ist Pflicht |
| Kanton Zürich (WFS «OGD ZH») | `Fees: none`, `AccessConstraints: none` | Quelle nennen |
| Google Photorealistic 3D Tiles | eigene Körper darüber erlaubt | kein Bild davon ins PDF |

## Was als Nächstes kommt

1. Die Studie in der 3D-Karte zeigen (Stufe 4, erster Teil) und ein eigenes
   PDF statt des Drucks.
2. Die Suche verbessern, gemessen an der Dietlikerstrasse: gegliederte
   Baukörper, Mehrlänge nur rechtwinklig zur Fassade.
3. Stufe 3: Erschliessung, Wohnungsmix, Tiefgarage; die Flächen gehen als
   Projektzahlen an CALC (`hand.projektHnf`), ohne Julians Formel zu ändern.
4. Gemeinde um Gemeinde die Abstände einlesen. Dafür braucht es
   Aurora-Wissen (`public/gemeinde-wissen-zh.json` mit den Dokumenten aller
   160 Gemeinden): am 18. Dezember lag es in keinem Zweig auf GitHub.
5. IFC: zuerst die Vercel-Funktion prüfen.

## Nicht nachgesehen

- Rechtsprechung zur Abgrenzung von Strasse und Weg (§ 265 PBG) und zum
  Attika im alten Recht; die Sicherheitszonen des Flughafens in Kloten;
  Parkplatzreglemente von Kloten und Bülach; SIA 500, VSS-Normen.
- Ob der Dienst des Kantons einem Runner von GitHub antwortet (am
  15. November nicht).
- Wald, Wald- und Gewässerabstandslinien kommen in keinem der fünf
  Prüffälle vor: dieser Teil ist nur an erfundenen Grundstücken geprüft.
- Abstand zur Grenze einer Nichtbauzone: die Zonengrenzen der Nachbarn
  holt die Studie noch nicht; sie sagt es.

## Stufe 3: Bauprojekt (gebaut am 18. Dezember 2026)

Code in `src/lib/architekt/projekt/` (katalog, kern, raeume, belegung, regeln,
garage, gltf, index mit `bauprojekt()`), Oberfläche `Bauprojekt.tsx`,
`Grundriss.tsx`, `planset.ts`; gerechnet im Worker (`plan.ts`). Je Haus der
gewählten Variante: Treppenhaus mit Lift ab fünf Wohnungen (5.40 × 5.26 m, sonst 2.60 m ohne Lift; 18 Steigungen zu
16.7/29 cm), Zweispänner oder Einspänner, Breiten im Raster 0.30 m per
dynamischer Programmierung, Wohnungen durchgesteckt (mit oder ohne Korridor)
oder im Attika einbündig. Harte Regeln (PBG §§ 301–303, BBV I § 36, Bad
2.50 × 1.80, Korridor 1.20, VKF 35 m) verwerfen einen Plan; dann ein Zimmer
weniger, sonst bleibt der Streifen «nicht geplant» und es steht da, warum.

Gemessen (realistisch, HNF des Projekts gegen die Annahme 77 % der Studie):
Neubrunnenstrasse 15: 20 Wohnungen, 1'617 m² (Studie 1'830); Dietlikerstrasse 50:
4 / 243; 52: 5 / 285; Bülach: 3 / 115; Maur: 6 / 488. HALO (50 + 52): 10
Wohnungen, 1'050 m² realistisch, 1'631 m² maximal: unter 1'895 bis 2'058 m²,
weil die Studie nur ein Rechteck von 24 × 15 m setzt. HNF je Geschossfläche
37 bis 67 %, unter dem Ziel 72 bis 80 %: Loggien liegen im Haus, kleine Häuser
tragen das Treppenhaus allein.

Offen: Treppenhaus im Attika reicht nach altem Recht über den Rücksprung
(als Befund gesagt); keine Dreispänner, Laubengänge, Winkelhäuser; 3D nur als
.glb zum Herunterladen, nicht in Cesium; Tiefgarage nur als Zahl.

### Jury vom 18. Dezember 2026 und was daraus gilt

Ein Architekt hat die Pläne der Neubrunnenstrasse 15 und von Bülach
gegengelesen (elf Befunde). Jeder wurde nachgemessen; behoben ist, was
stimmte, je mit Test in `projekt.test.ts` («Jury vom 18. Dezember»):

  * Lift erst ab fünf Wohnungen im Haus (§ 239b PBG; § 239a ab neun).
    Darunter ein Treppenhaus ohne Lift, 2.60 m breit (zwei Läufe und Auge).
    Bülach: HNF/innen 0.43 → 0.74, HNF 115 → 197 m²; Dietlikerstrasse 50
    243 → 317 m². Das Projekt plant jedes Haus erst ohne Lift und nimmt den
    Lift, sobald es fünf Wohnungen oder mehr hat.
  * Bad und Reduit nicht an der Fassade: im Muster ohne Korridor liegt das
    Bad innen am Wohnen (2.50 m tief), was an der Fassade bleibt, ist
    Nische des Zimmers; ein Reduit höchstens 1.60 m breit, der Rest gehört
    dem Wohnen. Wohnen/Essen/Küche mehr als 15 % unter der Annahme ist
    jetzt hart (der Plan gilt nicht), darüber weich.
  * Zimmer nicht über 4.60 m (+0.30) breit: der Rest wird Ankleide am
    Korridor (innen, 1.60 m tief) oder Teil des Wohnens. Das Zimmer vor dem
    Treppenhaus höchstens rund 16 m² (vorher 24.8 m² neben 12.2 m²); weich
    «grösstes Zimmer ≤ 1.6 × kleinstes».
  * Loggia an der Wohnungstrennwand, nie mitten im Wohnen.
  * Ab 4.5 Zimmern Bad und Dusche/WC, wo die Nasszeile es nicht fasst ein
    WC von 1.20 m (Annahme), sonst ein WC in der Ecke an Treppenhaus und
    Trennwand. Innen liegende Nasszellen stehen als «mechanisch entlüftet
    (Annahme)» da.
  * § 301 nach Fensterfläche: ein Raum gilt als nördlich, wenn mehr als die
    Hälfte seines Glases nach Nordost bis Nordwest geht (Glas der Loggia
    zählt zur Wohnseite). Ein Wohnraum mit Sonnenseite bekommt nach Norden
    nur ein Seitenfenster von 1.00 m. Weich dazu: Wohnen/Essen/Küche nicht
    nur nach Norden.
  * Küche in jeder Wohnung gezeichnet, auch die Kochnische im Attika, an der
    Wand zum Bad.
  * Darstellung: tragende Wände (Achsen, Treppenhaus) schwarz, leichte grau;
    Achsen nummeriert; Treppe beschriftet (18 × 16.7/29); Kote des Bodens
    (±0.00 = m ü. M. im Erdgeschoss) und Geschosshöhe.

Nachgemessen und nicht so: die Wohnungstrennwände springen nicht, jedes
Geschoss hat dieselbe Belegung (Test «tragende Wände übereinander»); die
Zimmertüren schlagen schon ins Zimmer, nicht in den Korridor.

Nicht behoben, und warum:

  * Nasszellen im Attika liegen nicht über denen darunter: das Attika ist
    einbündig, das Regelgeschoss durchgesteckt. Steht als weicher Befund
    «Nasszelle über Nasszelle oder an der Steigzone» da; in den
    Regelgeschossen hält es (Test).
  * Hauseingang, Velo- und Kinderwagenraum, Briefkästen: der Kern hat im
    Erdgeschoss keinen Zugang von aussen; die Zwischenpodeste liegen an der
    Rückfassade auf halber Höhe. Steht als roter weicher Befund da. Braucht
    ein eigenes Erdgeschoss des Kerns.
  * Schlafzimmer der 4.5 Zimmer nur über den Korridor: das Zimmer vor dem
    Treppenhaus ist vom Wohnen aus erschlossen.
  * Küche höchstens 5 m vom Fenster: im Korridor-Muster liegt die Küche
    innen hinter dem Wohnen (wie in tiefen Zürcher Grundrissen üblich).
  * Loggien vor der Fassade, Schnittlinie A–A im Grundriss, Masskette der
    Öffnungen, Kern über Dach im Schnitt, Wendeflächen vor jeder Tür.

Gemessen am 19. Dezember (realistisch): Neubrunnenstrasse 15 20 Wohnungen,
1'579 m² HNF, HNF/innen 0.65; Dietlikerstrasse 50 4 / 317 (0.77); 52 5 / 298
(0.57); Bülach 3 / 197 (0.74); Maur 6 / 479 (0.69). Gesunken sind Neubrunnen
(−38 m²) und Maur (−9 m²): Ankleiden und WC sind Nebennutzfläche.

## Stufe 3 vollständig: Vorprojekt für Architekt und Statiker (Plan, nicht gebaut)

Julian, 18. Dezember: am Schluss sollen nur noch Architekt und Statiker
drüberschauen. Heute liefert `bauprojekt()` (`projekt/index.ts`) je Haus
Regelgeschosse mit Kern (`kern.ts`), Wohnungen (`raeume.ts`, `belegung.ts`),
weiche und harte Befunde (`regeln.ts`), eine Tiefgarage als Zahl (`garage.ts`,
Feld 2.50 × 5.00, Gasse 6.50, Rampe 15 %) und ein .glb (`gltf.ts`). Es fehlen
Erdgeschoss, Untergeschoss, Prüfungen ausserhalb der Wohnung, Ansichten,
Formfindung und die Übergabe an den Statiker. Regeln: `docs/architekt-wissen.md`
(Abschnitt «Nachtrag 18. Dezember 2026»), Werkzeuge:
`docs/architekt-werkzeuge.md`. Jeder Schritt ein Push, je Schritt Bild
ansehen (hell, dunkel, 390 px), bevor man der Zahl glaubt.

### (a) Erdgeschoss, Untergeschoss, Tiefgarage, Lastabtragung

Dateien: neu `projekt/erdgeschoss.ts`, `projekt/untergeschoss.ts`; `kern.ts`
(Zugang von aussen), `garage.ts` (Geometrie statt Zahl), `typen.ts`
(Geschossart `eg`, `ug`; Typ `Wand {achse, dicke, tragend}`), `Grundriss.tsx`,
`planset.ts`.

  1. EG des Kerns: Hauseingang an der Strassenseite (Lage aus `lage.ts`),
     Vorplatz 1.40 × 1.70, 0.60 m neben dem Flügel, Briefkästen 0.70 m von
     der Ecke, Velo- und Kinderwagenraum daneben, Kehricht nahe der Ausfahrt.
     Regeln: WHA Kap. 1; BZO Kloten Art. 63/64, Maur Art. 46; PWG S. 35.
  2. UG: Kellerabteile 8 / 5 m² je Wohnung (BBV I § 39) an Gängen 1.20 m,
     ein Viertel hindernisfrei; Technikraum (Wärmepumpe, § 47 c BBV I);
     Waschküche ≥ 9 m², 1 Gerät je 6 Wohnungen; Schutzraum ab 38 Zimmern
     der ganzen Überbauung (Art. 70 ZSV), sonst Ersatzbeitrag als Annahme;
     UG-Bauteile R/EI 60 (VKF 15-15).
  3. Tiefgarage nach VSS 40 291: Felder, Gasse, Wandabstand 1.20, Stützen
     im Raster ≤ 6.5 m ausserhalb der Felder, Rampe 15/18 % mit flachen
     ersten 5 m (VErV Anhang 2), Vorplatz 5.5 m (§ 266 PBG), rollstuhlgerecht
     ceil(Wohnungen/25) Felder 3.50 m am Lift; Brandabschnitt, Schleuse ab
     1'200 m², Entrauchung ab 600 m² als Posten.
  4. Schächte und tragende Wände übereinander, auch im Attika und im UG
     (PWG S. 6/43).

Test: `projekt.test.ts` «Erdgeschoss» (Eingang hat Aussentür, Vorplatz passt),
«Untergeschoss» (Abteile je Wohnung, Summe ≤ UG-Fläche), «Garage» (kein Feld
schneidet eine Stütze, Rampe in den ersten 5 m ≤ 8 %), «übereinander» (jede
tragende Wand und jeder Schacht hat in jedem Geschoss darunter eine Auflage
oder einen gezeichneten Unterzug). Fertig, wenn der rote Befund «kein
Hauseingang» aus der Neubrunnenstrasse 15 verschwunden ist und das Planset
EG und UG zeigt.

### (b) Prüfungen: Brandschutz, hindernisfrei, Parkplätze, Spielfläche

Dateien: neu `projekt/pruefen/brandschutz.ts`, `hindernisfrei.ts`,
`parkieren.ts`, `freiraum.ts`; Ausgabe als `Befund` wie in `regeln.ts`;
Gemeindezahlen in `bzo.ts` neben `huelle` (nur Gelesenes: Maur Art. 41/42/44,
Kloten Art. 24/48, Bülach 12.5; sonst «nicht eingelesen»).

  * Brandschutz: Höhenklasse aus Gesamthöhe (VKF 10-15), Feuerwiderstand je
    Klasse in die Legende, Abstand zu Nachbarhäusern 4/5/6 bzw. 5/7.5/10 m
    gegen Bodenbedeckung, Fluchtweg 35 m, Rauchabzug 0.5 m², Feuerwehr
    (Schlauch 80/60 m, Stellfläche ab 11 m).
  * Hindernisfrei: Weg Strasse–Eingang ≤ 6 % aus dem Gelände, sonst Rampe;
    Bad 2.50 × 1.80, Zimmer 14 m² mit 3 × 4, Loggia 1.40 × 1.70.
  * Parkplätze: Pflichtzahl je Gemeinde; Fehlbetrag als «Ersatzabgabe nötig»;
    Zufahrtsart nach Wohnungen (VErV § 10), Sichtdreiecke (Anhang 3).
  * Spielfläche: Freifläche gegen die Regel der Gemeinde.

Test: je Datei ein Test mit Zahlen von Hand gerechnet (z. B. Maur 6
Wohnungen, 480 m² GNF → 6 + 2 = 8 Plätze, in Güteklasse B 6.4 → 6).
Fertig, wenn die Studie eine Tafel «Prüfungen» mit Ampel je Gebiet und
Artikel zeigt und die vier Prüffälle grün oder mit begründetem Befund sind.

### (c) Fassaden, Ansichten, 3D mit Fenstern auf dem Gelände

Dateien: neu `projekt/fassade.ts` (Ansicht je Seite aus `Raum.fenster`,
Brüstung ≥ 1.00 m, Geländer 1.00 bzw. 1.10 m über 12 m, Storenkasten,
Brandriegel bei Holz über 11 m), `src/components/architekt/Ansicht.tsx`;
`gltf.ts` mit Öffnungen (manifold-3d oder Rechteckzerlegung der Wand) und
earcut; Anschluss an die 3D-Karte über `src/lib/karte3d-*` mit Koten aus
`gelaendeBei`.

Test: `ausgabe.test.ts` «Fenster im Modell» (Fensterfläche im glTF = Summe
aus dem Grundriss), «Ansicht» (jede Öffnung liegt in einer Wand, keine über
der zulässigen Höhe). Fertig, wenn vier Ansichten im Planset stehen und das
Haus in der 3D-Karte auf dem Gelände zwischen den Nachbarn steht, auch nach
«Zurück» ohne Fehler.

### (d) Formfindung: Winkel, Zeilen, Hof, viele Varianten

Dateien: `volumen.ts` (heute Rechtecke) um Formen `winkel`, `zeile`,
`hof` erweitern; neu `architekt/formen.ts` und `architekt/bewertung.ts`;
Offset mit runden Ecken (clipper2) als Gegenprobe zu `baufeld.ts`.

  * Tiefe, Länge, Drehung, Geschosse rastern; harte Grenzen: Baufeld,
    Ziffer nie überschreiten, Gebäudetiefe mit Laube < 16 m.
  * Bewertung: HNF, Besonnung je Wohnung (SunCalc), Schatten auf Nachbarn,
    Kompaktheit (Hülle/Volumen), Parkplätze und Freifläche aus (b).
  * Die besten drei mit Kennzahlen; Winkelhaus braucht einen Eckkern
    (zwei Kerne oder Dreispänner in der Ecke, PWG S. 35).

Stand 19. Dezember (Jury zu c50fbe6, Lachen 151), gebaut in `volumen.ts`
und `bewertung.ts`. Annahmen der Studie, nicht geprüft, Julian oder Tim
entscheiden:

  * Eine Richtung je Parzelle: die Zone, die zuerst rechnet, gibt sie vor;
    eine weitere Zone dreht nur frei, wenn die Ordnung dort mehr als 5 %
    ihrer Ziffer kostet (dann als Satz mit m²).
  * Kleine Häuser in Reihen nur in zwei Mustern: gemeinsame Querfluchten
    oder ein Versatz um genau einen halben Abstand. Was bis 3 % der Ziffer
    weniger bringt, gilt als gleich; dann zählen Blick zum Wasser und der
    gemessene Park. Frei drehen: ab 2 % Gewinn, bei Villen ab 5 %.
  * Freiraum einer Anlage: das grösste Rechteck ohne Haus, mindestens
    15 m breit; voll bei 40 % des Baufelds, Mindestwert 63 (= 25 %). Ein
    einzelnes Haus misst den Garten (ab 6 m, voll bei 15 % des Grundstücks).
  * Wohnwert: Häuser bis 14 m Tiefe gelten als durchgesteckt (die sonnigere
    Längsseite zählt). Mindestwerte: Setzung 60, Freiraum 63, Wohnwert 40,
    Wirtschaftlichkeit 60, Kompaktheit 50. Eine Variante, die alle hält,
    geht vor; hält die Empfehlung einen nicht, steht oben ein roter Befund.
  * Attika in Schwyz: was die 60 % weniger tief machen als beide
    Rücksprünge, kommt ganz an eine Längsseite (zum Wasser, sonst zur
    Wohnseite). Ein kleines Haus (12 m tief) hat keinen Spielraum: dort
    bleiben 3 m an beiden Längsseiten (§ 60 Abs. 3 lit. c PBG).
  * Offen: Winkel, Hof und Punkthaus sind nicht gebaut; eine Variante
    «Zeilen am See» auch nicht (in der W2 von Lachen sind Zeilen wegen
    höchstens drei Wohnungen je Baute nicht zulässig). In Lachen hat neben
    den sechs W2-Häusern kein Park von 25 % Platz; die Studie sagt das rot.

Test: `volumen.test.ts` hält heute Neubrunnenstrasse 1'830 / 2'230 m² und
Dietlikerstrasse 50+52 76 / 90 %; fertig, wenn die Dietlikerstrasse 50+52
näher an die 100 % der Studienaufträge kommt, ohne dass ein Prüffall die
Ziffer überschreitet.

### (e) Übergabe an den Statiker

Dateien: neu `projekt/tragwerk.ts` (Raster, Deckenfelder, Spannweiten,
Deckenstärke nach Schulz, Unterzüge, Stützen, Bodenplatte, Lasten
10 kN/m² + 1.25 Trennwand, Geländerlast 0.8 kN/m, Stellfläche Feuerwehr
144 kN über der Garage), `src/components/architekt/Tragwerk.tsx`
(Plan je Geschoss: tragend schwarz, Feldmasse, Lastpfeile), Ausgabe als IFC
(web-ifc unverändert) neben dem .glb.

Test: `tragwerk.test.ts` (jedes Deckenfeld kleinere Seite ≤ 7 m oder als
Sonderfall gemeldet; Lastsumme je Fundament = Summe der Geschosse; Stütze
≥ 20 cm); auf dem Runner öffnet IfcOpenShell die Datei und zählt Geschosse,
Wände, Räume. Fertig, wenn das Planset einen Tragwerksplan je Geschoss und
eine Liste «für den Statiker» (Annahmen, Lasten, offene Nachweise) hat. Alle
Zahlen hier sind Vordimensionierung (Praxis); den Nachweis nach SIA 262 macht
der Ingenieur, das steht auf dem Plan.

### Jury zu 51fe119 (19. Dezember): behoben und offen

Behoben, je mit Test in `projekt/__tests__/ort-jury.test.tsx`:

  * Eingang um das Haus (Lindengartenstrasse 6: 23 m) ist ein roter Befund
    «Hauseingang mit Vorplatz», verlangt ist die Zugangsseite.
  * Grundrisstyp mit Nebenraumschicht an der Strasse (`laerm` in
    `raeume.ts`): Bad und Reduit am Korridor, Essen/Küche dahinter zur
    Strasse, Zimmer 4.60 m tief und Wohnen an der ruhigen Seite, Loggia an der
    Trennwand. Gewählt nur, wenn er nicht weniger Zimmer und nicht über 10 %
    weniger HNF bringt. An keinem Prüffall gewinnt er heute (Neubrunnenstrasse:
    3.5 statt 4.5 Zimmer und Wohnen/Essen/Küche über 90 m²); darum steht
    «Lärmseite» rot mit der Zahl der Zimmer an der Strasse (Neubrunnen 24 von
    34, Dietlikerstrasse 50 8 von 8).
  * Weggedrehte Wohnseite als eigener Konflikt «Sonne auf der Wohnseite»
    (Neubrunnen: Nordwesten 35 % statt 57 % zur Strasse).
  * «Sitzplatz» bleibt im Bild; die Meereshöhe unter ±0.00 weicht nach oben,
    wenn eine Kote darunter steht (Hang).

Offen: Eingang an der Zugangsseite, wenn die Strasse vor der Wohnseite liegt
(braucht Treppenhaus an der Wohnseite oder ein um 90° gedrehtes Haus);
Wohnungen über Eck; Grundriss des Sockels am Hang und ein echter steiler
Prüffall; Sitzplätze je Wohnung abgegrenzt und Spielfläche verortet; Setzung
nach Vorplatz und Gartentiefe; Bodenhöhe und 3D-Höhe der Nachbarn im Schatten;
Wohnungsmix bei über 14 m Tiefe.

### Jury zu 65998cc (19. Dezember): der Grundriss folgt dem Ort

Die Jury: «Lage und Grundriss sind dieselben Blöcke wie vorher, nur mit
Pfeilen daneben». Seither bestimmt der Ort den Grundrisstyp
(`grundrissAmOrt` in `projekt/ort.ts`, am Baukörper `grundriss`), je Punkt
ein Test in `projekt/__tests__/ort-grundriss.test.ts`:

  * Eingang: das Treppenhaus liegt immer an der Rückseite, und die Rückseite
    ist die Zugangsseite, wo eine Strasse an einer Längsseite liegt. Jedes
    Treppenhaus hat seinen eigenen Eingang. An keinem Prüffall führt der Weg
    mehr um das Haus (Lindengartenstrasse 6: 18 statt 22.5 m).
  * Typen: `durchgesteckt` (Strasse gegenüber der Sonne: Nebenraumschicht an
    der Strasse), `abgewandt` (bisherige Regel, Neubrunnenstrasse),
    `ueberEck` (Sonne und Strasse auf derselben Seite, die andere schaut nach
    Norden: Lindengarten), `hang` (Sockel: Wohnseite ins Tal), `sonne`.
    Über Eck (`eck` in `raeume.ts`): Treppenhaus, Bad, Reduit und
    Küchenzeile (1.80 m: 0.60 Korpus und 1.20 Bedienfläche, WBS 2015) an der
    Strasse, Zimmer an der ruhigen Seite, Wohnen/Essen an der sonnigeren
    Stirnseite; beim Einspänner kommt das Treppenhaus dafür an die andere
    Stirnseite. Ein Zimmer weniger als das gewohnte Muster gilt, wenn dieses
    Zimmer an die Strasse legt und höchstens 15 % HNF verloren gehen
    (Annahme); es steht unter «offen». Lindengarten: 3.5 statt 4.5 Zimmer,
    alle Zimmer zur ruhigen Seite, Wohnen mit 70 % der Sonnenstunden.
  * Loggia 2.00 m (HFA), am Wohnen, über Eck zu zwei Seiten möglich (`offen`
    am Raum, Glas `zu`/`blick` am Fenster); gewählt wird die Ecke mit mehr
    Sonne, an der Strasse halb gewertet und mit Abzug (Annahme). Befund
    «Loggia am Wohnen, zur Sonne und Ruhe».
  * Gärten: je EG-Wohnung vor der sonnigsten Fassade mit Wohnräumen, die
    nicht an der Strasse liegt (PWG S. 35); Sitzplatz vor Wohnen und Loggia.
    Der Grundriss zeichnet sie an dieser Seite (`garten` am Geschoss).
  * Hang: neuer Prüffall Tägernhügel 7, Forch (Maur, Parzelle 3860, W1/25,
    24 % nach Osten, `faelle/maur-taegernhuegel-7.json`). Im Sockel zählen
    bergseitig keine Fenster (§ 302 Abs. 2 PBG); Zimmer und Wohnen liegen
    talseitig, was tiefer als 8 m im Hang liegt, wird Entrée und Keller
    (`SOCKEL_TIEFE`, Annahme); die Gärten gehören den Sockelwohnungen.

Offen: die Hauptwohnseite für den grossen Grundabstand bleibt die
Sonnenseite des Volumens; wendet der Grundriss die Wohnseite (über Eck, am
Hang), sagt die Setzung «mit der Gemeinde klären». Sonne am Sockel des
Prüffalls nur 39 % (Osthang, roter Befund). Terrain vor dem Sockel ist nicht
modelliert (Abgrabung für die Gärten). Eckwohnungen in Häusern mit mehreren
Treppenhäusern nur an den Stirnseiten; mittlere bleiben bei der
Nebenraumschicht.

Zweite Jury vom 19. Dezember («Sockel liegt talseitig nicht frei»):

  * Sockel nur, wo das Gelände an der Talfassade (Ecken und Mitte der Kante
    in Fallrichtung) nicht über dem Boden des Untergeschosses liegt
    (`talGelaende` in `volumen.ts`, `hang.talGelaende` am Körper). Der echte
    Hang in Maur (24 %, 2.10 m über die Haustiefe): Gelände dort 1.6 m über
    dem Boden, also kein Sockel; das Untergeschoss hat Keller und Technik des
    Hauses, keine Wohnung. Eine Abgrabung plant die Studie nicht. Geprüft wird
    der Sockel an demselben Grundstück mit nachgestelltem Gelände (× 2.5,
    `steiler()` in `faelle.ts`, gekennzeichnet).
  * Im Sockel gehören Gang und Keller dem Haus (vom Treppenhaus aus), die
    Wohnung endet an ihrer Tür; Nebenfläche und Verkehr unter einem Drittel
    der Hauptnutzfläche.
  * Im Geschoss mit den Gärten keine Loggia: der Sitzplatz ersetzt sie, die
    Fläche gehört dem Wohnen. Der Sitzplatz liegt vor dem Wohnen (Test).
  * Über Eck steht die Küchenzeile an der Wand zum Bad, nicht vor den Fenstern.
  * Lift: keine allgemeine Ausnahme für Einspänner mehr im Test.
  * Offen: die Zimmer über Eck (Lindengarten) sind noch ungleich verteilt,
    das Zimmer vor dem Treppenhaus liegt hinter einem langen Gang (Schall
    nach SIA 181 nicht geprüft); 3.5 statt 4.5 Zimmer ist eine Annahme
    (15 % Fläche), die Tim und Julian entscheiden.

## Lücken zu echten Plänen (19. Dezember)

Abgleich der Regeln aus `docs/architekt-wissen.md` («Aus echten Plänen») mit
dem Stand von `src/components/architekt/` (Grundriss.tsx, Schnitt.tsx,
Lageplan.tsx, Varianten.tsx mit den Ansichten, planset.ts) und
`src/lib/architekt/projekt/` (ansicht.ts, wand.ts). Nachgesehen per Suche im
Code: es gibt keine Möbel, keinen Plankopf, keine Plannummer, keine
Dachaufsicht, keine Storen, keinen zweiten Schnitt, kein BKP. Nach Wirkung
geordnet:

1. **Möblierung fehlt.** Nur Küchenzeile, Wanne, Dusche, WC. Betten,
   Esstisch, Sofa, Schrank je Raumtyp setzen; Raum, in den das Bett 1.60×2.00
   mit 0.60 m Umgang nicht passt, als Befund. Dateien: neues
   `projekt/moebel.ts`, Grundriss.tsx, planset.ts.
2. **Nur ein Schnitt.** Zweiter Schnitt B-B rechtwinklig durch das
   Treppenhaus, je Haus einer; Schnittmarken mit Buchstabe und Blickpfeil auf
   jedem Grundriss gleich. Dateien: schnitt-daten.ts, Schnitt.tsx,
   Grundriss.tsx, planset.ts.
3. **Plankopf und Plannummer fehlen.** PDF hat nur Titel und Hinweiszeile.
   Plankopf unten rechts: Phase (SIA 31 Vorprojekt), Objekt/Adresse,
   Planinhalt, Massstab, Nummer `P-A.31.101` (1 Grundriss, 2 Schnitt, 3
   Ansicht, 4 Detail), Datum, Format, «±0.00 = … m ü. M.», Kataster-Nr.;
   Bauherrschaft leer. Inhaltsseite mit Massstäben. Datei: planset.ts.
4. **Planset unvollständig und anders geordnet.** Heute Übersicht, je Geschoss
   Grundriss + Schnitt. Soll: Inhalt, Situation, UG bis Attika, Dachaufsicht,
   Schnitte, vier Ansichten, Fassadenschnitt, Umgebung, Kennzahlen. Ansichten
   und Wandaufbau fehlen im PDF ganz (nur auf der Seite). Datei: planset.ts.
5. **Ansichten zu nackt.** Fehlend: Storenkasten/Sturzband und Lamellen,
   Sockel in anderem Ton der Unterkante des Geländes nach (heute fix 0.30 m),
   UG gestrichelt unter Terrain, Bäume und Figur als Massstab, Nachbarn,
   zurückliegende Ebenen (Attika) heller, Fensterflügel-Symbol,
   Materialfugen je Aussenwand, Koten mit m ü. M. Dateien: projekt/ansicht.ts,
   Varianten.tsx.
6. **Wandaufbau nicht als Fassadenschnitt.** Schichten stehen in wand.ts,
   aber kein Fassadenschnitt 1:20/1:50 mit Decke, Sturz, Sockel, Dachrand,
   Schraffuren und Legende Baustoffe; Decken- und Dachaufbau fehlen. Dateien:
   projekt/wand.ts (Decke, Dach, gegen Erdreich ergänzen), neues
   `Fassadenschnitt.tsx`, planset.ts.
7. **Raumstempel zu knapp.** Heute Name und Fläche. Soll: Raumnummer
   (Wohnung.Raum), Fläche mit zwei Stellen, FF (Fensterfläche) und RH;
   Prüfung FF/BF ≥ 10 % sichtbar. Auch Treppe, Lift, Schacht mit Fläche.
   Dateien: Grundriss.tsx, planset.ts, projekt/regeln.ts.
8. **Bemassung im Grundriss nur aussen.** Fehlt: Innenkette quer durch Wände
   und Räume, Kette der Öffnungen, Format «2.49⁵», Bodenkote «FB +x.xx» und
   Eingangskote in m ü. M., Abstand zur Grenze. Datei: Grundriss.tsx.
9. **Schnitt ohne vertikale Ketten und Erdreich-Schraffur über die Breite.**
   Fehlt: je Geschoss Brüstung-Fenster-Sturz aussen, Decke und lichte Höhe
   innen; «Terrain gew./proj.»; Nachbar-Parzellennummern an den Grenzen;
   ±0.00 einmal absolut, sonst relativ. Datei: Schnitt.tsx, schnitt-daten.ts.
10. **Kennzahlen SIA 416 unvollständig, kein Baubeschrieb.** GSF, GGF, BUF,
    GF, NGF, HNF, GV, Aussenwand- und Dachfläche je Variante als Spalten,
    Tiefgarage als Option in eigener Spalte; Baubeschrieb nach BKP und
    Projekttext in sechs Kapiteln aus Daten; Fachdisziplinen, die prüfen
    müssen. Dateien: Bauprojekt.tsx, planset.ts, neues
    `projekt/baubeschrieb.ts`.
11. **EG ohne Umgebung, Eingänge ohne Dreieck.** EG-Grundriss mit Strasse,
    Grenze strichpunktiert, Bäumen; jeder Zugang mit gefülltem Dreieck und
    Text, Velo und Tiefgarage mit Pfeil; Balkone der OG gestrichelt. Datei:
    Grundriss.tsx.
12. **Nordpfeil und Massstab uneinheitlich.** Grundriss: Nordpfeil oben
    rechts, Massstab unten links; soll beides unten rechts, Leiste mit
    Teilung, Titel fett darunter, alle Geschosse deckungsgleich. Kein
    Nordpfeil auf Schnitt/Ansicht. Dateien: Grundriss.tsx, Lageplan.tsx,
    planset.ts.
13. **Keine Dachaufsicht.** PV-Reihen, Begrünung, Dachrand, Abläufe,
    Ausstieg, Attika-Terrasse. Neues `Dachaufsicht.tsx`, planset.ts.
14. **Untergeschoss ohne Programm.** Keller je Wohnung, Waschküche, Technik je
    Gewerk, Velo 2 m²/Platz, Einstellhalle 25 m²/Platz, Liftunterfahrt.
    Dateien: projekt/garage.ts, projekt/raeume.ts, Grundriss.tsx.
15. **Umgebungsplan fehlt.** Garten, Sitzplatz, Spielfläche, Bäume, Beläge,
    Velo- und Autoplätze gezählt, Kotenpaare, Gefälle. Lageplan.tsx erweitern.
16. **Wohnungsmix ohne Prüfspanne.** 1.5 Zi ~41, 2.5 Zi 40-60, 3.5 Zi 69-90
    m² als Befund ausserhalb. Datei: projekt/regeln.ts.
17. **3D/Axonometrie:** Projekt weiss, Bestand grau, feste Blicke aus vier
    Richtungen und Augenhöhe. Datei: projekt/axonometrie.ts.
18. **Bauzustand grau/rot/gelb** erst bei Ersatzneubau nötig (Bestand aus
    Bodenbedeckung als Abbruch gelb im Lageplan). Datei: Lageplan.tsx.

## Visualisierung (19. Dezember)

Julian zeigte eine KI-Visualisierung (Villen am See, Abendlicht): «das auch
von den Häusern richtig schön». Entschieden: zuerst ein eigenes Bild aus dem
Projekt, kein Bilddienst. Unter dem Bauprojekt steht die Tafel
«Visualisierung» mit drei Bildern, erst auf Knopfdruck gezeichnet:
vom Garten (am See: vom Wasser) auf Augenhöhe, Vogelschau, Abendlicht.
Unter jedem Bild «Visualisierung aus dem Projekt, Massstab und Lage aus den
Plänen», dazu die Quellen (SWISSIMAGE © swisstopo, Höhenpunkte des Bundes,
Register, Sonnenstand). Jedes Bild als PNG.

  * Technik: Three.js (MIT), nicht Cesium. Ein Verkaufsbild braucht
    spiegelndes Glas, weiche Schatten, Tonwerte wie eine Kamera und einen
    Himmel mit Abendlicht; Cesium ist eine Karte mit Kacheln und Globus.
    Three.js liegt nur im Programmteil `bilder` (rund 530 kB, 138 kB
    gepackt), dynamisch geladen aus der Tafel, die selbst mit `nachladen()`
    kommt.
  * Was darauf steht, rechnet `src/lib/architekt/visualisierung/plan.ts`
    ohne Grafik (getestet): die Quader des .glb (`bauteile` in
    `projekt/gltf.ts`), Dächer und Geländer vor dem Attika, Gelände als
    Ebene der Ortsanalyse, Wasser und Wald aus der Bodenbedeckung
    (`Ort.wasser`, `Ort.wald`: dort Bestandesbäume), Nachbarhäuser mit Höhe
    aus dem Register, Bäume nur ausserhalb der Häuser, Wege, Plätze und
    Wasser und nie zwischen Auge und Haus, Sträucher am Rand, höchstens
    sechs Menschen an Eingängen und Sitzplätzen. Kein Zufall: dasselbe
    Projekt gibt dieselben Bilder.
  * Gezeichnet wird in `bilder.ts`: Aussenwand Putz hell mit Sockel aus
    Naturstein, Holz oder Klinker (Wahl in der Tafel, Vorgabe aus der Dicke
    des Aufbaus), Fensterrahmen in Bronze, Glas spiegelt den Himmel, Sonne
    für Ort, Datum und Uhrzeit (Ortszeit mit Sommerzeit), am Abend leuchten
    einige Fenster. Güte nach `karte3d-guete.ts`: auf dem Handy halbe
    Schattenkarte und Luftbild, einfache Grösse ohne Umgebungsverdeckung,
    1200 px Breite; je Bild ein Zeichnen, mit Pause dazwischen. Auf dem
    Prüfrechner ohne Grafikkarte rund 45 Sekunden für drei Bilder.
  * Für den Aui-Bericht (Titelbild): `visualisierungBilder({ projekt,
    variante }, { nur: ['garten'], breite: 2400 })` aus
    `@/lib/architekt/visualisierung/bilder` gibt `VisBild[]` mit `png`
    (Blob), `titel`, `unterschrift` und `sonne`. Nur im Browser (WebGL);
    dynamisch importieren. Die Unterschrift gehört unter jedes Bild.
  * Nach der Jury (19. Dezember: «Look eines Arbeitsmodells», vier Bilder
    angesehen): Himmel selbst gemalt als Rundbild (Verlauf Zenit bis
    Horizont, Glut um die Sonne, Wolken, ferne Hügel), zugleich Umgebung
    für Glas und Wasser; kräftige Sonne, wenig Himmelslicht, ACES-Tonwerte.
    Abend: Sonne 3000 K, Himmel orange am Horizont, Räume hinter dem Glas
    warm. Bäume aus Blattkarten mit Durchsicht (Laubbaum, Birke,
    Säulenform), Normalen von der Kronenmitte weg, keine Kugeln. Glas
    durchsichtig mit Fresnel (ior 1.52), dahinter ein Raum mit Vorhang;
    Geländer aus Klarglas mit Handlauf. Putz, Naturstein, Holz (vergraut
    lasiert) und Klinker mit Relief (Normalenkarte), Rahmen Bronze #6b5034,
    7 cm. Umgebungsverdeckung N8AO (CC0) und doppelte Grösse verkleinert,
    nur auf grossen Geräten. Augenhöhe: Kamera über Eck (30 bis 40° zur
    Fassade, 1.6 m, waagrecht mit Shift, 68° waagrecht ≈ 26 mm), so nah,
    dass das Haus mit seinen Nachbarn im Projekt (26 m) das Bild füllt; ein
    Nachbarhaus im Bildfeld vor dem Haus schliesst den Standort aus. Am See
    steht das Auge im Wasser nahe am Ufer; Böschung mit Steinen und Schilf,
    Wasser mit Spiegelung (`Water`). Rasen auf Augenhöhe, das Luftbild nur in
    der Vogelschau (dort Sonne 11:30, wie die Befliegung, Nachbarn ohne
    Schatten und halb durchsichtig). Menschen als gedeckte Silhouetten.
  * Abgeglichen mit `ansicht.ts`: die Fenster des Attikas haben dieselbe
    Höhe (Fläche ÷ Breite, Sturz 0.50 m), ihre «Oberlicht»-Wirkung kam vom
    milchigen Geländer davor. Das «Geländer über die ganze Fassade» war ein
    Fehler: jede Geschossdecke bekam Dachrand und Geländer; jetzt nur das
    oberste Dach und die Terrasse vor einem kleineren Attika
    (`dachFlaechen`, getestet). Die schwebende Linie auf dem Attikadach war
    dieser Rand.
  * Ehrlich offen: die Bilder bestehen neben einer Wettbewerbsvisualisierung
    nicht ganz. Was fehlt, ist Rechenarbeit, die im Browser nicht geht
    (Strahlverfolgung, globale Beleuchtung, Laub aus Tausenden Blättern,
    Fotomaterial in hoher Auflösung). Das Gelände ist eine Ebene, kein
    Höhenmodell; Nachbarn bleiben Kuben (Dachformen des Bundes nicht
    eingesetzt); Bestandesbäume nur aus Wald der Vermessung.

