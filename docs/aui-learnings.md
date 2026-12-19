# Aui-Learnings: vom Volumen zum fix fertigen Projekt

Stand 19. Dezember 2026. Gelesen aus sechs Gruppen von Unterlagen, die
Julian am 19. Dezember schickte («Lerne aus denen … ziel am schluss fix
fertiges projekt perfekt geplant modeliert mit den zahlen alles»). Die PDFs
liegen nie im Repository; Belege nennen nur die Quelle und die Seite:

  * **Umbau Areal 1/2**: Bauprojektdokumentation einer Umnutzung (Teil 1 und 2).
  * **Wettbewerb 1/2**: Bericht eines Projektwettbewerbs für einen
    Hochschulbau (Teil 1 und 2).
  * **Erläuterungsbericht**: Bauprojektdokumentation und Erläuterungsbericht
    eines Schulbaus.
  * **Sporthalle**: Erläuterungsbericht Bauprojekt Dreifachsporthalle (Datei
    heisst «Empfehlung … Machbarkeitsstudie für thermische Netze», enthält
    aber diesen Bericht, 17 Seiten, 1. Juli 2025).
  * **Broschüre**: Baubroschüre Zusatzkredit einer Wohnsiedlung (129 Whg.);
    **MFH**: Kurzbeschrieb 2 MFH mit Einstellhalle; **Fachartikel**
    Gebäudehülle.
  * **Kreisel**: Zeitungsartikel (kein Verkehrsplan); **Übersichtsplan**
    1:10'000.

Was schon in `architekt-wissen.md`, `-machbarkeit.md`, `-wohnbau.md`,
`-ablauf.md` und `aui-bericht.md` steht (Lift ab fünf Wohnungen, § 255,
Nordpfeil, Wohnungsspiegel, BKP-Grobkosten ±25 %, Bauzeitenplan,
Sensitivität, Velo nach VSS, Nebenraumschicht «laerm», Fassadenwahl Putz/
Holz/Klinker, Sockel am Hang), steht hier nicht noch einmal; hier nur, was
neu ist oder eine neue Zahl bringt. Keine Namen von Personen oder Büros.

## Was ein fix fertiges Projekt enthält

Abgeglichen mit dem heutigen Auitekt (`src/lib/architekt/`,
`src/components/architekt/`) und dem Aui-Bericht (`docs/aui-bericht.md`,
`src/lib/bericht/`), nachgesehen per Suche im Code am 19. Dezember.

| # | Bestandteil | Beleg | Heute |
|---|-------------|-------|-------|
| 1 | Deckblatt: Titel 2 Zeilen (Ort/Vorhaben, Stufe), Datum, Bild; Stufe als einzige Signalfarbe, Blattnummer | Umbau Areal 1 S. 1, 3; Übersichtsplan S. 1 | vorhanden (Bericht S. 1), Stufe/Blattnummer fehlt |
| 2 | Inhaltsverzeichnis mit Seitenzahlen | Umbau Areal 1 S. 5; Broschüre S. 2–3 | teilweise (Wort im Code, nicht im Bericht geplant) |
| 3 | Management Summary: halbe Seite, endet mit Bezug und Kosten (Band) | Erläuterungsbericht S. 3; Sporthalle S. 3 | teilweise (Kernaussage S. 2 ohne Bezugstermin und Kostenband) |
| 4 | Steckbrief: Objektart, Standard, Konstruktion, Konzept | MFH S. 2 | fehlt |
| 5 | Ausgangslage, Ziele als Liste mit erfüllt/nicht erfüllt, Stufe in der Kette Machbarkeit → Wettbewerb → Bauprojekt | Wettbewerb 1 S. 3–4; Sporthalle S. 3–4 | fehlt |
| 6 | Grundlagen mit Datum des Abrufs, fehlende Grundlagen als offen | Erläuterungsbericht (Dok.) S. 3–4 | vorhanden (Bericht S. 20 Quellen), offene Grundlagen nur als Freigabepunkt |
| 7 | Übersicht 1:10'000 auf Landeskarte, Perimeter rot | Übersichtsplan S. 1; Umbau Areal 1 S. 10–11 | fehlt |
| 8 | Situation mit Strassennamen, Nachbarparzellen-Nr., Bäumen, Eingangsdreiecken, Kote EG, Massstabsbalken | Wettbewerb 1 S. 24; Wettbewerb 2 S. 56; Broschüre S. 8–9 | teilweise (Lageplan, Nordpfeil; Balken, Eingänge, Strassennamen nicht nachgewiesen) |
| 9 | Leitidee in einem Satz je Variante | Umbau Areal 1 S. 23; Wettbewerb 2 S. 90 | fehlt (Varianten nennen Unterschied, nicht Idee) |
| 10 | Projektbeschrieb in fester Reihenfolge (Setzung, Zugang, Nutzungen, Fassade, Effizienz, Tragwerk, Gesamturteil) mit ehrlichem Schwachpunkt | Wettbewerb 2 S. 54–90 | teilweise (Befunde der Jury, kein Text) |
| 11 | Grundrisse je Geschoss: Raumname + m², Farbe nur für Erschliessung/Aussenraum, Legende, Geschosskürzel gross, Schlüsselschnitt, Massstabsbalken, Schnittmarke A–A, Türaufschläge | Umbau Areal 1/2 S. 24–45; Erläuterungsbericht (Dok.) S. 14 | teilweise (Grundriss, Legende, Möbel) |
| 12 | Schnitt mit Kotenleiste beidseits, Nutzung je Geschoss am Rand, Erdreich, Nachbar in Ansicht, Figur, Massiv/Leicht unterschieden | Umbau Areal 2 S. 46–49; Wettbewerb 2 S. 57 | teilweise (Koten, Gelände, Häuser dahinter, Figur) |
| 13 | Vier Ansichten mit Himmelsrichtung und Strasse; Hauptbild von der Strassenecke | Umbau Areal 2 S. 52–59; Wettbewerb 2 S. 56 | teilweise (Ansichten, Visualisierung) |
| 14 | Konstruktionsschnitt mit Ansicht 1:150, Schichtlegende | Wettbewerb 1 S. 29; Wettbewerb 2 S. 59 | vorhanden (`Fassadenschnitt.tsx`) |
| 15 | Einstellhalle im Plan: Fahrgasse, Felder, Pfeile, IV-Feld, Rampe; Kosten je Platz | Umbau Areal 1 S. 25; Kreisel S. 2 | teilweise (Garage gerechnet, Zeichnung nicht nachgewiesen) |
| 16 | Kenndaten: Grundstück, GF, HNF, Volumen, L×B×H, Wohnungen, Bewohner, Velo, PP, HNF/GF, Hüllzahl | Umbau Areal 2 S. 67; Broschüre S. 7 | teilweise (Flächen, Velo); Hüllzahl, HNF/GF, Bewohner fehlen |
| 17 | Energie: Fernwärme oder Wärmepumpe, PV aus Dachfläche, Sommerschutz, Retentionsdach | Sporthalle S. 10–11 | fehlt («nicht geprüft») |
| 18 | Kosten: Kostenstellen Gebäude/Umgebung/Sonder, Reserve eigene Zeile, Genauigkeit je Stufe, MWST und Index, «nicht enthalten», Honorar bis Bauprojekt | Sporthalle S. 15–16; Broschüre S. 6, 10 | teilweise (BKP ±25 %); Reserve, MWST/Index, «nicht enthalten» fehlen |
| 19 | Risiken mit Umfang und Wahrscheinlichkeit in Gruppen | Erläuterungsbericht (Dok.) S. 20–21 | teilweise (Chancen/Risiken ohne Skala) |
| 20 | Terminband mit Dauer je Phase und Verfahrensrisiko | Sporthalle S. 16–17 | vorhanden (`bauzeit.ts`), Bewilligungsdauer/Risiko fehlen |
| 21 | Nächste Schritte: Fachplaner als Rollen, 3–5 Punkte «in der Weiterbearbeitung prüfen» | Wettbewerb 1 S. 16–20; Sporthalle S. 4–5 | teilweise (Freigabepunkte) |
| 22 | Beilagenliste nummeriert mit Stand-Datum und Fassung | Sporthalle S. 17 | fehlt |

