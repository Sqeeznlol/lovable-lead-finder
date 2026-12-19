/**
 * Grobkosten nach BKP (Genauigkeit ±25 %, SIA 102): die Baukosten aus CALC, aufgeteilt.
 *
 * Die Summe ist genau `Neubau.baukosten`; Julians Vorgaben bleiben, wie sie
 * sind. Die Zuschläge, die CALC rechnet (Hang, Nähe zu Zürich, kleines
 * Projekt), stehen als eigene Zeilen; der Rest verteilt sich nach
 * Richtanteilen auf die Hauptgruppen. Die Richtanteile sind eine Annahme, nicht
 * für diesen Ort gemessen. Der Abbruch steht wie in CALC daneben, nicht darin.
 */
import type { Neubau } from '@/lib/calc';

export const BKP_ANTEILE = [
  { bkp: '1', titel: 'Vorbereitungsarbeiten', anteil: 0.03 },
  { bkp: '2', titel: 'Gebäude ohne Honorare', anteil: 0.7 },
  { bkp: '2 UG', titel: 'Tiefgarage und Keller', anteil: 0.05, garage: true },
  { bkp: '29', titel: 'Honorare', anteil: 0.12 },
  { bkp: '4', titel: 'Umgebung', anteil: 0.05 },
  { bkp: '5', titel: 'Baunebenkosten', anteil: 0.05 },
] as const;
export const BKP_QUELLE = 'Annahme: Richtanteile im Wohnungsbau (Vorbereitung 3 %, Gebäude 70 %, Tiefgarage 5 %, Honorare 12 %, Umgebung 5 %, Nebenkosten 5 %), nicht für diesen Ort gemessen';
export const GENAUIGKEIT = 0.25;

export interface KostenZeile { bkp: string; titel: string; betrag: number; art: 'berechnet' | 'annahme'; text: string }

export function bkp(n: Pick<Neubau, 'baukosten' | 'hnf' | 'kosten'>, mitGarage: boolean): KostenZeile[] {
  const k = n.kosten;
  const basis = k.vonHand ? n.baukosten : n.hnf * k.grund;
  const zeilen: KostenZeile[] = [];
  if (!k.vonHand) {
    const hang = basis * k.hang, zuerich = basis * (1 + k.hang) * k.zuerich;
    const klein = n.baukosten - basis - hang - zuerich;
    if (hang > 0.5) zeilen.push({ bkp: 'Z', titel: `Zuschlag Hang ${Math.round(k.hang * 100)} %`, betrag: hang, art: 'berechnet', text: 'CALC, Steigung des Geländes' });
    if (zuerich > 0.5) zeilen.push({ bkp: 'Z', titel: `Zuschlag Nähe zu Zürich ${Math.round(k.zuerich * 100)} %`, betrag: zuerich, art: 'berechnet', text: 'CALC, Luftlinie zum Hauptbahnhof' });
    // Der Zuschlag für kleine Projekte nimmt auch das Runden der Baukosten je m² in CALC auf.
    if (Math.abs(klein) > 0.5) zeilen.push({ bkp: 'Z', titel: k.klein > 0 ? `Zuschlag kleines Projekt ${Math.round(k.klein * 100)} %` : 'Rundung CALC', betrag: klein, art: 'berechnet', text: 'CALC, unter CHF 10 Mio. Baukosten (Julian, 18. November)' });
  }
  const teile = BKP_ANTEILE.filter(t => mitGarage || !('garage' in t));
  const summe = teile.reduce((s, t) => s + t.anteil, 0);
  const verteilt = teile.map(t => ({ bkp: t.bkp, titel: t.titel, betrag: Math.round((basis * t.anteil) / summe), art: 'annahme' as const, text: BKP_QUELLE }));
  // Was beim Runden bleibt, trägt das Gebäude: die Summe ist genau die Zahl aus CALC.
  const ohne = zeilen.reduce((s, z) => s + z.betrag, 0) + verteilt.reduce((s, z) => s + z.betrag, 0);
  verteilt[1].betrag += n.baukosten - ohne;
  return [...verteilt, ...zeilen];
}
