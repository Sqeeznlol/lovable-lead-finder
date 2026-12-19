# Architekt-Wissen Ablauf: Werkplan, Baubeschrieb, Bauzeit, Bauherr

Gelesen am 19. Dezember 2026 aus zehn Unterlagen (die PDFs liegen nicht im
Repository): Grundriss EG eines Doppelhauses und Musterplan 1:50 (je 1 S.),
Bauzeitenplan eines Wohnhauses (1 S.) und Baubeschrieb eines MFH mit 5
Wohnungen (10 S.), Grundlagen des Bauens (Kapitel 01 eines deutschen
Handbuchs, S. 5–34), Holzbau-Bulletin einer Wohnüberbauung (8 S.),
Arealentwicklung mit Richtprojekt-Plan, Arealbroschüre und
Mitwirkungsbericht, Bauherrenhandbuch (deutsch, 2016, 52 S.).

Ergänzt `docs/architekt-wissen.md` und `docs/architekt-wissen-wohnbau.md`.
Was dort schon steht (Plankopf-Felder, grafische Massstabsleiste,
Raumstempel je Phase, Baubeschrieb nach BKP dreistellig, Wandstärken 25 /
12.5–15 cm, Lift § 239b, Kern alle 25–30 m), steht hier nicht noch einmal;
hier nur, was neu ist oder genauer.

**Deutsches Recht:** Grundlagen des Bauens und Bauherrenhandbuch gelten in
Deutschland (HOAI, VOB, EnEV, BauNVO). Ihre Zahlen sind für die Schweiz nur
Vergleich und tragen die Marke «DE»; Fristen, Prozente und Gesetze ersetzen
SIA 102/112/118, PBG ZH und BKP. Keine DE-Zahl ungeprüft in eine Ausgabe.

Form je Regel: Regel. *Zahl* · Beleg · → Umsetzung.

## Werkplan 1:50

1. Raumstempel 1:50 als 8-Feld-Block: Nr. und Bezeichnung; FB/RB
   (Boden fertig/roh), FD/RD (Decke fertig/roh); Materialzeilen B, W, D;
   zuletzt BF (Bodenfläche). *8 Felder, Fläche auf 0.01 m²* · Musterplan
   S. 1, Legende «Raumstempel», Stempel 01–23 · → Komponente mit nr, name,
   fb, rb, fd, rd, boden, wand, decke, flaeche; nur im 1:50-Modus.
2. Rohboden = Fertigboden − Aufbau: Naturstein/Unterlagsboden −0.07,
   Nassraum −0.03; Rohdecke UK +3.45, abgehängte Decke +3.07. *7 / 3 cm* ·
   Musterplan S. 1, Räume 01, 08, 13, 22, 23 · → Aufbau je Belag als
   Konstante, RB automatisch.
3. Projektnullpunkt mit Meereshöhe in jedem Grundriss und Schnitt und im
   Plankopf: «±0.00 = 413.23 m ü. M.». *auf 0.01 m* · Musterplan S. 1, Raum
   08 und Plankopf · → Nullpunkt aus Bundesgelände, Text in jedes Blatt.
4. An jedem Fenster Brüstung roh BRr und Sturz roh STr. *BRr 0.35–0.77,
   STr 3.07* · Musterplan S. 1, Fassade B–B · → Fenstertyp mit brr/str;
   Wohnbau BRr ≈ 0.90 oder 0.00 raumhoch mit Geländer.
5. Abkürzungslegende: UK, OK, AK, iL, RH, WD, DD, BD, FD
   (Fundamentdurchbruch), FB, RB, FD, RD, SW, BRr, BRf, STr, STf, DW, Rad,
   BA. *21 Kürzel* · Musterplan S. 1, Legende · → nur verwendete einblenden.
6. Schraffurlegende: Beton, Backstein, Kalksandstein, Naturstein,
   Kunststein, Holzwerkstoff, Wärmedämmung, Leichtbauwand, Tragend
   (schwarz). *9 Felder* · Musterplan S. 1 · → Wandtyp → Muster; Holzbau
   braucht Holzwerkstoff und Dämmung.
