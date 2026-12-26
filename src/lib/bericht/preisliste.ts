/**
 * Preisliste je Wohnung: der Erlös aus CALC, auf die gezeichneten Wohnungen verteilt.
 *
 * CALC bleibt massgebend: die Summe der Liste ist genau `Neubau.erloes`. Neu
 * ist nur die Verteilung, und die ist eine Annahme: eine Wohnung im Parterre
 * mit Garten etwas günstiger, je Obergeschoss etwas teurer, das Attika mit
 * Dachterrasse deutlich teurer. Die gezeichnete Hauptnutzfläche weicht von
 * der Formel in CALC ab; der Preis je m² der Liste darum auch, und der
 * Bericht sagt es.
 */
import type { Wohnung } from '@/lib/architekt/projekt/typen';

export const GESCHOSS_FAKTOR = { parterre: -0.03, jeGeschoss: 0.01, attika: 0.1 } as const;
export const PREISLISTE_QUELLE = 'Annahme: Parterre −3 %, je Obergeschoss +1 %, Attika +10 %, so verteilt, dass die Summe den Erlös aus CALC ergibt';

/** Der Zuschlag eines Geschosses: «Erdgeschoss», «2. Obergeschoss», «Attika», «Untergeschoss» (Sockel am Hang). */
export function geschossFaktor(geschoss: string): number {
  // Das Dachgeschoss unter der Schräge ist kein Attika mit Terrasse: ohne Zuschlag (Annahme).
  if (/dachgeschoss/i.test(geschoss)) return 1;
  if (/attika/i.test(geschoss)) return 1 + GESCHOSS_FAKTOR.attika;
  const og = /^(\d+)\. Obergeschoss/.exec(geschoss);
  if (og) return 1 + GESCHOSS_FAKTOR.jeGeschoss * Number(og[1]);
  return 1 + GESCHOSS_FAKTOR.parterre;
}

export interface PreisZeile { nr: string; haus: string; geschoss: string; zimmer: number; hnf: number; aussen: number; preis: number; jeM2: number }

/** Ganze Franken; was beim Runden bleibt, trägt die teuerste Wohnung, damit die Summe genau stimmt. */
export function preisliste(wohnungen: Wohnung[], erloes: number): PreisZeile[] {
  const gewicht = wohnungen.map(w => w.hnf * geschossFaktor(w.geschoss));
  const summe = gewicht.reduce((s, x) => s + x, 0);
  if (!wohnungen.length || summe <= 0 || !(erloes > 0)) return [];
  const zeilen = wohnungen.map((w, i) => {
    const preis = Math.round((erloes * gewicht[i]) / summe);
    return { nr: w.nr, haus: w.haus, geschoss: w.geschoss, zimmer: w.zimmer, hnf: w.hnf, aussen: w.balkon, preis, jeM2: 0 };
  });
  const rest = Math.round(erloes) - zeilen.reduce((s, z) => s + z.preis, 0);
  const teuerste = zeilen.reduce((m, z, i) => (z.preis > zeilen[m].preis ? i : m), 0);
  zeilen[teuerste].preis += rest;
  for (const z of zeilen) z.jeM2 = z.hnf > 0 ? z.preis / z.hnf : 0;
  return zeilen;
}
