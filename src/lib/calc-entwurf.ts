import { CALC_ANNAHMEN, type CalcAnnahmen, type ErloesQuelle, type VonHand } from '@/lib/calc';

/**
 * Der Entwurf einer Kalkulation nach dem roten Faden (Paket 5): oben Preis,
 * «Für das Angebot» und «Zur Prüfung einreichen»; die Tafeln darunter sind
 * eingeklappt und sagen in einer Zeile, was in ihnen steht. Die Zeilen
 * rechnen hier, damit ein Test sie ohne Seite prüfen kann.
 */

/** Felder, die der Ort von selbst setzt oder die nur andere Felder steuern: sie zählen nicht als «geändert». */
const VON_SELBST = new Set<keyof CalcAnnahmen>(['erloes', 'familieAus']);

/** Wie viele Annahmen ein Mensch geändert hat; der Erlös zählt nur, wenn er von Hand oder aus Inseraten kommt. */
export function annahmenGeaendert(a: CalcAnnahmen, hand: VonHand, erloes: ErloesQuelle): number {
  const grund = CALC_ANNAHMEN as unknown as Record<string, unknown>;
  const jetzt = a as unknown as Record<string, unknown>;
  let n = 0;
  for (const k of new Set([...Object.keys(grund), ...Object.keys(jetzt)])) {
    if (VON_SELBST.has(k as keyof CalcAnnahmen)) continue;
    const x = jetzt[k] ?? null, y = grund[k] ?? null;
    // Der Familienbonus ist nur geändert, wenn er von Hand an oder aus ist; 0 heisst «wie die Bauordnung».
    if (k === 'familienBonus' && !x && !y) continue;
    if (k === 'lage' && !x && !y) continue;
    if (x !== y) n++;
  }
  if (a.familieAus) n++;
  if (erloes.art === 'hand' || erloes.art === 'inserate') n++;
  if (hand.projektHnf) n++;
  if (hand.projektBaukosten) n++;
  return n;
}

export function annahmenKurz(a: CalcAnnahmen, hand: VonHand, erloes: ErloesQuelle): string {
  const n = annahmenGeaendert(a, hand, erloes);
  return n === 0 ? 'Standard' : `${n} geändert`;
}

export function nachbarnKurz(angekreuzt: number): string {
  return angekreuzt === 0 ? 'keine dazugenommen' : angekreuzt === 1 ? '1 Parzelle dazugenommen' : `${angekreuzt} Parzellen dazugenommen`;
}

/** Was unter «Bestand und Mieten» eingetragen ist. */
export function bestandKurz(hand: VonHand, gutachten: boolean, oereb: boolean): string {
  const teile = [
    gutachten && 'Gutachten',
    oereb && 'ÖREB-Auszug',
    hand.mietertragJahr && 'Mietertrag',
    hand.mieteHeute && 'Miete je m²',
    hand.wohnflaeche && 'Fläche',
    Object.keys(hand.wohnungMiete ?? {}).length > 0 && 'Mieten je Wohnung',
    (hand.vergleiche ?? []).some(v => v.flaeche > 0 && v.miete > 0) && 'Vergleichsmieten',
  ].filter(Boolean) as string[];
  return teile.length ? teile.join(', ') : 'nichts eingetragen';
}

export function zoneKurz(hand: VonHand, hatZiffer: boolean): string {
  if (hand.az != null || hand.vollgeschosse != null) return 'von Hand eingetragen';
  return hatZiffer ? 'Ziffer gelesen, nichts von Hand' : 'keine Ziffer: bitte eintragen';
}

/** Warum «Zur Prüfung einreichen» gesperrt ist, als Satz; null, wenn er geht. */
export function einreichenGesperrt(z: { laeuft: boolean; umfeldLaedt: boolean; nachbarnLaden: boolean; empfehlung: number | null }): string | null {
  if (z.laeuft) return 'Wird gespeichert …';
  // Gespeichert wird erst, wenn die Baukosten mit Lage und Gelände gerechnet sind.
  if (z.umfeldLaedt) return 'Lage und Gelände werden noch geladen …';
  if (z.nachbarnLaden) return 'Die Nachbarparzellen werden noch nach einem Projekt abgesucht …';
  if (z.empfehlung == null) return 'Noch keine Kaufpreisempfehlung: ohne Preis gibt es nichts zu prüfen.';
  return null;
}
