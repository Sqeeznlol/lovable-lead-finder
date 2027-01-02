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
import type { Grundriss, Haus, Rechteck, Seite, Wohnung } from './typen';

export type Stirn = 'anfang' | 'ende';
const nah = (a: Punkt, b: Punkt) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01;
/** Ein Teil ohne eigenes Treppenhaus: ein Flügel am Podest nebenan oder ein Trakt. */
export const istGast = (k: Pick<Baukoerper, 'erschliessung'>) => k.erschliessung?.rolle === 'gast' || istTrakt(k);
/** Ein Teil, der zu einer Wohnung nebenan gehört (trakt.ts). */
export const istTrakt = (k: Pick<Baukoerper, 'erschliessung'>) => k.erschliessung?.rolle === 'trakt';
/** Ein Flügel, der am Hang ein halbes Geschoss tiefer steht: er hängt an den Zwischenpodesten und hat keinen Keller. */
export const istHalb = (k: Pick<Baukoerper, 'erschliessung'>) => k.erschliessung?.rolle === 'gast' && !!k.erschliessung.halb;
export const istWirt = (k: Pick<Baukoerper, 'erschliessung'>) => k.erschliessung?.rolle === 'wirt';
/** Das Haus, an dem dieser Teil hängt (Treppenhaus des Flügels, Wohnung des Trakts); undefined, wenn er keiner ist oder das Haus fehlt. */
export const wirtVon = <K extends Baukoerper>(k: Baukoerper, alle: K[]): K | undefined => { const e = k.erschliessung; return e && e.rolle !== 'wirt' ? alle.find(o => (e.rolle === 'trakt' ? o !== k && !istTrakt(o) : istWirt(o)) && nah(o.mitte, e.wirt)) : undefined; };
/** Die Flügel, die an der Treppe dieses Hauses hängen. */
export const gaesteVon = <K extends Baukoerper>(k: Baukoerper, alle: K[]): K[] => (istWirt(k) ? alle.filter(o => o.erschliessung?.rolle === 'gast' && nah(o.erschliessung.wirt, k.mitte)) : []);
/** Die Trakte, die zu Wohnungen dieses Hauses gehören. */
export const trakteVon = <K extends Baukoerper>(k: Baukoerper, alle: K[]): K[] => alle.filter(o => o.erschliessung?.rolle === 'trakt' && nah(o.erschliessung.wirt, k.mitte));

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

/** An welcher Seite dieses Hauses das andere angebaut ist, auch an einer Längsseite (Winkel); null, wenn sie sich nicht berühren. */
export function fugeMit(k: Baukoerper, anderes: Baukoerper): { seite: Seite; von: number; bis: number } | null {
  const f = fugenVon(k, [anderes]).sort((a, b) => b.bis - b.von - (a.bis - a.von))[0];
  return f ? { seite: f.seite, von: f.von, bis: f.bis } : null;
}
/** Eine Öffnung in der Aussenwand eines Hauses an der Seite `seite`, `bei` Meter entlang: wie eine Tür im Plan liegt. */
export const wandAn = (k: Pick<Baukoerper, 'laenge' | 'tiefe'>, seite: Seite, wand: number): [number, number] => (seite === 'anfang' || seite === 'hinten' ? [0, wand] : seite === 'ende' ? [k.laenge - wand, k.laenge] : [k.tiefe - wand, k.tiefe]);
/** Ein Punkt auf der Seite `seite` eines Hauses, `bei` Meter entlang, im Achssystem. */
export const punktAn = (k: Pick<Baukoerper, 'laenge' | 'tiefe'>, seite: Seite, bei: number): Punkt => (seite === 'anfang' ? [0, bei] : seite === 'ende' ? [k.laenge, bei] : seite === 'hinten' ? [bei, 0] : [bei, k.tiefe]);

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
export function imWirt(wirt: Baukoerper, gast: Baukoerper, t: NonNullable<Grundriss['vomPodest']>, wand: number): { seite: Seite; bei: number; wand: [number, number] } | null {
  const w = fugeMit(wirt, gast);
  if (!w) return null;
  const p = insHaus(wirt)(achsen(gast).inLandesnetz(punktAn(gast, t.seite, t.bei)));
  return { seite: w.seite, bei: Math.round(p[w.seite === 'anfang' || w.seite === 'ende' ? 1 : 0] * 1000) / 1000, wand: wandAn(wirt, w.seite, wand) };
}

