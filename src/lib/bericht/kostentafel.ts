/**
 * Kostentafel nach Stufe (docs/aui-learnings.md, Lücke 1, Regeln 72 bis 79):
 * Kostenstellen, Reserve als eigene Zeile, Genauigkeit der Stufe mit
 * Obergrenze, MWST und Baupreisindex mit Stand, «nicht enthalten», Honorar
 * bis Bauprojekt, Zuschläge für Hang und Tiefgarage.
 *
 * Grundlage sind die Zeilen aus `bkp()`, deren Summe genau die Baukosten aus
 * CALC ist. Julians Formel bleibt: was CALC nicht rechnet (Reserve, Abbruch,
 * Mehrkosten einer Projektschärfung), steht hier als eigene Zeile neben der
 * Summe, nie darin.
 */
import type { KostenZeile } from './bkp';
import { GENAUIGKEIT } from './bkp';

export type Art = 'berechnet' | 'annahme' | 'amtlich';
export interface TafelZeile { titel: string; betrag: number | null; art: Art; quelle: string }

export interface KostenTafel {
  stufe: string;
  genauigkeit: number;
  /** Kostenstellen, Summe = Baukosten aus CALC. */
  stellen: TafelZeile[];
  summe: number;
  /** Davon ausgewiesen, nicht zusätzlich. */
  davon: TafelZeile[];
  reserve: TafelZeile;
  /** Baukosten mit Reserve. */
  total: number;
  band: [number, number];
  /** Obergrenze = Total × (1 + Genauigkeit). */
  obergrenze: number;
  /** Mögliche Mehrkosten, nicht im Total. */
  zuschlaege: TafelZeile[];
  nichtEnthalten: TafelZeile[];
  mwst: TafelZeile;
  index: TafelZeile;
}

/** Stufen nach SIA 102 und ihre Genauigkeit (Regel 73; Beleg: Vergleichsprojekt, Broschüre S. 6, Sporthalle S. 15). */
export const STUFEN = [
  { stufe: 'Studie', genauigkeit: 0.25 },
  { stufe: 'Vorprojekt', genauigkeit: 0.15 },
  { stufe: 'Bauprojekt', genauigkeit: 0.1 },
  { stufe: 'Kostenvoranschlag', genauigkeit: 0.05 },
] as const;

/** Reserve: Annahme, Beleg Sporthalle 5.4 % des Totals (Regel 72). */
export const RESERVE = 0.05;
export const RESERVE_QUELLE = '5 % der Baukosten; Beleg: Vergleichsprojekt Sporthalle, Reserve 5.4 % des Totals; nicht in CALC';
/** Honorar bis Bauprojekt: Beleg Sporthalle 1.58 von 27.5 Mio.. */
export const HONORAR_BIS_BAUPROJEKT = 1.58 / 27.5;
/** Mehrkosten der Projektschärfung (Baugrund, Hang, Tiefgarage): Beleg +24 %. */
export const SCHAERFUNG = 0.24;
/** Nachgesehen am 19. Dezember 2026 bei der ESTV (Aktuell geltende Mehrwertsteuersätze). */
export const MWST = { satz: 0.081, quelle: 'ESTV, Normalsatz 8.1 %, nachgesehen am 19.12.2026' };
/** Nachgesehen am 19. Dezember 2026 beim BFS (Mitteilung vom 17.12.2026). */
export const BAUPREISINDEX = { wert: 101.8, stand: 'Oktober 2026', basis: 'Oktober 2025 = 100', quelle: 'BFS, Schweizerischer Baupreisindex, Mitteilung vom 17.12.2026, nachgesehen am 19.12.2026' };
/** Stand der Baukosten je m² in CALC: Julians Vorgabe vom 16. November. */
export const PREISSTAND = 'Vorgabe in CALC vom 16. November 2026';

const STELLE: Record<string, string> = { '1': 'Gebäude', '2': 'Gebäude', '2 UG': 'Gebäude', Z: 'Gebäude', '29': 'Honorare', '4': 'Umgebung', '5': 'Baunebenkosten' };

