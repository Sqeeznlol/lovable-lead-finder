# Bauraum Lead Finder

## Nie raten, immer nachsehen

Die Regel für dieses Projekt, aus Schaden gelernt: **keine Aussage über
einen Zustand, die nicht nachgesehen wurde.** Weder "das sollte jetzt
gehen" noch "der Link stimmt" noch "das ist live". Es hat mehrere Tage
gekostet, weil geraten statt gemessen wurde:

  * Der Name eines INTERLIS-Elements wurde tagelang geraten
    (`Typ_Grundnutzung`); er existiert nicht. Ein Blick in die Datei --
    alle Elemente zählen, ungekürzt -- beendete es in fünf Minuten.

  * "Bitte ausfüllen" in Pipedrive wurde für behoben erklärt, bevor der
    Deal nachgesehen war. Der Screenschuss zeigte das Gegenteil.

  * Der ausgelieferte Stand wurde für aktuell gehalten, weil der Code
    auf `main` lag. Auf der Seite stand er nicht.

Praktisch heisst das:

  * Wer eine Zahl nennt, hat sie abgefragt. Wer ein Feld nennt, hat es
    gelesen. Wer einen Namen nennt, hat ihn in der Datei gesehen.
  * Keine Ausgabe mit `head` abschneiden, solange man noch sucht -- der
    gesuchte Fall steht gern auf Zeile neun.
  * Statt den Benutzer nachprüfen zu lassen: einen Test oder einen
    Ablauf schreiben, der es dauerhaft nachprüft.

## Akquise getrennt

Seit dem 7. November ist die Akquise ein eigenes Programm (Julian:
"alles Akquise ... separiert im Git ... dann weg von der Webseite"):
Eigentümerabfrage, Nummern, Pipedrive, Chrome-Erweiterung, Check-Seiten,
Ratgeber und Anfrage-Seiten liegen im Zweig `akquise` (später das
Repository `bauraum-akquise`). Hier bleiben die Webseite, Wohntraums,
die Datenbank mit allen Migrationen und die Datenabläufe. Der Test
`akquise-getrennt.test.ts` wird rot, wenn ein Teil zurückkommt.

Ausnahme seit dem 8. November (Julian: "es soll da sein"): der Reiter
"Leads" zeigt hier die Leads und Zahlen der Check-Seiten. Er liest nur
(`anfrage`, `check_trichter`); die Seiten selbst bleiben in der Akquise.
Löschen lässt sich ein Lead nur mit Passwort (21. November, Julian: «darf
aber keiner sehen das Passwort»): die Datenbank prüft es
(`anfrage_loeschen`, nach fünf Fehlversuchen eine Stunde gesperrt); im
Repository steht nur sein bcrypt-Prüfwert, nie das Passwort.
`anfrage-loeschen.test.ts` wird rot, wenn es irgendwo im Klartext steht.
Google Ads (21. November, Julian: «Tracker ... der permanent analysiert,
jeden Tag»): unter «Leads» die Tafel «Google Ads» je Kampagne (Besuche,
Ergebnis, Kontakt, Leads aus `werbung_tage`, Kosten aus `werbung_kosten`,
Rat nach den Regeln des Werbeplans, `src/lib/werbung.ts`). Der Ablauf
«Werbung täglich» prüft jeden Tag, ob die sieben Seiten antworten und den
Messpunkt der Conversion «Lead» (AW-18588031014 mit Label) ausliefern,
und wird sonst rot. Gerechnet wird nach Kosten je *gutem* Lead (22.
November): in der Lead-Ansicht «Guter Lead» oder «Kein guter Lead»
(`anfrage.guete`, ohne Urteil gilt er als gut); dazu die Monatsgrenze
von CHF 600, hochgerechnet aus den eingetragenen Kosten, und die
Suchbegriffe, die Leads bringen (`werbung_begriffe`).
Bis zum 25. November lief keine einzige Anzeige: die Datei für den Editor
war nie veröffentlicht (Ads Transparency Center: 0 Anzeigen für alle
Domains). Seither läuft nur «Verkäufer Zürich» (`utm_campaign=verkaeufer`,
Ziel hauschecker.ch) mit Suchbegriffen, die «verkaufen» enthalten; Begriffe
für Neugierige (Zone, EGRID, Baugesuch) bringen keine Verkäufer. Der
Messpunkt lädt mit Googles Einwilligungsmodus (ohne Zustimmung «denied»,
Lead als Ping ohne Cookie; Zweig `akquise`, `google-ads.ts`).
Am 10. Dezember (Julian: «verbessere die Google Engine und Facebook Ads»):
vom 3. bis 9. Dezember 34 Besuche aus «Verkäufer Zürich» und keine einzige
Adresse, weil die Seite mit «Baujahr, Wohnungen, Heizung» begrüsste. Wer
über eine Anzeige mit «verkauf» in Kampagne oder Suchbegriff kommt, liest
seither oben «Haus verkaufen?» (`einstiegFuer`, Zweig `akquise`); kurz
genug, dass das Adressfeld auf dem iPhone über dem Cookie-Hinweis steht.
Facebook hat seit dem 7. Dezember wieder ein Pixel (nur nach Zustimmung);
es lädt erst, wenn die Pixel-ID bei Vercel steht.
Leads aus dem Sofortformular von Facebook (18. Dezember, Julian mit einem
Bild aus dem Leads-Center von Meta: «wieso sind diese Leads nicht in Aurora?
sofort prüfen ... und nachtragen»): die Werbung sammelt Leads in einem
Formular in Facebook selbst, nicht auf hauschecker.ch; keiner davon stand
in der Datenbank (nachgesehen mit «CALC lesen», das seither auch die Leads
der letzten 30 Tage verschlüsselt mitliest). Seither: `api/meta-leads.js`
bei Vercel nimmt die Meldung «leadgen» von Meta an, prüft die Unterschrift
und trägt den Lead mit dem öffentlichen Schlüssel in `anfrage` ein
(Facebook-Formular, Kampagne und Anzeige in `angaben.herkunft`). Seit dem
18. Dezember verbunden und geprüft (Probelead kam an): App «Aurora Leads»
(App-ID 29851976784433588, Konfiguration 2249487618988551), Seite HausChecker
(1421103921091578); bei Vercel steht nur META_APP_SECRET. Die Liste zeigt
jede Antwort aus dem Formular (`formularAntworten`); welche Formulare und
Fragen es gibt, zeigt `api/meta-formulare.js`.
Formular «HausChecker v3» (18. Dezember, Julian: «da sollte die Adresse und
Kanton von der Liegenschaft sein», «mache v3»; ID 1072664232515232): Deutsch,
höheres Interesse, Liegenschaft, Kanton, Adresse der Liegenschaft als eigene
Frage (nie die vorausgefüllte Adresse von Facebook, das wäre die Wohnadresse),
Zeitpunkt, dann Name, E-Mail, Telefon; Datenschutz hauschecker.ch/#datenschutz.
Angelegt über `api/meta-formular-anlegen.js` (nur mit Schlüssel, im Repository
nur sein Prüfwert; legt nur Formulare an, ändert keine Anzeigen). «v2 kurz»
fragte nur die Art der Liegenschaft; die Anzeige stellt ein Mensch um. Verpasste trägt im Reiter «Leads» «Facebook-Leads
nachtragen» aus der CSV des Leads-Centers nach. Jede Kennung von Meta steht
nur einmal (`anfrage_meta_lead_einmal`); Probeleads von Meta («Sample
Lead») zählen als Test (`meta-lead.test.ts`).
Warum die Facebook-Leads leer dastehen (18. Dezember, Julian: «wieso so
unten schön Formular von Google, Facebook so leer»): das Formular in
Facebook fragt nur Name, Telefon, E-Mail und den bevorzugten Kanal; die
Datei des Leads-Centers hat nichts weiter (nachgesehen). Adresse, Eigentümer,
Absicht und Zeitraum muss das Formular bei Meta fragen. Aurora nimmt seither
die Zeit des Eingangs (die Datei schreibt die Zeit der Pazifikküste), trennt
eine Adresse aus dem Namensfeld ab, lässt Phase und Zuständige des
Leads-Centers weg und zeigt «Anrufen, Adresse der Liegenschaft erfragen»
statt «Bericht senden»; die ersten zwei Zeilen berichtigt
`20261218120000_facebook_leads_berichtigen.sql`.
Kein Schlüssel zum Kopieren (18. Dezember, Julian: «du machst mir jetzt
einen Prompt, der alles erledigt»; der Assistent im Browser setzt keine
Schlüssel ein): «Mit Facebook verbinden» (`api/meta-verbinden.js?app=<App-ID>`,
für Apps vom Typ Unternehmen `&config=<Konfiguration>`) holt nach einem Klick
bei Facebook den Seitenschlüssel selbst, legt ihn verschlüsselt mit dem
App-Geheimcode in `meta_zugang` ab und abonniert «leadgen». Als Prüfwort des
Webhooks gilt das feste, öffentliche `aurora-leads-hauschecker` (jede
Meldung muss trotzdem mit dem App-Geheimcode unterschrieben sein). Bei
Vercel braucht es nur noch META_APP_SECRET. Die App «Aurora Leads» ist seit
dem 18. Dezember «Live».
Mail bei jedem neuen Lead (18. Dezember, Julian: «wenn ein Lead reinkommt
über Google oder Meta, soll direkt ein Mail ausgehen», an ihn): ein
Auslöser in der Datenbank (`anfrage_melden`, pg_net) ruft bei jedem neuen
Eintrag `api/lead-meldung.js` mit der Kennung; die holt den Lead mit
`anfrage_meldung` genau einmal und nur in den ersten 15 Minuten und schickt
ihn über Resend (Name, Kontakt, Liegenschaft, Herkunft, jede Antwort, Link
nach Aurora; Tests mit «[Test]» im Betreff). Bei Vercel: RESEND_API_KEY und
MELDUNG_AN; ohne eigene Domain sendet Resend nur von onboarding@resend.dev an
die Adresse seines eigenen Kontos. Empfänger und Schlüssel stehen nie im
Repository (`lead-meldung.test.ts`).
Die Anzeigen werben ohne Telefonnummer (25. November, Julian: «korrekt ohne
Nummer»): Leads kommen nur über das Formular; Bauraum hat keine eigene
Nummer, die von Studer gehört nicht in diese Anzeigen.

