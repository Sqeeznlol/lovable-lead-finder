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

### Stadt Zürich: Hülle der Quartiererhaltungszonen (24. Dezember 2026)

Zufällig gezogene Parzellen der Stadt heissen hier Q01 bis Q24 (abgelegte Prüffälle, `faelle/zuerich-q01.json` und so weiter, Lage
verschoben, ohne amtliche Nummern), ihre Nachbarn N…, nur gemessene Parzellen Z…. Welche es sind, steht absichtlich nirgends.

Parzelle Q22 (QI/5b): die Studie zeichnete 4 statt 5 Vollgeschosse und ein Attika, 27.6 × 11.6 m. Gründe, nachgerechnet:
die Flucht der Brandmauer trug hinter der Bautiefe einen Grenzabstand (das Haus wurde 27.6 statt 36.1 m lang), und jedes
Geschoss musste dasselbe Rechteck sein, also verlor das ganze Haus, was nur über 12 m Höhe an einer Ecke fehlt (§ 270
Abs. 2 PBG). Seither rechnet `huelle-q.ts` jedes Geschoss mit dem Baufeld für seine Höhe (§ 260 Abs. 2 PBG).

* Dach: Schrägdach unter 45° mit Kniestock 0.9 m und 5 m Firsthöhe gegen Attika nach Art. 7a BZO (Profil 1 m über dem
  Boden angelegt); es gilt, was mehr Fläche bringt. Zwei Dachgeschosse nur unter einem Schrägdach (§ 49 a Abs. 2 PBG alt).
  Gezählt wird ab 1.50 m Höhe (Annahme), die Hälfte der Bodenfläche hat 2.40 m (§ 304 Abs. 3 PBG).
* Höhe: das geringere Mass aus Zone und Abstand der Verkehrsbaulinien mal 10/9 (§§ 278 und 279 PBG alt).
* «Maximal» rechnet dazu Lukarnen auf einem Drittel, niedrigere Geschosse und Hofgebäude (Art. 24h, 24p).
* Oben auf der Seite steht die Fläche der Hülle; gezeichnet wird dieselbe Hülle (nächster Abschnitt).
* Offen (Bauamt): Abstand rückwärtig im Gebiet b bis d (Art. 24g Abs. 5 lit. b), Form des Schrägdachs, Höhe des
  Erdgeschosses (Art. 24cbis Abs. 5), Erdgeschossnutzung (Art. 6a), laufende Änderung des Zonenplans.

Gegenprüfung derselben Rechnung (24. Dezember 2026, `stadt-recht.test.ts`, je Befund ein Test):

* Baulinienraum in jeder Zone und Gemeinde: gesperrt ist, was auf der Wirkseite einer Verkehrsbaulinie liegt, bis zur
  Linie gegenüber, gleich in welchem Winkel sie zur Front läuft (`baulinienraum` in `baufeld.ts`, § 99 PBG). Q14: 384
  von 484 m² gesperrt, kein Haus; vorher 1'867 m² Wohnfläche quer über der Linie. In die andere Richtung falsch waren
  Q10 (593 statt 244 m² gesperrt) und Strittackerstrasse 29, Winterthur (634 statt 127 m²): der Streifen lief über das
  Ende der Linie hinaus. Die Seite kommt vom Kanton («Wirkseite»), nicht mehr aus der Bodenbedeckung.
* Die Bautiefe zählt ab der Linie selbst, auch schräg und im Bogen. Q05 mass sie ab der Linie einer Querstrasse.
* Eine Gasse unter 6 m Breite ohne Baulinie (Annahme, kein Erlass nennt ein Mass) und ein Weg sind in den
  Quartiererhaltungszonen keine Strasse: 3.5 m Abstand (Art. 12 BZO), keine Bautiefe. Q03 an der Gasse N0313 (4 m).
* QII misst ohne Baulinie ab der Strassenabstandslinie, also 6 m hinter der Strasse (Art. 24l Abs. 3, Art. 12 Abs. 1).
* Strasse und Trottoir auf der eigenen Parzelle sind in diesen Zonen kein Bauland (§ 267 Abs. 1 PBG).
* Kein Untergeschoss in «Maximal»: die Belichtung (§ 302 Abs. 2) ist nirgends nachgewiesen. Es steht als Reserve da.
* Reserven (`Variante.reserven`) zählen nie mit und stehen als «Mit dem Bauamt klären» mit Zahl und Artikel: Gasse als
  Strasse, kein kantonaler Abstand im Gebiet b bis d, Dachprofil ab voller Gebäudehöhe (§ 281 Abs. 2), Erker, Höhe hinter
  15 m Tiefe (§ 278 Abs. 2), Untergeschoss. Jede ist für sich gerechnet; sie addieren sich nicht einfach.
* Prüfliste «Zone»: offen, solange der ÖREB eine Änderung mit Vorwirkung führt. Dafür holt die Studie auch den Zonenplan in
  Revision (`ogd-0156…_proj_f`): Q04 kommt neu in QII/4a, Z050 in QII/3a, Stäfa, Bergstrasse 12, in KA 3.5.

### Stadt Zürich: Gebäudeabstand zu Häusern nebenan und Abstand im Hof (24. Dezember 2026)

Zweite Gegenprüfung: an Q04 stand eine 18 m hohe Grenzwand 1.7 m vor dem Nachbarhaus, mit Haken «Grenzabstand
erfüllt». Seither liest `baufeld.ts` jedes Haus nebenan aus der Bodenbedeckung (näher als 7 m an der Grenze, nicht über die
Strasse, § 272 PBG) und unterscheidet je Grenze (`stadt-gebaeudeabstand.test.ts`, 13 der 14 Tests am alten Stand rot):

* Das Haus steht auf der Grenze (bis 0.5 m): angebaut, kein Abstand.
* Es steht näher als 7 m: kein Grenzbau, 3.5 m zur Grenze und 7 m zum Haus. § 287 lit. a PBG verlangt beim Grenzbau, «dass
  keine Verletzung kantonaler oder kommunaler Mindestabstände eintritt»; §§ 271 und 274 geben 3.5 + 3.5 m. Rückwärtig kommt
  die Mehrhöhe über 12 m dazu, je Geschoss. Eingeschossige Nebengebäude 3.5 m (§ 273 PBG alt).
* Kein Haus näher als 7 m: es entscheidet die Zone (`grenzbauFrei` in `zuerich-q.ts`).

| Zone | Grenzbau ohne Zustimmung | gerechnet | als Reserve genannt |
|---|---|---|---|
| QI | ja, seitlich (Art. 24g Abs. 3); ob neben einem freistehenden Haus, ist offen | 7 m zum Haus | ohne Abstand und mit 3.5 m (BRKE I Nrn. 84 und 85/2008, E. 8.5, zur Bauordnung ohne seitlichen Grenzabstand) |
| QII | nur «gestattet» (Art. 24l Abs. 2), also nach Art. 7 Abs. 2: innerhalb des Profils eines Hauses auf der Grenze | Profil: so weit das Haus reicht, Höhe = Geschosse im Register × 3 m (Annahme); sonst 3.5 m und 7 m | mit Zustimmung und Näherbaurecht |
| QIII | ja (Art. 24o Abs. 4), in den Bereichen der Ergänzungspläne nur bei gleichzeitigem Bau | angebaut nur, wo schon ein Haus auf der Grenze steht | Näherbaurecht bis 5 m Gebäudeabstand (Abs. 3); gemeinsamer Bau |

* Ergänzungspläne QIII: acht Pläne 1:2500, in den ÖREB-Dokumenten 6779 (Konradstrasse), 6781 (Langstrasse), 6782
  (Quellenstrasse), 6784 (Werd) und 6785 (Weststrasse) auf S. 48 und 49; Kochstrasse, Seefeld und Wipkingen nicht
  nachgesehen. Pfeile auf Grenzen: «Zusammenbauen nur erlaubt, wenn beide Gebäude gleichzeitig erstellt werden». An den fünf
  QIII-Prüffällen massstäblich übereinandergelegt: jede Grenze ohne Haus darauf trägt einen Pfeil
  (`ERGAENZUNGSPLAN_PFEILE`). Die Pfeile aller Pläne als Daten einzulesen steht aus.
* Hofseite in QI, Gebiet b, c und d: «Realistisch» hält § 270 samt Mehrhöhe und § 274; «Maximal» rechnet nur bis zur
  Parallele in 12 m. Das Verwaltungsgericht las in Art. 24g Abs. 5 «einen bewussten Ausschluss» der kantonalen Abstände
  (VB.2003.00340, E. 4.2 und 4.3), zur früheren Bauordnung. Heute steht der Satz zur Parallele gleich da; Abs. 2 nennt neu
  nur einen «seitlichen» Grenzabstand; der Satz «Gegenüber Hofgebäuden ist ein Gebäudeabstand von mindestens 7 m
  einzuhalten» wurde gestrichen, weil er «die Tiefe des Baubereichs ... erheblich» einschränkte (Erläuterungsbericht, S. 79,
  ÖREB-Dokument 6808, PDF S. 235). Der heutige Wortlaut trägt die Lesart also; die Seite sagt, dass das Bauamt sie
  bestätigen muss, und nennt den Unterschied als Zahl.
* Hofgebäude halten zu jedem Haus nebenan 7 m.
* Prüfliste: gemessene Abstände je Haus; kein Haken bei Grenzbau in QII (Profil geschätzt) und QIII (Art. 24o Abs. 4) und
  bei «Maximal» ohne kantonalen Abstand im Hof.
* Dabei gefunden: ein angebautes Haus, dessen Ecken auf der Grenze liegen, zählte nicht als Haus nebenan (Z064, Z014);
  in QII ohne Baulinie lief der First quer zur Strasse.

| Parzelle | Realistisch vorher → nachher | Maximal vorher → nachher | Grund |
|---|---|---|---|
| Q22 QI/5b | 2'149 → 2'053 | 2'496 → 2'594 | § 274 zu N2211 mit Mehrhöhe; Maximal ohne § 270 im Hof |
| Q14 QI/5a | kein Haus | kein Haus | Baulinien |
| Q02 QI/4b | 1'645 → 1'197 | 1'668 → 1'224 | Häuser 6.22 und 3.46 m von den Grenzen |
| Z090 QI/5c | 1'071 | 1'084 | beidseits angebaut |
| Z014 QI/5d | 1'085 → 1'061 | 1'179 → 1'491 | § 274 zu Z003; Maximal ohne § 270 im Hof |
| Z093 QI/3b | 471 → 351 | 483 → 380 | Haus auf Z039 2.03 m |
| Q04 QII/4 | 1'244 → 631 | 1'345 → 674 | Haus auf N0404 1.69 m, N0408 3.55 m |
| Z050 QII/3 | 1'170 → 958 | 1'277 → 1'035 | einseitig angebaut, andere Seite nur mit Zustimmung |
| Z064 QIII/4a | 991 → 727 | 1'096 → 758 | Haus auf Z031 3.41 m, Pfeil |
| Q03 QIII/5a | 2'224 → 1'850 | 2'419 → 2'019 | Haus auf N0322 3.37 m, Pfeil |
| AU1346 QIII/5a | 489 → kein Haus | 497 → kein Haus | Haus auf AU1345 1.86 m, Pfeil; die Parzelle ist 10 m breit |
| Q05 QIII/5b | 857 → 482 | 928 → 522 | beidseits Pfeile, Haus auf N0513 4.02 m |
| Z037 QIII/5a | 448 → 335 | 448 → 335 | Hofgebäude mit 7 m zu den Häusern rundum |
| Q10 QI/4a | 1'152 | 1'286 | angebaut |

Fläche innerhalb der Aussenwand in m². «Vorher» Q04 in QII/4 gerechnet.

### Stadt Zürich: Strassenfront, «Mit Zustimmung» und die Liste fürs Bauamt (24. Dezember 2026, zweite Gegenprüfung)

