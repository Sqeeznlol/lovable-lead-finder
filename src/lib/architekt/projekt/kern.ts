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
 * Steigung unter 17.5 cm (SIA 500). Zwei Läufe zu neun Steigungen. Niedrigere Geschosse (am Hang, volumen.ts) bis
 * 2.80 m gehen in 16 Steigungen; der Auftritt wird nie kleiner als 29 cm (vorher schrumpfte er mit der Geschosshöhe
 * auf 27.6 cm, unter die 28 cm der SIA 500).
 *
 * Der Kern steht in jedem Geschoss an derselben Stelle: vertikale
 * Fluchtwege dürfen nicht versetzt sein (VKF 16-15 Ziff. 2.5.1).
 */
import type { Punkt } from '@/lib/architekt/geometrie';
import { KERN_BREITE, KERN_BREITE_OHNE_LIFT, MASSE } from './katalog';
import { raum } from './raum';
import type { Kern, Raum, Rechteck } from './typen';

export const KERN_STEIGUNGEN = 18;
export const KERN_AUFTRITT = 0.29;
const STEIGUNG_MAX = 0.175;
/** Zahl der Steigungen von Geschoss zu Geschoss: 18, bei niedrigen Geschossen 16, sonst so viele, wie 17.5 cm verlangen. */
export const steigungenFuer = (gh: number) => (gh <= 16 * STEIGUNG_MAX + 1e-9 ? 16 : Math.max(KERN_STEIGUNGEN, 2 * Math.ceil(gh / STEIGUNG_MAX / 2 - 1e-9)));
/** Auftritt aus dem Schrittmass 62.3 cm, so tief, wie der Kern es zulässt. */
const auftrittFuer = (gh: number, n: number) => Math.max(KERN_AUFTRITT, Math.min((MASSE.zimmerTiefe + MASSE.wandLeicht + MASSE.korridor - MASSE.podest - MASSE.vorplatz) / (n / 2 - 1), 2 / 6 + KERN_AUFTRITT - (2 * gh) / n));

/** Wie tief der Kern von der Rückseite her mindestens ist: Podest, Lauf, Geschosspodest. */
export function kernTiefeMin(geschosshoehe: number): number {
  const n = steigungenFuer(geschosshoehe), lauf = (n / 2 - 1) * auftrittFuer(geschosshoehe, n);
  return MASSE.podest + lauf + MASSE.vorplatz;
}

/**
 * Der Kern zwischen x0 und x0 + 5.40 (Achssystem des Hauses), von der inneren Rückwand `yHinten` bis `yVorn`.
 * `ersterLauf`: Steigungen bis zum Zwischenpodest (sonst die Hälfte); unter dem Schrägdach eine weniger, dann liegt das Podest eine
 * Stufe tiefer und der Kopf hat Platz (24. Dezember, Maur: 1.99 m über dem Podest).
 * `trage`: der Lift muss eine Krankentrage aufnehmen (BBV I § 40), der Schacht wird tiefer.
 */
