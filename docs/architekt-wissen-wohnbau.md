# Architekt-Wissen Wohnbau

Regeln aus einem Forschungsbericht zur Verdichtung von Einfamilienhausquartieren
(zwei Teile: Analyse und Testplanungen) und aus zwei Zürcher Juryberichten zu
Wohnüberbauungen (Wohnsiedlung A: rund 150 preisgünstige Wohnungen,
Ersatzneubau mit Baumbestand; Wohnüberbauung B: rund 240 Mietwohnungen in W3
mit Arealüberbauung). Gelesen am 19. Dezember 2026 (Julian: «erlerne die
auch»). Ergänzt `docs/architekt-wissen.md`; Doppeltes ist zusammengeführt.
Keine Namen von Personen, Büros oder Bauherrschaften; die PDFs liegen nie im
Repository.

Form je Regel: Regel, **Zahl**, (Art; Beleg mit Seite), darunter
*Umsetzung im Auitekt*. Werte aus dem Kanton Aargau gelten in Zürich nur als
Vergleich; rechtlich gilt immer die gelesene BZO und das PBG.

## Was die Siegerprojekte besser machen

- **Wohnsiedlung A:** gewinnt nicht durch eine Höchstleistung, sondern durch
  Ausgewogenheit: massstäbliche Einzelbauten an der Strasse mit Durchgängen
  dahinter zum Park, Baumbestand fast ganz erhalten (Häuser und Tiefgarage um
  die Bäume gesetzt, Untergeschoss nur unter dem Fussabdruck), knappe
  Wohnflächen an der unteren Grenze der Wohnbauförderung, damit die Zielzahl
  (147 von rund 150) mit wenig Volumen erreicht wird, Wohnküche als grösster
  Raum an Fassade und Loggia, Vierspänner mit belichteten Hallen und Lift,
  Hochparterre statt Wohnungen unter Strassenniveau, Holzbau auf
  Recyclingbeton-Sockel mit Betonkernen. Der zweite Rang hatte die schöneren
  Wohnungen, blieb aber deutlich unter Ausnützung und Wohnungszahl.
- **Wohnüberbauung B:** zwei abgewinkelte Baukörper bis acht Geschosse statt
  paralleler Zeilen: ein gemeinsamer Hof, mit dem Nachbarn ein zweiter,
  durchlässig vom Wald zu den Gärten; der Spännertyp folgt der Gebäudetiefe
  (innen ein grosszügiges Treppenhaus für vier Wohnungen, in schmalen Teilen
  ein Laubengang), halb eingezogene Loggien direkt am Wohnen, Häuser weichen
  von der Strasse zurück und bilden einen Zugangsplatz als Adresse, die
  Flächen treffen das Programm genau. Getadelt blieb ein zu formaler Hof mit
  zu wenig Bäumen.
- **EFH-Forschung:** die besten Testplanungen verdichten schrittweise
  (Anbau mit eigener Wohnung, Weiterbauen statt Abbruch), bündeln Parkieren
  und Gärten und halten Eingang zur Strasse, Garten zur Sonne.

## Baurecht und Verdichtung

- Auf kleinen Parzellen bestimmen oft die Grenzabstände die Dichte, auf grossen die Ziffer; immer beide rechnen und den kleineren Wert nehmen **massgebend = min(AZ-Fläche, Baufeld × Geschosse)** (Forschung; EFH-Bericht Teil 1, S. 45)
  *Umsetzung:* Volumenstudie meldet, welche Grenze bindet (Ziffer oder Abstand).
- Typische EFH-Parzelle 18 × 24 m: W2 (AZ 0.5) 216 m² in 2 VG + rund 65 m² Attika = 281 m²; W3 wegen grösserer Abstände nur 72 m² Grundfläche, 3 VG = 216 + 43 = 259 m², also weniger als W2 **W2 281 m², W3 259 m² auf 432 m²** (Kennzahl; Teil 1, S. 46)
  *Umsetzung:* Prüffall in `volumen.test.ts`; Studie sagt es als Befund.
- Auf sehr kleinen Parzellen ist Verdichtung in der zweigeschossigen Zone eher möglich als in der dreigeschossigen; die Ziffern von W3, WG3, WG4 sind auf EFH-Parzellen meist nicht erreichbar, das lockt zur Zusammenlegung (Forschung; Teil 1, S. 46 und 62)
  *Umsetzung:* auch mit einem Geschoss weniger rechnen und die grössere Fläche nehmen; erreicht die Studie die Ziffer nicht, Chance «Zusammenlegung mit Nachbar prüfen» mit Mehrfläche.
