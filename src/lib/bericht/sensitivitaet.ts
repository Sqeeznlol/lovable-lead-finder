/**
 * Sensitivität: was der Wert aus CALC tut, wenn Fläche, Preis oder Baukosten um 10 % abweichen.
 *
 * Gerechnet wird immer mit `bewerten()` selbst, mit geänderten Eingaben: die
 * Fläche als Projektfläche von Hand, der Preis je m² in den Annahmen, die
 * Baukosten je m² beider Neubauwege in den Annahmen. Nie mit einer Kopie der Formel. Die
 * Mitte ist die Bewertung selbst.
 */
import { bewerten, type Bewertung, type CalcEingabe } from '@/lib/calc';

export const SCHRITTE = [-0.1, 0, 0.1] as const;

export interface Sensitivitaet {
  /** Zeilen: Fläche −10/0/+10 %; Spalten: Preis je m² −10/0/+10 %. */
  feld: (number | null)[][];
  /** Baukosten −10/0/+10 %, Fläche und Preis wie in CALC. */
  baukosten: (number | null)[];
}

export function sensitivitaet(e: CalcEingabe, b: Bewertung): Sensitivitaet | null {
  const n = b.neubau;
  if (!n || b.wert == null) return null;
  const wert = (flaeche: number, preis: number, kosten: number): number | null => {
    if (!flaeche && !preis && !kosten) return b.wert;
    const hand = { ...e.hand };
    if (flaeche) hand.projektHnf = n.hnf * (1 + flaeche);
    // Baukosten beider Neubauwege (Verkauf je m² HNF, Vermieten je m²): eine Projektzahl von Hand gälte für beide
    // gleich und nähme dem Anleger seine eigenen 6'500 (am 19. Dezember so gesehen: +10 % ergab die Hälfte).
    const annahmen = { ...e.annahmen,
      ...(preis ? { erloes: e.annahmen.erloes * (1 + preis) } : {}),
      ...(kosten ? { baukostenHnf: n.baukostenJeM2 * (1 + kosten), baukostenMiete: e.annahmen.baukostenMiete * (1 + kosten) } : {}) };
    return bewerten({ ...e, hand, annahmen }).wert;
  };
  return {
    feld: SCHRITTE.map(f => SCHRITTE.map(p => wert(f, p, 0))),
    baukosten: SCHRITTE.map(k => wert(0, 0, k)),
  };
}