7. Definition der Öffnungen als Planvermerk: Türhöhe = OK höherer fertiger
   Boden/Schwelle bis UK roher Sturz (Leichtbau Fertigmass); Fensterhöhe =
   OK fertige Bank bis UK roher Sturz (bei Aussendämmung fertiger Sturz).
   · Musterplan S. 1, Allgemeine Hinweise · → Textbaustein im Plankopf.
8. Vermerk «Allgemein gilt»: Masse am Bau prüfen, Unstimmigkeiten sofort
   bereinigen, Werkstattpläne zur Genehmigung, örtliche Vorschriften. ·
   Musterplan S. 1 · → fester Block auf 1:50; dazu «Volumenstudie, ersetzt
   kein Baugesuch.».
9. Plannummer nach Schema Projekt_Disziplin_Typ_Geschoss_Nr
   (6075_A_GR_EG_901); Blatt 84 × 60 cm für 1:50. · Musterplan S. 1,
   Plankopf · → `<Studie>_A_GR_<Geschoss>_<Nr>`, keine Büro- oder
   Personennamen.
10. Im Plankopf Nordpfeil und Situationsminiatur mit Lage des Gebäudes;
    Massstabsbalken 0–1–2–2.5 m bei 1:50. · Musterplan S. 1 · → 1:50 2.5 m,
    1:100 5 m.
11. Feuerwiderstand an Türen und Wänden beschriften (EI 30, EI 60 nbb,
    Panikfunktion, EI 60-Verkleidung bei Elektroverteilung). · Musterplan
    S. 1, Treppenhaus/Lift · → Treppenhaus Wohnbau EI 30 beschriften.
12. Schallwerte im Grundriss (Faltwand 52 dB, Akustikverkleidung mit
    Fläche). *52 dB* · Musterplan S. 1 · → Wohnungstrennwände mit Anforderung.
13. Drei Schnittlinien A–A, B–B, C–C mit Pfeil und Buchstabe an beiden
    Rändern ausserhalb der Massketten. · Musterplan S. 1 · → Längs-, Quer-
    und Treppenhausschnitt.
14. Masse unter 1 m in cm, sonst m mit hochgestelltem 5-mm-Rest (3.12⁵,
    36⁵); Öffnungen als Bruch Breite/Höhe (1.01/1.33). · beide Pläne S. 1 ·
    → Bemassungsformat.
15. Räume zweistellig nummeriert, Hinweis auf Nutzer (WC D/IV =
    hindernisfrei). · Musterplan S. 1 · → Nummer Geschoss.lfd (0.01).
16. 1:50 nur mit Materialangaben und eingearbeiteter Haustechnik, nie
    ohne; Entwurf 1:100, Details 1:10 bis 1:1. · Bauherrenhandbuch S. 12,
    24–25; Grundlagen S. 28 · → «Werkplan 1:50 EG» als Stufe nach dem
    Bauprojekt.

## Einfamilien-, Doppel-, Reihenhaus

1. Doppelhaushälfte 8.00 × 12.00 m gespiegelt: Strasse (Diele 15 m² mit
   Wendeltreppe an der Trennwand, G-WC 4.5, Gast 14.6) → Mitte (Küche
   12.7–13.4) → Garten (Wohnen/Essen 38.4 m² über volle Breite, Terrasse
   3.50 m tief). · Grundriss EG S. 1 · → Typ «Doppel-/Reihenhaus» im Auitekt.
2. Wandstärken Massivbau: Aussenwand mit Aussendämmung 36.5 cm,
   Haustrennwand 2 × 24 + 3 cm Fuge, leicht 11.5 cm. · Grundriss EG S. 1 ·
   → getrennte Doppelwand bei Reihen-/Doppelhaus (Schall).
3. Grundstück je Einheit im Mittel EFH 400, Doppelhaus 300, Reihenhaus
   200 m². *DE* · Grundlagen S. 11 · → Typvorschlag nach Fläche je Einheit.
4. Möblierung als Nachweis: Esstisch 6 Plätze, Sofa, Küche mit Insel,
   Schränke mit Länge/Tiefe (3.25/0.60), Auto auf Stellplatz. *Tiefe 0.60*
   · Grundriss EG S. 1 · → Möbelbibliothek.
5. Kasten mit baurechtlichen Eckwerten (Grundfläche, Vollgeschosse,
   Firsthöhe, Dachneigung) im Plan. *DE* · Grundriss EG S. 1 · → Kasten
   «Bauordnung» aus `bzo.ts` mit Artikel.