- Rund ein Drittel des Bevölkerungspotenzials der Verdichtung im Kanton Zürich liegt auf Parzellen unter 2'000 m²; rund die Hälfte der Bewohner von EFH-Quartieren befürwortet mehr Bewohner **1/3 unter 2'000 m²; ~50 %** (Kennzahl; Teil 1, S. 9)
  *Umsetzung:* kleine Parzellen nicht aus der Suche ausschliessen; Auitekt auch für EFH-Parzellen.
- Ausscheidungsgründe: Verstoss gegen Mehrhöhenzuschlag, anrechenbare Untergeschosse, Drittelsregel beim Attika, Brandschutz (Jury tadelt; Jurybericht B, S. 60, 77, 85)
  *Umsetzung:* Attika-Drittelsregel und Mehrhöhenzuschlag als harte Prüfung.
- Ein Projekt deutlich unter Ausnützung und Wohnungszahl verliert trotz guter Wohnungen den Sieg **maximal mögliche Ausnützung verlangt** (Jury tadelt; Jurybericht A, S. 37)
  *Umsetzung:* Empfehlung nie unter der zulässigen Ausnützung wählen, wenn eine Variante sie erreicht; Ausnützungsgrad in % neben jeder Variante.

## Arealüberbauung

- Arealbonus verlangt eine Mindestfläche (Beispiel 2'000 m² in W2/W3, 3'000 m² in WG3); dafür braucht es meist drei oder mehr EFH-Grundstücke **AZ W2 0.5→0.6, W3 0.65→0.8, WG3 0.75→0.9, WG4 0.9→1.2** (Kennzahl; Teil 1, S. 44 und 46)
  *Umsetzung:* bei angekreuzten Nachbarn prüfen, ob die Arealfläche erreicht wird; Bonus nur aus gelesener BZO.
- Dichteziel einer Arealüberbauung in W3 Zürich: rund 240 Wohnungen auf 19'557 m², Ausnützung bis 130 % **≈81 m² Parzelle je Wohnung** (Wettbewerbsprogramm; Jurybericht B, S. 5–7)
  *Umsetzung:* Prüffall; Wohnungen je m² Parzelle als Kennzahl.
- Typische Transformation: Totalabbruch, Neubau MFH, Zusammenlegung, getrieben von Arealbonus und Abständen; in 20 Jahren ist das Quartier kaum wiederzuerkennen **20 Jahre** (Forschung; Teil 2, S. 83 und 94)
  *Umsetzung:* Risiko «Quartiercharakter» bei Zusammenlegung und Arealbonus.

## Attika und Untergeschoss

- Attika ausnützungsbefreit bis 60 % eines Vollgeschosses, Höhe höchstens 3.2 m, Rücksprung auf mindestens zwei Seiten; Untergeschoss nur auf höchstens 1/3 der Fassadenlänge abgegraben, im Mittel höchstens 0.8 m über Terrain **Attika ≤60 %, ≤3.2 m; UG ≤1/3, ≤0.8 m** (Kennzahl, Kanton AG; Teil 1, S. 43–44)
  *Umsetzung:* nur Vergleich; in ZH § 255/§ 275 PBG. Wohnräume im UG nur, wo Abgrabung zulässig.
- Formale Mängel im Attika wirken energetisch negativ; Attikaausbildung, Grenzabstände und Einpassung ins gewachsene Terrain sind zu kontrollieren (Jury tadelt; Jurybericht A, S. 15, 52)
  *Umsetzung:* Attika kompakt, Rücksprung regelkonform; Grenzabstand je Fassade ab gewachsenem Terrain.

## Grenzabstand, vorspringende Teile, Kleinbauten

- Grosser Grenzabstand gilt nur auf einer Seite, der Hauptwohnseite, und ist projektabhängig wählbar; Beispiel GH + (GL−10)/4 **klein 3.5 m (W2) / 5 m; gross ≤10 m (W2) / ≤12 m (W3)** (Kennzahl; Teil 1, S. 44)
  *Umsetzung:* alle vier Orientierungen der Hauptwohnseite rechnen, die beste nehmen (Sonne bevorzugt).
