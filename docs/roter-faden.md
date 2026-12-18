# Der rote Faden: Umbauplan

Stand 18. Dezember. Julian: «noch ein Mega Chaos, so viele Zahlen, keiner
kommt draus, man muss alles 20 mal anklicken». Grundlage sind die Befunde
aus fünf Bereichen. Alle wurden nur aus dem Code beurteilt: ohne Anmeldung
gab es keine Vorschau, keine Bilder und keine Messung des Überlaufens. Jedes
Paket unten misst darum zuerst und baut erst dann. Es gelten weiter
`DESIGN.md` («Der rote Faden», «Auflistungen») und `<Seite>` aus
`src/components/rahmen.tsx`. Das Cockpit bleibt das Muster.

## 1. Der eine Ablauf

    Finden  →  Rechnen  →  Projekt  →  Angebot  →  Lead / Anruf
    Parzelle   CALC        Auitekt    Tim legt    Anrufen, Notiz,
    oder Lead                         den Preis   erledigt

Ein Objekt durchläuft diese fünf Schritte. Jede Seite zeigt oben, in
welchem Schritt sie steht, und hat genau einen Hauptknopf zum nächsten
Schritt. Der nächste Schritt übernimmt Adresse, EGRID und Lead-Kennung,
nichts wird neu eingetippt.

### Navigation: fünf Hauptreiter

| Reiter | enthält (als Unterreiter oder Abschnitt) |
|---|---|
| **Cockpit** | Satz des Tages, Weg mit Zahlen «bei dir», Anrufen |
| **Finden** | Karte, 3D-Karte, Parzellen nach Wunsch, Favoriten, Gelegenheiten, Lead-Listen, Baugesuche |
| **Rechnen** | CALC (Liste und Kalkulation), Auitekt als Schritt einer Kalkulation |
| **Leads** | offene Leads, Anrufen, Auswertung (eingeklappt: Google Ads, Webseiten, Quellen) |
| **Mehr** | Auswerten, Zentrale, Protokoll, Teams, Admin, Immo-Kalender, Fonds, Abmelden |

* Am Computer eine Leiste mit Text und Gruppentitel, ab 1280 px offen,
  darunter nur Symbole mit Namen beim Überfahren und bei Tastaturfokus.
* Auf dem Handy unten genau diese fünf Felder. «Mehr» zeigt nur, was
  unten nicht schon steht.
* «Neue Kalkulation» steht einmal, im Kopf von «Rechnen» und als
  Hauptknopf im Cockpit, sonst nirgends.
* Übergänge mit einem Klick:
  * Lead-Ansicht → «Kalkulieren» öffnet `/calc` mit Adresse und Lead-Kennung.
  * Kalkulation → «Auitekt» öffnet die Studie dieser Parzelle.
  * Cockpit «Tim entscheidet» → `/calc?liste=pruefen`. Bei genau einer
    wartenden Kalkulation öffnet der Klick diese direkt.
  * Cockpit «Leads» zählt nur offene Leads und öffnet `?filter=offen`.

## 2. Je Seite

Regel für alle Seiten: oben ein Satz mit Zahl, höchstens drei Kennzahlen,
die zugleich Filter sind. Darunter die Arbeit, Nachweise am Schluss
eingeklappt. Eine Zahl steht genau einmal.

### Cockpit (`Cockpit.tsx`)
* Oben: ein Satz, der auf das verlinkt, was er nennt («3 Preise warten auf
  dich»). Kennzahlen: offene Leads, wartende Preise, Anrufe.
* Darauf folgen der Weg (fünf Schritte, Zahl = Arbeit bei dir) und die Liste «Anrufen».
* Eingeklappt unter «Ideen»: Grösstes Potenzial, Heisse Gelegenheiten.
* Fällt weg: die drei Knöpfe Leads/Neue Kalkulation/Auitekt über dem Weg
  (ausser «Neue Kalkulation») und die Prioritäts-Balken.

### Leads (`Leads.tsx`, `LeadDetail.tsx`, `WerbungTafel.tsx`)
* Oben: «N offene Leads, davon M fällig». Kennzahlen: Fällig, Heiss,
  Leads 30 Tage.
