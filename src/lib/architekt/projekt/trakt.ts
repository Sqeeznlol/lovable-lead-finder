/**
 * Der Trakt: ein Teil des Hauses, der zu einer Wohnung nebenan gehört (docs/hausformen.md, Abschnitt 7). Er hat weder Treppenhaus noch
 * Wohnungstür: durch die Fuge führt eine Tür vom Korridor oder Wohnen der Wohnung in einen Gang, an dem Zimmer, Bad und Nebenräume liegen.
 * So bekommt ein kleines Haus eine Form, ohne dass eine Wohnung mehr einen Lift verlangt, und in einem grösseren wird aus zwei halben
 * Wohnungen eine ganze.
 *
 * Gesucht wird die Lage der Räume im Rechteck des Trakts: der Gang läuft von der Tür in die Tiefe, hinten und vorn liegt je eine Zeile,
 * am Ende ein Zimmer über die ganze Tiefe, oder das letzte Zimmer einer Zeile nimmt, was vom Gang übrig bleibt. Masse wie in raeume.ts.
 */
import { MASSE } from './katalog';
import { raum, rechteckM2, R } from './raum';
import type { Raum, Rechteck, Seite, Tuer } from './typen';

const { wandLeicht: WL } = MASSE;
const r3 = (n: number) => Math.round(n * 1000) / 1000;
/** Masse des Trakts, Meter und m² (Annahmen wie in raeume.ts): Zimmer nach Mass, ab 12 m² zählt es ganz. */
export const TRAKT = { zimmerBis: 20, zimmerGut: 12, endeBis: 24, tief: 3.0, tiefBis: 5.2, flach: MASSE.badTiefe, badBis: 7.6, reduitBis: 8, gangRand: 0.9 } as const;
/** Was ein Zimmer und ein Bad mehr neben der Fläche wert sind, m² Hauptnutzfläche (Annahme, für die Wahl unter Lagen). */
const WERT = { zimmer: 6, bad: 9, klein: 4 } as const;

export interface TraktPlan { raeume: Raum[]; tueren: Tuer[]; zimmer: number; bad: boolean; wert: number }
type Zelle = { art: 'zimmer' | 'bad' | 'dusche' | 'reduit'; u0: number; u1: number };

/** Was eine Zeile der Tiefe `d` auf der Länge `l` aufnimmt, von der Fuge an. */
function zeilen(d: number, l: number): Zelle[][] {
  const aus: Zelle[][] = [];
  const reihe = (xs: { art: Zelle['art']; b: number }[]) => { let u = 0; aus.push(xs.map(x => { const z = { art: x.art, u0: u, u1: u + x.b }; u += x.b + WL; return z; })); };
  if (d >= TRAKT.tief - 1e-6) {
    if (d > TRAKT.tiefBis) return aus;
    // Zimmer nebeneinander, vor ihnen vielleicht ein Bad oder ein Reduit mit dem langen Mass quer zum Gang.
    for (const vor of [[], [{ art: 'bad' as const, b: 1.8 }], [{ art: 'dusche' as const, b: 1.3 }], [{ art: 'reduit' as const, b: 1.4 }]]) {
      const fest = vor.reduce((s, x) => s + x.b + WL, 0);
      if (vor.length && vor[0].b * d > TRAKT.badBis) continue;
      for (let k = vor.length ? 0 : 1; k <= 3; k++) {
        const rest = l - fest + (k ? 0 : WL);
        if (!k) { if (rest < 0.01 && rest > -0.01) reihe(vor); continue; }
        const b = (rest - (k - 1) * WL) / k;
        if (b < MASSE.zimmerBreiteMin - 1e-6 || b * d < 10 || b * d > TRAKT.zimmerBis) continue;
        reihe([...vor, ...Array.from({ length: k }, () => ({ art: 'zimmer' as const, b }))]);
      }
    }
    return aus;
  }
  if (d < TRAKT.flach - 1e-6) return aus;
  const bb = MASSE.badBreite;
  // Flache Zeile: Bad an der Fuge, daneben Dusche und Reduit; was für einen Raum zu schmal ist, gehört dem Nachbarn.
  for (const mitBad of [true, false]) for (const mitDusche of [false, true]) {
    const xs: { art: Zelle['art']; b: number }[] = [];
    let rest = l;
    if (mitBad) { if (rest < bb - 1e-6) continue; xs.push({ art: 'bad', b: bb }); rest -= bb + WL; }
    if (mitDusche) { if (rest < 1.3) continue; xs.push({ art: 'dusche', b: 1.3 }); rest -= 1.3 + WL; }
    if (rest >= MASSE.reduitBreite - 1e-6) { if (rest * d > TRAKT.reduitBis) continue; xs.push({ art: 'reduit', b: rest }); }
    else if (xs.length && rest > -WL + 1e-6) { const x = xs[xs.length - 1]; x.b += rest + WL; if (x.b * d > TRAKT.badBis) continue; }
    else if (!xs.length) continue;
    reihe(xs);
  }
  return aus;
}
const NAME = { zimmer: 'Zimmer', bad: 'Bad', dusche: 'Dusche/WC', reduit: 'Reduit' } as const;

