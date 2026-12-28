/**
 * Eine senkrechte Ebene schneidet die Liste der Bauteile (bauteile.ts): daraus entstehen die Schnitte A–A und B–B auf der Seite, im
 * Planset und im Bericht. Kein Schnitt setzt sich noch selbst etwas zusammen.
 *
 * Die Ebene steht als Linie im Grundriss: ein Punkt, die Richtung `u` (nach rechts im Bild) und der Blick `n` quer dazu. Geschnitten ist
 * jedes Bauteil, durch das die Linie geht, als Trapeze zwischen den Stellen, an denen sich seine Kanten ändern. Was in Blickrichtung
 * dahinter liegt, steht als Umriss da: aussen Dach, Balkone und zurückliegende Teile, innen der zweite Treppenlauf, sein Geländer und die
 * Türen und Fenster der Wand, die man vor sich hat.
 */
import type { Flaeche, Punkt } from '@/lib/architekt/geometrie';
import { achsen } from './index';
import type { Bauteil, BauteilArt, Bauteilliste, Hoehe } from './bauteile';
import type { Haus } from './typen';

/** Ein Schnitt als Linie im Landesnetz. */
export interface Ebene { o: Punkt; u: Punkt; n: Punkt }
/** Ein geschnittenes Stück: von t0 bis t1, unten u0 bis u1, oben o0 bis o1; `haus`: Index in der Liste der Häuser. */
export interface SchnittTeil { art: BauteilArt; haus: number; geschoss?: string; von?: Bauteil['von']; nr?: string; t0: number; t1: number; u0: number; u1: number; o0: number; o1: number }
/** Was hinter der Ebene steht, als Umriss (`linie`: als offener Zug); `tiefe`: wie weit dahinter. */
export interface Umrissteil { art: BauteilArt | 'lauf' | 'tuer'; punkte: Punkt[]; tiefe: number; linie?: true; haus: number }
export interface Schnittbild { teile: SchnittTeil[]; dahinter: Umrissteil[]; innen: Umrissteil[]; /** Wo der Boden offen ist (die Rampe der Tiefgarage, garage-teile.ts): dort läuft keine Geländelinie. */ offen?: [number, number][] }

/** Wie ein Bauteil im Schnitt gezeichnet wird: geschnitten schwarz, leichter Ausbau grau wie im Grundriss, Glas und Geländer dünn. */
export type Strich = 'raum' | 'schwarz' | 'grau' | 'duenn' | 'belag';
export const strichVon = (a: BauteilArt): Strich => (a === 'raum' ? 'raum' : a === 'glas' || a === 'tuerblatt' || a === 'gelaender' ? 'duenn' : a === 'sitzplatz' ? 'belag' : a === 'wand' || a === 'abseite' || a === 'lukarneWand' ? 'grau' : 'schwarz');

const wert = (h: Hoehe, p: Punkt) => (typeof h === 'number' ? h : h(p));
const EPS = 1e-4;

/** Wo eine Linie eine Fläche schneidet, t von bis. Genau auf einer Kante gilt die Seite, zu der geschaut wird. */
export function abschnitteVon(f: Flaeche, e: Ebene): [number, number][] {
  const ts: number[] = [];
  for (const v of f) for (const r of v) for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length], da = (a[0] - e.o[0]) * e.n[0] + (a[1] - e.o[1]) * e.n[1] - EPS, db = (b[0] - e.o[0]) * e.n[0] + (b[1] - e.o[1]) * e.n[1] - EPS;
    if ((da > 0) === (db > 0)) continue;
    const s = da / (da - db);
    ts.push((a[0] + (b[0] - a[0]) * s - e.o[0]) * e.u[0] + (a[1] + (b[1] - a[1]) * s - e.o[1]) * e.u[1]);
  }
  ts.sort((x, y) => x - y);
  // Stossen zwei Ringe derselben Fläche aneinander, ist es ein Stück.
  const aus: [number, number][] = [];
  for (let i = 0; i + 1 < ts.length; i += 2) { const v = aus[aus.length - 1]; if (v && ts[i] - v[1] < 1e-5) v[1] = ts[i + 1]; else aus.push([ts[i], ts[i + 1]]); }
  return aus.filter(([x, y]) => y - x > 0.005);
}
/** Lage der Knicke auf der Linie. */
function knickeVon(knicke: [Punkt, Punkt][], e: Ebene): number[] {
  const aus: number[] = [];
  for (const [a, b] of knicke) {
    const da = (a[0] - e.o[0]) * e.n[0] + (a[1] - e.o[1]) * e.n[1], db = (b[0] - e.o[0]) * e.n[0] + (b[1] - e.o[1]) * e.n[1];
    if ((da > 0) === (db > 0)) continue;
    const s = da / (da - db);
    aus.push((a[0] + (b[0] - a[0]) * s - e.o[0]) * e.u[0] + (a[1] + (b[1] - a[1]) * s - e.o[1]) * e.u[1]);
  }
  return aus;
}