## Regeln je Gebiet

Jede Regel: was, Zahl, Beleg, Umsetzung im Auitekt.

### Aufbau des Dokuments

1. **Kapitelfolge.** Management Summary → Ausgangslage → Bedarf/Ziele →
   Projekt (Städtebau, Material, Hindernisfreiheit, Statik, Dynamik, Wärme,
   Schall, HLK, Sanitär, Elektro, Automation) → Umgebung → Energie →
   Baustelle → Kosten → Termine → Beilagen. Zahl: 10 Kapitel, 11
   Fachkapitel. Beleg: Erläuterungsbericht S. 2; Sporthalle S. 2.
   Umsetzung: Bericht folgt dieser Folge; Fachkapitel, die Stufe 1–2 nicht
   liefert, stehen da mit «in dieser Stufe nicht bearbeitet».
2. **Bilder vor Text, Pläne in fester Folge.** Ort, Idee, Grundrisse →
   Schnitte → Ansichten, Chronologie, Kenndaten zuletzt. Beleg: Umbau Areal
   1 S. 5; Umbau Areal 2 S. 63–67. Umsetzung: Kennzahlen und Termine
   zuletzt, Organisation nur als Rollen.
3. **Gleiches Blattset für jede Variante**, gleiche Massstäbe (Situation,
   EG + Schnitt, Regelgeschosse, Fassadenschnitt). Zahl: 6 Seiten je
   Projekt; 1:1500/1:850/1:800/1:2000/1:150. Beleg: Wettbewerb 2 S. 55–95.
   Umsetzung: Variantenblätter im selben Massstab, damit vergleichbar.
4. **Management Summary**: halbe Seite; Warum, Was, Energiestandard,
   Aussenraum, und am Schluss genau zwei Zahlen: Fertigstellung und
   Gesamtkosten. Zahl: «Herbst 2029, rund 27.5 Mio.». Beleg: Sporthalle
   S. 3. Umsetzung: Kernaussage endet mit frühestem Bezug und Kostenband.
5. **Erster Absatz mit Programmgrösse** als HNF nach SIA 416 und dem
   Herzstück. Zahl: 35'590 m² HNF. Beleg: Wettbewerb 1 S. 3. Umsetzung:
   «n Wohnungen, x m² HNF (SIA 416), um einen Gartenhof».
6. **Steckbrief**: Objektart (Häuser × Wohnungen, PP), Ausbaustandard,
   Konstruktion, Konzept in 2–3 Sätzen, dazu drei Termine. Beleg: MFH S. 2.
7. **Ziele als Liste**, je ein Ziel, mit erfüllt/nicht erfüllt. Zahl: 9
   Ziele. Beleg: Wettbewerb 1 S. 4.
