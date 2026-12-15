# CALC YOU LATER

Vom Lead zur Kaufpreisempfehlung, und in einem Tag zum Angebot. Reiter
«Calc You Later» (`/calc`).

Die Idee, am 16. November an Julian weitergegeben: Lele gibt einen Lead
ein, und es kommt alles heraus -- Landwert, mögliche Hauptnutzfläche,
Kubatur, Baukosten, Verkaufserlös, Gewinn, Grösse der Fläche, Chancen,
Risiken. Dann ein Ablauf, der nicht länger als einen Tag dauern darf.
«Wichtig, dass es schnell Resultate gibt, die halten.» Seit dem
19. November geht er durch vier Hände bis zum fertigen Kaufangebot
(siehe «Der Ablauf: ein Tag, vier Hände»).

## Was gerechnet wird

Drei Bewertungen, die höchste bestimmt den Preis (`src/lib/calc.ts`):

| | Rechnung | Woher |
|---|---|---|
| **Neubau zum Verkaufen** | Erlös − Baukosten − Abbruch − Gewinn = Landwert | Flächen aus der Machbarkeit (`machbarkeit.ts`): Ziffer und Hülle, die engere gilt |
| **Neubau zum Vermieten** | Nutzfläche × Miete × 12 ÷ Rendite − Baukosten − Abbruch − Gewinn = Landwert | Miete aus Inseraten, sonst BFS für Baujahre ab 2021; in Kloten Julians Anlegerrechnung (siehe unten) |
| **Bestand** | das Höhere aus Ertragswert (vermietbare Fläche × Miete × 12 ÷ Rendite) und Flächenwert (vermietbare Fläche × 57.8 % des Verkaufspreises je m²; Tim, 20. November; ältere Häuser nur in der Stadt Zürich; Häuser ab Baujahr 1970 überall mit 71.9 %, aus Tims Prüfung vom 20. November) | Wohnungen laut Register, bei Gewerbe im Haus (Kategorie 1040) Fussabdruck × Geschosse × 77 %; Miete laut Eingabe, sonst BFS nach Baujahr |

Die Empfehlung ist dieser Wert minus Abschlag (Vorgabe 10 %), auf
10'000 abgerundet. Der Bestand wird bewertet, wenn das Register drei
oder mehr Wohnungen führt oder jemand Mieten einträgt.

### Hauptnutzfläche nach Julians Praxisformel

    Grundstück × Ausnützung ÷ Vollgeschosse × (Vollgeschosse + 0.66) × 0.77

Dieselbe Formel wie in der Potenzialrechnung (`potential.ts`, Migration
`20260904120000_hnf_praxisformel.sql`). Das Attika zählt 0.66 eines
Vollgeschosses, ausser die Zone verbietet Dachgeschosse; eine
Baumassenziffer wird über 3.2 m Geschosshöhe zur Ausnützung. Die
Grenzabstände rechnet die Formel nicht: lassen sie weniger zu, steht
das unter den Risiken. Nur wo die Zone keine Ziffer nennt, rechnet die
Machbarkeit (Hülle). Hochweidstrasse 9: 1'411 m² × (1.8 ÷ 3.2) ÷ 2 ×
2.66 × 0.77 = 813 m² (vorher 611 m² mit Hülle und ohne Attika).

### Mehrere Parzellen als ein Projekt

Julian, 16. November: «Parzelle nebenan, wenn man kaufen kann:
dazukaufen, besseres Angebot.» Und am 2. Dezember zur Dietlikerstrasse 50
und 52 in Kloten: «wenn ich das anwähle, muss die gesamte CALC dann wieder
stimmen» und «welche Parzelle du nimmst zu welchem Preis, damit Tim auch
sieht, von wo was». Die Seite holt die Nachbarparzellen beim Bund
(Kataster, Gebäuderegister, Zonenplan). Was angekreuzt ist, rechnet mit
dieser Parzelle als ein Projekt:

  * **Die ganze Rechnung gilt für alle Parzellen zusammen**: Land,
    Nutzfläche, Kubatur, die drei Wege, Bauordnung, Chancen und Risiken
    (`zusammen.gesamt`). Nutzfläche je Parzelle nach Praxisformel,
    zusammengezählt; ab der Arealfläche der Bauordnung (Kloten: 3'000 m²,
    sonst eine Annahme, änderbar) +10 % Arealüberbauung.
  * **Sind Zahlen eines Projekts über alle Parzellen bekannt** (Studien,
    Pläne), gehören sie in «Nutzfläche des gemeinsamen Projekts» und
    «Baukosten des gemeinsamen Projekts». «Nutzfläche laut Projekt» gilt
    weiter nur für diese eine Parzelle.
  * **Der Bestand des Projekts ist die Summe der Häuser**, jedes mit seinem
    eigenen Wert (`bestandSumme`). Mieten und Flächen von Hand gehören zum
    Haus dieser Parzelle. Bis zum 2. Dezember rechnete das gemeinsame
    Projekt alle Häuser mit dem Mietertrag der einen Parzelle.
  * **Jede Parzelle hat ihren Preis** (Tafel «Welche Parzelle zu welchem
    Preis»): was sie allein wert ist (die höchste ihrer drei Bewertungen),
    plus ihr Anteil an dem, was das gemeinsame Projekt mehr hergibt als
    alle einzeln. Geteilt wird der Mehrwert nach Nutzfläche. So gehen die
    Preise auf, von welcher Parzelle aus man auch rechnet; ihre Summe ist
    der Wert des Landes als ein Projekt. Ein Mehrwert zählt erst ab
    CHF 10'000; ist das Projekt weniger wert als die Parzellen einzeln,
    steht jede mit ihrem eigenen Wert da.
  * **Bis zum 2. Dezember** ging der ganze Mehrwert an die Parzelle, von
    der aus gerechnet wurde (der Nachbar bekam nur seinen Wert allein).
    Rechnete man vom Nachbarn aus, war derselbe Mehrwert ein zweites Mal
    versprochen, und bei einem bekannten gemeinsamen Projekt kostete die
    kleinere Parzelle mehr als die grössere. Die alte Zahl steht weiter
    da, als Spielraum beim Verhandeln («verkauft der Nachbar zu seinem
    Wert allein, liegen für diese Parzelle bis ... drin»).
  * **Derselbe Eigentümer**: das Kästchen «ins selbe Angebot nehmen» beim
    Nachbarn. Dann gilt die Empfehlung für diese Parzellen zusammen, und
    sie stehen unter «Für das Angebot». Ohne Kästchen gilt die Empfehlung
    für diese Parzelle allein, und nur sie steht im Angebot. (Vorher
    standen alle angewählten Nachbarn im Angebot, der Preis galt aber nur
    für eine Parzelle.)