* Liste: je Zeile drei Teile, nämlich Name mit höchstens einem Zustand,
  Adresse mit Objekt und der nächste Schritt. Auf dem Handy nur «Anrufen».
  Steuerung: Reiter «Offen | Erledigt | Alle» und eine Sortierung.
* Lead-Ansicht von oben nach unten: Kurzfassung aus
  `lead-vorbereitung.ts` (wer, Objekt, was er will, Fragen), dann die
  Knöpfe Anrufen, Kalkulieren und PDF, dann die Notiz (speichert von selbst)
  mit «Guter Lead / Kein guter Lead» und «Erledigt» samt Rückgängig.
  Eingeklappt folgen Liegenschaft im Detail, ÖREB, Baugesuche, Fonds und
  Herkunft. Löschen steht ganz unten.
* Eingeklappt «Auswertung»: eine Tafel je Herkunft (Google Ads,
  Webseiten, Quellen zusammengeführt) mit den Spalten Kampagne, gute Leads,
  Kosten, je gutem Lead und Was tun. Besuche, Ergebnis und Kontakt werden
  aufgeklappt. Kosten in ganzen Franken.
* Fällt weg: Besucher und Abschluss als Kennzahl, die Abschnittszahl neben
  dem Titel, die Abzeichen Domain und Quelle in der Liste, Name, Telefon,
  E-Mail und Adresse doppelt in der Ansicht, der Knopf «Seiten öffnen».
  «Facebook-Leads nachtragen» kommt unter «Mehr» im Kopf.

### Rechnen / CALC (`CalcYouLater.tsx`, `calc/Rechnung.tsx`, `calc/Ergebnis.tsx`, `calc/Ablauf.tsx`)
* Liste oben: «Bei dir: N». Die Kennzahlen sind die Phasen 1, 2 und 3
  (getrennt filternd), zugleich die Auswahl. Reiter und Titelzahl fallen
  weg. Die Adresseingabe ist eine Zeile darüber.
* Kalkulation (Entwurf): oben der Satz mit Preis und massgebendem Weg,
  direkt darunter «Für das Angebot» und «Zur Prüfung einreichen». Ist der
  Knopf gesperrt, steht der Grund als Satz daneben. Auf dem Handy ist das
  eine feste Fusszeile.
* Offen: nur der massgebende Weg mit Herleitung, dann Chancen und Risiken.
  Die anderen Wege stehen in einer Zeile («Vermieten 3.1 Mio. · Bestand
  2.4 Mio.») und lassen sich aufklappen. Werte je m² nur aufgeklappt.
* Eingeklappt mit Zusammenfassung in einer Zeile: Nachbarn, Annahmen
  («Standard» oder «2 geändert»), Bestand und Mieten, Zone von Hand,
  Bauordnung (offen nur Erlass, Stand, Bonus), «Warum CHF … je m²».
* Phase 2 (Tim): oben Empfehlung, Gutachten zum Vergleich, Feld und Knopf
  «Preis festlegen». «Rechnung ansehen» ist eingeklappt.

### Auitekt (`architekt/Studie.tsx`, `architekt/Bauprojekt.tsx`)
* Oben: der Satz der gewählten Variante. Kennzahlen: Grundstück, Baufeld,
  zulässige Ziffer. Dann die Variantenreiter, dann der Lageplan und der
  Schnitt.
* Je Variante offen: HNF, Geschosse, Ausnützung genutzt mit Balken.
  Hinter «Wie gezählt»: GF SIA 416, Fläche innerhalb der Aussenwand,
  Volumen, alle Herkunftszeilen.
* Am Schluss genau zwei Aufklapper: «Annahmen» (Volumen und Projekt) und
  «Noch offen» (Prüfen, Offenes, Befunde). Eingeklappt: «Die Grenze, Stück
  um Stück» und der Erklärsatz der Nachbarn.

### Objektansicht (`PropertyDetailDialog.tsx`)
* Oben stehen Adresse und Marge, danach die Knopfreihe Kalkulieren, Auitekt,
  3D, Karte und Anrufen. Maps, Satellit, GIS, Kataster, Grundbuch und
  Tel.search kommen hinter «Weitere Quellen».
