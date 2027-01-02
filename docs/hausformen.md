# Hausformen: Häuser mit einer Form statt Blöcke (Bauplan)

Stand 1. Januar 2027, Zweig `auitekt-formen`, Ausgangslage daaf821. Julian: «warum sehen alle Häuser immer genau gleich langweilig aus wie ein
Block», «die Form anpassen an Land, BZO, Nachbarn, Hang». Der frühere Bau (`fluegelhaus.ts`) ist verloren. Seine Lehre: das erste Haus darf nie
warten, die Rechenzeit ist gedeckelt, Strasse auf eigenem Land ist befahrbar, Parkplätze gehören in die Auswahl.

`p-` sind Prüffälle aus dem Repository, `l-` und `s-` zufällig gezogene Parzellen ausserhalb. HNF = Hauptnutzfläche.
## 1. Entscheid

**Ein Haus mit Form ist eine Figur aus mehreren `Baukoerper`, jeder ein Rechteck. Kein `Baukoerper` wird ein Vieleck.** Zwei Arten:

| Art (`FormArt`) | Was | Treppenhäuser |
|---|---|---|
| `versatz` | zwei Häuser Stirn an Stirn, verschieden lang und tief, quer um 1.5 bis 4 m versetzt | je eines |
| `fluegel` | Haupthaus («Wirt») mit Treppenhaus an der Fuge, daran ein Flügel («Gast») ohne Treppenhaus; seine Wohnungstür geht durch die Fuge auf das Podest | eines für beide |

Sie laufen nach der heutigen Suche, in einem eigenen Programmteil, mit gezähltem Vorrat. Sie ersetzen die Empfehlung nur nach der Regel in
Abschnitt 4, mit einem Satz.

### Widersprüche zwischen den drei Entwürfen, am Code und an den Lagen nachgesehen

Dafür sind beide Versuche in einer Kopie zusammengelegt und an 59 der 60 Lagen mit Haus gerechnet (ohne `p-lachen`: kleine Häuser je Baute).

| Frage | Ergebnis |
|---|---|
| Vieleck oder Figur? | Figur. `fugenVon`, `gruppenVon`, `dachmodell`, Schnitte, .glb und `recht-geometrie.ts` lesen sie schon; am Flügel fehlen nur die Stellen in Schritt B. `Baukoerper.fluegel` setzt niemand, drei Stellen lesen es: kommt weg |
| Bringt der Flügel an der Lindengartenstrasse etwas (409 gegen 396, 412 gegen 413)? | Ja, auf der Lage der Seite mit Satteldach: 432 gegen 423 m², freigegeben |
| Zwei Treppenhäuser oder eines? | Beide Arten. `versatz` gewinnt meist auf grossen, `fluegel` auf mittleren Parzellen; die Lindengartenstrasse geht nur mit `fluegel` |
| Hang: unmöglich? | Nein. Abgelehnt wurden ungekürzte Körper. Schritt um Schritt gekürzt, bis Traufe und Keller halten, bleiben Kandidaten (`l-horgen-3` 380 gegen 359 m²) |
| Nur ein Haus je Parzelle? | Nein. Von mehreren Häusern lässt sich eines durch eine Form ersetzen (`l-maur-4` 827 gegen 682 m²) |
| Falsche Absage im Raster? | Ja. `raster()` in `figuren.ts` zählt Zellen nach ihrer Mitte, `mitFeld` prüft je Stufe nur den besten Fund genau und verwirft ihn. Die neue Suche zählt nur ganze Zellen; die alte bleibt, wie sie ist |
| Doppelhaus als Siedlung bewertet? | Ja. `bewerten()` nimmt `ks.length > 1` als Anlage (15 m breiter Park). Für Formen zählen Gebäude; fürs heutige Doppelhaus entscheidet Julian (Abschnitt 8) |

### Was der Versuch zeigt

- **16 von 60 Lagen** haben eine Form, die freigegeben ist, keine harte Regel verletzt und die Regel aus Abschnitt 4 hält: 14'068 statt 12'921 m² (+8.9 %).
  **12 davon sind auch sichtbar gegliedert** (Abschnitt 2): 10'852 statt 9'818 m² (+10.5 %).
- Mit Deckel (8 Pläne, 3 Freigaben) fand er 11. **Die Reihenfolge entscheidet**, darum der Probeplan in Schritt A3.
- Rechenzeit mit Deckel: 899 s zusätzlich gegen 1'301 s heute, also 1.7-mal so lang. Davon 292 s Suche, bis 32 s an einer Lage: zu viel, siehe A1. Ein ganzer Plan
  kostet im Mittel 1.8 s, eine Freigabe 0.6 s, ein Probeplan eines Geschosses 0.17 s.
- **Ehrlich zur Lindengartenstrasse:** der Versatz von 3.0 m liegt an der Gartenseite. An der Strasse steht das Haus in einer Flucht, weil das
  Baufeld dort ein Keil ist; mit Rücksprung an der Strasse geht kein Grundriss auf. Darum gehört Schritt B7 (Flügel in eigenem Kleid) zu Etappe 1.

## 2. Wann ein Haus «sichtbar kein Block» ist

Gemessen am Umriss der zusammengebauten Häuser, in `formen.ts` als `gliederung(rs: Rechteck[]): { strasse: number; garten: number; fuellt: number; ok: boolean }`:
ein Versatz von mindestens 1.5 m an beiden Längsseiten oder 2.5 m an einer, **und** das Haus füllt sein kleinstes umschliessendes Rechteck zu höchstens 90 %.
Annahme, keine Norm. Was darunter liegt, wird nicht gesucht. Ob es gut aussieht, entscheidet am Schluss trotzdem das Auge.

## 3. Etappe 1: Versetztes Haus und Flügel um ein Treppenhaus

**Bringt:** Lindengartenstrasse 6 und mindestens 20 der 60 Lagen mit Haus mit einer Form nach Abschnitt 2. Belegt sind 12: `p-` Lindengartenstrasse, Neubrunnenstrasse,
Kehlhofstrasse, Gschwaderstrasse; `l-buelach-1`, `-2`, `l-horgen-3`, `-5`, `l-maur-4`, `-5`, `-8`, `l-uster-1`. Sieben weitere haben eine gegliederte Form mit mehr
HNF, und es fehlt je eine Sache. Diese Liste wird abgearbeitet; der Rest kommt aus dem Nachstellen (A6) an den Lagen in Abschnitt 6:

| Lage | heute → Form, m² | was fehlt |
|---|---|---|
| `l-maur-6` | 489 → 503 | «Loch in der Fassade» im 3D-Modell an der Fuge (B5) |
| `s-uster-1` | 856 → 930 | zwei Wohnungen ohne Aussenraum (B8) |
| `p-winterthur-strittackerstrasse-29` | 796 → 823 | eine Wohnung ohne Aussenraum mehr als heute (B8) |
| `l-uster-6` | 915 → 934 | eine Wohnung mit 163 m²: teilen (B8); 9 von 9 Plätzen statt 1 von 9 |
| `l-kloten-3` | 295 → 359 | 4 von 5 Plätzen, nach Abschnitt 4 zulässig; die Freigabe ist dort noch nicht gerechnet |
| `l-kloten-5` | 1'382 → 1'435 | Decke der Tiefgarage 0.07 m über dem Boden (B, `garage.ts`) |
| `l-zuerich-7` | 843 → 906 | 6 von 11 Plätzen statt 9 von 11 |

Das sind 19; **der Rest auf 20 ist nicht belegt**. Ein Drittel aller 77 Lagen (26) ist erst mit Etappe 2 in Reichweite: 17 Lagen haben heute gar kein Haus.
Unter 20 gilt Etappe 1 nicht als fertig. Ohne B (nur `versatz`) kämen 9 der 12 belegten; das ist ein Notausgang, nicht die Etappe.

**Schritt 0 macht einer allein und committet ihn**, dann arbeiten A und B nebeneinander, C zusammen. Jede Datei gehört genau einem: A hat `formen.ts`, `figuren.ts`,
`volumen.ts`, `studie.ts`, `bewertung.ts`, `projekt/szenarien.ts`, `projekt/stand.ts`, `projekt/formen-wahl.ts`, `plan.ts`, `rechnen.ts`, `gezeigt.ts`; B hat alles Übrige unter
`projekt/`, `freigabe.ts`, `modellpruefung.ts`, die Zeichnungen, die Texte und den Bericht.

