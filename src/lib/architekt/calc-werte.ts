/**
 * Marge und höchster Landpreis für die Variantenkarten, übernommen aus einer
 * gespeicherten CALC-Kalkulation (19. Dezember, Julian nach cubarc.at). Hier
 * wird nichts gerechnet: CALC rechnet die Parzelle mit Julians Formel, nicht
 * die einzelne Variante. Darum gelten die zwei Zahlen für alle Karten gleich,
 * und die Karte sagt das. Ohne Kalkulation: keine Zahl, sondern «aus CALC laden».
 *
 * Welcher Weg zählt, wie im Aui-Bericht (`weg` in lib/bericht/index.ts): der,
 * der den Preis bestimmt; beim Bestand der Neubau, der das Land bewertet.
 */
import type { Bewertung } from '@/lib/calc';

export interface CalcWerte {
  /** Was der Entwickler vom Erlös behält, CHF (CALC «Gewinn»). */
  marge: number | null;
  /** Der Wert vor Abschlag, CHF: was das Land höchstens kostet (CALC «Wert»). */
  landHoechst: number | null;
  /** Woher, als Satz für die Fussnote. */
  herkunft: string;
}

const WEG = { neubau: 'Neubau zum Verkaufen', miete: 'Neubau zum Vermieten', bestand: 'Bestand' } as const;

export function calcWerte(k: { ergebnis: Bewertung | null; geaendert_am: string } | null | undefined): CalcWerte | null {
  const b = k?.ergebnis;
  if (!b) return null;
  const weg = b.massgebend === 'miete' ? b.neubauMiete : b.neubau ?? b.neubauMiete;
  return {
    marge: weg ? weg.gewinn : null,
    landHoechst: b.wert,
    herkunft: `CALC, gespeicherte Kalkulation vom ${new Date(k!.geaendert_am).toLocaleDateString('de-CH')}, ${b.massgebend ? WEG[b.massgebend] : 'kein Weg'}; für die Parzelle gerechnet, nicht je Variante`,
  };
}