Vor dem Anruf eines Leads (1. Dezember, Julian zum Lead aus Sempach:
«Vorbereitung PDF für David ... ist es ein Haus, Wohnung etc.»): in der
Lead-Ansicht «Vorbereitung für den Anruf (PDF)». Oben Kurzfassung (wer,
welches Objekt laut Gebäuderegister, was er will) und die Fragen fürs
Gespräch, darunter alle Angaben (`src/lib/lead-vorbereitung.ts`). Den
Kanton schreibt jede Seite beim Namen aus der Parzelle, nie fest «Zürich»
(`lead-vorbereitung.test.ts`; auf den Check-Seiten «Zonenplan des Kantons»).
Den Grundbuchauszug gibt es nur beim Grundbuchamt; das PDF sagt das.
Kataster und Grundbuch je Kanton (1. Dezember, Julian: «es kommt einfach
Zürich GIS, was komplett falsch ist, der falsche Kataster»): Zürich und
Thurgau öffnen ihren eigenen Kataster, jeder andere Kanton den des Bundes
(`katasterUrl`); den Grundbuch-Link ins Zürcher Portal gibt es nur in
Zürich und im Thurgau (`grundbuchUrl`), sonst keinen (`kataster.test.ts`).

## Was live ist

Jeder Bau schreibt seinen Commit ins Bündel (`__FASSUNG__` in
`vite.config.ts`, im Browser `window.bauraumFassung`). Der Ablauf
`Was ist live` prüft bei jedem Push auf `main`, ob genau dieser Commit
auf der Seite steht, und wird rot, wenn nicht. Der Name des Bündels
taugt als Merkmal nicht -- er hängt auch an den Umgebungsvariablen.

Das ganze Vorgehen steht in `docs/morgen.md` unter
"Wie gepusht und ausgeliefert wird".

Ein Bereich, der erst mit seinem Reiter kommt, entsteht mit
`nachladen()` aus `src/lib/neue-fassung.ts`, nie mit `lazy` direkt.
Fehlt mitten in einer Auslieferung sein Programmteil, wartet er, bis
die Seite neu geladen ist (17. November, Admin-Reiter: «Fehler im
Bereich Die Seite»). «Reiter prüfen» spielt das am Kalender durch.

Bringt ein Push eine neue Tabelle oder Funktion mit, steht die Seite
live, bevor die Migration eingespielt ist, und «Reiter prüfen» wird rot
(16. November, CALC YOU LATER: «kalkulation 404»). Darum gleich nach dem
Push die Migration einspielen und «Reiter prüfen» neu starten. Er spielt
seither auch einen echten Durchgang: Adresse rechnen, Entwurf anlegen,
Entwurf löschen.

Nach jedem Push das Ergebnis von «Reiter prüfen» lesen, nicht nur «Was
ist live»: am 2. Dezember war er einen halben Tag rot (im Reiter «Leads»
auf dem iPhone waren Name und E-Mail der Lead-Zeile unter 44 px hoch,
sichtbar erst, seit echte Leads in der Liste stehen), und fünf Pushes
gingen darüber hinweg. Und solange er läuft, keinen anderen Lauf an die
Datenbank schicken: «Kalkulationen neu rechnen» scheiterte daneben an der
Anmeldung («auth_query secret check timed out»).

Ohne Migration «Reiter prüfen» nicht von Hand starten: er läuft nach
«Was ist live» von selbst, und ein zweiter Start bricht den laufenden ab
(Gruppe `reiter`, 22. November: so standen beide Läufe abgebrochen da).

### Pushes bündeln

Vercel liefert höchstens hundert Mal am Tag aus, und am Repository
hängen die Webseite und die Check-Seiten. Am 15. November gingen 70
Pushes hinein (48 auf `main`, 22 auf `akquise`); ab 21:21 blieb die
Seite acht Commits zurück stehen, und «Was ist live» wurde rot.

  * Ein Push je abgeschlossene Sache, nicht je Zwischenschritt. Lokal
    committen, prüfen, dann einmal pushen.
  * Abläufe, Werkzeuge und Unterlagen kosten denselben Bau wie die
    Seite: zusammen mit der Arbeit pushen, zu der sie gehören.
  * Bleibt die Seite stehen: nicht weiterpushen. In Vercel bringt
    *Promote to Production* einen gebauten Stand live, ohne Kontingent.

## Die Datenbank bedient die Seite

Die Datenbank läuft auf der kleinsten bezahlten Instanz von Supabase
(«Micro»: 1 GB Arbeitsspeicher, dauerhaft 11 MB/s und 500 Zugriffe je
Sekunde auf die Platte; mehr nur aus einem Guthaben, das sich im
Leerlauf füllt). Die Datenbank selbst ist seit den Zürcher Umrissen
1.5 GB gross, passt also nicht in den Speicher. An ihr hängen Anmeldung
und jede Abfrage der Seite.

In der Nacht auf den 16. November rechnete ein Ablauf die Nachbarschaft
der Zürcher Parzellen darin. Von 00:33 bis 00:59 Uhr scheiterte die
Anmeldung. Danach war das Guthaben aufgebraucht: um 02:14 Uhr lief in
der Datenbank keine einzige Anweisung, und trotzdem brauchte eine
Statistik-Abfrage über 30 Sekunden. In diesem Zustand bringt schon ein
Messlauf («Reiter prüfen», «Tempo») die Seite wieder zum Stehen.

  * Schwere Rechnungen laufen auf dem Runner, nicht in der Datenbank
    (Muster: Ablauf «Nachbarschaft»). Hinein kommt nur das Ergebnis, in
    Portionen, mit Pause, nachts, und nur solange sie zügig antwortet.
  * Jede Anweisung trägt eine Frist (`statement_timeout`). Einen Lauf
    abbrechen beendet nicht, was er in der Datenbank gestartet hat.
  * Die Seite zählt keine grosse Tabelle beim Öffnen. Solche Zahlen
    zählt der Ablauf «Zählen» vorab (jede Nacht und nach dem Laden);
    die Seite liest sie über `daten_stand` (`src/lib/daten-stand.ts`).
  * Messläufe kosten vom selben Guthaben. Nach einem schweren Lauf
    keinen hinterherschicken, sondern warten; und sie messen nur, was
    die Seite heute fragt.
  * Antwortet die Seite träge: Auswerten «last» zeigt, was die
    Datenbank gerade tut. Läuft nichts und sie ist trotzdem träge, ist
    das Guthaben leer (in Supabase: Project Settings → Infrastructure
    → Disk IO balance) -- dann hilft nur Ruhe. «Nachbarschaft» mit
    «aufraeumen» beendet hängende Rechnungen. «Reiter prüfen» nennt je
    Reiter die Abfragen, auf die die Datenbank erst nach drei Sekunden
    antwortet (nicht, wie lange der Browser des Prüfers damit braucht).
  * Die Suche («Alle W2 in Dietikon») liest jede Parzelle des Orts
    einzeln von der Platte: ohne Last 3.1 bis 3.7 Sekunden, während des
    Ladens am 19. November 9.4 Sekunden und dann Abbruch durch die Frist.
    Während eines Ladelaufs ist «Reiter prüfen» darum rot, ohne dass die
    Seite kaputt ist.

Die nächste Grösse («Small», 2 GB, doppelte Plattenleistung) kostet
rund 5 Dollar im Monat mehr; das entscheidet Julian.

Der Test `datenbank-schonen.test.ts` wird rot, wenn eine dieser
Sicherungen verschwindet.

## Geplante Läufe starten Stunden zu spät

GitHub startet die Zeitpläne dieses Repositorys 6 bis 9 Stunden nach
Plan. Gemessen an «Baugesuche» (Plan 05:23 UTC), 4. bis 15. November:
Start zwischen 11:47 und 14:00 Uhr. Am 16. November waren darum weder
«Zählen» (03:47) noch «Reiter prüfen» (05:20) am Morgen gelaufen, und
die «Nachbarschaft» (23:30) hätte um sieben Uhr früh geschrieben statt
nachts.

  * Ein Zeitplan sagt nicht, wann ein Lauf arbeitet. Wer eine Tageszeit
    braucht, prüft die Uhr im Lauf selbst: `tools/zeitfenster.sh VON BIS`.
  * Dazu drei Einträge im Zeitplan, dreieinhalb Stunden auseinander,
    damit bei jeder Verspätung von 0 bis 9½ Stunden einer ins Fenster
    trifft. Wer daneben startet, endet nach Sekunden.
  * So laufen «Nachbarschaft» (22:00 bis 02:00 UTC), «Zählen» (03:40 bis
    07:40) und «Reiter prüfen» (04:30 bis 08:30). Von Hand gestartet
    gilt die Uhr nicht.
  * Was an keinem Tag ausfallen darf, hat einen Eintrag ohne Uhr:
    «Baugesuche» lädt mit dem Eintrag vom Vorabend nur am frühen Morgen
    (04:20 bis 08:20), mit dem Eintrag 05:23 immer.
  * Ob ein geplanter Lauf wirklich gelaufen ist, steht in der Liste der
    Läufe, nicht im Zeitplan.
  * Gemessen in der Nacht auf den 17. November, der ersten mit dieser
    Einrichtung: «Nachbarschaft» startete um 00:11, 02:35 und 05:02 UTC
    (in der Reihenfolge der Einträge 16:07, 19:37 und 23:07, also 8 h 04,
    6 h 58 und 5 h 55 zu spät), «Zählen» um 04:14 (Eintrag 21:57,
    6 h 17), «Reiter prüfen» um 04:49 (Eintrag 22:50, 5 h 59). Je ein
    Lauf traf sein Fenster; die übrigen endeten nach Sekunden.

Der Test `zeitplan.test.ts` rechnet die Abdeckung nach.

## CALC YOU LATER