Im Test: 1'000 m² mit einem Nachbarn von 2'500 m² (zusammen 3'500 m², also
Arealbonus): Mehrwert CHF 344'098; diese Parzelle trägt 28.57 % der
Nutzfläche bei und bekommt CHF 98'314 davon, Empfehlung CHF 970'000 statt
880'000 allein; Spielraum bis CHF 1.33 Mio. (das war vorher die
Empfehlung, CHF 1.19 Mio. nach Abschlag).

**Nachbarn in einer Bauzone ohne Ziffer.** Am 17. November waren in
Zürich Aussersihl alle Nachbarn gesperrt («keine Bauzone mit Ziffer»).
Die Quartiererhaltungs- und Kernzonen nennen im Zonenplan des Kantons
fast nie eine Ziffer (gezählt an 3'300 Zonenflächen um Zürich, Kilchberg
und Uster: 1 von 971 Quartiererhaltungszonen, 5 von 187 Kernzonen),
manche nicht einmal Geschosse. Bauzonen sind es trotzdem. Seither:

  * Ein Nachbar ohne eigene Ziffer rechnet mit der Dichte dieser Parzelle
    (ihre Nutzfläche je m² Land). Das ist eine Annahme und steht so da:
    in der Zeile des Nachbarn, in der gemeinsamen Rechnung und als Satz
    bei den Risiken.
  * Ist diese Parzelle selbst nicht gerechnet (keine Ziffer, kein Umriss),
    verlangt die Seite zuerst die Ausnützung unter «Zone von Hand».
  * Ob eine Zone Bauzone ist, sagt der Code des Kantons (C11 bis C14:
    Wohnen, Gewerbe, Misch- und Zentrumszonen). Öffentliche Bauten,
    Erholung, Strassen, Bahn und Wald lassen sich nicht ankreuzen, auch
    wenn sie eine Ziffer nennen.

### Vorgaben von Julian (16. November)

  * **Gewinn** 20 % des Erlöses (beim Vermieten: des Werts).
  * **Baukosten je m² Nutzfläche**, inklusive Nebenkosten, nach dem
    Verkaufspreis: unter 15'000 rund 6'000, darüber 7'000, über 20'000
    8'000, über 25'000 9'000. Gerechnet ohne Treppe, als Gerade durch die
    Mitte jeder Stufe (12'500 → 6'000 ... 27'500 → 9'000), begrenzt auf
    6'000 bis 9'000. Der Abbruch kommt dazu (CHF 250 je m² Bestand).
  * **Mietwohnungen**: Baukosten CHF 6'500 je m².
  * **Hanglage** 10 bzw. 20 % teurer. Die Steigung kommt aus dem
    Geländemodell des Bundes (Höhen je 15 m um den Punkt); ab 10 %
    Steigung +10 %, ab 20 % +20 % (von Julian bestätigt).
  * **Nähe zu Zürich** teurer: +10 % am Hauptbahnhof, gleichmässig
    weniger bis 0 % in 25 km (von Julian bestätigt).
  * Die Baukosten gelten je m² verkaufbarer Nutzfläche (bestätigt).
  * **Kleine Projekte** (18. November, am Projekt YOMORI): «Bei Projekten
    unter 10 Mio. Baukosten sind die Baukosten 30 % höher.» Gemessen an
    den Baukosten vor diesem Zuschlag; in der Seite als Annahme änderbar.
    Gilt auch für Mietwohnungen; zusammen mit Nachbarn entscheidet die
    Grösse des gemeinsamen Projekts.
  * **Kilchberg**: Verkaufspreis 20'000 bis 30'000 je m²
    (`src/lib/erloes-angaben.ts`, gerechnet mit der Mitte).

### Zahlen eines bekannten Projekts

Sind Pläne oder Zahlen des Bauherrn bekannt, gehören sie in «Nutzfläche
laut Projekt» und «Baukosten laut Projekt» (gesamt, ohne Abbruch). Sie
gehen der Formel und dem Register vor und ersetzen Preisstufe und
Zuschläge.

**Abgleich an YOMORI** (Wallisellerstrasse 9, Kloten, Parzelle 6315,
711 m², W4), Zahlen des Projekts von Julian am 18. November:

| | Nutzfläche | Baukosten | Landwert | Empfehlung |
|---|---|---|---|---|
| Projekt YOMORI | 724 m² | CHF 5.5 Mio. | CHF 2.4 Mio. | |
| CALC bis 18. November (Formel) | 638 m² | CHF 4.09 Mio. | CHF 1.6 Mio. | CHF 1.43 Mio. |
| CALC mit Zuschlag kleines Projekt | 638 m² | CHF 5.31 Mio. | CHF 0.37 Mio. | CHF 0.33 Mio. |
| CALC mit den Zahlen des Projekts | 724 m² | CHF 5.5 Mio. | CHF 0.96 Mio. | CHF 0.86 Mio. |

Gemessen in der Seite mit den Daten von Bund und Kanton; Erlös in allen
Zeilen CHF 11'250 je m² (Verkäufe in Kloten 2023 bis 2025). Der Zuschlag
bringt die Baukosten nahe an das Projekt (5.31 statt 5.5 Mio.), die
Formel unterschätzt die Nutzfläche um 12 %. Den Landwert von CHF 2.4 Mio.
erreicht die Rechnung erst mit einem Erlös von CHF 13'735 je m² (bei
20 % Gewinn): mit welchem Verkaufspreis YOMORI rechnet, ist die offene
Zahl. `calc.test.ts` hält die Zeilen fest.

### Ein bewilligtes Projekt auf der Parzelle (2. Dezember, Parzelle 6425 in Kloten)

