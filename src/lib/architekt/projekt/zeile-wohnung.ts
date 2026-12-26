/**
 * Eine Wohnung neben dem Treppenhaus (Quartiererhaltungszonen der Stadt Zürich): zwei Reihen Zimmer an den Fassaden, dazwischen
 * Diele, Gang und Bäder. Die Wohnungstür führt vom Podest in die Diele, nie ins Wohnen; jedes Zimmer hat seine Tür an Diele oder
 * Gang. Trennwände treffen die Fassade nur zwischen zwei Fensterachsen (form-q.ts), darum stehen die Fenster über alle
 * Geschosse übereinander, auch wo der Grundriss wechselt.
 *
 * Bis zum 24. Dezember 2026 trat man mitten ins Wohnen ein, Gänge massen bis 20 m², und an Z099 galt ein Treppenhaus von 41 m²
 * als Plan (Prüfung an 40 zufälligen Parzellen).
 *
 * Achsen: t vom Treppenhaus weg (0 = Wohnungsseite seiner Wand), v von der Strasse in die Tiefe.
 */
import type { Punkt } from '@/lib/architekt/geometrie';
import { messen, uebergross, WOHNEN_HOECHST, WOHNEN_NIE, ZM, type Tab, type Teil, type ZRaum, type ZRaumArt, type ZTuer } from './zeile-plan';

/** Ein Fenster, das die Achsen vorgeben: seine Mitte am lichten Umriss, seine Glasfläche. */
export interface Licht { p: Punkt; seite: 'S' | 'H' | 'L' | 'R'; m2: number; nord: boolean; /** Halbe Breite mit Leibung: so weit bleibt eine Trennwand weg. */ halb: number }
export interface Setz { art: ZRaumArt; name: string; teile: Teil[]; fl: ZRaum['flaechenart'] }
export interface Wohnung { raeume: Setz[]; tueren: ZTuer[]; hnf: number; m2: number; zimmer: number; wert: number }

/** Wo die Wohnung liegt. Alle u im Achssystem des Hauses. */
export interface WFrage {
  /** +1: vom Treppenhaus nach rechts. */
  dir: 1 | -1;
  /** Wand des Treppenhauses (t = 0) und Ende der Wohnung, beide im Lichten. */
  u0: number; ende: number;
  /** Beginn der Reihe an der Strasse: ≤ 0 vor dem Treppenhaus durch, > 0, wo daneben etwas anderes liegt. */
  xs: number;
  /** Beginn der Reihe am Hof direkt an der Fassade: < 0 in der Nische neben dem Treppenlauf. */
  xh: number;
  /** Läuft die Reihe an der Strasse um das ganze Treppenhaus: jenseits davon (t < tK) reicht ihr letztes Zimmer bis an die andere Fassade. */
  tK?: number;
  /** Ab hier liegt die Nische, v. */
  vNische: number;
  /** Vorderkante des Treppenhauses mit Wand, und das Podest (Bereich der Wohnungstür), v. */
  vK: number; podest: [number, number];
}

const L = ZM.leicht / 2;
/** Gang, Diele am Eingang, kleinste Nebenzone, Nase eines Zimmers bis zum Gang: Meter. */
const GANG = 1.2, DIELE = 1.5, NEBEN = 1.45, NASE = 1.0;
/** Höchster Anteil von Diele und Gang an der Wohnung: darüber kostet jeder Quadratmeter, über dem zweiten Wert kein Plan. */
export const GANG_ANTEIL = 0.1, GANG_HOECHST = 0.15;
/** Grösse der Zimmer und des Wohnraums mit Küche, m²; darüber teilt die Suche lieber (Annahme). */
const ZIMMER: [number, number] = [ZM.zimmerM2, 27], WOHNEN: [number, number] = [22, 56];
/** Was ein Zimmer kostet, das länger ist als das 2.2-fache seiner Breite, in m²: bringt eine andere Teilung gleich viel, gilt sie (Annahme). */
const langesZimmer = (b: number, t: number) => 8 * Math.max(0, Math.max(b / t, t / b) - 2.1);

/** Zuschlag je Wohnung nach Zimmern (ohne Wohnen), in m²: lieber zwei mittlere als eine sehr grosse (Annahme). */
const JE_WOHNUNG = [-8, 9, 13, 9, -4];

/** Was ein Raum der Reihe wert ist, in m². */
const zellWert = (z: Zelle): number => z.wert ??= z.art === 'zimmer' ? z.m2 - langesZimmer(z.t1 - Math.max(z.t0, 0), z.m2 / Math.max(1, z.t1 - z.t0)) - 1.1 * Math.max(0, z.m2 - 17) - 1.5 * Math.max(0, 11.5 - z.m2) : z.art === 'wohnen' ? z.m2 - 0.7 * Math.max(0, z.m2 - 40) - 1.2 * Math.max(0, 26 - z.m2) : -1.2 * Math.max(0, z.m2 - 5);
interface Zelle { t0: number; t1: number; art: 'zimmer' | 'wohnen' | 'bad'; m2: number; nord: boolean; wert?: number }
interface Reihe { zellen: Zelle[]; zimmer: number; wohnen: number; bad: number; wert: number }