Reiter `/calc`: Adresse eingeben, heraus kommen Landwert, Nutzfläche,
Kubatur, Baukosten, Erlös, Gewinn, Chancen, Risiken und eine
Kaufpreisempfehlung (Neubau und Bestand, die höhere Bewertung zählt).
Danach in 24 Stunden: Kaufpreis prüfen, freigeben, Angebot schreiben,
senden. Alles Weitere in `docs/calc-you-later.md`.
Schickt Julian eine Adresse oder einen Maps-Link «bitte in CALC einpflegen»,
legt Claude den Entwurf selbst an (25. November: «kannst du das nicht
selber machen?»): Adresse in `.github/ausloesen/calc-anlegen` schreiben und
pushen; der Ablauf «CALC anlegen» meldet sich mit dem Arbeitskonto an,
rechnet und speichert, und nennt im Protokoll nur den Link, keine Preise.

  * Anlegerrechnung (2. Dezember, Julian zur Dietlikerstrasse 52 in
    Kloten): Neubau zum Vermieten = Miete ÷ Bruttorendite − Baukosten −
    Gewinn je m² Nutzfläche (Kloten: 450 je m² und Jahr, 3.1 %, 6'500,
    2'500; `ANLEGER_ORTE`). Bestimmt das Vermieten den Preis, wird dessen
    Landwert am bezahlten Bauland gemessen, und CALC sagt, was drei Zehntel
    mehr Rendite kosten (Neubrunnenstrasse 15: Verkaufen 4.03 Mio.,
    Vermieten 8.99 Mio., 4'760 statt bezahlter 2'171 je m²).
  * Bauordnung (2. Dezember, Julian: «auch die BZO lesen und dann
    verstehen», «achte, dass überall andere BZO ist», «damit Tim auch
    sieht, von wo was und BZO eingelesen ist»): jede Gemeinde hat ihre
    eigene. `src/lib/bzo.ts` führt nur, was im rechtskräftigen Erlass
    gelesen ist, mit Stand, Adresse und Artikel; für jede andere Gemeinde
    sagt CALC «nicht eingelesen» und zeigt keinen Bonus. Welche Fassung
    gilt, sagt der ÖREB-Kataster, nicht die Webseite der Gemeinde: für
    Kloten die BZO vom 15. Juni 2013, Stand 2. Februar 2019 (Dokument
    5484); auf kloten.ch liegt der Text der Teilrevision 2022, der noch
    nicht gilt (so stand er hier zuerst als Quelle). Kloten: Art. 19
    Grundmasse, Art. 23 Familienbonus +10 %, Art. 39 bis 41
    Arealüberbauung ab 3'000 m², Art. 22 Gewerbebonus.
    Bülach seit dem 10. Dezember (Julian zur Alten Winterthurerstrasse 5:
    «warum nicht eingelesen die BZO?»): BZO vom 8. Juli 1996, Stand
    8. Februar 2021 (Dokument 6576). Bülach rechnet mit Baumassenziffer und
    legt keine Vollgeschosse fest; kein Familienbonus; Arealüberbauung +10 %
    Baumasse ab 3'000 m² (W 1.6 bis W 2.2) oder 5'000 m² (W 3.0, WG 2.2,
    WG 3.0A), sonst keine. Eine Zone kann ihre eigene Arealfläche haben; sie
    gilt auch für das gemeinsame Projekt mit Nachbarn.
    Baumasse ohne Vollgeschosse (10. Dezember, Julian: «beides machen»):
    CALC rechnet weiter Baumasse ÷ 3.2 m Geschosshöhe; daneben steht in der
    Tafel «Bauordnung» das Modell des Kantons zur maximalen Geschossfläche
    (Wohnen 2.70 bis 3.30 m, Attika, ohne Aussenwand; `bmzNachKanton`).
    Parzelle 374 in Bülach: CALC 388 m² Nutzfläche, Kanton 325 bis 378 m²
    (bis zum 18. Dezember stand 308 bis 447 m² da: die Faktoren des Modells
    waren falsch gepaart, gefunden beim ganzen Lesen des Dokuments).
    Die «55 bis 65 % Ausnützung» aus dem Mail von Studer stehen in diesem
    Modell nicht; ihre Quelle ist nicht gefunden.
    Maur seit dem 15. Dezember (Julian zur Kehlhofstrasse 22): BZO vom
    20. September 2022, genehmigt 26. September 2023 (Dokument 7860); kein
    Familienbonus, Arealüberbauung +10 % ab 4'000 m², nicht in W1.
    Bestimmt der Bestand den Preis, zeigen die Kennzahlen oben das Haus
    (vermietbare Fläche, Geschossfläche, Wohnungen), nicht einen Neubau
    (15. Dezember, Langstrasse 191: oben stand «75 m², rund 0 Wohnungen»).
    Ein Wohnhaus mit Nebennutzung (Register-Kategorie 1030) ab drei
    Wohnungen ohne Wohnung im Parterre zählt die Geschosse unter der
    untersten Wohnung als Gewerbe (Grundfläche × 0.77 je Geschoss), nicht
    das ganze Haus: unter 1030 stehen auch Bauernhäuser mit Scheune.
    Ist-Wert (15. Dezember, Julian: «nicht nur auf den Neubau, sondern auch
    Ist-Preis ... Objekte, die können wir nicht neu bauen»): auch ein Haus
    mit ein oder zwei Wohnungen hat einen Bestand. Massstab ist der Median
    der Einfamilienhäuser der Gemeinde (amtlich, nur ZH), daneben Ertrag
    und Fläche; das Höchste zählt, als Risiko steht «Haus besichtigen»
    (Grösse und Zustand stecken im Median nicht). Häuser mit Gewerbe
    (1040) nicht. Kehlhofstrasse 22, Maur: vorher nur Neubau.
    Ganze Liegenschaften in der Stadt Zürich (15. Dezember, Julian zur
    Langstrasse 191: «viel zu tief, müsste so zwischen 9 und 13 Mio.
    sein»; CALC 4.82 Mio. aus Fläche und Miete): zum Bestand zählt auch
    Grundstück × Medianpreis ganzer Liegenschaften je m² Grundstück der
    Statistik Stadt Zürich (LIMA, od5141; `public/liegenschaften-zh.json`,
    Ablauf «Preise»), nach Zone, im Quartier, sonst im Kreis, sonst in der
    Stadt (ab 5 Verkäufen in drei Jahren), der mittlere der drei Jahre.
    Langstrasse 191 9.25 Mio.; geprüft an Tims Urteilen: Mutschellenstrasse
    49 5.22 Mio. (Tim 5.4), Schöneggstrasse 18 3.06 Mio. (unter Tims 4.1,
    zählt nicht). `liegenschaften.test.ts`. Das Quartier kommt seither vom
    Kanton (Ebene «Stadtquartiere», gleiche 34 Namen, Nummer 51 = Kreis 5),
    die Stadt nur als Rückfall: ihr Dienst antwortete am 15. Dezember nicht,
    und ohne Quartier gilt der Preis der ganzen Stadt (`quartier.test.ts`).
    Die Boni rechnen in der Formel mit (Julian: «unsere Formel dann auch
    anpassen mit den anderen, da muss auch das rein»): wo die Bauordnung
    gelesen ist und die Zone ihn kennt, zählt der Familienbonus von selbst
    (der Knopf «Familienbonus» schaltet ihn ab), die Arealüberbauung ab
    ihrer Arealfläche auch für eine einzelne Parzelle. Von zwei Boni
    rechnet einer, der grössere: ob beide zusammen gelten, sagt Kloten
    nicht; der andere steht als Chance mit Zahl da. Wo nichts gelesen ist,
    rechnet kein Bonus von selbst. Der Gewerbebonus steht nur da (CALC
    rechnet Wohnungen). Die Tafel
    «Bauordnung» zeigt die Nutzfläche Stufe um Stufe: die Formel zählt
    über den Vollgeschossen 0.66 Geschoss, die Bauordnung lässt ein ganzes
    Attika und ein Untergeschoss zu, die nicht zur Ausnützung zählen
    (§ 255 Abs. 2 PBG). Darum Tims 2'100 m² gegen 1'695 m² der Formel an
    der Neubrunnenstrasse 15, und 1'895 bis 2'058 m² in den vier
    Studienaufträgen «HALO» für die Dietlikerstrasse 50 und 52 zusammen
    (107 bis 110 % Ausnützung). Das Geschoss über den Vollgeschossen
    bleibt bei Julians 0.66, bis er oder Tim etwas anderes sagt.
    `bzo.test.ts` hält die Bauordnung gegen den Zonenplan des Kantons.
  * ÖREB direkt (2. Dezember, Julian: «ÖREB kannst du direkt laden»): CALC
    holt den Auszug beim Kanton selbst (`oereb-dienst.ts`; wo der Dienst
    liegt, sagt der Bund). Zürich, Luzern, Thurgau und Bern antworten, Zug
    sperrt den Abruf; ein hochgeladenes PDF geht vor. Daraus: ob die
    eingelesene Bauordnung die ist, die für das Grundstück gilt (sonst
    rot: neu einlesen), die geltenden Vorschriften, wo nichts eingelesen
    ist, und was sonst auf dem Grundstück liegt (Quartierplan, Baulinie).
  * Mehrere Parzellen (2. Dezember, Julian: «wenn ich das anwähle, muss
    die gesamte CALC wieder stimmen», «welche Parzelle du nimmst zu
    welchem Preis»): mit angekreuztem Nachbarn zeigt die ganze Seite das
    gemeinsame Projekt. Jede Parzelle hat ihren Preis: ihr Wert allein
    plus ihr Anteil am Mehrwert, geteilt nach Nutzfläche; die Summe ist
    der Wert des Projekts. (Vorher ging der ganze Mehrwert an die
    Parzelle, von der aus gerechnet wurde: das steht noch da, als
    Spielraum.) Zahlen eines Projekts über alle Parzellen gehören in
    «Nutzfläche des gemeinsamen Projekts», nicht in das Feld der einen
    Parzelle. «Derselbe Eigentümer» nimmt den Nachbarn ins selbe Angebot;
    sonst gilt die Empfehlung für diese Parzelle allein.
  * Wie das Ergebnis dasteht (2. Dezember, Julian: «studiere auch das
    Design mit den Auflistungen, was macht Sinn und was nicht»): der Weg,
    der den Preis bestimmt, steht zuerst; jede Zahl steht einmal, bei
    ihrem Weg, nie als Kachel aus einem anderen Weg (so stand «Landwert
    4.03 Mio.» über einer Empfehlung von 8.09 Mio.). Regeln in `DESIGN.md`
    unter «Auflistungen», `calc-ergebnis.test.tsx` wacht darüber.
  * Comparis und Homegate werden nicht automatisch ausgelesen: beide
    verbieten es und sperren Programme aus (Wortlaut und Sperren am
    17. November nachgesehen, siehe Dokument). Die Seite öffnet die
    Suche, ein Mensch trägt ein. Automatisch nur über eine Quelle, die es
    erlaubt (Popety.io, dort besteht ein Abo; oder eine Lizenz).
  * Der Verkaufspreis je m² kommt aus den Preisen der letzten Jahre und
    steht begründet auf der Seite (17. November, Julian: «die Preise
    stimmen nicht ... begründe es auch»): Stadt Zürich amtlich je
    Quartier, übriger Kanton aus Preis je Wohnung ÷ Wohnfläche aus dem
    Register, geeicht an der Stadt. Methode in `docs/calc-you-later.md`,
    Daten `public/preise-reihen.json` (Ablauf «Preise», monatlich).
  * Nachbarn in einer Bauzone ohne Ziffer (Quartiererhaltung, Kernzone)
    lassen sich ankreuzen: sie rechnen mit der Dichte der Hauptparzelle,
    als Annahme gekennzeichnet (17. November: in Aussersihl waren alle
    Nachbarn gesperrt).
  * Reihenfolge und Uhr erzwingt die Datenbank (`kalkulation_schritt`).
    Wer die Migration ändert, lässt `tools/kalkulation-probe.sh` laufen.
  * Keine Zahl ohne Herkunft: amtlich, berechnet oder Annahme. Neue
    Chancen und Risiken sind Regeln mit Zahl, kein Sprachmodell.
  * Die Nutzfläche rechnet Julians Praxisformel (Grundstück × Ausnützung
    ÷ VG × (VG + 0.66) × 0.77), wie die Potenzialrechnung. Seine
    Vorgaben für Baukosten, Gewinn und Zuschläge stehen im Dokument;
    nicht eigenmächtig ändern.
  * Unter CHF 10 Mio. Baukosten rechnet CALC 30 % teurer (18. November,
    Julian am Projekt YOMORI); bekannte Projektzahlen (Nutzfläche,
    Baukosten) gehen Formel und Register vor. Abgleich an YOMORI im
    Dokument: der Landwert hängt dort am Verkaufspreis, nicht an den
    Baukosten.
  * Ein bewilligtes Projekt geht der Formel vor (18. November, Julian:
    «nöd das Aurora rechnet und debi gits es bewilligts Projekt mit
    anderne Zahle»). Das Gebäuderegister führt projektierte, bewilligte
    und begonnene Bauten mit Wohnungen und Wohnflächen
    (`src/lib/bauprojekt.ts`); Machbarkeit und CALC zeigen sie über jeder
    Rechnung mit dem Knopf «Projekt ansehen» und rechnen bei «bewilligt»
    und «im Bau» mit dieser Wohnfläche. Das Amtsblatt zeigt eine
    Publikation nur bis zu ihrem Ablauf (ein Jahr); danach führt der
    Knopf ins Register. `bauprojekt.test.ts` wacht darüber.
    Beim Projekt steht die Ausschreibung des Baugesuchs und der Weg zum
    Bauamt (2. Dezember, Julian zur Parzelle 6425 in Kloten: «ist Bau
    bewilligt, steht da; da muss auch der Link sein direkt in das Bauamt
    mit der Ausschreibung»): Datum, Nummer und Wortlaut aus den geladenen
    Baugesuchen, gesucht über Parzelle oder Strasse und Hausnummer
    (`projekt-gesuch.ts`); zeigt das Amtsblatt sie nicht mehr, die Knöpfe
    «Bauamt» und «Baupublikationen» der Gemeinde (`bauamt.ts`: nur
    nachgesehene Adressen, nie geraten). Ältere Zürcher Gesuche lädt
    «Baugesuche» mit «aeltere».
    Baugesuche im Umkreis (15. Dezember, Julian zu Parzelle 8087: «3
    Baugesuche eingereicht ... perfekt wäre, wenn da noch die Dokumente
    direkt da wären ... und um was es geht»): unter Chancen und Risiken
    steht jedes Gesuch hinter dem Satz «3 Baugesuche im Umkreis» mit Datum,
    Abstand, Adresse, Beschreibung und Publikation im Amtsblatt (Seite und
    PDF; nach dem Ablauf der Hinweis auf die Gemeinde). Dieselbe Auswahl wie
    die Zählung (`baugesuche_umkreis_liste`, nur für Angemeldete, ohne
    Bauherrschaft; `calc-baugesuche-umkreis.test.tsx`). Dazu steht in jeder
    Zeile der Wortlaut der Ausschreibung (Bauvorhaben, Ort, Kataster und
    Zone, Projektverfasser nur als Firma, Ausnahmen, Planauflage, Frist),
    und «PDF der Ausschreibung hier zeigen» öffnet das PDF in der Seite
    (Julian: «füg die direkt ein»). Beides über `api/amtsblatt.js` bei
    Vercel: das Amtsblatt erlaubt keinen Abruf aus dem Browser und kein
    Einbetten (nachgesehen 15. Dezember); die Funktion holt nur Kennungen
    der Amtsblätter der Kantone, nie fremde Adressen. Die Funktionen bei
    Supabase lassen sich seit dem 15. November nicht ausliefern («Invalid
    access token» im Ablauf «Funktionen ausliefern»). Ein gespeicherter
    Entwurf nimmt die Lage aus seinen Eingaben (vorher blieb die Liste
    dort leer, Parzelle 8087), und «Ansehen» im Satz führt zur Liste.
    Was die Gegenprüfung an der 6425 fand, gilt als Regel: ein Projekt auf
    der Nachbarparzelle steht als Risiko da (ein Gesuch, eine Tiefgarage)
    und rechnet angekreuzt mit seiner eigenen Wohnfläche; der
    Familienbonus wird am Projekt gemessen (Zimmer und Flächen aus dem
    Register) statt «offen»; Sätze zu Zuschlägen und Wohnungspreis kommen
    aus dem Weg, der den Preis bestimmt; die Anlegerrechnung nennt, was
    die Zuschläge kosten würden, rechnet sie aber nicht (Julians Vorgabe);
    gespeichert wird erst, wenn Lage und Gelände geladen sind. Zahlen und
    Wortlaut in `docs/calc-you-later.md`.
    Eine zweite Gegenprüfung vor dem Push fand zehn weitere Fehler in den
    eben geschriebenen Korrekturen; seither gilt: Zahlen eines Projekts
    (Register oder von Hand) bekommen auch im gemeinsamen Projekt keinen
    Bonus; bestimmt der Bestand den Preis, kommen die Sätze zum Land aus
    dem Neubau, der es bewertet; eine Sperre auf einem Knopf hängt nie an
    einer Abfrage ohne Frist; «keine Ausschreibung geladen» steht erst da,
    wenn fertig gesucht ist. Ältere Baugesuche holen ihre EGRID aus dem
    Gebäuderegister zum Herunterladen, nicht mit zehntausenden Abfragen
    beim Bund (er nennt 40 je Minute und verlangt für Mengen den Download);
    lehnt der Bund im täglichen Lauf Abfragen ab, wird «Baugesuche» rot.

  * Tim entscheidet (22. November, Julian: «es muss ein ganz simpler
    Workflow sein, Tim entscheidet immer schlussendlich»): einreichen,
    Tim legt den Preis fest (Urteil mit Grund, Firma und Vorlage), Tim
    verschickt. Der Weg durch vier Hände vom 19. November (David, Tim,
    Julian, Tim, David) gilt nicht mehr. Die Schrift gehört zur Firma
    (stimo Nunito Sans, Studer Helvetica wie Arial); gewählt werden nur Firma und
    Vorlage. Die Datenbank erzwingt Weg und Rolle
    (`20261122150000_tim_entscheidet_angebot.sql`, Rolle «visum»); wer was
    tut, steht nur in der Datenbank (`angebot_person`), nie im Repository,
    ebenso Namen und Adressen von Eigentümern. Hauptlayout ist die
    Arbergstrasse (stimo). Aus Tims Urteilen lernt die Seite einen
    Vorschlag neben der Empfehlung; Julians Formel bleibt. Vorlagen,
    Schriften und Farben in `docs/calc-you-later.md`.
    Lebensraum ist keine wählbare Vorlage mehr (20. November, Julian:
    «Lebensraum wegnehmen als Vorlage»; `FIRMEN_WAHL`). Das Luftbild des
    Deckblatts zeigt das Haus: Ausschnitt nach Grösse des Grundstücks, 80 bis
    160 m (`deckblattBreite`).
    Jede Kalkulation zeigt ihre Phase und bei wem sie liegt (22. November,
    Julian: «in welcher Phase ... wo ist sie aktuell?»): Phase 1 rechnen
    und einreichen (wer sie angelegt hat), Phase 2 Preis festlegen und
    Phase 3 verschicken (beide bei der Rolle «visum» aus «Wer was tut»),
    in jeder Zeile der Liste, in den Kennzahlen und im Titel der offenen
    Kalkulation. Die Namen kommen aus der Datenbank; ohne Eintrag steht
    keiner (`phase()` in `calc-ablauf.ts`, `calc-phase.test.ts`).
    Wer den Brief bekommt, kreuzt man in Phase 1 unter «Für das Angebot»
    an («Bekommt das Angebot» bei der Person). Seit dem 23. November
    (Julian: «wo muss ich das eingeben?») ist ein einziger Eigentümer aus
    dem Grundbuch vorgewählt, und «Zur Prüfung einreichen» ohne Empfänger
    springt dorthin und zeigt den Hinweis beim Kästchen
    (`calc-empfaenger.test.ts`).
    Studer schreibt genau wie seine Word-Vorlage (23. November, Julian:
    «die Studer Immobilien Vorlage muss genau so sein wie ich geschickt
    habe mit dem Layout, da ändert sich Besitzer, Preis und die
    Parzellen-Infos»): Logo oben rechts (`public/marken`), Arial 11
    (Helvetica, gleich breit), Leerzeilen in Times 10, die Eckpunkte mit
    1.5 Zeilen, das Datum eingerückt, der Fuss wörtlich. Es ändern nur
    Eigentümer («Familie …» bei gleichem Namen), Preis in Zahlen und
    Worten, Parzellen, dazu Datum, Eigentumsübertragung (leer: ein Jahr
    nach dem Brief) und Gültigkeit (sechs Wochen). Vorlagenwahl und
    eigener Wortlaut gelten bei Studer nicht (`studerBrief`). Wie Word
    setzt, ist nachgesehen, nicht geraten: den Mehrraum von 1.5 Zeilen
    legt Word unter den Text (an PDF gemessen, die Word schrieb).
    `studer-angebot.test.ts` prüft Wortlaut und Lage jedes Elements gegen
    die Masse der Vorlage. Die Vorlage selbst nennt echte Eigentümer und
    gehört nie ins Repository.

  * Der Bestand zählt mit dem Höheren aus Ertragswert und Flächenwert
    (20. November, Tim zur Schöneggstrasse 18: «10k/m² HNF ... manchmal
    ist der Bestand mehr wert als die zu günstig kapitalisierte Miete»).
    Der Wert je m² ist ein Anteil am Verkaufspreis des Quartiers (56.9 %:
    Mittel aus Tims 10'000 von 19'000 im Kreis 4 und 12'000 von 19'650 in
    Wollishofen); unter «Annahmen» änderbar, 0 schaltet ihn ab. Vorerst nur in der
    Stadt Zürich (Julian, 20. November: «mach das mal nur in der Stadt ZH»). Ein Haus mit Gewerbe (Register-Kategorie 1040) rechnet
    mit der ganzen Fläche aus dem Fussabdruck: das Register führt nur die
    Wohnungen (dort 242 von 458 m²). Ergebnis 4.45 Mio., Angebot 4.1 Mio.;
    `calc.test.ts` rechnet den Fall nach.
    Häuser ab Baujahr 1970 rechnen den Flächenwert überall, mit 71.9 % des
    Erlöses (21. November, aus Tims Prüfung der Rietwisstrasse 7, Uitikon,
    Baujahr 2019: «nach 1970 gebaut ... lange Lebensdauer ... im Bestand
    wesentlich mehr wert ... 12000/m²»; `flaechenAnteil`). Was Menschen in
    CALC zum Preis schreiben, liest der Ablauf «CALC lesen», verschlüsselt,
    weil die Protokolle öffentlich sind. «Kalkulationen neu rechnen» leitet
    auch den Verkaufspreis neu her, in der Stadt Zürich je Quartier
    (21. November, Julian: «Quartierpreise in Zürich nehmen»); im Browser
    der Prüfung war der Dienst der Stadt gesperrt, darum standen Entwürfe
    mit dem Preis der ganzen Stadt da.
    Toplage (22. November, Julian: «mach den Lagezuschlag für Toplagen»):
    der Knopf «Toplage» unter «Annahmen» hebt den Verkaufspreis je m² um
    20 % (`TOPLAGE`, aus Tims Mutschellenstrasse 49: 5.4 gegen 4.53 Mio.,
    +19 %); Neubau, Baukostenstufe und Flächenwert folgen, der Ertragswert
    nicht. Ein Mensch setzt ihn, Aurora rät nicht; er steht als Annahme
    unter den Chancen.
    Ändert sich die Rechnung, rechnet der Ablauf «Kalkulationen neu rechnen»
    alle Entwürfe neu («zeigen», dann «schreiben»); Eingereichtes bleibt.

  * Unter jeder Kalkulation, schon im Entwurf, steht «Stimmt der Preis?»
    wie ein Chatfenster (20. November, Julian zur Schöneggstrasse 18: CALC
    1.41 Mio., Angebot 4.1 Mio., «weil das und das, dass auch Aurora den
    Algo lernt»): richtig so, zu tief oder zu hoch, der richtige Preis und
    warum. Die Empfehlung, gegen die geurteilt wird, hält die Datenbank fest
    (`20261120120000_kalkulation_bemerkung.sql`); der Vorschlag aus den
    Urteilen steht neben der Empfehlung, Julians Formel bleibt.
    `calc-bemerkung.test.ts` und `tools/kalkulation-probe.sh` wachen darüber.

  * Gutachten (23. November, Julian zum Markt- und Mietwertgutachten
    einer Liegenschaft: «Bitte in CALC einpflegen. Wenn wir Daten haben
    wie hier anbei ... bitte hochladen bzw. extrahieren»): in CALC unter
    «Bestand und Mieten» der Knopf «Gutachten hochladen (PDF)». Gelesen
    wird im Browser (pdf.js, erst beim Hochladen geladen); die Datei geht
    an keinen Server, gespeichert werden nur die Zahlen
    (`eingaben.gutachten`). Gelesen werden nur Zahlen mit Bezeichnung:
    Marktwert (der gerundete), Stichtag, Kataster, Grundstück, Zone,
    Baujahr, Volumen, Nutzfläche, Mietzins, Mietwert, Kapitalisierung,
    Ertragswert. Namen von Eigentümern liest der Leser nicht. Nutzfläche
    und Mietzins gehen in die Rechnung, wo nichts von Hand steht; der
    Marktwert steht als Vergleich neben der Empfehlung, auch bei Tim in
    Phase 2, Julians Formel bleibt (`src/lib/gutachten.ts`,
    `gutachten.test.ts`). Ein Gutachten nennt echte Eigentümer und gehört
    nie ins Repository, auch nicht als Testdatei.
    Derselbe Knopf nimmt einen ÖREB-Auszug (23. November, Julian zum
    Auszug eines Grundstücks in Langnau am Albis: «das auch einpflegen»):
    Grundstück, E-GRID, Fläche und je betroffenes Thema die Tafel «Typ,
    Anteil» (Zone mit Kürzel, Wald, Gewässerraum, Baulinien, Lärmstufe,
    überlagernde Nutzungen), rechtskräftig oder mit Vorwirkung
    (`src/lib/oereb.ts`, `oereb.test.ts`). Die Rechnung ändert er nicht;
    weicht seine Fläche von der der Kalkulation ab, steht es dabei.

  * Mieterspiegel aus dem Gebäuderegister (20. November, Tim: «Anzahl
    Wohnungen, deren Grösse und die inserierten Preise»): CALC liest jede
    bestehende Wohnung mit Nummer, Stockwerk (WSTWK laut Merkmalskatalog:
    3100 Parterre, 3101 der 1. Stock), Zimmern und Fläche; deren Summe ist
    die vermietbare Fläche. Die Miete je Wohnung trägt ein Mensch ein
    (Mieterspiegel des Eigentümers oder Inserat dieser Adresse), sonst
    rechnet die Zeile mit der Miete des Kantons. Inserate von Comparis und
    Homegate liest Aurora weiterhin nicht automatisch.

## Auitekt (Smart-Architekt)

Julian, 18. Dezember: für jede Parzelle im Kanton Zürich eine
Machbarkeitsstudie, «wie sie ein ganzes Architektenteam macht», in vier
Stufen (Baurecht, Volumen, Grundriss, Darstellung). Plan, Quellen und
Prüffälle in `docs/smart-architekt.md`. Gebaut sind Stufe 1 und 2: die
Seite `?studie=<EGRID oder E,N>`: eigener Reiter «Auitekt» unter «Der Weg»
mit Adresse oder EGRID (18. Dezember, Julian: «wo finde ich auitekt»; vorher
nur ein Knopf), dazu der Knopf «Auitekt» in CALC und in der
Objektansicht. Code in `src/lib/architekt/` und
`src/components/architekt/`. Im Code heisst es «Architekt»: `Studie` ist
seit dem 15. November der Typ der Machbarkeit.

  * Der Name ist «Auitekt», zwischen Aui und Architekt (18. Dezember,
    Julian: «auitekt … Das sollte aber nur auf der Auroraseite sein»):
    Knöpfe, Überzeile und Kopf auf dem Handy. Was Aurora verlässt, heisst
    nicht so: das gedruckte PDF sagt «Volumenstudie», der Satz am Schluss
    bleibt «Volumenstudie, ersetzt kein Baugesuch.». Die Check-Seiten und
    die Akquise kennen den Namen nicht. Im Code heisst es weiter
    `architekt` und `?studie=` (Links bleiben gültig).
  * Unter jeder Studie steht «Volumenstudie, ersetzt kein Baugesuch.
    Grundlagen: …». Keine Namen von Eigentümern, in keinem Typ ein Feld
    dafür.
  * Zeichnungen wie ein Architekt (18. Dezember, Julian zum ersten Schnitt:
    «würde ein Architekt so eine billige Zeichnung machen»). Der Schnitt A–A
    geht quer durch das ganze Grundstück: geschnittene Decken und Wände
    schwarz, Gelände des Bundes entlang der Linie mit Erdreich, unter dem Haus
    gestrichelt, Koten der Böden mit Meereshöhe, Grenzen mit dem, was dahinter
    liegt, Baulinie und Gewässerraum, zwei Massketten (gebaut und verlangt),
    Massstab, Häuser dahinter in Ansicht; im Lageplan die Linie A–A mit
    Pfeilen. Die zulässige Höhe steht an jeder Fassade ab dem Gelände dort,
    nie als Deckel über dem Attika; nach altem Recht das Profil unter 45°,
    nach neuem die zurückversetzte Flucht. Ein Architekt und ein Prüfer
    haben ihn gegengelesen; jede Zeichnung wird vor dem Push angesehen,
    hell, dunkel und auf 390 px.
  * Die Studie fragt die Datenbank nicht. Parzelle, Nachbarn,
    Bodenbedeckung, Baulinien, Gewässerraum und Zone kommen direkt vom
    Kanton in den Browser (`maps.zh.ch/wfs/OGDZHWFS`, 0.7 bis 2.7 Sekunden),
    das Gelände vom Bund. Fällt eine Nebenabfrage aus, steht ein Satz da.
  * Abstände stehen nur in der Bauordnung (`huelle` in `bzo.ts`), mit
    Artikel und Seite. Eine Bauordnung gilt erst als eingelesen, wenn ein
    zweiter Leser sie Angabe für Angabe gegengeprüft hat (Kloten 194,
    Bülach 162, Maur 77 Angaben). Sonst «nicht eingelesen»: 3.5 m nach
    § 270 PBG, und die Studie sagt, dass das Baufeld eher zu gross ist.
  * Bauordnungen sind Daten, nicht Code (19. Dezember, Julian: «beginne mit
    Zürich für den Architekt»): je Gemeinde eine Datei
    `src/data/bauordnungen/zh/<BFS>.json` mit Stufe («eingelesen»,
    «gegengeprueft») und Zahl der Angaben; gerechnet wird nur mit
    «gegengeprueft». Werkzeug `tools/bzo-einlesen` (`pruefen.py` sucht jede
    Zahl im Text). Zonen ohne Ziffer oder ohne Grenzabstand stehen nur zum
    Nachlesen da (`ohneHuelle`, Hinweis), nie in der Tafel. Stand
    19. Dezember: Kloten 194, Bülach 162, Maur 77, Uster 150, Horgen 144,
    Winterthur 131, Stäfa 114, Stadt Zürich 45 (nur QI bis QIII). Die
    Fassung des PBG steht beim Kanton (Dienst AreIVHBZH), nicht im Wortlaut.
    Die Zonenebene des Kantons (`ogd-0156_arv_basis_np_gn_zonenflaeche_f`)
    führt je Fläche `ausnuetzungsziffer_max`, `baumassenziffer_max`,
    `vollgeschosse_max`, `gebaeudehoehe_max`/`fassadenhoehe` und den Link
    `dokument`, aber keine Abstände. Gemessen am 19. Dezember über 8'248
    Wohn-, Kern-, Zentrums- und Q-Flächen: Ziffer 80 %, Vollgeschosse 72 %,
    beides 59 % der Fläche. Eingelesene Gemeinden decken 13 % dieser Fläche
    (Fläche, nicht Parzellen gezählt).
  * Alte oder neue Fassung des kantonalen Rechts hängt an der Gemeinde:
    bis sie ihre Bauordnung harmonisiert hat, gelten 32 Paragraphen des PBG
    in der Fassung bis 28. Februar 2017 (Kloten, Bülach: alt; Maur: neu).
    Das ändert Höhenbegriff und Rücksprung des Attikas (ganze oder halbe
    Höhe). Jede Zahl nennt ihre Fassung.
  * Ein Abstand ist die kürzeste Entfernung: ein Streifen mit runden Enden
    um jede Grenzstrecke, nicht ein Versatz der Kanten. Die Streifen werden
    einzeln abgezogen (vereint versagt `polygon-clipping`), gerechnet wird
    um einen nahen Ursprung (im Landesnetz lag der Schwerpunkt sonst 0.69 m
    daneben). Der Umriss wird dafür auf 2 cm ausgedünnt: der Kanton liefert
    Bögen als Sehnen, und jede Sehne ist ein Schnitt (Bülach mit zwei
    Nachbarn 47 Sekunden, danach 6).
  * Die Verkehrsbaulinie tritt an die Stelle des Strassenabstands. Die der
    anderen Strassenseite gilt nicht (sie sperrte an der Dietlikerstrasse
    50 drei Viertel der Parzelle). Parzellen werden tolerant zusammengelegt:
    stimmen die Ecken nur auf Zentimeter, bleibt sonst die innere Grenze
    stehen. Beide Fehler zeigte erst das Bild: ein Baufeld ansehen, bevor
    man seiner Zahl glaubt.
  * Die Ausnützung zählt die Fläche innerhalb der Aussenwand in den
    Vollgeschossen; Attika und Untergeschoss sind bis zur Fläche eines
    mittleren Vollgeschosses frei (§ 255 PBG). Julians Formel rechnet CALC
    weiter; die Studie steht daneben.
  * Gemessen, nicht beschönigt: Neubrunnenstrasse 15 realistisch 1'830,
    maximal 2'230 m² (Tim 2'100). Dietlikerstrasse 50 und 52 zusammen 76 %
    der Ausnützung realistisch, 90 % maximal; die vier Studienaufträge
    erreichen 100 %. Die Studie setzt Rechtecke; `volumen.test.ts` hält die
    Zahlen fest, damit eine bessere Suche messbar wird.
  * Gegenprüfung vor dem ersten Push (vier Leser, jeder Befund nachgestellt):
    rund vierzig Fehler in der eben geschriebenen Rechnung. Daraus gilt: die
    Zone wird über die ganze Parzelle gelesen, nie an einem Punkt (Maur,
    Parzelle 2982: ganz Kernzone, am Schwerpunkt «Zone für öffentliche
    Bauten»); bei mehreren Zonen zählt für die Ziffer nur der Teil in der
    gerechneten. Eine Baulinie gilt nur, wo sie neben der Grenze herläuft;
    wo sie endet, gelten 6 m. Über die Ziffer wird nie gebaut (das kleinste
    Haus bekam sonst 110 bis 126 %): lieber ein Geschoss weniger. Erreicht
    die Studie die Ziffer nicht, sagt sie «mehr bringt die Studie mit
    rechteckigen Häusern nicht unter», nie «mehr hat keinen Platz». Ohne
    Bodenbedeckung kein Haus. Je Fehler ein Test in
    `gegenpruefung.test.ts`, die Zahlen von Hand gerechnet.
  * Reicht ein dazugenommener Nachbar über den geholten Umkreis (40 m um
    die Hauptparzelle) hinaus, holt die Seite die Umgebung weiter (bis
    200 m); sonst gälte seine Strassenfront als Nachbargrenze.
  * «Reiter prüfen» öffnet den Auitekt an einer Klotener Parzelle auf beiden
    Geräten. Antwortet der Kanton dem Runner nicht, sagt die Seite es: das
    ist kein Fehler der Seite.
  * Bauprojekt nach der Jury (18. Dezember, ein Architekt las die Pläne):
    Lift erst ab fünf Wohnungen im Haus (§ 239b PBG), darunter ein
    Treppenhaus von 2.60 m ohne Lift (Bülach HNF/innen 0.43 → 0.74). Bad und
    Reduit nicht an die Fassade; Wohnen/Essen/Küche mehr als 15 % zu klein
    verwirft den Plan; kein Zimmer über 4.90 m breit, das vor dem
    Treppenhaus höchstens 16 m²; Loggia an der Trennwand; ab 4.5 Zimmern ein
    WC; § 301 nach Fensterfläche; Küche in jeder Wohnung gezeichnet;
    tragende Wände schwarz, leichte grau. Offen (als Befund gesagt):
    Hauseingang, Nasszellen im Attika über denen darunter. Je Befund ein
    Test in `projekt.test.ts`, Einzelheiten in `docs/smart-architekt.md`.
  * Entwurf vom Ort aus (19. Dezember, Jury zu 51fe119): vor dem ersten Haus
    stehen Zugang, Lärm, Sonne, Schatten und Gelände (`projekt/ort.ts`).
    Liegt die Strasse an der Rückseite, plant das Projekt zusätzlich die
    Nebenraumschicht (Muster `laerm`: Bad, Reduit, Küche zur Strasse, alle
    Zimmer ruhig) und nimmt sie nur, wenn sie nicht weniger Zimmer und nicht
    über 10 % weniger Fläche bringt; sonst stehen Zimmer an der Strasse, ein
    Eingang um das Haus und weggedrehte Sonne als rote Befunde da, nie als
    «gut» (`ort-jury.test.tsx`).
  * Der Grundriss folgt dem Ort (19. Dezember, Jury: «dieselben Blöcke wie
    vorher, nur mit Pfeilen daneben»): Treppenhaus und Eingang an der Strasse,
    über Eck, wo Sonne und Strasse auf derselben Seite liegen (Lindengarten),
    Loggia am Wohnen zur Sonne und Ruhe, Gärten vor der sonnigsten Fassade,
    am Hang Sockel mit Wohnräumen nur talseitig (Prüffall Tägernhügel 7,
    Maur). `grundrissAmOrt` in `projekt/ort.ts`, `ort-grundriss.test.ts`.
  * Sockel am Hang (19. Dezember, zweite Jury: «der Sockel liegt talseitig
    nicht frei»): nur, wo das Gelände an der Talfassade nicht über dem Boden
    des Untergeschosses liegt; sonst Keller und Technik des Hauses, keine
    Wohnung (Maur, 24 %: 1.6 m darüber). Im Geschoss mit Gärten ersetzt der
    Sitzplatz die Loggia; Gang und Keller im Sockel gehören dem Haus.
  * Varianten (19. Dezember, Julian: «drei, vier Pläne verschiedene ... auch
    die Aussenwand»; Jury zu 8571c7e): ein Szenario, das sein Ziel gegen den
    Grundmix nicht erreicht (mehr Wohnungen, mehr Zimmer, die Hälfte ab 4.5
    Zimmern), steht nicht als Variante da, nur als Satz «hier nicht
    erreichbar»; jede Variante nennt ihren Unterschied zur Empfehlung. Die
    Aussenwand (Putz, Holz, Klinker) ist eine eigene Wahl zu denselben
    Wohnungen, und die Ansichten zeigen Hauseingang mit Vordach,
    Treppenhausfenster am Podest, Sockel und die Dachterrasse vor dem Attika
    (`varianten.test.ts`).
  * Variantenkarten und Prüfliste (19. Dezember, Julian nach cubarc.at): die
    Varianten stehen als Karten (Geschosse, Wohnungen, HNF; Marge und höchster
    Landpreis nur aus einer gespeicherten Kalkulation, `calc-werte.ts`, sonst
    «aus CALC laden»; CALC rechnet die Parzelle, nicht die Variante, und die
    Fussnote sagt es). «Auitekt» in CALC gibt `&kalkulation=` mit; das ist die
    einzige Zeile, die die Studie aus der Datenbank liest. Oben die Prüfliste
    (Zone, Grenzabstand, Höhe, Ziffer, Parkplätze, Lift; `pruefliste.ts`): ohne
    eingelesene Bauordnung und bei Annahmen grau «offen, Annahme», nie ein Haken
    (`pruefliste.test.ts`, `varianten-karten.test.tsx`).
  * Kernzone und Schutz (24. Dezember, Julian zur Bergstrasse 12 in Stäfa: «Kernzone aufpassen. ISOS,
    Heimatschutz: alles klären»): vorher rechnete die Studie dort einen freien Neubau mit Flachdach und hakte Zone,
    Höhe und Ziffer ab, obwohl der Kernzonenplan das Haus bezeichnet (Art. 4 Abs. 1 BZO Stäfa: nur Umbau oder
    Ersatzbau im bisherigen Profil). Seither liest `schutz.ts` das bezeichnete Gebäude und den Kernzonenplan aus den
    ÖREB-Festlegungen, die Kernzonen-Regeln im Wortlaut aus der Bauordnungsdatei (`kernzone`, Stäfa «eingelesen»:
    sie schränken nur ein), dazu Denkmalschutzobjekte (Kanton, ogd-0368, 80 m) und ISOS (Bund, nur Mittelpunkt).
    Ein bezeichnetes Gebäude: Titel und roter Satz oben sagen es, Zone «nicht erfüllt», Höhe und Ziffer «offen»,
    zwei Wege (Erhalt, Ersatz im Profil) aus Vermessung und Register. «Ortsbild und
    Schutz» ist nie ein Haken. Prüffall `staefa-bergstrasse.test.ts`.
    Seit dem 25. Dezember (Julian mit den Schnitten aus Stäfa: «immer dasselbe Haus») zeichnen Studie und Bericht den
    nicht zugelassenen Neubau gar nicht mehr, auch nicht zum Vergleich (`neubauGesperrt`): was verboten ist, wird nie
    gezeichnet, und jede Sperre gilt an jeder Stelle, die das Haus zeigt (`studie-kernzone.test.tsx`, `bericht-kernzone.test.tsx`).
  * Abgabe nach der Projektleiterin (19. Dezember): jede Kette geht auf, jedes Glied trägt seine Zahl
    (`kettenTexte`); Podestfenster zwischen den Decken ohne Storen; Attikaglas über dem Geländer; der
    Fassadenschnitt liegt durch ein Fenster mit Bodenplatte, Sockel, Sturz, Storenkasten, Dachrand und
    Positionsnummern (`plaene.test.ts`, «Jury 19. Dezember»).
  * Visualisierung (19. Dezember, Julian: «das auch von den Häusern richtig
    schön»; Jury: «Look eines Arbeitsmodells»): drei Bilder aus dem Projekt
    mit Three.js, Himmel und Abendlicht selbst gemalt, Bäume aus Blattkarten,
    Glas mit Raum dahinter, Kamera über Eck mit lotrechten Kanten, Luftbild
    nur in der Vogelschau. Geländer nur an Loggien und vor einem kleineren
    Attika (`dachFlaechen`); Bilder vor dem Push ansehen
    (`docs/smart-architekt.md`, «Visualisierung»).
  * Formfindung (19. Dezember, Julian zu Lachen 151: «ist das optisch schön,
    die Häuser?»): eine Richtung für die ganze Parzelle, Reihen nur in
    gemeinsamen Fluchten oder um genau einen halben Abstand versetzt, und
    jede Variante bewertet nach fünf Kriterien mit Mindestwerten
    (`bewertung.ts`, Park am Stück ab 15 m Breite). Hält die Empfehlung einen
    Mindestwert nicht, steht das oben rot, statt still empfohlen
    (`setzung.test.ts`, Annahmen in `docs/smart-architekt.md`, Schritt d).
  * Aurora-Wissen (`public/gemeinde-wissen-zh.json`, Reiter, Tabelle
    `gemeinde_anpassung`) lag am 18. Dezember in keinem Zweig auf GitHub.
    Der Auftrag sagt dafür: Julian fragen, nichts neu bauen.
  * Kanton Schwyz (19. Dezember, Julian: «Zürcherstrasse 16, Lachen SZ … mach
    das in Auitekt»): führt der Kanton Zürich am Ort keine Parzelle, fragt die
    Studie die Amtliche Vermessung aller Kantone (geodienste.ch `av_0`, RESF
    und LCSF; `Kanton` sagt, welches Recht gilt) und den Zonenplan
    (`npl_nutzungsplanung_v1_2_0`, grundnutzung), übersetzt in die Zürcher
    Feldnamen (`schwyz-daten.ts`). Der ÖREB-Auszug geht über `api/oereb-sz.js`
    (nur map.geo.sz.ch, nur EGRID oder Punkt). Schwyzer Recht in `schwyz.ts`:
    Ziffer = FNZ × BGZ, Attika frei bis 60 %, Untergeschoss bis 80 % frei
    (Art. 9 PBR), Abstand max(5 m Art. 7, halbe Gebäudehöhe ≥ 3 m § 60 PBG),
    grosser Abstand 150 % und Strassenabstand nur als Annahme (Strassengesetz
    nicht gelesen), Mehrlänge nur in W, Uferschutzzone gesperrt mit 1.50 m
    (§ 67a), kein Zürcher Uferstreifen; W2 höchstens 3 Wohneinheiten je
    Baute, Abstellplätze, Gestaltungsplanpflicht als Befunde am Projekt.
    Eingelesen nur Lachen (PBR, RRB 59/2026). Prüffall Parzelle 151:
    `lachen.test.ts`.