### Schritt 0: gemeinsame Typen (kein Verhalten)

`src/lib/architekt/typen.ts`: `Baukoerper.fluegel` streichen, samt Lesern in `rechtspruefung.ts:146`, `baumasse.ts:59`, `gelaende-neu.ts:56`. Dazu:

```ts
export type Erschliessung = { rolle: 'wirt' } | { rolle: 'gast'; wirt: Punkt /* Mitte des Wirts */ };
Baukoerper.erschliessung?: Erschliessung;
Variante.formen?: FormFigur[]; Variante.formenNicht?: { art: FormArt; grund: string }[];
export type FormFigur = NonNullable<Variante['figuren']>[number] & { art: FormArt; rechtecke: Rechteck[] };
```

`projekt/typen.ts`: `Grundriss.vomPodest?: { seite: 'anfang' | 'ende'; bei: number; wand: [number, number] }`. `figuren.ts`: `FigurArt` um `FormArt = 'versatz' | 'fluegel'` erweitern; `FIGUR_NAME`: «Versetztes Haus», «Haus mit Flügel».
Die Seite der Fuge wird nie gespeichert, sondern mit `fugenVon` gerechnet (dreht das Haus, stimmt sie weiter).
**Fertig:** `tools/studie-summen.ts --vergleich` über alle Prüffälle: «gleich». Dasselbe gilt nach jedem Schritt bis C1.

**Gebaut am 1. Januar 2027**, dazu zwei Orte, damit niemand eine fremde Datei anfassen muss: `formen.ts` trägt schon die Typen `FormSuche`, `FormKandidat` und `Gliederung` (A füllt den
Rest; `rechtecke` ist eine Liste ohne feste Länge, bei `fluegel` der Wirt zuerst), und das Kleid je Haus steht als `Hausgestalt.kleid?: Kleid` in `sprache.ts`, sein Typ in `kleid.ts`
(gehört G: weitere Angaben wie Farbe und Sockel kommen dort dazu). Kein Programmteil liest die neuen Felder.

### A: Suche, Körper, Wahl, Stufe

**A1 `src/lib/architekt/formen.ts` (neu)**, Test `formen.test.ts`. Aus `figuren.ts` nur `drin`, `rechteck`, `genauDrin` und `Raster` exportieren.

```ts
export const FORM_ANNAHMEN = { versatzVon: 1.5, versatzBis: 4, beruehrung: 4, teilMin: 9, tiefen: [9, 10, 11, 12, 13, 14, 15],
  gastTiefen: [7.5, 8.5, 9.5, 10.5, 11.5, 12.5, 13.5, 15], gastMin: 7, gastBis: 15, laengen: [14, 16, 18, 20, 23, 26, 30, 35, 40, 48, 60], quelle: string };
export const FORM_GRENZEN = { felder: 40, zellen: 8e6, kandidaten: 30, kuerzen: 40, proben: 30, plaene: 8, freigaben: 5 };
export interface FormSuche extends FigurSuche { vorn: 1 | -1; kernBreiten: number[] }
export interface FormKandidat { art: FormArt; rechtecke: Rechteck[]; kern: number; wert: number; gliederung: Gliederung }
export function formenSuchen(o: FormSuche): { kandidaten: FormKandidat[]; felder: number; zellen: number; abgebrochen: boolean };
```

- Zelle 0.25 m, gültig nur ganz im Feld. Läufe je Tiefe einmal; die Fuge wird nur an den Knicken geprüft, nicht an jeder Zelle.
- Das Feld gilt für die ganze Länge und Tiefe der Figur (Mehrlängenzuschlag). An `l-buelach-6` verlangte die Messung trotzdem 10.00 m und die Form
  hielt 5.4 bis 9.5 m: Ursache zuerst suchen. Test: jede Form hält `rechtMessen` für Grenz- und Gebäudeabstand.
- Richtung des heutigen Hauses und quer dazu. Je (Art, Richtung, Tiefen, Seite) nur der beste; die Gruppen wechseln sich in der Liste ab.
- Grenzen zählen Felder und Zellen, nie Zeit. **Fertig:** höchstens 3 s je Lage auch an `l-staefa-4` und `l-horgen-5` (Versuch: 29 s), zweimal gleich.

**A2 `volumen.ts`, `studie.ts`:** `StudieWahl.formen?: true` und `VolumenWahl.formen?: true`. Nur damit läuft nach den Figuren ein Zweig, der
`formenSuchen` ruft und `Variante.formen` füllt; ohne ihn keine Zeile anders. Nur `realistisch`, nicht `jeBaute`, nicht `planKoerper`, nicht bezeichnet.

- `bauen(..., { einBoden: true })` für `fluegel`: ein Erdgeschossboden für beide (`boeden` mit den Ecken beider Teile). `versatz` behält `versatzAmHang`.
- Über der Ziffer: von der Fuge weg kürzen (`kuerzen`, 0.25 m). Am Hang: höchstens 40 Schritte zu 0.5 m, je Schritt die Seite, die am meisten hilft,
  bis Traufe samt Kniestock (`HANG.ueberFassade`) und Keller halten. Massstab ist die Regel, nie die Überschreitung des heutigen Hauses.
- Felder mit der Höhe samt Kniestock (+0.75 m unter dem Schrägdach), sonst fehlt über 12 m der Abstand nach § 270 Abs. 2 PBG.
- Mehrere Häuser: je eines der zwei grössten ersetzen; die übrigen bleiben, ihr Abstand geht vom Feld ab. Die Rechnung dafür aus `setzen()` herauslösen.

**A3 `projekt/formen-wahl.ts` (neu)**, Test `formen-wahl.test.ts` mit einem Gegenfall je Bedingung.

```ts
export interface Massstab { hnf: number; offenePlaetze: number; ohneAussenraum: number; unterMindestwert: number; groessteWohnung: number; wahl: string }
export function probeplan(v: Variante, f: FormFigur, recht, o): number;      // HNF eines Regelgeschosses × Geschosse; 0: kein Plan
export function formenPruefen(v: Variante, recht, m: Massstab): { szenario: Szenario | null; nicht: NichtErreicht[]; gezaehlt: { proben: number; plaene: number; freigaben: number } };
export function formErsetzt(s: Szenario, m: Massstab): { ja: boolean; warum: string | null };
export function mitForm(e: SzenarienErgebnis, f: ReturnType<typeof formenPruefen>, m: Massstab): SzenarienErgebnis;
```

- Ablauf: Probeplan für alle Kandidaten (ohne Gelände, Wege, Parkierung), die 8 besten ganz planen, nach HNF ordnen, Regel, dann Freigabe; die erste freie gilt.
- Im Versuch standen die besten ganzen Häuser im Probeplan auf Rang 1, 4, 6 und 8 von 21 bis 29; zwei gute fielen heraus, weil er nur das 1. Obergeschoss
  rechnete. Der richtige muss Wirt und Gast zusammen und das Dachgeschoss als Zuschlag kennen.
- Eine Aussenwand (die des heutigen Hauses), die anderen zwei erst nach dem Sieg. Was in `szenarien()` ein `Szenario` baut, wird herausgezogen (Ergebnis unverändert) und hier benutzt.

**A4 `bewertung.ts`:** `gebaeudeZahl(ks: Baukoerper[]): number`, `bewerten(v, { alsGebaeude?: boolean } = {})`; `varianteZu` setzt es nur für `FormArt`. Kein Mindestwert sinkt.

**A5 `plan.ts`, `rechnen.ts`, `gezeigt.ts`:** `Auftrag.formen?: Massstab`, `formenRechnen(a: Auftrag): FormErgebnis`; `Ergebnis.fehlt` bekommt `'formen'`.
- Der Programmteil «formen» startet erst, wenn `gezeigt === 'varianten'`. Der Massstab kommt von `empfohleneVariante` über alle Varianten, auch «Maximal».
- `empfehlungSteht` gilt auch bei `'formen'`. Das fertige Ergebnis (`FERTIG`, PDF, Planset, Bericht) wartet auf die Formen.
- Fällt der Programmteil aus, steht das heutige Ergebnis da, ohne Fehlersatz. Kein zweiter Versuch.
- Satz beim Wechsel: «Neu empfohlen: Haus mit Flügel, 432 statt 423 m² Hauptnutzfläche.» Wer selbst gewählt hat, behält sein Haus und bekommt den Knopf.