/** Die Ebene im Achssystem eines Hauses. */
export function imHaus(e: Ebene, k: Haus['koerper']): Ebene {
  const { ex, ey } = achsen(k), d: Punkt = [e.o[0] - k.mitte[0], e.o[1] - k.mitte[1]], dreh = (v: Punkt): Punkt => [v[0] * ex[0] + v[1] * ex[1], v[0] * ey[0] + v[1] * ey[1]], q = dreh(d);
  return { o: [q[0] + k.laenge / 2, q[1] + k.tiefe / 2], u: dreh(e.u), n: dreh(e.n) };
}

/** Ein Bauteil geschnitten: Trapeze ohne leere Stücke. */
function geschnitten(b: Bauteil, e: Ebene, knicke: number[], dz: number, haus: number): SchnittTeil[] {
  const p = (t: number): Punkt => [e.o[0] + e.u[0] * t, e.o[1] + e.u[1] * t], aus: SchnittTeil[] = [];
  for (const [a, z] of abschnitteVon(b.flaeche, e)) {
    const fest = typeof b.unten === 'number' && typeof b.oben === 'number', stellen = fest ? [a, z] : [a, ...knicke.filter(t => t > a + 1e-3 && t < z - 1e-3).sort((x, y) => x - y), z];
    for (let i = 0; i + 1 < stellen.length; i++) {
      let t0 = stellen[i], t1 = stellen[i + 1];
      if (t1 - t0 < 1e-3) continue;
      // Kurz innerhalb der Enden gemessen: genau auf einer Kante gälte die Nachbarfläche.
      const an = (h: Hoehe) => { if (typeof h === 'number') return [h, h]; const d = Math.min(0.002, (t1 - t0) / 4), va = h(p(t0 + d)), vb = h(p(t1 - d)), st = (vb - va) / (t1 - t0 - 2 * d); return [va - st * d, vb + st * d]; };
      let [u0, u1] = an(b.unten), [o0, o1] = an(b.oben);
      if (![u0, u1, o0, o1].every(Number.isFinite)) continue;
      const h0 = o0 - u0, h1 = o1 - u1;
      if (h0 <= 1e-3 && h1 <= 1e-3) continue;
      // Wo die Oberkante unter die Unterkante fällt, endet das Stück.
      if (h0 < 0 || h1 < 0) { const s = h0 / (h0 - h1), ts = t0 + (t1 - t0) * s, us = u0 + (u1 - u0) * s, os = o0 + (o1 - o0) * s; if (h0 < 0) { t0 = ts; u0 = us; o0 = os; } else { t1 = ts; u1 = us; o1 = os; } }
      aus.push({ art: b.art, haus, ...(b.geschoss ? { geschoss: b.geschoss } : {}), ...(b.von ? { von: b.von } : {}), ...(b.nr ? { nr: b.nr } : {}), t0, t1, u0: u0 + dz, u1: u1 + dz, o0: o0 + dz, o1: o1 + dz });
    }
  }
  return aus;
}

