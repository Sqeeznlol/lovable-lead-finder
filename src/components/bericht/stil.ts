/**
 * Das Druckbild der Aui-Marke (docs/aui-marke.md), von Julian am 19. Dezember an zwei Probeseiten bestätigt.
 *
 * Farben als Marken auf `.aui`: auf dem Schirm hell und dunkel, gedruckt immer hell. Schriften Fraunces
 * (Titel, Kennzahlen, Wortzeichen) und Inter (alles andere), beide SIL OFL 1.1, als feste Schnitte in
 * `public/schriften` (Lizenz daneben). Nicht die variablen Schriften von Google Fonts: die bettet Chrome als
 * «Type 3» ins PDF (unscharf in manchen Betrachtern, schlecht durchsuchbar; Jury 19. Dezember); feste Schnitte
 * kommen als TrueType hinein. Nachprüfen mit `pdffonts`.
 *
 * Gedruckt: jedes Blatt genau 297 × 210 mm, Kopf 10 mm, Fuss 9 mm von der Kante, Inhalt ab 24 mm, Rand 18 mm.
 * Was nicht passt, wird abgeschnitten statt umzubrechen; `tools/`-freie Prüfung: scratchpad-Skript misst
 * jedes Blatt, der Test zählt die Blätter. Nichts unter 8 pt (Bildquelle im Luftbild ausgenommen).
 */
const schnitt = (familie: string, datei: string, gewicht: number) =>
  `@font-face { font-family: '${familie}'; src: url('/schriften/${datei}.woff') format('woff'); font-weight: ${gewicht}; font-style: normal; font-display: block; }`;
/** Die festen Schnitte (latin, mit ², ×, –, −, « »). */
export const SCHRIFT_CSS = [
  schnitt('Aui Fraunces', 'fraunces-500', 500), schnitt('Aui Fraunces', 'fraunces-600', 600),
  schnitt('Aui Inter', 'inter-400', 400), schnitt('Aui Inter', 'inter-500', 500), schnitt('Aui Inter', 'inter-600', 600),
].join('\n');