- Vorspringende Teile bis 1/3 der Fassadenlänge dürfen den Abstand um höchstens 1.5 m unterschreiten; Kleinbauten ≤40 m², Traufe ≤3 m, nur Nebennutzflächen, 2 m Abstand; unterirdische Bauten 0.5 m; Einfriedungen bis 1.8 m **1/3, 1.5 m; 40 m², 3 m, 2 m; 0.5 m; 1.8 m** (Kennzahl; Teil 1, S. 45; Teil 2, S. 73–74)
  *Umsetzung:* Balkone und Erker als vorspringende Teile; Velo- oder Gerätehaus als Kleinbau im Abstandsbereich; Werte nur aus gelesener BZO.
- Grenzbaurechte für Garagen lassen offene Bebauung zur Zeile zusammenwachsen; Grenzbau entlang der Strasse ist wegen Strassenabstand und Sicht an Zufahrten problematisch **Grenzbau bis 3.5 m nur mit Zustimmung** (Forschung, Jury tadelt; Teil 1, S. 36, 62; Teil 2, S. 73, 80, 85)
  *Umsetzung:* Garage an der Grenze nur mit Hinweis «Grenzbaurecht nötig»; Strassenabstand und Baulinie nie unterschreiten, Sichtfeld an Zufahrten frei.
- Abstand von 3.5 auf 2.5 m senken ergibt zusammenhängende Gärten statt Streifen **3.5 → 2.5 m** (Forschung; Teil 2, S. 71)
  *Umsetzung:* nur als Szenario «Regelwerk neu»; Garten an eine Seite bündeln.
- Erweiterung bestehender Häuser auch unter Verletzung von Abständen zulassen, beim Ersatzneubau Abstände zwingend (Forschung; Teil 2, S. 91)
  *Umsetzung:* Bestandsvariante trennt Besitzstand vom Neubaufeld.

## Dichte und Kennzahlen

- Dichte nach Wohnungen und Einwohnern messen, nicht nur nach Baumasse: höhere Ausnützung bringt in kleinteiligen Gebieten nicht zwingend mehr Wohnungen (Forschung; Teil 1, S. 62–63; Teil 2, S. 94)
  *Umsetzung:* Studie zeigt neben der Fläche immer Wohnungen und geschätzte Bewohner; «mehr Wohnungen» vor «mehr Fläche».
- EFH-Quartier-Referenz: 76 Einwohner/ha, 2.8 Wohnungen je Gebäude, Haushalt 1.9–2.4, Wohnfläche 41–56 m² je Person **76 E/ha; 41–56 m²/P** (Kennzahl; Teil 1, S. 47)
  *Umsetzung:* Bewohnerschätzung mit 45–50 m² je Person, Quelle genannt.
- Mindestdichte überbauter Wohn- und Mischzonen (Richtplan AG, Ziel 2040) **70 E/ha Kernstädte, 55 ländliche Zentren** (Kennzahl; Teil 2, S. 102)
  *Umsetzung:* nur in AG gegen den Raumtyp zeigen; Personen je Wohnung als Annahme.
- Gebiet nahe Bahnhof: einheitlich 16 m Höhe, Grenzbau, Abstände nur nach Brandschutz, Freiflächenziffer 60 %, 45 % unversiegelt ergibt rund 150 % statt AZ 90/75 % **16 m; 60 %; 45 %; ≈150 %** (Kennzahl; Teil 2, S. 76–77)
  *Umsetzung:* «unversiegelt» getrennt von «Freifläche» ausweisen.
- Befragte EFH-Haushalte: 4.5–8 Zimmer bei 1–5 Bewohnern; nach Auszug der Kinder 2 Personen in 6.5–8 Zimmern **Ø 2.8 Bewohner** (Kennzahl; Teil 1, S. 51)
  *Umsetzung:* Haus ab 6.5 Zimmern mit höchstens 2 Personen (Register) als Chance «Unterbelegung».

## Setzung und Orientierung

- Strasse im Süden: Haus abrücken, grosser Südgarten, Zugang seitlich. Strasse im Norden: Haus an die Strasse, Garten hinten, Zugang frontal (Forschung; Teil 1, S. 35; Teil 2, S. 70, 91–92, 100)
  *Umsetzung:* `grundrissAmOrt` wählt die Lage im Baufeld nach Strassenseite und Sonne; Eingang zur Strasse, Garten zur Sonne.
