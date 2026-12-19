/**
 * Drei bis vier ganze Projekte je Variante der Studie, jedes mit einem
 * klaren Szenario (Julian, 19. Dezember: «drei, vier Pläne verschiedene
 * ... zu verschiedenen Szenarien, auch die Aussenwand und wie das Haus
 * aussehen sollte»). Damit ist auch die Frage 3.5 gegen 4.5 Zimmer keine
 * Entscheidung des Programms mehr: beide stehen da, Tim und Julian wählen.
 *
 * Ein Szenario ändert nur, was ein Architekt in einer Variantenstudie
 * ändert: den Wohnungsmix, nach dem die Breiten gewählt werden, ob der
 * Grundriss den Mustern des Orts folgt, und den Aufbau der Aussenwand
 * (und mit ihm die Wanddicke). Volumen und Ziffer bleiben die der Studie;
 * eine dickere Wand nimmt Fläche weg, nie dazu (über die Ziffer wird nie
 * gebaut).
 *
 * Die Empfehlung ist eine Regel, keine Meinung: zuerst die wenigsten
 * verletzten Regeln, dann die meisten ruhigen Zimmer, dann die höchste
 * Hauptnutzfläche (Annahme, bis Tim anders entscheidet).
 */
import type { Baurecht, Variante } from '@/lib/architekt/typen';
import { achsen, bauprojekt } from './index';
import { MIX } from './katalog';
import { sonnenAnteil, zurStrasse } from './ort';
import type { Bauprojekt, Befund } from './typen';
import { uWert, wandBefunde, wandDicke, WANDAUFBAUTEN, type Wandaufbau, type WandArt } from './wand';

export type SzenarioId = 'ruhig' | 'zimmer' | 'familien' | 'maximal';
interface Vorgabe { id: SzenarioId; name: string; ziel: string; mix: Record<number, number>; ohneOrtMuster: boolean; wand: WandArt; zimmerMax?: number; mixGewicht?: number; kernKosten?: number }

/** Die Szenarien; Mix je als Annahme (Markt, nicht gelesen), wie der Grundmix in katalog.ts. */
export const SZENARIEN: Vorgabe[] = [
  { id: 'ruhig', name: 'Ruhig', ziel: 'Grundriss folgt dem Ort: über Eck oder Nebenräume zur Strasse, Zimmer zur ruhigen Seite', mix: MIX, ohneOrtMuster: false, wand: 'putz' },
  { id: 'zimmer', name: 'Mehr Zimmer', ziel: 'durchgesteckte Wohnungen, grösser, ohne Rücksicht auf die Strasse', mix: { 3.5: 0.3, 4.5: 0.7 }, ohneOrtMuster: true, wand: 'putz', mixGewicht: 3, kernKosten: 0.6 },
  { id: 'familien', name: 'Familien', ziel: 'grosse Wohnungen ab 4.5 Zimmern, Gärten im Erdgeschoss', mix: { 3.5: 0.2, 4.5: 0.6, 5.5: 0.2 }, ohneOrtMuster: false, wand: 'holz', mixGewicht: 8, kernKosten: 1 },
  { id: 'maximal', name: 'Viele Wohnungen', ziel: 'kleinere Wohnungen, so viele wie Platz haben', mix: { 1.5: 0.2, 2.5: 0.5, 3.5: 0.3 }, ohneOrtMuster: true, wand: 'klinker', zimmerMax: 3.5, mixGewicht: 3, kernKosten: 0 },
];

export interface Szenario {
  id: SzenarioId;
  name: string;
  ziel: string;
  projekt: Bauprojekt;
  wand: Wandaufbau;
  u: number;
  dicke: number;
  wohnungen: number;
  mixText: string;
  hnf: number;
  /** Ausnützung (AZ: Anteil) oder Baumasse je m² (BMZ) wie die Studie sie zählt, mit der Fläche innerhalb dieser Aussenwand. */
  ausnuetzung: number;
  zifferArt: 'AZ' | 'BMZ';
  /** Mittlerer Anteil der Sonnenstunden am 20. März an der Wohnseite; null ohne Ort. */
  sonne: number | null;
  zimmerStrasse: number;
  rot: Befund[];
}

const de = (n: number, s = 0) => n.toLocaleString('de-CH', { minimumFractionDigits: s, maximumFractionDigits: s });