export const AUI_CSS = `
${SCHRIFT_CSS}
.aui { --aui-grund: #173F3F; --aui-text: #1F2A2A; --aui-grau: #5E6B6B; --aui-linie: #E4E0D8; --aui-sand: #F6F3EE;
  --aui-akzent: #C8693C; --aui-akzent-text: #A8532B; --aui-papier: #FFFFFF; --aui-band-text: #F6F3EE;
  font-family: 'Aui Inter', Inter, Arial, sans-serif; color: var(--aui-text); }
.dark .aui { --aui-grund: #9CCFC6; --aui-text: #E9E6E0; --aui-grau: #A7B3B1; --aui-linie: #2E3B3B; --aui-sand: #1A2626;
  --aui-akzent: #D9804F; --aui-akzent-text: #E9946A; --aui-papier: #111A1A; --aui-band-text: #F6F3EE; }
.aui .aui-blatt { background: var(--aui-papier); border: 1px solid var(--aui-linie); border-radius: 4px; padding: 20px 16px 14px;
  display: flex; flex-direction: column; gap: 14px; min-width: 0; overflow: hidden; position: relative; }
/* Ohne gespeicherte Kalkulation: jedes Blatt ein Entwurf (Jury 19. Dezember: ein roter Satz im Druck wirkte unfertig). */
.aui .aui-entwurf { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: none; z-index: 4;
  font-family: 'Aui Fraunces', Fraunces, Georgia, serif; font-weight: 600; font-size: clamp(64px, 14vw, 180px); letter-spacing: .04em;
  color: rgb(200 105 60 / .11); transform: rotate(-22deg); }
@media (min-width: 640px) { .aui .aui-blatt { padding: 28px 32px 18px; } }
.aui .aui-kopf, .aui .aui-fuss { display: flex; justify-content: space-between; gap: 12px; font-size: 11px; color: var(--aui-grau); letter-spacing: .04em; }
.aui .aui-kopf { text-transform: uppercase; align-items: center; }
.aui .aui-kopf svg text { text-transform: none; }
.aui .aui-kopf svg { height: 18px; width: auto; flex: none; }
.aui .aui-fuss { border-top: 1px solid var(--aui-linie); padding-top: 6px; flex-wrap: wrap; }
.aui .aui-inhalt { display: flex; flex-direction: column; gap: 14px; min-width: 0; flex: 1; }
.aui h2.aui-aussage, .aui .aui-titel, .aui .aui-zahl { font-family: 'Aui Fraunces', Fraunces, Georgia, serif; font-weight: 600; }
.aui h2.aui-aussage { font-size: clamp(22px, 3.2vw, 34px); line-height: 1.12; color: var(--aui-grund); max-width: 30ch; letter-spacing: -.01em; }
.aui .aui-unter { font-size: 14px; color: var(--aui-grau); max-width: 70ch; }
.aui .aui-text { font-size: 15px; line-height: 1.45; max-width: 62ch; }
.aui .aui-etikett { font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: var(--aui-grau); }
.aui .aui-abschnitt { font-family: 'Aui Fraunces', Fraunces, Georgia, serif; font-weight: 600; font-size: 18px; color: var(--aui-grund); margin-bottom: 4px; }
.aui .aui-kennzahlen { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px 20px; }
@media (min-width: 900px) { .aui .aui-kennzahlen { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
.aui .aui-kennzahlen.aui-stapel { grid-template-columns: minmax(0, 1fr); }
.aui .aui-kennzahl { border-top: 2px solid var(--aui-grund); padding-top: 8px; min-width: 0; }
.aui .aui-kennzahl:first-child { border-color: var(--aui-akzent); }
.aui .aui-zahl { font-size: clamp(24px, 3vw, 34px); color: var(--aui-grund); line-height: 1.1; margin: 4px 0 2px; white-space: nowrap; }
.aui .aui-uz { font-size: 13px; color: var(--aui-grau); }
.aui .aui-spalten { display: grid; gap: 16px 28px; grid-template-columns: minmax(0, 1fr); }
@media (min-width: 900px) { .aui .aui-spalten { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .aui .aui-8-4 { grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); } .aui .aui-7-5 { grid-template-columns: minmax(0, 7fr) minmax(0, 5fr); } }
.aui sup.aui-fn { font-size: .7em; color: var(--aui-akzent-text); margin-left: 1px; font-variant-numeric: tabular-nums; }
.aui .aui-noten { font-size: 11px; color: var(--aui-grau); margin-top: auto; padding-top: 6px; display: grid; gap: 1px 18px; grid-template-columns: minmax(0, 1fr); }
@media (min-width: 900px) { .aui .aui-noten { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.aui .aui-noten li { display: grid; grid-template-columns: 1.6em minmax(0, 1fr); line-height: 1.3; }
/* Fussnoten brechen um, nie mit «…» abgeschnitten (19. Dezember). */
.aui .aui-noten li > span { overflow-wrap: anywhere; }
.aui .aui-fn-nr { color: var(--aui-akzent-text); font-variant-numeric: tabular-nums; font-weight: 600; }
.aui .aui-rot { color: var(--aui-akzent-text); font-size: 15px; }
.aui .aui-tabelle { width: 100%; border-collapse: collapse; font-size: 14px; }
.aui .aui-tabelle thead th { background: var(--aui-grund); color: var(--aui-papier); font-weight: 500; text-align: left; padding: 5px 8px; font-size: 12px; }
.aui .aui-tabelle td { border-bottom: 1px solid var(--aui-linie); padding: 5px 8px; vertical-align: baseline; }
.aui .aui-tabelle tfoot td { font-weight: 600; border-bottom: 0; }
/* Jury 19. Dezember: «Konstrukti/on», «Gesamturt/eil» — Wörter brechen nie mitten im Wort; die erste Spalte trägt sie. */
.aui .aui-tabelle th, .aui .aui-tabelle td { overflow-wrap: normal; word-break: normal; hyphens: manual; }
.aui .aui-tabelle td:first-child, .aui .aui-tabelle th:first-child { min-width: 9em; }
.aui sup.aui-fn { white-space: nowrap; }
.aui .aui-tabelle td.aui-lang { min-width: 14em; }
.aui .aui-tabelle .r { text-align: right; font-variant-numeric: tabular-nums; }
@media (max-width: 639px) {
  .aui .aui-tabelle thead { display: none; }
  .aui .aui-tabelle tr { display: flex; flex-wrap: wrap; gap: 2px 12px; border-bottom: 1px solid var(--aui-linie); padding: 6px 0; }
  .aui .aui-tabelle td { border: 0; padding: 0; }
  .aui .aui-tabelle td:nth-child(2) { margin-left: auto; }
  .aui .aui-tabelle td:nth-child(n+3) { flex-basis: 100%; color: var(--aui-grau); font-size: 13px; }
  .aui .aui-tabelle td:nth-child(n+3)::before { content: attr(data-titel) " "; }
}
.aui .aui-bild { min-width: 0; }
.aui .aui-bild img { display: block; width: 100%; height: auto; border-radius: 3px; }
.aui .aui-band { background: #173F3F; color: var(--aui-band-text); padding: 18px 20px; border-radius: 3px; }
.aui .aui-band .aui-titel { font-size: clamp(28px, 5vw, 48px); line-height: 1.05; color: #F6F3EE; }
.aui .aui-band .aui-uz, .aui .aui-band .aui-etikett { color: #D8D2C6; }
.aui .aui-balken { height: 12px; background: var(--aui-linie); border-radius: 1px; position: relative; }
.aui .aui-balken > span { position: absolute; inset: 0 auto 0 0; background: var(--aui-grund); border-radius: 1px; }
.aui .aui-balken.aui-akzent > span { background: var(--aui-akzent); }
.aui .aui-muster { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.aui .aui-muster > div { display: flex; gap: 6px; font-size: 13px; }
.aui .aui-muster { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.aui .aui-muster > div { flex-direction: column; align-items: stretch; }
.aui .aui-muster i { width: 100%; height: 90px; background-size: 6px 6px, 9px 9px;  border-radius: 2px; border: 1px solid var(--aui-linie); flex: none; }
.aui .aui-legende { display: flex; flex-wrap: wrap; gap: 4px 16px; font-size: 12px; color: var(--aui-grau); }
.aui .aui-legende i { display: inline-block; width: 14px; height: 8px; margin-right: 5px; vertical-align: 0; }
.aui .nur-druck { display: none; }
.aui .nur-druck-inline { display: none; }
.aui .aui-fuellbild { min-height: 220px; }
.aui .aui-fuellbild > figure { height: 100%; }
.aui .aui-fuellbild img { height: 100%; object-fit: cover; }
.aui .aui-vis img { border-radius: 3px; }
.aui .aui-termine li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px 12px; align-items: center; padding: 5px 0; font-size: 14px; border-bottom: 1px solid var(--aui-linie); }
.aui .aui-termine li > span:nth-child(2) { grid-row: 2; grid-column: 1 / -1; }
@media (min-width: 640px) { .aui .aui-termine li { grid-template-columns: minmax(0, 18rem) minmax(0, 1fr) 9rem; } .aui .aui-termine li > span:nth-child(2) { grid-row: auto; grid-column: auto; } .aui .aui-termine li > span:last-child { text-align: right; } }
.aui .aui-satzliste li { border-bottom: 1px solid var(--aui-linie); padding: 4px 0; font-size: 14px; }

@page { size: 297mm 210mm; margin: 0; }
@media print {
  html, body { background: #fff !important; }
  .aui { color-scheme: light; --aui-grund: #173F3F; --aui-text: #1F2A2A; --aui-grau: #5E6B6B; --aui-linie: #E4E0D8; --aui-sand: #F6F3EE;
    --aui-akzent: #C8693C; --aui-akzent-text: #A8532B; --aui-papier: #FFFFFF;
    --background: 0 0% 100%; --foreground: 180 15% 14%; --card: 0 0% 100%; --card-foreground: 180 15% 14%;
    --muted: 40 20% 95%; --muted-foreground: 180 6% 39%; --border: 40 15% 87%; --secondary: 40 20% 95%;
    -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .aui .nur-druck { display: block; }
  .aui .nur-schirm { display: none !important; }
  .aui .nur-druck-inline { display: inline; }
  .aui .nur-schirm-inline { display: none !important; }
  .aui .aui-blaetter { display: block !important; }
  .aui .aui-blatt { width: 297mm; height: 210mm; position: relative; border: 0; border-radius: 0; padding: 0; margin: 0 !important;
    break-after: page; break-inside: avoid; overflow: hidden; display: block; }
  .aui .aui-blatt:last-child { break-after: auto; }
  .aui .aui-kopf, .aui .aui-fuss { position: absolute; left: 18mm; right: 18mm; font-size: 8pt; }
  .aui .aui-kopf { top: 10mm; } .aui .aui-kopf svg { height: 4.6mm; }
  .aui .aui-fuss { bottom: 9mm; padding-top: 2.5mm; flex-wrap: nowrap; }
  .aui .aui-inhalt { position: absolute; left: 18mm; right: 18mm; top: 24mm; bottom: 17mm; gap: 4mm; overflow: hidden; }
  .aui h2.aui-aussage { font-size: 29pt; max-width: 230mm; }
  .aui .aui-unter { font-size: 10pt; }
  .aui .aui-text, .aui .aui-rot { font-size: 11pt; }
  .aui .aui-etikett, .aui .aui-noten, .aui .aui-legende { font-size: 8pt; }
  .aui .aui-abschnitt { font-size: 14pt; }
  .aui .aui-zahl { font-size: 24pt; }
  .aui .aui-uz { font-size: 9pt; }
  .aui .aui-kennzahlen { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5mm; }
  .aui .aui-kennzahlen.aui-stapel { grid-template-columns: minmax(0, 1fr); gap: 4mm; }
  .aui .aui-spalten { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 5mm 12mm; }
  .aui .aui-8-4 { grid-template-columns: minmax(0, 8fr) minmax(0, 4fr); } .aui .aui-7-5 { grid-template-columns: minmax(0, 7fr) minmax(0, 5fr); }
  .aui .aui-tabelle { font-size: 9.5pt; } .aui .aui-tabelle thead th { font-size: 8pt; padding: 1.4mm 2mm; } .aui .aui-tabelle td { padding: 1.2mm 2mm; }
  .aui .aui-anhang .aui-tabelle td { padding: .7mm 2mm; }
  .aui .aui-satzliste li { font-size: 9.5pt; padding: .8mm 0; }
  .aui .aui-termine li { grid-template-columns: 82mm minmax(0, 1fr) 40mm; padding: 1.5mm 0; font-size: 10.5pt; } .aui .aui-termine li > span:nth-child(2) { grid-row: auto; grid-column: auto; } .aui .aui-termine li > span:last-child { text-align: right; }
  .aui .aui-noten { flex: none; }
  .aui .aui-bild svg:not(.h-3) { max-height: var(--bild-hoehe, 118mm) !important; width: 100%; }
  /* Grundriss mit Planfuss (Kürzel, Schlüsselschnitt, Legende): das Bild lässt ihm 16 mm. */
  .aui .aui-bild .aui-grundriss svg:not(.h-3) { max-height: calc(var(--bild-hoehe, 118mm) - 16mm) !important; }
  .aui .aui-bild svg[data-teil="schluesselschnitt"] { width: 9mm !important; height: 11mm !important; max-height: 11mm !important; }
  .aui .aui-bild [data-teil="planfuss"] { margin-top: 1.5mm; }
  .aui .aui-bild [data-teil="geschosskuerzel"] { font-size: 16pt; }
  .aui .aui-bild [data-teil="legende"] { font-size: 8pt; }
  /* Situation: Legende rechts neben dem Plan, damit er im Massstab 1:500 Platz hat. */
  .aui .aui-situation figure { display: flex; align-items: flex-start; gap: 6mm; }
  .aui .aui-situation figcaption { flex: 0 0 70mm; }
  .aui .aui-situation figcaption ul { flex-direction: column; }
  /* Pläne im Massstab (Situation 1:500, Übersicht 1:10'000): genau so gross gedruckt, wie der Massstab sagt. */
  .aui .aui-bild svg.aui-massstaeblich { width: var(--druck-b) !important; height: var(--druck-h) !important; max-height: none !important; max-width: none !important; aspect-ratio: auto !important; }
  .aui sup.aui-fn { font-size: 8pt; vertical-align: 3pt; line-height: 0; }
  .aui .aui-bild img { max-height: var(--bild-hoehe, 118mm); object-fit: cover; }
  .aui .aui-muster > div { font-size: 9.5pt; } .aui .aui-muster i { width: 100%; height: 38mm; }
  .aui .aui-entwurf { font-size: 150pt; }
  .aui .aui-noten { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .3mm 8mm; }
  /* Füllbild: nimmt den Rest des Blatts (Jury 19. Dezember: Blätter halb leer). */
  .aui .aui-fuellbild { min-height: 0; height: var(--bild-hoehe, 92mm); overflow: hidden; }
  .aui .aui-fuellbild img { max-height: none; height: 100%; }
  /* Blätter, die eine Tabelle oder Grafik allein tragen, grösser und ruhiger gesetzt (19. Dezember: halb leer). */
  .aui .aui-tabelle.aui-gross { font-size: 12pt; } .aui .aui-tabelle.aui-gross td.r:not(.aui-lang) { white-space: nowrap; } .aui .aui-tabelle.aui-gross thead th { font-size: 9pt; padding: 2.4mm 3mm; } .aui .aui-tabelle.aui-gross td { padding: 3.2mm 3mm; }
  .aui .aui-wasserfall { margin-top: 1mm; } .aui .aui-wasserfall.space-y-2 > * + * { margin-top: 1.8mm; }
  .aui .aui-wasserfall > div { font-size: 12pt; grid-template-columns: 42mm minmax(0, 1fr) 32mm; } .aui .aui-wasserfall .h-5 { height: 6mm; }
  .aui .aui-variantenbalken { margin-top: 4mm; } .aui .aui-variantenbalken > div { font-size: 11pt; grid-template-columns: 60mm minmax(0, 1fr) 28mm; }
  .aui .aui-variantenbalken .aui-balken { height: 7mm; }
  .aui .aui-deck .aui-inhalt { top: 0; left: 0; right: 0; bottom: 0; gap: 0; }
  .aui .aui-deck .aui-bild { height: 148mm; overflow: hidden; background: var(--aui-sand); display: flex; align-items: center; justify-content: center; }
  .aui .aui-deck .aui-bild svg, .aui .aui-deck .aui-bild img { max-height: 148mm; height: 148mm; width: 100%; border-radius: 0; }
  .aui .aui-deck .aui-band { height: 62mm; border-radius: 0; padding: 9mm 18mm; }
  .aui .aui-deck .aui-band .aui-titel { font-size: 40pt; }
  .aui .aui-deck .aui-band .aui-uz { font-size: 10pt; } .aui .aui-deck .aui-band .aui-etikett { font-size: 8pt; }
  /* Fassadenschnitt im Druck 120 mm breit: Beschriftung über 7 pt (19. Dezember: vorher 5.3 pt). */
  .aui .aui-fassadenschnitt > div { grid-template-columns: 190mm minmax(0, 1fr) !important; }
  .aui .aui-fassadenschnitt > div > figure:first-child { display: grid; grid-template-columns: 118mm minmax(0, 1fr); column-gap: 4mm; align-items: start; }
  .aui .aui-fassadenschnitt > div > figure:first-child > svg { grid-row: 1 / span 3; }
  .aui .aui-fassadenschnitt > div > figure:first-child > * + * { margin-top: 0 !important; }
  .aui .aui-fassadenschnitt svg.max-w-\\[24rem\\] { max-width: none !important; }
  .aui .aui-fassadenschnitt ol, .aui .aui-fassadenschnitt li, .aui .aui-fassadenschnitt p { font-size: 8pt; }
  /* Angaben unter dem Schnitt A–A in zwei Spalten: einspaltig waren die letzten Zeilen und die Legende abgeschnitten (26. Dezember). */
  .aui .aui-schnitt-druck figcaption { columns: 2; column-gap: 8mm; font-size: 8pt; line-height: 1.3; }
  .aui .aui-schnitt-druck figcaption > p { break-inside: avoid; margin-top: 0 !important; margin-bottom: .8mm; }
  .aui [data-kapitel="Schnitt A–A"] .aui-inhalt { gap: 2mm; }
  /* Drei Sätze unter dem Wasserfall über die ganze Breite: schmal gesetzt schoben sie mit Abbruch die Fussnoten vom Blatt. */
  .aui [data-kapitel="Wirtschaftlichkeit"] .aui-text { max-width: 215mm; }
  .aui [data-steckbrief] .aui-tabelle td { padding: .7mm 2mm; } .aui [data-ziele] .aui-satzliste li { padding: .5mm 0; }
  .aui figure, .aui tr, .aui li { break-inside: avoid; }
}
`;