**A6 Nachstellen (`formen-wahl.ts`):** scheitert eine Form mit genug HNF an einem einzigen Punkt, höchstens zwei Versuche, im Vorrat der 8 Pläne gezählt: niedrigere Geschosse bis
2.93 m, Wohnseite und Treppenhaus vertauscht, Mix mit grösseren Wohnungen, wo Parkplätze fehlen.

**A ist gebaut (1. Januar 2027).** Abweichungen vom Plan oben, jede gemessen:

- **Abstand vor der Fassade (A1):** das Baufeld misst jede Grenze nur gegen die Fassade, der sie am meisten zugewandt ist. Vor einer langen Fassade fehlten so an einer schrägen Grenze bis 4.5 m
  (das war die Ursache an `l-buelach-6`). Die Suche sperrt dazu den Streifen rechtwinklig vor jeder Fassade, und wo ein Zuschlag erst ab einer Höhe gilt (Bülach, 10.5 m), sucht sie mit beiden Höhen.
- **Am Hang (A2):** zuerst niedrigere Geschosse (bis 2.93 m, unter dem Flachdach 2.70 m), dann kürzer. Hat der Kniestock nur mit mehr als einem Zehntel weniger Fläche Platz, bleibt das Dach niedriger.
- **Fuge rücken (A3):** ein Viertelmeter an der Fuge ist an der Lindengartenstrasse 422 oder 443 m². Bei den drei besten rückt sie um bis zu einem Meter, gemessen mit der Probe (`formMitMassen`).
- **Vorrat (A3, A6):** höchstens 14 Pläne, aber nur, solange alle zusammen unter 96 Geschossen bleiben (ein Geschoss von 30 m zählt wie zwei von 15); dazu höchstens 5 nachgestellte (40 Geschosse) und
  8 Freigaben. Nachgestellt heisst: Boden höher oder tiefer, Treppenhaus auf der anderen Seite, grössere Wohnungen bei zu wenig Parkplätzen. Scheitern fünf Formen einer Art an derselben Regel (am stufenlosen Zugang drei), hört diese Art auf. Wie viel vom Probeplan im ganzen Haus bleibt, lernt die Wahl je Art
  aus den Plänen derselben Parzelle. Woran eine Form am Gelände scheitert, das stellt ihre fast gleichen Nachbarn hinten an.
- **Massstab (A5):** bringt «Maximal» mehr als die Empfehlung und hält es, zählt seine Fläche.
- **Schranke für verlaufene Schnitte (`vite.config.ts`):** `polygon-clipping` verläuft sich an fast deckungsgleichen Kanten und gab erst nach zehn Sekunden auf, bis acht Mal in einem Plan. Jetzt nach zwei Zehnteln;
  das Ergebnis ist dasselbe, weil danach ohnehin gröber gerundet wird. Die Messprogramme brauchen dafür `POLYGON_CLIPPING_MAX_SWEEPLINE_SEGMENTS=20000`.
- **Gemessen an allen 77 Lagen (1. Januar, mit B und G; Endstand unter C):** 58 empfohlen und freigegeben, 20 mit Form (11 versetzt, 9 mit Flügel), 38'270 statt 36'423 m², keine Lage mit weniger Fläche, bis alles steht im Median 12.6 s,
  Prozessorzeit 2'492 s. Verfehlt: höchstens 30 s zusätzlich je Lage; an zehn Lagen sind es 31 bis 54 s (grosse Häuser, vier davon ohne Form am Ende).
- **Gleich gross (A3):** bis 1 % weniger Fläche gewinnt zuerst, was man von der Strasse aus gegliedert sieht, dann die Sonne am Wohnen, dann Teile in der Grösse der Nachbarhäuser.

### B: Der Flügel ohne Treppenhaus (`fluegel`) in Plan, Zeichnung und Prüfung

Gebaut und geprüft an festen Körpern (Lindengartenstrasse 10.5 × 11.5 und 7.25 × 8.5 m), ohne auf A zu warten. Test `fluegel.test.ts`.
- **B1 `projekt/gast.ts` (neu):** `podestFuer(gast, alle, wand): { vorplatz: [number, number]; s: 1 | -1 } | null`, `treppenVon(haeuser: Haus[]): Haus[][]`
  (Häuser an einer Treppe), `wohnungenJeTreppe(haeuser, h): number`.
- **B2 `projekt/index.ts`, `belegung.ts`:** Zeilen 161, 195 bis 205, 279, 315, 604 bis 609, 715 bis 805, 1163 bis 1183. Wirt: Treppenhaus an der Fuge. Gast: `kerne: 0`,
  eine Wohnung, Muster der Reihe nach `korridor`, `ohne`, `laerm`, `einbuendig`, es gilt das mit dem höchsten `nutzen`. Die Tür durch die Fuge zeichnen beide
  auf den Zentimeter gleich, auch im Keller. Lift, 900 m² und Zugänglichkeit zählen je Treppe. Scheitert ein Teil, scheitert die Form.
  Ab neun Wohnungen an der Treppe fährt der Lift ins Dachgeschoss (`mehrAls8`), oder der Gast bekommt dort keine Wohnung.
- **B3 `projekt/begehbar.ts` (65, 134, 225):** beim Gast Start am Podest statt an der Haustür, und nur, wenn der Wirt dort dieselbe Tür zeichnet.
- **B4 `projekt/schnitt-b.ts` (117, 175, 196), `freigabe.ts:265`:** B–B gibt es je Treppe, nicht je Haus; jede Treppe muss ihn haben. A–A bleibt je Haus.
- **B5 `modellpruefung.ts:156`:** Strahlen, deren Anfang im Nachbarflügel liegt, zählen nicht. Dafür ein neuer Strahl durch jede Fugentür, der offen sein muss.
- **B6 `projekt/dach.ts`, `dachgeschoss.ts`, `dachplan.ts`:** verschieden tiefe Dächer Stirn an Stirn: kein Vorstand an der Fuge, kein Giebelfenster und keine
  Lukarne, wo das andere Dach davorliegt. Der Planer fragt das, bevor er Räume setzt. (Im Versuch sperrte die Freigabe diese Häuser richtig.)
- **B7 Der Flügel zeigt sich:** `Gestalt.kleid?: WandArt` je Haus, nur Oberfläche: der kleinere Teil in Holz, wenn das Haus verputzt ist, sonst verputzt.
  Dicke und U-Wert bleiben die des Projekts; ein Satz nennt es als Annahme. Gelesen von `AnsichtBild`, `Axonometrie` (`Varianten.tsx`), `gltf.ts` und Planset.
  `blickWahl` zählt den sichtbaren Versatz mit (5 Punkte je Meter), damit die Axonometrie die gegliederte Seite zeigt.
- **B8 Wohnungen neben der Fuge (`aussenplatz.ts`, `teilen.ts`):** die Wohnung ohne Aussenraum bekommt Balkon oder Loggia an der freien Fassade; was im Flügelhaus über 150 m² liegt, wird
  geteilt. Nur bei einer `FormArt`, sonst ändern sich heutige Häuser.
- **B9 Namen:** «Flügel A, Flügel B» statt «Haus A» (`index.ts:140`), dazu `gebaeudeText(koerper)` für `Studie.tsx` (418, 444, 627 bis 630), `Schnitt.tsx` (563, 589),
  `Seiten.tsx` (261, 262, 442, 476), `bericht/index.ts:170`, `zusammenfassung.ts` (144, 205), `wohnanteil.ts:49`. Bei einer Form nie «rechteckige Häuser».