6. Geländekoten an Parzellenecken und Hauskanten relativ zu ±0.00
   (−0.05 bis −1.75). · Grundriss EG S. 1 · → Bundesgelände an den Ecken.

## Konstruktion und Aufbauten

1. Bodenplatte WU-Beton 25 cm auf Magerbeton 5 cm, Dichtigkeitsklasse 1;
   unter beheizten UG-Räumen 16 cm XPS. · Baubeschrieb S. 3–4 · → Schnitt.
2. Erdberührte Wand Beton 25 + 20 cm XPS. *45 cm* · Baubeschrieb S. 4.
3. Kompaktfassade Backstein/Beton + 20 cm Steinwolle + Putz, U 0.16. *≈38
   cm* · Baubeschrieb S. 4, 6 · → Wandstärke Variante Putz.
4. Decken Stahlbeton 28–50 cm. · Baubeschrieb S. 5 · → mindestens 28 cm.
5. Bodenaufbau Wohnen: Estrich 70 + Trittschall 20 + EPS 22 = 112 mm plus
   Belag (Parkett 15, Platten 10). *12–13 cm* · Baubeschrieb S. 8–9.
6. Flachdach: Dampfsperre, 140 mm PIR (Terrasse 120), zweilagig,
   extensiv begrünt; Terrasse Platten auf Stelzlagern; Securanten. ·
   Baubeschrieb S. 6.
7. Fenster Holz-Metall 3-fach, Uw 1.0, Ug 0.6; Treppenhausverglasung
   vogelfreundlich. · Baubeschrieb S. 5.
8. Schächte R60 ummauert; Wohnungstür EI 30 mit Rw 42 dB; Zimmertüren
   2.20 m. · Baubeschrieb S. 5, 8 · → Raumstempel/Grundriss.
9. Kanalisation VSA im Trennsystem; Dachwasser in Versickerungsgalerie;
   Fallrohre aussen an der Nordfassade. · Baubeschrieb S. 4, 6 · →
   Umgebungsplan, Nordansicht.

## Holzbau

1. Hybrid: UG und Treppentürme Ortbeton (Sockel, Aussteifung),
   Wohngeschosse Holz. *3 Holzgeschosse auf 1 UG* · Holzbau S. 1 · → Kerne
   schwarz, BKP 211 Kerne/UG, 214 Holzbau.
2. Holz-Beton-Verbunddecke 80 mm Beton auf 120 mm Brettstapel; mit
   Anhydrit 65 + Trittschall 30 total ≈ 295 mm. · Holzbau S. 1, 5 · →
   Geschosshöhe Holz = lichte Höhe + 0.30 m.
3. Aussenwand Ständer C24 60/240 im Achsmass 625 mm; Aufbau
   Dreischichtplatte 27, Lattung 40, Holzfaser 15, Ständer 240, OSB 15 als
   Luftdichtung, Gipsfaser 15. *≈350 mm* · Holzbau S. 5 · → Fenster- und
   Wandraster auf Vielfache von 0.625 m; Luftdichtung im BKP 214.
   (Hinterlüftete Variante mit 490 mm steht in architekt-wissen.md.)
4. Innenwände tragend und nichttragend als Holzständer mit Gips. · S. 1.
5. Vorgelagerte Laubenschicht als eigene Holzkonstruktion vor der Hülle;
   Boden mit 1 % Gefälle (≈0.5 m Aufbau), oberste Schicht immer mit Dach
   (3 %). · Holzbau S. 1, 5 · → Variante «Laubenschicht» zur Hofseite.
6. Geländer Holz 40/260, Pfosten 40/150, Füllung Drahtseil. · S. 5.
7. Mengen je m² GF: Brettstapeldecke 0.61 m², Rahmenholz 0.034 m³. · S. 8 ·
   → BKP 214 über Mengen hochrechnen.
8. Höchstens drei Akzentfarben plus Holz natur. · S. 1.
9. Holzbauingenieur, Bauphysik und Brandschutz ab Vorprojekt. · S. 8.

## Kennzahlen SIA 416

1. Datenblatt je Projekt: GSF, GGF, GF, GV, Wohnungen, Bauzeit. · Holzbau
   S. 8 · → unter jeder Studie.
