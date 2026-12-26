/**
 * Tiefgarage und Rampe als Bauteile (26. Dezember). Bis dahin stand die Rampe in der Axonometrie als grauer Streifen auf dem Rasen, und
 * kein Schnitt zeigte, dass neben dem Haus ein Loch im Gelände ist. Seither liegt der Körper der Garage am Haus (`koerper.garage`, wie
 * das neue Gelände), und Schnitt A–A, B–B, Planset, Bericht und Axonometrie lesen ihn hier.
 *
 *   Garage   Boden auf der Sohle, 2.30 m lichte Höhe (VSS 40 291), Decke und Wände 0.25 m (Annahme). Wo sie unter einem Haus liegt, ist dessen
 *            Keller ihr Raum (sein Grundriss zeigt ihn als Tiefgarage): dort steht nur das Haus.
 *   Rampe    Fahrbahn nach dem geprüften Profil (garage.ts), darüber offen bis zum neuen Gelände, daneben Mauern; wo es mehr als 1.00 m
 *            hinuntergeht, ein Geländer von 1.00 m (SIA 358).
 *
 * Koordinaten der Teile: ein eigenes Achssystem mit der Rampe entlang x; z über Meer (ohne Gelände über dem Erdgeschossboden).
 */
import { enthaelt, flaecheMass, ohne, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import type { Baukoerper } from '@/lib/architekt/typen';
import type { Bauteil, Bauteilliste } from './bauteile';
import { FAHRT } from './fahrt';
import { DECKEL } from './garage';
import { achsen } from './index';
import { gelaendeAmHaus, type Gelaende } from './ort';
import { schnittbild, type Ebene, type Schnittbild, type SchnittTeil } from './schnittbild';

/** Wände, Boden und Decke der Garage, Meter (Annahme, nicht bemessen); Geländer und ab welcher Tiefe es steht. */
export const GARAGE_BAU = { wand: 0.25, platte: DECKEL.platte, gelaender: 1.0, gelaenderAb: 1.0 } as const;
/** Index der Garage in einem Schnittbild: kein Haus. */
export const GARAGE_INDEX = -1;

type Gel = Pick<Gelaende, 'neigung' | 'fall' | 'raster' | 'ebene'> | null | undefined;

export interface Garagenteile {
  liste: Bauteilliste;
  /** Das Achssystem, in dem die Teile liegen (für schnittbild.ts): ein Körper ohne Ausdehnung. */
  koerper: Baukoerper;
  /** Der offene Einschnitt der Rampe im Landesnetz, vom Kopf her: Kopf links, Fuss links, Fuss rechts, Kopf rechts. */
  einschnitt: Punkt[] | null;
}

/** Entlang der Rampe: Höhe der Fahrbahn an einem Abstand vom Kopf, linear zwischen den gerechneten Punkten. */
export function fahrbahnHoehe(r: { kopf: Punkt; punkte: { p: Punkt; z: number }[] }, s: number): number {
  const l = r.punkte.map(q => Math.hypot(q.p[0] - r.kopf[0], q.p[1] - r.kopf[1]));
  if (s <= l[0]) return r.punkte[0].z;
  for (let i = 1; i < l.length; i++) if (s <= l[i]) { const f = (s - l[i - 1]) / (l[i] - l[i - 1] || 1); return r.punkte[i - 1].z + (r.punkte[i].z - r.punkte[i - 1].z) * f; }
  return r.punkte[l.length - 1].z;
}

/** Die Bauteile von Garage und Rampe; null, wo es keine gibt. `haeuser`: ihre Grundflächen, unter ihnen zeigt das Haus den Raum. */
export function garageTeile(k: Baukoerper, gel: Gel, haeuser: Punkt[][] = []): Garagenteile | null {
  const g = k.garage;
  if (!g?.umriss.length) return null;
  const r = g.rampe, a = r?.kopf ?? g.umriss[0], b = r?.fuss ?? g.umriss[1], koerper: Baukoerper = { mitte: a, laenge: 0, tiefe: 0, richtung: Math.atan2(b[1] - a[1], b[0] - a[0]), vorn: Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.PI / 2, hoehe: 0, kote: k.kote, geschosse: [] };
  const { ex, ey, inLandesnetz } = achsen(koerper), lok = (p: Punkt): Punkt => { const d = [p[0] - a[0], p[1] - a[1]]; return [d[0] * ex[0] + d[1] * ex[1], d[0] * ey[0] + d[1] * ey[1]]; };
  const amHaus = gelaendeAmHaus(k, gel), boden = (p: Punkt) => amHaus(inLandesnetz(p)) + (k.kote ?? 0);
  const teile: Bauteil[] = [], setzen = (art: Bauteil['art'], flaeche: Flaeche, unten: Bauteil['unten'], oben: Bauteil['oben'], mehr: Partial<Bauteil> = {}) => { if (flaeche.length && flaecheMass(flaeche) > 0.01) teile.push({ art, flaeche, unten, oben, ...mehr }); };
  const { wand: w, platte: d } = GARAGE_BAU, kasten = (x0: number, x1: number, y0: number, y1: number): Flaeche => [[[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]];
  const unterHaus = haeuser.map((h): Flaeche => [[h.map(lok)]]), knicke: [Punkt, Punkt][] = [];

  // ---- Die Rampe: vom Kopf bei x = 0 zum Tor bei x = l.
  const l = r ? Math.hypot(b[0] - a[0], b[1] - a[1]) : 0, h2 = r ? r.breite / 2 : 0, mitWand = r ? kasten(0, l, -h2 - r.wand, h2 + r.wand) : [];
  if (r) {
    const z = (p: Punkt) => fahrbahnHoehe(r, p[0]), offen = (p: Punkt) => Math.max(z(p), boden(p));
    for (const q of r.punkte) { const x = lok(q.p)[0]; knicke.push([[x, -h2 - 9], [x, h2 + 9]]); }
    setzen('raum', kasten(0, l, -h2, h2), z, offen, { von: 'rampe' });
    setzen('decke', kasten(0, l, -h2 - r.wand, h2 + r.wand), p => z(p) - d, z, { von: 'rampe' });
    for (const [y0, y1] of [[-h2 - r.wand, -h2], [h2, h2 + r.wand]]) setzen('tragwand', kasten(0, l, y0, y1), p => (enthaelt([[g.umriss]], inLandesnetz(p)) ? g.sohle - d : z(p) - d), offen, { von: 'rampe' });
    // Das Geländer erst dort, wo es über 1.00 m hinuntergeht, und quer über dem Tor.
    const tief = Array.from({ length: Math.ceil(l * 4) + 1 }, (_, i) => Math.min(l, i / 4)).find(x => boden([x, 0]) - z([x, 0]) > GARAGE_BAU.gelaenderAb);
    if (tief != null) {
      for (const s of [-1, 1]) { const y = s * (h2 + r.wand / 2); setzen('gelaender', kasten(tief, l, y - 0.025, y + 0.025), offen, p => offen(p) + GARAGE_BAU.gelaender, { von: 'rampe' }); }
      setzen('gelaender', kasten(l + w / 2 - 0.025, l + w / 2 + 0.025, -h2, h2), boden, p => boden(p) + GARAGE_BAU.gelaender, { von: 'rampe' });
    }
  }
  // ---- Die Garage: nur neben den Häusern; darunter zeigt sie der Keller.
  const innen: Flaeche = ohne([[g.umriss.map(lok)]], ...unterHaus, mitWand), aussen = ohne([[randUm(g.umriss.map(lok), w)]], ...unterHaus), decke = g.sohle + FAHRT.licht;
  // Liegt die Rampe in der Garage, gehört ihr Streifen ihr: kein Boden darunter, keine Decke darüber.
  setzen('raum', innen, g.sohle, decke, { von: 'garage' });
  setzen('decke', ohne(aussen, mitWand), g.sohle - d, g.sohle, { von: 'garage' });
  setzen('decke', ohne(aussen, mitWand), decke, decke + d, { von: 'garage' });
  // Die Wand ringsum, offen am Tor.
  setzen('tragwand', ohne(aussen, [[g.umriss.map(lok)]], mitWand, ...(r ? [kasten(l - 0.6, l + 0.6, -h2, h2)] : [])), g.sohle, decke, { von: 'garage' });
  if (r && flaecheMass(innen) > 0) setzen('tragwand', kasten(l, l + w, -h2, h2), g.sohle + r.tor.licht, decke + d, { von: 'garage' });
  return { liste: { teile, oeffnungen: [], laeufe: [], podeste: [], augen: [], knicke, dach: null, dachTeile: [] }, koerper, einschnitt: r ? ([[0, -h2], [l, -h2], [l, h2], [0, h2]] as Punkt[]).map(inLandesnetz) : null };
}

/**
 * Garage und Rampe zum Schnitt der Häuser dazu. `null0`: Meereshöhe von ±0.00 der Zeichnung; `fenster`: so weit reicht das Bild (t von, bis),
 * was darüber hinausgeht, ist abgeschnitten.
 */
export function mitGarage(bild: Schnittbild, k: Baukoerper, gel: Gel, haeuser: Punkt[][], e: Ebene, null0: number, fenster?: [number, number]): Schnittbild {
  const g = garageTeile(k, gel, haeuser);
  if (!g) return bild;
  const kappen = (t: SchnittTeil): SchnittTeil[] => {
    if (!fenster || (t.t0 >= fenster[0] && t.t1 <= fenster[1])) return [t];
    const [a, b] = [Math.max(t.t0, fenster[0]), Math.min(t.t1, fenster[1])], bei = (x: number, p: number, q: number) => p + ((q - p) * (x - t.t0)) / (t.t1 - t.t0);
    return b - a < 0.02 ? [] : [{ ...t, t0: a, t1: b, u0: bei(a, t.u0, t.u1), u1: bei(b, t.u0, t.u1), o0: bei(a, t.o0, t.o1), o1: bei(b, t.o0, t.o1) }];
  };
  const teile = schnittbild([{ liste: g.liste, koerper: g.koerper, dz: -null0, index: GARAGE_INDEX }], e).teile.flatMap(kappen);
  if (!teile.length) return bild;
  const offen = teile.filter(t => t.art === 'raum' && t.von === 'rampe').map((t): [number, number] => [t.t0, t.t1]).sort((x, y) => x[0] - y[0]).reduce<[number, number][]>((l, q) => { const v = l[l.length - 1]; if (v && q[0] - v[1] < 0.01) v[1] = q[1]; else l.push([...q]); return l; }, []);
  // Die Garage zuerst: die Häuser stehen darüber.
  return { ...bild, teile: [...teile, ...bild.teile], ...(offen.length ? { offen } : {}) };
}

/** Wo Garage und Rampe geschnitten sind (t von, bis, z von, bis): dort steht keine Schrift. */
export const garageFelder = (b: Pick<Schnittbild, 'teile'>): [number, number, number, number][] => b.teile.filter(t => t.haus === GARAGE_INDEX && t.art !== 'raum').map(t => [t.t0, t.t1, Math.min(t.u0, t.u1), Math.max(t.o0, t.o1)]);

/** Ein konvexer Umriss, rundum um `d` Meter grösser. */
function randUm(r: Punkt[], d: number): Punkt[] {
  const links = r.reduce((s, a, i) => { const b = r[(i + 1) % r.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) > 0 ? 1 : -1;
  const kante = (a: Punkt, b: Punkt): [Punkt, Punkt] => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n: Punkt = [((b[1] - a[1]) / l) * links, (-(b[0] - a[0]) / l) * links]; return [[a[0] + n[0] * d, a[1] + n[1] * d], [b[0] + n[0] * d, b[1] + n[1] * d]]; };
  return r.map((p, i) => {
    const [a, b] = kante(r[(i + r.length - 1) % r.length], p), [c, e] = kante(p, r[(i + 1) % r.length]), u = [b[0] - a[0], b[1] - a[1]], v = [e[0] - c[0], e[1] - c[1]], n = u[0] * v[1] - u[1] * v[0];
    if (Math.abs(n) < 1e-9) return b;
    const t = ((c[0] - a[0]) * v[1] - (c[1] - a[1]) * v[0]) / n;
    return [a[0] + u[0] * t, a[1] + u[1] * t];
  });
}
