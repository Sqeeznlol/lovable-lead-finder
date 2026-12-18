/**
 * Das Treppenhaus mit Lift (Kern). Ein Kern ist 5.40 m breit: zwei Läufe
 * zu 1.20 m mit 0.20 m Auge (VKF 16-15 Ziff. 2.4.5), Wand, Lift im Schacht,
 * Wand, Installationsschacht. Die Läufe steigen quer zur Fassade von der
 * Rückseite her; das Geschosspodest liegt vorn, auf der Höhe der
 * Wohnungskorridore, und ist zugleich der Vorplatz vor Lift und
 * Wohnungstüren (1.40 × 1.70 m nach HFA).
 *
 * Steigung und Auftritt: 3.00 m Geschosshöhe in 18 Steigungen zu 16.7 cm
 * mit 29 cm Auftritt; Schrittmass 2s + a = 62.3 cm (bfu 2.007: 62 bis 65),
 * Steigung unter 17.5 cm (SIA 500). Zwei Läufe zu neun Steigungen.
 *
 * Der Kern steht in jedem Geschoss an derselben Stelle: vertikale
 * Fluchtwege dürfen nicht versetzt sein (VKF 16-15 Ziff. 2.5.1).
 */
import type { Punkt } from '@/lib/architekt/geometrie';
import { KERN_BREITE, KERN_BREITE_OHNE_LIFT, MASSE } from './katalog';
import { raum } from './raum';
import type { Kern, Raum } from './typen';

export const KERN_STEIGUNGEN = 18;
export const KERN_AUFTRITT = 0.29;

/** Wie tief der Kern von der Rückseite her mindestens ist: Podest, Lauf, Geschosspodest. */
export function kernTiefeMin(geschosshoehe: number): number {
  const lauf = (Math.ceil(KERN_STEIGUNGEN / 2) - 1) * KERN_AUFTRITT * (geschosshoehe / 3);
  return MASSE.podest + lauf + MASSE.vorplatz;
}

/**
 * Der Kern zwischen x0 und x0 + 5.40 (Achssystem des Hauses), von der inneren Rückwand `yHinten` bis `yVorn`.
 * `trage`: der Lift muss eine Krankentrage aufnehmen (BBV I § 40), der Schacht wird tiefer.
 */
export function kern(x0: number, yHinten: number, yVorn: number, geschosshoehe: number, trage: boolean, mitLift = true): Kern {
  const { laufBreite: lb, auge, kernWand: kw, liftBreite, schacht, vorplatz, podest } = MASSE;
  const liftT = trage ? MASSE.liftTiefeTrage : MASSE.liftTiefe;
  const xT1 = x0 + 2 * lb + auge;
  const xL0 = xT1 + kw, xL1 = xL0 + liftBreite, xS0 = xL1 + kw, xS1 = x0 + KERN_BREITE;
  const yV0 = yVorn - vorplatz;
  const yL1 = yV0 - kw, yL0 = Math.max(yHinten, yL1 - liftT);

  const steigungen = KERN_STEIGUNGEN, steigung = geschosshoehe / steigungen;
  const auftritt = KERN_AUFTRITT * (geschosshoehe / 3);
  const tritte = Math.ceil(steigungen / 2) - 1;
  const yP = yHinten + podest, yLauf = yP + tritte * auftritt;
  const laeufe: Kern['laeufe'] = [0, 1].map(i => {
    const a = x0 + i * (lb + auge), b = a + lb;
    const stufen: [Punkt, Punkt][] = [];
    for (let s = 0; s <= tritte; s++) stufen.push([[a, yP + s * auftritt], [b, yP + s * auftritt]]);
    // Lauflinie in der Mitte des Laufs, in Gehrichtung aufwärts: der erste Lauf vom Geschosspodest zum Zwischenpodest.
    const m = (a + b) / 2;
    const lauflinie: Punkt[] = i === 0 ? [[m, yLauf + 0.3], [m, yP - 0.35]] : [[m, yP - 0.35], [m, yLauf + 0.3]];
    return { stufen, lauflinie };
  });

  if (!mitLift) {
    const x1 = x0 + KERN_BREITE_OHNE_LIFT;
    const treppenhaus = raum('treppenhaus', 'Treppenhaus', [{ x0, y0: yHinten, x1, y1: yVorn }], 'VF');
    return { rahmen: { x0, y0: yHinten, x1, y1: yVorn }, treppenhaus, lift: null, nebenraeume: [], laeufe, steigungen, steigung, auftritt };
  }
  const treppenhaus = raum('treppenhaus', 'Treppenhaus', [
    { x0, y0: yHinten, x1: xT1, y1: yVorn },
    { x0: xT1, y0: yV0, x1: xS1, y1: yVorn },
  ], 'VF');
  const lift = raum('lift', 'Lift', [{ x0: xL0, y0: yL0, x1: xL1, y1: yL1 }], 'VF');
  const nebenraeume: Raum[] = [raum('schacht', 'Schacht', [{ x0: xS0, y0: yHinten, x1: xS1, y1: yL1 }], 'FF')];
  if (yL0 - kw - yHinten >= 0.6) nebenraeume.push(raum('technik', 'Technik', [{ x0: xL0, y0: yHinten, x1: xL1, y1: yL0 - kw }], 'FF'));
  return { rahmen: { x0, y0: yHinten, x1: xS1, y1: yVorn }, treppenhaus, lift, nebenraeume, laeufe, steigungen, steigung, auftritt };
}

/** Die Räume eines Kerns: Treppenhaus, Lift (wo einer ist), Schacht und Technik. */
export const kernRaeume = (c: Kern): Raum[] => [c.treppenhaus, ...(c.lift ? [c.lift] : []), ...c.nebenraeume];