2. Holz-Wohnüberbauung am Siedlungsrand: GF/GSF 0.82, GGF/GSF 23 %, GV/GF
   3.04 m, GF je Wohnung 189 m² (mit UG, Kernen, Lauben). · Holzbau S. 1, 8
   · → Plausibilität: Wohnungen ≈ GF ÷ 170–190, GV ≈ GF × 3.0.
3. Dichtes Areal: ≈90 Wohnungen je ha, AZ ≈ 1.4. · Arealbroschüre S. 2, 7.
4. Kompaktheit (Hüllfläche/Volumen) je Variante; grösste Fenster nach
   Süden, wenige kleine nach Norden; Schlafen nach O/N. · Bauherrenhandbuch
   S. 29–30; Grundlagen S. 14 · → Kennzahl je Variante, Fensteranteil je
   Himmelsrichtung abstufen.

## Haustechnik und Ausstattung

1. Erdsonden-WP mit Bodenheizung und Free-Cooling, Komfortlüftung, PV.
   *4 Sonden à 190 m für 5 Wohnungen (≈150 m je Wohnung)* · Baubeschrieb S.
   1, 7 · → Technikraum im UG.
2. Lift 600 kg/8 Personen, Kabine 1.10 × 1.40 × 2.10, Tür 0.90 × 2.00, auch
   bei 5 Wohnungen. · Baubeschrieb S. 1, 7 · → bei Stockwerkeigentum als
   Option auch unter der Pflichtgrenze.
3. Unter der Liftpflicht Treppenhaus so bemessen, dass ein Lift
   nachrüstbar ist; im EG ein Zimmer mit Bad hindernisfrei. ·
   Bauherrenhandbuch S. 21–22.
4. Je Wohnung Waschmaschine und Tumbler, Gegensprechanlage, bodenebene
   Dusche. · Baubeschrieb S. 7–8 · → Waschturm in jedem Grundriss.
5. Flexibel: Zimmer gleicher Grösse, Trennwände zwischen Zimmern leicht,
   Nasszellen an einer Steigzone. · Bauherrenhandbuch S. 22; Grundlagen S.
   9, 26 · → Pluspunkt «nutzungsneutral» (Zimmer ±2 m²).
6. Keller prüfen: ohne UG spart Zeit und Geld. · Bauherrenhandbuch S. 9 · →
   Variante «ohne UG» mit Abstellraum im EG, wenn oberirdisch parkiert.

## Baubeschrieb und Kosten

1. Gliederung: Beteiligte, Lage, Nutzung, Grundlagen (Planliste),
   Allgemeines, dann BKP 0–5. · Baubeschrieb S. 1–2.
2. Planliste: Situation, Grundrisse UG bis Attika, Schnitte, Fassaden,
   Umgebung. *5 Planarten* · Baubeschrieb S. 2 · → Vollständigkeit prüfen.
3. Verwendete Positionen: 05, 101–103, 112, 121, 131, 171–177, 196, 201,
   211, 212, 221.1, 221.6, 222, 224–228, 230, 240, 244, 250, 258, 261,
   271–275, 281–287, 290, 400, 500. *≈40* · Baubeschrieb S. 2–10.
4. Ausbau (Küche, Garderobe, Böden, Platten, Apparate) als Budget je
   Wohnungstyp; Käuferwünsche separat. *6 Posten* · Baubeschrieb S. 6–9.
5. BKP 290: Architekt, Bauleitung, Bauingenieur, Elektro, HLK, Sanitär,
   Bauphysik, Akustik, Geometer, Geologe; BKP 500: Bewilligungen,
   Anschlussgebühren, Versicherungen, Revisionspläne, Energie bis Übergabe.
   *10 Planer* · Baubeschrieb S. 9–10.
6. Jede nicht beschriebene Leistung kostet nachher mehr; Positionen nie
   leer, sondern «noch nicht festgelegt». · Grundlagen S. 19–20.
7. Kostenstufen: Schätzung → Berechnung → Anschlag → Feststellung; passt
   die Berechnung nicht, wird die Planung angepasst. · Bauherrenhandbuch S.
   12–13, 24, 27 · → Auitekt heisst «Grobkostenschätzung ±25 %» (SIA 102),
   nie «Kostenvoranschlag».
