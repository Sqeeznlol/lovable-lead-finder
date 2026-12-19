# Aui-Marke und Druckbild der Studie

Verbindlich für jedes PDF, das Aurora als Studie oder Verkaufsdokument
hinausgibt (19. Dezember, Julian: «so viel Text, unübersichtlich,
Verkaufsdoku schlecht ... mach das richtig sauber»; «richtig schön, direkt
auch für den Verkauf, mit dem Aui-Branding»). Gemessen am heutigen PDF:
Lindengarten 18 Seiten, rund 4'800 Wörter, Lachen 26 Seiten, rund 9'200;
nur 3 bis 5 Seiten Zeichnung, kein Bild, kein Kopf, kein Fuss, Plantext bis
2 pt hinunter. Das Vorbild eines Entwicklungsdossiers hält 94 bis 227 Wörter
je Seite und auf jeder Seite denselben Aufbau. Übernommen wird nur die Art
der Gestaltung, kein Inhalt.

## 1. Marke

* **Wortzeichen** «aui», klein, nur aus Schrift (Fraunces Semibold, das «i»
  in der Akzentfarbe). Kein Bildzeichen, nichts übernommen.
  `public/marken/aui.svg` (auf hell), `public/marken/aui-hell.svg` (auf
  dunkel). Entwurf: im Druck wird die Schrift eingebettet oder das Zeichen
  in Pfade gewandelt, sonst fällt es auf Georgia zurück.
* **Name:** «Aui» in Aurora und gedruckt als Wortzeichen im Kopf, auch in der
  Verkaufsfassung (19. Dezember, Julian bestätigt die Proben; das ersetzt
  «gedruckt heisst es Entwicklungsdossier»); der Satz am Schluss bleibt
  «Studie, ersetzt kein Baugesuch».
* **Farben** (Kontrast nach WCAG gerechnet, 19. Dezember):

  | Rolle | Wert | Kontrast |
  |---|---|---|
  | Grundfarbe Petrol (Titel, Band, Kopf von Tabellen) | `#173F3F` | 10.4 : 1 auf Sand |
  | Text | `#1F2A2A` | 14.8 : 1 auf Weiss |
  | Grau (Etiketten, Fuss) | `#5E6B6B` | 5.5 : 1 auf Weiss |
  | Linie | `#E4E0D8` | nur Linien |
  | Sand (Schrift auf Petrol, Flächen) | `#F6F3EE` | – |
  | Akzent Terrakotta (Flächen, Linien, grosse Schrift) | `#C8693C` | 3.8 : 1, nie für kleinen Text |
  | Akzent dunkel (kleiner Text, Fussnotenzeichen, «Nicht nachgewiesen») | `#A8532B` | 5.3 : 1 auf Weiss |

* **Schriften** (frei, Google Fonts oder lokal eingebettet):
  Fraunces (SIL Open Font License 1.1) für Titel, Kennzahlen, Wortzeichen;
  Inter (SIL OFL 1.1) für Text, Etiketten, Tabellen und Pläne.
* **Grössen** (pt): Deckblatt-Titel 40, Seitentitel 29, Kennzahl 26,
  Abschnitt 14, Untertitel 10, Text 11, Tabelle 9.5, Etikett, Kopf, Fuss,
  Fussnote 8. **Nichts unter 8 pt**, auch nicht in Plänen (Pläne werden
  dafür gross oder vereinfacht, nicht kleiner beschriftet).

## 2. Raster

* A4 quer (297 × 210 mm), Rand 18 mm links und rechts, Kopf 10 mm, Fuss
  9 mm von der Kante, Inhalt ab 24 mm. 12 Spalten, Zwischenraum 5 mm;
  Kennzahlen 4 × 3 Spalten, Text 2 × 6 Spalten.
* **Kopf** (8 pt, Versalien, grau): links Wortzeichen und «Projekt ·
  Kapitel», rechts Ort.
* **Fuss** (8 pt, über einer Haarlinie): links «Parzelle … · Gemeinde
  Kanton», Mitte «Studie, ersetzt kein Baugesuch», rechts Datum und Seite.
* Jede Seite steht für sich: ein Seitenumbruch je Abschnitt
  (`break-before: page`), nie mitten durch eine Tafel, Legende oder Tabelle
  (`break-inside: avoid`). Das Druckbild ist ein eigenes Layout, nicht die
  durchgedruckte Bildschirmseite; zugeklappte Nachweise öffnen sich im Druck
  nicht, sie gehen in den Anhang.

## 3. Regeln gegen die Textflut

1. Je Seite **eine Aussage als Titel**, ein ganzer Satz mit Zahl oder Urteil
   («Fünf Wohnungen in einem Haus mit Attika»), nicht ein Rubrikname.
2. Darunter eine Unterzeile, dann **ein Hauptelement**: Bild, Plan oder
   Tabelle.
3. Höchstens **4 Kennzahlen** je Seite (Etikett 8 pt, Zahl 26 pt,
   Unterzeile 9 pt).
4. Höchstens **60 Wörter Fliesstext** je Seite (Titel, Etiketten, Tabellen
   und Fussnoten nicht gezählt), in Blöcken von höchstens 4 Zeilen.
5. **Tabellen höchstens 8 Zeilen**, Kopf als Petrolband, Summenzeile fett.
   Längere Listen werden zusammengefasst (Wohnungen nach Typ statt jede
   Wohnung); die volle Liste steht im Anhang.