8. **Stufe in der Kette nennen**: Machbarkeit → Planungskredit/
   Konkurrenzverfahren → Überarbeitung nach Empfehlung → Bauprojekt. Beleg:
   Umbau Areal 1 S. 9; Sporthalle S. 3–4. Umsetzung: Satz «Diese Studie ist
   die Machbarkeit; nächste Stufe Vorprojekt».
9. **Grundlagen** als Liste mit Datum (Sitzungen, Berichte,
   Bestandesgrundlagen: Werkleitungen, Geologie, Geometer, GEAK,
   Schadstoffe, Radon). Zahl: 8 Gruppen. Beleg: Erläuterungsbericht (Dok.)
   S. 3–4. Umsetzung: jede Quelle mit Abrufdatum; Geologie, Schadstoffe,
   Radon, Werkleitungen als «offen».
10. **Beilagen nummeriert** mit Inhalt und Datum. Zahl: 9. Beleg:
    Sporthalle S. 17. Umsetzung: Beilage 01..n mit Stand und Fassung
    (Commit).
11. **Broschüre für Entscheider**: Überzeile klein fett, Titel als Aussage
    («… auf einen Blick»), je Doppelseite ein Thema. Zahl: 7 Kapitel auf 12
    Seiten. Beleg: Broschüre S. 2–3.
12. **Projektstand in Rubriken**: Städtebau/Erschliessung, Ankunftsort,
    Gemeinschaft, Bauweise/Farbe, Mobilität, Lärm, Aussenraum, je 3–6 Sätze.
    Zahl: 7. Beleg: Broschüre S. 4–5.
13. **Impressum nach Rollen** (Inhalt, Pläne, Gestaltung …), ohne Namen.
    Beleg: Umbau Areal 1 S. 4; Sporthalle S. 4–5. Umsetzung: Schlussseite:
    Grundlagen und Planverfasser «Aui» getrennt, keine Eigentümer.

### Projektbeschrieb und Würdigung

14. **Kurz**: eine Seite, erster Satz Ort/Problem, dann Leitbild als Satz,
    dann 2–3 Hauptelemente. Beleg: Umbau Areal 1 S. 23.
15. **Leitidee je Variante** in einem Satz; jede Variante wird an ihr
    begründet. Beleg: Umbau Areal 1 S. 13; Wettbewerb 2 S. 54–90.
16. **Reihenfolge der Würdigung**: Setzung → Zugang/Erschliessung →
    Nutzungen → Fassade → Effizienz/Nachhaltigkeit → Tragwerk →
    Gesamturteil in einem Satz. Beleg: Wettbewerb 1 S. 22–23; Wettbewerb 2
    S. 54–90.
17. **Ehrlich**: jede Variante mindestens ein Schwachpunkt im Text, kein
    reines Loben. Beleg: Wettbewerb 1 S. 22–23, 46–47.
18. **Jeder Entscheid aus dem Ort** (Ursache → Wirkung): Volumen ins
    Terrain, um Masse zu mindern; nahe am Bestand für gefassten Vorplatz.
    Beleg: Erläuterungsbericht S. 6–7; Sporthalle S. 6–8.
19. **Dienende Schicht als ein Band** (Treppe, Nasszellen, Reduit), Wohnen
    an der Gegenseite; keine Zimmer nur zum Lichthof. Beleg: Sporthalle
    S. 7; Wettbewerb 2 S. 60, 72.
20. **Abgewertet**: generische Grundrisse, Verwaltungsausdruck, Loggien, die
    den Massstab verlieren; gelobt: klare Haltung, Bezug zum Freiraum.
    Beleg: Wettbewerb 2 S. 54–90.

### Machbarkeit, Bestand, Reserven

21. **Bestand zuerst prüfen**: Umnutzung statt Abbruch, wenn Tragstruktur
    Raumhöhe und Nutzlast bietet. Zahl: Gebäude 30 Jahre alt. Beleg: Umbau
    Areal 1 S. 9. Umsetzung: bei Bestand Variante Weiterbauen vor
    Ersatzneubau mit Begründung.
22. **Innere Verdichtung vor Anbau**: Sockel/Hof/Dach aktivieren, ohne
    Reserven zu verlieren. Zahl: 21 Klassenzimmer, 8 Gruppenräume im
    Bestand. Beleg: Erläuterungsbericht (Dok.) S. 10–12.
23. **Stille Reserve**: Tragwerk für Aufstockung vorbereiten, im Bericht
    nennen. Beleg: Erläuterungsbericht (Dok.) S. 12, 15. Umsetzung: «Aufstockung
    um x m² vorbereitbar» aus der Restausnützung.
24. **Eingepasste Variante**: bewusst ein Geschoss unter dem Maximum gilt
    als Qualität. Beleg: Wettbewerb 1 S. 22, 38. Umsetzung: neben der
    Maximalvariante eine eingepasste mit Flächenverlust.
25. **Reserve zur Höhe in m zeigen.** Zahl: 4 m unter Maximalkote. Beleg:
    Wettbewerb 2 S. 66, 84.
26. **Risikofaktoren** vor der Realisierung als Liste. Beleg: Wettbewerb 1
    S. 3.
27. **Bestand und Neu trennen** (grau / rot), neue Ebenen als Liste. Beleg:
    Umbau Areal 2 S. 62–66.
28. **Gemischte Nutzung**: Publikum unten, Wohnen oben. Beleg: Umbau Areal 2
    S. 42–48.