8. Honorar Neubau 10–13 % der Bausumme *DE*; bis zur Bewilligung 27 % der
   Leistung (HOAI 2/7/15/3) *DE*. · Bauherrenhandbuch S. 23; Grundlagen S.
   25 · → nur Plausibilitätsband.
9. Erstellung ≈ 20 % der Lebenszykluskosten; Klinker wenig Unterhalt, Putz
   periodisch streichen, Holz je nach Schutz. · Bauherrenhandbuch S. 24,
   29, 32, 37 · → Unterhalt bei der Wahl der Aussenwand nennen.
10. Wettbewerb senkt Baukosten bis 6 %. · Bauherrenhandbuch S. 42 · → bei
    grossen Arealen als Hinweis.
11. Hang und Baugrund sind Kostentreiber; Industriestandort oder Deponie
    meiden. · Grundlagen S. 12; Bauherrenhandbuch S. 16–18 · → Hangzuschlag
    als Annahme; belasteter Standort oder Grundwasser roter Befund und
    Spanne «Gründung offen».
12. Mehrwertabgabe entsteht mit Um- oder Aufzonung, fällig bei Bau. ·
    Mitwirkung S. 27–28 · → Kostenposition zum Baubeginn.
13. Geändertes Projekt zeigt Differenz zur vorigen Schätzung (Soll-Ist). ·
    Bauherrenhandbuch S. 27–28.

## Bauzeitenplan

1. Balkenplan in Kalenderwochen, Wohnhaus 52 Wochen vom Rohbau UG bis
   Inbetriebnahme, 32 Gattungen in Ablaufreihenfolge. · Bauzeitenplan S. 1.
2. Rohbau UG (Platte, Garage, Kellertreppe) ≈ 4 Wochen, EG bis DG ≈ 5
   (≈1–1.5 Wochen je Geschoss). · Bauzeitenplan S. 1.
3. Elektro-Leerrohre vor jeder Decke, abschnittsweise mit dem Rohbau. ·
   Bauzeitenplan S. 1.
4. Drainage, Abwasser, Abdichtung UG vor dem Verfüllen. · Bauzeitenplan S.
   1.
5. Dach direkt nach Rohbau (≈5 Wochen), dann Fenster: Meilenstein
   «Gebäude dicht» vor jedem Innenausbau; Gerüst nicht ab- und wieder
   aufbauen. · Bauzeitenplan S. 1; Grundlagen S. 28–30.
6. Rohinstallation Sanitär, Elektro, Heizung (≈14 Wochen) vor Putz und
   Estrich. · Bauzeitenplan S. 1.
7. Estrich mit eigener Trocknung, danach Platten, Türen, Böden
   (W29–38). · Bauzeitenplan S. 1; Baubeschrieb S. 9.
8. Küche, Umgebung und Zufahrt zum Schluss; Baureinigung alle ≈3 Wochen;
   Inbetriebnahme letzte 2 Wochen. · Bauzeitenplan S. 1.
9. Holz-Hybrid 48 Wohnungen mit UG: 28 Monate. · Holzbau S. 8 · → ab 40–50
   Wohnungen mindestens 24 Monate.
10. Vorlauf bis Entscheid ≈ 12 Monate, Planung und Bewilligung ≈ 6. *DE* ·
    Grundlagen S. 8.
11. Jeder Rückstand verschiebt die Folgegewerke; Eigenleistung braucht
    Puffer, Fertigteile verkürzen. · Bauherrenhandbuch S. 26–27; Grundlagen
    S. 28–30.

## Baugrube und Nachbarn

1. Geologisches Gutachten bestimmt Fundation und Baugrubensicherung;
   Rühlwand entlang knapper Grenzen; Rissprotokolle bei Nachbarn; Geometer
   setzt Fluchten. · Baubeschrieb S. 2–3 · → Risiko «Baugrubensicherung»,
   wenn das UG näher als die Aushubtiefe an der Grenze liegt.

## Arealentwicklung

1. Weg: Leitsätze → Studienauftrag (4 Beiträge) → Richtprojekt →
   Mitwirkung 1 Monat → Bebauungsplan und Umzonung → Wettbewerb je
   Baufeld. · Mitwirkung S. 3, 25.