**Gebaut (1. Januar 2027), Schritte B1 bis B6, B8, B9 und die Tiefgarage:** `projekt/gast.ts` (wer an welcher Treppe hängt, wo die Tür durch die Fuge sitzt), `projekt/namen.ts`
(wie ein gegliedertes Haus heisst), der Rest in den genannten Dateien. Was dabei anders wurde als geplant:
- Der Flügel wird zuerst geplant, dann das Haupthaus: die Lage seiner Wohnungstür bestimmt die Öffnung. Beide lesen dieselbe Zahl.
- Fährt der Lift nicht bis unter das Dach (neun Wohnungen und mehr), rechnet der Planer drei Fälle und nimmt den mit der meisten Fläche: Lift ins Dachgeschoss, Flügel ohne
  Dachwohnung, oder kein oberstes Geschoss.
- Stirn an Stirn gebaute Dächer verschiedener Tiefe behalten je ihren First und ihren ganzen Giebel. An der Fuge steht keines vor.
- An einer versetzten Stirn ist nur das Stück angebaut, vor dem das andere Haus steht. Nennt die Bauordnung keinen Dacheinschnitt (Uster, Winterthur) und ist die eine Stirn zu,
  liegt die Loggia der Dachwohnung im Giebel am Treppenhaus. Geht auch das nicht, bleibt sie ohne Aussenraum, und die Regel zählt sie.
- Eine Wohnung über 150 m² bekommt ein Reduit, geteilt wird sie nur, wo vor dem Treppenhaus eine Kleinwohnung Platz hat. Ein Haupthaus soll darum neben dem Treppenhaus
  höchstens rund 11 m lang sein (bei 15 m Tiefe).
- Der Flügel hat im Planset kein Blatt B–B: sein Treppenhaus ist das des Haupthauses.
- Tiefgarage: steht ein Haus tiefer als das erste, liegt das Gelände neben ihm nachher tiefer, als die Decke der Garage rechnete (0.07 bis 0.28 m zu hoch). Die Sohle rechnet jetzt
  mit dem Gelände, wie es gezeichnet wird, und die Rampe endet auf ihr. Dieselbe Abweichung fällt damit an den Villen in Lachen weg (0.19 m); sie bleiben wegen zu grosser Wohnräume gesperrt.
- Je Messung ein Gegenfall in `fluegel.test.ts`; die Tiefgarage in `aussenraum.test.ts`.

### C: Zusammen

- **C1** A und B verbinden; `freigabe.test.ts`, `schnitt-bauteile.test.tsx`, `hoehen.test.tsx`, `modell-bauteile.test.ts`, `aussenraum.test.ts` rechnen je ein `versatz` und ein `fluegel` mit.
  Je neuer Messung ein Gegenfall: Fugentür zugemauert, 10 cm daneben, Gast ohne Weg, Treppe ohne Schnitt.
- **C2** Messen an allen 77 Lagen gegen `live.jsonl`; `rechnen-stufen.test.ts` und `studie-stufen.test.tsx` um die Stufe «formen» erweitern.
- **C3** Jedes gewonnene Haus ansehen (Lageplan, vier Ansichten, Axonometrie, Grundriss; hell, dunkel, 390 px), je eines als Planset und Bericht gedruckt.
- **C4** Unabhängiger Leser mit 30 frischen Parzellen und eigener Messung.

**C1 bis C3 sind gemacht (1. Januar 2027).** Was erreicht ist, an allen 77 Lagen gegen daaf821:

