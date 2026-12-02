# DESIGN.md -- Bauraum Lead Finder

Vorlage: "Agentic AI Real Estate CRM SaaS" (Matchora AI, blockaistudio,
Behance/Muzli), am 1. November 2026 von Julian vorgegeben: "genau wie
dort". Sie ersetzt die Apple-Grundlage aus awesome-design-md. Übernommen
wird die Gestaltungssprache, nicht Marke, Logo, Namen oder Bilder der
Vorlage.

## Charakter

Ein Arbeitswerkzeug, das aussieht wie ein Architekturbüro: helle
Flächen, Luftbilder von Gebäuden als Bühne, darauf schmale, fast eckige
Tafeln mit feinen Linien. Viel Weiss, grosse geometrische Schrift,
wenige starke Signale.

## Farben (`src/index.css`)

| Rolle | Wert | Wofür |
|---|---|---|
| Seite | `#F4F4F5` | Hintergrund hinter den Tafeln |
| Tafel | `#FFFFFF` | Listen, Kennzahlen, Karten |
| Tinte | `#111111` | Text, Haupthandlung (schwarzer Knopf), aktiver Menüpunkt |
| Grau | `#646B78` | Untertitel, Zeitangaben, Etiketten |
| Linie | Schwarz 9 % | Rahmen und Trennlinien, keine Schatten |
| Elektroblau | `#3D45F5` | Akzent: Hervorhebung, "Neu"-Handlungen, Kachel für Empfehlungen |
| Orange | `#F26B1D` | nur "heiss": Kachel, Marke, Strichbalken der dringendsten Fälle |
| Violett | `#7C5CFC` | Beträge auf Objektkarten (Marge, Preis) |
| Grün | `#24A15A` | "verfügbar", "geschlossen" (minze), Fortschritt |
| Reiter aktiv | `#1E2433` | gewählter Reiter |

Marken (Chips) pastell: lila `+12 %`, rosa `+3 heute`, minze `3 Wochen`;
voll orange für "Heiss", voll grün und in Grossbuchstaben für
"VERFÜGBAR".

Julians frühere Regel "kein Orange" ist hier bewusst aufgehoben -- er
hat die Vorlage ausdrücklich so verlangt. Orange bleibt dem Signal
"heiss" vorbehalten.

## Schrift

Urbanist (Google Fonts), eine Familie. Titel 500, eng (`-0.02em`);
grosse Sätze im Cockpit 40/56 px; Kennzahlen 34 px Gewicht 400;
Fliesstext 16 px; Etiketten 11--13 px, Spaltenköpfe in Grossbuchstaben.

## Formen und Abstände

- Ecken fast eckig: Tafeln 4 px, Knöpfe, Felder, Reiter 2--3 px.
- Keine Schatten auf Tafeln; Trennung durch Weiss und feine Linie.
- Höhe von Knöpfen und Feldern 44 px (Handy).
- Kachel vor Tafeltiteln: 44 px Quadrat, farbig, Symbol weiss.

## Bausteine (`src/components/rahmen.tsx`)

- `Kopf` -- Bereichstitel; mit `bild` läuft ein Luftbild rechts nach
  links ins Weiss aus (Verlauf, kein Weichzeichner).
- `Abschnitt` -- Tafeltitel mit Kachel, Untertitel, Zahl, Handlung rechts.
- `Kennzahlen` -- weisse Leiste, Spalten durch Linien getrennt.
- `Reiter` -- "Alle 9 | Heiss | Aktiv", der gewählte dunkel gefüllt.
- `Marke` -- Chips in den Farben oben.
- `Strichbalken` -- dreissig senkrechte Striche für einen Anteil.
- `KNOPF_HAUPT` (schwarz), `KNOPF` (weiss, Linie), `KNOPF_LEISE`
  (grau, "Alle zeigen"), `KNOPF_AKZENT` (blau).

## App-Rahmen

Desktop: schmale Leiste links nur mit Symbolen, der aktive Punkt als
schwarzes Quadrat; oben Suche, rechts die Hauptaktion und das Konto.
Handy: Kopf mit Zeichen und Titel, unten fünf Ziele.

