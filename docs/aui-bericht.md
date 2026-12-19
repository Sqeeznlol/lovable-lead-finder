# Aui-Bericht

> Seit dem 19. Dezember gilt für Druck und Aufbau `docs/aui-marke.md` (zwei
> Fassungen, Aui-Stil auch gedruckt). Die Seitenfolge unten ist der erste Plan;
> die Blätter stehen heute in `src/lib/bericht/fassung.ts`.

Julian, 19. Dezember: «mach einen richtig geilen Aui-Bericht». Je Parzelle
ein Dossier, das Auitekt (Baurecht, Baufeld, Varianten, Bauprojekt) und
CALC YOU LATER (Preis, Kosten, Landwert, Empfehlung) auf einer Folge von
Seiten zusammenführt. Vorbild im Aufbau ist ein Entwicklungsdossier eines
Büros (Titelbild, Kernaussage mit vier Kennzahlen, Rechtsrahmen je Zone,
Setzung, Ausnützungsnachweis, Flächen je Haus, Parkierung, Kosten, Markt,
Preisliste, Wirtschaftlichkeit, Sensitivität, Freigabepunkte, Quellen);
Inhalt und Namen daraus kommen nicht ins Repository. Dazu der Aufbau in 14
Schritten (`architekt-wissen-machbarkeit.md`) und Datenblatt, Grobkosten
und Bauzeitenplan (`architekt-wissen-ablauf.md`).

## Regeln

  * Julians CALC-Formel und Vorgaben bleiben; der Bericht übernimmt nur
    Werte aus `bewerten()` (`src/lib/calc.ts`, Typ `Bewertung`). Was neu
    gerechnet wird (Preisliste, BKP, Bauzeit, Sensitivität), ist als
    Annahme gekennzeichnet und verändert keine CALC-Zahl.
  * Jede Zahl trägt ihre Herkunft: amtlich, berechnet, Annahme
    (`Herkunft` in `architekt/typen.ts`, `herkunft` und `erloesQuelle` in
    `Bewertung`). Annahmen stehen sichtbar auf der Seite, nicht nur im Anhang.
  * Keine Eigentümernamen, in keinem Typ ein Feld dafür.
  * Tim entscheidet den Preis: der Bericht zeigt «Kaufpreisempfehlung», nie
    ein Angebot und nie den Ablauf von CALC (keine Phase im Druck; im Verkauf
    nur «Preise Stand …»).
  * Name «Aui-Bericht» nur in Aurora (Knopf, Titel). Gedruckt: Wortzeichen
    «aui» und «Studie» im Kopf (Aui-Branding auch gedruckt, 19. Dezember),
    Fuss «Studie, ersetzt kein Baugesuch»
    (`HINWEIS` aus `studie.ts`) und Grobkostenschätzung ±25 % (SIA 102).
  * Jede Zahl einmal: steht sie auf der Kernaussage, verweisen spätere
    Seiten auf sie statt sie zu wiederholen (Ausnahme: Tabellen, deren
    Summe sie ist).

## Zugang

  * Knopf «Aui-Bericht» in der Studie (`components/architekt/Studie.tsx`,
    neben Drucken) und in CALC (`components/calc/Ergebnis.tsx`, neben
    «Auitekt»).
  * Seite `?bericht=<EGRID oder E,N>` (gleicher Schlüssel wie `?studie=`);
    aus CALC zusätzlich `&kalkulation=<id>`, damit die gespeicherten
    Eingaben (Hand-Werte, Annahmen, Toplage, Nachbarn) gelten. Ohne
    Kalkulation rechnet der Bericht `bewerten()` mit den Vorgaben und sagt
    oben «ohne gespeicherte Kalkulation, Vorgaben von CALC».
  * Entstehen mit `nachladen()` (`neue-fassung.ts`).

## Seitenfolge (A4 quer, 16 Seiten plus Anhang)