* Merkmale in zwei Gruppen, Grundstück und Gebäude, mit je höchstens sechs
  Feldern. HNF und Reserve stehen nur in der Machbarkeit.

### Finden (`Karte.tsx`, `karte3d/Karte3D.tsx`, `ParzellenNachWunsch.tsx`, Gelegenheiten, Lead-Listen)
* Karte auf dem Handy: Filter hinter «Filter · n gesetzt» (Filterleiste
  aus `rahmen.tsx`), Werkzeuge in einem Blatt, keine verdeckt rollenden
  Leisten. Die 3D-Chips brechen um. Schrift mindestens 12 px.
* Parzellen nach Wunsch: Filter auf dem Handy untereinander in voller
  Breite. Eine Kennzahlenleiste für Filter und Favoriten gemeinsam.

### Mehr (Auswerten, Zentrale, Protokoll, Teams, Admin, Anmeldungen)
* Alle mit `<Seite>`. Tabellen auf dem Handy als Liste (Zentrale fehlt
  noch). Auswahlfelder und Knöpfe mindestens `h-11`. In Auswerten steht
  jede Zahl einmal, Tims Tabelle ist eingeklappt.

## 3. Regeln gegen waagrechtes Überlaufen

1. Keine Seite und kein Element ist breiter als sein Behälter. Die Prüfung:
   für jedes Element gilt `scrollWidth <= clientWidth + 1`, ausser in einer
   ausdrücklich erlaubten Liste.
2. Unter `sm` keine Tabelle: dort steht eine Liste mit Titel links und Wert
   rechts. `overflow-x-auto` mit `min-w-[…]` nur ab `lg`.
3. Keine Leiste, die verdeckt waagrecht rollt (`scrollbar-width:none`). Was
   nicht passt, bricht um oder liegt in einem Blatt. Muss sie rollen,
   zeigt ein Verlauf am Rand, dass mehr folgt.
4. Kein `min-w` über 320 px und kein `whitespace-nowrap` an Zahlen oder
   Text, die auf 390 px wachsen können. In Rastern `minmax(0,…)` und
   `min-w-0` an Kindern in Flex.
5. Lange Wörter (Adressen, EGRID, Links) mit `break-words` oder
   `truncate` samt vollem Text im `title`.
6. Tippflächen ab 44 px (`min-h-11`), Eingaben ab 16 px, auch bei Links
   aus Text.

## 4. Reihenfolge des Umbaus

Je Paket ein Push. Vorher Tests und Bau, nachher «Reiter prüfen» lesen und
Bilder auf 390 px und 1440 px, hell und dunkel, mit Anmeldung über das
Arbeitskonto.

