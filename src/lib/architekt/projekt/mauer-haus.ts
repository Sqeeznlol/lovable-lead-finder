/**
 * Kein Spalt zwischen Stützmauer und Hauswand (neunte Abnahme, 27. Dezember: neben Parkfeldern stand 0.1 bis 0.34 m vor der Fassade eine Mauer, dahinter ein
 * Graben bis 1.36 m tief, in den niemand kommt). Die Hauswand zählt wie eine zweite Mauer: liegt der tiefere Boden licht schmaler als 0.80 m zwischen ihr und
 * einer Mauer, wird bis ans Haus aufgefüllt, und die Hauswand hält die Erde (Abdichtung wie am Keller). Läge danach ein Fenster im Erdreich, bleibt
 * der Boden davor tiefer, und die Mauer rückt hinaus. Beides steht im neuen Gelände (`graben`), das jede Zeichnung liest; was bleibt, sperrt die Freigabe (aussenpruefung.ts).
 */
import type { Punkt } from '@/lib/architekt/geometrie';
import type { Graben, Stuetzmauer } from '@/lib/architekt/typen';
import { gelaendeAmHaus, GRUBE } from './ort';
import { MAUER, SCHLITZ } from './stuetzmauer';
import type { Haus, Seite } from './typen';
import { glasVon, insHaus, VOR_GLAS, type Glas } from './vor-glas';

type Netz = (p: Punkt) => Punkt;
type Gel = Parameters<typeof gelaendeAmHaus>[1];
/** Ein Spalt vor einem Stück Fassade, im Achssystem des Hauses: von a bis b, die Wand auf `linie`; `raus`: nach welcher Seite es hinausgeht. */
export interface Spalt { seite: Seite; linie: number; raus: 1 | -1; a: number; b: number }
/** So weit über das letzte Stück hinaus wird aufgefüllt, auch um die Hausecke. Fenster rücken danach noch bis `achse` (hausfenster.ts). Meter. */
const UEBER = 0.1, ACHSE = 0.3, /** Auch was knapp keine Mauer mehr ist, wird aufgefüllt. */ FLACH = 0.2;
const punktVor = (q: Pick<Spalt, 'seite' | 'linie' | 'raus'>, m: number, v: number): Punkt => (q.seite === 'vorn' || q.seite === 'hinten' ? [m, q.linie + q.raus * v] : [q.linie + q.raus * v, m]);

/** Wo der tiefere Boden schmaler als 0.80 m zwischen einer Mauer und dem Haus liegt. */
export function spalteAmHaus(h: Haus, netz: Netz, mauern: Stuetzmauer[]): Spalt[] {
  const lok = insHaus(netz);
  return kanten(h, netz).flatMap(({ seite, linie, raus, von, bis }): Spalt[] => {
    if (bis - von < 0.3) return [];
    const j = seite === 'vorn' || seite === 'hinten' ? 0 : 1, k = j ? 0 : 1, da: number[] = [];
    for (const w of mauern) w.punkte.slice(1).forEach((q, n) => {
      const a = w.punkte[n], P = lok(a.p), Q = lok(q.p), l = Math.hypot(Q[0] - P[0], Q[1] - P[1]);
      if (l < 0.02) return;
      // Der tiefere Boden liegt links jeder Mauer: zeigt links auf die Fassade, liegt er dazwischen.
      const o = lok([a.p[0] - (q.p[1] - a.p[1]) / l, a.p[1] + (q.p[0] - a.p[0]) / l]);
      if (raus * (P[k] - o[k]) < 0.7) return;
      for (let t = 0; t <= l; t += 0.1) { const x = P[j] + ((Q[j] - P[j]) * t) / l, v = raus * (P[k] + ((Q[k] - P[k]) * t) / l - linie), hoch = a.o - a.u + ((q.o - q.u - a.o + a.u) * t) / l; if (x > von - 0.2 && x < bis + 0.2 && v > 0 && v - MAUER.dick / 2 < SCHLITZ.licht && hoch > FLACH) da.push(x); }
    });
    return da.sort((a, b) => a - b).reduce<Spalt[]>((l, x) => { const o = l[l.length - 1]; if (o && x - o.b < 1) { o.b = x; return l; } return [...l, { seite, linie, raus, a: x, b: x }]; }, []).filter(q => q.b - q.a > 0.3);
  });
}