## Seitenaufbau -- die Regel für jede Seite

Das Cockpit ist das Muster. Julian, 1. November: "So wie die Dashboard-
Seite aussieht, sieht es wirklich gut aus. Das sollte der Aufbau der
kompletten Webseite sein -- auch die animierten Sachen, auch die
Grafiken." Jede Seite wird deshalb mit `<Seite>` aus `rahmen.tsx` gebaut
und hat diese Reihenfolge:

1. **Bühne**: ein Luftbild (SWISSIMAGE) liegt hinter dem ganzen oberen
   Bereich, rechts voll, nach links und unten in die Seitenfarbe
   auslaufend. Jede Seite hat ihren eigenen Ort (`src/lib/luftbild.ts`).
2. **Überzeiler und ein Satz**: klein, wo man ist ("Kanton Zürich ·
   täglich"); gross, was zählt -- als Aussage mit Zahl, nicht als
   Seitenname ("63 neue Baugesuche diese Woche", nicht "Baugesuche").
3. **Kennzahlenleiste**: vier Zahlen, die eine Handlung auslösen, je
   mit Marke (+2 neu, 3 ungeprüft, 7 Tage); ein Tipp führt dorthin.
4. **Tafeln**: Kachel (orange = heiss, blau = Hinweis/Empfehlung,
   schwarz = Bestand), Titel, Untertitel, rechts "Alle zeigen" in Grau.
   Darin Zeilen mit Titel, grauer Unterzeile und rechts einer Grafik
   (Strichbalken für Anteile, Marke für Zustände, Zeit in Blau).
5. **Rechte Spalte** (ab 1280 px) als eigene weisse Tafel: oben drei
   Handlungen (zwei weiss, die wichtigste schwarz), darunter Karten mit
   Luftbild, Ort, Titel, Merkmalen mit Trennstrichen und Betrag violett.

**Grafik statt Zahlenkolonne**: Anteile als Strichbalken, Zustände als
Marke, Zeit relativ ("vor 5 Min") in Blau, Orte mit Luftbild. Eine
Zahl steht nie allein, wenn eine Grafik sie schneller lesbar macht.

**Bewegung** (nur wenn das System nicht "weniger Bewegung" will):
das Luftbild zoomt in 1.4 s auf; Kopf, Kennzahlen, Tafeln und rechte
Spalte steigen gestaffelt auf (90 ms Abstand); Zahlen zählen beim
ersten Erscheinen hoch (0.7 s); die Striche eines Balkens füllen sich
nacheinander. Nichts blinkt, nichts läuft endlos.

**Handy** (bis 640 px, geprüft auf 390 px):

- Bühne niedriger (170 statt 300 px), Satz 40 statt 56 px, das Bild
  über die ganze Breite und nach unten auslaufend.
- Kennzahlen 2 × 2, Trennlinien bleiben.
- Die drei Handlungen stehen direkt unter den Kennzahlen, gleich breit
  in einer Reihe; die rechte Spalte rückt ans Ende.
- Karten mit Bild werden zum Karussell: waagrecht wischen, einrastend,
  die nächste Karte ragt sichtbar hinein.
- Reiter wischbar statt umbrechend; Tafeln untereinander; jede Zeile
  und jeder Knopf mindestens 44 px hoch.
- Ein Raster mit einer Spalte immer mit `grid-cols-1` (sonst wächst es
  mit dem Inhalt über den Rand -- am 1. November passiert).
- Untere Leiste fest, deckend, ohne Weichzeichner; der Inhalt endet
  darüber.

## Bühne nur im Cockpit (22. November)

Das Luftbild als Bühne steht nur im Cockpit (`<Seite buehne>`). Auf den
Arbeitsseiten beginnt die Seite mit Überzeiler, Titel als Satz mit Zahl
und Kennzahlen: auf dem iPhone kostete die Bühne dort 170 bis 300 px.
Kennzahlen tragen keine Pfeile und keine Etiketten, die nur wiederholen,
was der Titel sagt; eine Marke steht nur, wo sie etwas meldet
(«überfällig», «heiss», «2 ungeprüft»).

## Der rote Faden (22. November)

Julian: «kein roter Faden ... überall Tipps ... ein bisschen Ruhe
reinbringen ... ein klarer Weg, der genau diesen Weg zeigt, wo man durch
muss».

- Die Navigation folgt dem Weg, nicht der Technik: **Der Weg** (Cockpit,
  Leads, Calc You Later), dann **Grundstücke finden**, **Kunden**,
  **Zahlen**, **Verwaltung**. Unten auf dem iPhone: Cockpit, Leads, Calc,
  Karte, Mehr.
- Das Cockpit zeigt statt vier loser Zahlen den Weg (`Weg` in
  `rahmen.tsx`): Leads → Kalkulieren → Prüfen und freigeben → Gesendet,
  je mit Zahl; der erste Schritt mit Arbeit ist schwarz, «Als Nächstes».
  Der grosse Satz nennt zuerst, was auf diesem Weg liegt.
- Die Hauptaktion oben heisst «Neue Kalkulation»: dort beginnt Geld.
- Erklärtexte stehen nicht offen über Tafeln: `hinweis` eines
  `Abschnitt` klappt hinter «Wie gezählt» auf. Unter dem Titel einer
  Seite höchstens ein kurzer Satz.
- Tabellen mit mehr als drei Spalten werden auf dem Handy zu einer Liste:
  links Name und was zu tun ist, rechts die eine Zahl, die zählt.
- Formulare, die selten gebraucht werden (Kosten eintragen), stehen
  hinter einem Knopf, nicht offen.
- Filter einer Liste stehen auf dem Handy hinter «Filter · n gesetzt»
  (`Filterleiste` in `rahmen.tsx`), am Computer offen in einer Reihe.
- Eine offene Kalkulation steht allein: ohne Liste, Kennzahlen und Rollen,
  mit «Zurück zur Liste». Der Schritt, der jetzt dran ist, steht offen und
  nummeriert («Schritt 1 von 2: Ist der Preis richtig?», «Schritt 2 von 2:
  Angebot»); Verlauf, Rechnung und Gespräch klappen auf, gedruckt wird
  alles. Was Aurora rechnet («Vorschlag von Aurora») und was Menschen
  geschrieben haben (mit Name und Adresse) stehen getrennt.
- Eine Kalkulation sagt immer, wo sie steht und bei wem: «Phase 2 von 3 ·
  Preis festlegen · bei Tim» in der Liste, als Titel der offenen
  Kalkulation, und als nummerierte Leiste darunter. Innerhalb einer
  Phase heissen Abschnitte «Teil 1 von 2», nicht «Schritt», damit sich
  die Zählungen nicht kreuzen.
- Eine leere Liste nennt den nächsten Schritt als Knopf (`aktion` von
  `Leer`): «Letzte 90 Tage zeigen», «Alle zeigen», «Neues Vorhaben».
- Eine Meldung steht dort, wo man sie behebt (23. November, Julian zum
  Einreichen in CALC: «wo muss ich das eingeben?»): fehlt eine Angabe,
  springt die Seite zum Feld und sagt dort rot, was zu tun ist; unten beim
  Knopf steht nur, wo. Gibt es nur eine Wahl, ist sie getroffen: ein
  einziger Eigentümer bekommt das Angebot von selbst.
- Die Objektansicht beginnt mit dem nächsten Schritt: «Kaufpreis
  kalkulieren» schwarz unter der Adresse. Merkmale ohne Wert stehen
  nicht da, statt als Strich; nichts steht zweimal.
- Zeilen mit einem Haus zeigen es von oben (Luftbild links, wie in der
  Liste von CALC); auf dem iPhone stehen Betrag und Stand unter der
  Adresse, damit sie nicht mitten im Wort bricht.
- Jede Tippfläche ist auf dem iPhone mindestens 44 px hoch und breit,
  jede Eingabe mindestens 16 px gross (`FELD`: `text-base md:text-[15px]`).
  «Reiter prüfen» misst beides auf jedem Reiter und wird rot, wenn etwas
  darunter liegt (Spalten «Tippfläche unter 44 px», «Schrift unter 16 px»).

## Auflistungen (2. Dezember)

Julian zu CALC: «studiere auch das Design mit den Auflistungen, was macht
Sinn und was macht keinen Sinn, auch mit der Darstellung».

- Eine Zahl steht einmal, dort, wo sie entsteht. Kacheln zeigen nur, was
  für alles darunter gilt; was zu einem von mehreren Wegen gehört, steht
  bei diesem Weg (in CALC standen Baukosten, Erlös, Gewinn und Landwert
  als Kachel und noch einmal in der Tafel, und die Kachel zeigte den
  falschen Weg).
- Stehen mehrere Wege nebeneinander, steht der, der zählt, zuerst; jeder
  beginnt mit seinem Ergebnis, dann der Weg dahin. Ein dünner Balken
  unter der Zahl zeigt das Verhältnis, er ersetzt die Zahl nicht.
- Eine Liste mit mehr als etwa sechs Feldern bekommt Gruppen mit einem
  Namen, der sagt, wozu sie gehören (Annahmen: Bauen, Verkaufen,
  Vermieten, Bestand und Angebot).
- Dieselbe Sache steht in einer Liste einmal: Verweise, die sich je
  Abschnitt wiederholen (Rechtsvorschriften im ÖREB-Auszug), stehen
  gesammelt am Schluss.
- Der Normalfall ist nicht rot. «Nicht eingelesen», «nicht gerechnet»
  sind Auskünfte; rot ist, was jemand beheben muss.
- Eine Marke neben einem langen Text nimmt ihm auf dem iPhone die Breite:
  dort steht sie darunter.

## Karte auf dem Handy

Die Karte ist der Inhalt; alles andere tritt zurück (Julian, iPhone,
1. November: "sieht noch richtig schlecht aus" -- vier Reihen Knöpfe
liessen ein Viertel Karte übrig).

- Oben **eine** schlanke Leiste: zurück, Suche, Filter, Ebenen (je 44 px).
- **Filter** in einem Blatt von unten: Zone, Grösse, Potenzial, Objektart
  als Chips; unten "Zurücksetzen" und schwarz "N Parzellen zeigen".
- **Ebenen** in einem Blatt: Karte/Luftbild, Schalter für Grenzen,
  Bauzonen, nur Portfolios.
- Aktive Filter als **eine** Zeile dunkler Chips unter der Suche, je mit
  Kreuz.
- Die Tafel unten in drei Stufen (140 px, halb, fast ganz): Griff
  antippen oder wischen; eine gewählte Parzelle öffnet sie halb, wer die
  Karte zieht, klappt sie ein.
- Am Desktop bleibt alles sichtbar (Platz ist da).

## Bilder

Luftbilder kommen vom Bund (SWISSIMAGE, geo.admin.ch), nicht aus der
Vorlage. Keine erfundenen Personenfotos, keine Buchstaben-Kästchen als
Ersatz.

## Prüfen mit den Demo-Szenarien

Dreissig Kundenfälle in `daten/demo-szenarien.json` (erfundene Firmen,
alle Phasen, 0 bis 1000 Adressen, ein Härtefall mit überlangem Namen)
sind die Messlatte für die Zentrale. `tools/szenarien-pruefen.cjs`
öffnet jeden Fall als Liste und Detail auf Desktop und iPhone und
meldet Querscrollen, abgeschnittenen Text, zu kleine Knöpfe und
Seitenfehler. Vor jeder Arbeit an der Zentrale laufen lassen:

    npx vite --port 8080 &
    node tools/szenarien-pruefen.cjs szenarien-bilder

Gefunden hat er beim ersten Lauf: ein langer Kundenname drückte die
Liste auf dem iPhone auf 663 px Breite, und "1 Adressen".

## Was bleibt (Julians Regeln)

- Kein Weichzeichner hinter Text: Text muss auch unter Windows scharf
  sein. Bilder laufen über einen Farbverlauf aus.
- Keine Spiel-Elemente, keine Benachrichtigungs-Abzeichen, keine
  doppelten Zahlen.
- Alles auf dem iPhone (390 px) prüfen, bevor es live geht.