- Aufreihung modulierter Einzelbauten fasst die Strasse massstäblich und definiert dahinter einen Park; viele Durchgänge sichern Durchlässigkeit und Kaltluft; nur zwei Durchgänge sind eine Barriere (Jury lobt; Jurybericht A, S. 28, 60)
  *Umsetzung:* lange Zeilen in Einzel- oder Doppelbauten brechen.
- Parallele Zeilen mit gegenseitiger Verschattung und engen Zwischenräumen scheiden im ersten Rundgang aus (Jury tadelt; Jurybericht B, S. 11, 60)
  *Umsetzung:* Zeilenabstand nach Höhe prüfen; Verschattung roter Befund.
- Nicht in den Schatten eines Waldrands oder direkt hinter ein 25 m hohes Nachbarhaus bauen; Fernsicht ist eigene Wohnqualität, auch nach Nordost **Nachbar 25 m** (Jury tadelt/lobt; Jurybericht B, S. 13, 68, 93)
  *Umsetzung:* Schatten von Nachbarn und Wald in `ort.ts`; Aussicht als eigener Faktor neben Sonne.
- Hofbildung mit dem Nachbarn; Hof nutzbar, nicht dekorativ (Jury lobt; Jurybericht B, S. 13, 20–21)
  *Umsetzung:* Hof mit Nachbarbebauung prüfen.
- Skulpturale, auffällige Bauten in unscheinbarem Quartier werden in Frage gestellt; ohne Ziffer und mit minimalen Abständen sprengen Neubauten die Körnung, auskragende Obergeschosse über dem Garten wirken wuchtig (Jury tadelt; Jurybericht A, S. 15, 16, 61; Teil 2, S. 79–80, 86)
  *Umsetzung:* ruhige orthogonale Volumen bevorzugen; Befund «Körnung» gegen Grundfläche und Höhe der Nachbarn; keine Auskragung über den Garten.
- Tiefes Grundstück: Erschliessungsstreifen (Carport, Zugang) und drei minimale Hausparzellen, Häuser einseitig an die Grenze, je ein Südgarten **1 → 3 Häuser** (Forschung; Teil 1, S. 36)
  *Umsetzung:* Variante «Häuser in Reihe». Risiko-Satz «Teilung legt Bauform fest» (Teil 1, S. 67).

## Freiraum und Bäume

- Baumbestand zuerst: Freiraum von den Bäumen aus denken, Bäume inventarisieren und erhalten, gefällte gleichwertig ersetzen; Untergeschoss nur unter dem Fussabdruck (Wettbewerbsprogramm, Forschung; Jurybericht A, S. 9, 28, 53; Teil 1, S. 65; Teil 2, S. 71, 111)
  *Umsetzung:* Bäume (Kronenradius) als Sperrfläche; Befund «Baum fällt»; Tiefgarage nur unter dem Fussabdruck.
- Freiflächenziffer 70 % statt AZ: bei 3 VG mit 30 % Fussabdruck 90 % Ausnützung statt 65/75 %; Freifläche nicht unterbaut, keine Garagen **70 %; 90 %** (Forschung; Teil 2, S. 70–71)
  *Umsetzung:* Variante «gartenstädtisch», Ausnützung daraus neben der BZO-Ziffer.
- Eine hohe Freiflächenziffer sichert keine Qualität; bei hohem Nutzungsdruck reicht Wiese mit Bäumen nicht, es braucht privat / hauszugehörig / gemeinsam und mehr Bäume (Jury tadelt; Teil 2, S. 84; Jurybericht B, S. 12, 52, 60, 100)
  *Umsetzung:* Aussenraum im Lageplan in drei Stufen zonieren, Gartentyp und Bäume zeichnen.
- Freifläche 35 % zusammenhängend, Länge:Breite höchstens 3:1, höchstens 3 Teilflächen **35 %; 3:1; ≤3** (Forschung; Teil 2, S. 74)
  *Umsetzung:* schmale Reststreifen nicht als Garten zählen.
