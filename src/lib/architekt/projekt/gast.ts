/**
 * Der Flügel ohne eigenes Treppenhaus (docs/hausformen.md, Art «fluegel»): das Haupthaus («Wirt») hat sein Treppenhaus an der Fuge, der
 * Flügel («Gast») hängt am selben Geschosspodest. Seine Wohnungstür geht durch beide Mauern der Fuge, in jedem Geschoss an derselben
 * Stelle des Landesnetzes, auf die beide Grundrisse sie zeichnen.
 *
 * Wer zu wem gehört, steht am Baukörper (`erschliessung`); an welcher Stirn die Fuge liegt, rechnet `fugenVon` jedesmal aus den Häusern.
 *
 * Am Hang steht der Flügel oft besser ein halbes Geschoss tiefer (`halb`, 2. Januar 2027, Tägernhügel 7 in Maur: zwei Teile mit je einem Treppenhaus haben dort
 * keinen Platz für Wohnungen). Dann gehen seine Türen auf die Zwischenpodeste: sein Erdgeschoss liegt am Podest zwischen Keller und Erdgeschoss des Wirts,
 * sein Dachgeschoss an dem unter dem Dachgeschoss des Wirts. Ein Lift hält dort nicht: höchstens vier Wohnungen an der Treppe.
 * Alles hier nimmt Listen: ein Wirt darf mehrere Gäste haben (je einer an jeder Stirn, an der sein Podest liegt), und was zusammen an einer
 * Treppe hängt, ist eine Gruppe (`treppenVon`).
 */
import type { Punkt } from '@/lib/architekt/geometrie';
import type { Baukoerper } from '@/lib/architekt/typen';
import { achsen, fugenVon, KERN_TIEFE } from './index';
import { MASSE } from './katalog';
import type { Grundriss, Haus, Rechteck, Seite } from './typen';

export type Stirn = 'anfang' | 'ende';
const nah = (a: Punkt, b: Punkt) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01;
export const istGast = (k: Pick<Baukoerper, 'erschliessung'>) => k.erschliessung?.rolle === 'gast';
/** Ein Flügel, der am Hang ein halbes Geschoss tiefer steht: er hängt an den Zwischenpodesten und hat keinen Keller. */
export const istHalb = (k: Pick<Baukoerper, 'erschliessung'>) => k.erschliessung?.rolle === 'gast' && !!k.erschliessung.halb;
export const istWirt = (k: Pick<Baukoerper, 'erschliessung'>) => k.erschliessung?.rolle === 'wirt';
/** Das Haus, an dessen Treppe dieser Flügel hängt; undefined, wenn er keiner ist oder der Wirt fehlt. */
export const wirtVon = <K extends Baukoerper>(k: Baukoerper, alle: K[]): K | undefined => { const e = k.erschliessung; return e?.rolle === 'gast' ? alle.find(o => istWirt(o) && nah(o.mitte, e.wirt)) : undefined; };
/** Die Flügel, die an der Treppe dieses Hauses hängen. */
export const gaesteVon = <K extends Baukoerper>(k: Baukoerper, alle: K[]): K[] => (istWirt(k) ? alle.filter(o => o.erschliessung?.rolle === 'gast' && nah(o.erschliessung.wirt, k.mitte)) : []);

/** Ein Punkt des Landesnetzes im Achssystem eines Hauses. */
export function insHaus(k: Baukoerper): (p: Punkt) => Punkt {
  const { ex, ey } = achsen(k);
  return p => { const dx = p[0] - k.mitte[0], dy = p[1] - k.mitte[1]; return [dx * ex[0] + dy * ex[1] + k.laenge / 2, dx * ey[0] + dy * ey[1] + k.tiefe / 2]; };
}

/** An welcher Stirn dieses Hauses das andere angebaut ist, und von wo bis wo; null, wenn sie sich nicht Stirn an Stirn berühren. */
export function stirnFuge(k: Baukoerper, anderes: Baukoerper): { seite: Stirn; von: number; bis: number } | null {
  const f = fugenVon(k, [anderes]).filter(q => q.seite === 'anfang' || q.seite === 'ende').sort((a, b) => b.bis - b.von - (a.bis - a.von))[0];
  return f ? { seite: f.seite as Stirn, von: f.von, bis: f.bis } : null;
}