/** Alle guten Teilungen einer Reihe zwischen den Achsen, je Zusammensetzung die besten. */
function reihen(tab: Tab, licht: Licht[], f: WFrage, seite: 'S' | 'H', linie: number, T: number, dach: boolean): Reihe[] {
  // Wo eine schräge Fassade die Reihe zu schmal macht, endet sie vorher; der Zipfel dahinter gehört dem Raum daneben.
  const bei = (t: number) => { const i = Math.max(0, Math.min(tab.n - 1, Math.floor((f.u0 + f.dir * t - tab.u0) / 0.1))); return seite === 'S' ? linie - tab.lo[i] : tab.hi[i] - linie; };
  let ende = T; while (ende > 2.6 && !(bei(ende - 0.15) >= 2.0)) ende -= 0.1;
  if (T - ende < 1.2) ende = T;
  return reihenBis(tab, licht, f, seite, linie, T, ende, dach);
}
function reihenBis(tab: Tab, licht: Licht[], f: WFrage, seite: 'S' | 'H', linie: number, ganz: number, T: number, dach: boolean): Reihe[] {
  const U = (t: number) => f.u0 + f.dir * t, anfang = seite === 'S' ? f.xs : f.xh, tv = (u: number) => (u - f.u0) * f.dir;
  const jenseits = seite === 'S' && f.tK != null ? f.tK : -Infinity;
  const hier = licht.filter(l => (l.seite === seite || l.seite === 'H' && tv(l.p[0]) < jenseits) && tv(l.p[0]) > anfang && tv(l.p[0]) < T).map(l => ({ t: tv(l.p[0]), l }));
  const stirn = licht.filter(l => l.seite === (f.dir === 1 ? 'R' : 'L')), andere = Number.isFinite(jenseits) ? licht.filter(l => l.seite === (f.dir === 1 ? 'L' : 'R')) : [];
  const ab = hier.filter(x => x.l.seite === seite).map(x => x.t).sort((a, b) => a - b), halb = Math.max(0, ...hier.map(x => x.l.halb));
  const ps = [anfang];
  for (let i = 0; i + 1 < ab.length; i++) {
    const m = (ab[i] + ab[i + 1]) / 2, luft = (ab[i + 1] - ab[i]) / 2 - halb;
    for (const d of luft > 0.35 && ab.length < 6 ? [-Math.min(0.5, luft), 0, Math.min(0.5, luft)] : [0]) if (m + d > anfang + 1.6 && m + d < T - 1.6) ps.push(m + d);
  }
  // Ab sechs Achsen genügt die Mitte: sonst sind es Zehntausende Teilungen.
  // Die Wand vor dem Treppenhaus: das Zimmer dahinter beginnt an ihr.
  if (Number.isFinite(jenseits) && !ps.some(x => Math.abs(x - jenseits) < 0.25) && ab.every(x => Math.abs(x - jenseits) >= halb)) ps.push(jenseits);
  ps.push(T); ps.sort((a, b) => a - b);
  const n = ps.length;
  const rand = (i: number) => (i === 0 || i === n - 1 && T === ganz ? 0 : L);
  const messung = (i: number, j: number) => {
    const t0 = ps[i] + rand(i), t1 = ps[j] - rand(j), va = seite === 'S' ? -99 : linie + L, vb = seite === 'S' ? linie - L : 99;
    let m2 = 0, tief = 0, glas = 0, hell = 0;
    // Neben dem Treppenlauf nur bis zur Nische, vor dem Treppenhaus nur bis zu seiner Wand.
    if (Number.isFinite(jenseits) && t0 < jenseits - 0.1) {
      if (i > 0 || t1 > 0) return { t0, t1, m2: 0, tief: 0, glas: 0, hell: 0 };
      const x = messen(tab, U(t0), U(Math.min(t1, jenseits)), -99, 99); m2 += x.m2; tief += x.tief;
      for (const l of andere) { glas += l.m2; if (!l.nord) hell += l.m2; }
    }
    const v0 = Math.max(t0, jenseits);
    const st: [number, number, number, number][] = v0 >= t1 ? [] : t0 < 0 ? [[v0, Math.min(0, t1), seite === 'S' ? va : Math.max(va, f.vNische), seite === 'S' ? Math.min(vb, f.vK) : vb], ...(t1 > 0 ? [[0, t1, va, vb] as [number, number, number, number]] : [])] : [[t0, t1, va, vb]];
    for (const [a, b, c, d] of st) { const x = messen(tab, U(a), U(b), c, d); m2 += x.m2; tief += x.tief; }
    for (const x of hier) if (x.t > t0 + x.l.halb - 0.12 && x.t < t1 - x.l.halb + 0.12) { glas += x.l.m2; if (!x.l.nord) hell += x.l.m2; }
    if (j === n - 1 && T === ganz) for (const x of stirn) if (x.p[1] > va + x.halb && x.p[1] < vb - x.halb) { glas += x.m2; if (!x.nord) hell += x.m2; }
    return { t0, t1, m2, tief, glas, hell };
  };
  const paar = new Map<number, Zelle[]>();
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const m = messung(i, j), out: Zelle[] = [], b = m.t1 - (seite === 'H' ? Math.max(0, m.t0) : m.t0);
    if (m.t1 <= 0.1 && seite === 'H') continue;
    const bodenJeGlas = m.m2 / 10 + (dach ? 0.2 : 0.05);
    const z = (art: Zelle['art']): Zelle => ({ t0: ps[i], t1: ps[j], art, m2: m.m2, nord: m.hell < bodenJeGlas });
    if (m.glas >= bodenJeGlas && m.tief >= 2.4 && m.m2 >= ZIMMER[0] && m.m2 <= ZIMMER[1] && b < 6.4) out.push(z('zimmer'));
    if (m.glas >= bodenJeGlas && m.tief >= 3.3 && m.m2 >= WOHNEN[0] && m.m2 <= WOHNEN[1] && b < 14) out.push(z('wohnen'));
    if (b >= 1.6 && b <= 3.4 && m.m2 >= 3.4 && m.m2 <= 10 && !dach) out.push(z('bad'));
    if (out.length) paar.set(i * 100 + j, out);
  }
  // Je Zusammensetzung nur die besten drei behalten, schon beim Suchen: Zehntausende Teilungen zu sammeln und zu sortieren kostete ein Viertel der Zeit.
  const je: Reihe[][] = [], pfad: Zelle[] = [];
  const lauf = (i: number, w: number, bad: number, wert: number) => {
    const l = pfad.length;
    if (i === n - 1) {
      const k = (l - w - bad) * 4 + w * 2 + bad, d = (je[k] ??= []);
      if (d.length === 3 && wert <= d[2].wert) return;
      let q = d.length; while (q > 0 && d[q - 1].wert < wert) q--;
      d.splice(q, 0, { zellen: pfad.slice(), zimmer: l - w - bad, wohnen: w, bad, wert }); if (d.length > 3) d.pop();
      return;
    }
    if (l >= 5) return;
    for (let j = i + 1; j < n; j++) { const zs = paar.get(i * 100 + j); if (zs) for (const z of zs) {
      if (z.art === 'wohnen' && w || z.art === 'bad' && bad) continue;
      pfad.push(z); lauf(j, w + (z.art === 'wohnen' ? 1 : 0), bad + (z.art === 'bad' ? 1 : 0), wert + zellWert(z)); pfad.pop();
    } }
  };
  lauf(0, 0, 0, 0);
  return je.flat().sort((a, b) => b.wert - a.wert);
}