| # | Seite | Inhalt | Quelle im Code | Neu zu rechnen |
|---|-------|--------|----------------|----------------|
| 1 | Titel | Luftbild, Parzelle hervorgehoben, Gemeinde, Parzelle(n), EGRID, Datum, Stand der Kalkulation | `Lage.parzelle`, `Variante.parzellen`, Luftbild wie `deckblattBreite` | – |
| 2 | Kernaussage | Ein Satz «realisierbar mit …», vier Kennzahlen: Wohnungen, HNF, Kaufpreisempfehlung, Landwert je m² | `Bauprojekt.wohnungen.length`, `flaechen.HNF`, `Bewertung.empfehlung`, `neubau.jeM2` | Satz aus Regeln |
| 3 | Standort | Lageplan klein, ÖV, Lärm, Sonne, Gelände, Zugang | `projekt/ort.ts` (`sonnentag`, `besonnung`, `gelaendeEbene`), `Lageplan.tsx` | – |
| 4 | Rechtsrahmen | je Zone: Kürzel, Ziffer, Vollgeschosse, Höhen, Abstände mit Artikel und Seite, Fassung alt/neu, ÖREB-Themen, Bonus | `Baurecht`, `bzo.ts` (`huelle`), `oereb-dienst.ts`, Schwyz `oereb-sz.ts` | – |
| 5 | Verfahren | Regelbau, Arealüberbauung, Gestaltungsplan (ab Arealfläche), bewilligtes Projekt, Baugesuche im Umkreis | `Bewertung.bauordnung`, `bauprojekt.ts`, `baugesuche_umkreis_liste` | – |
| 6 | Setzung | Baufeld mit Abzügen, Häuser, Schnitt A–A | `Variante.baufeld`, `koerper`, `Schnitt.tsx` | – |
| 7 | Varianten | je Variante Satz, Kennzahlen, Unterschied zur Empfehlung; nicht erreichbare als Satz | `volumenstudie()`, `Ergebnis`, `Varianten.tsx` | – |
| 8 | Ausnützungsnachweis | zulässig/erreicht/Bonus, Geschoss für Geschoss, § 255 frei | `Variante.ziffer`, `innen`, `innenFrei`, `Geschoss` | Tabelle je Geschoss |
| 9 | Flächenprogramm je Haus | Wohnungsspiegel (Nr, Geschoss, Zimmer, HNF, Balkon, Ausrichtung), Mix, SIA 416 | `Bauprojekt.wohnungen`, `mix`, `flaechenVon()` | Summen je Haus |
| 10 | Grundrisse | Regelgeschoss, Attika, Sockel je Haus | `Grundriss.tsx`, `planset.ts` | – |
| 11 | Ansichten und Axonometrie | Fassaden, Wandaufbau, Aussenwand-Wahl mit Unterhalt | `ansicht.ts`, `axonometrie()`, `Fassadenschnitt.tsx`, `wand.ts` | – |
| 12 | Parkierung und Kubatur | Plätze nötig/gebaut, Rampe, Keller; Kubatur über und unter Boden | `Tiefgarage` (`garage.ts`), `Variante` Volumen, `Neubau.kubatur` | UG-Volumen |
| 13 | Kosten | Grobkosten ±25 % nach BKP 1–5 aus CALC-Baukosten, Zuschläge (Hang, Zürich, klein), Abbruch | `Neubau.baukosten`, `kosten` (`Kosten`), `abbruch` | BKP-Aufteilung |
| 14 | Markt | Verkaufspreis je m² mit Herkunft, Quartier, Reihe der Jahre, Mieten, Käufe | `erloesQuelle`, `preise-reihen.json`, `landMarkt`, `kaeufe` | – |
| 15 | Preisliste je Wohnung | je Wohnung HNF × Preis je m² × Geschossfaktor, Summe = CALC-Erlös | `Neubau.erloes`, `Wohnung` | Geschossfaktor (Annahme) |
| 16 | Wirtschaftlichkeit | Erlös − Baukosten − Gewinn = Landwert; Anlegerweg; Bestand; welcher Weg bestimmt; Empfehlung; Sensitivität | `Bewertung.massgebend`, `neubau`, `neubauMiete`, `bestand`, `empfehlung` | Sensitivitätstafel |
| 17 | Architektur und Befunde | Befunde der Jury rot/grau, Offenes, Chancen und Risiken | `Bauprojekt.befunde`, `offen`, `Bewertung.chancen`, `risiken` | – |
| 18 | Termine | Bauzeitenplan als Balken, Vorlauf, Bewilligung, Bau | – | neu (siehe unten) |
| 19 | Freigabepunkte | was Tim entscheidet (Preis), was zu prüfen ist (Grundbuch, Baugrund, Dienstbarkeiten, Nachbarn), nächste Schritte | `phase()`, Prüflisten aus `architekt-wissen-ablauf.md` | – |
| 20 | Quellen | jede Quelle mit Datum: Vermessung, Zonenplan, BZO-Dokument, ÖREB, Register, Preise, Annahmen gesammelt | `herkunft` aller Teile, `Quelle` aus `projekt/typen.ts` | Sammlung |