| | Ziel Etappe 1 | erreicht |
|---|---:|---:|
| empfohlen und freigegeben | ≥ 58 | 58 |
| davon mit Form nach Abschnitt 2 | ≥ 20 | 21 (11 versetzt, 10 mit Flügel) |
| HNF der Empfehlungen, m² | ≥ 37'500 | 38'275 (heute 36'423) |
| Lagen mit weniger HNF als heute | 0 | 0 |
| erstes Haus später, im Browser | ≤ 3 s | höchstens 0.4 s (Median aus drei, sechs Lagen, abwechselnd alt und neu) |
| Prozessorzeit, Summe | ≤ 3'048 s | 2'484 s |
| bis alles steht, Median | ≤ 13 s | 11.0 s |
| zusätzlich je Lage, höchstens 30 s | alle | **verfehlt** an 13 Lagen (31 bis 64 s Prozessorzeit; auf der Uhr acht Lagen, 31 bis 57 s) |

- **Erstes Haus:** das Messprogramm meldet an `s-buelach-1` 43 statt 8 s und am Rainweg 13 statt 7 s. Im Browser sind es dort 9.7 bis 11.2 gegen 9.2 bis 11.0 s und 7.6 bis 8.3 gegen 7.2 bis 8.2 s: das Programm
  rechnet die Programmteile nacheinander, sobald das erste Haus über acht Sekunden braucht, der Browser nebeneinander.
- **Die Liste in Abschnitt 3:** fünf der sieben haben eine Form. Offen: `l-uster-6` (1'021 gegen 915 m², «eine Stützmauer bricht ab» in der Innenecke, Etappe 2) und `l-zuerich-7` (4 statt 2 Plätze offen).
  `s-uster-1` kam mit dem letzten Nachstellen dazu: ist eine Wohnung bis 6 m² zu gross, rückt die Fuge um einen Viertel oder halben Meter.
- **Meldungen «schlechter»** von `vergleichen`: Lindengartenstrasse (9 von 10 Plätzen statt 6 von 6) und `l-kloten-5` (19 von 20 statt 17 von 17), beide nach Abschnitt 4 zulässig; dazu die zwei Zeiten oben.
- **Prüffälle:** Lindengartenstrasse 6 und Kehlhofstrasse 22 laufen mit ihrer Form durch `freigabe`, `schnitt-bauteile`, `hoehen`, `modell-bauteile`, `aussenraum`, `begehbar`, `bewohnbar`, `wirklichkeit`,
  `modell-freigabe` (`mitForm` in `begehbar-faelle.ts`); `studie-stufen` und `rechnen-stufen` kennen die Stufe «formen», `druck` den Bericht mit Form.
- **Beim Ansehen gefunden und behoben:** der Bericht zeigte vom Haus mit Flügel nur das Haupthaus (jetzt je Teil ein Blatt «Regelgeschoss»); sein Titel brauchte zwei Zeilen und schob die Fussnoten auf ein
  leeres Blatt; «481 statt 439 m²» neben einer Karte mit 438 (der Satz nennt jetzt die Karte, der Massstab bleibt «Maximal»); «in 1 Haus», «Flügel B und Flügel A», «1 Plätze fehlen».
- **Ganze Testreihe** am Endstand: 220 Dateien, 2'476 Tests bestanden. Sie braucht `--testTimeout=90000`: mit der Vorgabe von 5 Sekunden laufen 24 lange Tests in die Frist, auf daaf821 dieselben 24.

**C4, zwei unabhängige Leser (1. Januar 2027; 46 frische Parzellen und alle 21 Häuser mit Form) und was daraus wurde.** Jeder Befund ist an den gespeicherten Häusern der 77 und der 46 Lagen
nachgestellt und danach mit demselben Programm nachgezählt:

- **Glas hinter der Mauer des anderen Teils** (3 Häuser, 4 bis 9 cm): zwei Ursachen. `aufAchsen` rückte Fenster auf die Achse darüber, ohne nach der Fuge zu fragen, und `ohneFuge` liess bis 5 cm stehen.
- **Balkon endet im Fenster, Stützen vor Glas** (6 und 14 Häuser): ein Fenster steht ganz hinter der Platte oder ganz daneben (`imGlas`); Stützen rücken bis zu einem Viertel der Platte nach innen, sonst
  kragt sie aus. Darum haben weniger Balkone Stützen als in der ersten Fassung.
- Beides misst die Freigabe jetzt selbst (`glasWidersprueche` in `bildpruefung.ts`), an jeder Variante und Aussenwand.
- **Feld im Erdgeschoss** las sich neben der Haustür als Garagentor: nur noch darüber, und ohne Rillen.
- **«nicht mehr als 5 Wohnungen» neben einem Haus mit 9:** was die Form erreicht, steht nicht mehr unter «Hier nicht erreichbar» (`mitForm`).
- **Stufenloser Zugang** zählte nur das Haupthaus: jetzt je Treppe, wie der Lift.
- **Der Plan des ganzen Geschosses** (`GrundrissGanz.tsx`) steht auf der Seite zuerst und im Bericht auf einem Blatt statt je Teil eines; der Bericht nennt beide Oberflächen und zeigt die Seite mit dem Eingang.
- **Nachgemessen (2. Januar 2027)** an allen 77 und den 46 frischen Lagen: an 123 von 123 dieselbe Empfehlung mit derselben Fläche und derselben Freigabe jeder Aussenwand wie vor der Korrektur, und null der Fehler
  oben (95 gezeigte Häuser). Stützen tragen noch 54 statt 83 der 127 Balkone. Die Rechenzeit ist gleich (fünf Lagen abwechselnd auf ruhiger Maschine). Ganze Testreihe: 220 Dateien, 2'480 Tests bestanden.
- **Nicht geändert:** an einer frischen Parzelle in Horgen ist dieselbe Variante in Holz statt Putz empfohlen, 399.5 statt 400.9 m². Die Holzwand war auf daaf821 zu Unrecht gesperrt (der Schnitt A–A zeichnete eine
  Wand 1.60 m zu kurz); in derselben Aussenwand ist die Fläche gleich. Auf welche Aussenwand die Empfehlung fällt, hat die Studie nie nach der Fläche gewählt: an 30 von 92 Lagen hätte eine andere,
  ebenso freigegebene mehr. Das wäre eine neue Regel, die Julian entscheidet.

## 4. Die Regel, wann eine Form gewinnt (`formErsetzt`)

Alles muss gelten, sonst steht sie als Variante da oder mit Grund unter «Hier nicht erreichbar»:
1. Freigabe frei, keine harte Verletzung, kein Vorbehalt, den das heutige Haus nicht hat.
2. HNF mindestens gleich wie die heutige Empfehlung, mit derselben Aussenwand. Kein Abzug, auch nicht für die Form.
3. Höchstens ein Parkplatz mehr offen als heute.
4. Nicht mehr Wohnungen ohne Aussenraum, nicht mehr verfehlte Mindestwerte der Jury.
5. Keine Wohnung über 150 m² (`WOHNUNG_GROSS`), ausser das heutige Haus hat eine grössere.

Punkt 3 trifft die Lindengartenstrasse: 9 von 10 Plätzen statt 6 von 6, weil neun statt fünf Wohnungen entstehen. Gelöst sind mehr Plätze als heute, einer bleibt offen, und die
Seite sagt es. `vergleichen` zählt das Verhältnis und meldet sie darum als schlechter; dasselbe an `l-kloten-5` (19 von 20 statt 17 von 17 Plätzen, 1'615 statt 1'382 m²). **Nur Meldungen aus Punkt 3 sind
erwartet** und werden im Bericht genannt, bis Etappe 3 zwei kleine Wohnungen zusammenlegt; ob ein offener Platz mehr recht ist, entscheidet Julian (Abschnitt 8). Jede andere Meldung «schlechter» hält die Etappe auf.

## 5. Zielzahlen je Etappe

Gemessen mit `messen` und `vergleichen` (ausserhalb des Repositorys) gegen daaf821, alle 77 Lagen.

| | heute | Etappe 1 | Etappe 2 | Etappe 3 |
|---|---:|---:|---:|---:|
| empfohlen und freigegeben | 58 | ≥ 58 | ≥ 60 | ≥ 60 |
| davon mit Form nach Abschnitt 2 | 0 | ≥ 20 | ≥ 28 | ≥ 36 |
| HNF der Empfehlungen, m² | 36'423 | ≥ 37'500 | ≥ 39'000 | ≥ 39'000 |
| Lagen mit weniger HNF als heute | – | 0 | 0 | 0 |
| erstes Haus später, je Lage | – | ≤ 3 s, Soll 0 | ≤ 3 s | ≤ 3 s |
| Prozessorzeit, Summe | 1'524 s | ≤ 3'048 s | ≤ 3'048 s | ≤ 3'048 s |
| Zeit bis alles steht, Median | 6.3 s | ≤ 13 s | ≤ 13 s | ≤ 13 s |

Etappe 1 stützt sich auf den Versuch, Etappe 2 und 3 sind Ziele, nicht gemessen. Auf kleinen Parzellen kann eine Lage mehr als doppelt so lange rechnen (2 bis 8 s mehr): es gilt
die Summe, und höchstens 30 s zusätzlich je Lage.

## 6. Etappe 2: Hang und Innenecke

**Bringt:** Häuser, die im Versuch mehr Fläche hatten und an Gelände, Wegen oder Abstand scheiterten (was A6 davon schon löst, zählt zu Etappe 1):

| Lage | heute | beste Form, noch gesperrt | woran |
|---|---:|---:|---|
| `l-buelach-5` | 999 | 1'577 | Höhe 11.0 bis 11.3 statt 10.5 m, Keller 1.65 statt 1.50 m sichtbar |
| `l-buelach-6` | 1'485 | 1'678 | Grenzabstand, Rampe |
| `l-winterthur-7` | 395 | 522 | Erdreich vor Fenstern |
| `l-zuerich-4` | 239 | 408 | kein Weg zur Haustür, Dach in Plan und Ansicht verschieden |
| `l-zuerich-2` | 631 | 670 | Stützmauern, Grünfläche |
| `l-staefa-3` | 159 | 198 | Weg, zwei Stützmauern in der Innenecke |
| `p-maur-taegernhuegel-7` | 169 | 176 | Keller 1.63 statt 1.50 m |
| `l-kloten-1` | geht nicht auf | 1'354 | Stützmauern, Stufen |

Person A (`volumen.ts`, `szenarien.ts`, `garage.ts`): Boden um bis 1 m rücken (`stufenlosGestellt` nimmt zusammengebaute Häuser heute aus), `versatz` mit halbem Geschoss zwischen den
Teilen auch ohne Keller, und aus zwei freistehenden Häusern ein gegliedertes, wo das mehr bringt (`l-horgen-6`, `s-buelach-1`).
Person B (`gelaende-neu.ts`, `stuetzmauer.ts`, `mauer-haus.ts`, `ansicht.ts` ab 514, `aussen.ts`, `wegnetz.ts`): die Innenecke. Gelände, Mauer und Weg wissen dort nichts vom anderen Flügel
(«springt das Gelände ohne Stützmauer», «Schlitz unter 0.80 m», zwei Wege übereinander). Behoben wird die Ursache, keine Messung.
Tests: `hang-winkel.test.ts`, `aussenraum.test.ts`, `abnahme-achte-runde.test.tsx` mit je einer Form am Hang; gemessen wird wie in Etappe 1.

### Stand 2. Januar 2027: was gebaut ist

Nachgestellt wurde je Lage zuerst, woran die beste Form scheitert; behoben ist die Ursache im Gelände, im Weg oder in der Parkierung, keine Messung.

- **Innenecke** (`ort.ts`, `gelaende-neu.ts`): die Grube des tieferen Teils legte dem höheren die Wand frei (Keller 1.65 m sichtbar, Fassade 11.3 statt 10.5 m). Jetzt behält der höhere
  Teil an seiner Wand seinen Boden (`Graben.hoeher`), davor steht eine Mauer.
- **Haustür auf dem Zwischenpodest** (`eingang.ts`, `podestTuer` in `index.ts`): liegt das Gelände am Eingang über 1.00 m höher als der Erdgeschossboden, geht die Haustür auf das Podest zwischen
  Erdgeschoss und erstem Obergeschoss. Nur ohne Lift und mit höchstens vier Wohnungen an der Treppe; der Weg im Haus und die Prüfliste nennen die halbe Treppe.
- **Flügel ein halbes Geschoss tiefer** (`volumen.ts`, `gast.ts`): am Hang hängt der Flügel an den Zwischenpodesten des Haupthauses, ohne eigenen Keller. Vorgeschlagen nur, wo das Gelände unter ihm
  im Mittel mindestens ein Viertelgeschoss tiefer liegt; sein Sockel hält dieselben Masse wie ein Keller (höchstens 1.5 m frei, 1.50 m Auftrag). Tägernhügel 7 in Maur: 222 statt 169 m², freigegeben; das Haus tritt mit dem Hang, statt als Schachtel darauf zu stehen.
- **Felder auf verschiedener Höhe** (`garage.ts`, `gelaende-neu.ts`): zwischen zwei Parkfeldern oder einem Feld und dem Parkhof bleiben 0.50 m für die Mauer (Annahme; vorher 0.10 bis
  0.40 m, und dazwischen stand die Erde mit bis zu 385 %); ein kurzer Absatz an der Grenze bleibt Mauer, weil dort kein Platz für die Böschung ist.
- **Wahl** (`formen-wahl.ts`): eine Form, der im ersten Plan Parkplätze fehlten, gilt mit grösseren Wohnungen nicht mehr als verdächtig, und bis 6 % zu viel Baumasse nimmt eine kürzere Stirn.
- **Zeichenfehler:** unter dem Streifen am Keller nirgends über 1.50 m Aufschüttung (vorher 1.53), und eine Zufahrt über den Weg des Nachbarn endet an der Grenze (vorher 1.3 m² daneben).
- **Gemessen** an 77 Lagen, mit den Quergiebeln aus Abschnitt 9 zusammen: 59 statt 58 empfohlen, 39'256 statt 38'275 m², keine mit weniger freigegebener Fläche ausser der Gschwaderstrasse
  60 (1'251 statt 1'264 m², dafür jede Wohnung mit Aussenraum). Mehr Fläche durch diese Etappe: `l-buelach-5` 999 → 1'315, `l-uster-6` 915 → 1'021 (und 9 statt 1 von 9 Plätzen), `l-maur-7`
  287 → 331, Tägernhügel 7 169 → 222, Rainweg 3 161 → 219, `l-uster-4` neu empfohlen (222 m²). Verfehlt: 60 empfohlene und 28 mit Form (23).
- **Offen, woran es liegt:** `l-staefa-4` (1'823 m²) stösst an keine befahrbare Strasse, jeder Platz bleibt offen, und mehr Wohnungen heissen mehr offene Plätze; `l-zuerich-7` (985 m²) und
  `l-buelach-3` fehlen Parkplätze, der Tiefgarage eine Rampe; `l-zuerich-2` (673 m²) fehlt im Erdgeschoss ein Aussenraum, `l-zuerich-4` der Weg (das Haus steht 0.5 m an der Strasse, 0.9 m
  tiefer); `l-winterthur-4` hat für zwei Teile keinen Platz; `l-kloten-1` braucht einen Eingang im Obergeschoss, 5.4 m über dem Erdgeschoss.
- **Gelernt:** eine Mauer, die der Zug in Stücke von 0.25 m zerlegt, sieht im Plan gezackt aus; der Zug beginnt jetzt an seinem Anfang (`stuetzmauer.ts`). Was nur neben einer hohen Haustür
  nötig ist, gilt nur dort: allgemein angewendet sperrte es ein heutiges Haus mit 689 m².

### Zusammengeführt (2. Januar 2027): Ziel gegen erreicht

Hang (B), Trakte (A) und Gestalt (G) in einem Stand, gemessen an allen 77 Lagen gegen den Stand auf der Seite (5c9bfa1) und gegen daaf821:

| | 5c9bfa1 | Ziel Etappe 2 | erreicht |
|---|---:|---:|---:|
| empfohlen und freigegeben | 58 | ≥ 60 | **59**, verfehlt |
| davon mit Form nach Abschnitt 2 | 21 | ≥ 28 | **33** |
| HNF der Empfehlungen, m² | 38'275 | ≥ 39'000 | **39'959** |
| Lagen mit weniger freigegebener HNF | – | 0 | **0** |
| erstes Haus später als auf daaf821 | – | ≤ 3 s | im Browser an fünf Lagen höchstens 1.9 s später als auf 5c9bfa1 (`l-kloten-1`, 69.9 s), sonst höchstens 0.5 s (je drei Läufe abwechselnd, Median) |
| Prozessorzeit, Summe | 2'701 s | ≤ 3'048 s | 2'481 bis 2'926 s in drei Läufen |
| Zeit bis alles steht, Median | 12.0 s | ≤ 13 s | 12.7, 14.6 und 16.0 s in drei Läufen: **nicht gesichert** |
| zusätzlich je Lage, höchstens 30 s | 13 darüber | alle | **verfehlt**: 8 Lagen im schnellsten Lauf, 18 im langsamsten |

Die drei Läufe rechnen dieselben Häuser; der Rechner war verschieden schnell. Abwechselnd mit 5c9bfa1 gemessen (neun Lagen, je zwei Läufe, sonst nichts daneben) braucht der neue Stand gleich viel: 287 und 277 gegen 295 und 274 s.
An der Neubrunnenstrasse 15 steht im Browser alles 9 s später als auf 5c9bfa1 (Median 92 statt 83 s).

Warum nicht 60: von den 18 Lagen ohne Empfehlung zeigt nur `l-kloten-1` ein Haus; ihm fehlt ein stufenloser Zugang, der 5.4 m über dem Erdgeschoss ankommen müsste. Bei den übrigen hat im Baufeld kein Haus mit
Treppenhaus Platz, die Zone nennt keine Ziffer, oder der Kernzonenplan bezeichnet das Gebäude.

**Beim Ansehen aller Häuser mit Form gefunden und behoben:**

- An drei Häusern mit Trakt (`l-buelach-4`, `l-maur-1`, `l-zuerich-5`) stand der Trakt im ersten Bild der Axonometrie ganz oder fast hinter dem Haus: es sah aus wie die Schachtel von früher. `blickWahl` zählte einen verdeckten
  Versatz gleich wie einen sichtbaren; jetzt zählt nur, was man davon sieht.
- Einzelne und einseitige Schiebeläden: sie hängen nur noch beidseits, und nur an einer Fassade, wo zwei Drittel der Fenster so Platz haben. Hat ein Haus weniger als zwei Paare, trägt es Einfassungen, und der Satz sagt es (`laedenPruefen`).
- Bänder neben dem niedrigen Fenster eines Bads sahen aus wie Flecken: erst ab 1.30 m Höhe. Ein Trakt hat keinen eigenen Kamin. Am schmalen Trakt lief der Massstabsbalken in den Nordpfeil: dort 2 m statt 5 m.
- «mit einem Treppenhaus passen hier nicht mehr» stimmte nur für das Haus der Studie (ein Flügel hatte dort neun Wohnungen), und «Hier nicht erreichbar» stand auch vor Formen, die möglich, aber kleiner sind.

## 7. Etappe 3: Kleine Häuser, Winkel, Giebel zur Strasse

**Bringt:** die Lagen mit drei bis fünf Wohnungen, wo ein Flügel mit eigener Wohnung einen Lift verlangt (ab fünf) und Fläche kostet (`l-uster-3` 350 gegen 381 m²,
`l-staefa-1` 330 gegen 374, `l-buelach-4` 272 gegen 316, `s-kloten-1` 304 gegen 355), und einen echten Winkel.

- **Wohnung über zwei Flügel** (Person A, `projekt/gast.ts`, `raeume.ts`): vor dem Treppenhaus berührt die Wohnung des Wirts den Gast. Dort eine Tür vom Korridor in einen Flügel mit
  Zimmern und Bad. Eine Wohnung je Geschoss, kein Lift, ein Haus in L-Form. `Erschliessung` bekommt `{ rolle: 'trakt'; wirt: Punkt }`. An der Lindengartenstrasse im
  Erdgeschoss: 8 statt 9 Wohnungen, 9 von 9 Plätzen; damit fällt die Ausnahme in Abschnitt 4.
- **Winkel um ein Treppenhaus** (Person A, `raeume.ts` Muster `quer`): Gast quer zum Wirt, Tür an der Längsseite zwischen Bad und Reduit. Fenster an der Innenecke nur, wo der andere
  Flügel nicht näher als 45° davorsteht (Annahme).
- **Kopfbau mit Giebel zur Strasse** (Person B, `dach.ts`, `dachgeschoss.ts`, `dachplan.ts`): ist der Wirt tiefer als lang, läuft sein First quer, und der Flügel stösst mit seinem First an dessen Seite.
  Die Wohnung im Dach muss dafür um 90° gedreht geplant werden. Das gibt der Lindengartenstrasse an der Strasse ein anderes Gesicht.
  **Gebaut (2. Januar 2027):** `kopfbau` in `sprache.ts`, `dachraum({ quer })` in `dachgeschoss.ts`, `dach.ts` und `bauteile.ts`. Das Dachgeschoss wird mit beiden Firsten geplant, und der quer
  liegende gilt nur, wenn das Haus damit höchstens 1 % Hauptnutzfläche verliert. An den 58 gemessenen Lagen gewinnt er nirgends: an der Lindengartenstrasse 6 muss der Lift mit neun Wohnungen bis unter
  das Dach (§ 239a PBG), und mit drei Vollgeschossen bringt der First längs mit einem Quergiebel 6 m² mehr. Das andere Gesicht zur Strasse gibt dort der Quergiebel (Abschnitt 9).
- **Eine Wand in der Fuge** statt zwei zu 0.47 m (Person B zuletzt; greift in alle Dateien, die `band.x0` als Wanddicke lesen). Gewinn rund 0.47 m × Länge der Fuge je Geschoss.

### Gebaut von Person A (2. Januar 2027)

Drei neue Arten neben `versatz` und `fluegel`. Jede ist eine Liste von Rechtecken wie bisher, mit einer neuen Rolle `trakt` in `Erschliessung`:

- **Haus mit Trakt** (`trakt`): ein angebauter Teil ohne Treppenhaus und ohne Wohnungstür. Durch die Fuge führt eine Tür vom Wohnen oder Korridor der Wohnung in einen Gang mit Zimmern, Bad und Reduit
  (`projekt/trakt.ts`); ein kurzer Trakt ist ein einziges Zimmer. Die Wohnung zählt einmal, mit allen Zimmern (`ganzeWohnungen` in `gast.ts`, `Wohnung.teil`): kein Lift mehr wegen der Form. Auch unter dem
  Satteldach des Trakts liegen Zimmer, wo sie Stehhöhe haben. Zimmer nach Norden oder zur Strasse kosten je 3 m² in der Wahl der Lage; ein Gang an der Fassade hat ein Fenster.
- **Haus mit Querbau** (`winkelhaus`, ein Winkel): derselbe Trakt quer an der Längsseite, bündig mit einer Stirn oder bis 4 m daneben (`winkelSuchen`).
- **Dreiteiliges Haus** (`dreiteilig`): an Versatz, Flügel oder Trakt ein Trakt als dritter Teil, an der freien Stirn oder quer (`dritterTeil`). Gesucht nur, wo zwei Teile unter 95 % der Ziffer bleiben, und nur, was
  mindestens 2 % mehr bringt: sonst stünden drei Teile da, wo zwei genügen. Unter den 77 Lagen ist das eine.

**Nicht gebaut: ein Flügel mit eigener Wohnung quer zum Haupthaus.** Das Podest liegt hinter den Läufen mitten im Haus und berührt nur die Stirn, keine Längsseite. Eine Wohnungstür ginge dort nur
mit einem Gang durch die Wohnung des Haupthauses. Einen Winkel um ein Treppenhaus gibt darum der Trakt, oder ein Flügel an der Stirn mit einem Trakt quer daran (`dreiteilig`).

**Die Wahl:** zuerst Versatz und Flügel bis zum Sieger, genau wie in Etappe 1, dann die Trakte gegen ihn. Ein Trakt gewinnt nur mit mindestens so viel Fläche; so verliert keine Lage Form oder Fläche. Unter Formen mit
höchstens 3 % Unterschied (`MIX_SPIEL`) gewinnt der bessere Wohnungsmix (`mixFehler`: weniger 1.5 und weniger ab 6.5 Zimmern, näher am Mix des heutigen Hauses), aber nie mit weniger Fläche als die Form, die ohne
diese Regel gewonnen hätte. Bringt ein Trakt bis 3 % mehr und nur grössere Wohnungen, ersetzt er das heutige Haus nicht (`schlechtererMix`).

**Beim Ansehen und Messen gefunden und behoben:**

- Die Rechtsprüfung verlor am Winkel die ganze Längsseite, wenn der Trakt mehr als die halbe deckt, und mit ihr ihren Abstand (`gebaeudeAus` nahm die Mitte der Kante). Jetzt zählt jedes freie Stück.
- Ein Dach, das tiefer liegt und in ein höheres läuft, fehlte in `dach.ueber`; Lukarnen und Einschnitte sassen vor der Traufe, an der der Trakt ansteht.
- Der grosse Grundabstand «vor der längeren Seite» wechselt die Seite, wenn eine Form quer weiter reicht als längs: solche Trakte sucht die Studie nicht mehr.

**Gemessen an allen 77 Lagen** (2. Januar 2027; «Stand davor»: mit den Quergiebeln und dem Hang der Etappe 2, ohne diese Arbeit):

| | Etappe 1 | Stand davor | jetzt | Ziel Etappe 3 |
|---|---:|---:|---:|---:|
| empfohlen und freigegeben | 58 | 59 | 59 | ≥ 60 |
| davon mit Form nach Abschnitt 2 | 21 | 23 | 33 | ≥ 36 |
| HNF der Empfehlungen, m² | 38'275 | 39'256 | 39'959 | ≥ 39'000 |
| Lagen mit weniger HNF oder ohne ihre Form | – | 1 | 0 | 0 |
| Prozessorzeit aller Lagen | 2'701 s | 2'848 s | 2'481 s | |
| Lagen mit mehr als 30 s zusätzlich gegen daaf821 | 13 | 18 | 8 (ohne fremde Last) | 0 |

Fünfzehn Lagen haben ein neues Haus: zwölf ein Haus mit Trakt (`l-staefa-7` 165 statt 119 m², `l-uster-2` 1'422 statt 1'334, `l-zuerich-5` 598 statt 546), eine einen Querbau (`s-uster-1` 891 statt 868), eine drei
Teile (`l-horgen-5` 2'348 statt 2'139 m²) und die Gschwaderstrasse 60 ein besseres versetztes Haus (1'318 statt 1'251 m²; fehlt einer Wohnung der Aussenraum, rückt seither auch die Fuge um 0.25 m; eine von 15 hat
weiterhin keinen, wie beim Haus ohne Form). `l-uster-4` zeigt 222 statt 243 m²: das grössere Haus war wegen einer Böschung von 176 % nie freigegeben. Der grösste Rest sind Lagen, an denen keine zwei Teile Platz
haben oder das Rechteck die Ziffer schon ausschöpft.

**Lindengartenstrasse 6** hat 465 m² in vier Wohnungen mit je 4.5 Zimmern (vorher 429 m² in neun, fünf davon mit 1.5), 5 von 5 Parkplätzen, kein Lift. Warum nicht 546 m²: in Kloten wächst der Grenzabstand um
einen Drittel der Länge über 14 m. Das Baufeld hat bei 16 m Länge 364 m², bei 19 m 331, bei 25 m 267. Auf einem Raster von 0.5 m gerechnet hat darum kein Haus mehr als 153 m² innerhalb der Aussenwand je Geschoss, mit
zwei Teilen gleich viel wie mit dreien. Vier Geschosse geben 612 m²; 546 m² Wohnfläche hiessen 89 % davon, üblich sind 75 bis 77 %. Was noch läge: die Wohnung im 3. Obergeschoss über eine eigene Treppe ins Dach
verlängern (rund 50 m², geschätzt, keine fünfte Wohnung, kein Lift). Das ist nicht gebaut.

**Weniger Rechnung, gleiches Ergebnis:** ein Drittel der Zeit ging in die Frage, ob man in einem Raum mit 0.80 m überall hinkommt und was unbrauchbarer Rest ist. Das Raster rechnet jetzt in Bits, 32 Felder auf einmal (`projekt/bits.ts`): an 3'000
erfundenen Räumen Feld für Feld dasselbe, `bits.test.ts` rechnet es gegen eine einfache Warteschlange nach. Davon hat jedes Haus der Studie etwas, nicht nur die mit Form.

## 8. Was bewusst nicht gebaut wird, und was offen ist

- **Keine Vielecke als Haus, keine schrägen Flügel.** Der Planer der Stadt (`zeile.ts`) zeichnet schönere Grundrisse an der Innenecke, aber weniger Reduits, keine Loggien und keinen Hang; ein
  Übersetzer in die gewöhnliche Kette wäre eine zweite Quelle für jede Regel.
- **Keine U-Form.** Drei Teile gibt es seit dem 2. Januar 2027 nur, wo sie Fläche bringen; das Halbgeschoss im Treppenhaus am Hang (Abschnitt 6). Der verlorene Bau hatte an der Lindengartenstrasse drei Flügel
  und 546 m²; das erreicht dieser Plan nicht (Abschnitt 7).
- **Keine Einfamilienhäuser mit eigener Treppe.** Für einige der 17 Lagen ohne Haus wäre das der Weg, nicht die Form.
- **Kleine Parzellen bleiben ein Rechteck:** Alte Winterthurerstrasse 5, Dietlikerstrasse 50 und 52. In keiner Richtung haben dort zwei Teile Platz. **Lachen und die
  Quartiererhaltungszonen** bleiben, wie sie sind. `VISUALISIERUNG_AN`, `VISUALISIERUNG_IM_BERICHT` und `STADT_GEPRUEFT` bleiben false.
- **Die heutigen Figuren** (`figuren.ts`) werden nicht geändert, auch ihr Raster nicht. Keine Regel der Freigabe wird gelockert.
- **Für Julian:** Soll auch das heutige Doppelhaus als ein Gebäude bewertet werden (Garten ab 6 m statt Park ab 15 m)? Das ändert heutige Empfehlungen, etwa an der Kehlhofstrasse 22. Und: ist ein
  offener Parkplatz mehr gegen ein Haus mit Form recht (Abschnitt 4, Punkt 3)?

Nicht geprüft: Browser und Handy, Planset und Bericht einer Form, Holz und Klinker, frische Parzellen, Tempo ausserhalb des Versuchs. Strasse auf
eigenem Land ist nur an `s-uster-1` mit einer freigegebenen Form gerechnet; eine andere sperrte dort die Zufahrt, ob zu Recht, ist nicht nachgesehen.

## 9. Ergänzung: die Fassade gehört zu Etappe 1 (G)

Die Bilder des Versuchs sind angesehen: der Versatz allein reicht nicht. An der Lindengartenstrasse steht das Haus an der Strasse weiter in einer Flucht, mit verstreuten kleinen Fenstern, toten
Wandstücken und aufgesetzten Balkonplatten; die Parzelle in Horgen ist mit Versatz immer noch eine 50 m lange Lochfassade. Langweilig ist auch das Kleid, nicht nur der Umriss. Darum arbeitet neben A
und B ein Dritter, **G**, an allen Häusern, auch an denen, die ein Rechteck bleiben.

- **Ordnung:** je Fassade höchstens drei Fensterformate, auf Achsen übereinander; die Fenster des Treppenhauses sind ein senkrechtes Band, kein verstreutes Loch. Keine tote Wand über 4 m ohne Gliederung.
- **Tiefe:** Balkone und Loggien sind Bauteile des Hauses (Breite des Wohnraums, Ecke mit schlanker Stütze, Seitenwand oder Schirm), keine aufgesetzten Platten. Leibung, Fensterbank und Schatten sind gezeichnet.
- **Kleid:** Erdgeschoss als Sockelgeschoss, Flügel in eigenem Stoff (B7 geht von B an G), Farben aus einer kleinen, aufeinander abgestimmten Reihe je Wandart; dieselbe Parzelle bekommt immer dasselbe Kleid.
- **Dach:** Lukarnen auf den Achsen der Fenster darunter, gleich gross, als Reihe statt verstreut.

G ändert weder Hauptnutzfläche noch Recht: kein Raum, keine Ziffer, kein Abstand, keine Fensterfläche unter § 302. Alles steht in der Liste der Bauteile, die Freigabe misst es wie bisher, und was erfunden ist
(Farbe, Stoff), heisst Annahme. G hat `hausfenster.ts`, `aussenplatz.ts` (nur die Gestalt, nach B8), `wand.ts`, `kleid.ts` (neu), `AnsichtBild`, `Varianten.tsx`, `axonometrie.ts`, `gltf.ts` und die Ansichten im Planset.

**Gebaut (1. Januar 2027):**

- **Ordnung** in `fassadenordnung.ts`: Wohnen und Zimmer bekommen Fenster von 0.90, 1.80, 2.70 oder 3.60 m, gleiche Räume übereinander dieselben an derselben Stelle, die Pfeiler sind gleich breit. Kein
  Raum verliert Glas, keiner wird zum Nordzimmer; wo Hang, Stützmauer oder Küche es nicht zulassen, bleibt das alte Fenster. Türen zu Balkon und Garten, Küchen- und Badfenster haben ihre eigene Breite:
  darum zeigen einzelne Fassaden weiter mehr als drei Breiten.
- **Treppenhaus**: über und unter dem Zwischenpodest ein Glas, dazwischen Blech: ein senkrechtes Band. Wandstücke über 4 m ohne Öffnung (Lift, Schacht, Bäder dahinter) tragen über dem Erdgeschoss ein flaches Feld, einen halben Ton dunkler.
- **Tiefe**: Leibung, Bank und Schatten in Ansicht, Axonometrie und Planset; Balkone übereinander stehen auf zwei schlanken Stützen (`balkonstuetzen.ts`, nicht bemessen), nie auf einem Weg, fremdem Land oder vor einem Fenster.
- **Kleid** in `kleid.ts`: dreizehn abgestimmte Reihen für Putz, Holz und Klinker, gewählt aus der Form des Grundstücks; ab drei Vollgeschossen ein Sockelgeschoss; der kleinere, versetzte Teil in anderem Stoff.
- **Dach**: Lukarnen rücken höchstens 1.60 m auf die Achse des Fensters darunter, wo Raum und Nachbarn es zulassen. Die Axonometrie zählt den Versatz mit (`blickWahl`).

Wer daran etwas ändert, lässt `fassade.test.ts` laufen und malt die Bilder neu.

**Gebaut (2. Januar 2027), damit sich auch zwei Rechtecke unterscheiden:**

- **Quergiebel** (`quergiebelSetzen` in `dachgeschoss.ts`): über dem Wohnen an der besonnten Traufe steht die Fassade durch bis unter einen eigenen Giebel, 3.00 bis 4.20 m breit, statt einzelner Lukarnen.
  Seine Breite zählt ganz an den Anteil der Dachaufbauten (Kloten ein Drittel, Maur die Hälfte). Keiner in der Kernzone, und keiner, wo die Baumasse ausgeschöpft ist. Er gilt nur, wo das Dachgeschoss ohne ihn
  nicht mehr Fläche und nicht mehr Aussenräume hätte; hält das Haus mit ihm eine Regel oder die Freigabe nicht, steht dasselbe Haus ohne ihn da (`ohneQuergiebel`). Dass er bündig mit der Fassade als Dachaufbau gilt, ist Annahme.
- **Gliederung** (`zier.ts`, gewählt in `kleid.ts`, `fassadenbild`): ein Motiv je Haus aus Dach, Höhe und Länge, mit dem Grund im Satz: Schiebeläden am niedrigen Haus mit Schrägdach, Einfassungen am Stadthaus,
  senkrechte Streifen am kurzen hohen, Bänder am langen oder niedrigen flachen. Dazu das Feld um die Haustür und ab 24 m Länge die Zone des Treppenhauses in eigenem Ton.
- **Oberstes Geschoss unter dem Flachdach** in eigenem Stoff (`oberKleid`): das Attika in Holz oder Blech, und wo keines steht, am verputzten Haus das oberste Vollgeschoss in Holz.
- **Axonometrie** zeigt den Hauseingang, unter diesen Richtungen lieber die Sonnenseite und den Quergiebel (`blickWahl`); ein Knopf zeigt die andere Seite, und die Freigabe misst beide. Im Dunkeln liegt das Gelände dunkel da. Das 3D-Modell trägt dieselbe Gliederung als Tafeln von 1.2 cm.

Nicht gebaut: eine Nische am Eingang (sie nähme dem Erdgeschoss Fläche) und Loggien über Eck als eigene Regel; sie stehen nur, wo der Grundriss sie ohnehin an die Ecke legt. Wer daran etwas ändert, lässt
`gestalt.test.ts` und `fassade.test.ts` laufen und sieht sich die Bilder an.

**Drei Flügel** (Wirt, Gast und Trakt) folgen gleich nach Etappe 1, vor dem Hang: der verlorene Bau hatte an der Lindengartenstrasse damit 546 m². Darum ist `rechtecke` eine Liste ohne feste Länge.