/**
 * Die Pläne für das Rechteck `band`, die besten zuerst, je Zimmerzahl und mit oder ohne Bad nur der beste. `s`: in welche Richtung der Trakt
 * von der Fuge aus läuft; `bei`: Mitte der Tür entlang der Fuge. `hoechstens`: so viele Zimmer. `hoch`: ob eine Tür unter der Schräge Platz hat.
 */
export function traktPlaene(band: Rechteck, s: 1 | -1, bei: number, hoechstens = 4, hoch?: (t: Tuer) => boolean): TraktPlan[] {
  const W = band.x1 - band.x0, ya = band.y0, yb = band.y1, k0 = bei - MASSE.korridor / 2, k1 = bei + MASSE.korridor / 2;
  const beste = new Map<string, TraktPlan>();
  // Ein kurzer Trakt ist ein einziges Zimmer: die Tür durch die Fuge ist seine Zimmertür.
  const ganz = rechteckM2(band);
  if (ganz >= 10 && ganz <= TRAKT.endeBis && Math.min(W, yb - ya) >= TRAKT.tief - 1e-6) beste.set('1false', { raeume: [raum('zimmer', 'Zimmer', [{ ...band }], 'HNF')], tueren: [], zimmer: 1, bad: false, wert: ganz + WERT.zimmer });
  if (k0 < ya - 0.005 || k1 > yb + 0.005) return [...beste.values()];
  const X = (u: number) => r3(s === 1 ? band.x0 + u : band.x1 - u), U = (u0: number, y0: number, u1: number, y1: number): Rechteck => R(X(u0), y0, X(u1), y1);
  const d = [k0 - WL - ya, yb - k1 - WL];
  // Was neben dem Gang für eine Zeile zu schmal ist, gehört zum Gang; mehr als 0.90 m davon ist ein schlechter Plan.
  const rand = d.map(x => (x >= TRAKT.flach - 1e-6 ? 0 : Math.max(0, x + WL)));
  if (rand.some(x => x > TRAKT.gangRand)) return [...beste.values()];
  const y0 = k0 - rand[0], y1 = k1 + rand[1], mitZeile = [rand[0] === 0 && d[0] > 0, rand[1] === 0 && d[1] > 0];
  const nimm = (zs: Zelle[][], g: number, ende: [number, number] | null, rest: 0 | 1 | null) => {
    const raeume: Raum[] = [], tueren: Tuer[] = [];
    let wert = 0, zimmer = 0, bad = false;
    for (const r of [0, 1] as const) for (const [i, z] of zs[r].entries()) {
      const [a, b] = r ? [k1 + WL, yb] : [ya, k0 - WL], teile = [U(z.u0, a, z.u1, b)];
      // Was vom Gang übrig ist, nimmt das letzte Zimmer der Zeile.
      if (rest === r && i === zs[r].length - 1) { if (z.art !== 'zimmer') return; teile.push(r ? U(g + WL, y0, z.u1, a) : U(g + WL, b, z.u1, y1)); }
      const m2 = teile.reduce((t, q) => t + rechteckM2(q), 0), breit = z.art === 'zimmer' ? MASSE.tuerZimmer : z.art === 'bad' ? MASSE.tuerZimmer : 0.7;
      if (z.art === 'zimmer' && m2 > TRAKT.endeBis) return;
      const bis = Math.min(z.u1, g), mitte = z.art === 'zimmer' ? z.u0 + 0.15 + breit / 2 : z.u0 + Math.min((bis - z.u0) / 2, 0.65);
      if (mitte + breit / 2 + 0.1 > bis + 1e-6) return;
      raeume.push(raum(z.art, NAME[z.art], teile, z.art === 'zimmer' ? 'HNF' : 'NNF'));
      tueren.push({ achse: 'x', bei: X(mitte), wand: r ? [r3(k1), r3(k1 + WL)] : [r3(k0 - WL), r3(k0)], breite: breit, auf: r ? 1 : -1 });
      if (z.art === 'zimmer') { zimmer++; wert += m2 + WERT.zimmer - (m2 < TRAKT.zimmerGut ? WERT.klein : 0); }
      if (z.art === 'bad') bad = true;
    }
    if (ende) {
      const q = U(ende[0], ya, ende[1], yb), m2 = rechteckM2(q);
      raeume.push(raum('zimmer', 'Zimmer', [q], 'HNF'));
      const w0 = X(g), w1 = X(g + WL);
      tueren.push({ achse: 'y', bei: r3(bei), wand: [Math.min(w0, w1), Math.max(w0, w1)], breite: MASSE.tuerZimmer, auf: s });
      zimmer++; wert += m2 + WERT.zimmer;
    }
    // Eine zweite Dusche neben der ersten braucht niemand: dann ist es ein Reduit.
    if (!zimmer || zimmer > hoechstens || raeume.filter(r => r.art === 'dusche').length > 1 || (hoch && !tueren.every(hoch))) return;
    raeume.push(raum('korridor', 'Gang', [U(0, y0, g, y1)], 'VF'));
    wert += bad ? WERT.bad : 0;
    const name = `${zimmer}${bad}`, da = beste.get(name);
    if (!da || wert > da.wert + 1e-9) beste.set(name, { raeume, tueren, zimmer, bad, wert });
  };
  const je = (l: number) => [0, 1].map(r => (mitZeile[r] ? zeilen(d[r], l) : [[]]));
  // Ein Zimmer über die ganze Tiefe am Ende.
  for (let e = MASSE.zimmerBreiteMin; e <= W - 1.2 - WL + 1e-6 && e * (yb - ya) <= TRAKT.endeBis; e += 0.3) {
    if (e * (yb - ya) < 10) continue;
    const g = W - e - WL, [h, v] = je(g);
    for (const a of h) for (const b of v) nimm([a, b], g, [g + WL, W], null);
  }
  const [h, v] = je(W);
  for (const a of h) for (const b of v) {
    nimm([a, b], W, null, null);
    // Der Gang endet hinter der letzten Tür; den Rest nimmt das letzte Zimmer hinten oder vorn.
    const g = Math.max(...[a, b].map(z => (z.length ? z[z.length - 1].u0 + 1.15 : 0)));
    if (W - g - WL >= 0.8) for (const r of [0, 1] as const) if ((r ? b : a).length) nimm([a, b], g, null, r);
  }
  return [...beste.values()].sort((a, b) => b.wert - a.wert);
}