### Prüfung und Bewertung der Varianten

29. **Vorprüfung**: formell (Termin, Vollständigkeit, Verstösse), materiell
    (Raumprogramm, Baurecht, Betrieb, Wirtschaftlichkeit, Nachhaltigkeit,
    Tragwerk, Haustechnik, Brandschutz, Lärm, Mobilität). Zahl: 3 + 10.
    Beleg: Wettbewerb 1 S. 12–13. Umsetzung: Prüfliste deckt die 10 Themen;
    fehlt eines, «nicht geprüft».
30. **Abweichungen einzeln** mit Artikel ausweisen statt still verwerfen.
    Beleg: Wettbewerb 1 S. 13.
31. **Verstoss gegen Höhe oder Mantel** ist faktisch Ausschluss. Beleg:
    Wettbewerb 2 S. 54, 60, 78. Umsetzung: nie darüber, jede Überschreitung
    rot (deckt sich mit «über die Ziffer wird nie gebaut»).
32. **Stufenweise filtern**: zuerst Setzung/Adresse, dann
    Entwicklungspotenzial, dann Typologie, zuletzt Kosten und Technik.
    Zahl: 11 → 8 → 5 → 4. Beleg: Wettbewerb 1 S. 14–15.
33. **Empfohlen wird die beste Balance**, nicht die grösste Fläche (Adresse,
    Kompaktheit, einfaches Tragwerk). Zahl: 4 Kerne, Raster 8.1 × 8.1 m.
    Beleg: Wettbewerb 1 S. 22–23, 47.
34. **Genau eine Empfehlung** mit 3–5 Punkten «in der Weiterbearbeitung
    prüfen». Zahl: 5 Punkte. Beleg: Wettbewerb 1 S. 20; Umbau Areal 2 S. 63.
35. **Flächenüberschuss ist ein Fehler.** Zahl: ca. 30 % mehr als verlangt
    abgewertet. Beleg: Wettbewerb 2 S. 54, 78. Umsetzung: Mix gegen Ziel,
    Abweichung über ±10 % als Befund.
36. **Zu gute Kennzahl ist verdächtig.** Beleg: Wettbewerb 1 S. 39.
    Umsetzung: HNF/GF über dem Erfahrungsbereich → roter Befund «unrealistisch
    prüfen».
37. **Varianten tragen ein Kennwort**, nicht nur eine Nummer. Beleg:
    Wettbewerb 1 S. 5–12.
38. **Konkurrenzverfahren** nur als Hinweis: SIA 142/143, Bearbeitung rund
    5 Monate + 2 Monate Jury; Preissumme als BKP 5. Zahl: CHF 550'000 für
    4–6 Entwürfe, CHF 25'000 je Team. Beleg: Wettbewerb 1 S. 4–19.

### Plangrafik

39. **Grundriss**: Räume hellgrau, Wände schwarz; Farbe nur für die
    Botschaft: Erschliessung hellgrün, Gemeinschaft grün, Aussenraum gelb.
    Zahl: 3 Farben + Grau. Beleg: Umbau Areal 1 S. 24–35; Umbau Areal 2
    S. 36–41. Druck funktioniert auch in Graustufen (Wettbewerb 1 S. 24–45).
40. **Raumnummern mit gemeinsamer Legende** auf jedem Blatt; nicht
    vorkommende grau statt weggelassen. Zahl: 41 Nummern, 6 Spalten. Beleg:
    Umbau Areal 1/2 S. 24–45.
41. **Raum beschriftet** mit Name und Fläche auf zwei Dezimalen, Kote absolut
    und relativ (±0.00), Gefälle in %. Zahl: BF 89.71 m², 492.94, 2.0 %.
    Beleg: Erläuterungsbericht (Dok.) S. 14. Wohnung: «3.5 Zi 74.5 m²»
    mittig (Broschüre S. 8–9).
42. **Geschosskürzel gross** unter dem Plan, je Haus («Haus A · EG»), bei
    Splitlevel je Teil eigener Name. Beleg: Umbau Areal 1 S. 24–28; Umbau
    Areal 2 S. 36–42.
43. **Schlüsselbild** rechts unten: beim Grundriss Mini-Schnitt mit
    markiertem Geschoss, beim Schnitt Mini-Lageplan mit Linie orange. Beleg:
    Umbau Areal 2 S. 37–49.
44. **Massstabsbalken** 0-1-5-10 m (Lageplan 0-5-10-25 m), bleibt beim
    Verkleinern richtig; verkleinert «ohne Mst.». Beleg: Umbau Areal 2 S. 37;
    Broschüre S. 8–9; Erläuterungsbericht (Dok.) S. 10.
45. **Schnittmarke A–A** in jedem Grundriss an derselben Stelle. Beleg: Umbau
    Areal 1 S. 24–34.
46. **Nicht geschnittene Teile als Haarlinie** (Vordach, Dachkante);
    Umgebung (Zufahrt, Wege) dünn bis an die Grenze; Dachaufsicht mit Belag
    und Begrünung. Beleg: Umbau Areal 1 S. 27–35; Umbau Areal 2 S. 37–43.
47. **Möbel nur als Nutzungsbeleg**; Türaufschläge, Treppen mit Stufen,
    Lift mit Kabine; Kerne dick, Trennwände dünn. Beleg: Umbau Areal 2
    S. 36–42.