/** Der Platz auf dem Podest des Wirts vor der Tür des Gasts, im Achssystem des Gasts: dort beginnt der Weg durch seine Wohnungen (begehbar.ts). */
export const vorFuge = (k: Pick<Baukoerper, 'laenge'>, t: NonNullable<Grundriss['vomPodest']>): Rechteck => (t.seite === 'anfang' ? { x0: -1, x1: 0, y0: t.bei - 0.7, y1: t.bei + 0.7 } : { x0: k.laenge, x1: k.laenge + 1, y0: t.bei - 0.7, y1: t.bei + 0.7 });

/**
 * Die Häuser eines Projekts nach Treppen: der Wirt mit seinen Gästen zusammen, jedes andere Haus allein. Lift, Zugänglichkeit und 900 m²
 * je Geschoss gelten für alles, was an einer Treppe hängt, nicht für einen Flügel allein.
 */
export function treppenVon<H extends Pick<Haus, 'koerper'>>(haeuser: H[]): H[][] {
  // Ein Trakt kann an einem Flügel hängen, der selbst an der Treppe nebenan hängt: gefragt wird bis zum Treppenhaus.
  const ks = haeuser.map(h => h.koerper), zu = (h: H): H => { const w = wirtVon(h.koerper, ks); return w ? zu(haeuser[ks.indexOf(w)]) : h; };
  return haeuser.filter(h => zu(h) === h).map(h => [h, ...haeuser.filter(o => o !== h && zu(o) === h)]);
}
/** Die Häuser an derselben Treppe wie dieses. */
export const anTreppe = <H extends Pick<Haus, 'koerper'>>(haeuser: H[], h: H): H[] => treppenVon(haeuser).find(g => g.includes(h)) ?? [h];
/** Wohnungen in diesem Haus: die Zimmer eines Trakts gehören zu einer Wohnung nebenan und zählen dort. */
export const wohnungenIn = (h: Pick<Haus, 'grundrisse'>): number => h.grundrisse.reduce((t, g) => t + g.wohnungen.filter(w => !w.teil).length, 0);
/** Wohnungen an der Treppe dieses Hauses, mit denen seiner Flügel. */
export const wohnungenJeTreppe = (haeuser: Haus[], h: Haus): number => anTreppe(haeuser, h).reduce((s, x) => s + wohnungenIn(x), 0);
/**
 * Alle Wohnungen des Projekts, jede einmal und ganz: was von einer im Trakt liegt (`Wohnung.teil`), steht bei ihr, mit Räumen und Flächen. Die Räume behalten das
 * Achssystem ihres Hauses: gezeichnet wird aus den Grundrissen, nie aus dieser Liste.
 */
export function ganzeWohnungen(haeuser: Pick<Haus, 'grundrisse'>[]): Wohnung[] {
  const alle = haeuser.flatMap(h => h.grundrisse.flatMap(g => g.wohnungen)), teile = new Map(alle.filter(w => w.teil).map(w => [w.nr, w]));
  return alle.filter(w => !w.teil).map(w => { const t = teile.get(w.nr); return t ? { ...w, raeume: [...w.raeume, ...t.raeume], hnf: w.hnf + t.hnf, nnf: w.nnf + t.nnf, vf: w.vf + t.vf, ausrichtung: [...new Set([...w.ausrichtung, ...t.ausrichtung])], fluchtweg: Math.max(w.fluchtweg, t.fluchtweg) } : w; });
}
/** Die Türen durch die Fuge an dieser Stirn, je Geschoss: beim Gast die vom Podest, beim Wirt die zu seinen Gästen. */
export const fugenTueren = (h: Pick<Haus, 'grundrisse'>, seite: Seite) => h.grundrisse.flatMap(g => [...(g.vomPodest ? [g.vomPodest] : []), ...(g.zuGaesten ?? [])].filter(t => t.seite === seite).map(t => ({ ...t, g })));
