/**
 * Die Mauer unter dem untersten Geschoss, wo das Gelände tiefer liegt als dessen Bodenplatte (siebte Abnahme, 26. Dezember: an 5 von 116
 * freigegebenen Varianten schwebte das Haus in den Schnitten bis 1.78 m über dem Boden, während Ansicht, Axonometrie und Modell je ihre
 * eigene Mauer zogen). Sie steht in der Liste der Bauteile (bauteile.ts); Schnitte, Axonometrie, Planset und .glb lesen sie dort, die Ansicht
 * nimmt ihre Unterkante hier.
 *
 * Je Meter Fassade ein Stück bis `tief` unter das tiefste neue Gelände davor: abgetreppt, wie ein Streifenfundament am Hang gebaut wird
 * (Annahme; die Frosttiefe rechnet der Ingenieur).
 */
import type { Flaeche, Punkt } from '@/lib/architekt/geometrie';
import { achsen } from './index';
import { gelaendeAmHaus, mitGelaende, type Gelaende } from './ort';
import { DECKE_DICKE } from './wand';
import type { Haus, Seite } from './typen';

/** Länge eines Stücks, Tiefe unter dem Gelände, und so tief steckt die Unterkante der Bodenplatte ohne sie im Boden, Meter: sonst steht das Haus auf der Kante. */
export const FUNDAMENT = { stueck: 1, tief: 0.3, im: 0.05 } as const;
export interface Fundamentstueck { flaeche: Flaeche; unten: number; oben: number; seite: Seite; geschoss: string }

type Gel = Pick<Gelaende, 'neigung' | 'fall' | 'raster' | 'ebene'> | null | undefined;
/** Die Stücke um die Umrisse `ringe` (Achssystem), `dick` wie die Wand darüber; `z`: das neue Gelände, `oben`: die Unterkante der Bodenplatte, beide über demselben Nullpunkt. */
export function fundamentUm(ringe: Punkt[][], dick: number, oben: number, z: (p: Punkt) => number, geschoss: string): Fundamentstueck[] {
  const aus: Fundamentstueck[] = [];
  for (const r of ringe) {
    const links = r.reduce((s, a, i) => { const b = r[(i + 1) % r.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) > 0 ? 1 : -1;
    r.forEach((a, i) => {
      const b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / FUNDAMENT.stueck));
      if (l < 0.01) return;
      // `q` schaut ins Haus.
      const q: Punkt = [(-(b[1] - a[1]) / l) * links, ((b[0] - a[0]) / l) * links], P = (s: number, d = 0): Punkt => [a[0] + (b[0] - a[0]) * s + q[0] * d, a[1] + (b[1] - a[1]) * s + q[1] * d];
      const seite: Seite = Math.abs(q[1]) > Math.abs(q[0]) ? (q[1] > 0 ? 'hinten' : 'vorn') : q[0] > 0 ? 'anfang' : 'ende';
      for (let k = 0; k < n; k++) {
        const tiefst = Math.min(...[0, 0.25, 0.5, 0.75, 1].map(s => z(P((k + s) / n))));
        if (tiefst < oben + FUNDAMENT.im) aus.push({ flaeche: [[[P(k / n), P((k + 1) / n), P((k + 1) / n, dick), P(k / n, dick)]]], unten: tiefst - FUNDAMENT.tief, oben, seite, geschoss });
      }
    });
  }
  return aus;
}
/** Die Stücke eines Hauses, Höhen über seinem Erdgeschossboden; leer, wo die Bodenplatte überall im Gelände liegt. */
export function fundament(h: Haus, gel?: Gel): Fundamentstueck[] {
  if (!mitGelaende(gel)) return [];
  const g0 = h.grundrisse.reduce((x, g) => (g.geschoss.von < x.geschoss.von ? g : x)), eg = h.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')?.geschoss.von ?? 0, { inLandesnetz } = achsen(h.koerper), z = gelaendeAmHaus(h.koerper, gel);
  return fundamentUm(g0.aussen.map(v => v[0]), g0.band.x0, g0.geschoss.von - eg - DECKE_DICKE, p => z(inLandesnetz(p)), g0.kurz);
}