48. **Beschriftung fett links unten** «Erdgeschoss 1:200», Nordkreis oben
    rechts, keine Rahmen. Beleg: Wettbewerb 1 S. 24–28.
49. **Untergeschosse dunkel hinterlegt**, Raumnamen in Grossbuchstaben,
    Koten an jedem Eingang. Beleg: Wettbewerb 2 S. 57–58.
50. **Situation**: Nachbarn grau mit Dachaufsicht, Bäume als Kreise,
    Eingänge als schwarze Dreiecke, Strassennamen, Nachbarparzellen-Nr.,
    Kote EG in m ü. M., Perimeter gestrichelt, Projekt einzige Akzentfläche.
    Beleg: Wettbewerb 1 S. 24; Wettbewerb 2 S. 56; Broschüre S. 8–9.
51. **Übersicht 1:10'000** auf Landeskarte vor der Situation, Perimeter rot,
    Quelle swisstopo. Beleg: Übersichtsplan S. 1; Umbau Areal 1 S. 10–11.
52. **Plankopf** mit Projektleitung, gezeichnet, kontrolliert, Datum,
    Revision («--»), Grösse; Plan-Nr. fett. Zahl: 6 Felder. Beleg:
    Übersichtsplan S. 1. Umsetzung: «kontrolliert» = zweiter Leser.
53. **Schnitt**: Kotenleiste links und rechts mit Geschossname und m ü. M.
    auf 0.01 m, Achsen unten, Nutzung je Geschoss am rechten Rand,
    Erdreich dunkel, Nachbar in Ansicht, Figur 1.8 m, Bäume dünn. Zahl:
    401.90/405.86/409.71. Beleg: Umbau Areal 2 S. 46–49; Wettbewerb 1
    S. 25–26; Wettbewerb 2 S. 57.
54. **Massivbau und Leichtbau unterscheiden** (Beton schwarz, Holz
    schraffiert, Legende). Beleg: Erläuterungsbericht S. 8; Sporthalle
    S. 6–8.
55. **Nutzungsschnitt** als zweite Fassung von A–A (2. UG … OG, Nutzung in
    Grossbuchstaben). Beleg: Erläuterungsbericht (Dok.) S. 9.
56. **Konstruktionsschnitt**: Schichtlegende, Koten mit Dreieck, Masskette
    Brüstung/lichte Höhe, Bodenaufbau als Text. Zahl: Brüstung 1000, lichte
    Höhe 3050, EG 4400 mm. Beleg: Wettbewerb 1 S. 29; Wettbewerb 2 S. 59.
57. **Erschliessung im Modell eine Farbe** über grauem Volumen. Zahl: 1
    Akzentfarbe. Beleg: Umbau Areal 1 S. 22; Umbau Areal 2 S. 52–59.
58. **Schwarzpläne aller Varianten** nebeneinander als Übersicht. Beleg:
    Wettbewerb 1 S. 1.
59. **Layout**: Textseiten zweispaltig, viel Weissraum, Seitenzahl rechts
    unten, Bilder randabfallend mit Legende unten links. Beleg: Umbau Areal
    1 S. 9–15; Umbau Areal 2 S. 36–49.

### Darstellung (Bilder)

60. **Jedes Bild nennt den Blickpunkt** («von der Strasse her»), Innenbilder
    Geschoss und Blickrichtung. Zahl: 6 Visualisierungen auf 20 Seiten.
    Beleg: Umbau Areal 1 S. 6–20; Umbau Areal 2 S. 46–61.
61. **Vier Fassaden** mit Himmelsrichtung und angrenzender Strasse, Modell
    monochrom, ein Akzentkörper. Beleg: Umbau Areal 2 S. 52–59.
62. **Hauptbild von der wichtigsten Strassenecke**; schematische Darstellung
    gilt als Schwäche. Beleg: Wettbewerb 2 S. 56, 58, 78.

### Kennzahlen

63. **Kenndatentafel**: Adresse, Grundstück, NF gesamt und je Nutzung,
    Wohnungen mit Fläche, Volumen, L × B × H, NF/Grundstück. Zahl: 24'435 m²,
    92'000 m² NF, 491'000 m³, 170 × 90 × 80 m (3.77). Beleg: Umbau Areal 2
    S. 67.
64. **«Auf einen Blick»** in dieser Folge: Wohnungen/Häuser, Bewohner,
    Anlagekosten, HNF, Begegnungsfläche aussen, Gemeinschaft innen,
    Waschräume, Velo (gedeckt/ungedeckt), Motorrad, PP. Zahl: 129 Whg., ca.
    300 Bew., 73.15 Mio., 11'305 m² HNF, 375 Velo, 32 PP. Beleg: Broschüre S. 7.
65. **Plausibilität je m² und je Wohnung**: rund 6'470 CHF/m² HNF, 567'000
    je Whg. (Holzbau am Hang, Tiefgarage, Index 2022); 2.3 Bewohner, 2.9
    Velo, 0.25 PP je Whg. (berechnet). Beleg: Broschüre S. 4, 7. Nur
    Vergleich, nie Formelersatz.
66. **HNF/GF und Hüllzahl (Ath/AE) je Variante**; viel GF für wenig HNF ist
    ein Mangel; kleinere GF bei gleicher HNF ist besser (graue Energie).
    Beleg: Wettbewerb 1 S. 23, 39, 47; Wettbewerb 2 S. 54–84.
67. **Fläche je Wohnung mit Bezugsgrösse.** Zahl: 13'500 m² / 100 Whg. =
    135 m². Beleg: Umbau Areal 2 S. 67.