export function kern(x0: number, yHinten: number, yVorn: number, geschosshoehe: number, trage: boolean, mitLift = true, ersterLauf = steigungenFuer(geschosshoehe) / 2): Kern {
  const { laufBreite: lb, auge, kernWand: kw, liftBreite, schacht, vorplatz, podest } = MASSE;
  const liftT = trage ? MASSE.liftTiefeTrage : MASSE.liftTiefe;
  const xT1 = x0 + 2 * lb + auge;
  const xL0 = xT1 + kw, xL1 = xL0 + liftBreite, xS0 = xL1 + kw, xS1 = x0 + KERN_BREITE;
  const yV0 = yVorn - vorplatz;
  const yL1 = yV0 - kw, yL0 = Math.max(yHinten, yL1 - liftT);

  const steigungen = steigungenFuer(geschosshoehe), steigung = geschosshoehe / steigungen;
  const auftritt = auftrittFuer(geschosshoehe, steigungen);
  const yP = yHinten + podest, ungleich = ersterLauf === steigungen / 2 ? {} : { podestAnteil: ersterLauf / steigungen };
  const laeufe: Kern['laeufe'] = [ersterLauf, steigungen - ersterLauf].map((n, i) => {
    const tritte = n - 1, yLauf = yP + tritte * auftritt;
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
    return { rahmen: { x0, y0: yHinten, x1, y1: yVorn }, treppenhaus, lift: null, nebenraeume: [], laeufe, steigungen, steigung, auftritt, ...ungleich };
  }
  const treppenhaus = raum('treppenhaus', 'Treppenhaus', [
    { x0, y0: yHinten, x1: xT1, y1: yVorn },
    { x0: xT1, y0: yV0, x1: xS1, y1: yVorn },
  ], 'VF');
  const lift = raum('lift', 'Lift', [{ x0: xL0, y0: yL0, x1: xL1, y1: yL1 }], 'VF');
  const nebenraeume: Raum[] = [raum('schacht', 'Schacht', [{ x0: xS0, y0: yHinten, x1: xS1, y1: yL1 }], 'FF')];
  if (yL0 - kw - yHinten >= 0.6) nebenraeume.push(raum('technik', 'Technik', [{ x0: xL0, y0: yHinten, x1: xL1, y1: yL0 - kw }], 'FF'));
  return { rahmen: { x0, y0: yHinten, x1: xS1, y1: yVorn }, treppenhaus, lift, nebenraeume, laeufe, steigungen, steigung, auftritt, ...ungleich };
}

/**
 * Wie die Treppe in einem Geschoss gezeichnet wird. Wo sie weitergeht, zeigt jeder Lauf mit einem Pfeil nach oben. Im obersten
 * Geschoss sieht man auf die Läufe, die von unten kommen: ein Zug vom Podest hinab, «ab», und vor dem Loch ein Geländer (Abnahme
 * 25. Dezember: der Plan zeigte dort einen Lauf nach oben, der nirgends hinführt).
 */
export function treppenZug(c: Kern, letztes: boolean): { linien: Punkt[][]; gelaender: [Punkt, Punkt] | null; ab: Punkt | null } {
  if (!letztes) return { linien: c.laeufe.map(l => l.lauflinie), gelaender: null, ab: null };
  // Das Geländer steht am Rand des Lochs: unter dem Schrägdach ist der zweite Lauf länger als der erste.
  const [a, b] = c.laeufe, loch = treppenloch(c), y = loch.y1, xs = a.stufen[0].map(p => p[0]);
  const linie = [...[...b.lauflinie].reverse(), ...[...a.lauflinie].reverse()];
  return { linien: [linie], gelaender: [[Math.min(...xs), y], [Math.max(...xs), y]], ab: [linie[0][0], Math.min(linie[0][1] + 0.35, loch.y1 + 0.5)] };
}
/** Ob über diesem Geschoss keines mit Treppenhaus mehr liegt; im Flügel ohne Treppenhaus (gast.ts): keines mehr. */
export const letztesGeschoss = (h: { grundrisse: { geschoss: { von: number }; kerne: Kern[] }[] }, g: { geschoss: { von: number } }) => !h.grundrisse.some(x => x.geschoss.von > g.geschoss.von + 0.01 && (x.kerne.length || !h.grundrisse.some(y => y.kerne.length)));

/** Die Räume eines Kerns: Treppenhaus, Lift (wo einer ist), Schacht und Technik. */
export const kernRaeume = (c: Kern): Raum[] => [c.treppenhaus, ...(c.lift ? [c.lift] : []), ...c.nebenraeume];

/** Das Treppenloch: Läufe und Zwischenpodest. Dort ist auf der Höhe des Geschosses kein Boden. */
export function treppenloch(c: Kern): Rechteck {
  const xs = c.laeufe.flatMap(l => l.stufen.flatMap(s => [s[0][0], s[1][0]])), ys = c.laeufe.flatMap(l => l.stufen.flatMap(s => [s[0][1], s[1][1]]));
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: c.rahmen.y0, y1: Math.max(...ys) };
}