| # | Paket | Dateien | Prüfung |
|---|---|---|---|
| 0 | **Messen zuerst**: «Reiter prüfen» misst je Reiter das Überlaufen auf 390 px (Regel 3.1) und Tippflächen unter 44 px, auch mit offener Kalkulation und offener Lead-Ansicht | Ablauf «Reiter prüfen», neues `ueberlauf`-Prüfskript | rot zeigt die Ausgangslage, Liste der Funde in diesem Dokument nachtragen |
| 1 | **Navigation mit fünf Reitern**, Leiste mit Text, «Mehr» ohne Doppel | `src/pages/Index.tsx` | Test `navigation.test.tsx`: genau 5 Hauptreiter, kein Ziel doppelt in «Mehr»; Bild 390 px Leiste unten |
| 2 | **Cockpit**: ein Hauptknopf, Leads zählt offene, gefilterte Ziele, Ideen eingeklappt | `Cockpit.tsx` | Test: Weg-Ziele tragen Filter; Bild 390 px |
| 3 | **Lead-Ansicht und Liste**: Kurzfassung oben, Notiz und Erledigt oben, Rückgängig, Zeile in drei Teilen, Knopf Kalkulieren mit Übergabe | `LeadDetail.tsx`, `Leads.tsx`, `lead-vorbereitung.ts` | Test: Kurzfassung gerendert, Kontakt nicht doppelt; Klicks Anruf→erledigt ≤ 3; Bild 390 px |
| 4 | **Leads-Auswertung** zusammengeführt und eingeklappt, Ads-Tafel ohne `min-w` | `Leads.tsx`, `WerbungTafel.tsx` | Test: Besucher steht einmal; Überlauf 0 bei 390 und 700 px |
| 5 | **CALC Entwurf**: Einreichen oben, Tafeln eingeklappt mit Zusammenfassung, Grund bei gesperrtem Knopf | `calc/Rechnung.tsx` | `calc-ergebnis.test.tsx` erweitern; Bild 390 px offene Kalkulation |
| 6 | **CALC Ergebnis**: nur der massgebende Weg offen, Bauordnung kurz, Preistabelle als Liste auf dem Handy | `calc/Ergebnis.tsx` | Test: nicht massgebende Wege eingeklappt, je m² nur einmal; Überlauf 0 |
| 7 | **CALC Liste und Phase 2**: «Bei dir» zuerst, Phasen als Filter, Tim oben Entscheidung | `CalcYouLater.tsx`, `calc/Ablauf.tsx` | `calc-phase.test.ts` erweitern; Klicks Cockpit→Preis festlegen ≤ 2 |
| 8 | **Auitekt**: Satz oben, Kennzahlen ohne Doppel, «Wie gezählt», zwei Aufklapper am Schluss | `architekt/Studie.tsx`, `architekt/Bauprojekt.tsx` | `volumen.test.ts` unverändert grün; Test: GF steht einmal; Bild 390 px hell und dunkel |
| 9 | **Objektansicht**: Knopfreihe kurz, «Weitere Quellen», Merkmale in Gruppen | `PropertyDetailDialog.tsx` | Test: Auitekt in der Knopfreihe; Bild 390 px |
| 10 | **Karte und 3D**: Filter und Werkzeuge in Blättern, Chips umbrechen | `Karte.tsx`, `karte3d/Karte3D.tsx` | Überlauf 0; Karte → 3D → Zurück ohne Neuladen |
| 11 | **Mehr-Seiten** mit `<Seite>`, Listen auf dem Handy, `h-11` | `AdminSettings.tsx`, `Teams.tsx`, `Protokoll.tsx`, `Zentrale.tsx`, `Anmeldungen.tsx`, `Auswertung.tsx`, `ParzellenNachWunsch.tsx` | Test: jede Seite nutzt `<Seite>`; Überlauf 0 |

Am Ende ist Paket 0 grün: auf keinem Reiter läuft etwas über, und keine Tippfläche
ist unter 44 px. Die Klickzahlen der Hauptaufgaben stehen als Test fest:
Lead bis Kalkulation 1 Klick ohne neue Eingabe, Anruf bis erledigt höchstens
3, Cockpit bis Preis festlegen höchstens 2.

## 5. Ausgangslage nach Paket 0

Gemessen am 18. Dezember mit `tools/ueberlauf.cjs` in «Reiter prüfen»,
lokal gegen die leere Attrappe (`ATTRAPPE=1`, iPhone 13, 390 px). Die
offene Kalkulation misst nur der Lauf mit echten Daten, die offene
Lead-Ansicht nur, wenn ein Lead da ist. Am Computer (1440 px) kein Fund;
Tippflächen und Schrift auf dem iPhone ohne Fund (in der Attrappe).
Zu breite Elemente auf 390 px:

| Reiter | Element zu breit |
|---|---|
| Cockpit | SECTION 16 px |
| Suche | SPAN 42 px |
| Leads | SPAN 16 px |
| CALC | SPAN 55 px, DIV.overflow-x-auto 173 px |
| Zentrale | DIV 16 px |
| Gelegenheiten | DIV.overflow-x-auto 710 px |
| Baugesuche | DIV.overflow-x-auto 47 px |
| Parzellen nach Wunsch | DIV 16 px |
| Auswerten | DIV.overflow-x-auto 1038 px |
| Arrondierung | SPAN 106 px |
| Kalender | DIV.overflow-x-auto 172 px, DIV.flex.overflow-x-auto 354 px |
| 3D-Karte | DIV.flex.max-w-full.overflow-x-auto 100 px |
| Fonds | SECTION 16 px |

14 von 37 Ansichten rot. Der Lauf mit echten Daten trägt die offene
Kalkulation und die Lead-Ansicht nach; sein Ergebnis gilt.