68. **Aussenerschliessung** (Laubengang, Aussentreppe) als eigene Fläche,
    nicht in HNF. Zahl: 3'496 m² = 31 % der HNF. Beleg: Broschüre S. 1, 7.
69. **Kostenmiete gemeinnützig** linear rund 20.8 CHF/m² und Monat (Stadt
    ZH 2022), nur als Vergleich neben der Marktmiete. Beleg: Broschüre S. 7.
70. **Mix im Ersatzneubau**: 3.5 + 4.5 Zi rund 60 %, grosse als Maisonette.
    Zahl: 38 + 39 von 129. Beleg: Broschüre S. 7.
71. **Ertrag je Jahr und je m²** auf der Kennzahlenseite. Zahl: 15.2 Mio./J.
    auf 70'000 m² ≈ 217 CHF/m²·a. Beleg: Umbau Areal 1 S. 15–17.

### Kosten

72. **Kostenstellen** Gebäude / Umgebung / Sonderbauten, Reserve als eigene
    Zeile, nie in den Positionen. Zahl: 23'902'000 + 1'223'900 + 928'000 +
    1'500'000 = 27'553'900, Reserve 5.4 %. Beleg: Sporthalle S. 15–16.
73. **Genauigkeit je Stufe**: Studie ±25 %, Vorprojekt ±15 %, Bauprojekt
    ±10 %, Kostenvoranschlag ±5 %; Obergrenze = Wert × 1.25. Zahl: 52.521
    Mio. ±25 % → 65.651; KV 73.15 ±5 %. Beleg: Broschüre S. 6; Sporthalle
    S. 15.
74. **Mehrkosten trennen**: Projektschärfung (Baugrund, Hang, Tiefgarage)
    gegen Teuerung; die Schärfung war grösser. Zahl: +20.629 Mio. = 12.629
    Schärfung (+24 %) + 8.0 Teuerung. Beleg: Broschüre S. 6. Umsetzung: am
    Hang mit Tiefgarage Zuschlag als Annahme und rotes Risiko.
75. **MWST und Index** unter jeder Kostenzahl. Zahl: 7.7 %, Zürcher Index
    Wohnbaupreise April 2022 = 109.2 (Basis 2017). Beleg: Broschüre S. 10.
    Heutigen Satz nur nach Nachsehen.
76. **Toleranz und Bauherrenreserve** enthalten, künftige Teuerung nur
    benannt. Beleg: Broschüre S. 6.
77. **«Nicht enthalten»** als Zeile (Land, PV im Contracting,
    Erschliessungsbeiträge). Zahl: PV 75 kWp. Beleg: Sporthalle S. 11, 16.
78. **Honorar bis Bauprojekt** (SIA 22–32) im Total, getrennt ausgewiesen.
    Zahl: 1.58 Mio. von 27.5. Beleg: Sporthalle S. 16.
79. **Grund-, Mieter-, Spezialausbau** getrennt, Ausstattung eigene Zeile;
    Kennwert je m³ und je m² daneben. Zahl: ≈713 CHF/m³, ≈3'800 CHF/m² NF.
    Beleg: Umbau Areal 1 S. 13; Umbau Areal 2 S. 63, 67.
80. **Ausbau als Annuität** über 20 Jahre neben der Jahresmiete. Zahl:
    138.75 Mio. → 6.9 Mio./J. Beleg: Umbau Areal 2 S. 63.
81. **Einstellhalle je Platz** 50'000–70'000 CHF. Zahl: 60 Plätze 4.2 Mio.
    Beleg: Kreisel S. 2.

### Termine

82. **Pfeilband mit Dauer je Phase** und Risiko je Verfahren/Bau
    (gering/mittel). Zahl: Baubewilligung 4–6 M, Vorbereitung Ausführung
    ~9 M, Ausführung ~24 M. Beleg: Sporthalle S. 16–17.
83. **Baugesuch → Baubeginn 8 Monate**, «ohne Einsprachen» (nicht
    abschätzbar). Zahl: Abgabe Bauprojekt → Bezug ≈ 32 M. Beleg:
    Erläuterungsbericht (Dok.) S. 8.
84. **Mit Gestaltungsplan** eigener Schritt davor; Bewilligung 9 M nach
    Eingabe, Baubeginn 7 M danach. Beleg: Umbau Areal 2 S. 63.
85. **Kleines MFH** (6 Whg. mit Halle): Ausführungsplanung 6 M, Bau rund
    15 M. Beleg: MFH S. 2. **Siedlung 129 Whg.**: rund 2.5 J. Bau, Rückbau
    als eigener Meilenstein. Beleg: Broschüre S. 11.

### Baurecht und Risiken

86. **Risiken mit Umfang und Wahrscheinlichkeit** (gering/mittel/maximal)
    in Gruppen Bestand, Baurecht, Abstimmung, Kosten; Einsprache bei Lärm.
    Zahl: 4 Gruppen. Beleg: Erläuterungsbericht (Dok.) S. 20–21.
87. **Näherbau nur mit schriftlicher Vereinbarung**; Risiko gering erst nach
    Unterschrift. Beleg: Erläuterungsbericht (Dok.) S. 20.
88. **Eingedoltes Gewässer** muss offengelegt werden; Gewässerraum in den
    Freiraum. Zahl: 11 m. Beleg: Sporthalle S. 12–13.