export function kostentafel(zeilen: KostenZeile[], a: { abbruch: number; garage: boolean; hang: number; stufe?: (typeof STUFEN)[number] }): KostenTafel | null {
  if (!zeilen.length) return null;
  const st = a.stufe ?? STUFEN[0];
  const summe = zeilen.reduce((s, z) => s + z.betrag, 0);
  const gruppen = new Map<string, { betrag: number; teile: string[] }>();
  for (const z of zeilen) {
    const name = STELLE[z.bkp] ?? 'Gebäude';
    const g = gruppen.get(name) ?? { betrag: 0, teile: [] };
    g.betrag += z.betrag; g.teile.push(`BKP ${z.bkp} ${z.titel}`);
    gruppen.set(name, g);
  }
  const stellen: TafelZeile[] = ['Gebäude', 'Umgebung', 'Baunebenkosten', 'Honorare'].filter(n => gruppen.has(n)).map(n => {
    const g = gruppen.get(n)!;
    const zuschlag = zeilen.some(z => z.bkp === 'Z' && STELLE[z.bkp] === n);
    return { titel: n, betrag: g.betrag, art: 'berechnet', quelle: `Baukosten aus CALC, aufgeteilt: ${g.teile.join(', ')}${zuschlag ? ' (Zuschläge berechnet von CALC)' : ''}; Richtanteile sind Annahmen` };
  });
  const davon: TafelZeile[] = [
    ...zeilen.filter(z => z.bkp === 'Z').map(z => ({ titel: z.titel, betrag: z.betrag, art: 'berechnet' as const, quelle: z.text })),
    { titel: 'Honorar bis Bauprojekt (SIA 102)', betrag: Math.round(summe * HONORAR_BIS_BAUPROJEKT), art: 'annahme', quelle: '5.7 % der Baukosten; Beleg: Vergleichsprojekt Sporthalle, 1.58 von 27.5 Mio.; in den Honoraren enthalten' },
  ];
  const reserve: TafelZeile = { titel: `Reserve ${Math.round(RESERVE * 100)} %`, betrag: Math.round(summe * RESERVE), art: 'annahme', quelle: RESERVE_QUELLE };
  const total = summe + (reserve.betrag ?? 0);
  const zuschlaege: TafelZeile[] = a.hang > 0 && a.garage
    ? [{ titel: 'Projektschärfung Hang mit Tiefgarage (möglich)', betrag: Math.round(summe * SCHAERFUNG), art: 'annahme', quelle: `+${Math.round(SCHAERFUNG * 100)} %; Beleg: Vergleichsprojekt, Broschüre S. 6, Schärfung um Baugrund, Hang und Tiefgarage; Risiko, nicht im Total` }]
    : [];
  const nichtEnthalten: TafelZeile[] = [
    { titel: 'Land (Kaufpreis)', betrag: null, art: 'annahme', quelle: 'Kaufpreis nach Prüfung festzulegen; siehe Wirtschaftlichkeit' },
    { titel: 'Abbruch des Bestands', betrag: a.abbruch > 0 ? a.abbruch : null, art: a.abbruch > 0 ? 'berechnet' : 'annahme', quelle: a.abbruch > 0 ? 'CALC, CHF 250 je m² Bestand; in CALC neben den Baukosten' : 'kein Bestand geladen' },
    { titel: 'Erschliessungs- und Anschlussgebühren', betrag: null, art: 'annahme', quelle: 'nach Gebührenordnung der Gemeinde, nicht nachgesehen' },
    { titel: 'Finanzierung und Bauzinsen', betrag: null, art: 'annahme', quelle: 'nicht gerechnet' },
    { titel: 'Künftige Teuerung', betrag: null, art: 'annahme', quelle: `nur benannt; Preisstand ${PREISSTAND}` },
  ];
  const mwst: TafelZeile = { titel: `MWST ${(MWST.satz * 100).toFixed(1)} %`, betrag: Math.round(total * MWST.satz), art: 'amtlich', quelle: `${MWST.quelle}. Ob die Baukosten je m² in CALC die MWST enthalten, sagt die Vorgabe nicht: der Betrag zeigt, was sie ausmacht, falls nicht` };
  const index: TafelZeile = { titel: `Baupreisindex ${BAUPREISINDEX.stand}: ${String(BAUPREISINDEX.wert)} (${BAUPREISINDEX.basis})`, betrag: null, art: 'amtlich', quelle: `${BAUPREISINDEX.quelle}; Preisstand der Baukosten: ${PREISSTAND}, keine Teuerung eingerechnet` };
  return {
    stufe: st.stufe, genauigkeit: st.genauigkeit, stellen, summe, davon, reserve, total,
    band: [Math.round(total * (1 - st.genauigkeit)), Math.round(total * (1 + st.genauigkeit))],
    obergrenze: Math.round(total * (1 + st.genauigkeit)),
    zuschlaege, nichtEnthalten, mwst, index,
  };
}

export { GENAUIGKEIT };