/** Die beste Wohnung für diese Lage; null, wo keine gute Platz hat. */
export function wohnungSuchen(tab: Tab, licht: Licht[], f: WFrage, dach: boolean): Wohnung | null {
  const T = (f.ende - f.u0) * f.dir;
  if (T < 2.6) return null;
  const U = (t: number) => f.u0 + f.dir * t;
  // Tiefe des Hauses neben dem Treppenhaus: der mittlere Wert der ersten 7 m, schräge Fassaden schneidet das Messen ab.
  const probe = Array.from({ length: 9 }, (_, i) => Math.floor((U((Math.min(T, 7) * (i + 0.5)) / 9) - tab.u0) / 0.1)).filter(i => i >= 0 && i < tab.n && Number.isFinite(tab.lo[i]));
  if (probe.length < 5) return null;
  const mitte = (x: number[]) => [...x].sort((a, b) => a - b)[Math.floor(x.length / 2)], lo = mitte(probe.map(i => tab.lo[i])), hi = mitte(probe.map(i => tab.hi[i])), D = hi - lo;
  if (D < 4.2) return null;
  let best: Wohnung | null = null;
  const merkS = new Map<number, Reihe[]>(), merkH = new Map<number, Reihe[]>(), r2 = (x: number) => Math.round(x * 20) / 20;
  const hol = (m: Map<number, Reihe[]>, s: 'S' | 'H', v: number) => { const k = r2(v); if (!m.has(k)) m.set(k, reihen(tab, licht, f, s, k, T, dach)); return m.get(k)!; };
  const [p0, p1] = f.podest, KEINE: Reihe = { zellen: [], zimmer: 0, wohnen: 0, bad: 0, wert: 0 };
  const versuche = (vS: number, vH: number, S: Reihe[], H: Reihe[], gaenge: ('S' | 'H')[]) => {
    // Die Wohnungstür: 0.95 m Wand zwischen Podest und Diele.
    const d0 = Math.max(p0, vS + L), d1 = Math.min(p1, vH - L);
    if (d1 - d0 < 0.95) return;
    // Beide Listen laufen vom Besten abwärts: was den Besten auch mit der Fläche hinter dem Gang nicht einholt, beendet die Reihe.
    for (const s of S) for (const h of H) {
      if (best && s.wert + h.wert + 13 < best.wert) break;
      if (s.wohnen + h.wohnen !== 1 || s.bad + h.bad > 1 || s.zimmer + h.zimmer > 4) continue;
      for (const seite of gaenge) {
        const w = streifen(tab, f, T, vS, vH, s, h, seite, (d0 + d1) / 2);
        if (w && (!best || w.wert > best.wert)) best = w;
      }
    }
  };
  const VOLL = NEBEN + GANG + 4 * L, baender = [GANG + 2 * L, VOLL, VOLL + 0.35, VOLL + 0.8, VOLL + 1.5, VOLL + 2.4], gesehen = new Set<string>();
  const beide = (vS: number, vH: number) => {
    const s = r2(vS), h = r2(vH), key = `${s}|${h}`;
    // Neben einer Wohnung in der Mitte beginnt der Streifen erst hinter ihr.
    if (f.xs > 0.02 && s < f.vK + 0.12) return;
    if (gesehen.has(key) || s - lo < 2.55 || s - lo > 6.9 || hi - h < 2.55 || hi - h > 6.9) return;
    gesehen.add(key);
    versuche(s, h, hol(merkS, 'S', s), hol(merkH, 'H', h), h - s > 2 ? ['S', 'H'] : ['S']);
  };
  for (const band of baender) {
    // Von der Rückseite her in Stufen, dazu genau vor und hinter dem Podest: seine Lage bestimmt, wo die Diele liegen kann.
    for (const vH of [hi - 2.56, hi - 2.8, hi - 3.2, hi - 3.6, hi - 4.0, hi - 4.4, p1 + L, p0 - L + band]) beide(vH - band, vH);
    if (f.xs > 0.02) beide(f.vK + 0.15, f.vK + 0.15 + band);
    // So weit vor dem Treppenhaus durch, dass davor ein Gang Platz hat.
    beide(f.vK - GANG - L - 0.02, f.vK - GANG - L - 0.02 + band);
    // Schmale Geschosse, meist unter dem Dach: eine Reihe Zimmer, der Gang an der anderen Traufe.
    if (D - band >= 2.6 && D - band <= 6.2 && D < 7.8) {
      // Vor dem Treppenhaus bliebe dabei die Fläche an der Strasse ohne Raum.
      const davor = f.vK - lo, m = davor * -Math.min(0, f.xs);
      if (f.xs <= 0.02 && (davor >= 1.45 ? m < 10.4 : m < 4.5)) versuche(r2(lo) - 0.06, r2(lo + band), [KEINE], hol(merkH, 'H', r2(lo + band)), ['H']);
      versuche(r2(hi - band), r2(hi) + 0.06, hol(merkS, 'S', r2(hi - band)), [KEINE], ['S']);
    }
  }
  return best;
}