/** Ein Rechteck vor der Fassade, `t` tief und auf beiden Seiten `ueber` länger als der Spalt. */
function davorRechteck(netz: Netz, q: Spalt, t: number, ueber: number): { mitte: Punkt; laenge: number; tiefe: number; richtung: number } {
  const o = netz([0, 0]), ex = netz([1, 0]), lang = q.b - q.a + 2 * ueber, laengs = q.seite === 'vorn' || q.seite === 'hinten';
  return { mitte: netz(punktVor(q, (q.a + q.b) / 2, t / 2)), laenge: laengs ? lang : t, tiefe: laengs ? t : lang, richtung: Math.atan2(ex[1] - o[1], ex[0] - o[0]) };
}
/** Fenster der Wohnungen und der Räume des Hauses auf dieser Fassade. Treppenhaus und Keller setzen ihre erst danach, über dem Gelände (hausfenster.ts). */
const glasAuf = (h: Haus, s: Seite): Glas[] => glasVon({ ...h, grundrisse: h.grundrisse.filter(g => !g.geschoss.nurNebenraeume).map(g => (g.frei.length ? { ...g, wohnungen: [...g.wohnungen, { ...g.wohnungen[0], raeume: g.frei }] } : g)) }).filter(g => g.seite === s);

/** Die Kanten des untersten Geschosses der Reihe nach, im Achssystem des Hauses. */
function kanten(h: Haus, netz: Netz): (Pick<Spalt, 'seite' | 'linie' | 'raus'> & { von: number; bis: number; vor: boolean })[] {
  const lok = insHaus(netz), ring = h.koerper.geschosse[0].umriss.map(lok), mitte = [0, 1].map(j => (Math.min(...ring.map(q => q[j])) + Math.max(...ring.map(q => q[j]))) / 2);
  const flaeche = ring.reduce((s, a, i) => { const b = ring[(i + 1) % ring.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0);
  return ring.map((A, i) => {
    const B = ring[(i + 1) % ring.length], j = Math.abs(B[0] - A[0]) > Math.abs(B[1] - A[1]) ? 0 : 1, k = j ? 0 : 1, linie = (A[k] + B[k]) / 2;
    // Aussen liegt bei einem Umriss gegen den Uhrzeiger rechts der Kante.
    const raus: 1 | -1 = (Math.sign(B[j] - A[j]) * Math.sign(flaeche) * (j ? 1 : -1) || Math.sign(linie - mitte[k])) > 0 ? 1 : -1;
    return { seite: (j ? (raus > 0 ? 'ende' : 'anfang') : raus > 0 ? 'vorn' : 'hinten') as Seite, linie, raus, von: Math.min(A[j], B[j]), bis: Math.max(A[j], B[j]), vor: B[j] > A[j] };
  });
}
/**
 * Wie weit rund um das Haus aufgefüllt wird: vom Spalt aus nach beiden Seiten, auch um die Ecke, bis das Gelände mit und ohne Auffüllung gleich hoch liegt.
 * Endete der Streifen früher, spränge der Boden dort an der Fassade, ohne Mauer.
 */
function auslaufen(h: Haus, netz: Netz, q: Spalt, graben: Graben[], g: Gel): Spalt[] {
  const k = h.koerper, S = 0.2, ganz = { mitte: k.mitte, laenge: 400, tiefe: 400, richtung: 0 };
  const [mit, ohne] = [[{ ...graben[0], anWand: [ganz] }, ...graben.slice(1)], graben].map(x => gelaendeAmHaus({ ...k, graben: x }, g));
  // Alle 0.20 m ein Punkt dicht an der Wand, rund um das Haus.
  const ks = kanten(h, netz), rund = ks.flatMap(e => { const n = Math.max(1, Math.round((e.bis - e.von) / S)); return Array.from({ length: n }, (_, i) => { const m = e.von + ((e.bis - e.von) * (i + 0.5)) / n; return e.vor ? m : e.von + e.bis - m; }).map(m => ({ e, m })); });
  const hoch = rund.map(({ e, m }) => { const p = netz(punktVor(e, m, 0.02)); return mit(p) - ohne(p) > 0.04; }), N = rund.length;
  const drin = rund.map(({ e, m }) => e.seite === q.seite && Math.abs(e.linie - q.linie) < 0.05 && m > q.a - S && m < q.b + S);
  for (let weiter = true; weiter;) { weiter = false; for (let i = 0; i < N; i++) if (!drin[i] && hoch[i] && (drin[(i + 1) % N] || drin[(i + N - 1) % N])) drin[i] = weiter = true; }
  return ks.flatMap(e => {
    const m = rund.flatMap((x, i) => (x.e === e && drin[i] ? [x.m] : []));
    if (!m.length) return [];
    // Reicht er bis an die Hausecke, gehört das Feld davor dazu: sonst bliebe dort ein Loch.
    const a = Math.min(...m), b = Math.max(...m), um = SCHLITZ.licht + MAUER.dick;
    return [{ seite: e.seite, linie: e.linie, raus: e.raus, a: a < e.von + 1.5 * S ? e.von - um : a, b: b > e.bis - 1.5 * S ? e.bis + um : b }];
  });
}

/** Schliesst einen Spalt im neuen Gelände: aufgefüllt bis ans Haus; vor Fenstern, die sonst im Erdreich lägen, nur bis 0.15 m unter ihre Unterkante, und die Mauer für den Rest rückt hinaus. */
export function spaltSchliessen(h: Haus, netz: Netz, spalt: Spalt, graben: Graben[], g: Gel): Graben[] {
  const teile = auslaufen(h, netz, spalt, graben, g), kote = h.koerper.kote!;
  const mit: Graben[] = [{ ...graben[0], anWand: [...(graben[0].anWand ?? []), ...teile.map(q => davorRechteck(netz, q, SCHLITZ.licht + MAUER.dick, UEBER))] }, ...graben.slice(1)];
  const [neu, vorher] = [mit, graben].map(x => gelaendeAmHaus({ ...h.koerper, graben: x }, g)), weit = VOR_GLAS.licht + MAUER.dick / 2 + 0.03;
  // 0.15 m unter jedem Fenster, wie an der Fassade überall (GRUBE.unterBoden); was vorher schon höher lag, liegt nicht am Auffüllen.
  const frei = teile.flatMap(q => {
    const zu = glasAuf(h, q.seite).filter(x => x.b > q.a - UEBER - ACHSE && x.a < q.b + UEBER + ACHSE).filter(x => { const n = Math.ceil((x.b - x.a + 2 * ACHSE) / 0.2); return Array.from({ length: n + 1 }, (_, i) => netz(punktVor(q, x.a - ACHSE + ((x.b - x.a + 2 * ACHSE) * i) / n, 0.02))).some(p => neu(p) + kote > Math.max(x.unten - GRUBE.unterBoden, vorher(p) + kote) + 0.02); });
    return zu.length ? [{ ...davorRechteck(netz, q, weit, UEBER + weit), hoehe: Math.min(...zu.map(x => x.unten)) - GRUBE.unterBoden }] : [];
  });
  return frei.length ? [{ ...mit[0], freiVor: [...(graben[0].freiVor ?? []), ...frei] }, ...graben.slice(1)] : mit;
}