## Was neu gerechnet wird (`src/lib/bericht/`)

  * **Preisliste je Wohnung** (`preisliste.ts`): Basis CALC-Preis je m²
    (`erloes ÷ hnf`). Geschossfaktor als Annahme: Parterre mit Garten
    −3 %, Regelgeschosse +1 % je Geschoss, Attika +10 %; danach so
    normiert, dass die Summe genau `Neubau.erloes` ist (CALC bleibt
    massgebend). Gerundet auf 5'000. Zeile: Nr, Haus, Geschoss, Zimmer,
    HNF, Aussenraum, Preis, Preis je m².
  * **Grobkosten nach BKP** (`bkp.ts`): `Neubau.baukosten` aufgeteilt nach
    Richtanteilen (Annahme, Quelle nennen): BKP 1 Vorbereitung inkl.
    Abbruch (`abbruch` separat), BKP 2 Gebäude, BKP 4 Umgebung, BKP 5
    Nebenkosten, Tiefgarage als Anteil nach Plätzen. Summe = CALC-Zahl,
    Band ±25 %. Zuschläge aus `Kosten` als eigene Zeilen.
  * **Bauzeitenplan** (`bauzeit.ts`): aus Wohnungen und Geschossen:
    Vorlauf ≈ 12 Monate, Planung/Bewilligung ≈ 6, Bau 52 Wochen für ein
    Haus, ab 40–50 Wohnungen mindestens 24 Monate, Rohbau ≈ 1–1.5 Wochen
    je Geschoss, Meilenstein «Gebäude dicht». Werte aus
    `architekt-wissen-ablauf.md` (Bauzeitenplan 1–10), als Annahme.
  * **Sensitivität** (`sensitivitaet.ts`): Landwert für Fläche (−10/0/+10 %)
    × Preis je m² (−10/0/+10 %), Baukosten fest; dazu Baukosten ±10 %. Ruft
    dieselbe Rechnung wie CALC (`bewerten()` mit geänderten Hand-Werten),
    nie eine Kopie der Formel. Neun Felder, Mitte = CALC.
  * **Ausnützung je Geschoss** (`nachweis.ts`): aus `Variante.koerper` und
    `Geschoss`, Summe muss `ziffer.erreicht` sein (Test).
  * **Kernsatz** (`kernsatz.ts`): Regeln, kein Sprachmodell: begrenzt durch
    Ziffer oder Baufeld, massgebender Weg, Befunde rot ja/nein.