## Aui-Bericht

Je Parzelle eine Studie aus Auitekt und CALC (`?bericht=`, `&fassung=verkauf`,
`src/lib/bericht/`, `src/components/bericht/`; Knopf «Aui-Bericht» in Studie
und CALC). Gedruckt im Aui-Stil, auch für den Verkauf (19. Dezember, Julian
an den Probeseiten: «Richtung stimmt»; das ersetzt «gedruckt heisst er
Entwicklungsdossier»): verbindlich ist `docs/aui-marke.md` (Wortzeichen «aui»,
Petrol #173F3F, Terrakotta #C8693C, Fraunces und Inter, A4 quer, eine Aussage
je Blatt, höchstens 4 Kennzahlen, 60 Wörter, Tabellen bis 8 Zeilen, Herkunft
als Fussnote, Nachweise im Anhang, Fuss «Studie, ersetzt kein Baugesuch»).
Drei Fassungen per Knopf: «Investoren» 14 Blätter, «Nachweise» (der frühere
Anhang als eigenes Dokument, gleiche Fussnotennummern), «Verkauf» 8 Blätter;
die Preisliste im Verkauf nur nach Tims Freigabe (Kalkulation im Zustand
«angebot» oder «gesendet»), sonst «Preise auf Anfrage». Nach der Jury vom
19. Dezember (Lindengarten S. 13: «Landwert CHF -0.60 Mio.» unter einer
Empfehlung von 4.24 Mio.): die Wirtschaftlichkeit nimmt jede Zahl aus dem Weg,
der den Preis bestimmt (`weg` in `lib/bericht/index.ts`, auch die Grobkosten),
der andere Weg steht nur als Satz; nie ein negativer Betrag ohne Wort. Ohne
gespeicherte Kalkulation trägt jedes Blatt «Entwurf» und der Knopf heisst
«Entwurf drucken»; nie «CHF 0», sondern «aus CALC laden». Der Verkauf zeigt
keinen Ablauf aus CALC (nur «Preise Stand …»), Preise je Wohnung auf CHF
10'000 gerundet, Parkplätze nur, wenn gelöst. Projektname als Feld
(`&name=`), sonst Ort und Parzelle. Schriften als feste Schnitte aus
`public/schriften` (nicht die variablen von Google Fonts: die kamen als
«Type 3» ins PDF; nachprüfen mit `pdffonts`). Schnitt A–A auf eigenem Blatt
in rundem Massstab (`druck` in `Schnitt.tsx`). Titelbild, Vogelschau und
Abendbild kommen aus der Visualisierung (`architekt/visualisierung/`, neben der
Seite gezeichnet); ohne WebGL Axonometrie und Luftbild.
`druck.test.tsx` zählt Blätter und Regeln; ob gedruckt nichts abgeschnitten
ist, misst nur der Druck im Browser (an allen Prüffällen, allen Fassungen).
Die Kosten der Abklärungen bei den Freigabepunkten (Grundbuch, Geologe,
Energieplaner) sind Richtwerte, nicht nachgesehen: Julian bestätigt sie, vorher
nicht abgeben.
CALC wird nur übernommen, nie neu gerechnet.
Jury vom 19. Dezember (Stand 10ab496, `jury-19.test.ts`): Recht nach dem Kanton der Parzelle (in Schwyz kein «PBG ZH
§ 304», kein «§ 255»: `rhQuelle`, `freiTitel`); Geschosse je Zone statt das Höchste (Lachen «W2: 2, WG3: 3»,
`geschosseText`); die Wirtschaftlichkeit nennt die Fläche der Praxisformel neben der gezeichneten HNF, ab 15 %
Abstand rot und als hohes Risiko (`flaechenBezugRechnen`; die Formel bleibt); Kosten je m² HNF über dem
Anderthalbfachen des Vergleichs rot; Wasserfall «abzüglich» statt Minus; keine Rolle «visum», Regelnummern
oder Pfade im Druck (`druckText`); Tabellen trennen nie mitten im Wort. Offen: Parkierung zeichnen, Seeanstoss,
Ansichten je Haustyp, Wohnungsregeln (Zimmer hinter Treppenhaus, Attika), Bestand aus der Vermessung,
Verkaufsfassung, Umgebungswege, leere Blätter, Gantt.

