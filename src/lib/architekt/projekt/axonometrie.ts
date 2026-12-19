/**
 * Eine Vorschau des Projekts als Axonometrie von Südwesten (Isometrie, 30°),
 * wie sie im Wettbewerb neben den Plänen steht: je Geschoss ein Quader mit
 * Aussenwand, auf den zwei sichtbaren Fassaden die Fenster und Loggien.
 * Gezeichnet wird von hinten nach vorn (Maleralgorithmus); bei Rechtecken
 * ohne Durchdringung reicht das.
 *
 * Dazu (19. Dezember, nach den Lücken zu echten Plänen): das Grundstück als
 * Fläche, der Schatten der Häuser auf dem Boden (Sonne aus Süden, 35° hoch:
 * Mittag zur Tag-und-Nacht-Gleiche bei 47° Nord, 90° − 47° = 43°, gerundet
 * flacher, damit der Schatten zu sehen ist; Annahme fürs Bild) und Loggien
 * als Einschnitt mit Boden und Rückwand statt als Fläche auf der Fassade.
 *
 * Nur zum Ansehen: die Masse stehen in den Plänen und im 3D-Modell.
 */
import type { Flaeche, Punkt } from '@/lib/architekt/geometrie';
import { achsen } from './index';
import type { Bauprojekt, Seite } from './typen';

export interface AxoFlaeche { punkte: Punkt[]; art: 'grundstueck' | 'schatten' | 'dach' | 'wand' | 'wandSchatten' | 'fenster' | 'loggia' | 'laibung' }
/** Sonne für den Schatten: Höhe über dem Horizont (Annahme fürs Bild). */
export const SONNE_HOEHE = (35 * Math.PI) / 180;
const C = Math.cos(Math.PI / 6), S = Math.sin(Math.PI / 6);
/** Blick aus Südwesten: Ost nach rechts oben, Nord nach links oben. */
const bild = (e: number, n: number, z: number): Punkt => [(e - n) * C, -(e + n) * S - z];