- Privates darf den Siedlungsfreiraum nicht überprivilegieren; geht die EG-Wohnung übergangslos in den Garten über und wird er ihr zugeschlagen, entsteht Streit (Jury tadelt; Jurybericht A, S. 10, 53; Teil 2, S. 84–85)
  *Umsetzung:* Sitzplatz der EG-Wohnung ~3 m (höchstens 5 m) tief, Rest gemeinsam.
- Schwellenraum zur Quartierstrasse folgt einem Konsens (Hecke, Zaun, Mäuerchen); Zufahrt nicht über die ganze Front (Forschung; Teil 1, S. 35, 55, 64)
  *Umsetzung:* Einfriedung wie bei den Nachbarn, niedriger Vorgarten; Zufahrt und Eingang an einem Punkt.
- Ungenutzte Abstandsbereiche aktivieren (Zugang, Velo, seitliche Gärten) (Forschung; Teil 1, S. 35, 63)
- Quartierstrasse als Begegnungszone Tempo 20, 3.5 m, einseitiger Grünstreifen **Tempo 20; 3.5 m** (Forschung; Teil 2, S. 71)
  *Umsetzung:* nur Hinweis im Ortsbefund.

## Parkierung und Velo

- Richtwert (VSS SN 640 281, Beispiel AG): EFH 1 PP je 100 m² NF, mindestens 2; MFH 1 PP je Wohnung + 10 % Besucher; an gut erschlossener Lage Reduktion Bewohner auf 70–100 %, Besucher 20–40 % **1 PP/Whg + 10 %** (Kennzahl; Teil 1, S. 44)
  *Umsetzung:* Bedarf schätzen und melden, ob oberirdisch Platz oder Tiefgarage nötig.
- Höchstens 3 PP je Parzelle, höchstens einer je Wohnung; Zufahrten höchstens 1/3 der Strassenfront **≤3; ≤1/3** (Forschung; Teil 2, S. 71)
  *Umsetzung:* Prüfregel im Lageplan.
- Auf kleinen Parzellen sind Parkierungen fast nur im EG oder Rampen durch den Garten gravierende Qualitätsverluste; bewährt sind gemeinsame Lösungen (Quartiergarage am Rand, Garagenzeile, Doppelgarage) (Forschung; Teil 1, S. 35, 62; Teil 2, S. 77, 102)
  *Umsetzung:* roter Befund ab 1/3 EG-Fassade oder Garten; bei mehreren Parzellen eine Einfahrt am Rand.
- Verkehr früh in den Untergrund, Einfahrt an der Grundstücksecke; brachial ins Haus geschnittene Zufahrt, Garage auf fremder Parzelle oder zu wenige PP getadelt (Jury tadelt; Jurybericht A, S. 10, 15, 28, 36, 52, 68)
  *Umsetzung:* Einfahrt an der Ecke, nie mitten in der Wohnfassade.
- Tiefgarage schliesst jedes Treppenhaus direkt an; Lage unter der unbebauten Mitte, unabhängig von den Häusern, gelobt (Jury lobt; Jurybericht B, S. 37, 68)
- Genügend Veloplätze nahe jedem Eingang; Velorampen nicht vor Wohnungen; Velos nicht direkt vor den Eingang (Wettbewerbsprogramm; Jurybericht A, S. 10, 15, 53, 60; B, S. 20, 36, 100)
  *Umsetzung:* Veloraum je Haus im EG am Eingang, mit freier Vorzone.

## Erdgeschoss und Adressbildung

- Keine Wohnung unter Strassenniveau; Tiefparterre kritisch; Hochparterre lässt Keller natürlich belüften und das UG schrumpfen (Jury tadelt/lobt; Jurybericht A, S. 14, 28, 36, 60, 68)
  *Umsetzung:* Wohnboden EG nie unter Strassenkote, sonst Hochparterre (+0.5 bis 1.2 m) oder Nebennutzung.
- Hochparterre erschwert altersgerechtes Wohnen; die Aneignung des EG ist Kernqualität (Forschung; Teil 1, S. 67)
  *Umsetzung:* ohne Lift oder Rampe Befund ab 0.5 m; mit A gegeneinander abwägen (Strassenkote vs. Schwellenlosigkeit).