## 3D-Karte

Am 17. November (Julian: «die 3D-Ansicht ist mega langsam und dann stockt
die ganze Webseite») waren es zwei Dinge, beide erst durch Messen gefunden:

  * Nach «Zurück» aus der 3D-Karte war die ganze Seite leer, seit dem
    3. November. Beim Verlassen wird zuerst der Viewer zerstört, ein
    späteres Aufräumen fasste ihn noch an, und der Fehler riss alles mit:
    der Auffang eines Bereichs verschwindet beim Wechsel mit ihm. Darum
    prüft jedes Aufräumen `isDestroyed()`, und um die ganze Anwendung
    liegt ein letzter Auffang (`App.tsx`).
  * Die Karte zeichnete auf einem Bildschirm mit doppelter Dichte 4.9 Mio.
    Bildpunkte mit vierfacher Kantenglättung (Cesiums Vorgabe) und weichen
    Schatten: gut fünfmal so teuer wie die sparsamste Einstellung. Teuer
    sind die Bildpunkte, nicht die Kacheln. Wie dicht, wie geglättet und
    ob mit Schatten, steht in `src/lib/karte3d-guete.ts`; kommt ein Gerät
    nicht mit, geht die Karte selbst Stufe um Stufe zurück und merkt sich
    das einen Tag.