2. Richtprojekt bis Genehmigung ≈ 22 Monate (Entwurf 5, Vorprüfung 6,
   Auflage, Urnenbeschluss, Genehmigung); Bauprojekt ≈ 5 Jahre nach
   Richtprojekt. · Mitwirkung S. 20, 28 · → Block 18–24 Monate, wenn der
   ÖREB eine Planungspflicht nennt.
3. Richtprojekt legt nur Volumen, Höhen, Nutzungsanteile, Freiraumcharakter
   fest; Fassade, Balkone, Grundrisse erst im Bauprojekt. · Mitwirkung S. 5,
   8, 20 · → Darstellungsstufe «Richtprojekt» ohne Möbel und Fassaden.
4. Grünflächenziffer 40 %, unversiegelt; TG zählt nur mit ≥ 60 cm
   Substrat; grosse Bäume nie auf der TG. · Mitwirkung S. 5, 8, 13, 16 · →
   Kennzahl und Schnitt (TG-Decke = Terrain − 0.60 − Decke).
5. Ökologische Vorrangflächen ≥ 25 % der Grünfläche, 90 % einheimisch. ·
   Mitwirkung S. 11, 17–18.
6. Preisgünstig ≥ 10 % (Projekt 15 %, Etappe 1: 18 %), dazu 10 %
   altersgerecht. · Mitwirkung S. 18–20; Broschüre S. 7 · → Szenario «Areal».
7. EG an lärmiger Strasse: Gewerbe oder Maisonette mit Aussenzugang;
   Hochhaus-EG nie Wohnung; Ateliers mit Galerie (≈75 m²). · Mitwirkung S.
   18, 20; Broschüre S. 7.
8. Lärm mit heutigem Tempo rechnen, Tempo 30 nur als Chance. · Mitwirkung
   S. 13, 21.
9. Lange Strassenfront: Punktbauten auf zweigeschossigem Sockel, gestaffelt.
   · Mitwirkung S. 6.
10. Hochhaus nur im Eignungsgebiet, 3-Stunden-Schatten; Starkstromleitung
    nach NISV (> 90 m ohne Wirkung). · Mitwirkung S. 4, 6 · → ab 25 m
    Schattenfigur; Leitung als Prüfpunkt im Ort.
11. Bewohner-PP unterirdisch, Besucher an der Arealkante, Rampe früh ab
    Hauptstrasse; PP je Etappe 30–490 mit Provisorien. · Mitwirkung S. 11,
    14–15; Plan 4.
12. Veloplätze aus aGF und aus Zimmerzahl, das Höhere zählt (VSS 40 065). ·
    Mitwirkung S. 9, 20.
13. Wegnetz in beiden Achsen hindernisfrei; Längsparkierung 70 cm Abstand
    zum Velostreifen. · Mitwirkung S. 5, 14–15.
14. Etappen 4'000–22'000 m², je mit eigener TG und preisgünstigem Anteil;
    Darstellung 1:1000 Regelgeschoss plus Etappenleiste (Alt, Neu, hoch,
    zwischengenutzt, TG, preisgünstig). · Plan 4.
15. Arealenergie: Erdsondenfeld als Saisonspeicher, PV ≈ 40 % Strom, HBV
    und Recyclingbeton. · Broschüre S. 10.
16. Schulraum: 2 Züge, Tagesschule, Dreifachhalle ≈ 7'000 m² Land. ·
    Mitwirkung S. 2–3, 25.
17. Mitwirkungsbericht: je Leitsatz Zustimmung (4 Stufen) und Tabelle
    Rückmeldung/Antwort/Entscheid (keine Änderung, Hinweis, Änderung,
    Ergänzung). · Mitwirkung S. 2–24 · → Einwände-Tabelle erzeugbar.
18. Holzbau-Areal: Winkelbauten bilden zur Strasse einen halboffenen Hof,
    Lücke als Fenster zur Landschaft; Hofseite Lauben, Landschaftsseite
    grosse Fenster; ≈8 Wohnungen je Kern über 3 Geschosse. · Holzbau S. 1,
    3–4.

## Ablauf für Bauherren

1. Phasen mit Lieferung: Grundlagen, Vorplanung (Schätzung), Entwurf
   (Beschrieb, Berechnung), Bewilligung, Ausführung, Vergabe vorbereiten,
   Vergabe, Bauleitung, Betreuung. *9* · Bauherrenhandbuch S. 12–13 · → die
   Studie steht vor dem Vorprojekt (SIA 102, 21–22).