- Hauseingang klar, geschützt, gross genug, von der Strasse sichtbar, Halle mit Durchgang zum Garten, Gemeinschafts-, Wasch- und Veloraum am Eingang; seitliche, unscheinbare Eingänge verunklären (Jury tadelt; Jurybericht A, S. 10, 28, 60, 68–69; B, S. 8, 44)
- Einheitliche Erschliessungslogik; Häuser von der Strasse zurückweichen lassen für einen Zugangsplatz; Siedlung bleibt durchquerbar (Jury lobt/tadelt; Jurybericht B, S. 12, 20, 44, 52, 92, 100)
- Zugangsseite und Seite der EG-Gärten trennen; Eingang vom Park schwächt die Vorgärten; Weg zu hinteren Wohnungen nicht an fremden Sitzplätzen vorbei (Jury tadelt, Forschung; Jurybericht A, S. 15, 60; B, S. 60; Teil 2, S. 110)
  *Umsetzung:* Prüfregel Weg schneidet keinen zugeteilten Garten.
- EG-Grenzbauten zur Strasse mit mindestens 50 % Öffnungen **≥50 %** (Forschung; Teil 2, S. 74)
  *Umsetzung:* unter 50 % Befund «geschlossene Front».
- EG nutzungsneutral (Raster und Höhe), damit Kita oder Gewerbe wieder Wohnung werden kann (Wettbewerbsprogramm; Jurybericht B, S. 8)

## Spänner und Erschliessung

- 3 bis 6 Wohnungen je Treppenhaus und Geschoss in den Rängen, Sieger A Vierspänner mit Flügelform; belichtete Zwei- bis Vierspänner gelobt, unbelichtete Treppenhäuser ein Mangel **3–5 bevorzugt, Standard 4** (Kennzahl; Jurybericht A, S. 28, 44, 52, 60; B, S. 28, 53)
  *Umsetzung:* Treppenhaus an die Fassade oder Befund «ohne Tageslicht».
- Spännertyp nach Gebäudetiefe: tief = Vierspänner mit Innentreppe, schmal = Laubengang für 3–4 Wohnungen; Laubengang kurz, thermisch getrennt, nie auf die Aussichtsseite, im Bestandsumbau nicht (Jury lobt/tadelt; Jurybericht B, S. 21, 84–85; A, S. 17, 36–37)
- Wenige Treppenhäuser sind sehr wirtschaftlich **7 Treppenhäuser / ~240 Whg** (Jury lobt; Jurybericht B, S. 36–37)
  *Umsetzung:* Kennzahl Wohnungen je Treppenhaus.
- Am Hang Splitlevel mit Durchlader-Lift im Treppenauge (Jury lobt; Jurybericht A, S. 14, 52, 60)
  *Umsetzung:* ab ~1 Geschoss Gefälle entlang der Hauslänge als Variante.
- Lift bei 3 Geschossen kaum wirtschaftlich, bei 5 mit gemeinsamem Kern für Neu- und Altbau schon **5 vs. 3 Geschosse** (Forschung; Teil 2, S. 80)
  *Umsetzung:* an Wohnungen je Kern knüpfen (§ 239b).
- Wohnungen nie über die Küche erschliessen (Jury tadelt; Jurybericht B, S. 85)

## Grundriss

- Wohnküche als grösster Raum, Küche am Fenster und an der Loggia, Essplatz an der Fassade; kleineres Wohnzimmer mit Flügeltüren abtrennbar (Jury lobt; Jurybericht A, S. 15, 28)
  *Umsetzung:* Befund bei innenliegender Küche.
- Rundlauf entlang der Fassade und abschliessbares Wohnzimmer lassen kompakte Wohnungen grosszügig wirken; zu knappe Zugänge getadelt (Jury lobt; Jurybericht A, S. 15, 36)
- Zimmer nur in Minimalgrösse schränken ein; Dielen entweder richtig gross oder knapp als Gang (Jury tadelt; Jurybericht B, S. 29, 101)
- Jede Wohnung mindestens zweiseitig orientiert; Vorsprünge, die Nachbarwohnungen die Sonne nehmen, getadelt (Jury tadelt; Jurybericht B, S. 53, 92)
- Bautiefen bis 30 m getadelt: viel Boden, dunkle Mitte, privatisierter Grünraum **ab 20 m Befund, Regel 12–16 m** (Jury tadelt; Jurybericht A, S. 15, 44, 45, 60, 68)
- Mindestens drei Grundtypen je Projekt; ein Typ für alles ist zu homogen (Jury tadelt; Jurybericht B, S. 13, 60)
- Tragend sind Trennwände und Kerne, Zimmerwände leicht; alle Innenwände tragend schränkt ein (Jury lobt; Jurybericht B, S. 52; A, S. 61)