Julian: «6425 Parzelle will ich rechnen in Kloten», dann: «ist Bau
bewilligt, steht da; da muss auch der Link sein direkt in das Bauamt mit
der Ausschreibung». Die Parzelle (Dietlikerstrasse 51, 1'206 m², W4) trägt
im Gebäuderegister ein bewilligtes Haus mit 16 Wohnungen und 1'451 m²
Wohnfläche; ein bestehendes Gebäude führt das Register dort nicht. Eine
Gegenprüfung der Kalkulation fand, was seither gilt:

  * **Ausschreibung und Bauamt.** Über der Rechnung steht beim Projekt die
    Ausschreibung des Baugesuchs (Datum, Nummer im Amtsblatt, Wortlaut),
    gesucht über die Parzelle und, wo sie neu vermessen ist, über Strasse
    und Hausnummer (`src/lib/projekt-gesuch.ts`). Das Amtsblatt zeigt eine
    Publikation ein Jahr lang; danach führen die Knöpfe zum Bauamt der
    Gemeinde und zu dessen Baupublikationen (`src/lib/bauamt.ts`: nur
    Gemeinden, deren Adressen nachgesehen sind; Kloten am 2. Dezember).
    Ältere Zürcher Ausschreibungen lädt «Baugesuche» mit «aeltere» nach
    (die offene Datei reicht bis Juni 2022 zurück). Die EGRID kommt dabei
    aus dem Gebäuderegister zum Herunterladen (`tools/baugesuche_register.py`),
    nicht vom Dienst des Bundes: vier Jahre wären rund 80'000 Abfragen
    gewesen, der Bund nennt 40 je Minute und verlangt für Mengen den
    Download (Nutzungsbedingungen der BGDI, Ziffer 2.3). Im Probelauf
    bekamen so 10'248 von 15'461 älteren Zeilen ihre EGRID; die übrigen
    findet die Seite über Strasse und Hausnummer.
    Hausnummern liest die Seite, wie sie in den Ausschreibungen stehen:
    «6, 8» ist eine Liste, «57 - 73» mit zwei ungeraden Enden meint nur
    diese Strassenseite, und nach «und Betpurstrasse» beginnt eine andere
    Strasse. Solange gesucht wird, steht kein Urteil da; scheitert die
    Suche, sagt die Seite das statt «keine Ausschreibung geladen».
  * **Zwei Projekte Seite an Seite.** Führt das Register auch auf einer
    Nachbarparzelle ein Projekt, steht es als Risiko da: hier Parzelle 6424
    (Dietlikerstrasse 49, 20 Wohnungen, 1'580 m²), ausgeschrieben in einem
    Gesuch mit gemeinsamer Tiefgarage. Das Gesuch nennt die alten
    Parzellen; dass es 6424 und 6425 sind, ist aus Adressen und Grenze
    erschlossen. Die Nachbarn lädt CALC dafür von selbst, sobald die
    Parzelle ein Projekt trägt.
  * **Der Nachbar rechnet mit seinem Projekt.** Angekreuzt zählt auch beim
    Nachbarn das bewilligte Projekt statt der Formel (1'580 statt
    1'269 m²); zusammen 3'031 m² auf 2'490 m² Land. Zahlen eines Projekts,
    aus dem Register oder von Hand, zählen im gemeinsamen Projekt, wie sie
    dastehen: auf sie kommt kein Bonus, auch nicht ab der Arealfläche
    (vorher standen zwei bewilligte Projekte auf 3'106 m² mit 3'334 m² als
    «Gebäuderegister» da, wo das Register 3'031 m² führt). Der Bonus des
    gemeinsamen Projekts gilt für die Parzellen, die nach Formel rechnen.
    Rechnet jede Parzelle mit einem Projekt, heisst die Nutzfläche
    «Projekte aller Parzellen», und kein Bonus steht als gerechnet da.
    Liegt der Arealbonus nur auf einem Teil, steht bei ihm, worauf er
    nicht liegt («nicht auf Parzellen mit eigenem Projekt und nicht auf
    Parzelle 7 mit der Dichte des Projekts»); die Rechnung legt den Satz
    zur Zahl (`zusammen.bonusNicht`), die Ansicht baut ihn nicht nach. Ein
    Nachbar ohne eigene Ziffer rechnet mit der Dichte der Hauptparzelle,
    wie sie ist, zusammen und allein: sie trägt deren Bonus schon (sonst
    war das gemeinsame Projekt «weniger wert als die Parzellen einzeln»,
    sobald der Familienbonus über den Knopf gesetzt war). Baukosten von Hand gehören zum Projekt der
    einen Parzelle; mit Nachbarn rechnet das gemeinsame Projekt mit den
    Baukosten je m² der Annahmen, bis jemand die «Baukosten des gemeinsamen Projekts» einträgt,
    und das steht als Risiko da.
  * **Familienbonus am Projekt gemessen.** Das Register nennt jede Wohnung
    mit Zimmern und Fläche. Art. 23 verlangt mehr als die Hälfte der
    Wohnungen mit mindestens 4 Zimmern und über 40 % der Fläche: hier 9 von
    16 und 64 %. Die Tafel «Bauordnung» sagt «im Projekt erfüllt» mit
    diesen Zahlen statt «offen». Ob der Bonus bewilligt ist, zeigt das
    Register nicht; gerechnet wird er auf einem Projekt nie.
  * **Sätze aus dem Weg, der den Preis bestimmt.** Bestimmt das Vermieten
    den Preis, stehen «Kleines Projekt», «Hanglage» und der Preis einer
    Wohnung nicht mehr bei den Risiken: sie stammen aus dem Verkaufen. Die
    Anlegerrechnung rechnet CHF 6'500 Baukosten ohne Zuschläge (Julians
    Vorgabe); was Hang und Nähe zu Zürich kosten würden, steht als Zahl da
    (hier CHF 7'630 statt 6'500 je m², CHF 1.64 Mio. weniger für das Land).
    Ob sie gelten sollen, entscheidet Julian. Dasselbe gilt, wenn der
    Bestand den Preis bestimmt und das Vermieten das Land bewertet (es
    bringt mehr als das Verkaufen): «bleibt nichts für das Land» stand
    sonst neben CHF 3.05 Mio. Land aus dem Vermieten.
  * **Gespeichert wird erst mit Lage und Gelände.** «CALC anlegen»
    speicherte, sobald der Preis dastand, also möglicherweise ohne Neigung
    und Nähe zu Zürich; ein Entwurf lud sie nie nach. Die Knöpfe sind
    seither gesperrt, bis das Umfeld geladen ist, und ein Entwurf ohne
    Umfeld holt es beim Öffnen nach. Trägt die Parzelle ein Projekt, wartet
    das Speichern auch auf die Nachbarn (sonst fehlte das Risiko «Projekt
    nebenan» im gespeicherten Ergebnis). Jede dieser Abfragen hat eine Frist
    von 8 Sekunden: antwortet ein Dienst nicht, bleibt seine Angabe leer,
    und die Knöpfe werden frei. Scheitern die Nachbarn, steht es da, mit
    «Noch einmal versuchen».
  * **Wortlaut.** «Kein bestehendes Gebäude» statt «Kein Gebäude im
    Register», wo das Register ein bewilligtes führt; die Stufe mit
    Untergeschoss heisst nicht mehr «Obergrenze» (Projekte kamen darüber);
    das Projekt, mit dem gerechnet ist, steht als eigene Stufe da. Die
    Firsthöhe (Kloten W4: 5 m) misst das Dach über der Gebäudehöhe
    (14.7 m) und steht nicht mehr als Höhe des Hauses.

Die Zahlen der Seite, mit Hang (Neigung 14.8 %) und 8.3 km bis Zürich:
Verkaufen 6'000 × 1.10 × 1.067 = CHF 7'040 je m², Baukosten 10.22 Mio.
(über der Grenze von 10 Mio., also ohne die 30 % für kleine Projekte),
Landwert CHF 2.84 Mio.; Vermieten CHF 8.0 Mio., Empfehlung CHF 7.2 Mio.
Ohne Hang lägen die Baukosten vor Zuschlag unter 10 Mio., und der Bau
wäre mit 30 % Zuschlag CHF 1.86 Mio. teurer als mit Hang: der Sprung an
der Grenze ist Julians Vorgabe und bleibt, bis er etwas anderes sagt.
`bauprojekt.test.ts` rechnet den Fall nach.

### Anlegerrechnung für Neubau zum Vermieten (2. Dezember)

Julian, am Beispiel Kloten: Mietwohnungen mit gutem Mix vermieten sich zu
CHF 450 je m² und Jahr; Anleger kaufen solche Neubauten zu 3.1 %
Bruttorendite; davon gehen CHF 6'500 Baukosten und CHF 2'500 Gewinn je m²
Nutzfläche ab. 450 ÷ 3.1 % = 14'516, minus 6'500 und 2'500 bleiben
CHF 5'516 je m² Nutzfläche für das Land (Julian nannte gerundet 13'000 und
4'500). Gilt nur, wo er es gesagt hat (`ANLEGER_ORTE`: Kloten); überall
sonst rechnet das Vermieten wie bisher, ausser jemand setzt Miete, Rendite
des Anlegers und Gewinn je m² unter «Annahmen, Vermieten».

Bestimmt das Vermieten den Preis, misst CALC dessen Landwert an dem, was in
der Gemeinde für Bauland bezahlt wird, und sagt, was drei Zehntel mehr
Rendite kosten. Neubrunnenstrasse 15 in Kloten (1'889 m², W4): Verkaufen
CHF 4.03 Mio. (2'130 je m², im Rahmen des Medians von 2'171), Vermieten
CHF 8.99 Mio. (4'760 je m², mehr als das Doppelte), Bestand CHF 6.95 Mio.;
Empfehlung CHF 8.09 Mio.; bei 3.4 statt 3.1 % Rendite CHF 2.17 Mio.
weniger.

### Bauordnung

Jede Gemeinde hat ihre eigene Bauordnung (Julian, 2. Dezember: «auch die
BZO lesen und dann verstehen», «achte, dass überall andere BZO ist»,
«damit Tim auch sieht, von wo was und BZO eingelesen ist»).
`src/lib/bzo.ts` führt, was gelesen ist: Erlass, Stand, Adresse des
Dokuments, Datum des Lesens, je Zone die Grundmasse und die Boni mit
Artikel und Bedingung. Für jede andere Gemeinde sagt die Seite, dass ihre
Bauordnung nicht eingelesen ist, und zeigt keinen Bonus.

  * **Welche Fassung gilt, sagt der ÖREB-Kataster**, nicht die Webseite der
    Gemeinde. Für Kloten: Bau- und Zonenordnung vom 15. Juni 2013, Stand
    2. Februar 2019 (oerebdocs.zh.ch, Dokument 5484). Auf kloten.ch liegt
    daneben der Text der Teilrevision 2022 mit umbenannten Zonen: er gilt
    noch nicht. (Am 2. Dezember stand hier zuerst diese Fassung als Quelle;
    die Artikel 22, 23 und 39 bis 41 lauten in beiden gleich.)
  * **Kloten, Art. 19**: zwölf Wohnzonen (L2, W2a bis W5, WG2a bis WG5)
    mit Ausnützung, Voll-, Dach-, Attika- und Untergeschossen, Gebäudehöhe.
    Familienbonus +10 % (Art. 23; nicht in L2; mehr als die Hälfte der
    Wohnungen mit mindestens 4 Zimmern und über 40 % der Nutzfläche; nicht
    zusammen mit dem Gewerbebonus), Arealüberbauung +10 % ab 3'000 m²
    (Art. 39 bis 41), Gewerbebonus 20 oder 10 % in den WG-Zonen (Art. 22).
    Abgeglichen mit allen 239 Zonenflächen, die der Zonenplan des Kantons
    für Kloten führt (`bzo.test.ts`).
  * **Die Boni rechnen in der Formel mit** (Julian, 2. Dezember: «unsere
    Formel dann auch anpassen mit den anderen, da muss auch das rein»):

        Grundstück × Ausnützung × (1 + Bonus) ÷ VG × (VG + 0.66) × 0.77

    Wo die Bauordnung gelesen ist und die Zone ihn kennt, zählt der
    Familienbonus von selbst; der Knopf «Familienbonus» schaltet ihn ab
    (`familieAus`). Die Arealüberbauung zählt ab ihrer Arealfläche auch
    für eine einzelne Parzelle, nicht nur für mehrere zusammen. Von zwei
    Boni rechnet einer, der grössere: ob Familien- und Arealbonus zusammen
    gelten, sagt die Bauordnung von Kloten nicht; was der zweite brächte,
    steht als Chance mit Zahl da. Zahlen eines Projekts bekommen keinen
    Bonus. Wo keine Bauordnung gelesen ist, rechnet kein Bonus von selbst;
    setzt ihn jemand, steht er als Risiko da («nicht geprüft»). Der
    Gewerbebonus steht nur da: CALC rechnet Wohnungen.
    Neubrunnenstrasse 15 damit: 1'864 statt 1'695 m², Verkaufen CHF 4.47
    statt 4.03 Mio., Vermieten CHF 9.93 statt 8.99 Mio., Empfehlung
    CHF 8.93 statt 8.09 Mio.
  * **Die Tafel «Bauordnung»** zeigt Erlass und Stand mit dem Knopf zum
    Dokument, die Masse der Zone, je Bonus Artikel, Bedingung und ob er
    gerechnet ist, und die Nutzfläche Stufe um Stufe: Praxisformel, mit
    Bonus, mit ganzem Attika- oder Dachgeschoss, dazu ein anrechenbares
    Untergeschoss (Obergrenze), und was Projekte erreicht haben.
  * **Warum die Bauordnung mehr zulässt als die Formel**: Flächen in Dach-
    und Untergeschossen zählen nur zur Ausnützung, soweit sie je Geschoss
    die Fläche eines durchschnittlichen Vollgeschosses überschreiten
    (§ 255 Abs. 2 PBG). In der W4 kommen zu vier Vollgeschossen also bis zu
    zwei Geschosse, die keine Ausnützung brauchen; die Formel zählt 0.66.
    Neubrunnenstrasse 15: Formel 1'695 m², mit Familienbonus 1'864, mit
    ganzem Attika 2'000, Obergrenze 2'400; Tim rechnete 2'100. Die vier
    Studienaufträge zur Dietlikerstrasse 50 und 52 (1'572 m², mit
    Familienbonus) kamen auf 1'895 bis 2'058 m², die Obergrenze liegt dort
    bei 1'997 m². Das Geschoss über den Vollgeschossen bleibt in der
    Formel bei 0.66 und das Untergeschoss zählt nicht, bis Julian oder Tim
    es anders sagen; wer ein Projekt kennt, trägt dessen Nutzfläche ein.
  * **Eine Gemeinde einlesen**: im ÖREB-Auszug eines Grundstücks der
    Gemeinde das Dokument der Bauordnung öffnen (Rechtsvorschriften zur
    Grundnutzung), die Tabelle der Grundmasse und die Artikel der Boni
    lesen, in `BZO` eintragen, mit dem Zonenplan des Kantons abgleichen
    (`bzoAbgleich`, als Test). Nichts eintragen, was nicht gelesen ist.

### ÖREB-Auszug direkt vom Kanton

Julian, 2. Dezember: «ÖREB kannst du direkt laden». CALC holt den Auszug
zur Parzelle selbst (`src/lib/oereb-dienst.ts`), ohne dass jemand ein PDF
hochlädt; ein hochgeladener Auszug geht vor. Wo der Dienst des Kantons
liegt, sagt der Bund je Gemeinde (Ebene «Stand ÖREB-Kataster»). Nachgesehen
am 2. Dezember mit je einem Grundstück: Zürich, Luzern, Thurgau und Bern
antworten und erlauben den Abruf aus dem Browser; die Antworten sind
unterschiedlich verpackt (der Leser nimmt alle vier); Zug sperrt den Abruf
(dort bleibt das Hochladen). Luzern brauchte 6.5 Sekunden: die Rechnung
wartet nicht darauf.

Der Auszug nennt zu jeder Beschränkung die Rechtsvorschriften. Daraus:

  * **Ob die eingelesene Bauordnung die geltende ist**: nennt der Kataster
    für dieses Grundstück genau das eingelesene Dokument, steht «Laut
    ÖREB-Kataster ist das die Fassung, die für dieses Grundstück gilt».
    Nennt er ein anderes (die Gemeinde hat revidiert), steht es rot bei der
    Bauordnung und als Risiko: neu einlesen.
  * **Wo nichts eingelesen ist**, stehen die geltenden Vorschriften mit
    ihren Adressen da (Bau- und Zonenreglement, Sondernutzungspläne).
  * **Was sonst auf dem Grundstück liegt**: «Ausserdem laut ÖREB-Kataster:
    Quartierplan (100 %), Baulinie (20 m) ...», ohne die Zone selbst und
    ohne die Lärmstufe. Eine Änderung mit Vorwirkung steht als Risiko da.
  * Die Rechnung ändert der Auszug nicht. Eigentümer nennt er nicht.

### Der Verkaufspreis je m²

Er ist der grösste Hebel. Am 16. November rechnete die Hochweidstrasse 9
in Kilchberg mit der Annahme CHF 9'500 und empfahl CHF 3.16 Mio.; mit
Julians 25'000 und der amtlichen Zone waren es CHF 5.81 Mio., mit der
Praxisformel CHF 7.78 Mio. Woher er
kommt, in dieser Reihenfolge:

  1. Stadt Zürich: amtlich, neue Eigentumswohnungen, Median
     (`tools/erloes.py`, 2025: CHF 18'229 aus 223 Verkäufen).
  2. Angaben von Julian je Gemeinde (`src/lib/erloes-angaben.ts`).
  3. Sonst die Annahme CHF 9'500, als solche gekennzeichnet.

Unter dem Preis steht, wenn es abweicht, welcher Erlös zum bezahlten
Landpreis der Gemeinde passt und was eingetragene Kaufinserate
verlangen, je mit einem Knopf zum Übernehmen.

Jede Annahme lässt sich ändern, und unter «Herkunft jeder Zahl» steht,
was amtlich, was berechnet und was Annahme ist.

## Wie das Ergebnis dasteht

Julian, 2. Dezember: «studiere auch das Design mit den Auflistungen, was
macht Sinn und was nicht». Der Anlass: an der Neubrunnenstrasse 15 stand
in den Kacheln «Landwert CHF 4.03 Mio.» aus dem Verkaufen, während die
Empfehlung auf CHF 8.99 Mio. aus dem Vermieten ruhte. Seither
(`src/components/calc/Ergebnis.tsx`, `calc-ergebnis.test.tsx`):

  1. Der Satz mit dem Preis.
  2. Vier Kacheln, die für jeden Weg gelten: Grundstück, mögliche
     Nutzfläche, Kubatur, Wohnungen.
  3. «Drei Wege, der höchste zählt»: der Weg, der den Preis bestimmt, steht
     zuerst. Jede Tafel nennt oben ihr Ergebnis mit einem Balken, darunter
     je m² Grundstück und je m² Nutzfläche, dann den Weg dahin. Baukosten,
     Erlös, Gewinn und Landwert stehen einmal, bei ihrem Weg; daneben, was
     in der Gemeinde für Bauland bezahlt wird.
  4. Mit Nachbarn: «Welche Parzelle zu welchem Preis».
  5. «Bauordnung»: Erlass, Masse, Boni, Nutzfläche Stufe um Stufe.
  6. Chancen und Risiken; aufklappbar «Warum CHF ... je m² Verkaufspreis»
     und «Herkunft jeder Zahl» (neu mit Bauordnung, Verkaufen, Vermieten
     und den Parzellen des Projekts).

Die Annahmen stehen in Gruppen (Bauen, Verkaufen, Vermieten, Bestand und
Angebot) statt als ein Raster aus siebzehn Feldern. Der Hinweis zum Erlös
(«zum Bauland passt CHF ...») steht nur oben, wenn das Verkaufen den Preis
bestimmt.

## Woher die Zahlen kommen

| Angabe | Quelle | Gilt für |
|---|---|---|
| Adresse, Parzelle, Fläche | Suchdienst und Kataster des Bundes | ganze Schweiz |
| Gebäude: Fläche, Geschosse, Baujahr, Wohnungen | Gebäude- und Wohnungsregister des Bundes | ganze Schweiz |
| Zone: Ziffer, Geschosse | Zonenplan des Kantons Zürich | ZH; sonst eigene Liste (TG) oder von Hand |
| Umriss, bebaubare Fläche | eigener Bestand, `machbarkeit_grundlage` | ZH, TG |
| Bauland, Eigentumswohnung, Einfamilienhaus | amtliche Statistik, `public/preise.json` | ZH (BL nur Bauland) |
| Miete je m² | BFS, Strukturerhebung 2024, je Kanton und Bauperiode (`tools/mieten.py`) | ganze Schweiz |
| Belastete Standorte, ÖV-Güteklasse | Bund und geodienste.ch | ganze Schweiz |
| Steigung des Geländes | Höhendienst des Bundes (swissALTI3D) | ganze Schweiz |
| Verkaufspreis je m² | Statistik Stadt Zürich; sonst Angabe Julian oder Annahme | Stadt Zürich |
| Baugesuche im Umkreis von 300 m | eigener Bestand, `baugesuche_umkreis` | geladene Kantone |

Die Mieten des BFS sind Bestandsmieten: was heute im Durchschnitt
bezahlt wird, nicht was ein Inserat verlangt. Je Gemeinde veröffentlicht
das BFS nichts. Neu holen:

    # Adresse «master» des jüngsten Eintrags unter
    # https://dam-api.bfs.admin.ch/hub/api/dam/assets?orderNr=je-d-09.03.03.06
    python3 -I tools/mieten.py <datei.xlsx> src/lib/mieten-daten.ts

## Verkaufspreis je m²: aus den Preisen der letzten Jahre

Julian, 17. November: «Die Preise stimmen nicht ... schaue genau alle
Preise an, die letzten paar Jahre, und begründe es auch.» Bis dahin galt
in der Stadt Zürich das Mittel der Neubauten der ganzen Stadt und sonst
eine Annahme von CHF 9'500. Seither (`src/lib/preis-herleitung.ts`,
Daten `public/preise-reihen.json` aus `tools/preise_reihen.py`, monatlich
im Ablauf «Preise»):

  * **Stadt Zürich, amtlich je Quartier.** Statistik Stadt Zürich nennt
    den Preis je m² Wohnfläche im Stockwerkeigentum je Quartier und Jahr.
    Gerechnet wird mit 2023 bis 2025, jedes Jahr mit dem Trend der ganzen
    Stadt auf 2025 gebracht und nach Verkäufen gewichtet. Unter 30
    Verkäufen im Quartier gilt der Kreis, sonst die ganze Stadt; die Seite
    sagt es. Die Quartiere liegen 2023 bis 2025 zwischen CHF 13'300
    (Affoltern, Schwamendingen) und 24'400 (Fluntern).
  * **Übriger Kanton Zürich, berechnet.** Der Kanton veröffentlicht nur
    den Median je Wohnung. Geteilt wird durch die Fläche der verkauften
    Wohnungen: der Median der Wohnungen in Mehrfamilienhäusern ab 1980 aus
    dem Gebäuderegister, geeicht an der Stadt Zürich, wo beides amtlich
    ist (die verkauften Wohnungen waren 2023 bis 2025 2.7 % grösser).
    Drei Jahre, jedes mit dem Trend der Marktregion (Gerade durch zehn
    Jahre) auf 2025 gebracht und nach Verkäufen gewichtet.
  * **Neubauten ohne Zuschlag.** In der Stadt Zürich kosteten sie je m²
    2021 bis 2025 zwischen 94 und 103 % des Durchschnitts aller Wohnungen.
  * **Prüfung.** Kilchberg ergibt CHF 26'050, in Julians Spanne von 20'000
    bis 30'000 (16. November). Der Test `preis-herleitung.test.ts` hält
    das fest und rechnet ein kleines Beispiel von Hand nach.
  * Auf der Seite steht unter dem Preis «Warum CHF … je m² Verkaufspreis»:
    jeder Schritt als Satz, dazu die Preise der letzten elf Jahre
    (Wohnung, je m², Bauland, Einfamilienhaus) mit der Zahl der Verkäufe.
  * Ausserhalb des Kantons Zürich gibt es keine solchen Zahlen: dort
    bleibt die Annahme, als solche gekennzeichnet.

## Adresse, Parzelle oder EGRID

Gesucht wird beim Bund (geo.admin.ch, Adressen aus dem Gebäude- und
Wohnungsregister, Parzellen aus der Amtlichen Vermessung).

  * Eine Hausnummer, die es nicht gibt, sagt die Seite so und bietet die
    nächsten Nummern derselben Strasse an. «Rechnen» nimmt dann keine
    still. Am 17. November: «Dietlikerstrasse 55 in Kloten» gibt es nicht,
    daneben 54, 56 und 57. Vorher fand die Suche wegen «in» und Komma die
    Lindenstrasse 55, und «Rechnen» hätte sie genommen.
  * Ohne Adresse geht es über die Parzelle: «Kloten 2061», «Parzelle 2061
    Kloten» oder die EGRID. Die Postleitzahl für Homegate kommt dann aus
    dem Register der Gebäude auf der Parzelle.

## Comparis und Homegate

Beide verbieten das automatische Auslesen und sperren Programme aus.
Das gilt für Mieten wie für Kaufpreise.
Sperren werden nicht umgangen. Die Seite öffnet darum nur die Suche
(Homegate nach Postleitzahl, Comparis nach Ort, dazu eine Suche nach
Inseraten an der Adresse), und ein Mensch überträgt zwei, drei
vergleichbare Wohnungen: Fläche und Netto-Miete. Der Median je m² ist
die Marktmiete. Der Test `calc-daten.test.ts` wird rot, wenn Code diese
Seiten selbst abruft.

Nachgesehen am 17. November (Julian: «wieso nicht? was brauchst du,
damit das geht»):

  * Homegate antwortet einem Programm schon auf `robots.txt` mit der
    Sperre von Cloudflare (403), Comparis auf die Mietsuche mit 403.
  * Homegate, Disclaimer: die Informationen sind «nur für Browsingzwecke
    für den privaten Eigengebrauch» frei; der Benutzer erklärt sich
    einverstanden, sie «weder zu kopieren, noch zu veröffentlichen».
  * Comparis, rechtliche Hinweise: der Benutzer unterlässt es, «die
    zugänglichen Daten zu kopieren»; bei Verstössen behält sich Comparis
    rechtliche Schritte vor.

Automatisch geht es darum nur mit einer Quelle, die es erlaubt:

  * Popety.io: dort besteht ein bezahltes Abo mit Schnittstelle (Projekt
    Maradona). Das Angebot nennt Anzeigen und Transaktionen. Ob die
    Schnittstelle Inserate mit Fläche und Preis liefert, steht nicht auf
    der öffentlichen Seite: dazu braucht es den Schlüssel als
    GitHub-Secret und einen Blick in die Dokumentation.
  * Eine Lizenz der Portale selbst oder eines Datenanbieters. Kostet
    Geld; das entscheidet Julian.

## Chancen und Risiken

Regeln über gemessenen Zahlen, kein Sprachmodell; jeder Satz nennt die
Zahl, auf der er steht. Geprüft werden unter anderem: Reserve, Alter
des Hauses, Landwert und Wohnungspreis gegen die amtlichen Preise der
Gemeinde, Baugesuche im Umkreis, ÖV, Hülle statt Ziffer, fehlender
Umriss, Zone von Hand, Besitzstand, Denkmalschutz, Ortsbild, belasteter
Standort, Mieter im Haus, unbekannte Miete.

## Der Ablauf: ein Tag, vier Hände

Julian, 19. November: «Ein Agent muss ein Angebot machen ... David
kontrolliert den vorgeschlagenen Preis, er kann entscheiden, welche
Firma das Angebot macht und welche Schriftart ... dann Tim, er visiert
den finalen Preis, dann kommt es zu mir, ich überprüfe es, und am
Schluss wieder zu David, der das Angebot verschickt. Aber Tim muss auch
nochmals bestätigen.»

    Entwurf      der Agent rechnet, wählt Parzellen und Empfänger, reicht ein
    Prüfung      David: Urteil über die Empfehlung mit Grund, Preis, Firma, Vorlage, Schrift
    Visum        Tim visiert den Preis (ändert er ihn, mit Grund)
    Kontrolle    Julian prüft Empfänger, Parzellen, Wortlaut, Preis
    Bestätigung  Tim bestätigt noch einmal
    Versand      David lädt das PDF, schickt es und trägt den Versand ein
    Gesendet

Mit dem Einreichen startet die Uhr: 24 Stunden bis zum Versand. Die
Liste und das Cockpit zeigen, was wartet und was überfällig ist. Aus
Visum, Kontrolle, Bestätigung und Versand geht es mit Grund zurück zu
David; abgelehnt wird mit Grund, wieder geöffnet als Entwurf.

Reihenfolge, Rollen und Uhr erzwingt die Datenbank, nicht die Seite
(Migrationen `20261116140000_kalkulation.sql` und
`20261119120000_angebot.sql`, Funktion `kalkulation_schritt`): die
Spalten des Ablaufs, Firma, Vorlage, Schrift, Urteil und Grund lassen
sich von aussen nicht schreiben; Firma und Wortlaut ändern nur David
beim Prüfen und Julian bei der Kontrolle. Ohne Empfänger lässt sich
nichts einreichen. Was vorher in «Freigabe» lag, liegt jetzt bei Tim.

**Empfänger.** Im Entwurf stehen die Parzellen (die Hauptparzelle und
die Nachbarn, mit denen die Empfehlung rechnet; von Hand ergänzbar,
mit GB-Blatt) und die Menschen: Eigentümer, Vertretung oder Makler,
mit Anrede und Adresse, vorgeschlagen aus dem Grundbuch-Feld. Der Agent
kreuzt an, wer den Brief bekommt. Daraus entstehen Adressfeld
(«Anna & Peter Muster»; beim Makler «Z. Hd. Herrn ...») und Anrede
(«Sehr geehrte Frau Muster, sehr geehrter Herr Muster»). Ob der Lead
über Aurora oder per Mail kam, steht dabei.

**Rollen.** Wer prüft, visiert, kontrolliert, versendet und für welche
Firma unterschreibt, steht in der Tabelle `angebot_person` (Reiter,
ganz unten «Wer was tut»; ändern darf nur ein Admin). Namen, Telefon
und E-Mail stehen nur dort, nie im Repository. Ist bei einer Rolle ein
Konto hinterlegt, tut nur dieses Konto den Schritt; sonst zählt der
Name im Verlauf, wie bisher.

**Bescheid geben.** Aurora hat keinen Dienst für Mail oder SMS. Über
jedem Schritt steht, wer am Zug ist, mit den Knöpfen «E-Mail» und
«WhatsApp»: sie öffnen Mailprogramm oder WhatsApp mit Empfänger,
Aufgabe, Adresse, Betrag und Link. Automatisch verschicken (und Leads
aus einem Postfach lesen) braucht ein Konto bei einem Versanddienst und
ein Postfach; beides kann nur Julian einrichten.

**Lernen.** David muss sagen, ob die Empfehlung zu tief, richtig oder
zu hoch ist, und warum (die Datenbank verlangt einen Satz und prüft,
dass der Preis zum Urteil passt). Aus allen Kalkulationen nach seiner
Prüfung rechnet die Seite, wie weit das, was am Ende geboten wird, von
der Empfehlung liegt (Median, im selben Kanton, sobald es dort drei
sind) und zeigt beim nächsten Prüfen «Aus N Rückmeldungen: im Mittel
X % der Empfehlung, hier also CHF ...», mit den letzten Gründen.
Julians Formel ändert sich dadurch nicht; der Vorschlag steht daneben.
Testdaten zählen nie.

## Gutachten

Liegt ein Markt- und Mietwertgutachten vor, lädt man es in CALC unter
«Bestand und Mieten» hoch. Aurora liest es im Browser (pdf.js) und
behält nur die Zahlen: Marktwert, Stichtag, Kataster-Nr., Grundstück,
Zone, Baujahr, Gebäudevolumen, Nutzfläche, Mietzins heute, Mietwert
(heutiger Zustand und neuwertig), Kapitalisierungssatz, Ertragswert,
Versicherungswert. Nutzfläche und Mietzins gehen in die Rechnung, wo
nichts von Hand steht. Den Marktwert rechnet CALC nicht um: er steht
als Vergleich neben der Empfehlung («sind 99 % davon»). Am ersten
echten Gutachten (23. November) wurden alle Angaben so
gelesen, wie sie im Dokument stehen, mit pdf.js und mit pdftotext gleich.

## Das Kaufangebot

Das PDF entsteht im Browser (`src/lib/angebot-pdf.ts`, jsPDF), jede
Zeile als echter Text. Drei Kleider, die Farben an den Vorlagen
gemessen:

  * **stimo Unternehmungen** wie die Arbergstrasse (Hauptlayout):
    Deckblatt im Verlauf #292f78 zu #18ad90 mit Strasse, Ort und
    Luftbild, Brief, «Über uns» mit den vier Referenzen, Unterschrift
    mit «Wir suchen Bauland».
  * **Lebensraum Schweiz AG** wie Meilen und Niederglatt: dunkles
    Deckblatt (#222a2b, Mint #9fd6b4), Brief mit nummerierten
    Bedingungen, Preis im dunklen Feld, Anzahlung und Rest.
  * **Studer Immobilien Schweiz AG** genau wie die Word-Vorlage vom
    23. November: Logo oben rechts, Empfänger, Datum eingerückt,
    «Unverbindliches Kaufangebot» fett und unterstrichen, Preis in
    Zahlen und Worten, die Eckpunkte Kaufpreis, Beurkundung,
    Eigentumsübertragung, Besichtigung und Gültigkeit mit 1.5 Zeilen,
    drei feste Absätze, «Inhaber» und Name, Fuss mit Adresse und
    www.studer-immobilien.ch. Alle Masse aus dem Dokument (Ränder 1440
    Twips, Datum 6372 Twips eingerückt, Logo in EMU); verglichen Zeile
    für Zeile, innerhalb von 0.1 mm. Es ändern Eigentümer, Preis und
    Parzellen, dazu Datum, Eigentumsübertragung und Gültigkeit; die
    Vorlagen unten gelten für Studer nicht.

Fünf Vorlagen, aus den Briefen auf ihr Gerüst zurückgeführt
(`src/lib/angebot.ts`): Bauland (Arbergstrasse), Bestandsliegenschaft
(Glattalstrasse, Oberhasli), mit Baubewilligung (Meilen), Bieterverfahren
(Niederglatt), unverbindlich mit Reservation (Volketswil). Je Angebot
ändern Datum, Empfänger, Anrede, Parzellen mit Fläche, Zone, Ortsteil,
Anlass, Nutzung, Besitzantritt, Bindung, Anzahlung, Unterschriften
und der Kontakt oben rechts; der Wortlaut lässt sich ganz ersetzen und
mit «Vorlage» zurückholen.

Schriften: Avenir, Arial und Calibri dürfen nicht mitgeliefert werden.
Freie Schriften (SIL Open Font License, `public/schriften`, je Normal
und Fett, auf Latein beschnitten): Nunito Sans statt Avenir, DM Sans
(wie Glattalstrasse), Carlito statt Calibri, Source Serif; dazu
Helvetica statt Arial (Studer). Helvetica ist so breit wie Arial, also
bricht jede Zeile wie in Word; jsPDF rundet ihre Breiten, darum misst
`angebot-pdf.ts` mit der genauen Tabelle. Fotos und Unterschriften als
Bild fehlen mit Absicht: das Repository ist öffentlich. Das Logo von
Studer liegt in `public/marken` (ohne Angaben aus Kamera und Photoshop),
weil die Vorlage es zeigt und es ohnehin öffentlich ist; bei stimo steht
der Name der Firma als Schrift.

## Prüfen

    npx vitest run src/lib/__tests__/calc.test.ts          # die Rechnung, von Hand nachgerechnet
    npx vitest run src/lib/__tests__/bzo.test.ts           # Bauordnungen gegen den Zonenplan des Kantons
    npx vitest run src/lib/__tests__/oereb-dienst.test.ts  # ÖREB-Auszug vom Kanton, vier Kantone
    npx vitest run src/components/__tests__/calc-ergebnis.test.tsx   # wie das Ergebnis dasteht
    npx vitest run src/lib/__tests__/calc-daten.test.ts    # Antworten des Bundes, Portal-Links
    npx vitest run src/lib/__tests__/angebot.test.ts       # Anrede, Vorlagen, Lernen, das PDF mit pdftotext
    tools/kalkulation-probe.sh                             # beide Migrationen in einer Wegwerf-Datenbank:
                                                           # Reihenfolge, Rollen, Uhr, Rechte

## Noch nicht gebaut

Die dritte Stufe (nach der Reservation: Studie und Due Diligence) ist
für das Werkzeug «noch nicht wichtig» und fehlt.

## Ganze Liegenschaften in der Stadt Zürich (15. Dezember)

Julian zur Langstrasse 191: «viel zu tief, müsste so zwischen 9 und 13 Mio.
sein». CALC rechnete 446 m² zu CHF 12'000 (Flächenwert), Empfehlung 4.82 Mio.
Statistik Stadt Zürich veröffentlicht den Medianpreis ganzer Liegenschaften je
m² Grundstücksfläche nach Quartier, Kreis und Zone (LIMA, Datensatz od5141,
Reihe «Preis pro m2 Grundstücksfläche», «Ganze Liegenschaft»).

  * Spalte nach Zone: Q → QU, K → KE, Z → ZE, W2 → W2, W3 → W23, W4 → W34,
    W5 → W45, W6 → W56 (seit der BZO 2016, laut Bemerkungen des Datensatzes).
  * Gebiet: das Quartier, wenn dort in den letzten drei Jahren mindestens fünf
    Häuser dieser Zone verkauft wurden (bei «1–3» zählt die Mitte), sonst der
    Kreis, sonst die ganze Stadt.
  * Wert je m²: der mittlere der drei Jahresmediane. Mal Grundstücksfläche ist
    das ein dritter Wert des Bestands neben Ertrag und Fläche; der höchste zählt.

| Haus | Gebiet, Zone | Jahre | je m² | Grundstück | Wert | Vergleich |
|---|---|---|---|---|---|---|
| Langstrasse 191 | Gewerbeschule, QU | 50'086 · 33'221 · 39'015 | 39'015 | 237 m² | 9.25 Mio. | Julian 9 bis 13 Mio. |
| Mutschellenstrasse 49 | Kreis 2, W45 | 32'484 · 11'377 · 20'139 | 20'139 | 259 m² | 5.22 Mio. | Tim 5.4 Mio. |
| Schöneggstrasse 18 | Langstrasse, QU | 30'021 · 29'213 · 32'864 | 30'021 | 102 m² | 3.06 Mio. | Tim 4.1 Mio. (zählt nicht) |