/** Der Teil eines Rings hinter der Ebene. */
function hinten(r: Punkt[], e: Ebene): Punkt[] {
  const d = (q: Punkt) => (q[0] - e.o[0]) * e.n[0] + (q[1] - e.o[1]) * e.n[1] - 0.02, aus: Punkt[] = [];
  r.forEach((a, i) => { const b = r[(i + 1) % r.length], da = d(a), db = d(b); if (da >= 0) aus.push(a); if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const s = da / (da - db); aus.push([a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s]); } });
  return aus;
}
/** Konvexe Hülle, gegen den Uhrzeigersinn. */
function huelle(pk: Punkt[]): Punkt[] {
  const p = [...pk].sort((a, b) => a[0] - b[0] || a[1] - b[1]), kreuz = (o: Punkt, a: Punkt, b: Punkt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const halb = (l: Punkt[]) => { const h: Punkt[] = []; for (const q of l) { while (h.length >= 2 && kreuz(h[h.length - 2], h[h.length - 1], q) <= 1e-9) h.pop(); h.push(q); } return h.slice(0, -1); };
  return [...halb(p), ...halb([...p].reverse())];
}
const AUSSEN: BauteilArt[] = ['raum', 'dach', 'dachrand', 'kamin', 'aufbau', 'lukarneDach', 'lukarneWand', 'balkon', 'gelaender', 'vordach'];

/** Die Umrisse der Bauteile hinter der Ebene, von hinten nach vorn. */
function dahinterVon(l: Bauteilliste, e: Ebene, dz: number, haus: number): Umrissteil[] {
  const aus: Umrissteil[] = [], T = (q: Punkt) => (q[0] - e.o[0]) * e.u[0] + (q[1] - e.o[1]) * e.u[1], D = (q: Punkt) => (q[0] - e.o[0]) * e.n[0] + (q[1] - e.o[1]) * e.n[1];
  for (const b of l.teile) {
    if (!AUSSEN.includes(b.art) || (b.art === 'gelaender' && b.von !== 'balkon' && b.von !== 'terrasse') || (b.art === 'raum' && typeof b.oben !== 'number') || (b.art === 'lukarneWand' && typeof b.oben === 'number' && typeof b.unten === 'number')) continue;
    for (const v of b.flaeche) {
      const r = hinten(v[0], e);
      if (r.length < 3) continue;
      // Eine Dachfläche mit ihrer Oberkante, jedes andere Teil als Umriss seiner Ecken unten und oben.
      const tiefe = Math.min(...r.map(D)), oben = r.map((q): Punkt => [T(q), wert(b.oben, q) + dz]), punkte = b.art === 'dach' ? oben : huelle([...oben, ...r.map((q): Punkt => [T(q), wert(b.unten, q) + dz])]);
      if (punkte.length < 2 || !punkte.every(q => Number.isFinite(q[1]))) continue;
      const ts = punkte.map(q => q[0]), zs = punkte.map(q => q[1]), flaeche = Math.abs(punkte.reduce((s, q, i) => { const c = punkte[(i + 1) % punkte.length]; return s + q[0] * c[1] - c[0] * q[1]; }, 0)) / 2;
      if (Math.max(...ts) - Math.min(...ts) < 0.02 || Math.max(...zs) - Math.min(...zs) < 0.01) continue;
      // Genau von der Seite gesehen ist eine Dachfläche eine Linie.
      if (b.art === 'dach' && flaeche < 0.05) aus.push({ art: b.art, punkte: [punkte.reduce((x, y) => (y[0] < x[0] ? y : x)), punkte.reduce((x, y) => (y[0] > x[0] ? y : x))], tiefe, haus, linie: true });
      else aus.push({ art: b.art, punkte, tiefe, haus });
    }
  }
  return aus.sort((a, b) => b.tiefe - a.tiefe);
}

/** Was man im Haus hinter der Ebene sieht: im Treppenhaus Läufe, Podest und Geländer; an der nächsten Wand Türen und Fenster. */
function innenVon(l: Bauteilliste, e: Ebene, dz: number, haus: number): Umrissteil[] {
  const aus: Umrissteil[] = [], T = (q: Punkt) => (q[0] - e.o[0]) * e.u[0] + (q[1] - e.o[1]) * e.u[1], D = (q: Punkt) => (q[0] - e.o[0]) * e.n[0] + (q[1] - e.o[1]) * e.n[1];
  const ring = (r: { x0: number; y0: number; x1: number; y1: number }): Punkt[] => [[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]];
  for (const w of l.laeufe) {
    const m: Punkt = [(w.x0 + w.x1) / 2, (w.punkte[0][0] + w.punkte.at(-1)![0]) / 2], k = ring(w.kern).map(D);
    // Nur aus dem Treppenhaus selbst, und nur Läufe, die ganz dahinter liegen.
    if (Math.min(...k) > 0 || Math.max(...k) < 0 || D(m) < 0.3) continue;
    const zug = w.punkte.map(([y, z]): Punkt => [T([m[0], y]), z + dz]);
    aus.push({ art: 'lauf', punkte: zug, tiefe: D(m), linie: true, haus });
    const a = w.punkte[0], z = w.punkte.at(-1)!, steil = (z[1] - a[1] - (w.punkte[1][1] - a[1])) / (z[0] - a[0] || 1), hand = (y: number): Punkt => [T([m[0], y]), w.punkte[1][1] + steil * (y - a[0]) + 1 + dz];
    // Untersicht des Laufs und sein Handlauf mit den beiden Pfosten.
    aus.push({ art: 'lauf', punkte: [[T([m[0], a[0]]), w.unten(a[0]) + dz], [T([m[0], z[0]]), w.unten(z[0]) + dz]], tiefe: D(m), linie: true, haus });
    aus.push({ art: 'gelaender', punkte: [[hand(a[0])[0], w.punkte[1][1] + dz], hand(a[0]), hand(z[0]), [hand(z[0])[0], z[1] + dz]], tiefe: D(m), linie: true, haus });
  }
  // Türen und Fenster in der ersten Wand, auf die der Blick trifft.
  const waende = l.teile.filter(b => b.art === 'aussenwand' || b.art === 'tragwand' || b.art === 'wand' || b.art === 'glas' || b.art === 'tuerblatt');
  for (const o of l.oeffnungen) {
    const r = ring(o.r), ts = r.map(T), t0 = Math.min(...ts), t1 = Math.max(...ts), tief = Math.min(...r.map(D));
    if (tief < 0.05 || t1 - t0 < 0.4 || o.art === 'loggia') continue;
    const tm = (t0 + t1) / 2, zm = o.z0 + Math.min(1, (o.z1 - o.z0) / 2), strahl: Ebene = { o: [e.o[0] + e.u[0] * tm, e.o[1] + e.u[1] * tm], u: e.n, n: e.u };
    // Der Strahl vom Schnitt bis vor die Öffnung trifft keine andere Wand, und er beginnt im Haus.
    const drin = l.teile.some(b => b.art === 'raum' && b.geschoss === o.geschoss && abschnitteVon(b.flaeche, strahl).some(([a, z]) => a <= 0 && z > tief));
    if (!drin || waende.some(b => b.geschoss === o.geschoss && abschnitteVon(b.flaeche, strahl).some(([a, z]) => { if (z < 0.01 || a > tief - 0.01) return false; const p: Punkt = [strahl.o[0] + e.n[0] * Math.max(a, 0), strahl.o[1] + e.n[1] * Math.max(a, 0)]; return wert(b.unten, p) < zm && wert(b.oben, p) > zm; }))) continue;
    aus.push({ art: 'tuer', punkte: [[t0, o.z0 + dz], [t1, o.z0 + dz], [t1, o.z1 + dz], [t0, o.z1 + dz]], tiefe: tief, haus });
  }
  return aus;
}

export interface SchnittHaus { liste: Bauteilliste; koerper: Haus['koerper']; /** Sein Erdgeschossboden über ±0.00 der Zeichnung. */ dz: number; index: number }
/** Was dahinter steht, am Bildrand abgeschnitten wie das Gelände: der andere Flügel eines Winkels lief sonst unter die Höhenkoten. */
export function amBildrand(b: Schnittbild, von: number, bis: number): Schnittbild {
  const kappen = (p: Punkt[], offen: boolean, g: number, s: 1 | -1): Punkt[] => p.flatMap((a, i): Punkt[] => { const n = p[(i + 1) % p.length], da = s * (a[0] - g), dn = s * (n[0] - g), letzter = offen && i === p.length - 1; return [...(da >= 0 ? [a] : []), ...(!letzter && da * dn < 0 ? [[g, a[1] + ((n[1] - a[1]) * da) / (da - dn)] as Punkt] : [])]; });
  return { ...b, dahinter: b.dahinter.flatMap(u => { if (u.punkte.every(q => q[0] >= von && q[0] <= bis)) return [u]; const punkte = kappen(kappen(u.punkte, !!u.linie, von, 1), !!u.linie, bis, -1); return punkte.length > (u.linie ? 1 : 2) ? [{ ...u, punkte }] : []; }) };
}
/** Der ganze Schnitt durch alle Häuser, die er trifft, und was dahinter steht. */
export function schnittbild(haeuser: SchnittHaus[], e: Ebene): Schnittbild {
  const teile: SchnittTeil[] = [], dahinter: Umrissteil[] = [], innen: Umrissteil[] = [];
  for (const h of haeuser) {
    const lok = imHaus(e, h.koerper), kn = knickeVon(h.liste.knicke, lok);
    const da = h.liste.teile.flatMap(b => geschnitten(b, lok, kn, h.dz, h.index));
    teile.push(...da); dahinter.push(...dahinterVon(h.liste, lok, h.dz, h.index));
    if (da.some(t => t.art === 'raum')) innen.push(...innenVon(h.liste, lok, h.dz, h.index));
  }
  return { teile, dahinter: dahinter.sort((a, b) => b.tiefe - a.tiefe), innen };
}
/**
 * Das neue Gelände, unter jedem Haus bis an seine Bodenplatte: zwischen den Fundamentmauern (fundament.ts) wird aufgefüllt, dort bleibt kein
 * Hohlraum über dem gewachsenen Boden. Für das Erdreich der Schnitte; gemessen wird neben dem Haus.
 */
export function bisBodenplatte(linie: [number, number][], teile: Pick<SchnittTeil, 'art' | 'haus' | 't0' | 't1' | 'u0' | 'o0'>[]): [number, number][] {
  let aus = linie;
  for (const i of new Set(teile.filter(t => t.art === 'fundament').map(t => t.haus))) {
    const decken = teile.filter(t => t.haus === i && t.art === 'decke'), u = Math.min(...decken.map(t => t.u0)), platte = decken.filter(t => t.u0 < u + 0.05);
    if (!platte.length) continue;
    const [a, b, z] = [Math.min(...platte.map(t => t.t0)), Math.max(...platte.map(t => t.t1)), (u + platte[0].o0) / 2];
    if (b <= aus[0][0] || a >= aus[aus.length - 1][0]) continue;
    const bei = (t: number) => { const k = Math.max(1, aus.findIndex(q => q[0] >= t)), [p, q] = [aus[k - 1], aus[k]]; return p[1] + ((q[1] - p[1]) * (t - p[0])) / (q[0] - p[0] || 1); }, [za, zb] = [bei(a), bei(b)];
    aus = [...aus.filter(q => q[0] < a), [a, za], [a, Math.max(z, za)], ...aus.filter(q => q[0] > a && q[0] < b).map(([t, h]): [number, number] => [t, Math.max(z, h)]), [b, Math.max(z, zb)], [b, zb], ...aus.filter(q => q[0] > b)];
  }
  return aus;
}
/** Eine Linie (t, z) ohne die Strecken, auf denen der Boden offen ist: ihre Stücke. */
export function ohneStrecken(linie: [number, number][], offen: [number, number][] = []): [number, number][][] {
  const bei = (t: number): [number, number] => { const i = Math.max(1, linie.findIndex(q => q[0] >= t)), [p, q] = [linie[i - 1], linie[i]]; return [t, p[1] + ((q[1] - p[1]) * (t - p[0])) / (q[0] - p[0] || 1)]; };
  let stuecke = [linie];
  for (const [a, b] of offen) stuecke = stuecke.flatMap(l => {
    const von = l[0][0], bis = l[l.length - 1][0];
    if (b <= von || a >= bis) return [l];
    return [a > von ? [...l.filter(q => q[0] < a), bei(a)] : [], b < bis ? [bei(b), ...l.filter(q => q[0] > b)] : []].filter(x => x.length > 1);
  });
  return stuecke;
}
/** Ob der Boden bei `t` offen ist: dort gibt es weder Abgrabung noch Aufschüttung zu messen. */
export const bodenOffen = (offen: [number, number][] | undefined, t: number) => (offen ?? []).some(([a, b]) => t > a - 0.3 && t < b + 0.3);
/** Die vier Ecken eines geschnittenen Stücks (t, z). */
export const ecken = (t: SchnittTeil): Punkt[] => [[t.t0, t.u0], [t.t1, t.u1], [t.t1, t.o1], [t.t0, t.o0]];
