/**
 * Der Anbau auf der Parzelle (24. Dezember, Abnahme zu Stäfa: «Lage, Grenzabstände und Zugang des eigentlichen Projekts
 * lassen sich nicht prüfen»): die gemessenen Abstände zur Grenze mit dem verlangten Mass, der Weg von der Strasse zur
 * Haustür und die Linie des Schnitts A–A. Lageplan und Schnitt lesen beides hier.
 */
import { enthaelt, type Punkt } from './geometrie';
import type { BestandAnbau } from './bestand-anbau';
import { hoeheIm, type GelaendeRaster } from './gelaende-raster';
import type { Baufeld } from './typen';

export interface Abstand { von: Punkt; bis: Punkt; mass: number; soll: number; seite: 'anfang' | 'ende' | 'garten'; gross: boolean }

const lot = (p: Punkt, a: Punkt, b: Punkt): Punkt => {
  const l2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, f = l2 ? Math.min(1, Math.max(0, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l2)) : 0;
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
};
const weit = (a: Punkt, b: Punkt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Je freie Fassade des Anbaus der kürzeste Abstand zur Nachbargrenze, mit dem Mass, das die Bauordnung dort verlangt. */
export function abstaende(e: Pick<BestandAnbau, 'anbau'>, feld: Pick<Baufeld, 'grenze'>): Abstand[] {
  const p = e.anbau.plan;
  if (!p) return [];
  const klein = Math.min(...feld.grenze.filter(g => g.art === 'nachbar').map(g => g.abstand));
  const seiten: { seite: Abstand['seite']; a: Punkt; b: Punkt; m: Punkt }[] = [
    { seite: 'anfang', a: p.welt(0, 0), b: p.welt(0, p.T), m: p.welt(1, p.T / 2) }, { seite: 'ende', a: p.welt(p.L, 0), b: p.welt(p.L, p.T), m: p.welt(p.L - 1, p.T / 2) }, { seite: 'garten', a: p.welt(0, p.T), b: p.welt(p.L, p.T), m: p.welt(p.L / 2, p.T - 1) },
  ];
  return seiten.flatMap(({ seite, a, b, m }) => {
    const mf: Punkt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n: Punkt = [mf[0] - m[0], mf[1] - m[1]];
    let best: Abstand | null = null;
    for (const g of feld.grenze) {
      if (g.art !== 'nachbar') continue;
      // Nur Grenzen vor dieser Fassade, und die Ecken beider Strecken gegen die andere (parallel genügt eine).
      for (const [von, bis] of [[a, lot(a, g.a, g.b)], [b, lot(b, g.a, g.b)], [lot(g.a, a, b), g.a], [lot(g.b, a, b), g.b]] as [Punkt, Punkt][]) {
        const v: Punkt = [bis[0] - von[0], bis[1] - von[1]], d = weit(von, bis);
        if (d < 1e-6 || (v[0] * n[0] + v[1] * n[1]) / d / Math.hypot(...n) < 0.7) continue;
        if (!best || d < best.mass) best = { von, bis, mass: d, soll: g.abstand, seite, gross: g.abstand > klein + 0.01 };
      }
    }
    return best ? [best] : [];
  });
}

/** Die Haustür am Treppenhaus: Mitte auf der Aussenfläche und die Richtung nach aussen. */
export function haustuer(e: Pick<BestandAnbau, 'anbau'>): { p: Punkt; n: Punkt } | null {
  const t = e.anbau.teile.find(x => x.eingang);
  if (!t) return null;
  const w = (t.richtung * Math.PI) / 180, s = t.eingang === 'l+' ? 1 : -1, n: Punkt = [-Math.sin(w) * s, Math.cos(w) * s];
  return { p: [t.mitte[0] + (n[0] * t.tiefe) / 2, t.mitte[1] + (n[1] * t.tiefe) / 2], n };
}

/** Abstand des Wegs zu den Häusern, m. */
const WEG_FREI = 1.2;

/** Der kürzeste Fussweg auf der Parzelle von der Haustür zur Strasse, um die Häuser herum: über höchstens drei Ecken. */
export function zugang(e: Pick<BestandAnbau, 'anbau'>, feld: Pick<Baufeld, 'grenze' | 'grundstueck'>, bestand: Punkt[]): Punkt[] | null {
  const tuer = haustuer(e);
  if (!tuer) return null;
  const start: Punkt = [tuer.p[0] + tuer.n[0] * 1.5, tuer.p[1] + tuer.n[1] * 1.5];
  const haeuser = [bestand, ...e.anbau.teile.map(t => t.ring)];
  const frei = (a: Punkt, b: Punkt) => {
    const n = Math.max(1, Math.ceil(weit(a, b) / 0.25));
    for (let i = 0; i <= n; i++) {
      const q: Punkt = [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n];
      if (haeuser.some(h => enthaelt([[h]], q) || h.some((x, k) => weit(q, lot(q, x, h[(k + 1) % h.length])) < WEG_FREI - 0.25)) || (i < n && !enthaelt(feld.grundstueck, q))) return false;
    }
    return true;
  };
  const ziele = feld.grenze.filter(g => g.art === 'strasse' || g.art === 'weg').flatMap(g => { const k = Math.max(1, Math.round(g.laenge)); return Array.from({ length: k + 1 }, (_, i): Punkt => [g.a[0] + ((g.b[0] - g.a[0]) * i) / k, g.a[1] + ((g.b[1] - g.a[1]) * i) / k]); });
  const ecken = haeuser.flatMap(h => { const c: Punkt = [h.reduce((s, p) => s + p[0], 0) / h.length, h.reduce((s, p) => s + p[1], 0) / h.length]; return h.map((p): Punkt => { const d = weit(p, c); return [p[0] + ((p[0] - c[0]) / d) * WEG_FREI * 1.5, p[1] + ((p[1] - c[1]) / d) * WEG_FREI * 1.5]; }); });
  // Dijkstra über Start, Hausecken und die Punkte an der Strasse.
  const knoten = [start, ...ecken, ...ziele], dist = knoten.map(() => Infinity), vor = knoten.map(() => -1), fertig = knoten.map(() => false);
  dist[0] = 0;
  for (;;) {
    let k = -1;
    for (let i = 0; i < knoten.length; i++) if (!fertig[i] && dist[i] < Infinity && (k < 0 || dist[i] < dist[k])) k = i;
    if (k < 0) return null;
    if (k > ecken.length) { const aus: Punkt[] = []; for (let i = k; i >= 0; i = vor[i]) aus.unshift(knoten[i]); return [tuer.p, ...aus]; }
    fertig[k] = true;
    for (let i = 1; i < knoten.length; i++) { const d = dist[k] + weit(knoten[k], knoten[i]); if (!fertig[i] && d < dist[i] - 1e-9 && frei(knoten[k], knoten[i])) { dist[i] = d; vor[i] = k; } }
  }
}

export interface AnbauSchnittLinie {
  /** Punkt auf der Linie, `t` Meter vom Bestand weg (0 an seiner Fassade zur Fuge). */
  bei: (t: number) => Punkt;
  /** Wo die Linie im Plan des Anbaus liegt (x) und welche Wohnung sie trifft. */
  x: number; fuge: number;
  /** Der Bestand auf der Linie und die Parzellengrenzen, in t. */
  bestand: [number, number]; grenze: [number, number];
}

/** Die Linie A–A: quer durch beide Häuser, in der Achse der einen Wohnungstür, also durch Treppenlauf, Tür und innere Treppe. */
export function schnittLinie(e: Pick<BestandAnbau, 'anbau' | 'treppe'>, grundstueck: Baufeld['grundstueck'], bestand: Punkt[]): AnbauSchnittLinie | null {
  const p = e.anbau.plan;
  if (!p || !e.treppe) return null;
  const x = p.mitte >= p.L / 2 ? p.mitte - 0.65 : p.mitte + 0.65, fuge = e.treppe.laenge;
  const bei = (t: number) => p.welt(x, t - fuge);
  const schnitte = (r: Punkt[]) => {
    const o = bei(0), q = bei(1), u: Punkt = [q[0] - o[0], q[1] - o[1]], n: Punkt = [-u[1], u[0]];
    return r.flatMap((a, i) => { const b = r[(i + 1) % r.length], da = (a[0] - o[0]) * n[0] + (a[1] - o[1]) * n[1], db = (b[0] - o[0]) * n[0] + (b[1] - o[1]) * n[1]; if ((da > 0) === (db > 0)) return []; const f = da / (da - db); return [(a[0] + (b[0] - a[0]) * f - o[0]) * u[0] + (a[1] + (b[1] - a[1]) * f - o[1]) * u[1]]; }).sort((m, k) => m - k);
  };
  const h = schnitte(bestand), g = grundstueck.flatMap(v => schnitte(v[0]));
  if (h.length < 2 || !g.length) return null;
  const links = g.filter(t => t <= h[0]), rechts = g.filter(t => t >= fuge + p.T);
  return { bei, x, fuge, bestand: [h[0], Math.min(h[h.length - 1], 0.05)], grenze: [links.length ? Math.max(...links) : h[0] - 4, rechts.length ? Math.min(...rechts) : fuge + p.T + 4] };
}

/** Höhe des Geländes über ±0.00 an einem Punkt; ohne Raster eben auf null. */
export const gelaendeUeber = (r: GelaendeRaster | null | undefined, null0: number | null | undefined) => (p: Punkt): number => (r && null0 != null ? hoeheIm(r, p) - null0 : 0);