Die Häuser kommen vom Bund über ein eigenes Zürcher Verzeichnis
(`public/3d/zh`, Ablauf «3D-Gebäude»). Der Ablauf war vom 30. November bis
zum 18. Dezember rot, und niemand las ihn: der Bund hatte auf die Fassung
20261116 mit zwei Unterverzeichnissen umgestellt, das Werkzeug nahm nur das
erste. Seither folgt es jedem Verweis und bricht ab, wenn der Aufbau wieder
anders ist. Neu tragen die Häuser auch ausserhalb der Stadt Gebäudenummer
und Höhe (Kloten: 606 von 638 Gebäudeteilen, vorher keines).

Geprüft ist ein Bereich erst, wenn man ihn auch wieder verlassen hat,
ohne neu zu laden. «Reiter prüfen» lädt jeden Reiter frisch und sah den
Fehler in keinem Lauf; seither geht er einmal von der Karte in die
3D-Karte und mit «Zurück» wieder hinaus.

Der Browser der Prüfung hat keine Grafikkarte. Seit dem neuen Rechnerbild
von GitHub (18. Dezember, Chrome 159) baut er WebGL nur noch mit
`--enable-unsafe-swiftshader` nach; ohne den Schalter war «Reiter prüfen»
an der 3D-Karte rot («Error constructing CesiumWidget»), ohne dass die Seite
kaputt war. Zeiten der 3D-Karte lassen
sich dort nur untereinander vergleichen, nicht als Tempo auf einem echten
Gerät angeben.