89. **Baustellenzufahrt** als Risiko bei schmaler Zufahrt oder
    Hinterlieger; Privatgrund nur mit Zustimmung. Zahl: 4 Varianten
    geprüft. Beleg: Sporthalle S. 14–15.

### Erschliessung, Brandschutz, Hindernisfreiheit

90. **Eingang an der Adressseite**, klar markiert, nicht zu eng; Treppenhaus
    als Kern; loses Treppensystem wird abgelehnt. Beleg: Wettbewerb 1 S. 20–38;
    Wettbewerb 2 S. 72, 78.
91. **Mehrere Häuser**: ein gemeinsamer hindernisfreier Weg, jedes Haus
    eigene Adresse; Plätze am Hang nur zweiseitig gefasst. Zahl: 8
    Dreiergruppen. Beleg: Broschüre S. 4; Umbau Areal 1 S. 20–28.
92. **Einfahrt Halle und Hauseingang getrennt**; Rampe ausserhalb des
    Hauptvolumens; im Plan Fahrgasse mittig, Felder beidseits, Pfeile,
    IV-Feld. Beleg: Umbau Areal 1 S. 25–27; Umbau Areal 2 S. 47.
93. **Unterbaute Umgebung** ausweisen, Bäume ausserhalb der Halle. Beleg:
    Wettbewerb 1 S. 20.
94. **Am Hang ebenerdiger Ausgang** je Geschoss prüfen; dann offene Treppe
    statt Fluchttreppenhaus. Zahl: zwei Treppenhäuser über 1'600 m²
    Geschossfläche, Fluchtweg 35 m. Beleg: Erläuterungsbericht (Dok.) S. 19.
95. **Lift für Trage** 1.10 × 2.10 m ab Liftpflicht, stufenloser Eingang.
    Beleg: Erläuterungsbericht S. 7–8.
96. **Feuerwehrzufahrt als Weg gestaltet**; offene PP reduzieren, Velo
    ausbauen. Zahl: −20 PP, +99 Velo. Beleg: Sporthalle S. 11.
97. **Reduzierte Parkierung nur mit Mobilitätskonzept**; hoher Standard am
    Land 2 PP/Whg. als Variante. Zahl: 0.25 gegen 2.0 PP/Whg. Beleg:
    Broschüre S. 4, 7; MFH S. 2.

### Gebäudehülle, Tragwerk, Energie

98. **Eine Fassadenhaut** über alle Baukörper, Öffnungen nach Nutzung,
    Sockel abgesetzt, Eingang ablesbar. Beleg: Umbau Areal 1 S. 1–16; Umbau
    Areal 2 S. 52–70.
99. **Proportionsraster** (goldener Schnitt 1:1.618) für Fensterachsen und
    Sockel. Beleg: Erläuterungsbericht S. 7.
100. **Neue Wahl «Holz auf Betonsockel, Wellplatte»**; Ensemble mit Farbe
     je Haus. Zahl: 8 Farben für 24 Häuser. Beleg: Broschüre S. 4.
101. **Hülle je Variante**: kompakt oder hinterlüftet, Sonnenschutz aussen,
     3-fach-Glas, Öffnungsflügel je Raum; Glasanteil Wohnbau 30–40 %.
     Beleg: Wettbewerb 1 S. 22, 30; Wettbewerb 2 S. 59–78.
102. **Vor- und Rücksprünge** (Loggien, Erker) als Warnung Wärmebrücke.
     Beleg: Wettbewerb 1 S. 23, 39.
103. **Minergie-P-Dämmung**: Erdreich ~180 mm (U 0.16), Aussenluft
     140–360 mm (U 0.10). Beleg: Erläuterungsbericht S. 9; Sporthalle S. 9.
104. **Schall erhöht SIA 181**: Luftschall > 50 dB, Trittschall < 45 dB.
     Beleg: Erläuterungsbericht S. 9–10.
105. **Holz-Hybrid**: Beton nur für UG und Kerne, darüber Holz bzw.
     Holz-Beton-Verbund; Recyclingbeton als Kennzahl; Primär-/Sekundär-/
     Tertiärstruktur trennen. Zahl: 56 %. Beleg: Sporthalle S. 8–14;
     Wettbewerb 2 S. 84, 90.
106. **Tragende Wände übereinander**, Kern durchgehend; Abfangung als Befund.
     Beleg: Wettbewerb 1 S. 23–47; Wettbewerb 2 S. 60–90.
107. **Baugrube am Hang**: Nagelwand, erdberührt über 12 m mit Rippen,
     Abdichtung gegen Wasser und Radon; Hangschnitt > 3 m als Kostenposten.
     Beleg: Erläuterungsbericht S. 8–9.
108. **Flachdach heikel**: Abdichtung und Anschlüsse als Risiko-Satz,
     Absturzsicherung zeichnen. Beleg: Fachartikel S. 1–2.
109. **Dach mehrfach nutzen**: extensiv begrünt mit Retention + PV, Terrasse
     vor dem Attika; verglaste Dächer ohne Retention problematisch. Beleg:
     Wettbewerb 2 S. 60, 90; Umbau Areal 1 S. 6–7.
110. **Energie**: zuerst Fernwärme an der Parzelle prüfen, sonst Wärmepumpe;
     Niedertemperatur-Bodenheizung, Frischwasserstation; PV-Leistung aus
     Dachfläche. Zahl: 75 kWp. Beleg: Sporthalle S. 10–11.