2. Baugesuch braucht Nachweise Statik, Schall, Wärme, Brandschutz und
   Situationsplan des Geometers; die Studie liefert keinen. ·
   Bauherrenhandbuch S. 24, 38, 44 · → Checkliste «fehlt noch».
3. Braucht die Studie eine Ausnahme: roter Befund «ordentliches Verfahren,
   länger». · Bauherrenhandbuch S. 24.
4. Grundstück prüfen: Lage, Beschaffenheit, Infrastruktur, Planungsrecht,
   Grundbuch (Dienstbarkeiten), Baugrund (Grundwasser, Altlasten). *6
   Gruppen* · Bauherrenhandbuch S. 14–18; Grundlagen S. 12, 15 · →
   Unbekanntes als «prüfen», nie «gut».
5. Raumprogramm in 12 Fragen (Zimmer, Ebenen, offen/geschlossen, Küche,
   Bad und WC, Gäste, Stauraum, Garten/Balkon, künftige Lebenslage). ·
   Bauherrenhandbuch S. 20–21 · → Formular, eine Frage je Bild.
6. Versicherungen (Bauherrenhaftpflicht, Bauwesen, Gebäude schon in der
   Bauzeit) als BKP 5. · Bauherrenhandbuch S. 34–35.
7. Vergabe, Bauleitung, Abnahme, Bautagebuch, Sicherheitskoordination: nicht
   Sache des Auitekt, nur im Ablauf genannt (CH: SIA 118, BauAV). ·
   Grundlagen S. 29–32; Bauherrenhandbuch S. 25–28.
8. Flächenbegriffe: deutsches «Nutzfläche» ≠ HNF; der Auitekt bleibt bei
   SIA 416. · Bauherrenhandbuch S. 44–47.

## Was der Auitekt daraus erzeugen kann

Jede Ausgabe ist eine Schätzung mit Quelle und dem Satz «Volumenstudie,
ersetzt kein Baugesuch.».

* **Baubeschrieb nach BKP:** Gliederung und ≈40 Positionen aus dem
  Baubeschrieb; Aufbauten je Aussenwand (Putz 38 cm, Holz 35 cm, UG 45 cm,
  Dach, Böden); Ausbau als Budget je Typ; leere Stellen «noch nicht
  festgelegt». Datei `src/lib/architekt/baubeschrieb.ts` mit
  `baubeschrieb.test.ts`.
* **Bauzeitenplan:** Balken in Wochen nach der Abfolge oben (Rohbau je
  Geschoss, Dach, «Gebäude dicht», Installation, Estrich mit Trocknung,
  Ausbau, Umgebung), 52 Wochen als Massstab für ein Haus, Holz-Hybrid
  ≈28 Monate für ≈50 Wohnungen; davor Vorlauf und bei Planungspflicht 18–24
  Monate Sondernutzungsplanung. `src/lib/architekt/bauzeit.ts`,
  `src/components/architekt/Bauzeitenplan.tsx`, `bauzeit.test.ts`.
* **Kostenschätzung:** ±25 % nach BKP-Hauptgruppen, Hülle fix, Ausbau als
  Budget, BKP 29 Honorare und BKP 5 Nebenkosten getrennt, Zuschläge Hang
  und Gründung als Annahme, Mehrwertabgabe, Unterhalt je Aussenwand, Soll-Ist
  zur vorigen Fassung; Datenblatt SIA 416 daneben.
  `src/lib/architekt/kosten.ts`, `kosten.test.ts`.
* **Ablauf für Bauherren:** Phasenleiste mit Stand der Studie, Checklisten
  Grundstück, Raumprogramm und fehlende Nachweise, Verfahrensweg bei
  Arealen, Einwände-Tabelle. `src/lib/architekt/ablauf.ts`,
  `src/components/architekt/Ablauf.tsx`.
* **Werkplan 1:50 EG:** Raumstempel mit Koten, Legenden, Nullpunkt,
  Plannummer, Öffnungs- und Brandschutzbeschriftung.
  `src/components/architekt/Raumstempel.tsx`, `werkplan.test.ts`.