## Wohnungsgrössen und Wohnungsmix

- Zielzahl als Richtwert, erreicht über knappe Flächen statt mehr Volumen **Sieger 147 von ~150 (98 %)** (Jury lobt; Jurybericht A, S. 4, 9, 15, 29)
  *Umsetzung:* unter 95 % des Ziels Befund «unter Erwartung».
- Preisgünstig: Flächen an der unteren Grenze der Wohnbauförderung ZH; Sieger A rund **2.5 Zi 59, 3.5 Zi 76, 4.5 Zi 92 m²** (aus Plan 1:250 gelesen) (Kennzahl; Jurybericht A, S. 10, 11, 33)
  *Umsetzung:* Modus «preisgünstig»; über +15 % je Zimmerzahl «grosszügig/teuer».
- Gehoben, Sieger B am Vierspänner **1.5 Zi 36, 3.5 Zi 100, 4.5 Zi 101, 5.5 Zi 119 m²**; Mix aus allen fünf Grössen 1.5–5.5, Flächen genau getroffen (Kennzahl; Jurybericht B, S. 7–8, 12, 26)
- Mehrheitlich Familienwohnungen, ergänzt durch Kleinwohnungen **>50 % ab 3.5 Zi** (Wettbewerbsprogramm; Jurybericht A, S. 11)
  *Umsetzung:* Szenario «Genossenschaft».
- Auf rund 500 m² mit 70 % Freifläche kaum mehr als eine Wohnung je Geschoss **≈500 m² → 1 Whg/Geschoss** (Forschung; Teil 2, S. 79)
  *Umsetzung:* unter ~600 m² Einspänner oder gestapelte Maisonnetten; Zweispänner erst mit Zusammenlegung. Kleinste Variante: fast quadratischer Einspänner, Treppenhaus mittig an der Strasse, nutzungsneutral (Teil 1, S. 36, 67).
- Zwei Wohnungen auf einer EFH-Parzelle einfach (Einliegerwohnung mit eigenem Zugang, Sitzplatz); ab drei droht Kompartimentierung; je Partei eigenes Dach, Keller und Garten erhält den Charakter **2 einfach; ≥3 schwierig** (Forschung; Teil 2, S. 90, 109–110)

## Eigentümer und Szenarien

- Eigentümer entscheiden selten rein finanziell (Gebrauchswert, Garten, Quartier) und kennen nur Verkauf oder Vererbung; schrittweise Veränderung wird vorgezogen, viele wollen im Quartier bleiben (Forschung; Teil 1, S. 4, 55)
  *Umsetzung:* Varianten «zweite Wohnung im Haus», «Anbau», «Ersatzneubau mit eigener Wohnung», «Etappe» (Neubau neben dem Bestand).
- Erbengemeinschaft: je Erbe eine Wohnung plus zwei 3- bis 4-Zimmer-Mietwohnungen, Haus in zwei Hälften teilbar **2 + 2** (Forschung; Teil 1, S. 57)
- Ältere Bauherrschaft: grosse schwellenlose Attikawohnung mit Lift aus der Garage, darunter gemischt (Forschung; Teil 1, S. 57)
  *Umsetzung:* Szenario «Eigentümer im Attika».
- Garten und bodennahes Wohnen sind allen sehr wichtig; Alterswohnung mit Garten gesucht; hybride Typen (EFH plus Kleinwohnung) fördern (Forschung; Teil 1, S. 53, 57; Teil 2, S. 69–70, 85)
  *Umsetzung:* EG-Wohnungen immer mit Garten; Szenario «Generationen» mit schwellenloser 2–2.5-Zimmer-Wohnung im EG.
- Ansprache: von 29 Parzellen 18 erreichbar, 10 Gespräche, 3 wirklich offen; Bereitschaft hängt am Lebensphasenwechsel **34 % Gespräch, 3/10 offen** (Kennzahl; Teil 1, S. 9, 51)
  *Umsetzung:* Baujahr und Haushaltsgrösse als Hinweis (amtlich, keine Namen).

## Bestand und Weiterbauen