6. **Herkunft als Fussnote** (hochgestellte Ziffer in `#A8532B`, Text 8 pt
   über dem Fuss: «amtlich: Bauordnung Kloten 2013, Art. 19»), nie als
   eigene Zeile unter jeder Zahl. Die Regel «keine Zahl ohne Herkunft» gilt
   weiter, nur kürzer.
7. **Anhang** für alles Prüfmaterial: Baurecht, Abstände, Annahmen, «Noch
   offen», «Befunde mit Quelle», Fassadenschnitt, Bauphysik, volle
   Wohnungsliste. Gleiche Befunde je Haus werden einmal mit «Haus A bis H»
   gesagt, nicht achtmal. Der Anhang hat dieselbe Gestaltung, darf dichter
   sein (Tabellen 9.5 pt), hält aber die 8-pt-Grenze.
8. Was nicht gesichert ist, steht im Hauptteil als **ein Satz** in
   `#A8532B` («Nicht nachgewiesen: Parkierung»), nicht als Liste.
9. Keine Technik-Sätze im Hauptteil («mehr bringt die Studie mit
   rechteckigen Häusern nicht unter» gehört in den Anhang).
10. Keine leere halbe Seite: wer weniger Inhalt hat, bekommt ein grösseres
    Bild, nicht einen Seitenumbruch ins Leere.

## 4. Zwei Fassungen

### «Investoren» (rund 14 Seiten, Aufbau wie der Aui-Bericht)

| Nr. | Titel (Beispiel) | Hauptelement |
|---|---|---|
| 1 | Deckblatt | Luftbild voll, Petrolband unten (Name 40 pt, Unterzeile, Parzelle, EGRID, Datum, Fassung) |
| 2 | Kernaussage | Satz 29 pt, 4 Kennzahlen, 4 Kurzabsätze in 2 Spalten |
| 3 | Lage | Luftbild 2/3 links, rechts 3 Lagepunkte |
| 4 | Baurecht in einer Tabelle | Tabelle Zone, Ziffer, Höhe, Abstände (≤ 8 Zeilen) |
| 5 | Baufeld | Lageplan mit Baufeld als Fläche |
| 6 | Setzung | Lageplan mit Häusern A … farbig, 3 Kurzabsätze |
| 7 | Ausnützung | Balken zulässig / genutzt, 2 Kennzahlen |
| 8 | Varianten | höchstens 3 Varianten als Tabelle mit Unterschied |
| 9 | Schnitt | Schnitt A–A seitenbreit |
| 10 | Ansichten | Axonometrie gross, 2 Ansichten |
| 11 | Wohnungsmix | Tabelle nach Typ, Summenzeile |
| 12 | Regelgeschoss | ein Grundriss seitenfüllend |
| 13 | Flächen SIA 416 | Tabelle, Balken |
| 14 | Offen und nächste Schritte | höchstens 4 Punkte, rote Sätze |
| A1… | Anhang | Nachweise, Befunde, Fassadenschnitt |

### «Verkauf» (rund 8 Seiten)

| Nr. | Inhalt | Skizze (Raster 12 Spalten) |
|---|---|---|
| 1 | Titelbild | Bild randlos, Band unten 62 mm: Name, ein Satz, Ort |
| 2 | Lage | Bild Spalten 1–8; Spalten 9–12: Titel, 3 Lagepunkte mit Distanz |
| 3 | Projekt in einem Satz | Titel 29 pt oben; Axonometrie Spalten 1–7; Spalten 8–12: 4 Kennzahlen untereinander |
| 4–5 | Wohnungen je Typ | je Typ ein Grundriss Spalten 1–8; Spalten 9–12: Zimmer, Fläche, Loggia, Lage im Haus |
| 6 | Ausstattung und Materialien | Ansicht oder Fassade Spalten 1–6; 4 Farbmuster mit Namen; ein Absatz |
| 7 | Preisliste (nur wenn Tim freigegeben hat, sonst entfällt) | Tabelle ≤ 8 Zeilen je Typ; ohne Freigabe weder Preis noch Platzhalter |
| 7/8 | Umgebung | Lageplan mit Garten, Zugang, Parkierung |
| 8 | Kontakt | Wortzeichen, Ansprechpartner der Firma (aus der Datenbank, nie im Repository), Fuss |

Die Verkaufsfassung hat keinen Anhang; sie verweist auf die
Investorenfassung.

## 5. Titelbild

* Luftbild des Bundes: SWISSIMAGE über `wms.geo.admin.ch`
  (`ch.swisstopo.swissimage`, frei nutzbar mit Quelle), Ausschnitt um die
  Parzelle, die Parzelle (oder das Projekt) eingezeichnet: Fläche
  Terrakotta 28 %, Umriss Sand 5 px. Quelle im Bild: «Luftbild SWISSIMAGE
  © swisstopo».
* Oder die Axonometrie des Projekts auf Sand.
* **Keine erfundenen Fotos**, keine Visualisierung, die es nicht gibt.

## 6. Proben

19. Dezember: Seite 1 und 2 als HTML für Lindengarten (Parzelle 5983,
Kloten) gedruckt und angesehen (35 und rund 120 Wörter, kleinste Schrift
8 pt, ausser der Bildquelle 6.5 pt im Luftbild). Sie liegen nicht im
Repository.