export interface SzenarienErgebnis { szenarien: Szenario[]; empfohlen: SzenarioId; grund: string }

export function szenarien(v: Variante, recht?: Parameters<typeof bauprojekt>[1] & Partial<Pick<Baurecht, 'zone'>>): SzenarienErgebnis | null {
  const aus: Szenario[] = [];
    for (const s of SZENARIEN) {
    const wand = WANDAUFBAUTEN[s.wand];
    const dicke = wandDicke(wand);
    const p = bauprojekt(v, recht, { wand: dicke, mix: s.mix, ohneOrtMuster: s.ohneOrtMuster, zimmerMax: s.zimmerMax, mixGewicht: s.mixGewicht, kernKosten: s.kernKosten });
    if ('grund' in p) continue;
    // Gleich ist derselbe Mix mit bis 2 % Unterschied in der Hauptnutzfläche: dann zählt das erste Szenario.
    const mixText = p.mix.map(x => `${x.anzahl} × ${de(x.zimmer, 1)}`).join(', ');
    if (aus.some(a => a.mixText === mixText && Math.abs(a.hnf - p.flaechen.HNF) <= 0.02 * a.hnf)) continue;
    const hoehe = Math.max(...p.haeuser.flatMap(h => h.grundrisse.map(g => g.geschoss.bis))) + 0.3;
    const wb = wandBefunde(wand, hoehe);
    p.befunde.push(...wb);
    const innenAlt = v.koerper.reduce((t, k) => t + k.geschosse.filter(g => g.art === 'voll').reduce((u, g) => u + g.innen, 0), 0);
    const innenNeu = p.haeuser.reduce((t, h) => t + h.grundrisse.filter(g => g.geschoss.art === 'voll').reduce((u, g) => u + (g.band.x1 - g.band.x0) * (g.band.y1 - g.band.y0), 0), 0);
    const ausnuetzung = (v.ziffer.erreicht * (innenAlt > 0 ? Math.min(1, innenNeu / innenAlt) : 1)) / Math.max(1, v.ziffer.flaeche);
    const sonne = v.ort ? p.haeuser.reduce((t, h) => t + sonnenAnteil(h.vorn, v.ort!), 0) / p.haeuser.length : null;
    const zimmerStrasse = p.haeuser.reduce((t, h) => {
      const { winkel } = achsen(h.koerper);
      return t + h.grundrisse.flatMap(g => g.wohnungen).flatMap(w => w.raeume).filter(r => r.art === 'zimmer' && r.fassaden.some(sd => zurStrasse(winkel(sd), v.ort))).length;
    }, 0);
    aus.push({
      id: s.id, name: s.name, ziel: s.ziel, projekt: p, wand, u: uWert(wand), dicke,
      wohnungen: p.wohnungen.length, mixText,
      hnf: p.flaechen.HNF, ausnuetzung, zifferArt: v.ziffer.art, sonne, zimmerStrasse, rot: p.befunde.filter(b => b.hart && !b.ok),
    });
  }
  if (!aus.length) return null;
  // «Ruhig» heisst es nur, wenn es wirklich die wenigsten Zimmer an der Strasse hat; sonst ist es der Grundmix am Ort.
  const r = aus.find(a => a.id === 'ruhig');
  if (r && aus.some(a => a.zimmerStrasse < r.zimmerStrasse)) { r.name = 'Ausgewogen'; r.ziel = 'Grundmix 20 % 2.5, 45 % 3.5, 35 % 4.5 Zimmer, Grundriss nach dem Ort'; }
  const sortiert = [...aus].sort((a, b) => a.rot.length - b.rot.length || a.zimmerStrasse - b.zimmerStrasse || b.hnf - a.hnf);
  const e = sortiert[0];
  const grund = `«${e.name}» empfohlen: ${e.rot.length ? `${e.rot.length} verletzte ${e.rot.length === 1 ? 'Regel' : 'Regeln'}` : 'keine verletzte Regel'}, ${e.zimmerStrasse ? `${e.zimmerStrasse} Zimmer an der Strasse` : 'kein Zimmer an der Strasse'}, ${de(e.hnf)} m² Hauptnutzfläche (Regel: erst wenige Verstösse, dann ruhige Zimmer, dann Fläche).`;
  return { szenarien: aus, empfohlen: e.id, grund };
}