111. **Energie dreifach gemessen**: Standard, Behaglichkeit Sommer/Winter
     (Sonnenschutz aussen), Tageslicht je Raum. Beleg: Wettbewerb 1 S. 23–39;
     Wettbewerb 2 S. 72–90.
112. **Umbau: «baulich Minergie» ohne Zertifikat** als günstigere Stufe,
     Nachtauskühlung über Fenster. Beleg: Erläuterungsbericht (Dok.) S. 16.
113. **Meteorwasser**: Tank, Retention/Versickerung als Fläche im Lageplan,
     durchlässige Beläge. Beleg: Sporthalle S. 10–12.

### Lärm, Gemeinschaft, Typologie

114. **Gartenmauer** an der Hauptstrasse 1.20–1.40 m als Massnahme zum
     Muster «laerm». Beleg: Broschüre S. 5.
115. **Waschsalon je ca. 16 Wohnungen**, Gemeinschaftsraum mit Küche/WC.
     Zahl: 8 Salons für 129 Whg., 2 × 65 m². Beleg: Broschüre S. 4, 7.
116. **Rücken an Rücken**: zwei Volumen je einseitig zur Aussicht für schmale
     Parzellen. Beleg: MFH S. 2. **Punkthaus**: Wohnungen über Eck, drei
     Fassadenseiten. Beleg: Broschüre S. 4.

Zusammen 116 Regeln.

## Die zehn wichtigsten Lücken (nach Wirkung)

1. **Kostentafel nach Stufe**: Kostenstellen, Reserve eigene Zeile,
   Genauigkeit und Obergrenze ×1.25, MWST/Index, «nicht enthalten», Honorar,
   Zuschlag Hang + Tiefgarage (Regeln 72–79, 81). Ohne das ist keine
   Kostenzahl belastbar.
2. **Management Summary mit Bezug und Kostenband** plus Steckbrief und
   Ziele erfüllt/nicht erfüllt (4–7). *Gebaut 19. Dezember:* Blatt
   «Zusammenfassung» (`src/lib/bericht/zusammenfassung.ts`).
3. **Kennzahlen HNF/GF, Hüllzahl, Bewohner, Kennwert je m² und je Whg.**
   mit Warnung «zu gut» (36, 63–66). *Gebaut 19. Dezember:* Blatt
   «Kennzahlen»; rot über 84 % HNF/GF oder unter CHF 2'090 je m² GF.
4. **Risikotafel mit Umfang × Wahrscheinlichkeit** inkl. Baugrund, Radon,
   Baustellenzufahrt, Näherbau, Einsprache (86–89, 107).
5. **Energie-Kapitel**: Fernwärme/Wärmepumpe, PV aus Dachfläche,
   Sommerschutz, Retention (109–113); heute «nicht geprüft».
6. **Grundriss-Grafik nach Plansprache**: Raum + m², Farbe nur
   Erschliessung/Aussenraum, Legende ausgegraut, Geschosskürzel,
   Schlüsselschnitt, Massstabsbalken, Schnittmarke, Türaufschläge (39–48).
   *Gebaut 19. Dezember:* Farbe nur Erschliessung (grün) und Aussenraum (gelb),
   Legende mit grau Fehlendem, «Haus · 1.OG», Schlüsselschnitt, Balken 0-1-5-10 m,
   Schnittmarken im Bericht (`Grundriss.tsx`, `plansprache.test.tsx`).
7. **Leitidee und ehrliche Würdigung je Variante** in fester Reihenfolge,
   genau eine Empfehlung mit 3–5 Punkten zur Weiterbearbeitung (14–17, 33–34).
   *Gebaut 19. Dezember:* Blatt «Würdigung», Punkte auf «Varianten».
8. **Situation und Übersicht 1:10'000**: Strassennamen, Nachbarparzellen,
   Eingangsdreiecke, Kote EG, Perimeter rot (50–51).
   *Gebaut 19. Dezember:* Blatt «Umgebung» als Situation (Perimeter rot, Strassennamen
   aus dem Amtlichen Strassenverzeichnis, Dreiecke, «EG 649.26», Balken 0-5-10-25 m,
   gedruckt 1:500 oder, wo es nicht passt, 1:1'000/1:2'000 angeschrieben); Blatt «Lage»
   der Investorenfassung mit der Landeskarte grau 1:10'000 (WMTS Stufe 22, 2.5 m/px).
9. **Terminband mit Bewilligungsdauer und Verfahrensrisiko**, «ohne
   Einsprachen» (82–85).
10. **Variante «eingepasst» und Bestand/Weiterbauen** gegen Ersatzneubau,
    mit stiller Reserve (21–25).
    *Gebaut 19. Dezember:* Blatt «Eingepasst und Bestand» nach der Würdigung
    (`src/lib/bericht/weiterbauen.ts`): je Haus das oberste Vollgeschoss weg, Verlust
    an Fläche innen und Reserve zur Höhe in m; stille Reserve aus der Restausnützung
    (bei Grundflächenziffer Anbau statt Aufstockung); mit Gebäuden aus dem Register
    Weiterbauen (Aufstockung ein Geschoss bis zur Ziffer) gegen Ersatzneubau, Weiterbauen
    nur bei Bestand bis 30 Jahre und mindestens 80 % der Fläche (Annahme). Ohne
    gespeicherte Kalkulation sind keine Gebäude geladen: dann steht das da. Offen:
    Tragwerk, Raumhöhe und Nutzlast des Bestands kennt das Register nicht; die
    Höhe der Aufstockung wird nicht gegen die zulässige Höhe gerechnet.