export function axonometrie(p: Bauprojekt, wand = p.wand ?? 0.4, grundstueck?: Flaeche): { flaechen: AxoFlaeche[]; rahmen: [number, number, number, number] } {
  const m = p.haeuser[0].koerper.mitte;
  type Box = { tiefe: number; z: number; f: AxoFlaeche[] };
  const boxen: Box[] = [];
  const schattenJe = new Map<string, AxoFlaeche>(), hoechst = new Map<string, number>();
  for (const h of p.haeuser) {
    const { inLandesnetz } = achsen(h.koerper);
    const W = (x: number, y: number): Punkt => { const q = inLandesnetz([x, y]); return [q[0] - m[0], q[1] - m[1]]; };
    for (const g of h.grundrisse) {
      if (g.geschoss.art === 'unter' && g.geschoss.bis <= 0.01) continue;
      const b = g.band;
      const x0 = b.x0 - wand, x1 = b.x1 + wand, y0 = b.y0 - wand, y1 = b.y1 + wand;
      const z0 = Math.max(0, g.geschoss.von), z1 = g.geschoss.bis;
      const ecken: [Seite, Punkt, Punkt][] = [['hinten', [x0, y0], [x1, y0]], ['ende', [x1, y0], [x1, y1]], ['vorn', [x1, y1], [x0, y1]], ['anfang', [x0, y1], [x0, y0]]];
      const f: AxoFlaeche[] = [];
      const raeume = [...g.kerne.map(c => c.treppenhaus), ...g.wohnungen.flatMap(w => w.raeume)];
      for (const [seite, a, c] of ecken) {
        const A = W(a[0], a[1]), B = W(c[0], c[1]);
        // Sichtbar ist eine Fassade, deren Normale nach Südwesten zeigt (zum Betrachter: e + n nimmt ab).
        // Der Ring läuft im Landesnetz im Uhrzeigersinn (ex × ey = −1): aussen liegt links der Kante.
        const nx = -(B[1] - A[1]), ny = B[0] - A[0];
        if (nx + ny >= 0) continue;
        f.push({ punkte: [bild(A[0], A[1], z0), bild(B[0], B[1], z0), bild(B[0], B[1], z1), bild(A[0], A[1], z1)], art: nx < ny ? 'wand' : 'wandSchatten' });
        const auf = (x: number, y: number): Punkt => seite === 'hinten' ? [x, y0] : seite === 'vorn' ? [x, y1] : seite === 'anfang' ? [x0, y] : [x1, y];
        for (const fe of raeume.flatMap(r => r.fenster).filter(fe => fe.seite === seite)) {
          const hoehe = fe.flaeche / Math.max(0.01, Math.hypot(fe.b[0] - fe.a[0], fe.b[1] - fe.a[1]));
          const zt = z1 - 0.5, zb = Math.max(z0 + 0.3, zt - hoehe);
          const P = W(...auf(fe.a[0], fe.a[1])), Q = W(...auf(fe.b[0], fe.b[1]));
          f.push({ punkte: [bild(P[0], P[1], zb), bild(Q[0], Q[1], zb), bild(Q[0], Q[1], zt), bild(P[0], P[1], zt)], art: 'fenster' });
        }
        for (const r of raeume.filter(r => r.art === 'loggia' && r.offen?.includes(seite))) {
          // Eingeschnitten: Öffnung dunkel, dahinter der Boden der Loggia (hell) und die Rückwand in ihrer Tiefe.
          const t = r.teile[0];
          const laengs = seite === 'vorn' || seite === 'hinten';
          const [pa, pb] = laengs ? [auf(t.x0, 0), auf(t.x1, 0)] : [auf(0, t.y0), auf(0, t.y1)];
          const tief = laengs ? t.y1 - t.y0 : t.x1 - t.x0;
          const n: Punkt = seite === 'hinten' ? [0, tief] : seite === 'vorn' ? [0, -tief] : seite === 'anfang' ? [tief, 0] : [-tief, 0];
          const P = W(...pa), Q = W(...pb), Pi = W(pa[0] + n[0], pa[1] + n[1]), Qi = W(pb[0] + n[0], pb[1] + n[1]);
          const zb = z0 + 0.3;
          f.push({ punkte: [bild(P[0], P[1], zb), bild(Q[0], Q[1], zb), bild(Q[0], Q[1], z1), bild(P[0], P[1], z1)], art: 'loggia' });
          f.push({ punkte: [bild(Pi[0], Pi[1], z1 - 0.3), bild(Qi[0], Qi[1], z1 - 0.3), bild(Q[0], Q[1], z1 - 0.3), bild(P[0], P[1], z1 - 0.3)], art: 'laibung' });
          f.push({ punkte: [bild(P[0], P[1], zb), bild(Q[0], Q[1], zb), bild(Qi[0], Qi[1], zb), bild(Pi[0], Pi[1], zb)], art: 'laibung' });
        }
      }
      const D = [W(x0, y0), W(x1, y0), W(x1, y1), W(x0, y1)];
      // Schatten auf dem Boden: die Grundfläche und ihr Bild in der Höhe z1, nach Norden geworfen; die Hülle der acht Punkte.
      const weit = z1 / Math.tan(SONNE_HOEHE);
      // Je Haus ein Schatten, der des höchsten Geschosses (sonst dunkeln sich die Geschosse übereinander ab).
      if (z1 >= (hoechst.get(h.name) ?? -Infinity)) { hoechst.set(h.name, z1); schattenJe.set(h.name, { punkte: huelle([...D, ...D.map(q => [q[0], q[1] + weit] as Punkt)]).map(q => bild(q[0], q[1], 0)), art: 'schatten' }); }
      f.push({ punkte: D.map(q => bild(q[0], q[1], z1)), art: 'dach' });
      // Je Haus eine Tiefe (Mitte des Hauses): sonst kommt ein schmaleres Attika vor die Geschosse darunter.
      const mi = W(h.koerper.laenge / 2, h.koerper.tiefe / 2);
      boxen.push({ tiefe: mi[0] + mi[1], z: z0, f });
    }
  }
  // Hinten (grosses e + n) zuerst, innerhalb gleicher Lage von unten nach oben.
  boxen.sort((a, b) => b.tiefe - a.tiefe || a.z - b.z);
  const grund: AxoFlaeche[] = (grundstueck ?? []).map(v => ({ punkte: v[0].map(q => bild(q[0] - m[0], q[1] - m[1], 0)), art: 'grundstueck' as const }));
  const flaechen = [...grund, ...schattenJe.values(), ...boxen.flatMap(b => b.f)];
  const xs = flaechen.flatMap(f => f.punkte.map(q => q[0])), ys = flaechen.flatMap(f => f.punkte.map(q => q[1]));
  return { flaechen, rahmen: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
}

/** Konvexe Hülle (Andrew), gegen den Uhrzeigersinn. */
function huelle(pk: Punkt[]): Punkt[] {
  const p = [...pk].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const kreuz = (o: Punkt, a: Punkt, b: Punkt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const u: Punkt[] = [], l: Punkt[] = [];
  for (const q of p) { while (l.length >= 2 && kreuz(l[l.length - 2], l[l.length - 1], q) <= 0) l.pop(); l.push(q); }
  for (const q of [...p].reverse()) { while (u.length >= 2 && kreuz(u[u.length - 2], u[u.length - 1], q) <= 0) u.pop(); u.push(q); }
  return [...l.slice(0, -1), ...u.slice(0, -1)];
}