- Weiterbauen statt Ersatzneubau; auf kleinen Parzellen überzeugt eine bescheidene Erweiterung am meisten (Jury lobt; Teil 2, S. 80–81, 118)
  *Umsetzung:* bei bestehendem Haus immer Bestandsvariante (Bestand/Abbruch/Neu farbig).
- Anbau muss Wohnungen schaffen, nicht nur Zimmer; 1–2 Zimmer sind marginal **keine Lösung für 50 Jahre** (Jury lobt/tadelt; Teil 2, S. 80, 85–86, 89–90)
  *Umsetzung:* Zuwachs an Wohnungen und HNF; unter einer Wohnung «geringe Wirkung».
- Weiterbauen schwacher Zeilenbauten überzeugte nicht (unbelichtete Flächen, CO₂-Vorteil unglaubwürdig); robuste Bauten erhalten (Jury tadelt; Jurybericht A, S. 17)
  *Umsetzung:* Bestandsvariante nur bei robustem Bestand, sonst begründet Ersatzneubau.
- Ersatzneubau mit Mietern in zwei Etappen realisierbar **2 Etappen** (Wettbewerbsprogramm; Jurybericht A, S. 9, 10, 36)
  *Umsetzung:* Häuser einzeln erschlossen, Garage abschnittsweise.

## Aussenräume der Wohnungen

- Jede Wohnung hat einen privaten, möblierbaren, zur Grösse passenden Aussenraum; nach Lärm, Privatsphäre, Aussicht gesetzt; eingezogene oder halb eingezogene Loggia an Wohnen und Küche (Wettbewerbsprogramm, Jury lobt; Jurybericht A, S. 10, 28, 44; B, S. 8, 21, 52–53, 92)
- EG-Wohnungen zusätzlich Sitzplatz mit eigenem Zugang; abgesenkte, schlecht belichtete Gärten getadelt (Jury lobt; Jurybericht B, S. 44, 85, 92)

## Gemeinschaft

- Mehrere kleine Gemeinschaftsräume, je Haus am Eingang, statt eines zentralen Pavillons (Jury; Jurybericht A, S. 28, 44)

## Kosten, Konstruktion, Nachhaltigkeit

- Kompakte Körper (Hülle zu Geschossfläche), vertikale Lastabtragung, übereinanderliegende Steigzonen, wenig Verkehrsfläche, angemessener Fensteranteil, wenig Volumen unter Terrain; grosse Abwicklung schlanker Zeilen belastet; Mietertrag zählt so viel wie Kosten (Wettbewerbsprogramm, Jury; Jurybericht A, S. 10, 11, 29; B, S. 13, 53, 60)
  *Umsetzung:* Kennzahlen Hüllfläche/GF, Verkehrsfläche/GF, UG-Volumen, Ertrag neben Kosten; Nasszellen übereinander.
- Low-Tech: einfache Abluft statt Komfortlüftung, Minergie-P ohne Zertifikat, PV auf Dächern, Teilunterkellerung; hoher Fensteranteil mit trotzdem schlechtem Tageslicht ist ein Doppelfehler (Wettbewerbsprogramm; Jurybericht A, S. 11, 29; B, S. 8, 61, 69)
- Holz-Hybrid: Holz auf Sockel aus Recyclingbeton, Betonkerne steifen aus; kleine Spannweiten, Holzverbunddecke 16 cm **16 cm** (Jury lobt; Jurybericht A, S. 28, 37, 44, 61)
- Eine Fassadenart je Haus; ungeschützte Holzschalung hinterfragt; Fassaden-PV im Baumschatten fragwürdig; verputzte Kompaktfassade bei Siedlungen kritisch, Klinker zweischalig oder Betonelemente gelobt (Jury; Jurybericht A, S. 15, 29, 44; B, S. 36, 52)
  *Umsetzung:* Aussenwand-Varianten nach Werthaltigkeit bewerten; Holz mit Vordach.
- SIA 500 überall (Wettbewerbsprogramm; Jurybericht A, S. 13, 15, 28)

## Bewertung der Varianten

- Sieg durch Ausgewogenheit, nicht Höchstleistung in einem Thema (Jury lobt; Jurybericht A, S. 14, 15, 29)
  *Umsetzung:* Mehrkriterien-Wertung (Städtebau, Freiraum, Wohnwert, Wirtschaftlichkeit, Umwelt), kein Kriterium unter einem Mindestwert.