/** Diele, Gang und Bäder zwischen zwei Reihen. `an`: die Reihe, an der der Gang läuft. */
function streifen(tab: Tab, f: WFrage, T: number, vS: number, vH: number, s: Reihe, h: Reihe, an: 'S' | 'H', tuerV: number): Wohnung | null {
  const U = (t: number) => f.u0 + f.dir * t, B = vH - vS, neben = B > GANG + 4 * L + 1;
  // q: vom Gang aus quer durch den Streifen, 0 an der Reihe mit dem Gang.
  const V = (q: number) => (an === 'S' ? vS + q : vH - q);
  const teil = (t0: number, t1: number, qa: number, qb: number): Teil => [Math.min(U(t0), U(t1)), Math.min(V(qa), V(qb)), Math.max(U(t0), U(t1)), Math.max(V(qa), V(qb))];
  const M = (x: Teil) => messen(tab, x[0], x[2], x[1], x[3]).m2;
  const nah = an === 'S' ? s : h, fern = an === 'S' ? h : s;
  // Rückwärts, vor dem Treppenhaus durch, nur an der Strassenreihe und nur, wo davor ein Gang Platz hat.
  let gVon = 0, gBis = 0;
  const zurueck = an === 'S' && f.vK - vS >= GANG + L - 0.02;
  const tK = f.tK ?? -Infinity;
  for (const z of nah.zellen) {
    // Das Zimmer jenseits des Treppenhauses hat seine Tür am Ende des Gangs.
    if (an === 'S' && z.t1 <= tK + 0.3) { if (!zurueck) return null; gVon = Math.min(gVon, z.t1 + L); continue; }
    if (an === 'S' && z.t1 - NASE - L < tK) { if (z.t0 < tK) return null; }
    if (z.t1 < NASE + 0.1) { if (!zurueck) return null; gVon = Math.min(gVon, z.t1 - NASE - L); }
    else gBis = Math.max(gBis, Math.max(z.t0, 0) + NASE + 2 * L);
  }
  // Die andere Reihe: durch die Diele, sonst jedes Zimmer mit einer Nase bis an den Gang, möglichst zwei nebeneinander.
  const dieleBis = neben ? Math.min(DIELE + L, T) : 0, nasen: { z: Zelle; t0: number; t1: number }[] = [];
  let vorige: { t0: number; t1: number } | null = null;
  for (let i = 0; i < fern.zellen.length; i++) {
    const z = fern.zellen[i], a = Math.max(z.t0, 0);
    if (!neben) { if (z.t1 < NASE + 0.1) return null; gBis = Math.max(gBis, a + NASE + 2 * L); continue; }
    if (Math.min(z.t1, dieleBis) - a >= NASE - 0.05) continue;
    if (z.t1 < NASE) return null;
    // Neben der Nase des Zimmers davor am Anfang, sonst am Ende, wenn danach noch ein Zimmer kommt.
    const amEnde = !(vorige && Math.abs(vorige.t1 - z.t0) < 0.01) && i + 1 < fern.zellen.length;
    const n = amEnde ? { t0: Math.max(dieleBis, z.t1 - NASE - 2 * L), t1: z.t1 } : { t0: Math.max(dieleBis, z.t0), t1: Math.max(dieleBis, z.t0) + NASE + 2 * L };
    if (n.t1 > z.t1 + 0.01 || n.t1 - n.t0 < NASE) return null;
    nasen.push({ z, ...n }); vorige = n; gBis = Math.max(gBis, n.t1);
  }
  gBis = Math.max(gBis, neben ? dieleBis : Math.min(DIELE, T));
  if (gBis > T + 0.01) return null;
  const zimmer = s.zimmer + h.zimmer, imReihe = s.bad + h.bad;
  // Was es braucht: ein Bad, ab drei Zimmern eine zweite Nasszelle, ein Reduit, wo Platz ist.
  const tiefe = B - GANG - 4 * L;
  // Liegt an der Strasse keine Reihe, bleibt der Streifen vor dem Treppenhaus: ein Bad mit Fenster, sonst Teil der Diele (Garderobe).
  const davor: Teil | null = !s.zellen.length && f.xs < -0.3 ? [Math.min(U(f.xs), U(0.01)), -99, Math.max(U(f.xs), U(0.01)), f.vK] : null, davorBad = !!davor && M(davor) >= 3.4 && M(davor) / -f.xs >= 1.4;
  const braucht = [...(imReihe || davorBad ? [] : [{ art: 'bad' as const, name: 'Bad', b: tiefe >= 2.1 ? 1.75 : 2.3 }]), ...(zimmer >= 3 ? [{ art: 'dusche' as const, name: 'Dusche/WC', b: tiefe >= 1.7 ? 1.35 : 1.6 }] : [])];
  // Erst mit 4.5 Zimmern und mehr ist die zweite Nasszelle Pflicht, darunter erwünscht.
  let beste: Wohnung | null = null;
  for (const laenger of [0, 1.0, 1.9, 2.6]) {
    const gE = Math.min(T, gBis + laenger);
    if (laenger && (gE - gBis < 0.6 || !neben)) continue;
    const r = fuellen(gE);
    if (r && (!beste || r.wert > beste.wert)) beste = r;
  }
  return beste;

  function fuellen(gE0: number): Wohnung | null {
    const gE = T - gE0 < 0.45 ? T : gE0, raeume: Setz[] = [], tueren: ZTuer[] = [];
    const zuS = (z: Zelle): Setz => {
      const a = z.t0 + (z.t0 === f.xs ? 0 : L), b = z.t1 - (z.t1 >= T - 1e-6 ? 0 : L), out: Teil[] = [];
      const t = (x0: number, x1: number, va: number, vb: number) => out.push([Math.min(U(x0), U(x1)), va, Math.max(U(x0), U(x1)), vb]);
      if (b > 0) t(Math.max(a, 0), b, -99, vS - L);
      // Vor dem Treppenhaus bis an seine Wand; wo dort der Gang durchläuft, nur bis zu ihm.
      if (a < tK) t(a, Math.min(b, tK - 0.001), -99, 99);
      if (z.t1 <= tK + 0.3) return { art: z.art, name: NAME[z.art], teile: out, fl: z.art === 'bad' ? 'NNF' : 'HNF' };
      if (a < 0) { const e = Math.min(0, b), g = Math.min(e, gVon); if (gVon < 0 && an === 'S') { if (g > a + 0.05) t(a, g - (g < 0 ? L : 0), -99, f.vK - 0.001); if (e > g) t(Math.max(a, g - L), e, -99, vS - L); } else t(a, e + (b > 0 ? 0.01 : 0), -99, f.vK > vS || b <= 0 ? f.vK : Math.min(f.vK, vS - L)); }
      return { art: z.art, name: NAME[z.art], teile: out, fl: z.art === 'bad' ? 'NNF' : 'HNF' };
    };
    const zuH = (z: Zelle): Setz => {
      const a = z.t0 + (z.t0 === f.xh ? 0 : L), b = z.t1 - (z.t1 >= T - 1e-6 ? 0 : L), out: Teil[] = [];
      const t = (x0: number, x1: number, va: number, vb: number) => out.push([Math.min(U(x0), U(x1)), va, Math.max(U(x0), U(x1)), vb]);
      t(Math.max(a, 0), b, vH + L, 99);
      if (a < 0) t(a, 0.01, f.vNische, 99);
      return { art: z.art, name: NAME[z.art], teile: out, fl: z.art === 'bad' ? 'NNF' : 'HNF' };
    };
    const rS = s.zellen.map(zuS), rH = h.zellen.map(zuH), rNah = an === 'S' ? rS : rH, rFern = an === 'S' ? rH : rS;
    const qE = GANG + L;
    const gang: Teil[] = [teil(0, gE - (gE < T ? L : 0), L, qE)];
    if (neben) gang.push(teil(0, dieleBis - L, L, B - L)); 
    if (gVon < 0) gang.push([Math.min(U(gVon), U(0.01)), vS + L, Math.max(U(gVon), U(0.01)), f.vK]);
    // Liegt an der Strasse keine Reihe, gehört der Streifen vor dem Treppenhaus zur Diele (Garderobe).
    if (davor && !davorBad && M(davor) > 0.8) gang.push(davor);
    raeume.push({ art: 'diele', name: gE > 3.2 ? 'Diele und Gang' : 'Diele', teile: gang, fl: 'VF' });
    if (davor && davorBad) { raeume.push({ art: 'bad', name: 'Bad', teile: [[davor[0] + (f.dir === 1 ? 0 : 2 * L), davor[1], davor[2] - (f.dir === 1 ? 2 * L : 0), davor[3]]], fl: 'NNF' }); const v = f.vK - 0.6; tueren.push({ a: [U(-L), v - 0.4], b: [U(-L), v + 0.4], auf: (f.dir === 1 ? 1 : -1) as 1 | -1, wand: ZM.leicht }); }
    // Freie Stücke der Nebenzone zwischen Diele, Nasen und Gangende.
    const frei: [number, number][] = [];
    if (neben) { let x = dieleBis; for (const n of [...nasen].sort((p, q) => p.t0 - q.t0)) { if (n.t0 - x > 0.05) frei.push([x, n.t0]); x = Math.max(x, n.t1); } if (gE - x > 0.05) frei.push([x, gE]); }
    const offen = [...braucht], belegt: { a: number; b: number; art: ZRaumArt; name: string }[] = [], uebrig: [number, number][] = [];
    // Hinter dem Gang: eine Nasszelle über die ganze Tiefe, sonst Fläche des letzten Zimmers.
    let endeBis = gE;
    const endeL = T - gE;
    for (const st of frei.sort((p, q) => (q[1] - q[0]) - (p[1] - p[0]))) {
      let a = st[0]; const b = st[1];
      for (let i = 0; i < offen.length;) { const o = offen[i]; if (b - a >= o.b + 2 * L) { belegt.push({ a, b: a + o.b + 2 * L, art: o.art, name: o.name }); a += o.b + 2 * L; offen.splice(i, 1); } else i++; }
      if (b - a >= 0.95 && !belegt.some(x => x.art === 'reduit')) { belegt.push({ a, b, art: 'reduit', name: 'Reduit' }); a = b; }
      if (b - a > 0.02) { const l = belegt.filter(x => Math.abs(x.b - a) < 1e-6)[0]; if (l && b - a < 1.2) l.b = b; else uebrig.push([a, b]); }
    }
    if (offen.length && endeL >= 1.35) {
      // Länger als nötig wird sie nicht: der Rest gehört dem Raum daneben.
      const o = offen.shift()!, lang = Math.max(o.b, 3.6 / (B - 2 * L)) + 2 * L, bisE = endeL - lang < 1.2 ? T : gE + lang; if ((bisE - gE) * B > 11) return null;
      endeBis = bisE; const z = teil(gE + L, bisE - (bisE < T ? L : 0), L, B - L); if (M(z) < (o.art === 'bad' ? 3.4 : 2.2)) return null; raeume.push({ art: o.art, name: o.name, teile: [z], fl: 'NNF' }); tueren.push(laengs(gE, L + GANG / 2, 0.8)); }
    if (offen.some(o => o.art === 'bad') || offen.length && zimmer > 3) return null;
    const ohneZweite = offen.length > 0;
    for (const x of belegt) {
      const z = teil(x.a + L, x.b - (x.b >= T - 1e-6 ? 0 : L), qE + 2 * L, B - L);
      if (M(z) < (x.art === 'bad' ? 3.2 : x.art === 'dusche' ? 1.9 : 0.9)) return null;
      raeume.push({ art: x.art, name: x.name, teile: [z], fl: 'NNF' });
      tueren.push(quer((x.a + x.b) / 2, qE + L, Math.min(0.8, x.b - x.a - 0.2)));
    }
    // Nasen: das Zimmer reicht bis an den Gang. Zwei Stücke desselben Zimmers nebeneinander sind eines: sonst stand zwischen ihnen eine Wand,
    // die nichts trennt (Z012, zwei Stummel mit 7 cm Luft).
    const stuecke: { r: Setz; a: number; b: number }[] = [], bisWand = (t: number) => t - (t >= T - 1e-6 ? 0 : L), dazu = (r: Setz, a: number, b: number) => stuecke.push({ r, a: a + L, b: bisWand(b) });
    for (const n of nasen) {
      const r = rFern[fern.zellen.indexOf(n.z)];
      r.teile.push(teil(n.t0 + L, bisWand(n.t1), qE + 2 * L, B + L + 0.01)); dazu(r, n.t0, n.t1);
      tueren.push(quer((n.t0 + n.t1) / 2, qE + L, 0.8));
    }
    // Was von der Nebenzone frei bleibt, nimmt das Zimmer dahinter.
    for (const [a, b] of uebrig) { const i = fern.zellen.findIndex(z => z.t0 <= a + 0.01 && z.t1 >= b - 0.01); if (i >= 0) { rFern[i].teile.push(teil(a + L, bisWand(b), qE + 2 * L, B + L + 0.01)); dazu(rFern[i], a, b); } }
    if (endeBis < T) {
      const i = nah.zellen.length - 1, j = fern.zellen.length - 1, zn = nah.zellen[i], zf = fern.zellen[j];
      // Zum Wohnen, sonst zum kleineren Zimmer; es muss dort bis hinter das Gangende reichen.
      const kann = [zn.t0 <= endeBis + 0.01 ? { r: rNah[i], z: zn, q: [-L - 0.01, B - L] } : null, zf && zf.t0 <= endeBis + 0.01 ? { r: rFern[j], z: zf, q: [L, B + L + 0.01] } : null].filter(x => x && x.z.art !== 'bad') as { r: Setz; z: Zelle; q: [number, number] }[];
      const wer = kann.sort((p, q) => (p.z.art === 'wohnen' ? 0 : p.z.m2) - (q.z.art === 'wohnen' ? 0 : q.z.m2))[0];
      if (!wer) return null;
      wer.r.teile.push(teil(endeBis + L, T, wer.q[0], wer.q[1]));
      if (rFern.includes(wer.r)) dazu(wer.r, endeBis, T);
    }
    for (const x of stuecke) for (const y of stuecke) if (x.r === y.r && y.a > x.b && y.a - x.b < 2 * L + 0.02) x.r.teile.push(teil(x.b - 0.01, y.a + 0.01, qE + 2 * L, B + L + 0.01));
    // Die Nische neben dem Lauf, wenn keine Reihe an ihr liegt: ein Reduit an der Diele.
    if (!h.zellen.length && f.xh < 0) { const z: Teil = [Math.min(U(f.xh), U(-2 * L)), f.vNische, Math.max(U(f.xh), U(-2 * L)), 99], m = M(z), tief = m / (-f.xh - 2 * L); if (m > 1.2 && tief > 0.85) { raeume.push({ art: 'reduit', name: 'Reduit', teile: [z], fl: 'NNF' }); tueren.push({ a: [U(-L), f.vNische + 0.1], b: [U(-L), f.vNische + 0.1 + Math.min(0.8, tief - 0.15)], auf: (f.dir === 1 ? 1 : -1) as 1 | -1, wand: ZM.leicht }); } }
    // Türen der nahen Reihe an den Gang, der fernen an die Diele.
    nah.zellen.forEach(z => {
      if (an === 'S' && z.t1 <= tK + 0.3) { tueren.push({ a: [U(z.t1), (vS + L + f.vK) / 2 - 0.4], b: [U(z.t1), (vS + L + f.vK) / 2 + 0.4], auf: (f.dir === 1 ? 1 : -1) as 1 | -1, wand: ZM.leicht }); return; }
      const a = Math.max(z.t0, gVon) + L, b = Math.min(z.t1, gE) - L, br = z.art === 'wohnen' ? 0.9 : 0.8;
      if (b - a < br + 0.02) return;
      tueren.push(quer(z.art === 'wohnen' ? Math.max(a + br / 2 + 0.05, Math.min(b - br / 2 - 0.05, DIELE / 2)) : Math.min(b - br / 2 - 0.05, a + br / 2 + 0.1), 0, br));
    });
    fern.zellen.forEach(z => {
      if (nasen.some(n => n.z === z)) return;
      const a = Math.max(z.t0, 0) + L, b = Math.min(z.t1, neben ? dieleBis : gE) - L, br = z.art === 'wohnen' ? 0.9 : 0.8;
      tueren.push(quer(Math.min(b - br / 2, a + br / 2 + 0.05), B, br));
    });
    tueren.push({ a: [U(0) - f.dir * 0.1, tuerV - 0.47], b: [U(0) - f.dir * 0.1, tuerV + 0.47], auf: (f.dir === 1 ? -1 : 1) as 1 | -1, wand: ZM.kernwand });
    raeume.push(...rS, ...rH);
    const m2 = (r: Setz) => r.teile.reduce((x, y) => x + M(y), 0), alle = raeume.map(r => ({ r, m: m2(r) })), ganz = alle.reduce((x, y) => x + y.m, 0);
    const hnf = alle.filter(x => x.r.fl === 'HNF').reduce((x, y) => x + y.m, 0), g = alle.find(x => x.r.art === 'diele')!.m;
    if (g > Math.max((s.zellen.length && h.zellen.length ? GANG_HOECHST : GANG_HOECHST + 0.015) * ganz, 5.5)) return null; // Ein halbes Prozent Luft: beim Zeichnen kommt an Schrägen noch etwas dazu.
    if (alle.some(x => x.r.art === 'zimmer' && x.m > 30 || x.r.art === 'wohnen' && x.m > WOHNEN_NIE || x.r.art === 'bad' && x.m > 10.5)) return null;
    const wz = [...s.zellen, ...h.zellen].filter(z => z.art !== 'bad');
    // Höchstens die Hälfte der Wohnräume nur nach Norden (§ 301 PBG).
    if (wz.length > 1 && wz.filter(z => z.nord).length > wz.length / 2) return null;
    const amHof = h.wohnen === 1;
    const wert = hnf - 0.6 * uebergross(zimmer + 1.5, ganz) - 1.5 * Math.max(0, g - GANG_ANTEIL * ganz) - alle.reduce((x, y) => x + (y.r.art === 'zimmer' ? 0.9 * Math.max(0, y.m - 19) : y.r.art === 'wohnen' ? 0.6 * Math.max(0, y.m - 44) + 2 * Math.max(0, y.m - WOHNEN_HOECHST) : y.r.fl === 'NNF' ? 0.6 * Math.max(0, y.m - 6) : 0), 0)
      - (ohneZweite ? 5 : 0) + (raeume.some(r => r.art === 'reduit') ? 1.5 : 0) + (amHof ? 3 : 0) + JE_WOHNUNG[zimmer];
    return { raeume, tueren, hnf, m2: ganz, zimmer: zimmer + 1.5, wert };
  }
  /** Tür in einer Wand längs der Strasse. */
  function quer(t: number, q: number, b: number): ZTuer { const v = V(q), vor = q <= 0.01 ? -1 : 1, auf = (an === 'S' ? vor : -vor) as 1 | -1; return { a: [U(t) - b / 2, v], b: [U(t) + b / 2, v], auf, wand: ZM.leicht }; }
  function laengs(t: number, q: number, b: number): ZTuer { const v = V(q); return { a: [U(t), v - b / 2], b: [U(t), v + b / 2], auf: (f.dir === 1 ? -1 : 1) as 1 | -1, wand: ZM.leicht }; }
}
const NAME = { zimmer: 'Zimmer', wohnen: 'Wohnen/Essen/Küche', bad: 'Bad' } as const;