/**
 * Das Podest des Wirts, wie der Gast es an seiner Stirn sieht: `vorplatz` ist der Streifen quer zum Haus, in dem seine Wohnungstür liegen
 * muss (sein eigenes Achssystem, innerhalb seiner Mauern und der gemeinsamen Fuge), `s` die Richtung, in die seine Wohnung von dort läuft,
 * `podest` das ganze Podest des Wirts auf derselben Achse. Null, wo für die Tür kein Platz bleibt: dann geht dieser Flügel nicht.
 */
export function podestFuer(gast: Baukoerper, alle: Baukoerper[], wand: number): { vorplatz: [number, number]; podest: [number, number]; s: 1 | -1; seite: Stirn } | null {
  const wirt = wirtVon(gast, alle), f = wirt && stirnFuge(gast, wirt), w = wirt && stirnFuge(wirt, gast);
  if (!wirt || !f || !w) return null;
  const y1 = wand + KERN_TIEFE, x = w.seite === 'ende' ? wirt.laenge : 0, lok = insHaus(gast), netz = achsen(wirt).inLandesnetz;
  const [a, b] = (istHalb(gast) ? [wand, wand + MASSE.podest] : [y1 - MASSE.vorplatz, y1]).map(y => lok(netz([x, y]))[1]).sort((p, q) => p - q);
  const von = Math.max(a, wand, f.von), bis = Math.min(b, gast.tiefe - wand, f.bis);
  return bis - von < MASSE.tuer + 0.2 - 1e-9 ? null : { vorplatz: [von, bis], podest: [a, b], s: f.seite === 'anfang' ? 1 : -1, seite: f.seite };
}

/** Die Tür durch die Fuge, wie der Gast sie zeichnet: dieselbe Öffnung im Achssystem des Wirts. */
export function imWirt(wirt: Baukoerper, gast: Baukoerper, t: NonNullable<Grundriss['vomPodest']>, wand: number): { seite: Stirn; bei: number; wand: [number, number] } | null {
  const w = stirnFuge(wirt, gast);
  if (!w) return null;
  const bei = insHaus(wirt)(achsen(gast).inLandesnetz([t.seite === 'anfang' ? 0 : gast.laenge, t.bei]))[1];
  return { seite: w.seite, bei: Math.round(bei * 1000) / 1000, wand: w.seite === 'anfang' ? [0, wand] : [wirt.laenge - wand, wirt.laenge] };
}

/** Der Platz auf dem Podest des Wirts vor der Tür des Gasts, im Achssystem des Gasts: dort beginnt der Weg durch seine Wohnungen (begehbar.ts). */
export const vorFuge = (k: Pick<Baukoerper, 'laenge'>, t: NonNullable<Grundriss['vomPodest']>): Rechteck => (t.seite === 'anfang' ? { x0: -1, x1: 0, y0: t.bei - 0.7, y1: t.bei + 0.7 } : { x0: k.laenge, x1: k.laenge + 1, y0: t.bei - 0.7, y1: t.bei + 0.7 });

/**
 * Die Häuser eines Projekts nach Treppen: der Wirt mit seinen Gästen zusammen, jedes andere Haus allein. Lift, Zugänglichkeit und 900 m²
 * je Geschoss gelten für alles, was an einer Treppe hängt, nicht für einen Flügel allein.
 */
export function treppenVon<H extends Pick<Haus, 'koerper'>>(haeuser: H[]): H[][] {
  const ks = haeuser.map(h => h.koerper), zu = (h: H) => { const w = wirtVon(h.koerper, ks); return w ? haeuser[ks.indexOf(w)] : h; };
  return haeuser.filter(h => zu(h) === h).map(h => [h, ...haeuser.filter(o => o !== h && zu(o) === h)]);
}
/** Die Häuser an derselben Treppe wie dieses. */
export const anTreppe = <H extends Pick<Haus, 'koerper'>>(haeuser: H[], h: H): H[] => treppenVon(haeuser).find(g => g.includes(h)) ?? [h];
/** Wohnungen an der Treppe dieses Hauses, mit denen seiner Flügel. */
export const wohnungenJeTreppe = (haeuser: Haus[], h: Haus): number => anTreppe(haeuser, h).reduce((s, x) => s + x.grundrisse.reduce((t, g) => t + g.wohnungen.length, 0), 0);
/** Die Türen durch die Fuge an dieser Stirn, je Geschoss: beim Gast die vom Podest, beim Wirt die zu seinen Gästen. */
export const fugenTueren = (h: Pick<Haus, 'grundrisse'>, seite: Seite) => h.grundrisse.flatMap(g => [...(g.vomPodest ? [g.vomPodest] : []), ...(g.zuGaesten ?? [])].filter(t => t.seite === seite).map(t => ({ ...t, g })));