## Adressen beim Bund

Am 18. November kannte die Adresssuche des Bundes keine Schweizer
Adresse mehr, nur Liechtenstein, auch auf map.geo.admin.ch: das Amtliche
Gebäudeadressverzeichnis dahinter war geschrumpft. CALC YOU LATER, die
Checker, Karte, 3D-Karte, Import und Baugesuche fanden nichts. Seither
fragt jede Adresssuche zugleich die Volltextsuche im Gebäuderegister
(`src/lib/adresssuche.ts`, im Zweig `akquise` dieselbe Datei). Wer
Adressen sucht, geht über diesen Helfer; `adresssuche.test.ts` wird rot,
wenn eine Stelle ihn umgeht.

## Parzellen ZH, TG, LU und ZG

Julian, 18. November: «schau, dass wirklich alle Parzellen drin sind
von ZH TG LU ZUG, mit allen Daten». Massstab ist die Amtliche
Vermessung; Auswerten «parzellen-vier» gleicht EGRID für EGRID ab und
zählt je Angabe (`tools/parzellen_vergleich.py`).

  * «Kanton laden» rechnet auf dem Runner (Hauptzone je Parzelle,
    Register je Parzelle) und schreibt nur über `tools/in_portionen.sh`:
    Sitzungstabelle statt Zwischentabelle in public, Frist und Pause je
    Stück, Abbruch, wenn die Datenbank träge wird. Geschrieben wird nur,
    was fehlt; ein abgebrochener Lauf wird einfach wiederholt.
  * Eine Lieferung kann aus vielen Dateien bestehen (Zug: eine je
    Gemeinde). Immer alle lesen, nie die erste mit `head -1`.
  * Das Register hängt Häuser auf Baurecht an das Baurecht, nicht an
    die Parzelle darunter (Zug: 747 EGRID). Parzellen aus dem Register
    entstehen darum nur, wo die Vermessung nicht frei ist
    (`gwr-anlegen`, Luzern).
  * Luzern gibt die Vermessung nur gegen Gebühr ab (Geodatenshop:
    120'601 Liegenschaften). Frei sind Register und Nutzungsplanung:
    die bebauten Parzellen mit Adresse und Haus, die Zone am grössten
    Haus als Annahme, ohne Fläche und Umriss. Ob gekauft wird,
    entscheidet Julian.
  * Die Ziffer steht ausserhalb Zürichs nicht im Zonennamen, und ohne
    Ziffer rechnet kein Potenzial. Zug liefert die Ausnützungsziffer am
    Zonentyp (Schritt `ziffern`, `tools/kanton_ziffern.py`: 13'080
    Parzellen); Thurgau liefert keine Ziffer, Luzern eine ohne Angabe,
    welche es ist. Die Baumassenziffer steht in Zug nur bei Arbeits- und
    Mischzonen, die ohnehin ausgeschlossen sind.
  * Mit Potenzialrechnung braucht ein Stück von 2000 Zeilen rund 13
    Sekunden, dazu dieselbe Pause: 221'730 Zürcher Zonen dauerten 93
    Minuten. Bei solchen Läufen auf das Ende warten, nicht auf eine
    Schätzung.

Gemessen am 19. November, 02:45 UTC (Auswerten «parzellen-vier»):

    Kanton  amtlich  fehlen  Zone    Umriss  Adresse  Potenzial
    ZH      391'436  0       99.2 %  99.1 %  57.5 %   42.6 %  (vorher Zone 43 %)
    TG      137'274  0       100 %   99.9 %  53.3 %    1.7 %
    LU       77'048  7       99.3 %  0       100 %     0      (nur bebaute)
    ZG       24'646  0       99.9 %  100 %   66.0 %   40.0 %  (vorher 0)

Die 7 in Luzern haben im Register keine gültige EGRID (sechsmal zwölf
Ziffern ohne «CH», einmal «0»). Adressen fehlen dort, wo kein Haus
steht: das Register kennt nur Gebäude. Potenzial im Thurgau braucht
die Ziffern der Baureglemente (die Lieferung hat keine), in Luzern die
Vermessung.

## Parzellen nach Wunsch

Reiter «Parzellen nach Wunsch» (19. November, Julian: «mache ein extra
Ordner bei Aurora ... macht alle rein, die diese Kriterien haben»): feste
Ordner mit Parzellen nach einem Kriterium, gerechnet auf dem Runner, in
die Datenbank nur als Ergebnis (`wunsch_ordner`, `wunsch_parzelle`). Der
erste: über 3'000 m², mindestens zur Hälfte in der Bauzone, in den
Gemeinden, die Julian nennt (OW, NW, BE, SZ, UR, LU). Brunnen ist ein Dorf
in Ingenbohl; gerechnet wird die Gemeinde.

  * Die Fläche ist aus dem Umriss der Vermessung beim Bund gerechnet
    (die Kantone geben die amtliche nicht frei), ohne Baurechte; die Zone
    ist die harmonisierte des Bundes (Bauzonen Schweiz).
  * Der Dienst des Bundes gibt höchstens 200 Treffer; beim Blättern kamen
    Doppelte, andere fehlten (Nidau: 553 Treffer, 394 verschieden). Eine
    volle Kachel wird geviertelt, nie geblättert.
  * Zur Gemeinde gehört eine Parzelle über ihre Lage, nicht über die
    Nummer des Grundbuchkreises (Bern und Luzern zählen anders).
  * Nachweis je Gemeinde: alle Parzellen zusammen ergeben die
    Gemeindefläche. `parzellen-nach-wunsch.test.ts` zählt nach.
  * «Nur erschlossenes Bauland für Wohnen» (Julian, 19. November): Wohn-,
    Misch- und Zentrumszonen; erschlossen laut Kanton (Stand der
    Erschliessung auf geodienste.ch, frei als Karte in OW und UR, teils
    NW), sonst belegt durch ein bestehendes Wohnhaus im Register. Bern,
    Schwyz und Luzern (bis 2029) veröffentlichen den Stand nicht; ihre
    unbebauten Parzellen stehen im Ordner «Unbebaut, Erschliessung
    erfragen». Nie als erschlossen ausgeben, was keine Quelle belegt.
  * Zwei Werte der Adresse im selben Tipp (Gemeinde wählen, Zone
    zurücksetzen) überschrieben sich, und der Filter tat nichts
    (19. November). `use-url-wert.ts` baut seither auf dem zuletzt
    geschriebenen Stand auf; `use-url-wert.test.tsx` spielt es nach.
  * Favoriten (20. November, Julian: «Button ... ausfindig machen, dann ist
    es wo, wo man die Daten ausfüllen kann, aber weg von der Filterseite»):
    «Ausfindig machen» legt eine Parzelle in `wunsch_favorit`, mit ihren
    Angaben, damit sie eine neue Lieferung des Ordners übersteht. Dort stehen
    Stand, Eigentümer und Kontakt (nur in der Datenbank); in der Filterliste
    erscheint sie nicht mehr.

## Anrufen

Julian, 22. November: «die welche System sagt gut und ich dann Namen
gespeichert habe, da soll dann Tim anrufen». Im Cockpit steht die Liste
«Anrufen»: Objekte mit gerechneter Marge, bei denen ein Mensch den
Eigentümer eingetragen hat (`owner_name` ist die Handeingabe,
`eigentuemer_name` die Abfrage beim Grundbuch), ohne erfasstes Gespräch
(`anruf`) und ohne Stand «Exportiert» (alte Akquise), das zuletzt
Bearbeitete zuerst. Mit Nummer der Knopf «Anrufen», sonst «Nummer suchen»
(tel.search am Wohnort des Eigentümers). Wer «Entscheidet und verschickt»
(Tim), liest die Zahl im grossen Satz des Cockpits. In der Objektansicht
steht unter «Maps» und «Tel.search» der Knopf «… anrufen». Ist das
Gespräch erfasst, fällt das Objekt aus der Liste (`src/lib/anrufen.ts`,
`anrufen.test.ts`). Testdaten (TEST im Namen) stehen nie darin.

## Gestaltung

Wie die Seite aussieht, steht in `DESIGN.md` -- vor jeder Arbeit an der
Oberfläche lesen. Seit dem 22. November gilt dort «Der rote Faden»
(Julian: «ein bisschen Ruhe reinbringen ... ein klarer Weg»): Navigation
nach dem Weg Lead → Kalkulation → Angebot, Erklärungen eingeklappt, auf
dem Handy Listen statt breiter Tabellen. Das Cockpit ist das Muster für jede Seite (Julian:
"so ist es perfekt"): Luftbild-Bühne, ein Satz mit Zahl,
Kennzahlenleiste, Tafeln mit Grafik, rechte Spalte mit Karten, Bewegung,
Handy-Fassung. Gebaut wird mit `<Seite>` aus `src/components/rahmen.tsx`.
Seit dem 18. Dezember (Julian: «Mega Chaos ... alles 20 mal anklicken»)
gilt der Umbauplan `docs/roter-faden.md`: fünf Hauptreiter (Cockpit,
Finden, Rechnen, Leads, Mehr), je Seite oben ein Satz mit Zahl und genau
ein Hauptknopf zum nächsten Schritt (Lead → «Kalkulieren» → CALC →
«Auitekt» → Tim legt den Preis fest), Nachweise eingeklappt, jede Zahl
einmal. Die Klickzahlen (Lead bis Kalkulation 1, Anruf bis erledigt
höchstens 3, Cockpit bis Preis festlegen höchstens 2) stehen als Tests fest;
«Reiter prüfen» misst Überlaufen und Tippflächen auf 390 px.

## Arbeitsweise mit Julian (seine Rückmeldungen, gesammelt)

  * Kurz und klar antworten, keine Extrazeilen; Empfehlung statt Auswahl.
  * Nur Hochdeutsch, ohne englische Fachwörter (18. November: «schreib
    nur hochdeutsch»): Suchbegriffe statt Keywords, auf GitHub gestellt
    statt gepusht, auf der Seite statt live. Bezeichnungen aus Google Ads
    nur in Anführungszeichen, wie sie dort stehen.
  * Nie raten: selber nachsehen, messen, live prüfen (siehe oben).
  * Alles laufend selbst kontrollieren und verbessern (8. November:
    "in jeder Weise überall immer kontrollierst ... um jede Ecke
    denken"): nach jeder Änderung Tests, Bau, live und iPhone prüfen;
    Folgefehler selber suchen; jede Rückmeldung hier als Regel ablegen.
  * Öffentliche Seiten: iPhone und Safari zuerst; Tippflächen ab 44px,
    Eingaben ab 16px, nichts ragt über den Rand.
  * Gestaltung nach design-wie-apple: nichts doppelt, keine Abzeichen
    oder Kästchen um Zahlen, keine Karten-mit-Schatten-Flut.
  * Formulare kinderleicht: eine Frage je Bild, ein Tipp führt weiter.
  * Testdaten immer gekennzeichnet (Name TEST, Quelle test) und
    ausblendbar.
  * Akquise und Pipedrive braucht Julian nicht mehr (15. November: «die
    Akquise und Pipedrive brauche ich nicht mehr»): nichts mehr daran
    bauen, keine Verbindungen nach Pipedrive. Die Check-Seiten gehören
    nicht dazu: sie bleiben in Gebrauch (16. November: Wortlaut,
    Impressum, Kampagnenplan) und liegen im Zweig `akquise`.
  * Nicht fragen, was als Nächstes kommt (15. November: «wieso immer was
    als nächstes ... mach alle verbesserungen die dir einfallen ... ohne
    widerrede»): die offene Liste selber abarbeiten, das Wichtigste
    zuerst, und erst am Schluss berichten. Gefragt wird nur, was allein
    Julian liefern kann (Zugangsdaten, Geld, Angaben zur Firma).
  * Zahlen nur, wenn sie Menschen zählen (15. November: "stimmen die
    analytics?"): Besucher erst nach Tippen oder Scrollen, Bots nie,
    Tests nie. Nachprüfen mit Auswerten «besucher».

## Sprache

Code, Kommentare, Commits und Antworten auf Deutsch. Kommentare sagen,
*warum* etwas so ist, nicht *was* die Zeile tut.

## Geheimnisse

Zugangsdaten gehören weder in den Code noch ins Repository noch in den
Verlauf. `PIPEDRIVE_API_TOKEN` und `SUPABASE_DB_URL` liegen als
GitHub-Secrets und dürfen nie in einer Ausgabe landen -- die Helfer in
`tools/` geben deshalb nur den HTTP-Status aus, nie die Adresse. Der
`service_role`-Schlüssel gehört nie in den Browser.
