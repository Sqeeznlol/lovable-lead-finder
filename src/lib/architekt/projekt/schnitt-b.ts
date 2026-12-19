/**
 * Schnitt B–B durch das Treppenhaus (Lücke 2, docs/smart-architekt.md; architekt-wissen «Aus echten Plänen»:
 * echte Pläne haben mindestens zwei Schnitte, einer durch die Treppe). Der Schnitt A–A der Studie liegt quer durch die
 * Mitte des ersten Hauses (schnitt-daten.ts); B–B liegt parallel dazu durch die Lauflinie des ersten Laufs, so zeigt er
 * die Treppe geschnitten (Lauf 1) und in Ansicht (Lauf 2), die Decken und die Höhen.
 *
 * Koordinaten im Schnitt: t quer zum Haus von der Rückseite (0) zur Wohnseite (Tiefe), z über dem EG-Boden.
 * Schnittmarken im Grundriss: Linie bei x, Blickpfeile zur Stirnseite am Anfang, auf jedem Geschoss gleich.
 */
import type { Punkt } from '@/lib/architekt/geometrie';
import { MASSE } from './katalog';
import { DECKE_DICKE } from './wand';
import type { Haus } from './typen';

export interface Schnittmarke { buchstabe: 'A' | 'B'; x: number; /** Blick: wohin der Betrachter schaut (−1: zur Stirnseite am Anfang). */ blick: -1 | 1 }
export interface SchnittBGeschoss { name: string; von: number; bis: number; t0: number; t1: number; kern: boolean }
export interface SchnittB {
  x: number;
  tiefe: number;
  geschosse: SchnittBGeschoss[];
  /** Treppenläufe als Stufenlinie (t, z): `geschnitten` liegt in der Schnittebene, sonst dahinter in Ansicht. */
  laeufe: { geschnitten: boolean; punkte: Punkt[] }[];
  /** Zwischenpodeste als geschnittene Platte (Jury 19. Dezember: «die Läufe enden ohne Zwischenpodest»): t von, bis, Oberkante z. */
  podeste: { t0: number; t1: number; z: number }[];
  /** Wände des Treppenhauses (t von, bis). */
  kern: [number, number];
  wand: number;
  decke: number;
  eg: number;
  kote: number | null;
}

/** Die Schnittmarken eines Hauses: A–A durch die Mitte (nur das erste Haus, wie der Schnitt der Studie), B–B durch die Treppe. */
export function schnittmarken(h: Haus, erstes: boolean): Schnittmarke[] {
  const out: Schnittmarke[] = [];
  if (erstes) out.push({ buchstabe: 'A', x: h.koerper.laenge / 2, blick: -1 });
  const b = schnittB(h);
  if (b) out.push({ buchstabe: 'B', x: b.x, blick: -1 });
  return out;
}

export function schnittB(h: Haus): SchnittB | null {
  const mitKern = h.grundrisse.filter(g => g.kerne.length);
  if (!mitKern.length) return null;
  const c0 = mitKern[0].kerne[0];
  const x = c0.laeufe[0]?.lauflinie[0]?.[0] ?? (c0.rahmen.x0 + c0.rahmen.x1) / 2;
  const eg = h.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')?.geschoss.von ?? 0;
  const wand = h.grundrisse[0].band.x0;
  const geschosse = [...h.grundrisse].sort((a, b) => a.geschoss.von - b.geschoss.von).map(g => ({
    name: g.kurz, von: g.geschoss.von - eg, bis: g.geschoss.bis - eg, t0: g.band.y0 - wand, t1: g.band.y1 + wand,
    kern: g.kerne.some(c => c.rahmen.x0 <= x && c.rahmen.x1 >= x),
  }));
  const laeufe: SchnittB['laeufe'] = [];
  const podeste: SchnittB['podeste'] = [];
  // Treppen von jedem Geschoss mit Kern zum nächsten: Lauf 1 bis zum Zwischenpodest, Lauf 2 weiter.
  for (let i = 0; i + 1 < geschosse.length; i++) {
    const g = geschosse[i];
    if (!g.kern || !geschosse[i + 1].kern) continue;
    const gr = [...h.grundrisse].sort((a, b) => a.geschoss.von - b.geschoss.von)[i];
    const c = gr.kerne.find(k => k.rahmen.x0 <= x && k.rahmen.x1 >= x) ?? gr.kerne[0];
    const hoehe = g.bis - g.von;
    // Das Zwischenpodest liegt an der Rückwand des Kerns (kern.ts: Podest, dann Lauf), auf halber Geschosshöhe.
    podeste.push({ t0: c.rahmen.y0, t1: c.rahmen.y0 + MASSE.podest, z: g.von + hoehe / 2 });
    c.laeufe.forEach((l, j) => {
      const ys = l.stufen.map(s => s[0][1]);
      const lo = Math.min(...ys), hi = Math.max(...ys);
      const steigt = l.lauflinie[0][1] > l.lauflinie[l.lauflinie.length - 1][1];
      const n = Math.max(1, l.stufen.length - 1);
      const z0 = g.von + (j * hoehe) / 2, dz = hoehe / 2 / n;
      const punkte: Punkt[] = [];
      for (let s = 0; s < n; s++) {
        const ta = steigt ? hi - (s * (hi - lo)) / n : lo + (s * (hi - lo)) / n;
        const tb = steigt ? hi - ((s + 1) * (hi - lo)) / n : lo + ((s + 1) * (hi - lo)) / n;
        punkte.push([ta, z0 + s * dz], [ta, z0 + (s + 1) * dz], [tb, z0 + (s + 1) * dz]);
      }
      laeufe.push({ geschnitten: j === 0, punkte });
    });
  }
  return { x, tiefe: h.koerper.tiefe, geschosse, laeufe, podeste, kern: [c0.rahmen.y0, c0.rahmen.y1], wand, decke: DECKE_DICKE, eg, kote: h.koerper.kote };
}