/** Wo die Öffnung zum Trakt in den Mauern einer Wohnung liegt: an der Stirn `bei` Meter quer zum Haus, an einer Längsseite `bei` Meter entlang. */
export interface TraktTuer { seite: Seite; bei: number }
/**
 * Die Öffnung zum Trakt in der Aussenwand: dahinter muss der Korridor der Wohnung oder ihr Wohnen liegen, so breit wie die Tür und 5 cm daneben.
 * `kante`: Innenkante dieser Wand, `wand`: ihre Dicke. Das Blatt hängt im Trakt.
 */
export function tuerInDenTrakt(p: { raeume: Raum[] }, t: TraktTuer, kante: number, wand: number): Tuer | null {
  const von = t.bei - MASSE.tuer / 2 - 0.05, bis = t.bei + MASSE.tuer / 2 + 0.05, stirn = t.seite === 'anfang' || t.seite === 'ende', plus = t.seite === 'ende' || t.seite === 'vorn';
  const an = (q: Rechteck) => Math.abs((t.seite === 'ende' ? q.x1 : t.seite === 'anfang' ? q.x0 : t.seite === 'vorn' ? q.y1 : q.y0) - kante) < 0.01, laengs = (q: Rechteck) => (stirn ? [q.y0, q.y1] : [q.x0, q.x1]);
  const geht = p.raeume.some(r => (r.art === 'korridor' || r.art === 'wohnen') && r.teile.some(q => an(q) && laengs(q)[0] <= von + 1e-6 && laengs(q)[1] >= bis - 1e-6));
  return geht ? { achse: stirn ? 'y' : 'x', bei: r3(t.bei), wand: plus ? [r3(kante), r3(kante + wand)] : [r3(kante - wand), r3(kante)], breite: MASSE.tuer, auf: plus ? 1 : -1, ohneBlatt: true } : null;
}

/** Hauptnutzfläche des besten Trakts mit diesen Aussenmassen, m², wo immer seine Tür liegt; 0: darin gehen keine Zimmer auf. Für die Suche (formen.ts). */
export function traktHnf(laenge: number, tiefe: number, wand: number): number {
  const key = `${laenge.toFixed(2)}|${tiefe.toFixed(2)}|${wand}`;
  let n = TRAKT_HNF.get(key);
  if (n === undefined) {
    n = 0;
    const band: Rechteck = { x0: wand, y0: wand, x1: laenge - wand, y1: tiefe - wand };
    for (let bei = band.y0 + MASSE.tuer / 2 + 0.05; bei < band.y1 - MASSE.tuer / 2; bei += 0.25) for (const p of traktPlaene(band, 1, bei)) n = Math.max(n, p.raeume.reduce((s, r) => s + (r.flaechenart === 'HNF' ? r.m2 : 0), 0));
    TRAKT_HNF.set(key, n);
  }
  return n;
}
const TRAKT_HNF = new Map<string, number>();