## Darstellung

  * Nach `DESIGN.md` und design-wie-apple: weiss, eine Schrift, grosse
    Zahl mit kleiner Beschriftung, keine Kästchen um Kennzahlen, Tabellen
    mit Haarlinien, Annahmen in Grau mit «Annahme», amtliche Werte ohne
    Markierung, berechnete mit «berechnet» im Fuss der Tafel.
  * Druck: `@page { size: A4 landscape; margin: 12mm }`, je Seite ein
    `<section>` mit `break-after: page`, Kopfzeile «aui Studie ·
    Gemeinde · Parzelle · Datum», Fuss mit Seitenzahl und `HINWEIS`.
    Zeichnungen als SVG mit Massstab (aus `plankopf.ts`).
  * Bildschirm: dieselben Seiten untereinander; auf 390 px Tabellen als
    Listen (Preisliste je Wohnung als Zeilen mit Nr links, Preis rechts),
    Zeichnungen auf Breite, Tippflächen ab 44 px. Hell und dunkel über die
    Farbmarken; Druck immer hell.
  * Oben (nur Bildschirm) ein Satz mit Zahl und genau ein Hauptknopf:
    «Drucken / PDF».

## Prüffälle und Tests

  * Lachen SZ, Parzelle 151 (CH667853931522): Schwyzer Recht, Varianten
    `villen` und `verdichtet`. `schwyz.ts` und `volumen.ts` werden in
    einem anderen Lauf berichtigt: der Bericht liest nur ihre Ergebnisse.
  * Lindengartenstrasse 6, Kloten: Grundriss über Eck, Bauordnung gelesen.
  * Neubrunnenstrasse 15: Tims 2'100 m² gegen Studie und Formel.
  * `bericht.test.ts`: Preisliste summiert genau den CALC-Erlös; BKP summiert
    genau die CALC-Baukosten; Mitte der Sensitivität = `Bewertung.wert`;
    kein Feld mit Namen von Eigentümern; gedruckter Text enthält nie
    «Aui-Bericht» und nie «Angebot»; jede Zahl der Kernaussage hat Herkunft.
  * «Reiter prüfen»: Bericht an der Klotener Parzelle auf beiden Geräten,
    kein Überlaufen auf 390 px.

## Fehlt noch

  * Freiflächen- und Spielplatznachweis nur als Satz (`aussen.ts`).
  * Energie (Nachweis, Heizung) hat keine Quelle im Code: «nicht geprüft».
  * Dienstbarkeiten und Baugrund: nur Grundbuch und Geologe, als
    Freigabepunkt.

## Nach der Jury vom 19. Dezember (Vergleich mit OBERSEE Rev. 02)

  * Wirtschaftlichkeit: alle Kennzahlen und der Wasserfall aus dem Weg, der
    den Preis bestimmt (`weg`), auch die Grobkosten nach BKP; der andere Weg
    als Satz («Verkaufen ergäbe keinen Landwert …»). Test: Rechnung geht auf,
    Landwert gleich Wert aus CALC, gleiches Vorzeichen in Balken und Zahl.
  * Ohne gespeicherte Kalkulation: «Entwurf» auf jedem Blatt statt rotem Satz.
  * Verkauf: kein Ablauf, Preise je Wohnung auf CHF 10'000 gerundet,
    Parkplätze nur wenn gelöst, Typenblätter der zwei grössten Typen ohne
    «Aussenraum –», Schlussblatt mit Bild und Kontakt, Materialtafel mit
    grossen Musterflächen.
  * Bilder: Titel, Kernaussage, Projekt und Schluss aus der Visualisierung
    (garten, vogel, abend); ohne WebGL Axonometrie und Luftbild.
  * Kennzahlen ohne «CHF» in der Zahl (Einheit im Etikett, eine Zeile),
    Fussnoten je Zeile mit eigener Ziffernspalte, Schriften als feste Schnitte
    (TrueType im PDF), Nachweise als eigene Fassung, Projektname als Feld.
  * Offen: Richtwerte der Abklärungen (Julian bestätigt), Beschriftungen in
    Plänen mit Kontur kommen weiter als «Type 3» ins PDF.