* **Keine Front, kein Haus an der Strasse.** Q15 (QI/5d) liegt im Innenhof; ohne erkannte Strasse fiel die Bautiefe weg, und
  «Maximal» überbaute den Hof von Grenze zu Grenze (2'754 m², acht Häuser in 1.38 bis 5.01 m). Randgebäude stehen «entlang von
  Strassen und Plätzen» (Art. 24g und 24o Abs. 1 BZO): ohne eigene Front (`strassenfront`, unter 6 m gilt als Zufahrt, Annahme)
  zählt der ganze Rest als Hof. Dort nur Hofgebäude nach Art. 24h Abs. 2 und 3 und 24p, im Gebiet d keine («Im Gebiet d darf der
  Hofbereich nicht weiter überbaut werden», Art. 24h Abs. 4), in QII keine (Art. 24l Abs. 3). QII nennt keine Randgebäude: mit
  schmaler Front (Z036) wird gerechnet, die ganze Fläche steht als Frage da, geschlossen gebaut wird dort nicht.
* **Baulinie belegt Strasse.** Läuft eine Verkehrsbaulinie höchstens 1 m neben der Grenze her und wirkt nach aussen, liegt dahinter
  eine Strasse, auch wo die Vermessung «befestigte Fläche» führt (Q18 zu N1802: 296 statt 162 m² Grundfläche).
* **Gasse mit Seite.** Das Haus jenseits einer nicht belegten Gasse steht seitlich, keine Mehrhöhe in den ersten 20 m (§ 270 Abs. 2
  PBG; Q03). Der Satz zum kleineren obersten Geschoss nennt den Abstand, der wirklich wächst.
* **Aus den 40 zufälligen Parzellen.** Ein Nachbarhaus, das auf die Parzelle ragt, wird nicht überbaut (Z102 auf Z078, 30 m²;
  Q10). Ein Haus nebenan zählt auch, wenn sein nächster Punkt hinter der Bautiefe liegt: an Z019 und Z051 stand die Wand
  schräg zwischen Grenze und 3.5 m.
* **Prüfliste nach Messung.** Jede Grenze unter 3.5 m steht mit ihrem Mass da (Z014: 0.43 m zu Z003), je Haus auch der Abstand am
  obersten Vollgeschoss, wo die Mehrhöhe mehr verlangt. Brandschutz: 5 m, wenn beide Aussenwände aussen nicht brennen, 7.5 m, wenn
  eine, 10 m, wenn beide aussen brennbar sind; darunter erhöhte Anforderungen (VKF-Brandschutzrichtlinie 15-15, Ziffern 2.2 und 2.4,
  Stand 1. Januar 2015, im Wortlaut gelesen).
* **Ohne Nachbarparzellen keine Rechnung** (`OHNE_NACHBARN`, für alle Zonen): die Seite sagt es und bietet «Nochmals laden» an.
* **«Mit Zustimmung»** (`zustimmung`, nur Zonen ohne Ziffer): «Realistisch» mit Grenz- oder Näherbau. QI bis an die Grenze (§ 270 Abs. 3
  PBG), QII mit schriftlicher Zustimmung (Art. 7 Abs. 2 BZO), QIII bis 5 m Gebäudeabstand (Art. 24o Abs. 3). Wessen Zustimmung nötig
  ist, misst `zustimmungenFuer` am fertigen Haus: Parzellennummer, Abstand mit und ohne, nie ein Name. Immer mit `vorbehalt`: nie
  Empfehlung, nicht im Bericht, kein Haken beim Grenzabstand. In QI und QII steht dabei, was bei 5 m zwischen den Häusern bleibt.
  Unter 10 m² Gewinn steht nur ein Satz da.
* **Bestand**, wo kein Neubau Platz hat: § 357 Abs. 1 PBG im Wortlaut (in beiden Fassungen gleich), Ersatz im bisherigen Kubus nach
  Art. 24g Abs. 5 lit. c, 24h Abs. 4 und 24l Abs. 5 BZO; QIII sagt dazu nichts (Art. 24n bis 24q ganz gelesen), also Frage.
* **«Mit dem Bauamt klären»** (`klaeren`): je Variante eine Zeile je Frage mit Artikel und m² innerhalb der Aussenwand, + wenn bestätigt,
  − wenn nicht; der ganze Satz zum Aufklappen. Unter «Noch zu prüfen» stehen diese Fragen nicht noch einmal.

Fläche innerhalb der Aussenwand in m², vorher (7874083) → nachher:

| Parzelle | Realistisch | Maximal | Mit Zustimmung (von) |
|---|---|---|---|
| **14 Prüfparzellen** | | | |
| Q22 QI/5b | 2'053 | 2'594 | bringt nichts |
| Q14 QI/5a | kein Haus | kein Haus | kein Haus |
| Q02 QI/4b | 1'197 | 1'224 | 1'642 (N0210, N0205) |
| Z090 QI/5c | 1'071 | 1'084 | bringt nichts |
| Z014 QI/5d | 1'061 | 1'491 | bringt nichts |
| Z093 QI/3b | 351 | 380 | 471 (Z039) |
| Q04 QII/4 | 631 | 674 | 1'244 (N0408, N0404, N0407) |
| Z050 QII/3 | 958 | 1'035 | 1'170 (Z089, Z009) |
| Z064 QIII/4a | 727 | 758 | 824 (Z031) |
| Q03 QIII/5a | 1'850 → 1'907 | 2'019 → 2'083 | 2'072 (N0322) |
| AU1346 QIII/5a | kein Haus | kein Haus | 313 (AU1345, AU1348) |
| Q05 QIII/5b | 482 | 522 | 798 (N0513, N0514) |
| Z037 QIII/5a | 335 | 335 | bringt nichts |
| Q10 QI/4a | 1'152 → 1'148 | 1'286 → 1'283 | bringt nichts |
| **40 zufällige** | | | |
| Z019 QI/5b | 1'236 → 1'099 | 1'471 → 1'246 | 1'304 (Z002) |
| Z078 QI/5a | 2'808 → 2'668 | 3'430 → 3'197 | bringt nichts |
| Z052 QI/4b | 956 | 1'134 | bringt nichts |
| Z023 QI/5c | 306 | 397 → 391 | 573 (Z058, Z006) |
| Q18 QIII/5b | 724 → 1'344 | 734 → 1'368 | 1'568 (N1811) |
| Z032 QI/5d | 622 | 928 | 758 (Z063) |
| Z097 QIII/5b | 566 | 578 | 684 (Z079, Z042) |
| Z033 QI/6a | 1'422 | 1'493 | bringt nichts |
| Z062 QI/5d | 1'467 | 1'507 | bringt nichts |
| Z099 QIII/5a | 1'139 | 1'156 | 1'326 (Z067) |
| Z053 QIII/5a | 1'342 | 1'499 | 1'744 (Z047, Z094, N2114) |
| Z051 QI/5d | 1'081 → 942 | 1'237 → 979 | 1'222 (Z076) |
| Z083 QI/5a | 994 | 1'004 | bringt nichts |
| Z085 QIII/5a | 657 | 762 | 997 (Z066) |
| Z024 QI/5d | 1'544 | 2'046 | 1'827 (Z055) |
| Z017 QI/5b | 894 | 905 | 1'147 (Z092) |
| Z028 QI/5b | 1'010 | 1'022 | bringt nichts |
| Z004 QI/5b | 1'238 | 1'269 | bringt nichts |
| Z087 QI/5d | 919 | 1'017 | bringt nichts |
| Z098 QI/5b | 701 | 901 | bringt nichts |
| Z041 QI/5c | 730 | 1'139 | bringt nichts |
| Q15 QI/5d | 647 → kein Haus | 2'754 → kein Haus | kein Haus |
| Z091 QI/5a | 3'790 | 4'027 | bringt nichts |
| Z074 QI/5b | 1'822 | 1'840 | bringt nichts |
| Z072 QI/5c | 766 | 775 | bringt nichts |
| Q09 QI/5c | 1'283 | 1'664 | bringt nichts |
| Z103 QI/5c | 961 | 1'038 | bringt nichts |
| Z010 QI/5d | 1'220 | 1'242 | 1'625 (Z057) |
| Z101 QI/5d | 757 | 1'028 | bringt nichts |
| Z029 QI/5d | 760 | 1'051 | bringt nichts |
| Z096 QI/5d | 788 | 958 | bringt nichts |
| Z070 QI/5d | 786 | 1'074 | bringt nichts |
| Z034 QII/4 | 933 | 1'020 | bringt nichts |
| Z069 QII/3 | 343 | 361 | 563 (Z022, Z049, Z005) |
| Z077 QII/4 | 1'198 | 1'298 | 1'370 (Z104, Z100) |
| Z105 QII/4 | kein Haus | kein Haus | kein Haus |
| Z061 QII/4 | 515 | 561 | 798 (Z060, Z015, Z011, Z013) |
| Z036 QII/3 | 618 | 692 | bringt nichts |
| Z082 QII/4 | 980 | 1'049 | 1'235 (Z075, Z086) |
| Z007 QII/4 | kein Haus | kein Haus | 830 (Z001, Z068, Z027) |

Nicht geändert: Bauabstände in anderen Gemeinden. Dort belegt eine Baulinie auf der Grenze seither ebenfalls die Strasse (gleiche Regel,
an den Prüffällen ohne Wirkung).

### Stadt Zürich: das gezeichnete Haus ist das gerechnete (24. Dezember 2026)

Die Masse am Schluss dieses Abschnitts gelten nach dem Gebäudeabstand (Abschnitt darüber). Mit ihm stehen viele Häuser
frei; der Grundriss folgt den neuen Umrissen (nächster Abschnitt).

Die Gegenprüfung an Q22 fand auf einer Seite drei verschiedene Dächer und ein Haus mit 907 von 1'656 m² Hauptnutzfläche,
11 m Lücke zum Nachbarn und Fenstern in der Brandmauer. Seither zeichnet `projekt/zeile.ts` in den Zonen ohne Ziffer
genau die Hülle aus `huelle-q.ts`; das Bauprojekt aus Rechtecken und seine Szenarien gibt es dort nicht mehr.

- Grundriss (`zeile-plan.ts`): Treppenhaus und Lift innen in einem mittleren Streifen mit Gängen und Bädern, davor und
  dahinter je eine Reihe Zimmer. Zwei Wohnungen je Geschoss (die eine tritt strassenseitig ein, die andere hofseitig), im
  langen Haus eine kleine dazwischen, an der Strassenecke eine im Flügel. Gesucht wird die Lage des Treppenhauses und
  die Teilung mit der grössten Hauptnutzfläche; höchstens 5.5 Zimmer, kein Zimmer über 32 m², nicht mehr als die Hälfte
  der Wohnräume nach Norden (§ 301 PBG). Das zweite Dachgeschoss gehört als Galerie einer Wohnung darunter.
- Bilder (`zeile-bild.ts`): Ansichten und Axonometrie sind derselbe Körper aus anderer Richtung, der Schnitt B–B geht
  durch denselben Umriss und dasselbe Dach. Eine Brandmauer hat keine Fenster und keine eigene Ansicht.
- Unter 90 % der gerechneten Hauptnutzfläche (im Erdgeschoss unter 200 m² innen: unter 75 %, siehe unten), bei einem harten Befund, mit Lukarnen oder mit Hofgebäude (beides nur
  «Maximal») gibt es keine Zeichnung, sondern einen Satz. Der Schnitt A–A bleibt: er liest die Rechnung selbst.
- Gemessen, «Realistisch», gezeichnete von gerechneter Hauptnutzfläche: Q22 1'485 von 1'581 m² (94 %), Q03 1'400 von
  1'424 (98 %), Q02 861 von 922 (93 %), Z050 701 von 737 (95 %), Z090 733 von 825 (89 %), Q04 416 von 486 (86 %),
  Q05 305 von 371 (82 %). Nicht gezeichnet: Z014, Z093, Q10, Z064 (das Treppenhaus mit Lift hat nicht in jedem
  Geschoss Platz), Z037 (Hofgebäude), AU1346 und Q14 (kein Haus).
- Beim Zeichnen gefunden: an Q02 trug die Brandmauer eine Traufe und die Hofseite einen Giebel. Giebel und Traufe richten
  sich seither nach den Strassenfassaden des Hauses, nicht nach dem nächsten Stück Strassengrenze (`traufenUndGiebel`).
- Offen: Balkone, Untergeschoss, Lukarnen, Hofgebäude; der Aui-Bericht übernimmt diese Zeichnungen noch nicht.

### Stadt Zürich: Grundrisse zu den Umrissen mit Gebäudeabstand (24. Dezember 2026, abends)

- Freistehend heisst Fenster ringsum: das Haus hält 3.5 m zur Grenze. Eine Brandmauer ist nur, was auf ihr steht.
- Kleines, freistehendes Haus (`zeile-etage.ts`): geht der mittlere Streifen nicht auf (Q04 10.4 × 15 m, Q05
  9.8 × 12 m), liegt das Treppenhaus an einer Fassade, mit Haustür und Fenster am Zwischenpodest, eine Wohnung je Geschoss.
  Gesucht wird über jede freie Fassade. Q04: 4.5 Zimmer mit 89 m² Hauptnutzfläche je Geschoss.
- Unter 200 m² je Geschoss nimmt ein Treppenhaus mit Lift (rund 25 m²) so viel weg, dass die 77 % der Rechnung nicht zu
  erreichen sind: dort genügen 75 % für eine Zeichnung (Annahme), und oben auf der Seite steht die gezeichnete Zahl.
- Restflächen (`zeile-rest.ts`): was die Schräge zwischen den Räumen übrig liess, war schwarz gezeichnet. Es gehört dem
  Raum daneben; wo keiner liegt, steht «Hohlraum». Türen, die an der Fassade enden, werden versetzt. Ein Nebenraum, in den
  keine Tür passt, geht im Raum daneben auf. Im Schnitt B–B ist eine längs geschnittene Wand 0.40 m schwarz, dahinter grau.
- Galerie: führt im mittleren Streifen keine Treppe in das zweite Dachgeschoss, steht sie im Wohnen oder am Gang (Q22).
- Wohnungsgrössen: die Suche wertet Flächen ab, die mehr als 10 % über oder 25 % unter dem üblichen Wert liegen (`UEBLICH`:
  Median des Gebäude- und Wohnungsregisters, Kanton Zürich seit 2010: 63, 90, 115 und 141 m² für 2 bis 5 Zimmer). Die kleine
  Wohnung im langen Haus kann ein zweites Zimmer jenseits des Podests haben. Q03: 16 Wohnungen, 9 davon mit 3.5 Zimmern.
  Q22: grösste Wohnung 163 m² Wohnungsfläche (+15 %); 4.5 statt 5.5 Zimmer kostet dort Fläche oder die Galerie.
- Nachbarhäuser stehen in den Ansichten mit Parzellennummer und kürzestem Abstand, im Lageplan mit Masslinie. Ihre Höhe ist
  Geschosse im Register mal 3 m (Annahme), ohne Dach. Wo kein Neubau möglich ist (Q14), heisst der Bestand «bleibt».
- Das Dach wird je Band und Traufe aus derselben Höhenfunktion gezeichnet; an schrägen Giebeln lief es vorher in Zacken.

### Stadt Zürich: baubares Haus, Fassade und neue Grundrisse (24. Dezember 2026, nachts)

Dieser Abschnitt ersetzt, was oben über die Grundrisse (`zeile-etage.ts`, Streifen in der Mitte, Schwellen 90 und 75 %) und
«jedes Geschoss füllt sein Baufeld» steht. Zahlen in Quadratmetern innerhalb der Aussenwand, Variante «Realistisch», Daten des Kantons
vom 24. Dezember 2026.

- **Form** (`form-q.ts`): in die Hülle wird ein Vieleck gelegt, das ganz in ihr liegt (2 cm Toleranz): höchstens acht Kanten,
  keine unter 1.40 m, jede Ecke über die vierte hinaus muss 1.5 % der Fläche bringen (Annahmen). Vollgeschosse sind
  deckungsgleich oder springen einmal zurück, mindestens 1.20 m; gewählt wird die Teilung mit der grössten Fläche.
- **Verlust gegen die Hülle**: über 98 Varianten der 54 Prüfparzellen im Median 1.3 %, höchstens 9.9 %, in 15 über 5 %. Darüber liegen
  Parzellen, deren Hülle in jedem Geschoss anders ist (Z091, Z014, Q10, Z085): mehr als ein Rücksprung brächte Fläche, aber
  ein abgetrepptes Haus. 5 % ist darum ein Ziel und keine Sperre; die Zahl steht im Satz der Variante und in den Annahmen (`huelle`).
- **Dach**: der Umriss wird an einspringenden Ecken in konvexe Teile zerlegt, über jedem liegt ein Walm- oder Satteldach unter 45°
  (§ 281 PBG in der Fassung bis 28. Februar 2017), es gilt das höhere. So gibt es gerade Firste und Kehlen.
- **Lukarnen** jetzt auch bei «Realistisch», gezeichnet und mit ihrem Ort gerechnet: 1.90 m breit, je Traufe höchstens ein Drittel (§ 292
  PBG in derselben Fassung), auf den Achsen, nie auf einer Grenze. Bleibt eine ohne Raum dahinter, wird sie nicht gezeichnet und der Hinweis nennt die Fläche.
- **Balkone** gezeichnet, nicht in der Hauptnutzfläche: am Hof 2.0 m, zur Strasse 1.5 m tief, je Fassade höchstens ein Drittel, ganz auf dem
  eigenen Grundstück. Wo sie nicht für alle reichen, nennt der Satz oben die Zahl der Wohnungen mit Aussenraum.
- **Nachbarhäuser** mit Traufe und First aus swissBUILDINGS3D (`ZeilenHausAmOrt.tsx`); bis zur Messung Quader nach dem Register.
- **Grundriss** (`zeile-spaenner.ts`, `zeile-wohnung.ts`): das Treppenhaus steht quer an einer Fassade, Zwischenpodest am Fenster, Lift
  daneben, Eingang durch das Haus oder neben dem Lauf. Am Podest zwei Wohnungen und in tiefen Häusern eine kleine in der Mitte, an der
  Brandmauer oder im schmalen Haus eine; ab rund 30 m Länge mehrere Treppenhäuser. Wo unten oder unter dem Dach auf einer Seite keine
  Wohnung aufgeht, steht «Laden oder Büro» (Fenster ab einem Zehntel) oder «Estrich».
- **Zweites Dachgeschoss ohne Platz für eine Treppe** (Q02): als Estrich mit Namen und Hinweis, vorher schwarze Fläche.
- **Prüfungen**, jede hart: Treppenhaus höchstens 27 m² und 20 %, keine Hohlräume über 1 m², Wohnungstür in die Diele, Gang höchstens
  17 %, Küche mit 2.40 m Wand ohne Tür, Weg von der Haustür in jeden Raum. Der Test geht denselben Weg auf einem Raster von 10 cm nach.
- **Deckung** der 40 zufälligen Parzellen: 3 ohne Haus, 21 mit Plan, 16 mit dem Satz «Die Studie findet dafür noch keinen
  Grundriss». Woran es liegt: Strassenecken zwischen zwei Brandmauern (Q18, Z004, Z074, Q09, auch Q02 mit angenommenen
  Nachbarn), Umrisse mit sieben und acht Kanten (Z078, Z033, Z062, Z024, Z091), obere Geschosse mit weniger als rund 8 m Tiefe (Z098,
  Z101, Z085), sehr kleine (Z023 82 m², Z069 105 m²) und fast quadratische (Z099, 14 × 15 m).

### Stadt Zürich: Baulinien, geschlossene Bauweise, Hang und Rechenzeit (25. Dezember 2026)

Gegenprüfung an 30 zufälligen Parzellen. Gerechnet sind dieselben 84 Prüfparzellen vorher und nachher.

  * Baulinien (`baulinien.ts`): alle 2 m quer zur Linie, was zuerst kommt, Strasse oder Haus (8 m), dazu die Linie
    gegenüber (45 m). Zeigt die Vermessung die andere Seite, gilt sie, und die Studie sagt es; bleibt es unklar, rechnet
    sie beide Seiten und sagt «offen». Eine Linie jenseits einer Gasse sperrt nur bis zur Linie gegenüber (Q16).
  * Art. 24g Abs. 3 BZO: beim Ersatz von Hauptgebäuden mit seitlich geschlossener Bauweise ist sie vorgeschrieben; nur in
    QI (Art. 24l und 24o sagen es nicht). Eingeschossige Anbauten hinter dem Haus ändern daran nichts (Q11).
  * «Kein Haus» («Realistisch») noch an sechs Parzellen, jede an der Vermessung nachgesehen: Q14 (Raum zwischen zwei
    Baulinien), AU1346 (21 m² Baufeld), Q15 (Innenhof ohne Front), Z105 (5.3 m Tiefe), Z007 (5.5 m Breite), N1301
    (Strassenparzelle).
  * Form: Verlust im Mittel 2.4 % (vorher 2.9 %); über 10 % nur noch Z043 (18 %), dort steht die Hülle im Titel.
    Das Dach deckt auch Häuser mit zwei einspringenden Ecken hintereinander ganz (`dachTeile`).
  * Hang (`hang-q.ts`): Boden nach Art. 24cbis Abs. 1 und 2, Keller ab 0.3 m Gefälle (zählt nie mit), Gelände alle 2 m
    rund um das Haus, Treppe vor der Haustür. Annahmen: Abgrabung höchstens 0.5 m (Art. 10 BZO nennt kein Mass),
    ohne Tageslicht ist ein Raum bis 6 m hinter einer Wand im Erdreich.
  * Grundrisse: von den ersten guten Plänen gilt der mit der grössten Wohnfläche. Vorrat 3'000 gesuchte Wohnungen je Form
    (`SUCHE_HOECHST`), gezählt statt gemessen, damit jedes Gerät dasselbe zeichnet. Gemessen einzeln: Z054 13 statt 126
    Sekunden, Z043 16 statt 89; an Häusern ohne Grundriss noch bis 23 Sekunden (Q07, Q09). Das Volumen steht vorher
    da, in 1 bis 3 Sekunden, bei Z043 nach 15 bis 17.

### Stadt Zürich: Eckhäuser, geschlossene Dächer und Aussenraum (25. Dezember 2026)

Gemessen an denselben 84 Prüfparzellen, vorher (8c8a038) und nachher: Grundriss an 66 statt 51 von 78 Häusern
(«Realistisch», 85 statt 65 %), «Maximal» 66 statt 50 von 78, «Mit Zustimmung» 34 statt 29 von 41; gezeichnet sind im
Mittel 92 % der gerechneten Fläche, 1'427 von 1'547 Wohnungen haben einen Aussenraum.

  * Grundriss rund um das Treppenhaus (`zeile-ecke.ts`, `zeile-kette.ts`): das Verfahren mit zwei Reihen Zimmern
    (`zeile-spaenner.ts`) bleibt das erste. Findet es nichts oder zeigt sein Plan unter 88 % der gerechneten Fläche, liegt
    das Treppenhaus an jeder freien Fassade zur Probe, die Wohnungen rund um sein Podest, die Zimmer rund um den Gang der
    Wohnung. Jede Trennwand geht im Lot von der Fassade zwischen zwei Achsen zum Gang, mit einem Knick, wo sie ihn
    verfehlt. Zwischen zwei Wänden liegt ein Raum, darum hat jeder Licht und eine Tür. Welche Räume es werden, entscheidet
    eine vollständige Suche über alle Wände; Lage und Länge des Gangs und die Bäder daran sucht ein Zufallsverfahren mit
    festen Zahlen und gezähltem Vorrat (dasselbe Haus, derselbe Plan).
  * Lange und grosse Häuser: über 330 m² je Geschoss schneidet `hausTeilungen` im Lot zur Fassade oder in der Flucht einer
    einspringenden Ecke, jedes Stück mit eigenem Treppenhaus und Eingang (Annahme: drei bis vier Wohnungen je Podest).
  * Geprüft wird mit denselben harten Regeln wie vorher, schon je Geschoss; dazu neu: die Haustür liegt nie näher als
    2 m an einer Ecke unter 60° (Q24).
  * Innenkante der Aussenwand (`scharf` in `zeile.ts`): der Abstand nach innen liefert an einspringenden Ecken Bögen aus
    Stücken von 8 cm. Beim Begradigen fielen alle Punkte eines Bogens zugleich weg, der Raum lief als Sehne durch die Wand
    (acht Häuser, bis 8 m² je Geschoss im Freien). Jetzt ist die Ecke scharf, und ein Test misst jeden Raum an der Innenkante.
  * Zweites Dachgeschoss über 70 m²: zwei Treppen, jede Wohnung hat ihr Stück (`galeriePlanen`).
  * Dach (`form-q.ts`): am einspringenden Winkel endet der tiefere Hausteil mit einem Giebel über dem Dach daneben. Diese
    Wand fehlte in Ansicht, Axonometrie und beiden Schnitten. `dachWaende` rechnet sie genau, `dachOffen` misst, was offen
    bliebe: null an allen Dächern der Prüfparzellen. Gemalt wird von hinten nach vorn (`malFolge`), je Paar verglichen.
  * Aussenraum (`zeile-aussen.ts`): Balkon nur noch vor dem Wohnen, schmaler (ab 2.2 m), wo so eine Reihe mehr auf das
    Drittel der Fassade passt; sonst Loggia 2.4 × 1.5 m, unter dem Dach ein Einschnitt von 1.9 m Breite. Loggien und
    Einschnitte nehmen Wohnfläche; gesetzt werden sie nur, solange der Plan drei Prozentpunkte über seinem Mindestanteil
    bleibt. Lukarnen und Einschnitte zusammen höchstens ein Drittel der Traufe (§ 292 PBG in der Fassung bis 2017),
    Einschnitte nur im ersten Dachgeschoss (Art. 24d Abs. 2 BZO).
  * Fassade: Sockel, Erdgeschoss als eigene Zone mit Gurt, Hauptgesims in zwei Stufen, Lukarnen in Blech im Ton des Dachs.
  * Ohne Grundriss bleiben die grössten und tiefsten Häuser (Q12 15 m tief, Z043, Z091, Z088, Z024, Z080, Z074, Q10) und einige enge
    Umrisse (Z023, Z021, Z085, Q16); die Seite sagt es. Masse von Loggia, Einschnitt, Gang und Vorrat sind Annahmen.

### Stadt Zürich: Bewohnbar, Höhe ab dem Boden, Hofgebäude (25. Dezember 2026, Abnahme)

Gemessen an 109 Parzellen (die 84 von vorher und 25 neue), vorher (d1ecae6) und nachher:

| | vorher | nachher |
|---|---|---|
| Grundrisse, in denen ein Raum oder eine Tür nicht mit 0.80 m erreichbar ist | 124 von 212 | 0 von 212 |
| Häuser mit falscher Höhe in der Prüfliste (über 6 cm neben der Messung) | 242 von 255 | 0 |
| Häuser über der zulässigen Höhe | 4 (bis 18.27 statt 18 m) | 0 |
| Dachfenster in einem Dacheinschnitt | 23 | 0 |
| Fenster über die Hausecke | 3 | 0 |
| Varianten, in denen ein Haus nebenan fehlt | 7 | 0 |
| «Angebaut an» ohne Berührung | 2 | 0 |
| Häuser ohne Keller | 92 | 0 |
| Wohnen über 50 m² | 379 von 2'003 | 117 von 2'024 |
| Räume länger als 1 : 2.2 | 24.1 % | 19.5 % |

Grundriss an 84, 82 und 46 von 100, 100 und 55 Häusern (vorher 84, 83 und 45). Die Wohnfläche der gemeinsamen Grundrisse
sinkt um 1.3 bis 1.9 % («Realistisch» 59'278 auf 58'512 m²): die Spalten zählen nicht mehr, und einzelne Loggien fallen weg.

  * Begehbarkeit (`zeile-gang.ts`): je Raum ein Raster von 5 cm, davon alles, was 0.40 m von Wand, Treppe und Einschnitt
    entfernt ist; übrig bleiben muss ein Stück, das jede Tür, jede Treppe und jeden Aussenraum berührt. Der Durchgang von
    0.80 m ist eine Annahme der Studie. Geprüft wird erst, wenn die übrigen harten Regeln halten, je Umriss einmal
    (Zwischenspeicher). Loggia, Einschnitt und Lukarne entstehen nur, wo der Raum ganz bleibt; die Treppe in die Galerie
    probiert bis zu 40 Lagen; ein Zimmer nur durch ein anderes Zimmer ist ausgeschlossen. Was schmaler als 1.0 m ist
    (`spaltFlaeche`), steht nicht in der Hauptnutzfläche, und ein Hinweis nennt die Fläche.
  * Höhe (`huelle-q.ts`, `hang-q.ts`): § 280 Abs. 1 PBG in der Fassung bis 2017 misst «auf den darunterliegenden gewachsenen
    Boden». Der tiefste Boden unter dem Umriss kommt aus dem Raster des Bundes, alle 20 cm entlang der Fassade; gerechnet
    wird mit dem tiefsten im Baufeld, danach nachgemessen. Niveaulinien der Baulinien (Abs. 2) sind nicht geladen.
  * Hofgebäude: eigene Kote aus dem Boden im Hof, eigener Keller, höchstens 7 m ab dem tiefsten Boden. Hat die Parzelle
    keine Strassenfront, steht der Zugang (§ 237 Abs. 1 PBG) mit der Fläche, die daran hängt, unter «Mit dem Bauamt klären».
  * Nachbarn: «angebaut» nur, wo die Fassade auf mindestens 1 m Länge höchstens 0.6 m vor dem Nachbarhaus liegt, sonst der
    gemessene Abstand. Häuser bis 10 m jenseits
    einer Gasse sind mitgerechnet; ob der Gebäudeabstand über die Strasse gilt, ist eine Frage ans Bauamt.
  * Wohnen über 50 m² gibt Fläche an Zimmer oder eine weitere Wohnung ab; über 60 m² ist der Plan ausgeschlossen. Dazwischen
    und bei Zimmern über 1 : 2.2 zieht die Bewertung (`guete`) Fläche ab, wählt also die andere Teilung nur, wo sie fast
    gleich viel bringt. Alle drei Zahlen sind Annahmen.
  * Rechenzeit: an 18 Parzellen 357 Sekunden vorher, 364 nachher (Prozessorzeit). Sind «Realistisch» und «Maximal» dasselbe
    Haus (13 von 100 Parzellen), wird der Grundriss nur einmal gesucht, wo alle Varianten in einem Durchgang rechnen (`planen` in
    `plan.ts`); auf der Seite der Studie rechnet jede Variante weiterhin für sich, nebeneinander.
  * Offen: kein Grundriss mehr an Z033, Q06 und Q10 («Maximal») und Z054 («Realistisch»), dafür neu an Z080,
    Z024, Q07 und Q09; die Treppe in den Keller ist nicht gezeichnet; Hofgebäude haben keine Grundrisse, auch das Haus
    an der Strasse nicht, wenn eines dazugehört.

### Stadt Zürich: Fenster, Dach und Bericht wie in Wirklichkeit (25. Dezember 2026, dritte Abnahme)

Gezählt an denselben 124 Prüfparzellen (292 Häuser in drei Varianten), vorher f331fa0:

| | vorher | nachher |
|---|---|---|
| Häuser mit Grundriss | 233 | 235 |
| davon mit einem Fenster unter 3.5 m vor einem fremden Haus | 25 | 0 |
| davon mit einer Tür unter 2.00 m lichter Höhe (gemessen am gezeichneten Dach) | 76 | 0 |
| davon mit einer Treppe unter 2.00 m am Austritt | 97 | 0 |
| Dächer mit derselben Ebene in zwei Stücken | 105 von 229 | 4 von 231 |
| davon mit einer Lukarne oder einem Dachfenster auf der Naht | 39 | 0 |
| Wohnfläche der gemeinsamen Grundrisse | 170'070 m² | 168'583 m² |

Neu mit Grundriss: Z074 («Realistisch», «Maximal», mit zwei Estrichgeschossen) und ein weiteres Haus «Mit Zustimmung»; ohne: Q19 («Mit Zustimmung»).

  * Freie Sicht (`zeile-sicht.ts`): im Lot zur Fassade, über die ganze Breite des Fensters, bis zum nächsten fremden Haus der
    Vermessung. Ein Mass nennen weder PBG noch BZO (nachgelesen: § 302 Abs. 2 PBG verlangt Fenster, die «ins Freie führen»); 3.5 m ist
    der kantonale Mindestabstand (§ 270 Abs. 1 PBG) als Annahme. In jedem Geschoss gleich: wie hoch das Haus nebenan ist, weiss die
    Rechnung nicht überall, ein niedriger Anbau sperrt darum auch oben. Die Achse bleibt der Suche erhalten, ohne Glas: an ihr
    teilen Wände, dahinter liegt ein Bad, Reduit oder das Treppenhaus. Eine Lukarne ohne freie Sicht entfällt. 22 Grundrisse haben ein
    Treppenhaus ohne Fenster in jedem Lauf; der Hinweis sagt es.
  * Stehhöhe (`zeile-kopf.ts`): Türen nur, wo ihre ganze Fläche 2.00 m hoch ist; eine Treppe in das nächste Geschoss nur, wo ihr
    ganzer Grundriss es dort ist (strenger als nötig: die unteren Stufen liegen tiefer). Über dem Zwischenpodest unter der Traufe
    gemessen ab 0.30 m vor der Wand; reicht es nicht, wird das Treppenhaus tiefer (`wendePlatz`).
  * Estrich statt Wohnung (`estrichPlanen`): das erste Dachgeschoss ist an acht statt einem Haus ganz Estrich, das zweite an 47
    statt 21. Vier Häuser verlieren dadurch 35 bis 95 m² Wohnfläche; eine Treppe an anderer Stelle fand die Suche nicht.
  * Dachflächen (`ebenen` in `form-q.ts`): Stücke derselben Ebene werden vereint. Die vier übrigen Dächer liegen über zwei
    Fassaden mit einem Knick von 0.5 bis 1.1°: zwei Ebenen, zu Recht.
  * Bericht: bis er die Stadthäuser zeichnet, gibt es ihn in den Quartiererhaltungszonen nicht (kein Knopf in Studie und CALC, kein
    Druckbefehl; die Adresse direkt geöffnet zeigt einen Satz).
  * Quartierplan (§§ 123, 126, 128 und 129 PBG gelesen): Landumlegung und Erschliessung; Höhen und Dach nur, wo mit ihm
    Sonderbauvorschriften oder ein Gestaltungsplan festgesetzt sind.
  * Steilhang (alle Gemeinden): die Aufschüttung am Eingang steht in Ansicht, Befund und Prüfliste mit derselben Zahl
    (`erde-eingang.ts`; Stäfa, 54 %: 3.44 m, vorher 3.44 und 2.6). Auch das Glas des Attikas wird gegen das Gelände geprüft.
  * Beschriftung: «Estrich» unter dem First nur, wo die Schrift zwischen die Schrägen passt, sonst in der Zeile darunter; Koten im
    Fassadenschnitt weichen einander aus (`kotenStapeln`), auch im Planset.
  * Offen: Höhe der Nachbarhäuser in der Sicht; Brandschutzabstände stehen weiterhin als Frage ans Bauamt da.

### Stadt Zürich: Treppen, Lukarnen und Möbel wie gebaut (25. Dezember 2026, vierte Abnahme)

Gezählt an denselben 124 Prüfparzellen, vorher 0741ddf:

| | vorher | nachher |
|---|---|---|
| Häuser mit Grundriss (von 292) | 235 | 235 |
| Grundrisse mit falsch gezeichneter Treppe in der Wohnung | 64 | 0 |
| Schnitte B–B mit der obersten Kote über dem gezeichneten First | 35 von 231 (bis 2.60 m) | 0 |
| Grundrisse mit einer Lukarne, hinter der kein Raum liegt | 46 | 0 |
| gezeichnete Lukarnen | 838 | 681 |
| Häuser, deren Titel die Schätzung statt der gezeichneten Fläche nannte | 151 | 0 |
| Dachgeschosse, ganz Estrich, mit Lukarnen | 8 | 0 |
| Betten über einer Wand / vor einer Tür oder in ihrem Flügel (von 4'200) | 319 / 63 | 0 / 0 |
| Grundrisse mit Glas unter dem gezeichneten Gelände | 32 | 0 |
| Grundrisse mit einem Mauerblock über 0.3 m² | 4 | 0 |
| Räume mit einem Wandstummel, der nichts trennt | 92 | 0 |
| Grundrisse mit fehlender oder halber Wand zwischen zwei Räumen | 174 | 0 |
| Grundrisse mit einem Dachfenster in einer Lukarne | 20 | 0 |
| Wohnfläche der 234 gemeinsamen Grundrisse | 170'818 m² | 170'602 m² |
| Wohnungen mit eigenem Aussenraum | 2'047 von 2'230 | 1'982 von 2'242 |

  * Treppe in der Wohnung (`zeile-stiege.ts`): wer sie setzt, hält Lauf (einer oder zwei mit Wendepodest), Richtung und Stufen fest;
    Grundriss, das Geschoss darüber und die Prüfung lesen nur das. Vorher zeichnete der Plan jede als zwei Läufe in eine Richtung.
    Annahmen: Steigung höchstens 18.5 cm, Auftritt 26 bis 30 cm. Unten steht man mit 0.80 m vor der ersten, oben hinter der letzten
    Stufe, sonst gibt es sie dort nicht.
  * Lukarne nur, wo man mit 0.80 m hineingehen kann (`lukarnenZuteilen`); sie fehlt dann in jeder Zeichnung, weil alle dieselbe Liste
    lesen. Der Raum dahinter bekommt ein Fenster in der Dachfläche, das ganz vor ihm liegt. Ein Dachgeschoss, das ganz Estrich ist,
    trägt keine und höchstens ein Dachfenster von 0.78 × 0.98 m.
  * Möbel (`zeile-moebel.ts`): nichts liegt über einer Wand, vor einer Tür oder in ihrem Flügel; ein Bett lässt 0.80 m von der Tür in den
    Raum frei, wenn es geht bis ans Fenster. Der doppelte Wandstummel an Z012 war eine Lücke von 7 cm zwischen zwei Stücken
    desselben Zimmers (`streifen` in `zeile-wohnung.ts`): sie sind jetzt eines.
  * Fenster am Hang (`glasUeberErde`): gemessen über die ganze Breite statt in der Mitte, 0.15 m über dem Gelände, mindestens 0.60 m Glas,
    sonst kein Fenster. Schon die Suche rechnet nur mit diesem Glas. Ein Sitzplatz braucht eine Fenstertür, kein Fenster mit Brüstung.
  * Zwischen zwei Räumen steht immer eine ganze Wand (`waendeSichern`). Nicht verlangt, beim Ansehen der Bilder gefunden: neben der Diele
    fehlte sie an 174 von 235 Grundrissen oder war halb so stark. Die Wohnfläche ändert das kaum.
  * Was zwischen Wänden dicker als 0.24 m voll bliebe, nimmt der Raum daneben, sonst ist es ein Schacht (`schaechteSetzen`).
  * Schnitte: die oberste Kote steht am First, den der Schnitt zeichnet (B–B und A–A); der leere Raum über dem obersten Geschoss heisst
    «Estrich».
  * Eine Wohnfläche: ist ein Grundriss gezeichnet, nennen Titel, Tafel und Kennzahlen seine; die Schätzung (77 %) steht als Vergleich da.
  * Pläne im Verfahren: ein Gestaltungsplan oder Quartierplan in öffentlicher Auflage, festgesetzt oder in Genehmigung heisst «noch nicht
    rechtskräftig, vor dem Projekt beim Bauamt klären», nie «Es gilt» (Maur, Kehlhofstrasse 22).
  * Offen: eigener Aussenraum fehlt 65 Wohnungen mehr, meist im Erdgeschoss, wo das Gelände höher liegt als der Boden und ein Sitzplatz eine
    Abgrabung bräuchte (Art. 10 BZO lässt sie für Gartenausgänge zu; gezeichnet wird sie noch nicht). Z025 («Realistisch») hat keinen
    Grundriss mehr, Q19 («Mit Zustimmung») neu einen. Die Haustür liegt an 21 Häusern mehr als 0.50 m über oder unter dem Gelände, mit
    Stufen in der Ansicht. Steigung und Auftritt der Treppe in der Wohnung sind Annahmen.

### Stadt Zürich: Bad, Wohnungstreppe und Laden (26. Dezember 2026, fünfte Abnahme)

Gezählt an 137 Prüfparzellen, vorher 9fe2090, mit eigenen Messungen am gezeichneten Grundriss:

| | vorher | nachher |
|---|---|---|
| Häuser mit Grundriss (von 328) | 260 | 261 |
| Wohnungen ohne Raum für ein Bad | 4 | 0 |
| Wohnungen ohne gezeichnetes WC | 195 von 2'475 | 0 von 2'478 |
| Wohnungen ohne ganzes Bad (WC, Lavabo, Dusche oder Wanne in einem Raum) | 515 | 0 |
| Apparate ohne 0.55 m Platz davor | 1'658 | 0 |
| Wohnungstreppen, die oben nicht ankommen | 2 | 0 |
| Häuser, deren Laden als Wohnfläche galt | 28 | 0 |
| Hauptnutzfläche der 260 gemeinsamen Grundrisse | 187'833 m² | 187'638 m² |

  * Bad (`zeile-bad.ts`): gesucht wird an allen Wänden zugleich, die Wanne vor der Dusche; geht nicht alles auf, zuerst WC und Lavabo.
    Masse: WC 0.40 × 0.60 m, Lavabo ab 0.50 × 0.40 m, Dusche ab 0.80 × 0.80 m, Wanne ab 1.60 × 0.70 m, davor 0.60 m, Weg 0.55 m
    (Annahmen, in Anlehnung an DIN 18022). An der Fassade stehen Lavabo und Dusche nur, wo man aufrecht steht.
  * Die Badtür sass in der Mitte einer kurzen Wand und nahm beide Ecken. Sie rückt jetzt (`badTueren`): damit sind 478 der 515
    Bäder ohne anderen Grundriss ganz. Nie an ein Zimmer, wenn es das einzige Bad ist, nie vor die Wand der Küche. Reicht das nicht, geht sie in die Diele auf, wo sie
    keiner anderen Tür in die Quere kommt. Was danach kein ganzes Bad ist, heisst WC (94 Räume), nicht «Du/WC».
  * Die Suche um das Treppenhaus (`zeile-ecke.ts`) sucht ein zweites Mal mit dem Bad als Bedingung, wenn am fertigen Geschoss nur das Bad
    fehlt. Von den 260 Grundrissen haben 11 weniger Fläche als vorher; in jedem davon hatte eine Wohnung kein ganzes Bad, das sich durch
    Rücken der Tür hätte retten lassen (grösster Verlust: 72 m²).
  * Wohnungstreppe: teilt sich das zweite Dachgeschoss nicht auf zwei Wohnungen, kommt eine Treppe weg und ihre Fläche geht zurück an den
    Raum, aus dem sie geschnitten war (`treppeEntfernen`).
  * Laden oder Büro: `ZeilenProjekt.laden`; Titel, Tafel, Bauprojekt, Grundriss und Bericht nennen Wohnungen und Laden getrennt.
  * Im Schnitt B–B fehlt ein Raumname, wo der Schnitt nur die niedrige Schräge trifft; auf dem Handy steht der Nordpfeil unten rechts.
  * Offen: der Laden hat keine eigene Tür zur Strasse (Zugang nur vom Podest). Ein Bad am Wohnen statt an der Diele kommt vor.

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
  * Seit dem 24. Dezember gilt das nur, wo der Sitzplatz ebenerdig ist; sonst Balkon oder Loggia (`aussenplatz.ts`,
    Reihenfolge und Masse im Kopf der Datei).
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

## Begehbarkeit (24. Dezember)

Eine unabhängige Abnahme gab keinen Fall frei: an vier Prüffällen führte die gezeichnete Haustür auf das Zwischenpodest
oder in den Technikraum, in Kloten, Maur und Lachen verstellte die Küchenzeile das Wohnen. Seither gilt:

  * **Geteiltes Wohnen**: teilt der Korridor das Wohnen in zwei Teile (Lachen, Häuser B bis G: 23.3 von 67.4 m² vor dem Treppenhaus), zeichnet der Plan
    beide (`ringe` in `raum.ts`); mit nur dem grössten Umriss stand der Rest als graue Wand da.
  * **Die Prüfung** (`projekt/begehbar.ts`) glaubt dem Planer nichts und liest nur, was gezeichnet ist: Räume, Türen,
    Fenstertüren, Läufe, Podeste, Lift, Küchenzeilen, Apparate, Möbel. Raster 5 cm; ein Quadrat läuft mit 0.90 m durch das
    Haus, mit 0.70 m durch die Wohnung (schmalste Tür), mit 0.60 m zwischen den Möbeln (Annahmen). Haustür 1.00 m und Gänge
    1.20 m (§ 305 PBG), Läufe 1.20 m (VKF 16-15), 2.10 m über Treppen (bfu 2.007), gemessen ab 0.30 m vor der Aussenwand
    (Annahme: näher geht niemand; die Höhe an der Wand nennt «Treppe unter der Schräge»). Das Ergebnis ist ein harter
    Befund «Jeder Raum ist begehbar».
  * **Der Eingang** (`projekt/eingang.ts`). Zwei Läufe zu neun Steigungen, das Zwischenpodest an der Rückseite auf 1.50 m,
    darunter 1.30 m licht: dort kommt niemand hinein. Steht das Treppenhaus am Ende des Hauses, führt die Tür an der
    Stirnseite auf das Geschosspodest (Bülach, Lindengartenstrasse, Dietlikerstrasse, die sechs Häuser in Lachen). Mitten im
    Haus führt ein Eingangsraum von 1.20 m neben den Läufen hindurch, nur im Erdgeschoss, aus der Wohnung, die weniger
    verliert (Neubrunnenstrasse, Tägernhügel, Kehlhofstrasse). Das Gelände davor wird bis zur Schwelle eingeschnitten, bis
    1.00 m; liegt es tiefer, zeichnet die Ansicht eine Aussentreppe.
  * **Der Grundriss.** Küche in 0.60 m Tiefe mit 1.20 m Arbeitsgang, gerade, mit freiem Ende oder über Eck, nahe an der
    Steigzone; ein Nebenfenster dahinter bekommt 1.10 m Brüstung. Findet sie keine Wand, geht das Bad an einer anderen Seite
    auf. Reduit höchstens 2.40 m breit, der Rest gehört zu Essen/Küche. Unter dem Schrägdach liegt das Podest eine Stufe
    tiefer (acht und zehn Steigungen), wo sonst der Kopf anstösst. Der Aufbau über der Treppe im Attika steht auch in
    Ansicht, Axonometrie und Schnitt B–B; dieser zeigt das Treppenauge. Wege im Lageplan führen um die Häuser.

Unterbrüche mit der alten Haustür (Stand d69ea8b, alle Varianten samt Aussenwänden) und seither, dazu die Hauptnutzfläche
des Projekts «realistisch», gerechnet:

    Prüffall                      Unterbrüche      HNF m² vorher  nachher
    Lindengartenstrasse 6         300 → 0          412            412
    Neubrunnenstrasse 15          1'311 → 0        1'586          1'580
    Dietlikerstrasse 50           239 → 0          312            306
    Tägernhügel 7                 173 → 0          237            234
    Kehlhofstrasse 22             273 → 0          494            491
    Alte Winterthurerstrasse 5    152 → 0          182            182
    Parzelle 151, Lachen          nicht gezählt → 0  2'581        2'604

Weniger wird es durch den Eingangsraum (5.7 m² je Treppenhaus im Erdgeschoss, ein Teil kommt vorne zurück) und das Entrée
(rund 2 m² je Wohnung, jetzt Verkehrsfläche). Am meisten verliert «Mehr Zimmer» an der Lindengartenstrasse (452 → 412 m²):
das separate Bad und der Vorraum ersetzen eine Nische von 5.40 × 1.07 m hinter dem Zimmer, die als Wohnen zählte und die
niemand möblieren konnte.

Offen: der linke Eingang der Neubrunnenstrasse 15 liegt 1.1 m über dem Gelände, die Aussentreppe davor ist nicht
hindernisfrei; Velo- und Kinderwagenraum fehlen. (Das Dachgeschoss: nächster Abschnitt.)

### Dachgeschoss und Attika ganz genutzt (24. Dezember, zweite Runde)

Befund: an der Neubrunnenstrasse 15 mit Satteldach standen 254 m² Dachgeschoss (berechnet) als «nicht geplant» da, das nördliche
Treppenhaus samt Lift führte ins Nichts; am Tägernhügel 58 m²; in Lachen vier Felder im Attika von Haus A. Der Grund: die Muster
der Vollgeschosse stellen Zimmer hinter das Treppenhaus, und dort liegt oben die Schräge oder die Terrasse.

  * **Suche statt Muster** (`projekt/dachplan.ts`). Das Feld einer Wohnung ist zuerst ganz Wohnen; daraus werden Zimmer an der
    Traufe, übereinander am Giebel oder vor dem Treppenhaus geschnitten, dann Bad, WC ab 4.5 Zimmern, Reduit. Es bleibt, was
    von der Wohnungstür aus überall erreichbar ist. index.ts prüft die besten mit Fenstern, Küche, Entrée, Bad und Aussenraum und
    nimmt die mit der meisten Fläche und den meisten Zimmern (Gewichte in `WERT`, Annahmen). Beginnt das Attika erst hinter dem
    Geschosspodest (Lachen verdichtet, Haus B), reicht das Podest hinein.
  * **Aussenraum im Dach.** Loggia im Giebel oder Dacheinschnitt: die Brüstung ist das Dach selbst, 1.00 m über dem Boden, die
    Tür 2.10 m hoch; bei 30° liegt er 0.57 bis 3.34 m hinter der Fassade und kostet nur das letzte Stück Wohnfläche. Kein Balkon.
  * **Breite der Aufbauten** (im Wortlaut gelesen, Feld `dachaufbau` der Bauordnungsdatei): Kloten Art. 20, Lukarnen und
    Einschnitte zusammen ein Drittel der Fassade, in den zweigeschossigen Wohnzonen die Hälfte; Maur Art. 39 Abs. 4 und 5 die
    Hälfte, nur im ersten Dachgeschoss. Sonst ein Drittel nach § 292 PBG (alte Fassung) ohne Einschnitt, als Annahme; in Kernzonen
    nie. Jede Wohnung nimmt höchstens den Anteil bis zu ihrem Ende der Fassade.
  * **Lift bis ins Dachgeschoss** (mehr als acht Wohnungen): der Schachtkopf steht 3.40 m über dem obersten Boden (Annahme) und ist
    als technischer Aufbau gezeichnet.
  * **Zeichnungen.** Geländer nur, wo eine Wohnung auf die Terrasse tritt, in Ansicht und Axonometrie aus `terrassenGelaender`.
    Eckloggien mit Stütze 0.40 m. Balkon auf der Achse seiner Tür, kein Fenster angeschnitten. Die Axonometrie schaut aus der
    Richtung mit Hauseingang, Lukarnen und Loggien; Loggien und Einschnitte sind auf ihre Öffnung zugeschnitten.

Hauptnutzfläche «realistisch», berechnet (vorher Stand 7165b0f):

    Prüffall                                HNF m² vorher  nachher   Wohnungen
    Lindengartenstrasse 6                   412            412       5 → 5
    Neubrunnenstrasse 15, Satteldach        1'399          1'630     17 → 20
    Neubrunnenstrasse 15, Attika            1'580          1'581     20 → 20
    Tägernhügel 7, Satteldach               234            279       3 → 4
    Kehlhofstrasse 22                       491            489       6 → 6 (Attika 4.5 statt 2.5 Zimmer)
    Parzelle 151, Lachen                    2'604          2'663     32 → 34
    Dietlikerstrasse 50, Bülach             306, 182       gleich    (kein oberstes Geschoss)

Offen: der Winkel am Tägernhügel (25°, 10 m tief) bleibt Estrich, unter dem First sind es keine 2.40 m über der halben Fläche;
Maisonetten kennt das Projekt nicht, sie waren an keinem Prüffall nötig. An der Lindengartenstrasse liegt der Einschnitt auf der
ruhigen Seite im Nordosten: im Südwesten zur Sonne liegt die Strasse.

Rechenzeit: die Suche kostet. Lachen (sieben Häuser, alle Varianten) braucht rund ein Viertel länger als vorher (57 statt 45 s,
nacheinander auf derselben Maschine gemessen). Gemerkt wird je Form, das Bad wird vor Entrée und Küche geprüft.

### Ein Gelände, eine Höhe, eine Erschliessung (24. Dezember, dritte Runde)

Abnahme: ±0.00 stand an der Dietlikerstrasse 50 auf 475.93 (Schnitt A–A) und 475.26 (Ansichten), an der Neubrunnenstrasse 15 auf
457.32 und 457.95, in Lachen auf 407.71 und 408.01; in Maur zeigten drei Zeichnungen drei Gelände. Der Schnitt A–A holte ein
eigenes Profil beim Bund und mittelte daraus den Boden, B–B zeichnete eine Linie 0.30 m unter dem Boden.

  * **Eine Quelle.** ±0.00 ist `koerper.kote` (volumen.ts). Das Gelände ist `gelaendeHoehe` (ort.ts): das Raster des Bundes, sonst
    eine einzige Ebene durch die Höhen der Parzelle. `gelaendeAmHaus` legt das neue Gelände darüber. Schnitt A–A und B–B,
    Ansichten, Axonometrie, Fassadenschnitt, Planset, Lageplan und Parkierung lesen nur das.
  * **Neues Gelände** (`gelaende-neu.ts`, Annahme): am Haus höchstens 1.00 m abgegraben, 1.50 m breit, dann geböscht, vor der
    Haustür bis zur Schwelle; unter Sitzplätzen aufgeschüttet. Ausgezogen, das gewachsene gestrichelt, das grösste Mass
    steht daran. Höhen nach Recht zählen ab dem gewachsenen Gelände.
  * **Keller.** Jedes Haus hat ein Untergeschoss ohne Wohnräume, gezeichnet in Grundriss, Schnitten und Ansichten; darin liegen
    Abstellräume (70 % der Kellerräume, Annahme), Velos und Technik. Als Wohnraum zählt ein Untergeschoss nur, wo es talseitig
    frei liegt (Sockel). Sonst rechnet «Maximal» ohne, in Maur dann mit der höheren Ziffer (Art. 34 BZO).
  * **Lageplan.** Weg von 1.80 m zu jeder Haustür, auf dem eigenen Land, in ganzer Breite neben jedem Haus. Parkfelder quer an der
    Strasse, höchstens über die halbe Front, dann ein Hof mit Fahrgasse. Ab acht verlangten Plätzen wird zuerst eine Tiefgarage
    gesucht: Rampe nach dem Gelände dort (15 %), offen, also nie unter einem Weg, Zufahrt 3.50 m breit und höchstens 35 m lang.
    Ein Feld oder ein Stück Zufahrt mit über 15 % Gefälle zählt nicht (Annahme; Einebnen ist nicht geplant).
    Nichts davon in Gewässerraum oder Uferschutz. Ob Plätze im Strassenabstand oder in der Baulinie zulässig sind, ist nicht
    gelesen.
  * **Lift** je Haus: ab fünf Wohnungen ein Geschoss, ab neun alle zugänglich. In Lachen haben sechs Häuser je drei Wohnungen.
  * **Planset.** Grundriss 1:100 (1:200, wo das Haus länger als 37.6 m oder tiefer als 15.8 m ist), Schnitte aus denselben Daten wie
    auf der Seite, Fassadenschnitt 1:25 in zwei Teilen, Situation so gross, wie sie Platz hat. Der Höhenbezug im Plankopf ist der
    des gezeichneten Hauses. Der Fassadenschnitt trägt bei einem Vollgeschoss die richtige Traufe (Maur stand 3.00 m zu hoch).

Auf dem gemessenen Gelände (`faelle/gelaende`, am 24. Dezember beim Bund geholt), Variante «realistisch»:

    Prüffall                  ±0.00 m ü. M.   HNF m²   Parkplätze gezeichnet, verlangt
    Lindengartenstrasse 6     438.26          412      6 von 6
    Neubrunnenstrasse 15      457.58          1'638    17 von 22
    Dietlikerstrasse 50       475.26          303      5 von 5 (Hof hinter dem Haus; über 15 % Gefälle zählt kein Feld)
    Tägernhügel 7             648.46          279      0 von 5
    Kehlhofstrasse 22         452.60          481      7 von 7
    Bülach                    416.53          182      1 von 4
    Parzelle 151, Lachen      407.93 (A)      2'641    6 von 51 (1.5 je Wohnung, Art. 34 PBR)

Offen: Lachen braucht eine Tiefgarage; ihre Rampe an der Strasse verlangt eine andere Lage der Wege oder von Haus A. Velos und
Kinderwagen haben im Keller Platz, nicht beim Eingang. Die Visualisierung (ausgeschaltet) kennt das neue Gelände nicht.

### Eine Variante, ein Haus (25. Dezember)

Abnahme: Lageplan und Schnitt A–A hingen am Grundprojekt, Ansichten, Axonometrie und Grundrisse an der gewählten Karte; in Uster
empfahl die Studie eine Variante, die sie selbst als nicht begehbar meldete; in Winterthur sagte die Prüfliste «6.0 von 8.1 m,
erfüllt», während der Schnitt talseitig rot war.

  * **Stand** (`projekt/stand.ts`). Jede Aussenwand jedes Szenarios trägt ihre eigene `Variante` mit den Häusern ihres Projekts
    (`varianteZu`): Umriss, Boden, Gelände, Dach, und bei einer Figur auch Baufeld, Flächen und Satz. `standVon` liest die Wahl
    aus der Adresse (`&variante=<Variante>.<Szenario>.<Aussenwand>`); Studie, Grobkosten, Planset und Bericht fragen nur dort. Im
    Bericht heisst eine andere als die empfohlene Variante «gewählt, nicht empfohlen».
  * **Empfehlung.** Eine harte Verletzung (Begehbarkeit, Höhe, Lift, in Schwyz die Wohneinheiten) schliesst sie aus. Geht ein Haus
    mit einer anderen Aussenwand auf, steht es mit ihr da; geht nur eine andere Variante der Studie auf, zählt die, «Maximal»
    zuletzt. Geht keine auf, steht oben «Keine Variante geht auf» mit Regel und Mass.
  * **Begehbar beim Planen.** `wohnungBegehbar` läuft jede Wohnung nach, bevor sie ins Haus kommt, in jedem Geschoss. Die
    Küchenzeile hält 0.13 m Abstand zu jeder Tür, auch zu der in der Wand, auf die sie zuläuft (Ursache in Uster).
  * **Höhe** (`projekt/hoehe.ts`), eine Zahl für Prüfliste, Schnitt und Befund. Wortlaut gelesen im PBG (LS 700.1, Nachtrag 134,
    25. Dezember): § 278 Fassadenhöhe bis zur Oberkante der Dachkonstruktion, bei Flachdächern bis zur Brüstung, ausser sie steht
    1 m zurück; § 280 (Fassung bis 2017) von der Schnittlinie Fassade und Dachfläche auf den gewachsenen Boden darunter; § 281
    Gesamthöhe. Gemessen alle 0.5 m rund um das Haus. Annahmen: Dachfläche 0.20 m, Dachrand 0.30 m über der obersten Decke; das
    Geländer einer Dachterrasse steht 1.00 m zurück (der Befund sagt es, wo es sonst zu hoch wäre). Schwyz: Messweise nicht
    gelesen, Annahme.
  * **Zu hoch am Hang.** Erst steht der Boden tiefer (bergseitig höchstens 1.00 m abgegraben, 0.90 m Brüstung), dann werden die
    Geschosse niedriger (bis 2.70 m, dann 16 statt 18 Steigungen, Auftritt nie unter 29 cm), dann fällt ein Geschoss weg, bei
    mehreren Häusern nur an dem, das zu hoch steht.

Was sich dadurch ändert (Variante «realistisch», ohne gemessene Nachbarn):

    Prüffall                     Gefälle am Haus   Vollgeschosse   talseitige Höhe vorher, zulässig
    Horgen, Rainweg 3            5.7 m             3 → 2           12.97 m, 10.50 m
    Stäfa, Stationsstrasse 32    5.6 m             2 → 1           9.87 m, 8.50 m

Die übrigen Prüffälle halten ihre Geschosse. An zufälligen Parzellen in acht Gemeinden (nicht im Repository) sank die Zahl der
Varianten der Studie mit überschrittener Höhe von 4 auf 0, und keine empfohlene ist verletzt.

Offen: Baumasse eines talseitig freien Untergeschosses und Wohnräume darin, wo ein Vollgeschoss wegfällt (§ 276 Abs. 2 PBG liesse
den Ersatz zu); an steilen Hängen kann «Maximal» weniger bringen als «Realistisch», weil sein tieferes Haus ein Geschoss verliert.

### Türen, Treppen, Fenster und Zugang wie in Wirklichkeit (25. Dezember)

  * **Unter der Schräge** (`dachgeschoss.ts`, `hochVon`). 2.00 m lichte Höhe über jeder Tür in ihrer ganzen Breite und 0.60 m tief
    vor jeder Küchenzeile (Annahme, übliches Türmass). `tuerFuer` in `dachplan.ts` nimmt nur solche Orte, `begehbar.ts` misst nach.
  * **Fenster von Treppenhaus und Keller** (`hausfenster.ts`) werden einmal bestimmt, wenn Haustüren und Gelände feststehen: keines
    im Erdreich (0.15 m darüber), keines am Zwischenpodest im obersten Geschoss. Der Plan zeigt dort nur den Lauf hinab und ein
    Geländer; der Estrich hat eine Klappe im Treppenhaus. Schnitt B–B zeichnet jede geschnittene Wand mit Tür und Fenster.
  * **Fusswege** (`weg.ts`): Belag alle 0.50 m auf dem Raster des Bundes, höchstens 6 % (WHA). Dafür bis 1.00 m abgraben und
    1.50 m aufschütten, auf den ersten 4 m vor der Tür bis 2.50 und 2.00 m (Annahmen). Geht es nicht, eine Treppe 16 / 32 cm mit
    Podest nach 15 Stufen (Annahme), im Lageplan und in der Axonometrie gezeichnet. Kein Weg durch einen Sitzplatz, wo es
    daneben geht. Prüfliste «Zugang»: ab fünf Wohnungen im Haus ist ein Eingang über Stufen verletzt, darunter offen.
  * **Zufahrt**: höchstens 15 % (VSS 40 291 Ziff. 20.5) entlang der ganzen Strecke, bis 1.00 m Erdarbeit (Annahme), nie über eine
    Aussentreppe, und auf der Höhe des Fusswegs, wo beide sich überdecken. Sonst zählen die Plätze dahinter nicht.
  * **Parkplätze**: Felder eben auf ihrer Höhe. Reicht der erste Durchgang nicht, bis zu zwei Drittel der Strassenfront und eine
    Tiefgarage unter Hof und Häusern: sie weicht Treppenhäusern und dem nötigen Keller aus, die Rampe liegt daneben. Stützen und
    Decke sind nicht bemessen.
  * **Wohnen** (`teilen.ts`): über 42, 47, 52 und 58 m² (2.5 bis 5.5 Zimmer, Annahme) gibt es ein Zimmer mit Tür und Fenster ab, die
    Mitte über 6 m vom Glas ein Reduit, Wohnungen über 122 m² eine Kleinwohnung vor dem Treppenhaus. Was sich nicht teilen
    lässt, nennt der Befund «Wohnen in der Grösse der Wohnung» mit Zahl (über dem Anderthalbfachen gilt die Wohnung nicht, siehe
    «Wohnungen, die man bewohnen kann»).
  * **Neubrunnenstrasse 15, linker Eingang**: der Boden bleibt. Der Weg steigt mit 6 % und liegt am Haus bis 0.9 m aufgeschüttet;
    beide Eingänge sind damit stufenlos. Versetzte Erdgeschosse je Treppenhaus sind darum nicht gerechnet.

Gemessen auf dem Gelände des Bundes (Variante «realistisch», vorher → nachher):

    Prüffall               Parkplätze         grösstes Wohnen
    Neubrunnenstrasse 15   17 → 21 von 22     78 → 63 m²
    Tägernhügel 7          0 → 1 von 5        117 → 46 m²
    Bülach                 1 → 3 von 4
    Lachen 151             6 → 51 von 51      78 m² in 2.5 Zimmern → unter 50 m²
    Dietlikerstrasse 50    5 → 2 von 5 (die Zufahrt ging über 30 bis 60 % Gefälle)

Offen: in Lachen erreicht die Feuerwehr die hinteren Häuser nur zu Fuss, wo 3.50 m Breite nicht gehen (der Befund nennt sie; ihre
Richtlinie ist nicht gelesen); die Varianten «Villen» und «Verdichtet» lösen die Parkplätze nicht ganz. Sehr tiefe Häuser behalten
einzelne Wohnen über ihrem Mass. Grosse Parzellen (über 40 Wohnungen) rechnen rund doppelt so lange wie vorher.

### Zufallsprüfung (25. Dezember)

Bis dahin liefen alle Prüfungen an den Prüffällen, und von drei neu gezogenen Parzellen war eine ohne schweren Mangel. Ein
Skript (nicht im Repository, die Parzellen auch nicht) zieht seither je sechs Punkte gleichverteilt über den Wohnzonen von Uster,
Horgen, Winterthur, Stäfa, Kloten, Bülach und Maur, holt die Parzelle (300 bis 3'000 m²) live beim Kanton und rechnet alle
Varianten mit allen Aussenwänden. Gezählt werden Abstürze, harte Verletzungen, Widersprüche zwischen Lageplan, Schnitt,
Ansichten und Prüfliste (Haustüren, ±0.00, First, Höhe), «nicht geplant», «kein Haus» und die Rechenzeit. Je Ursache steht ein
Test mit erfundenem Grundstück in `zufall.test.ts`.

Je Ziehung 42 Parzellen, alle Zahlen berechnet. «Hart» zählt Varianten mit einer harten Verletzung (sie sind nie empfohlen, wenn eine
saubere da ist), «ohne Haus» teilt sich in Strassen- oder Wegparzelle, Zone ohne Ziffer und Baufeld zu schmal. B bis I liefen mit
Zwischenständen, jede mit neuen Parzellen; J ist die frische Ziehung mit dem Stand dieses Abschnitts.

    Ziehung              Varianten  hart  mit Empfehlung  keine Empfehlung  ohne Haus (Strasse/Ziffer/schmal)
    A, Stand vorher            288    49              23                 2  17 (0/2/15; Strassen nicht erkannt)
    A, dieselben danach        303    22              27                 0  15 (4/2/9)
    B                          291    63              28                 1  13 (4/2/7)
    C                          275    65              25                 2  15 (7/1/7)
    D                          236    29              24                 0  18 (5/1/12)
    E                          296    52              31                 3   8 (3/1/4)
    F                          309    29              31                 0  11 (3/1/7)
    G                          312    23              29                 1  12 (4/2/6)
    H                          312    46              27                 2  13 (5/1/7)
    I                          291    27              30                 1  11 (4/0/7)
    J, frisch                  270    15              29                 0  13 (5/3/5)

Kein Absturz und keine harte Verletzung an einer empfohlenen Variante, in keiner Ziehung; die Fälle «keine Empfehlung» sind je
an ihrer Ursache behoben und nachgerechnet. Hauptnutzfläche der Empfehlungen in A zusammen: 12'706 → 14'346 m². Rechenzeit
(Prozessorzeit, vorher und nachher unter derselben Last): Neubrunnenstrasse 15 30.1 → 18.7 s, Lachen 151 166 → 143 s.

Was die Ursachen waren:

  * **Schmales Haus** (`SCHMALHAUS`, volumen.ts): das kleinste Haus mass 10 × 9 m, und an jeder vierten bebaubaren Parzelle stand
    «kein Haus». Hat es keinen Platz, sucht die Studie eines ab 9 × 7.2 m (Annahme), auch mit der kurzen Seite zur Sonne und mit
    weniger Geschossen (über 12 m wächst der Mindestabstand). Wo die Bauordnung den grossen Grundabstand nur «mindestens vor
    einer Fassade» verlangt (Horgen, Ziff. 5.2.1), wählt das schmale Haus die Fassade.
  * **Kein Haus** nennt den Grund ganz: die Parzelle ist zu x % Strasse oder Weg (Vermessung), oder welches Rechteck frei ist,
    dass darin ein Einfamilienhaus stehen könnte (die Studie plant keines) und dass ein Näherbaurecht Breite gäbe (§ 270
    Abs. 3 PBG, im Wortlaut gelesen).
  * **Staffeln am Hang** (`STAFFELN`): ein Haus ab 20 m Länge über mehr als 4.5 m Gefälle wird zu zwei, wenn das höchstens 15 % der
    Ziffer kostet; verlöre das lange Haus ein Geschoss, gilt die Staffelung, die mehr Fläche behält.
  * **Kleineres Haus am Hang** (`HANGHAUS`): steht auch ein einziges Geschoss talseitig zu hoch, wird das Haus kleiner und rückt im
    Baufeld dorthin, wo unter ihm am wenigsten Gefälle liegt.
  * **Stufenloser Zugang**: fehlen höchstens 1.30 m, macht der Weg einen Bogen (`BOGEN`, aussen.ts); sonst rückt der Boden des
    Hauses um höchstens 1.00 m (`stufenlosGestellt`, szenarien.ts), nur wenn danach keine Regel verletzt ist.
    Liegt die Strasse dafür zu weit über oder unter dem Haus, fällt das Attika oder Dachgeschoss weg, wo dann vier Wohnungen
    im Haus bleiben (ab fünf verlangt § 239b PBG den stufenlosen Zugang), und die Studie sagt es. Das kostet Fläche; ein Eingang im Untergeschoss mit Lift ist nicht geplant.
  * **Lift**: zwischen 35 und 36 m Länge ging mit Lift keine Teilung auf, und 20 Wohnungen standen ohne da: dann sind Wohnungen bis
    16 m breit. Bleiben mit Lift weniger als fünf Wohnungen, gilt der Einspänner ohne Lift, wenn er mehr Fläche hat; brächte erst
    das Attika die fünfte, bleibt es weg.
  * **Hinterliegende Parzelle**: stösst sie an keine Strasse, führt der Weg bis an die Grenze, wo Strasse oder Weg am nächsten sind,
    und der Befund «Zugang über Nachbarland» nennt das Wegrecht. Vorher stand das Haus ohne Weg da, und nichts sagte es.
  * **Leere Felder**: scheitert eine schmale Wohnung am Ort (nur Norden), teilt die Belegung breiter. Eine Variante, in der mehr als
    5 % der Hauptnutzfläche leer bleiben, in der ein Haus ohne Grundriss ist oder ein Weg abbricht, steht nur als Satz da.
  * **Begehbarkeit**: Planer und Prüfung legen ihr Raster auf dasselbe Netz, Türen reichen 1 cm in beide Räume, und hinter der
    Wohnungstür prüft auch der Planer 0.90 m.
  * **Attika** mit niedrigeren Geschossen springt 1.50 m statt 1.475 m zurück: sonst fehlten der Terrasse 2 cm.
  * **Raum um einen Raum**: der Umriss hat ein Loch; vorher fehlten im Plan die Wände des inneren.
  * **Rechenzeit**: steht mit der Belegung fest, dass ein Haus einen Lift braucht, wird es nicht zuerst ohne geplant; das Raster
    sucht in einem Durchgang; im Attika ohne Platz für eine Terrasse endet die Suche früher.

Offen:

  * Einfamilienhäuser mit eigener Treppe über die Geschosse plant die Studie nicht. Von den 338 bebaubaren Parzellen der
    Ziehungen B bis J bleiben darum 62 ohne Haus (18 %): dort ist das Baufeld schmaler als 7.2 m.
  * Zonen, für die der Kanton keine Ziffer führt (Winterthur W2G bis W4G: sie steht nur im Zonenplan; Horgen, Teil Hirzel), rechnet sie nicht.
  * Einzelne Varianten neben der Empfehlung verletzen den stufenlosen Zugang; sie stehen rot da.
  * Liegt im Umkreis von 40 m keine Strasse, bleibt das Haus ohne gezeichneten Weg; ein Befund sagt es (eine Parzelle in J).
  * Grosse Parzellen rechnen auf einem voll belegten Rechner weiterhin über 20 s Prozessorzeit (in J sechs, höchstens 35 s).
  * Schmale Häuser geben eher kleine Wohnungen mit 1.5 Zimmern.

### Hülle und Schnitte (25. Dezember, vierte Abnahme)

Gemessen an 40 Lagen (30 gezogene Parzellen, 10 Prüffälle): Dach im Plan gegen Ansicht 2 → 0 Parzellen, flache neben geneigten Dächern
3 → 0, Erde vor der Loggia 5 → 0 (Empfehlungen 4 → 0), Loggiatür 1.40 m hoch 14 → 0.

  * **Ein Dach je Haus**: `architektursprache` machte das kleinere von zwei Häusern zur «Villa» mit Flachdach, nachdem sein
    Dachgeschoss mit Schrägen geplant war. Seither bekommt sie das Dach aus der Planung (`dachJe`) und ändert es nicht.
  * **Planset**: Ansichten und Dachaufsicht je Gebäude, mit allen Häusern der Figur, aus denselben Daten wie die Seite, von hinten nach
    vorn gemalt. Die Striche durch den Plankopf waren Giebelfenster, genau von der Seite gesehen: ein Vieleck ohne Breite mit
    spitzen Ecken. Zwei Reihen in dem grössten Massstab, der aufs Blatt passt, auch 1:150.
  * **3D-Modell**: das Schrägdach aus `dach.ts`, jedes Haus auf seiner Kote, und die Wände schauen nach aussen (vorher sah man durch
    jede Fassade auf die Rückwand).
  * **Schnitt A–A**: liegt die Mitte des Hauses in einer Querwand, rückt die Ebene daneben (`schnittAStelle`). Geht sie durch den
    Liftschacht, steht dort keine geschnittene Treppe.
  * **Erde vor der Loggia**: der Planer kannte nur das Gelände in der Mitte jeder Fassade, vor dem Abgraben. Jetzt misst er entlang der
    Öffnung und mit der Grube, die danach gezeichnet wird; ein Sitzplatz unter dem Gelände (höchstens 0.40 m) wird abgegraben.
  * **Loggiatür**: das Glas eines Zimmers zur Loggia war 1.40 m hoch wie ein Zimmerfenster; jedes Glas zur Loggia ist eine Tür.
  * **Beschriftung**: Masse der Erdarbeit stehen unter der Geländelinie, links der Koten und nie aufeinander (`erdBeschriftung`); die
    Fusszeile des Grundrisses bricht um.

Offen: am steilen Hang (über 1.00 m Abgrabung nötig) bleibt eine Wohnung im Erdgeschoss ohne privaten Aussenraum, wo weder Loggia noch
Balkon frei liegen; der Befund «Privater Aussenraum» sagt es.

### Wohnungen, die man bewohnen kann (25. Dezember, vierte Abnahme)

«Jeder Raum ist begehbar» fragte bis dahin nur, ob irgendeine Ecke eines Raums erreichbar ist, mit 0.60 m zwischen den Möbeln. An
der Dietlikerstrasse 50 liess das Sofa zur Küche 0.2 m, in Bülach stand die Küchenzeile im einzigen Durchgang ins Wohnen.

  * **Eine Regel für den Gang** (`gang.ts`): ein Kreis von 0.80 m (Annahme) läuft jeden Raum in Feldern von 5 cm nach, mit
    Küchenzeile und Möbeln. Er kommt von der Tür vor jede andere Tür, vor jede Fenstertür zum Aussenraum, an Anfang, Mitte und Ende
    der Küchenzeile, und kein Stück ab 1 m² ist abgeschnitten. Räume ohne Wand dazwischen (Korridor und Wohnen) zählen als einer.
    Küche (`kueche.ts`) und Möbel (`moebel.ts`) suchen ihre Lage damit, der Planer verwirft damit einen Grundriss
    (`wohnungBegehbar`), und die Prüfung am Haus misst mit derselben Rechnung nach. `bewohnbar.test.ts` misst unabhängig davon.
    Übernommen aus dem Zweig «stadt» (`zeile-gang.ts`, 90fbcd4): Kreis, Netz, Stücke und Ziele. Beim Zusammenführen legt
    `zeile-gang.ts` sein Netz über die Vielecke (`boden`) und nimmt `GANG`, `Ziel`, `Netz` und `begehen` aus `gang.ts`; seine eigene
    Fassung von `begehen`, `entfernung` und `stuecke` fällt weg. Die Treppe im Raum (`Ziel.treppe`) und `spaltFlaeche` bleiben dort.
  * **Kein Saal** (`saalAb`, teilen.ts): Wohnen über dem Anderthalbfachen von `WOHNEN_MAX` ist eine harte Verletzung, ein Zimmer über
    24 m² auch, hell (15 % Fenster) erst über 28 m² (Annahmen). Der Planer verwirft solche Pläne und nimmt ein anderes Muster oder
    teilt anders. Wo das nicht geht (die Zone begrenzt die Zahl der Wohnungen, Lachen W2: drei je Baute; oder ein Haus ab 18 m
    Tiefe geht nicht auf, Lachen «Verdichtet» mit 57 × 20 und 24 × 19 m), bleibt der Plan stehen, mit der harten Verletzung, und die Variante ist nie empfohlen. Hinter der Wohnungstür bleibt beim Teilen Platz für das
    Entrée.
  * **Das tiefe Haus** (`tiefhaus.ts`): ab rund 19 m Tiefe wird das Geschoss quer geteilt. Ein Gang vom Geschosspodest führt nach
    vorn; hinten und vorn liegen je zwei Wohnungen über Eck, vor dem Podest eine Kleinwohnung, in der dunklen Mitte Gang, Bäder und
    Abstellräume. Das gilt auch im Dach und im Attika. Geht es nicht auf, gilt das ungeteilte Haus, wenn es mehr Fläche bringt.
    Schnittstelle für weitere Spänner: `tiefTeilen(ya, yb, yKern)` gibt Zonen (`Zone`: ya, yb, Vorplatz, Kernkante, Muster) oder null,
    `gangVon` die Räume des Hauses dazu, und `planeTeil(…, zone)` in `index.ts` plant jede Wohnung in ihrer Zone. Wer Drei- oder
    Vierspänner baut, liefert andere Zonen; Räume, Türen, Fenster und Prüfungen lesen nur sie. `belegen(…, vorKern = 0)` teilt die
    Fassade ohne den Bereich vor dem Treppenhaus. Offen: tiefe Häuser mit zwei oder mehr Treppenhäusern (zwischen ihnen hat eine
    hintere Wohnung nur die Rückseite) und Häuser von 18 bis 19 m Tiefe, für zwei Zonen zu flach.
  * **Aussenraum am Wohnen**: lieber ein Zimmer weniger als der einzige Balkon vor dem Schlafzimmer (nie unter 2.5 Zimmer dafür).
    Liegt er doch vor einem Zimmer, nennt es «Privater Aussenraum».
  * **Wege** (`aussen.ts`): zuerst um die Gärten herum, wo es höchstens zwanzig Meter oder ein Drittel kostet und keine Stufe
    dazukommt (Annahme). Kreuzt
    ein Weg einen anderen, mündet er dort ein (`einmuenden`), auf dessen Belag.
  * **Sonne**: der Wohnwert misst am Wohnen jeder gezeichneten Wohnung, an der besten Seite und im Schatten der Nachbarhäuser
    (`sonneAmWohnen`, `mitWohnsonne`). Vorher zählte die Richtung des Hauses: über Eck schaut sie zur ruhigen Seite der Zimmer, und in
    Uster stand «0 % Sonne» über Wohnungen mit dem Wohnen nach Süden.

Gemessen an den sieben Prüffällen und an 35 Parzellen (25 davon aus den Zufallsziehungen), alt 18577d1:

  * alle 209 Varianten (2'248 Wohnungen): verstellte Stellen 1'028, danach 0; Wohnen über dem Anderthalbfachen 196, danach 102, alle
    in Lachen «Villen» und «Verdichtet», rot; kreuzende Wege 41, danach 0.
  * die 35 empfohlenen (237, danach 247 Wohnungen): verstellte Stellen 109, danach 0; Wohnen über dem Anderthalbfachen 22, danach 0;
    Wohnen über seinem Mass (weicher Befund) 65, danach 41; einziger Aussenraum vor einem Zimmer 5, danach 2; ohne Aussenraum 8,
    danach 11, davon zehn im Dachgeschoss; Hauptnutzfläche 19'555, danach 18'746 m² (−4 %, davon 644 m² allein in Kloten, 22 m tief).

| Prüffall, «realistisch» | Hauptnutzfläche vorher | nachher |
|---|---|---|
| Lindengartenstrasse 6 | 412 m² | 413 m² |
| Neubrunnenstrasse 15 (Schrägdach, gemessen) | 1'570 m² | 1'571 m² |
| Neubrunnenstrasse 15 (Attika) | 1'521 m² | 1'506 m² |
| Dietlikerstrasse 50 | 303 m² | 303 m² |
| Tägernhügel 7 | 276 m² | 276 m² |
| Kehlhofstrasse 22 | 463 m² | 463 m² |
| Alte Winterthurerstrasse 5 | 179 m² | 179 m² |
| Lachen, Parzelle 151 | 2'585 m² | 2'544 m² |

Kloten, 29.7 × 22 m: vorher 10 Wohnungen mit bis zu 182 m² Wohnen und 2'329 m², danach 23 Wohnungen mit höchstens 66 m² und 1'685 m².

Offen: eine Wohnung im Dachgeschoss nach Norden bleibt dort Estrich (136 m²); zwei kleine Häuser behalten den Balkon vor dem einzigen
Zimmer, weil die Wohnung sonst keines hätte. Die Rechenzeit stieg um rund ein Drittel (Lachen 104 → 150 s Prozessorzeit für 24
Projekte).

### Freigabe je Variante (25. Dezember)

Bis dahin hielt eine Weiche für alle Parzellen (`HUELLE_GEPRUEFT`) Ansichten, Axonometrie, Dachaufsicht und 3D-Modell zurück, auch wo sie
stimmten. Seither misst `freigabe.ts` jedes fertige Projekt nach und schreibt das Ergebnis an das Projekt (`freigabe: { frei, gruende }`).
Gezeigt wird die Hülle nur mit offener Weiche **und** Freigabe (`huelleFrei`, `huelle-frei.ts`: Varianten, Bauprojekt, Bericht,
Plankopf, Fassung). Die Weiche steht weiter auf aus.

| Regel | gemessen an | Grenze |
|---|---|---|
| Dach | Grundriss, gemalte Dachflächen der Ansichten, Band in B–B und A–A, Schnitt A–A der Seite, Axonometrie, Dachaufsicht, Kote am First | geneigt oder flach gleich, First und Traufe ±5 cm, Neigung ±1°, Richtung ±3°, Schnittband ±10 cm |
| Erde | Geländelinie der Ansicht vor Loggia, Glas, Haustür, Kellerfenster | höchstens 0.15 m |
| Loggiatür | Glas in der Ansicht; im Dach die Tür des Grundrisses | mindestens 1.90 m |
| Wege | der Weg vom Gelände bis in jeden Raum, mit Möbeln (`wegeImHaus`) | 0.80 m im Raum |
| Wohnen | Summe der gezeichneten Raumteile | Anderthalbfaches von `WOHNEN_MAX` |
| Schnitt | gezeichnete Decken (`deckenVon`) und Wände beider Schnitte | jede Decke da, jede Wand steht auf und reicht hinauf |
| Bild | jede Öffnung, Loggia, Lukarne und jeder Balkon auf einer Schnittlinie im Schnitt, jedes Dachteil in der Axonometrie, Fenster und Dachteile des Plans in Ansicht und Dach (`bildpruefung.ts`) | 2 cm neben jeder Kante |
| Weg | gezeichneter Weg gegen Grundstück, Häuser und Gelände (`aussenpruefung.ts`) | ganze Breite auf eigenem Land, ab 1.20 m; neben Treppen 6 %; 1.00 m Abtrag, 1.50 m Auftrag |
| Rampe | Zufahrt, Rampe und Garage gegen Grundstück, Häuser und Gelände (`aussenpruefung.ts`) | 15 %, auf den ersten 5 m 8 %; kein Knick, keine Stufe; 2.30 m am Tor; die Decke unter dem Boden |
| Schutz | ÖREB, «Bezeichnete Gebäude» | kein Neubau |

Die Toleranzen sind Annahmen (5 cm sind im Massstab 1:200 ein Viertelmillimeter). Eine Variante ohne Freigabe ist nie empfohlen
(`haelt`, szenarien.ts); besteht keine, nennt der Satz oben die Gründe. Kosten: 20 bis 90 ms je Variante. Seite, Planset und Freigabe
lesen dieselben Funktionen: `ansichtenVon`, `deckenVon`, `dachaufsicht`.

Was die Messung an Prüffällen und Zufallsparzellen fand, an der Ursache behoben:

  * **Schnitt B–B unter dem Walm**: gezeichnet war das volle Dreieck bis zum First, auch wo die Ebene die Walmfläche schneidet. Jetzt
    das Dach an dieser Stelle, der First dahinter in Ansicht (`SchnittDach.hinten`).
  * **Treppe unter dem Walm**: der berichtigte Schnitt zeigte rund einen Meter lichte Höhe am Austritt ins Dachgeschoss; `kopfhoehen`
    rechnete nur mit der Traufe. Steht das Treppenhaus an der abgewalmten Stirnseite, trägt das frei stehende Haus ein Satteldach
    (der Satz sagt es), in einer Figur bleibt der Dachraum Estrich.
  * **Schnitt A–A durch versetzte Flügel** (Tägernhügel 7, Winkel): das Dach des tieferen Flügels sprang auf das des höheren (+7.28
    statt +5.71). `dachmodell.hoehe` fragt jetzt nach dem Dach eines Hauses.
  * **Wand unter dem First**: ihre Oberkante war gerade, darüber blieb ein Dreieck von 6 bis 9 cm offen.
  * **Bericht beim bezeichneten Gebäude**: er druckte Grundrisse und Wohnungsliste eines Neubaus, den die Studie nicht zeigt.
  * **Beim Zusammenführen** der zwei Zweige verlor Lachen die Tiefgarage (7 statt 51 Plätze): am abgegrabenen Gelände haben auch A EG-1
    und C EG-1 einen Garten, und die Wege darum nahmen der Zufahrt den Platz. Findet sie keinen, gehen die Wege kürzer; ein Garten
    endet am Weg, der ihn quert (`aussen.ts`).
  * Zwei Fassaden derselben Seite im Winkel trugen denselben Schlüssel in der Liste der Ansichten.

Zufallsziehung (48 Parzellen aus Uster, Horgen, Winterthur, Stäfa, Kloten, Bülach, Maur und Zürich, live geholt): 10 ohne Haus (3 sind
Strassen, 4 ohne lesbare Ziffer: Hirzel und W4G, W3G in Winterthur, 2 zu schmal, 1 ohne Baufeld), 38 mit Haus. 37 haben eine
Empfehlung, alle 37 sind freigegeben; eine Parzelle hat keine, weil der Zugang nicht stufenlos wird. Von 346 Varianten sind 337
frei, die neun anderen haben ein zu grosses Wohnen (auch rot).
Gegenprobe: dieselbe Messung am Stand 18577d1 gibt auf zehn dieser Parzellen 45 von 75 Varianten frei (Loggiatür 1.40 m, Erde bis
0.84 m, Walm, Wohnen); heute 75 von 75.

Offen: an einem Hang von 39 % (Zürich) schüttet der Zugang 4.35 m auf. Der Befund «Keller am Hang» ist weich, die Freigabe hat keine
Regel dafür. Ob eine Zeichnung schön oder das Haus sinnvoll ist, misst sie nicht.

### Ein Aussenraum, der gebaut werden kann (25. Dezember, fünfte Abnahme)

Die Abnahme zeichnete die Wege nach: am Rainweg 3 in Horgen lagen 9.8 von 40.2 m zum Teil beim Nachbarn, ein Weg mit 29 % stand als
glatter Belag da, am Zugang war bis 1.92 m gegraben, die Zufahrt stiess im rechten Winkel auf die Rampe.

  * **Weg in ganzer Breite** (`wegnetz.ts`): die Mitte bleibt überall die halbe Breite von jeder Grenze weg, auch von der Strasse, bis auf
    die letzten 1.80 m. 1.80 m breit (Hauptweg), sonst 1.50 und 1.20 m (Nebenweg, WHA Kap. 1) mit Befund; darunter keiner. Ziel ist
    auch ein Weg an der Grenze, nicht nur die Strasse (Rainweg), mit 10 m Zuschlag (Annahme).
  * **Höhen** (`weg.ts`, `treppenlauf`): so wenige Stufen wie möglich in mehreren Treppen, gerechnet über alle Höhen auf 1.8 cm und 30 cm;
    16 / 30 cm, nach 15 Stufen ein Podest von 1.20 m. Höchstens 1.00 m Abtrag und 1.50 m Auftrag, auch vor der Haustür und auf dem
    Vorplatz (vorher 2.50 und 2.00 m «am Zugang»). Ist der kürzeste Weg zu steil, einer mit Kehre.
  * **Geht es nicht**: zuerst steht das Treppenhaus an einer anderen Stelle (Stirnseite, gespiegelt; `index.ts`), dann rückt der Boden um
    höchstens 1.00 m (`szenarien.ts`). Sonst ist kein Weg gezeichnet, und «Zugang zum Haus» oder «Erdarbeit am Zugang» sind harte
    Befunde: die Variante ist nie empfohlen. Ein Eingang im Unter- oder Obergeschoss ist nicht gebaut.
  * **Wege münden** in frühere Wege und in die Zufahrt, statt daneben her zu laufen. Wo sie auseinandergehen, liegt dazwischen
    höchstens 15 % Quergefälle (Annahme).
  * **Zufahrt und Rampe** (`fahrt.ts`): Kurven mit 3.20 m Innenradius und 4.30 m Breite, Kuppe 20 m, Wanne 30 m, lichte Höhe 2.30 m (alles
    VSS 40 291), auf den ersten 5 m höchstens 8 % (VErV ZH, Anhang 2). An der Schmalseite trifft die Rampe eine Fahrgasse, an der
    Längsseite eine Lücke von zwei Feldern. `garage.rampe.koerper` gibt Fahrbahn, Mauern und Tor als vertieften Körper.
  * **Parkfelder**: quer mit 2.50 bis 2.80 m Breite je nach Fahrbahn davor, an einem Weg ab 3.00 m Belag zurückgesetzt, längs 2.30 × 6.00 m
    (Annahme), Hof auch mit 5.00 m Gasse. Fehlen Plätze, nennt der Satz § 243 und §§ 246 und 247 PBG; Felder im Strassenabstand § 244.
  * **Baulinie** (`baufeld.ts`): eine Linie gilt nur für die Front ihrer Strasse. Liegt auf dem Weg zu ihr eine andere Strasse, gehört sie
    nicht dazu (Uster: 554 von 554 m² gingen ab). Ein kurzer Versatz in der Front (bis 3 m, Annahme) trägt keine 6 m mehr. Verglichen an 420
    gezogenen Parzellen: 25 ändern sich, 24 mit mehr Baufeld, eine mit 3 m² weniger.
  * **Vereinen** (`geometrie.ts`): im Landesnetz brach die Bibliothek an drei Stücken der Zufahrt in Lachen ab, und die Seite zeigte ohne ein
    Wort kein Szenario. Jetzt wird dann um einen nahen Ursprung gerechnet.
  * **Empfehlung**: eine Variante mit weniger als der Hälfte der Plätze steht hinter einer mit mehr (Annahme). In Lachen liegt bei
    «Ausgewogen» ein Sitzplatz, wo die Rampe hinmüsste (9 Plätze); «Familien», derselbe Bau, hat 36.
  * **Aussenraum am Wohnen**: vor einem Zimmer nur noch, wo am Wohnen keiner geht oder die Wohnung unter 2.5 Zimmer fiele.

Gemessen an der Empfehlung, mit demselben Messprogramm vorher (ee4d4e9) und nachher, an 11 Prüffällen und 27 gezogenen Parzellen mit Haus
(ohne die Kernzone in Stäfa); wie viele davon einen Mangel haben:

| | vorher | nachher |
|---|---|---|
| Weg auf mehr als 0.30 m schmaler als angegeben | 8 | 2 (am Tor einer Parzelle, die nur über Nachbarland erreichbar ist) |
| steiler Hang als glatter Weg gezeichnet | 1 | 0 |
| über 1.00 m abgegraben oder über 1.50 m aufgeschüttet | 11 | 1, nicht empfohlen |
| einziger Balkon vor einem Zimmer | 2 | 1 (Wohnen und ein Zimmer gingen sonst nicht auf) |
| keine Empfehlung, weil kein Zugang geht | 0 | 3 (39 %, 54 %, und 1.55 m Abtrag vor elf Wohnungen) |
| verlangte Parkplätze gedeckt | 187 von 308 | 235 von 304 |

Parkplätze an den Prüffällen: Dietlikerstrasse 50 2 → 4 von 5, Bülach 3 → 4 von 4, Neubrunnenstrasse 21 → 22 von 22, Tägernhügel 7 1 von 5 →
0 von 3 (der Weg liegt jetzt in ganzer Breite, wo der Platz war), Rainweg 3 0 von 4 wie vorher (31 % Hang), Lachen 51 → 36 von 51 (die 51
hingen an einer Zufahrt, die im rechten Winkel auf die Rampe stiess).

Was es kostet: Tägernhügel 7 hat zwei grosse Wohnungen statt vier (287 statt 267 m² HNF), weil die Tür nur an der Stirnseite geht; der Winkel
geht dort nicht mehr auf. Eine gezogene Parzelle in Horgen ebenso (2 statt 4). Alle zusammen rechnen rund ein Drittel länger, Lachen gut die Hälfte (auf einem belasteten Rechner gemessen).

Offen: ein Eingang im Unter- oder Obergeschoss; ein Zweispänner mit dem Treppenhaus an der Stirnseite; die Garage von der Talseite in den Sockel;
Plätze auf Parzellen, die nur über einen Weg des Nachbarn erreichbar sind (0 von 18 in Uster, 0 von 6 in Kloten); die Pflichtzahlen der
Bauordnungen (Stäfa, Maur und Horgen gelesen, gerechnet wird mit 1 je Wohnung und 10 % Besuchern).

### Garage im Schnitt, Freigabe mit eigener Rechnung (26. Dezember)

Die zwei Arbeiten zur fünften Abnahme zusammengeführt (eine Liste der Bauteile; ein Aussenraum, der gebaut werden kann), dazu die Sperre für
bezeichnete Gebäude von `main`. Danach drei Dinge.

**Garage und Rampe als Bauteile** (`projekt/garage-teile.ts`). Der Körper der Garage liegt an jedem Haus (`koerper.garage`), wie das neue
Gelände: Schnitt A–A und B–B auf Seite, Planset und Bericht schneiden ihn, die Axonometrie malt den Einschnitt mit Fahrbahn, Mauern, Tor und
Geländer (1.00 m, wo es über 1.00 m hinuntergeht). Wo der Boden offen ist, läuft keine Geländelinie, und es steht keine Abgrabung. Boden,
Decke und Wände 0.25 m (Annahme, nicht bemessen).

**Die Freigabe rechnet selbst.** Bis dahin fragte sie dieselben Funktionen wie die Zeichnung und merkte deren Fehler nicht. `bildpruefung.ts`
sagt aus Plan, Ansicht und Dachmodell, was an jeder Schnittlinie stehen muss, und fragt das Schnittbild Punkt für Punkt; die Axonometrie prüft
sie mit einer eigenen Projektion. `aussenpruefung.ts` misst Weg, Zufahrt, Rampe und Garage an den gezeichneten Linien, mit eigenen Grenzwerten.
Der Test `schnitt-bauteile.test.tsx` stellt dieselben Fragen dem gemalten SVG. Je Regel ein Gegenfall in `freigabe.test.ts`. Kosten rund 50 ms je
Variante; die Bauteile rechnet die Freigabe dafür nur noch einmal.

Was sie fand, an der Ursache behoben:

  * **Garage über dem Boden**: sie lag immer 3.00 m unter dem Erdgeschoss, auch wo das Gelände darüber fiel. In Uster (Prüffall), Bülach und Horgen
    lag ihre Decke 2.5 bis 3.5 m im Freien, in Lachen 0.10 m. Jetzt bleiben 0.30 m Boden darüber (Annahme): sie liegt tiefer, oder sie geht
    dort nicht. Uster hat ohne Garage alle 17 Plätze oberirdisch, Lachen 35 statt 36 von 51.
  * **Garage unter einem Haus** nur noch, wo dessen Keller auf derselben Höhe liegt.
  * **Eine Lukarne im Plan, keine im Dach** (Tägernhügel 7: 6 gegen 5): das Dach begrenzte den Anteil der Lukarnen nochmals auf ein Drittel, wo die
    Bauordnung von Maur die Hälfte zulässt.
  * **Fenster hinter der Küche** (Tägernhügel 7 mit Attika, erst nach dem Zusammenführen): das Rücken auf die gemeinsame Achse schob raumhohes Glas
    hinter die Zeile; die Küche steht dann schon, das Fenster bleibt (`hinterKueche`).
  * **Legende**: «Weg 1.80 m» stand auch, wo 1.20 oder 3.50 m gezeichnet sind (`wegBreiten`).

Gemessen an 11 Prüffällen und 40 frisch gezogenen Parzellen (je fünf aus Uster, Horgen, Winterthur, Stäfa, Kloten, Bülach, Maur, Zürich), 130 Varianten:

| | zusammengeführt | nachher |
|---|---|---|
| empfohlene Varianten, frei nach der neuen Freigabe | 28 von 35 | 35 von 35 |
| Varianten mit einem Widerspruch zwischen zwei Zeichnungen | 5 von 130 (Lukarne im Plan, keine im Dach) | 0 von 130 |
| empfohlene Varianten mit einer Tiefgarage über dem Boden | 4 | 0 |

Die 40 gezogenen: 24 mit Empfehlung, alle frei; 152 von 174 verlangten Parkplätzen. 14 ohne Haus: 5 sind Strassen, bei 8 ist das Baufeld zu schmal
für ein Haus mit Treppenhaus, eine hat 38 % Hang und Fenster 1.07 m im Erdreich. 2 mit Haus, aber ohne Empfehlung: bergseitig wären vor der
Haustür 1.9 und 2.1 m abzugraben. Zwei kürzere statt eines langen Hauses sind dort geprüft, dafür fehlt der Platz. Von den 90 Varianten
sind 74 frei; 13 fallen am Weg (zu tief), 3 am zu grossen Wohnen.

**Mit dem Stand der Stadt Zürich zusammengeführt** (26. Dezember, `origin/main` c9ae124). Von 124 Varianten der Prüffälle und der Ziehung
blieben 122 gleich, zwei verloren 9 und 21 m² (die Suche im Baufeld trifft eine andere Stelle). Was sich still widersprochen hätte:

  * **Erdarbeit am Eingang**: beide Zweige hatten am Zugang ein Feld `erde` mit verschiedener Bedeutung (geplant am Weg; gemessen in der
    Ansicht). Die Ansicht heisst jetzt `erdeBild`, der Text nennt das grössere Mass. An 164 Zugängen zeigt keine Ansicht mehr als erlaubt, ohne
    dass die harte Regel es sagt.
  * **Schnitt A–A der Quartiererhaltungszonen**: seit dem 26. Dezember aus dem Grundriss, siehe unten.
  * **Baulinie**: beide Prüfungen gelten (keine andere Strasse auf dem Weg zur Linie; dahinter liegt ihr Raum).
  * **Zwei Fehlalarme der Freigabe**: im Winkel verglich sie das Dach mit einer Schnittlinie, die am Attika vorbeiläuft, und an einer
    rechtwinkligen Ecke des Wegs rechnete sie 7 statt 6 %.

Offen: ein Eingang im Obergeschoss oder auf dem Zwischenpodest; Einfamilienhäuser mit eigener Treppe (Baufeld schmaler als 7.2 m); die Dachaufsicht
und die Visualisierung lesen die Liste der Bauteile nicht; die
Rampe liegt bis 0.4 m neben einer Hauswand, ob das den Wohnungen im Erdgeschoss zuzumuten ist, misst nichts; Garage und Unterfangung neben
einem Keller sind nicht bemessen.

### Sechste Abnahme: Plan wie Dach, volle Geschosse, Mauern statt Steilböschung (26. Dezember)

Gemessen an allen Prüffällen und den zufälligen Parzellen der letzten zwei Abnahmen, mit einem eigenen Programm am fertigen Projekt und den
gemalten Zeichnungen (nicht mit der Freigabe): je Haus mit Aussenwand einmal gezählt, nur freigegebene Varianten.

| Gemessen | vorher | nachher |
|---|---|---|
| Freigegeben von allen Varianten (Prüffälle und zufällige Parzellen, je einmal) | 93 von 108 | 91 von 106 |
| Empfohlen, jede freigegeben | 35 | 35 |
| Häuser, deren Lukarnen im Plan anders liegen als im Dach | 55 | 0 |
| Vollgeschoss ohne Wohnung | 2 | 0 |
| Loggia im Giebel in der Axonometrie ohne Tiefe und Geländer | 3 | 0 |
| Steiler als 1:1 (gemessen ab 1.2) ohne gezeichnete Mauer, ab 1 m² | 43 (bis 44 m²) | 0 |
| Auftrag am Rand des Wegs über 1.50 m | 5 (bis 1.82 m) | 0 (bis 1.48 m) |
| Schnitt B–B nur durch das Vordach einer Lukarne | 10 | 0 |
| Eingang ohne Pfeil im Erdgeschoss | 25 | 0 |
| Estrich ab 2 m² ohne Türe oder Luke | 6 | 0 |
| Axonometrie, in der eine der zwei Fassaden unter 17° zum Blick steht | 47 | 0 |
| Hauptnutzfläche der empfohlenen Varianten zusammen | 16'759 m² | 16'922 m² |

  * **Dachgeschoss im Plan.** `dachgeschossPlan` rechnete jedes Haus einer Figur für sich, das Dach alle zusammen: im Doppelhaus standen die
    Lukarnen im Plan an anderer Stelle als im Schnitt. Jetzt setzt `dachplaeneSetzen` den Plan mit allen Häusern der Figur, einmal, am
    Grundriss (`Grundriss.dachplan`); jede Zeichnung liest ihn dort. Die Freigabe vergleicht den gemalten Plan mit dem Dach.
  * **Leeres Vollgeschoss.** Zwei Ursachen, beide im Planer: im Erdgeschoss ersetzt der Sitzplatz die Loggia, auch wo die
    Wohnung ihre Masse nur mit ihr hält (jetzt steht sie dann auch dort), und aus einem zu grossen Wohnen schnitt der Planer so viele Zimmer,
    dass Entrée oder Küche keinen Platz mehr hatten (jetzt probiert er eines weniger). Bleibt ein Vollgeschoss ohne Wohnung oder über 5 % der Hauptnutzfläche
    «nicht geplant» (`UNGEPLANT`, Annahme), ist das eine harte Verletzung (`leereGeschosse`, «Jedes Geschoss ist geplant»).
  * **Loggia im Giebel** in der Axonometrie aus der Liste der Bauteile: Öffnung nach dem wirklichen Dachschnitt, Boden, Seiten, Rückwand mit
    Glas, Geländer.
  * **Gelände.** Geböscht wird mit 0.6 bis 1.5 m neben dem Haus, dann 0.85 bis 3.0 m, nie steiler als 1:1 und nie auf fremdem Land. Was so nicht
    ausläuft, hält eine Stützmauer (`projekt/stuetzmauer.ts`: gesucht am gerechneten Gelände, Sprünge ab 0.28 m, 0.25 m dick, nicht bemessen;
    Annahmen). Sie steht mit Mass im Lageplan, in beiden Schnitten, in der Axonometrie, im Planset und unter «Noch offen». `aussenpruefung.ts`
    sucht steile Stellen ohne Mauer. Der Weg misst seinen Auftrag über die ganze Breite.
  * **Schnitt B–B** meidet das Vordach einer Lukarne, oder er geht durch die Lukarne selbst.
  * **Eingangspfeil** hängt nicht mehr am Garten. **Estrich**: Türe vom Podest, vom Gang, aus dem Estrich daneben oder aus der Wohnung, sonst eine
    Luke mit Klapptreppe (`projekt/estrich.ts`); ab 2 m² ohne beides ist es ein Befund «Wege».
  * **Axonometrie**: die Richtung richtet sich nach dem Haus, nicht nach Nord; zwei Fassaden stehen immer mindestens 22.5° zum Blick.
  * **Empfehlung**: nie mehr allein «keine verletzte Regel», sondern im selben Satz, was offen ist: gelöste und verlangte Parkplätze, Stufen
    bis zur Haustür, Zahl der übrigen Punkte unter «Noch offen» (`offenText`).
  * **Handy**: das Wort zur Erdarbeit steht höchstens 2 m neben seinem Mass, sonst die Zahl allein; «Balkon» und Fläche auf zwei Zeilen.
    **Planset**: Holz und Klinker in ihrer Farbe mit Fugen.

Nebenbei: rückt ein Fenster nicht auf die gemeinsame Achse, steht es jetzt allein daneben, statt die ganze Fassade darüber neben der Achse zu
halten (`hausfenster.ts`). Gerechnet wird rund 20 % länger als vorher (Lachen gut 3 Minuten).

Offen: Stützmauern sind gezeichnet, nicht bemessen, und stehen stellenweise 0.3 m neben der Fassade; wo der Weg nicht in ganzer Breite auf
eigenem Land liegt oder ohne Parkplatz bleibt, sagt es der Satz, gelöst ist es nicht; an den Enden einer Mauer bleiben Stellen unter 1 m²,
die im Raster von 0.25 m steiler als 1:1 messen.

### 3D-Modell, Schnitte der Stadt und Bericht bei Ausfall (26. Dezember, sechste Abnahme)

  * **3D-Modell** (`projekt/gltf.ts`, `projekt/netz.ts`): jedes Bauteil aus `bauteile.ts` ist ein Knoten mit Haus, Geschoss, Art, Seite und
    Wohnung; dazu das neue Gelände (offen über Kellern und Rampe), Wege mit Stufen, Zufahrt, Parkfelder, Tiefgarage. Vorher setzte es
    eigene Quader: am Stand davor fallen 60 von 60 freigegebenen Varianten durch, jetzt keine. `modellpruefung.ts` liest die fertige
    Datei wie ein fremdes Programm und schickt Strahlen auf jede Fassade: Glas, Tür, Loggia, Geländer, Balkon, Dachrand, First, Gelände gegen die
    Ansichten. Den Knopf gibt es erst nach bestandener Messung; gebaut und gemessen wird neben der Seite (`modell.worker.ts`, bis vier Sekunden).
    Die Visualisierung hat ihre Quader behalten (`visualisierung/quader.ts`).
  * Was die Messung in den **Ansichten** fand: der Dachrand lief über die bündige Wand des Attikas (Maur), und ein Attika, das auch an der
    Stirnseite zurücktritt, stand über die ganze Länge (Lachen: 37 statt 34 m). Beides folgt jetzt dem Grundriss (`ansicht.ts`).
  * **Schnitte der Stadt** (`projekt/zeile-schnitt.ts`): A–A und B–B schneiden dasselbe Haus mit denselben Öffnungen aus dem Grundriss: Fenster,
    Türen, Loggien, Balkone, Lukarnen, Einschnitte, Dachfenster, Dachrand. Vorher widersprach A–A an 42 von 47 Häusern der Ansicht (Fenster
    ab 0.90 m Brüstung in jeder Fassade), B–B hatte gar keine Fenster. Die Linie A–A liegt, wo sie Fenster und kein Treppenhaus trifft
    (`schnitt-stadt.ts`). Ohne Grundriss steht nur die Hülle da, und der Satz darunter sagt es.
  * **Freigabe der Stadt** (`freigabe-stadt.ts`): eigene Projektion, eigenes Raster für die Wege, gefragt werden die gemalten Bilder. An den
    Prüfparzellen fand sie: eine Rückwand deckte den Flügel davor zu (Q02, Q07, Q19), das Dach lag über einem Lukarnenfenster (Q06), ein
    Giebelfenster stand 0.35 m in der Wand (Q13). Alle 47 Häuser mit Grundriss sind frei.
  * **Flachdach der Stadt**: der Dachrand steht 0.30 m über der Decke, in beiden Schnitten, Ansichten und Axonometrie (Q01: +6.30 gegen +6.00).
  * **Bericht**: fällt eine Abfrage aus, die das Haus bestimmt (Bodenbedeckung, Nachbarparzellen, Baulinien, Wald, Gewässer), ist der Ausfall der
    Titel, mit «Nochmals laden», ohne Blatt und ohne Preis (`lib/bericht/ausfall.ts`). Kosten und Termine sind zwei Blätter; brauchen
    Fussnoten mehr Platz, stehen sie auf einem Folgeblatt; der Schnitt A–A nimmt den grössten runden Massstab, der auch in der Höhe passt.
    Gemessen im gedruckten Bild an elf Fällen und allen Fassungen: vorher 2 bis 5 Blätter je Investorenfassung abgeschnitten, jetzt keines.
  * Die Linie A–A der Stadt liegt quer zur Strassenfassade (`schnittLinie`). An 14 von 47 Häusern lief sie gleichlaufend zur Strasse, weil das
    Haus tiefer ist als breit; zwischen zwei Brandmauern zeigte sie kein einziges Fenster (Q11, jetzt elf und die Haustür).
  * Offen: was hinter der Schnittebene der Stadt liegt, ist nicht in Ansicht gezeichnet.

### Beide Arbeiten zusammen: das 3D-Modell in der Freigabe, neue Bauteile in jeder Zeichnung (26. Dezember)

Gezählt mit der neuen Regel, je Variante einmal (erste Aussenwand); in Klammern die Zahl der Parzellen mit einem Haus:

| Gemessen | Varianten | frei | empfohlen, alle frei |
|---|---|---|---|
| Prüffälle (12) | 38 | 28 | 11 |
| Zufallsparzellen der letzten zwei Abnahmen (24) | 68 | 63 | 24 |
| 24 frische Zufallsparzellen aus acht Gemeinden (19) | 48 | 40 | 16 |
| zuerich-q01 bis q24, Häuser mit Grundriss (`freigabe-stadt.ts`) | 47 | 47 | |

Mit allen Aussenwänden: 266 von 318 frei an Prüffällen und alten Parzellen, 120 von 144 an den frischen. Gesperrt sind die frischen wegen des Wegs (6),
der Rampe (3), Böschung, Gelände vor Fenstern und leeren Feldern (je 2), Dach (1) und Wohnen (1), zum Teil mehrfach.

  * **Regel «modell»** in `freigabe.ts`: jede Variante misst ihr fertiges .glb gegen die Ansichten (`modellpruefung.ts`), nur was sonst
    frei wäre, im Mittel rund 0.5 Sekunden je Variante und Aussenwand, in Lachen gut 2; die ganze Rechnung braucht damit 6 %
    (Neubrunnenstrasse) bis 20 % (Kehlhofstrasse) mehr Rechenzeit. Ohne diese Messung ist nichts frei und nichts empfohlen; der Knopf misst seine Datei nochmals.
  * **Stützmauern** standen im Lageplan, in beiden Schnitten, in der Axonometrie und im Planset, aber nicht im 3D-Modell und in keiner Ansicht: in
    Winterthur sprang die Geländelinie neben dem Haus um 1.17 m und lief als Steilböschung vorbei. Jetzt stehen sie im Modell als Körper von Knick zu
    Knick (die Wiese endet an ihnen), in den Ansichten geschnitten in der Ebene der vordersten Fassade (`Ansicht.mauern`), auch im Planset. Die
    Freigabe rechnet aus der Liste der Mauern nach, wo eine die Ebene quert (`mauernInAnsicht`), und das Modell misst die Krone jedes Stücks. Ein
    Haken in einer Mauer, an dem beide Seiten gleich hoch liegen, fällt weg.
  * **Loggia im Giebel**: in der Ansicht war ihr Glas ein festes Rechteck, 0.35 m neben den Kanten, im Planset war sie eine dunkle Fläche ohne Glas und
    Geländer (auch raumhohes Glas im Giebel trug dort keines). Beide lesen jetzt das Glas des Grundrisses (`DachTeil.glas`).
  * **Zwei Fehlalarme** der Messung, an den Zufallsparzellen gefunden (16 von 106 Varianten): ein Strahl knapp unter dem Anschluss der Wand an das Dach
    traf die Unterseite des Dachs, einer genau auf der Kante eines Dachfensters fiel zwischen Ziegel und Glas hindurch.
  * Offen: im Winkel lag über der Kehle das Dach des anderen Flügels (gelöst, siehe siebte Abnahme). Eine Rampe, die nicht auf dem Boden der Garage endet
    (3 frische Varianten), wird ebenso nur gesperrt. Kleine Mauern neben Weg und Parkfeld laufen in Haken; bemessen ist keine.

### Siebte Abnahme: Fundament, freie Wege, Loggien, Lukarnen, Kehle (26. Dezember)

Gezählt mit den neuen Regeln, je Variante die erste Aussenwand, vorher → nachher; «vorher» ist der Stand 26baf14 mit seiner eigenen Freigabe:

| Gemessen (Parzellen mit einem Haus) | Varianten | frei | empfohlen, alle frei | HNF der Empfehlungen, m² |
|---|---|---|---|---|
| Prüffälle (12) | 38 → 38 | 28 → 27 | 11 → 11 | 7'670 → 7'670 |
| Zufallsparzellen früherer Abnahmen (60) | 175 → 173 | 153 → 152 | 54 → 55 | 24'107 → 24'833 |
| 24 frische Zufallsparzellen aus acht Gemeinden (19) | 50 → 51 | 41 → 43 | 17 → 17 | 6'352 → 6'349 |
| zusammen, alle Aussenwände (91) | 788 → 785 | 645 → 649 | 82 → 83 | 38'130 → 38'853 |
| zuerich-q01 bis q24, Häuser mit Grundriss (`freigabe-stadt.ts`) | 47 | 47 → 47 | | unverändert |

Misst man den alten Stand mit den neuen Regeln, fallen 127 seiner 222 freien Varianten durch, darunter 50 der 82 empfohlenen: meist stand eine
Stützmauer im Weg, auf dem Vorplatz oder in einem Parkfeld. Gesperrt sind nachher (alle Aussenwände, zum Teil mehrfach): Weg 64, leere Geschosse 24, Wohnen 21,
Rampe 19, Böschung 13, Schutz 12, Bild 11, Erde 8, Dach 2. Der Preis: sieben Empfehlungen verlieren einen oder zwei Parkplätze. Die Stützmauern
der Empfehlungen sind 101 statt 183, davon kürzer als 1.60 m 22 statt 77. Lachen auf dem gemessenen Gelände (`freigabe.test.ts`): Empfehlung frei.

  * **Fundamentmauer** (`projekt/fundament.ts`, Art «fundament» in `bauteile.ts`): liegt das neue Gelände nicht über der Unterkante der Bodenplatte des untersten
    Geschosses, steht darunter eine Mauer bis 0.30 m unter den Boden davor, je Meter Fassade abgetreppt (Annahme, nicht bemessen; die Frosttiefe
    rechnet der Ingenieur). Vorher hingen fünf von 116 freigegebenen Varianten im Schnitt bis 1.78 m in der Luft, während Ansicht, Axonometrie und
    .glb je eine eigene Mauer zogen; diese eigenen gibt es nicht mehr. Der Schnitt füllt das Erdreich bis an die Platte. Die Freigabe misst an
    jedem Haus Platte gegen Gelände (höchstens 0.05 m Luft, sonst Mauer) in der Liste und im gemalten Schnitt.
  * **Gelände neben Wegen** (`abgegraben` in `ort.ts`): bis dahin galt an jedem Punkt nur der nächste Belag, quer im Garten entstand ein Absatz
    mit Mauer bis in den Weg. Jetzt gelten die Böschungen aller nahen Beläge zugleich; nur wo der Platz dafür fehlt, bleibt eine Mauer. Nie mehr
    als 1.50 m Auftrag, auch nicht neben dem Eingang.
  * **Stützmauern** (`stuetzmauer.ts`) rücken neben den Belag oder enden davor (`neben`), Enden bis 1.50 m auseinander sind eine Mauer, Stücke bis
    1.60 m Länge und 0.60 m Höhe werden geböscht (Annahme), Stummel, die am Ende abbiegen, fallen weg. Die Freigabe misst die freie Breite des
    Wegs, den Vorplatz und jedes Parkfeld mit den Mauern (`freieBreite`). Im Lageplan verdeckt kein Mass den Pfeil am Eingang.
  * **Wege**: auf dem Vorplatz beginnt keine Stufe, er ist eben (geht es so nicht auf, steigt der Weg dort höchstens 6 %), an einer Ecke liegt ein Podest statt schräger Stufen (`eckpodeste`), und zwei Wege auf verschiedener Höhe liegen
    nie übereinander: der eine sucht sich einen Weg um den anderen herum, sonst ist die Variante gesperrt (`uebereinander`). Mündet ein Weg in einen anderen, liegt er schon daneben auf dessen Höhe, nicht erst an der Mündung (`anschluss`; in Lachen auf dem gemessenen Gelände waren es im spitzen Winkel 0.32 m Absatz, und keine Variante ging auf). Kein Parkfeld liegt unter 0.35 m neben einem
    Weg auf anderer Höhe. **Parkfelder** an der Strasse folgen ihr (längs bis 10 %, quer bis 5 %, Annahme), statt mit einem Absatz von Feld zu
    Feld zu springen.
    Mit Stufen lohnt sich keine Spitzkehre, und ein Weg, der höher als das Erdgeschoss dicht an der Fassade entlangläuft, zählt je Meter vierfach
    (Annahme): sonst stand dort eine Mauer 0.30 m vor den Fenstern.
  * **Loggia und Streifen** (`begehbar.ts`, `gang.ts`): Loggia, Balkon und Terrasse sind kein Durchgang; ein Zimmer, das man nur über eine Loggia
    erreicht, verwirft den Grundriss. Ebenso ein Streifen eines Zimmers oder Wohnraums unter 0.80 m, der länger als 1.00 m ist (`sackstreifen`).
  * **Lukarnen im .glb**: der First jeder Giebellukarne fehlte als Ecke im Netz, über dem Fenster stand ein Dreieck offen (an acht von acht
    Varianten mit Giebellukarnen). `modellpruefung.ts` tastet jetzt Stirn, Giebel und beide Wangen jeder Lukarne ab.
  * **Kehle im Winkel** (`ueber` in `dach.ts`): über der Kehle gilt in Schnitten, Axonometrie und Modell das höhere der beiden Dächer; die Traufkote
    in A–A bleibt die des geschnittenen Hauses.
  * **Bericht**: das Blatt «Varianten» nennt die Hauptnutzfläche der gezeichneten Variante wie alle Blätter (515 gegen 440 m²), und der Satz zum
    Szenario «Familien» sagt, was wirklich fehlt, statt «nur 100 % der Wohnungen».
  * Offen: keine Mauer ist bemessen (die Mauer 0.30 m vor den Fenstern ist seit der achten Abnahme gelöst). Die ausgeschaltete Visualisierung zieht ihren Sockel noch selbst
    (`visualisierung/plan.ts`). An 64 von 785 Varianten geht der Weg nicht
    auf, keine davon ist empfohlen. An zwei Aussenwänden einer Variante liegt der First im Schnitt 6 cm neben dem der Ansicht: gesperrt, nicht gelöst.

### Achte Abnahme: Geländelinie, Schlitze, Schnittlinie, Planset (27. Dezember)

Gezählt an 140 Parzellen, erste Aussenwand, vor und nach der Änderung (HNF der Empfehlungen):

| | Varianten | frei | empfohlen, alle frei | HNF der Empfehlungen |
|---|---|---|---|---|
| Prüffälle (12) | 38 | 27 → 27 | 11 → 11 | 7'670 → 7'653 m² |
| Zufallsparzellen bis zur sechsten Abnahme (88) | 173 | 152 → 152 | 55 → 55 | 24'833 → 24'833 m² |
| siebte Abnahme (24) | 48 | 44 → 44 | 18 → 18 | 7'952 → 7'952 m² |
| achte Abnahme (16) | 29 | 23 → 23 | 9 → 9 | 3'622 → 3'622 m² |
| zusammen (140) | 288 | 246 → 246 | 93 → 93 | 44'077 → 44'060 m² |
| alle Aussenwände | 863 | 717 → 717 | 93 → 93 | |

Weniger Fläche gibt es nur in Uster (1'261 → 1'249) und Lachen (2'284 → 2'278 m²): dort zählt eine Diele jenseits des Korridors nicht mehr mit. Die
Freigabe misst seither mehr: am alten Stand fallen damit 14 der 246 freien Varianten durch, 6 davon empfohlen (Fenster 6, Schnittlinie 4, Schlitz 2, Absatz in
der Ansicht ohne Mauer 2), dazu der Graben an einem Winkel. Alle sind jetzt frei, weil das Haus anders liegt oder gezeichnet ist, nicht weil die Regel nachgibt.
Parkplätze der Empfehlungen unverändert 473 von 632.

  * **Ansicht am Fuss der sichtbaren Fassade** (`ansichten` in `ansicht.ts`): vor jeder Haustür wurde das Gelände bis zur Schwelle ausgeschnitten, auch wenn die Tür 22 m
    hinter der vordersten Fassade liegt; an einem Winkel stand darum ein Graben von 1.36 m mit Mass da, wo der Boden in Wirklichkeit 0.15 m unter der Schwelle liegt.
    Ausgeschnitten und gemessen wird nur noch in der Ebene der Tür. Läge das Gelände der vordersten Ebene höher als am Fuss eines zurückliegenden Flügels, deckte es
    dessen Haustür und Fenster: die Linie springt darum an der Hausecke zurück und läuft an seinem Fuss (`Ansicht.ebenen`), wie ein versetzter Schnitt. Die Freigabe prüft zusätzlich,
    dass jeder Absatz der Ansicht eine Mauer im Lageplan hat und kein Gelände eine Haustür deckt (`mauernInAnsicht`; am alten Stand schlägt sie an).
  * **Schlitze zwischen Stützmauern** (`schlitze` in `stuetzmauer.ts`): ob neben einem Belag geböscht oder gemauert wird, entschied jeder Punkt für sich; ein Streifen dazwischen blieb
    ungeböscht, und zwei Mauern fassten ihn ein (licht 0.20 m, bis 1.31 m tief). Stehen sich zwei Mauern über dem tieferen Boden näher als licht 1.30 m gegenüber, wird der Streifen aufgefüllt; das U
    in Winterthur ist damit weg. Was unter 0.80 m bliebe, sperrt die Freigabe (Annahme). Ein Absatz ab 0.40 m, der für eine Mauer zu kurz ist, wird ausgezogen
    statt stehen gelassen (`STUMMEL`; Stäfa, 0.51 m an der Hausecke).
  * **Schnittlinien** (`schnittAStelle`, `schnittBStelle`): A–A und B–B fragten nur ihr eigenes Haus. Jetzt läuft die Linie in keinem Haus, das sie quert, mehr als 1 m in einer Wand; sonst sperrt die
    Freigabe (`wandLaengs`). Neben dem gemeldeten Winkel (13.50 m) traf es drei weitere freie Varianten, zwei davon empfohlen: 3.75 und 9.00 m in der Wand eines
    zweiten Hauses auf derselben Parzelle.
  * **Planset**: Situation und Umgebung zeichnen die Aussentreppen aus derselben Funktion wie der Lageplan der Seite (`aussentreppen` in `weg.ts`), mit Stufenzahl; der Pfeil steht auf dem Vorplatz, und das Blatt
    schreibt «Zugang nicht stufenlos: …» (`zugangSatz`). Auf dem Blatt der Befunde steht zuerst, was offen oder verletzt ist; vorher fiel es unten weg.
  * **Mauer und Parkfeld vor Fenstern** (`vor-glas.ts`, Annahmen): licht mindestens 0.80 m davor und nie höher über der Unterkante des Glases, als sie davor stehen (45°). Ein Parkfeld sucht sonst eine andere Stelle
    (Stäfa: es stand 2.30 m über dem Boden, einen Meter vor dem Wohnen; jetzt liegt es längs an der Strasse), eine Mauer rückt hinaus (Horgen). Mauern bis 3 m vor der Ebene einer
    Ansicht stehen dort gestrichelt (`mauernDavor`): der Betrachter hat sie im Rücken, bis dahin fehlten sie.
  * **Lachen**: was nur über den Korridor am Wohnen hängt und unter 10 m² gross ist, heisst «Arbeiten» (HNF mit Fenster ab 1.80 m Breite, sonst Diele, VF) und trägt weder Küche noch
    Balkon (`nischenTrennen` in `raum.ts`, Annahme). Der Balkon von Haus A hängt jetzt vor dem Wohnen (12.3 statt 5.2 m²), Haus G hat eine Loggia; das Obergeschoss von Haus B hat 4.5 statt 5.5 Zimmer. Zwei grosse Teile, die sich über den Korridor gegenüberliegen, bleiben ein Wohnen.
  * **Bericht und Texte**: das Blatt «Varianten» schreibt bei einer gesperrten Variante «gesperrt» und den Grund; der Satz zum Zugang nennt die Seite, an der der gezeichnete Weg beginnt
    (`zugangGezeichnet`), nicht das längste Stück Strasse.
  * Offen: keine Mauer ist bemessen, und 0.80 m, 45° vor dem Fenster und 10 m² jenseits des Korridors sind Annahmen. Mauern weiter als 3 m vor der Fassade stehen nicht in
    der Ansicht. Beim gestaffelten Doppelhaus springt der First um 0.05 bis 0.31 m. Lachen bringt 16 von 41 Plätzen unter. In 25 von 288 Varianten findet die Studie keinen
    baubaren Weg: gesperrt, keine davon empfohlen.

### Neunte Abnahme: Mauern um die Ecke, kein Spalt am Haus, ein Bericht, der richtig zählt (27. Dezember)

Gezählt an 164 Parzellen, erste Aussenwand, vor und nach der Änderung (HNF der Empfehlungen):

| | Varianten | frei | empfohlen | HNF der Empfehlungen |
|---|---|---|---|---|
| Prüffälle (12) | 38 | 27 → 27 | 11 → 11 | 7'653 → 7'653 m² |
| Zufallsparzellen (152) | 305 | 267 → 265 | 96 → 96 | 45'382 → 45'382 m² |
| zusammen (164) | 343 | 294 → 292 | 107 → 107 | 53'034 → 53'034 m² |

| freie Varianten, davon empfohlen | vorher | nachher |
|---|---|---|
| Mauer mit Lücke, gemessen wie in der Abnahme | 33, 15 | 2, 1 (0.15 m breit) |
| Mauer mit Lücke, gemessen wie in der Freigabe | 56, 21 | 0, 0 |
| Spalt zur Hauswand, gemessen wie in der Abnahme | 23, 8 | 0, 0 |
| Spalt zur Hauswand, gemessen wie in der Freigabe | 30, 11 | 0, 0 |
| Schlitz zwischen zwei Mauern | 0, 0 | 0, 0 |

Mit allen Aussenwänden: 850 → 846 frei, keine mit Lücke oder Spalt. Neben dem Haus aufgefüllt ist an 39 freien Varianten, kein Glas liegt dadurch im Erdreich. Es sind weniger und
längere Mauern (392 → 318). Zwei Varianten, beide nicht empfohlen, sind neu gesperrt: zwischen Weg und Parkfeld liegen 1.12 m Unterschied, und für eine Mauer dazwischen fehlt der Platz.

  * **M1, Mauer mit Loch** (`projekt/mauer-ecken.ts`, `umDieEcken`): die Linie einer Mauer rückt neben dem Belag um ihre halbe Dicke hinaus. Der gerade Strich zurück auf den Absatz
    streifte die Ecke des Parkfelds, und die Mauer endete davor und begann dahinter neu. Enden bis 1.60 m auseinander werden jetzt verbunden, gerade oder um eine oder zwei Ecken des Belags, auch
    zum Ring um ein Parkfeld, aber nur, wo der Boden dazwischen wirklich springt. Ein kurzes Stück am Ende, das abbiegt, bleibt, wenn dort ein Absatz ist. An 1'500 gestellten Lagen eines
    Parkfelds am Hang: 301 → 1 Lücken.
  * **M2, Spalt am Haus** (`projekt/mauer-haus.ts`): 0.30 m vor der Fassade hob ein Weg das Gelände nur bis unter den Boden des Hauses; dort entstand die Mauer. Wo der tiefere Boden licht
    schmaler als 0.80 m zwischen Mauer und Hauswand läge, wird bis ans Haus aufgefüllt (`graben.anWand`), rundum und um die Hausecke, bis das Gelände ohnehin gleich hoch liegt. Vor einem Fenster
    bleibt der Boden 0.15 m unter der Unterkante, und die Mauer für den Rest rückt hinaus. Alle Zeichnungen lesen es aus `gelaendeAmHaus`. Die Hauswand hält dann Erde: Abdichtung und
    Erddruck stehen unter «Noch offen».
  * **Freigabe** (`aussenpruefung.ts`): `mauerLuecke` fragt um jedes Mauerende alle 0.10 m, ob ein Absatz über 0.40 m gehalten ist, längs auf 5 cm statt 0.60 m Umkreis; `spaltAmHaus` misst Mauer gegen Hauswand.
  * **Bericht**: `befundSatz` zählt eingehaltene, nicht eingehaltene und offene Befunde und nennt die wichtigsten («41 von 54 Befunden eingehalten; 13 nicht: Parkplätze, …»). Der Zugang kommt auf
    jedem Blatt und bei der Baustellenzufahrt aus `bericht/zugang.ts`, also vom gezeichneten Weg. «Nachweise» baut dieselben Blätter wie «Investoren» (es fehlten die Termine), darum stimmen die
    Nummern der Fussnoten. Gestaltungs- und Quartierpläne stehen auf «Baurecht», im Verfahren auch bei den Risiken und den Punkten für die Weiterbearbeitung (`bericht/sondernutzung.ts`).
  * **Seite**: keine Pfade und Dateinamen in Sätzen, eindeutige Schlüssel, Massstab und Masse der Erdarbeit auf dem Handy so gross wie die Koten (rund 11 px statt 3 bis 8), «Aufnahme ansehen» mit 44 px. Zur
    Rechenzeit steht, was gemessen ist: an 164 Parzellen die Hälfte unter 20 Sekunden, eine von zehn über hundert, die längste zehn Minuten.
  * Offen: keine Mauer ist bemessen; 0.80 m, der Absatz von 0.40 m und die Auffüllung bis ans Haus sind Annahmen. An einem Hang mit 54 % bleibt in einer empfohlenen Variante auf 0.15 m ein Absatz
    von 0.54 m ohne Mauer, unter dem Mass der Freigabe. Im Kanton Schwyz lädt der Bericht den ÖREB-Auszug nicht und sagt das. Im Grundriss liegt die Kote am Eingang auf dem Handy über der Nummer der Achse.

### Das Recht am gezeichneten Haus (27. Dezember)

Die Messung kommt aus dem Zweig «formen» (`rechtspruefung.ts`, `rechtMessen`) und liest nur, was gezeichnet ist: Grundriss, Dach, Vermessung und Gelände. Sie ruft weder
Baufeld noch Suche. Am Stand 7a7fc7c hatten 100 von 156 empfohlenen Häusern ein verletztes Mass, das im Kataster oder in der Bauordnung steht, und die Prüfliste hakte es ab.

| Prüffälle und Zufallsparzellen (232 Fälle, 228 Parzellen) | vorher | nachher |
|---|---|---|
| empfohlen | 156 | 155 |
| davon mit einem verletzten Mass | 100 | 0 |
| Hauptnutzfläche der Empfehlungen | 76'613 m² | 70'223 m² |
| an den 147 Fällen, die vorher und nachher eine haben | 72'656 m² | 66'223 m² |

Vorher verletzt (ein Haus kann mehrere haben): Untergeschoss 37, Gebäudeabstand 36, Baumasse 34, Grenzabstand 12, Ausnützung 11, Wohnanteil 4, Höhe 4. 9 Parzellen verlieren ihre Empfehlung, alle waren vorher unzulässig; 8 gewinnen eine. Ein zweites Programm
(Python, aus den Umrissen, ohne eine Zeile der Studie) rechnete nach: vorher 71 von 141 mit Verstoss, nachher keine von 139.

  * **Was gemessen wird:** Ausnützung oder Baumasse (bis Oberkante Dach, mit dem Untergeschoss über Boden, § 258 PBG), Familienbonus, Wohnanteil, Höhe und First, Grenzabstand rechtwinklig vor jeder
    Fassade und über Eck, Gebäudeabstand (§§ 271 und 274: eigener Abstand und 3.5 m), Untergeschoss (§ 293: höchstens 1.5 m sichtbar, dafür höchstens 1.50 m aufgeschüttet, die Böschung vor der
    Grenze aus). Jede Verletzung ist ein harter Befund mit Zahl und Fundstelle, sperrt die Variante (Regel «recht» in `freigabe.ts`) und steht im Titel (`recht-satz.ts`), in der Prüfliste und im Bericht.
  * **Was die Suche ändert** (`volumen.ts`, `plan.ts`): der Gebäudeabstand begrenzt das Baufeld (`baufeld.ts`); der Familienbonus zählt nur in der eigenen Variante «Mit Familienbonus», deren
    Wohnungen ihn verdienen müssen; Dach und Untergeschoss zählen zur Baumasse; ein Haus ragt höchstens 25 cm² über das Baufeld (vorher 500); am Hang wird es kleiner, bis der Keller tief genug sitzt. Danach
    misst `nachRecht` das gezeichnete Haus und sucht es, wo ein Mass oder der Plan nicht aufgeht, wenige Prozent kleiner. Reicht das nicht, steht «Kein zulässiger Vorschlag» mit dem Grund.
  * **Prüffälle** (Hauptnutzfläche der Empfehlung, mit gemessenen Nachbarn): Neubrunnenstrasse 15 1'511 → 1'328 m² (Ausnützung 2'048 → 1'861 von 1'888 m²), Dietlikerstrasse 50 297 → 220 m² (4.92 → 7.00 m zum
    Haus nebenan), Rainweg 3 344 → 161 m² und Tägernhügel 7 287 → 177 m² (Keller), Lindengartenstrasse 6 bleibt bei 423 m². An der Stationsstrasse 32 in Stäfa lässt der Gebäudeabstand kein Haus zu.
  * **Nicht gemessen:** der Kanton Schwyz und die Quartiererhaltungszonen (eigenes Recht, `schwyz.ts` und `huelle-q.ts`); die Prüfliste sagt es. In der Kernzone zeichnet die Studie ohnehin keinen Neubau
    über einem bezeichneten Gebäude.
  * **Offen:** Gewerbe wird nicht gezeichnet; wo der Zonenplan den Wohnanteil begrenzt, wird das Haus darum kleiner (Kloten, 50 %). Anbau an ein Haus auf der Grenze, Baubereiche von Gestaltungsplänen und
    Wohnräume im Hanggeschoss kommen mit «formen». «Maximal» wird nur um das Mass der Ziffer verkleinert, nicht gesucht, bis der Plan aufgeht. Am Hang sperrt die Freigabe mehr Nebenvarianten als vorher, weil
    Stützmauern vor der Auffüllung am Keller stehen. Gesperrte Fälle rechnen länger: bis sieben Verkleinerungen je Haus.
    Ein Loch in der Stützmauer neben einer Aussentreppe findet die Freigabe seit dem 28. Dezember (zehnte Abnahme, unten).

### Zehnte Abnahme: Höhe, Abgrabung, Zürcher Wohnzonen (28. Dezember)

Die zehnte Abnahme fand Häuser, die die Prüfliste abhakte und das Bauamt ablehnt: 7.98 m hoch mit bewohntem Attika, wo Stäfa 7.5 m zulässt; rundum abgegraben, wo Maur, Uster, Winterthur und
Horgen höchstens den halben Umfang erlauben; und in den Wohnzonen der Stadt Zürich 3.5 bis 4.4 m zur Grenze statt 5 m und mehr. Jede dieser Regeln steht jetzt als Angabe in der Datei der Bauordnung
und wird von Suche, Messung (`rechtspruefung.ts`), Prüfliste und Zeichnung dort gelesen.

| Prüffälle und Zufallsparzellen (286 Fälle, davon 30 frische in Wohnzonen der Stadt Zürich) | vorher | nachher |
|---|---|---|
| empfohlen | 192 | 197, dazu 1 unter Vorbehalt |
| davon mit einem verletzten Mass, gemessen mit den Regeln von heute | 102 | 0 |
| Hauptnutzfläche der Empfehlungen | 95'487 m² | 93'757 m² |
| an den 186 Fällen, die vorher und nachher eine haben | 93'621 m² | 84'435 m² |
| die 30 frischen in Zürich: empfohlen, davon unzulässig, Hauptnutzfläche | 24, 24, 18'137 m² | 25, 0, 14'673 m² |

Vorher verletzt (ein Haus kann mehrere haben): Abgrabung 56, Grenzabstand 40, Gebäudeabstand 21, Höhe 7, Überbauungsziffer 7, Erdgeschossboden 1. 5 Parzellen verlieren ihre Empfehlung, vier davon waren vorher
unzulässig; eine in Horgen (115 m², steiler Hang) hielt die Masse und verliert sie doch, weil vor einem Fenster eine Stützmauer von 2.93 m stünde. 11 gewinnen eine, eine steht neu unter Vorbehalt (Zone ohne gelesene Abstände). Ein zweites Programm (Python, aus Umrissen, Dach und Gelände des 3D-Modells) findet vorher 99 von 191 mit
Verstoss, nachher 5 von 196; alle fünf sind nachgesehen und halten: dreimal kennt es den 3.5-m-Streifen an der Strasse in Kloten nicht ganz, einmal misst es die Hangneigung über zwei Häuser statt je Haus,
einmal steht im Titel mehr Baumasse, als es zählt. Von den Prüffällen ändern Tägernhügel 7 (177 → 169 m²), Gschwaderstrasse 60 (1'249 → 1'073 m²) und Strittackerstrasse 29 (141 → 116 m²); Neubrunnenstrasse,
Dietlikerstrasse, Lindengartenstrasse, Kehlhofstrasse, Rainweg, Alte Winterthurerstrasse und Lachen bleiben bei ihrer Fläche.

  * **Höhe nach Dach- oder Untergeschoss** (`hoeheNach`, Stäfa Art. 13 Abs. 2 und 3): W2 7.5 m mit einem Dachgeschoss, auch einem bewohnten Attika; 8.5 m und höchstens 11 m Gesamthöhe mit einem
    Untergeschoss; W3 und WG3 10.5 m oder 11.5 und 14 m. Beide zusammen sind eine Verletzung. Ein Keller ohne Wohnräume zählt als Untergeschoss, wo er mehrheitlich über dem gewachsenen Boden liegt
    (§ 276 Abs. 1 PBG). Hat ein Haus keines von beiden, gilt der tiefere Wert (Frage ans Bauamt). `hoeheFuer` in `projekt/hoehe.ts` ist die eine Stelle, die das entscheidet. Wo die Bauordnung es sagt
    (Stadt Zürich, Stäfa, Bülach), zählt die Höhe auch ab dem gestalteten Boden, Zugänge ausgenommen.
  * **Abgrabung** (`abgrabung.ts`, Regel «Abgrabung»): gemessen 0.10 m vor jeder Fassade des fertigen Hauses, alle 0.25 m, gewachsener gegen gestalteten Boden. Tiefe: Maur 0.50 m, ab 10 %
    Hangneigung am Haus 1.00 m; Uster 1.0 m; Winterthur, Horgen und Bülach 1.5 m. Umfang höchstens die Hälfte (Maur, Uster, Winterthur, Horgen); ab 0.10 m zählt ein Punkt als abgegraben. Hauszugänge
    und Wege zur Haustür sind von der Tiefe ausgenommen, in Maur und Bülach auch vom Umfang, Gartenausgänge nicht in Horgen. Stäfa, Kloten und die Stadt Zürich nennen keine Zahl («untergeordnet»,
    «geringfügig»): gerechnet mit 1.00 m, in der Prüfliste «offen, Annahme». Die Suche hebt den Erdgeschossboden, bis der halbe Umfang frei ist; reicht die Höhe dann nicht, wird das Haus kleiner, und der
    Satz darunter nennt den Grund («grösser stünde der Keller talseitig zu weit aus dem Boden») statt «zwischen den Abständen nicht unter». Geht auch das nicht auf, versucht `nachRecht` das Haus höher gestellt
    (weniger tief abgegraben) oder bis 45 % kleiner, bevor die Parzelle ohne Empfehlung bleibt.
  * **Höhe und Abstand** (§ 270 Abs. 2 PBG): über 12 m Gebäudehöhe wächst der kantonale Mindestabstand. Mit Kniestock und am Hang ist ein Haus höher als seine Geschosse; `nachRecht` sucht dann mit der
    gemessenen Höhe noch einmal (Neubrunnenstrasse 15: 14.7 m, über Eck 6.2 statt 5.8 m).
  * **Stadt Zürich, W2bI bis W6** (`261.json`, docid 6, Art. 13): Grundabstand 5 m, Mehrlänge ab 12 m ein Drittel, höchstens 10 bis 13 m, Gebäudelänge 25 und 20 m und Überbauungsziffer 22 und 25 % in
    W2b, Erdgeschossboden in W3 bis W6 nirgends mehr als 1 m über dem gewachsenen Boden, über 12 m Höhe rückwärtig 3.5 m plus Mehrhöhe (§ 270 Abs. 2 PBG: W5 bis 7 m, W6 bis 10 m). `nurStudie`: CALC
    rechnet nicht damit, sonst stellte es Boni und Arealflächen um; das ist nicht entschieden. Die elf Flächen W3 unter der BZO 91/99 bleiben ohne Abstände. Die Quartiererhaltungszonen sind unberührt.
  * **Unter Vorbehalt statt empfohlen:** wo eine Gemeinde nicht eingelesen ist, steht die beste Variante zuerst da, heisst aber «unter Vorbehalt», und Seite, Karten und Bericht nennen, was angenommen ist
    (`abstandVorbehalt`, `vorbehaltOben`).
  * **Eine Zahl je Haus:** die Bewertung oben nimmt die gemessene Ziffer (`mitZiffer`), nicht die Schätzung der Suche.
  * **Zeichnungen:** im Schnitt A–A längs des Firsts nennen Text und Koten die Traufe der Fassade (vorher stand dort der First). Ein Sitzplatz ist ein Belag wie Weg und Parkfeld: die Mauer steht an seinem
    Rand, nie darauf. Ein Mauerring unter 1.20 m Weite wird aufgefüllt. Unter einem Walm hält jeder Aufbau den Abstand vom Grat (`vomGrat`): der Plan zeigte bis zu drei Lukarnen und zwei Dachfenster, die
    das Dach nicht hat. Alle vier sperrt die Freigabe, wenn sie doch vorkommen, dazu das Loch in der Mauer neben einer Aussentreppe.
  * **Bericht:** steht die Fläche der Kalkulation über 15 % neben der gezeichneten, steht das rot unter der Kaufpreisempfehlung auf der Zusammenfassung. Ohne gespeicherte Kalkulation und über 50 %
    Abstand steht dort und auf der Wirtschaftlichkeit kein Preis, sondern der Grund (`ohnePreisSatz`; Dietlikerstrasse 50: 823 gegen 220 m²). «Zu gut um wahr» heissen nur zu tiefe Kosten und zu viel
    Nutzfläche. CALC ist unverändert.
  * **Offen:** Stäfas neue Bauordnung (genehmigt am 5. Oktober 2026) wirkt nach § 234 PBG schon vor und ist nicht gerechnet, der Hinweis steht in der Studie; ob die Revision der Stadt Zürich (Auflage bis
    1. Juni 2026) vorwirkt, ist nicht geprüft. In Zürich nicht gerechnet: Arealüberbauung, 1 m weniger Abstand je weggelassenes Vollgeschoss (Art. 15), Gebiete mit erhöhter Ausnützung, Pflicht zu Gewerbe
    im Erdgeschoss. Ohne gemessene Nachbarn hat der Rainweg 3 keine Empfehlung: neben der Aussentreppe steht der Keller 0.37 m zu weit frei. Bülachs Regel, dass höchstens die Hälfte der Aussenwand des Untergeschosses sichtbar ist, misst die Prüfung nicht.

### Elfte Abnahme: jede Regel mit Zahl am gezeichneten Haus (28. Dezember)

Die elfte Abnahme fand 14 von 213 Empfehlungen unzulässig oder falsch gezeichnet. Vier der fünf Ursachen waren Regeln, die als Zahl in der Datei der Bauordnung standen und die niemand las. Seither führt
`regeln.ts` jede Zahl und jeden Hinweis mit Zahl aus `src/data/bauordnungen` als «gemessen» (mit dem Mass), «gerechnet», «offen» oder «angabe»; `regeln.test.ts` wird rot, wenn eine fehlt. Was offen ist,
steht in der Prüfliste unter «Übrige Regeln».

Alle 316 gespeicherten Lagen neu gerechnet (285 und die 31 frischen der Abnahme):

| | Vorher (13365ad) | Nachher |
|---|---|---|
| empfohlen / unter Vorbehalt / keine zulässige Variante / kein Haus | 213 / 2 / 10 / 91 | 213 / 2 / 10 / 91 |
| Empfehlungen, die eine gemessene Regel verletzen oder denen eine Mauer fehlt | 14 | 0 |
| freie Varianten, die eine gemessene Regel verletzen | 31 von 527 (nur die 285) | 0 von 569 |
| Gegenrechnung der Abnahme, gemeldete Empfehlungen | 15 | 5, einzeln angesehen, keine unzulässig |
| Hauptnutzfläche der Empfehlungen | 101'634 m² | 101'975 m² |
| Zeit bis zum ersten Haus, 16 Lagen, Median | erst mit der ganzen Studie | 2.4 s (0.9 bis 10.8 s) |

Die fünf Meldungen der Gegenrechnung: zwei fast quadratische Häuser in Bülach (welche Seite die südlichste Längsseite ist), in Horgen gilt für Dachaufbauten zwei Drittel statt ein Drittel (Ziff. 5.4), und
zweimal steht der Keller nur neben dem Hauszugang mehr als 1.50 m frei (§ 293 Abs. 2 PBG nimmt Zugänge aus; die Gegenrechnung misst bis 1 m an den Weg heran).

  * **Firsthöhe:** alte Fassung höchstens 7 m über der Traufe (§ 281 Abs. 1 lit. b PBG: Zürich, Uster, Kloten), neue Fassung giebelseitig 7 m mehr als die zulässige Fassadenhöhe (§ 280 Abs. 1: Winterthur), Maur
    5 m (Art. 13 und 15); Stäfa, Horgen und Bülach nach ihrer Tafel. Die Suche legt das Dach flacher (`neigungNachRecht`), Maur höchstens 35° in W1 und W2/35, sonst 45° (Art. 39 Abs. 3).
  * **Treppenhaus im Attika:** was vor dem Rücksprung steht, je Traufseite höchstens ein Drittel der Fassade (§ 292 lit. b PBG alt; neue Fassung die Hälfte; Horgen zwei Drittel, Ziff. 5.4). Treppe, Lift, Schacht
    und Technik zählen mit: ausgenommen sind im Gesetz nur Kamine, Solaranlagen und «kleinere technisch bedingte Aufbauten», und Bülach nennt das Treppenhaus ausdrücklich nur in Zentrums- und
    Industriezonen. Der Planer lässt zuerst Schacht und Technik weg, dann den Lift (bis acht Wohnungen endet er im obersten Vollgeschoss), der Kasten ist dann 3.2 statt 5.9 m breit; erst wenn auch das nicht geht,
    fällt das Attika weg. Fast quadratische Häuser (bis 4 : 3) dürfen die Richtung des gedachten Firsts wählen (Zürich Art. 7a Abs. 4, Kloten Art. 60).
  * **Stützmauern:** `mauerpruefung.ts` sucht sie im fertigen Gelände auf einer Kopie der Gruben neu und vergleicht Mauerliste, Lageplan, Schnitte und Axonometrie damit (Regel «mauer»). An 528 freien Varianten
    des Standes vorher findet sie genau die vier falschen. Die Ursache, behaltene Wege in derselben Liste, ist in `ort.ts` behoben.
  * **Unterirdisches:** Tiefgarage und Rampe liegen hinter der Verkehrsbaulinie (§ 99 PBG) und dem Strassenabstand für unterirdische Bauten (Zürich 6 m, Stäfa 3.5, Horgen und Bülach 2.5, Maur 2 m).
  * **Gebäudeabstand:** die Mehrhöhe über 12 m zählt auch zum Haus nebenan, ausser seitlich in den ersten 20 m; dazu sind die eigenen Häuser untereinander gemessen (§ 271 PBG) und die zusammengezählten
    Fassadenlängen, wo ein Haus näher als 7 oder 10 m steht.
  * **Stäfa, neue Bauordnung** (docid 15434, genehmigt am 5. Oktober 2026, wirkt nach § 234 PBG vor; `vorwirkung.ts`): Fassadenhöhe 7.5, 8.1 und 10.5 m, Giebel höchstens 7 m mehr, Abgrabung am halben Umfang,
    1.0 oder 1.5 m tief, Grünfläche 40 oder 30 %. Verletzt das Haus sie, sucht die Studie eines, das beide Fassungen hält, und das geht vor. Gibt es keines, heisst es «unter Vorbehalt» mit dem Grund.
  * **Empfehlung:** der Reihe nach keine Verletzung, kein Vorbehalt, alle Mindestwerte der Jury, mindestens 90 % der grössten Fläche; dann Parkplätze, Zimmer an der Strasse, Fläche. Dieselbe Ordnung gilt
    zwischen den Varianten der Studie (`empfohleneVariante`). An der Kehlhofstrasse 22 ist seither das Einzelhaus empfohlen. Ein Doppelhaus misst die Bewertung weiter wie zwei freie Häuser mit Park dazwischen.
  * **Bericht:** ohne Preis auf der Zusammenfassung steht auch auf Wirtschaftlichkeit, Preisverteilung, Sensitivität und bei den Chancen keiner; liegt die Fläche der Kalkulation über 50 % neben der
    gezeichneten, gibt es auch nach der Freigabe keine Preisliste (`ohneListeSatz`). «Aufstockung» steht nur, wo ein Geschoss fehlt und Platz hat. Die Baumasse zählt den Dachaufbau (0.20 m, Annahme) über
    dem Attika, nicht über der Terrasse daneben. Ging das grössere Haus im Plan nicht auf, nennt der Satz den gemessenen Grund (`wahrerGrund`).
  * **Offen:** die Höhe aus dem Abstand der Verkehrsbaulinien (§§ 278 und 279 PBG alt), Nichtbauzonen nebenan, Abstellplätze nach der Zahl der Gemeinde, Gebiete mit erhöhter Ausnützung und Gewerbepflicht in Zürich,
    Sicherheitszonenplan in Kloten; ob ein Treppenhaus im Attika als «technisch bedingt» gälte, sagt kein gelesener Entscheid (gerechnet ist die strengere Lesart).

### Tempo: das Ergebnis in Stufen (28. Dezember)

An der Neubrunnenstrasse 15 stand im Browser des Prüfers 54 (iPhone) und über 60 Sekunden (Computer) lang kein Haus da.

  * **Stufen** (`rechnen.ts`, `plan.ts`, `szenarien.ts`): zuerst ein Haus, das nachgemessen und freigegeben ist, ohne Empfehlung; dann auf einmal alle
    Varianten mit der Empfehlung; zuletzt die übrigen Aussenwände. `fehlt` sagt, was noch rechnet, und die Seite sagt es in einem Satz.
    Geht von den ersten Häusern keines auf, wartet die Seite wie bisher.
  * **Das Haus, das dasteht** (`gezeigt.ts`): die Seite merkt sich das Haus, nicht nur die Wahl in der Adresse. Nach dem ersten Bild wechselt es
    nur durch einen Tipp oder mit einem Satz. Ist etwas gewählt, das noch rechnet («Maximal», `&variante=realistisch.doppel.holz`), bleibt das
    erste Haus stehen, ein Satz oben und bei den Reitern nennt die Wahl, und sie kommt genau einmal. Wer den Reiter antippt oder verlinkt, der schon
    dasteht (`&variante=realistisch`), behält sein Haus; ist nachher ein anderes empfohlen (7 von 39 Fällen), nennt es ein Satz mit dem Knopf
    «Empfehlung zeigen». Gibt es die Wahl hier nicht, sagt es ein Satz, aber erst, wenn nichts mehr rechnet.
  * **«Noch kein Ergebnis» ist nie «geht nicht»**: ob etwas noch rechnet, sagt nur `wahlStand`; Lageplan (`ohneNeubau`), Titel, Prüfliste, Grundriss und
    `gehtNichtAuf` lesen es dort oder an `laeuft`. Der Lageplan sagt «ein Neubau hat hier keinen Platz» auch nicht, wo ein Dienst ausfiel, die Baulinie
    offen ist oder eine andere Variante ein Haus hat.
  * **Dokumente erst am Schluss**: «PDF», «Planset» und «3D-Modell» stehen bis dahin gesperrt als «… folgt» da. Strg+P öffnet den Bericht nicht
    und sagt, warum; wer über das Menü des Browsers druckt, liest «Zwischenstand, kein fertiges Dokument» auf dem Blatt. Danach druckt der Bericht
    das Haus, das dasteht, aus demselben Ergebnis, auch mit dazugenommenen Nachbarn (bis dahin rechnete er die Hauptparzelle allein).
  * **Mindestwerte der Jury**: der rote Satz gilt dem Haus, das dasteht, vom ersten Bild an («Dieses Haus hält nicht alle Mindestwerte …»). Vorher
    sprach er für alle Varianten und kam erst mit der Empfehlung; an der Kehlhofstrasse 22 war er falsch: dort hält das Einzelhaus alle, nur das
    empfohlene Doppelhaus hat keinen Freiraum am Stück. Das steht jetzt bei der Empfehlung.
  * **Programmteile**: die erste Variante rechnet zuerst allein (höchstens 8 Sekunden, Annahme), die übrigen danach nebenan. «Maximal» ist an der
    Hälfte der Fälle dasselbe Haus wie «Realistisch»; dann rechnet es derselbe Programmteil mit (`ersteRechnen`) und sucht nichts zweimal. Auf
    einem bezeichneten Gebäude wird kein Neubau geplant, weil ihn die Seite nicht zeigt. Vom Bericht zurück wird nicht neu gerechnet.
    In den Quartiererhaltungszonen steht zuerst «Realistisch» da, auch wenn «Maximal» schneller ist; ändert der Grundriss die Fläche, sagt es ein Satz.
  * **Fällt ein Programmteil aus**, rechnet nur nach, was er schuldig blieb: einmal in einem neuen, und fällt auch der aus, zuletzt auf der Seite
    selbst (sie steht dabei still, der Satz sagt es). Nur wenn noch kein Volumen da war, beginnt alles von vorn. Das gezeigte Haus bleibt stehen, auch
    wenn eine spätere Variante mit einem Fehler abbricht: dann steht der Fehler bei ihr. Stürzt ein Programmteil ab, ohne dass der Browser es meldet,
    merkt es die Seite nicht. Tests: `gezeigt.test.ts`, `studie-stufen.test.tsx`, `rechnen-stufen.test.ts`.
  * **Weniger Arbeit, gleiches Ergebnis**: umschliessende Rechtecke vor jeder Punktfrage, das abgegrabene Gelände in Feldern von 2 m, Raster und
    Zeilen ohne neue Listen, die Freigabe erst, wenn das Haus als Variante dasteht.

Im Browser der Prüfung gemessen (vier Kerne, daneben fremde Last 7 bis 13; vom Aufruf an, darin 3 bis 5 Sekunden für Vermessung, Zonenplan und
Nachbarn). Vorher stand bis zum Schluss nichts da:

    Fall                         vorher     erstes Haus   alles
    Neubrunnenstrasse 15, breit  87 bis 120 14.1 bis 17.6  63.5 bis 68.8
    Neubrunnenstrasse 15, 390 px –          13.2 bis 16.7  53.5 bis 65.1   (Last 13 bis 18: vorher 156, erstes 43, alles 117)
    Uster, Gschwaderstrasse 60   125        16.9          103
    Lachen, Parzelle 151         602        54.7          245

Rechenzeit bis zum ersten Haus: Neubrunnenstrasse 5.5 bis 6 Sekunden, Uster 7, Lachen 17. Zehn Sekunden vom Aufruf an sind neben dieser Last nicht
erreicht; ohne sie ist nicht gemessen.

**Prüfsummen**: `tools/studie-summen.ts` schreibt je Variante, Szenario und Aussenwand eine Summe des ganzen Ergebnisses und vergleicht zwei
Stände. Verglichen sind 48 Fälle ausserhalb der Stadt (zwölf Prüffälle, 35 gespeicherte Parzellen, Lachen) und acht der Stadt Zürich.
In sechs Fällen ausserhalb der Stadt weichen einzelne Masse ab, um höchstens drei Milliardstel Meter, nirgends ein Wort oder eine Zahl der Seite.
Das hat eine Ursache, und sie ist älter als diese Arbeit: `dachPlaene` und `moebelStellen` merken sich eine Suche unter
einem Schlüssel auf den Millimeter, und wer zuerst fragt, bestimmt die letzten Stellen. Die Reihenfolge der Suche ist jetzt anders. Mit genauem
Schlüssel in `dachPlaene`, alt wie neu, sind drei von fünf nachgerechneten Fällen auf das letzte Bit gleich, in zweien steht noch ein Möbel anders.

«Reiter prüfen» ist seither rot, wenn die Studie gar nicht erscheint oder das erste Haus über 30 Sekunden braucht (`tools/studie-befund.cjs`).

Offen: ein grosses Grundstück wartet weiter auf das Volumen (Lachen: 8 von 17 Sekunden Rechenzeit bis zum ersten Haus); «Mit Familienbonus» sucht drei
Wohnungsmischungen, auch wenn keine den Bonus verdient, und bestimmt an der Neubrunnenstrasse, wann alles dasteht.

## Bestand mit Anbau als Projekt (24. Dezember, nach der Abnahme zu Stäfa)

Prüffall Bergstrasse 12, Kernzone A, bezeichnetes Gebäude. Dass neben ihm gebaut werden darf, sagt die Bauordnung
nicht ausdrücklich: Annahme, zuerst mit dem Bauamt klären.

  * `anbau-raeume.ts` zeichnet den Anbau einmal: zwei Wohnungen je Vollgeschoss, die oberen mit innerer Treppe ins
    Dachgeschoss, dazu Türen, Fenster, Küche, Bad, Möbel und Aussenraum. HNF ist die Summe aller Räume innerhalb der
    Wohnungen ohne Wände, innere Treppen und Aussenraum (vergleichbar mit Fläche × 0.77 am Bestand); Wohnen und Zimmer
    allein stehen im Annahmentext. `anbau-raeume.test.ts` geht jeden Raum von der Haustür aus ab.
  * Gelesen im Wortlaut (PBG in der Fassung bis 28. Februar 2017): § 260 Abs. 3 (Balkone höchstens 2 m in den Abstand,
    auf einem Drittel der Fassade), § 275 Abs. 2 (Kniestock), § 280 Abs. 1 (Gebäudehöhe ab dem gewachsenen Boden
    darunter), § 303 Abs. 1 (10 m²), § 304 (Kernzone 2.30 m, unter dem Dach über der halben Fläche), § 305 Abs. 1
    (Gänge 1.20 m, Treppen im Wohnungsinnern 0.90 m); BZO Stäfa Art. 3, 5 und 8.
  * Was die Fläche begrenzt: Baufeld (3.5 und 5 m) und zwei Vollgeschosse, nicht die Baumassenziffer (38 % genutzt).
    Vorher 517 m² (Fläche × 0.77, Anbau 3.52 statt 5 m von der Ostgrenze), jetzt 505 m² gezeichnet: Bestand 251, Anbau
    201 in den Vollgeschossen und 53 unter dem Dach. Der Kniestock macht das Dach erst bewohnbar (2.30 m über 52 % statt
    rund 40 %). Im Dach des Bestands wären rund 44 m² möglich, nicht mitgezählt. Das Vorprojekt eines Büros (745 m²,
    10 Wohnungen) legt drei Geschosse in den Anbau.
  * `anbau-lage.ts`: Grenzabstände auf der Vermessung (3.54, 4.75 und 5.08 m), kürzester Fussweg von der Strasse, Linie
    A–A durch Wohnungstür und innere Treppe.
  * Offen: Parkplätze und Zufahrt, Aufnahme des Bestands (Räume, Fenster, Böden), Balkone im Ortsbild; der Aui-Bericht
    zeigt den Vorschlag noch nicht.

## Stadt, Kloten, Maur und Stäfa zusammengeführt (25. Dezember)

Drei Zweige rechneten nebeneinander. Was jetzt für alle gilt, und was offen ist:

  * **Höhe**: `projekt/hoehe.ts` für jedes Haus. In den Quartiererhaltungszonen misst die Hülle selbst (`unterBoden`,
    Baulinien ab der Strasse); `hoeheHuelle` gibt es im selben Mass weiter. Von mehreren Häusern oder Massen zählt das
    mit der wenigsten Luft.
  * **Stand**: `projekt/stand.ts` kennt das gezeichnete Haus der Stadt (`zeilen`). Fehlt dort der Grundriss, bleibt das
    Volumen die Empfehlung und die Seite sagt es; «Mit Zustimmung» wird nie empfohlen.
  * **Gelände**: der Schnitt A–A der Stadt nimmt das Raster der Studie (4 m) statt eines eigenen Profils beim Bund. Die
    Koten an der Fassade ändern sich dadurch um bis zu 0.15 m (Q02: −0.12 → −0.27 m), die Höhe nach Recht nicht.
  * **Hülle**: `HUELLE_GEPRUEFT` hielt bis zum 29. Dezember auch die Ansichten und Axonometrien der Stadthäuser zurück; seither tut es `STADT_GEPRUEFT`.
  * **Stäfa**: der Vorschlag «Bestand mit Anbau» ist die Hauptzeichnung, der nicht zugelassene Neubau steht nirgends.
  * **Zahlen**: HNF und Wohnungen an neun Prüffällen gleich wie auf den Zweigen vorher (Q22 1'273 m², 21; Q02 886
    gezeichnet, 10; Q04 421, 9; Lindengartenstrasse 6 423, 5; Neubrunnenstrasse 15 1'511, 20; Tägernhügel 7 270, 4;
    Bülach 175, 3; Lachen 151 2'583, 34; Bergstrasse 12 505, 7).
  * **Offen**: die Haustür der Stadt steht in `projekt/zeile.ts` statt in `eingang.ts`, ihr Zugang hat kein Höhenprofil;
    die der Fuge in Stäfa in `anbau-lage.ts`. Das Flachdach der Stadt misst die Gebäudehöhe bis zur obersten Decke, die
    übrigen Gemeinden bis zur Dachfläche 0.20 m darüber (Annahme in `hoehe.ts`). Lachen 151 braucht rund 100 Sekunden
    Prozessorzeit (seit 7dca765, dort 136).

## Häuser mit einer Form (1. Januar 2027)

Julian: «warum sehen alle Häuser immer genau gleich langweilig aus wie ein Block», «die Form anpassen an Land, BZO, Nachbarn, Hang». Plan, Regeln und
Messung stehen in `docs/hausformen.md`; hier nur, wo es in den Datenfluss greift:

  * **Wann:** die Studie rechnet wie bisher. Steht fest, was empfohlen ist, sucht ein eigener Programmteil (`formenRechnen` in `plan.ts`) ein Haus mit
    einer Form. Das erste Haus, der Vergleich und die Empfehlung warten nicht darauf; PDF, Planset und Bericht schon (`fehlt: 'formen'`).
  * **Was:** zwei Arten, beide aus Rechtecken. `versatz`: zwei Teile Stirn an Stirn, quer versetzt, je mit Treppenhaus. `fluegel`: ein Haupthaus mit
    Treppenhaus an der Fuge, daran ein Flügel ohne; seine Wohnungstüren gehen durch die Fuge auf das Podest (`projekt/gast.ts`).
  * **Wahl:** `projekt/formen-wahl.ts`. Mindestens gleich viel Hauptnutzfläche, keine verletzte Regel, höchstens ein Parkplatz mehr offen, nicht mehr
    Wohnungen ohne Aussenraum, Freigabe frei. Der Vorrat ist gezählt, nie nach der Uhr. Gewinnt keine, steht der Grund unter «Hier nicht erreichbar».
  * **Wie es heisst:** «ein Haus mit zwei Flügeln», «ein Haus aus zwei versetzten Teilen» (`projekt/namen.ts`), nie «zwei Häuser». Der Bericht zeigt das
    Regelgeschoss jedes Teils auf einem eigenen Blatt.
  * **Fassade:** Fenster in vier Breiten auf gemeinsamen Achsen (`fassadenordnung.ts`), Treppenhaus als senkrechtes Band, Leibung, Bank und Schatten,
    Balkone auf schlanken Stützen (nicht bemessen), Farben und Stoff aus einer abgestimmten Reihe (`kleid.ts`, Annahme, je Grundstück immer dieselbe).
    Das gilt für alle Häuser, auch für die, die ein Rechteck bleiben.
  * **Geprüft mit:** die Prüffälle Lindengartenstrasse 6 (Flügel) und Kehlhofstrasse 22 (versetzt) laufen mit ihrer Form durch jeden Test, der Zeichnungen,
    Wege, Räume und Freigabe misst (`begehbar-faelle.ts`, `mitForm`).