/**
 * Die kleine Wohnung in der Mitte, nur an der Strasse: Diele am Podest, daneben das Bad, davor Wohnen und höchstens zwei
 * Zimmer. `u0`, `u1` im Lichten; `podest`: Bereich der Wohnungstür in u, an der Wand bei `vK`.
 */
export function mitteSuchen(tab: Tab, licht: Licht[], u0: number, u1: number, vK: number, podest: [number, number]): Wohnung | null {
  const B = u1 - u0;
  if (B < 5) return null;
  const S = licht.filter(l => l.seite === 'S' && l.p[0] > u0 && l.p[0] < u1).sort((a, b) => a.p[0] - b.p[0]);
  if (S.length < 2) return null;
  const M = (x: Teil) => messen(tab, x[0], x[2], x[1], x[3]);
  const grenzen = S.slice(1).map((l, i) => (l.p[0] + S[i].p[0]) / 2).flatMap(m => [m - 0.4, m, m + 0.4]);
  let best: Wohnung | null = null;
  for (const band of [1.75, 2.0, 2.4]) {
    const v = vK - band - 2 * L; // Wand zwischen der Reihe und dem inneren Band
    for (const ts of [[], ...grenzen.map(g => [g]), ...grenzen.flatMap(g => grenzen.filter(x => x > g + 2.6).map(x => [g, x]))]) for (let wo = 0; wo <= ts.length; wo++) {
      const e = [u0, ...ts, u1], zellen = e.slice(1).map((x, i) => ({ a: e[i] + (i ? L : 0), b: x - (i < ts.length ? L : 0), art: i === wo ? 'wohnen' as const : 'zimmer' as const }));
      // Die Diele muss jede Trennwand übergreifen: von ihr aus geht es in jeden Raum.
      const lo = Math.min(...ts, podest[0] + 0.7), hi = Math.max(...ts, podest[0] + 0.7), d0 = Math.max(u0, ts.length ? lo - 1.05 : podest[0]), d1 = Math.min(u1, ts.length ? hi + 1.05 : podest[0] + 1.5);
      if (Math.min(d1, podest[1]) - Math.max(d0, podest[0]) < 1.05 || d1 - d0 > 4.2) continue;
      const re = u1 - d1, li = d0 - u0;
      if (Math.max(re, li) < 1.8) continue;
      const rechts = re >= li, badB = Math.min(2.6, Math.max(re, li)), diele: Teil = [d0, v + L, d1, vK];
      const bad: Teil = rechts ? [d1 + 2 * L, v + L, Math.min(u1, d1 + badB), vK] : [Math.max(u0, d0 - badB), v + L, d0 - 2 * L, vK];
      const raeume: Setz[] = [{ art: 'diele', name: 'Diele', teile: [diele], fl: 'VF' }, { art: 'bad', name: 'Bad', teile: [bad], fl: 'NNF' }];
      const zs = zellen.map(z => ({ art: z.art, name: NAME[z.art], teile: [[z.a, -99, z.b, v - L] as Teil], fl: 'HNF' as const }));
      // Reste des inneren Bands: Reduit, wo mindestens ein Meter bleibt, sonst Fläche des Raums davor.
      for (const [a, b] of rechts ? [[bad[2], u1], [u0, d0]] : [[u0, bad[0]], [d1, u1]]) if (b - a > 0.3) {
        const i = zellen.findIndex(z => z.a <= a + 0.2 && z.b >= b - 0.2);
        if (i < 0) { if (b - a > 0.8) raeume.push({ art: 'reduit', name: 'Reduit', teile: [[a + (a === u0 ? 0 : 2 * L), v + L, b - (b === u1 ? 0 : 2 * L), vK]], fl: 'NNF' }); continue; }
        zs[i].teile.push([a + (a === u0 ? 0 : 2 * L), v - L - 0.01, b - (b === u1 ? 0 : 2 * L), vK]);
      }
      const m2 = (r: Setz) => r.teile.reduce((x, y) => x + M(y).m2, 0);
      const glas = (z: { a: number; b: number }, hell: boolean) => S.filter(l => l.p[0] - l.halb > z.a - 0.12 && l.p[0] + l.halb < z.b + 0.12 && (!hell || !l.nord)).reduce((x, l) => x + l.m2, 0);
      if (zellen.some((z, i) => { const m = m2(zs[i]), t = M(zs[i].teile[0]).tief; return glas(z, false) < m / 10 || z.b - z.a < 2.6 || (z.art === 'wohnen' ? m < 20 || t < 3.2 || m > 50 : m < ZM.zimmerM2 || t < 2.4 || m > 24); })) continue;
      const nord = zellen.filter((z, i) => glas(z, true) < m2(zs[i]) / 10).length;
      if (zellen.length > 1 && nord > zellen.length / 2) continue;
      const tueren: ZTuer[] = zellen.map(z => { const a = Math.max(z.a, d0) + 0.05, b = Math.min(z.b, d1) - 0.05, w = z.art === 'wohnen' ? 0.9 : 0.8, m = Math.abs(a - d0) < 0.2 || z.b < d1 ? b - w / 2 : a + w / 2; return { a: [m - w / 2, v] as Punkt, b: [m + w / 2, v] as Punkt, auf: -1 as const, wand: ZM.leicht }; });
      const bu = rechts ? d1 + L : d0 - L, m = Math.max(Math.max(d0, podest[0]) + 0.55, Math.min(Math.min(d1, podest[1]) - 0.55, (d0 + d1) / 2));
      tueren.push({ a: [bu, vK - band / 2 - 0.4], b: [bu, vK - band / 2 + 0.4], auf: rechts ? -1 : 1, wand: ZM.leicht }, { a: [m - 0.47, vK + 0.1], b: [m + 0.47, vK + 0.1], auf: -1, wand: ZM.kernwand });
      raeume.push(...zs);
      const hnf = zs.reduce((x, r) => x + m2(r), 0), ganz = raeume.reduce((x, r) => x + m2(r), 0), g = m2(raeume[0]), zimmer = ts.length;
      if (g > Math.max(GANG_HOECHST * ganz, 5.5)) continue;
      const wert = hnf - 0.6 * uebergross(zimmer + 1.5, ganz) - 1.5 * Math.max(0, g - GANG_ANTEIL * ganz) + JE_WOHNUNG[zimmer];
      if (!best || wert > best.wert) best = { raeume, tueren, hnf, m2: ganz, zimmer: zimmer + 1.5, wert };
    }
  }
  return best;
}
