/**
 * Grundrisse für Häuser an der Strassenecke, mehrkantige und lange Häuser (Quartiererhaltungszonen der Stadt Zürich).
 *
 * zeile-spaenner.ts legt zwei Reihen Zimmer neben das Treppenhaus; an einer Ecke, wo das Haus auf zwei Seiten 12 m tief ist und
 * die Hofseite einspringt, geht das nicht auf (27 von 78 Häusern ohne Plan, 25. Dezember 2026). Hier liegen die Wohnungen rund um
 * das Treppenhaus und die Zimmer rund um den Gang der Wohnung, ein Raum nach dem anderen entlang der Fassade (zeile-kette.ts). Der
 * Raum an der Hausecke hat Fenster nach zwei Seiten; er wird, wo es geht, das Wohnen.
 *
 * Gesucht wird mit einem gezählten Vorrat und festen Zufallszahlen: dasselbe Haus hat auf jedem Gerät denselben Grundriss.
 */
import { abstandPunktStrecke, gemeinsam, ohne, vereint, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import { tuerFrei, type Hoch } from './zeile-kopf';
import { abschliessen, drinnen, mass, uebergross, WOHNEN_HOECHST, WOHNEN_NIE, ZM, type Oben, type ZGrundriss, type ZRaum, type ZRaumArt, type ZTuer } from './zeile-plan';
import { feld, flaeche, kette, kontakt, mitte, punktBei, waende, wandlaenge, type Kette, type KLicht, type Wand } from './zeile-kette';
import { moebel } from './zeile-moebel';
import { raumGeht } from './zeile-gang';
import { istBad, nasszelle, VOLL } from './zeile-bad';
import { badTueren, hatTuer, tuerenRichten } from './zeile-rest';
import { TH, TH_HOECHST, type SPlan, type Vorrat, type ZKern } from './zeile-spaenner';
import { GANG_ANTEIL, GANG_HOECHST } from './zeile-wohnung';

const LW = ZM.leicht, KW = TH.wand, TW = ZM.trenn;
const abst = (a: Punkt, b: Punkt) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const plus = (o: Punkt, d: Punkt, x: number, n: Punkt, y: number): Punkt => [o[0] + d[0] * x + n[0] * y, o[1] + d[1] * x + n[1] * y];
/** Feste Folge von Zufallszahlen. */
const wuerfel = (s: number) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
const gegenUhr = (r: Punkt[]) => (flaeche(r) < 0 ? [...r].reverse() : r);
/** Gerade Punkte und Splitter weg. */
function glatt(r: Punkt[]): Punkt[] {
  const o = r.filter((p, i) => abst(p, r[(i + 1) % r.length]) > 1e-3);
  // Punkt um Punkt: alle zugleich verlöre ein feiner Bogen jeden seiner Punkte, und die Sehne liefe durch die Wand (Q23).
  for (let i = 0; i < o.length && o.length > 3;) { const p = o[i], a = o[(i + o.length - 1) % o.length], b = o[(i + 1) % o.length], l = abst(a, b) || 1; if (Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l > 2e-3) i++; else o.splice(i, 1); }
  return o;
}
const groesstes = (f: Flaeche): Punkt[] => { let b: Punkt[] = [], m = 0; for (const v of f) { const x = Math.abs(flaeche(v[0])); if (x > m) { m = x; b = v[0]; } } return b.length ? glatt(gegenUhr(b)) : b; };
/** Eine Trennwand mit ihrer Stärke, an den Enden und am Knick um die halbe Stärke länger. */
const wandKasten = (w: Wand, d: number): Flaeche[] => w.pts.slice(1).map((b, i) => { const a = w.pts[i], l = abst(a, b) || 1, e: Punkt = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n: Punkt = [-e[1], e[0]]; return [[[plus(a, e, -d / 2, n, -d / 2), plus(a, e, l + d / 2, n, -d / 2), plus(a, e, l + d / 2, n, d / 2), plus(a, e, -d / 2, n, d / 2)]]]; });

// --------------------------------------------------------------- Eine Wohnung um ihren Gang

/** Wo die Wohnung liegt: ihr lichter Umriss, die Stücke davon am Podest (dort sitzt ihre Tür), ihre Fenster. */
export interface EFrage { ring: Punkt[]; tuer: [Punkt, Punkt][]; licht: KLicht[]; dach: boolean; /** Liegt dieser Punkt des Umrisses an einer Fassade mit Öffnungen? Dort steht keine Küche. */ fassade: (m: Punkt) => boolean; /** In einem Raum müssen WC, Lavabo und Dusche oder Wanne Platz haben: der zweite Versuch, wo das fertige Geschoss kein ganzes Bad hat. */ bad?: boolean; /** Dazu keines, in das eine Hausecke ragt, und keine Dusche unter 2.5 m². */ streng?: boolean }
export interface EWohnung { raeume: ZRaum[]; tueren: ZTuer[]; zimmer: number; wert: number }
/** Die Stellgrössen: Gang entlang dem Podest (von, bis), ein Arm quer dazu, die Bäder an einem der beiden. */
interface Gang { seg: number; von: number; bis: number; arm: { x: number; w: number; l: number } | null; nass: { am: 0 | 1; seite: 1 | -1; ab: number; tief: number; art: number } | null }
interface Kasten { r: Punkt[]; art: 'gang' | ZRaumArt; name: string; tuer?: ZTuer }
const NASS: ZRaumArt[][] = [['bad'], ['bad', 'dusche'], ['bad', 'reduit'], ['bad', 'dusche', 'reduit']];
const NAME: Partial<Record<ZRaumArt, string>> = { bad: 'Bad', dusche: 'Dusche/WC', reduit: 'Reduit', zimmer: 'Zimmer', wohnen: 'Wohnen/Essen/Küche' };
const GB = 1.25;
/** Zuschlag je Wohnung nach Zimmern, wie in zeile-wohnung.ts. */
const JE_WOHNUNG = [-8, 9, 13, 9, -4];

/** Der Gang mit den Bädern als Kästen im Lichten; null, wo er nicht aufgeht. */
function kernBauen(f: EFrage, g: Gang): { kaesten: Kasten[]; tuer: ZTuer } | null {
  const [a, b] = f.tuer[g.seg], l = abst(a, b), e: Punkt = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], m: Punkt = [-e[1], e[0]];
  const P = (x: number, y: number) => plus(a, e, x, m, y), K = (x0: number, y0: number, x1: number, y1: number): Punkt[] => [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)];
  const strahl = (o: Punkt, d: Punkt) => { let t = 1e9; f.ring.forEach((p, i) => { const q = f.ring[(i + 1) % f.ring.length], ex = q[0] - p[0], ey = q[1] - p[1], det = d[0] * ey - d[1] * ex; if (Math.abs(det) < 1e-9) return; const u = ((p[0] - o[0]) * ey - (p[1] - o[1]) * ex) / det, w = ((p[0] - o[0]) * d[1] - (p[1] - o[1]) * d[0]) / det; if (u > 1e-6 && w >= 0 && w <= 1) t = Math.min(t, u); }); return t; };
  const t0 = Math.max(0.02, g.von), t1 = Math.min(l - 0.02, g.bis);
  if (t1 - t0 < 1.0) return null;
  // Bliebe bis zur Wand am Ende nur ein Schlitz, reicht der Gang bis an sie.
  let von = g.von, bis = g.bis;
  const mL = strahl(P(t0 + 0.05, GB / 2), [-e[0], -e[1]]), mR = strahl(P(t1 - 0.05, GB / 2), e), luftL = mL - (t0 + 0.05 - von), luftR = mR - (bis - t1 + 0.05);
  if (luftL < 0) von -= luftL; if (luftR < 0) bis += luftR;
  if (luftL < 0.75) von = t0 + 0.05 - mL - 0.3;
  if (luftR < 0.75) bis = t1 - 0.05 + mR + 0.3;
  const kaesten: Kasten[] = [{ r: K(von, 0, bis, GB), art: 'gang', name: 'Diele' }];
  let armRahmen: { o: Punkt; d: Punkt; q: Punkt; l: number } | null = null;
  if (g.arm) {
    const x = Math.max(von, Math.min(bis - GB, g.arm.x)), d: Punkt = [m[0] * Math.cos(g.arm.w) + e[0] * Math.sin(g.arm.w), m[1] * Math.cos(g.arm.w) + e[1] * Math.sin(g.arm.w)], q: Punkt = [d[1], -d[0]], o = P(x + GB / 2, GB / 2);
    let lang = g.arm.l; const frei = strahl(o, d); if (frei - lang < 0.75) lang = frei + 0.3;
    const roh = [plus(o, d, 0, q, -GB / 2), plus(o, d, 0, q, GB / 2), plus(o, d, lang, q, GB / 2), plus(o, d, lang, q, -GB / 2)];
    kaesten.push({ r: gegenUhr(roh), art: 'gang', name: 'Diele' });
    armRahmen = { o, d, q, l: lang };
  }
  if (g.nass) {
    const n = g.nass, arm = n.am === 1 ? armRahmen : null;
    if (n.am === 1 && !arm) return null;
    // Rahmen der Seite: Anfang, Richtung am Gang entlang, Richtung vom Gang weg.
    const o = arm ? plus(arm.o, arm.q, (GB / 2) * n.seite, arm.d, GB / 2) : P(von, GB), d = arm ? arm.d : e, q: Punkt = arm ? [arm.q[0] * n.seite, arm.q[1] * n.seite] : m, hoechst = arm ? arm.l - GB / 2 : bis - von;
    let x = n.ab;
    for (const art of NASS[n.art]) {
      const br = art === 'bad' ? Math.max(1.7, 3.6 / n.tief) : art === 'dusche' ? Math.max(1.2, 2.15 / n.tief) : 1.0;
      if (x + Math.min(br, 0.95) > hoechst + 0.05) return null;
      const r = gegenUhr([plus(o, d, x, q, LW), plus(o, d, x + br, q, LW), plus(o, d, x + br, q, LW + n.tief), plus(o, d, x, q, LW + n.tief)]), tb = 0.75, tx = Math.max(x + 0.08, Math.min(x + (br - tb) / 2, hoechst - tb - 0.08));
      const A = plus(o, d, tx, q, LW / 2), B = plus(o, d, tx + tb, q, LW / 2);
      kaesten.push({ r, art, name: NAME[art]!, tuer: { a: A, b: B, auf: d[0] * q[1] - d[1] * q[0] > 0 ? 1 : -1, wand: LW } });
      x += br + LW;
    }
  }
  const tm = Math.max(t0 + 0.52, Math.min(t1 - 0.52, (t0 + t1) / 2));
  return { kaesten, tuer: { a: P(tm - 0.47, -KW / 2), b: P(tm + 0.47, -KW / 2), auf: 1, wand: KW } };
}
const dicker = (r: Punkt[], d: number): Punkt[] => { const n = r.length; return r.map((p, i) => { const a = r[(i + n - 1) % n], b = r[(i + 1) % n], l1 = abst(a, p) || 1, l2 = abst(p, b) || 1, u: Punkt = [(p[0] - a[0]) / l1, (p[1] - a[1]) / l1], v: Punkt = [(b[0] - p[0]) / l2, (b[1] - p[1]) / l2]; return [p[0] + (u[0] - v[0]) * d, p[1] + (u[1] - v[1]) * d] as Punkt; }); };

/** Überdecken sich zwei Vierecke um mehr als zwei Zentimeter (Trennachsen)? */
function decken(a: Punkt[], b: Punkt[]): boolean {
  for (const r of [a, b]) for (let i = 0; i < r.length; i++) {
    const p = r[i], q = r[(i + 1) % r.length], l = abst(p, q) || 1, n: Punkt = [(q[1] - p[1]) / l, (p[0] - q[0]) / l], auf = (x: Punkt[]) => { const w = x.map(z => z[0] * n[0] + z[1] * n[1]); return [Math.min(...w), Math.max(...w)]; };
    const [a0, a1] = auf(a), [b0, b1] = auf(b);
    if (a1 < b0 + 0.02 || b1 < a0 + 0.02) return false;
  }
  return true;
}
/** Der grösste Kreis in einem Raum, ungefähr: so breit ist er an der besten Stelle. Ab `genug` hört die Suche auf. */
function weite(r: Punkt[], genug: number): number {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  let b = 0;
  // Erst, ob der Punkt innen liegt, dann der Abstand, und nur so weit, bis er unter dem besten liegt: das spart zwei Drittel.
  const rand = (x: number, y: number) => {
    let d = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const ay = r[j][1], by = r[i][1]; if ((by > y) !== (ay > y) && x < ((r[i][0] - r[j][0]) * (y - ay)) / (by - ay) + r[j][0]) d = !d; }
    if (!d) return 0;
    const unter = b * b; let m = Infinity;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const ax = r[j][0], ay = r[j][1], ex = r[i][0] - ax, ey = r[i][1] - ay, l2 = ex * ex + ey * ey; let t = l2 ? ((x - ax) * ex + (y - ay) * ey) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const dx = x - ax - t * ex, dy = y - ay - t * ey, q = dx * dx + dy * dy; if (q < m) { m = q; if (m <= unter) return 0; } }
    return Math.sqrt(m);
  };
  const N = 7; let bx = 0, by = 0;
  // Von der Mitte nach aussen: meist genügt der erste Blick.
  for (const i of [3, 2, 4, 1, 5, 0, 6]) for (const j of [3, 2, 4, 1, 5, 0, 6]) { const x = x0 + ((x1 - x0) * (i + 0.5)) / N, y = y0 + ((y1 - y0) * (j + 0.5)) / N, m = rand(x, y); if (m >= genug) return m; if (m > b) { b = m; bx = x; by = y; } }
  if (b < genug * 0.55) return b;
  for (let s = Math.max(x1 - x0, y1 - y0) / N / 2; s > 0.05 && b < genug; s /= 2) for (const [dx, dy] of [[s, 0], [-s, 0], [0, s], [0, -s]]) { const m = rand(bx + dx, by + dy); if (m > b) { b = m; bx += dx; by += dy; } }
  return b;
}

interface Wahl { art: ZRaumArt | 'rest'; m2: number; wert: number; nord: boolean; gut: boolean }
interface Loesung { wert: number; gut: boolean; raeume: { k: Kette; a: Wand; b: Wand; w: Wahl; tuer: { von: number; bis: number } | null }[]; zimmer: number; bau: NonNullable<ReturnType<typeof kernBauen>>; gang: Punkt[] }

const kreuzMass = (m: Punkt, a: Punkt, b: Punkt) => ((b[0] - a[0]) * (m[1] - a[1]) - (b[1] - a[1]) * (m[0] - a[0])) / (abst(a, b) || 1);
/** Was ein Feld zwischen zwei Wänden sein kann. */
function moeglich(k: Kette, a: Wand, b: Wand, offen: [number, number][], dach: boolean, fassade: (m: Punkt) => boolean, streng = false): Wahl[] {
  const r = feld(k, a, b);
  if (!r) return [];
  const m2 = flaeche(r) - ((wandlaenge(a) + wandlaenge(b)) * LW) / 2;
  if (m2 < 0.02) return m2 > -0.05 ? [{ art: 'rest', m2: 0, wert: 0, nord: false, gut: true }] : [];
  if (m2 > 75) return [];
  if (m2 < 0.7) return [{ art: 'rest', m2, wert: -3 * m2 - 0.5, nord: false, gut: true }];
  const t = kontakt(k, a, b, offen), tb = t ? t.bis - t.von - 0.1 : 0; // ab der halben Wandstärke an beiden Enden
  let glas = 0, hell = 0;
  for (const x of k.licht) if (x.s > a.sA + x.l.halb - 0.01 && x.s < b.sA - x.l.halb + 0.01) { glas += x.l.m2; if (!x.l.nord) hell += x.l.m2; }
  const soll = m2 / 10 + (dach ? 0.2 : 0.05), nord = hell < soll, out: Wahl[] = [];
  if (m2 < 9.9 || glas < soll) {
    const eng = m2 < 11 ? weite(r, 0.85) - LW / 4 : 9;
    const lang = r.reduce((x, p, i) => x + abst(p, r[(i + 1) % r.length]), 0) ** 2 / m2;
    if (tb >= 0.85 && m2 >= 3.4 && m2 <= 9 && eng >= 0.78 && lang < 23) out.push({ art: 'bad', m2, wert: -1.0 * Math.max(0, m2 - 5), nord: false, gut: true });
    if (tb >= 0.8 && m2 >= (streng ? 2.5 : 2.0) && m2 <= 4.5 && eng >= 0.58 && lang < 23) out.push({ art: 'dusche', m2, wert: -0.5, nord: false, gut: true });
    if (tb >= 0.8 && m2 >= 0.9 && m2 <= 7 && eng >= 0.42 && lang < 30) out.push({ art: 'reduit', m2, wert: 1 - 0.7 * Math.max(0, m2 - 2), nord: false, gut: true });
    if (!out.length) out.push({ art: 'rest', m2, wert: -30 - m2 - (glas < soll ? 0 : 5), nord: false, gut: false });
    if (m2 < 9.9) return out;
  }
  if (glas < soll) { out.push({ art: 'zimmer', m2, wert: -45 - 10 * (soll - glas), nord, gut: false }); return out; }
  // Arme und Schläuche: gemessen am Umfang gegen die Fläche (ein Quadrat hat 16, ein Zimmer von 3 × 6 m 18).
  const um = r.reduce((x, p, i) => x + abst(p, r[(i + 1) % r.length]), 0), form = (um * um) / m2;
  const w = weite(r, 1.7) - LW / 4, tuer = tb >= 0.95 ? 0 : -30 - 10 * (0.95 - tb), fenster = k.licht.filter(x => x.l.m2 > 0 && x.s > a.sA && x.s < b.sA);
  const ecke = fenster.length > 1 && fenster.some(x => fenster.some(y => x.l.n[0] * y.l.n[0] + x.l.n[1] * y.l.n[1] < 0.5));
  if (m2 <= 31) out.push({ art: 'zimmer', m2, wert: m2 - 1.0 * Math.max(0, m2 - 18) - 1.5 * Math.max(0, 11.5 - m2) + tuer - (w < 1.22 ? 30 + 20 * (1.22 - w) : 0) - 1.6 * Math.max(0, form - 18.2), nord, gut: !tuer && w >= 1.22 });
  // Die Küche braucht 2.40 m gerade Wand ohne Tür und ohne Fenster; am Gang geht die Tür davon ab.
  const wand = m2 < 18 ? 0 : Math.max(...r.map((p, i) => { const q = r[(i + 1) % r.length], l = abst(p, q); return l < 2.45 || fassade(mitte(p, q)) ? 0 : t && Math.abs(kreuzMass(punktBei(k.innen, k.sI, t.von), p, q)) < 0.02 && Math.abs(kreuzMass(punktBei(k.innen, k.sI, t.bis), p, q)) < 0.02 ? l - (l - 1.2 > 2.5 ? 0 : 1.2) : l; }));
  const kueche = wand >= 2.45 ? 0 : -32;
  if (m2 >= 18 && m2 <= WOHNEN_NIE) out.push({ art: 'wohnen', m2, wert: kueche + m2 - 0.7 * Math.max(0, m2 - 42) - 2 * Math.max(0, m2 - WOHNEN_HOECHST) - 1.5 * Math.max(0, 25 - m2) + tuer - (w < 1.62 ? 30 + 20 * (1.62 - w) : 0) + (ecke ? 4 : 0) - 0.9 * Math.max(0, form - 21), nord, gut: !tuer && !kueche && w >= 1.62 });
  return out;
}

const NZ = 5, NB = 3, NN = 5, ZU = 2 * NZ * NB * NN, zu = (w: number, z: number, b: number, n: number) => w + 2 * (z + NZ * (b + NB * n));
/** Die beste Teilung der Fläche um einen Gang. */
function teilen(f: EFrage, g: Gang): Loesung | null {
  const bau = kernBauen(f, g);
  if (!bau) return null;
  const P: Flaeche = [[f.ring]], gangTeile = bau.kaesten.filter(x => x.art === 'gang');
  // Kein Bad im Freien, beim zweiten Versuch auch keines, in das eine Hausecke ragt (Z047: davon blieb ein Splitter), keines, das der Gang überdeckt; der Gang ganz in der Wohnung ausser an seinen Enden.
  for (const x of bau.kaesten) if (x.art !== 'gang') { for (const p of x.r) if (!drinnen(f.ring, p)) return null; if (f.streng && f.ring.some(p => drinnen(x.r, p))) return null; for (const y of gangTeile) if (decken(x.r, y.r)) return null; }
  const C = vereint(...bau.kaesten.map(x => [[dicker(x.r, LW)]] as Flaeche));
  if (C.length !== 1 || C[0].length > 1) return null;
  const kern = C[0][0], rest = ohne(P, C), gang = groesstes(gemeinsam(P, vereint(...gangTeile.map(x => [[x.r]] as Flaeche)))), gM = Math.abs(flaeche(gang));
  if (gM < 1.9) return null; // Kleiner ist es kein Vorraum (zeile-rest.ts schlägt ihn dem Raum daneben zu).
  const amKern = (m: Punkt) => kern.some((p, i) => { const q = kern[(i + 1) % kern.length], l = abst(p, q) || 1, t = ((m[0] - p[0]) * (q[0] - p[0]) + (m[1] - p[1]) * (q[1] - p[1])) / l; return t > -1e-3 && t < l + 1e-3 && Math.abs((m[0] - p[0]) * (q[1] - p[1]) - (m[1] - p[1]) * (q[0] - p[0])) / l < 0.02; });
  // Zustand: Wohnen, Zimmer, Nasszellen, Räume nach Norden; der Wert ist die Summe über die Räume.
  const eigene = bau.kaesten.filter(x => x.art === 'bad' || x.art === 'dusche').length, nn = bau.kaesten.filter(x => x.art !== 'gang').reduce((s, x) => s + Math.abs(flaeche(x.r)), 0);
  let stand = new Float64Array(ZU).fill(-Infinity); stand[zu(0, 0, Math.min(NB - 1, eigene), 0)] = 0;
  const spur: { k: Kette; ws: Wand[]; von: Int32Array; wahl: (Wahl | null)[]; offen: [number, number][] }[] = [];
  let verlust = 0;
  for (const v of rest) {
    const ring = glatt(gegenUhr(v[0]));
    if (v.length > 1) return null;
    const m = Math.abs(flaeche(ring));
    if (m < 0.6) { verlust += m; continue; }
    const k = kette(ring, amKern, f.licht);
    if (!k) return null;
    // Wo am Kern der Gang liegt: nur dort sitzt eine Tür.
    const offen: [number, number][] = [];
    for (let i = 0; i + 1 < k.innen.length; i++) for (const x of gangTeile) for (let j = 0; j < 4; j++) {
      const p = x.r[j], q = x.r[(j + 1) % 4], a = k.innen[i], b = k.innen[i + 1], l = abst(a, b), d: Punkt = [(b[0] - a[0]) / (l || 1), (b[1] - a[1]) / (l || 1)];
      if (l < 0.6) continue;
      const lot = (z: Punkt) => (z[0] - a[0]) * d[1] - (z[1] - a[1]) * d[0], auf = (z: Punkt) => (z[0] - a[0]) * d[0] + (z[1] - a[1]) * d[1];
      if (Math.abs(Math.abs(lot(p)) - LW) > 0.025 || Math.abs(Math.abs(lot(q)) - LW) > 0.025) continue;
      const u = Math.max(0, Math.min(auf(p), auf(q))), w = Math.min(l, Math.max(auf(p), auf(q)));
      if (w - u > 0.6) offen.push([k.sI[i] + u, k.sI[i] + w]);
    }
    const ws = waende(k, { neben: k.licht.length < 9 ? [0, -0.4, 0.4] : [0], quer: 2.6 }), n = ws.length;
    const st: Float64Array[] = Array.from({ length: n }, () => new Float64Array(ZU).fill(-Infinity)), von = new Int32Array(n * ZU).fill(-1), wahl: (Wahl | null)[] = Array(n * ZU).fill(null);
    st[0] = stand;
    for (let i = 0; i < n; i++) {
      let lebt = false; for (let z = 0; z < ZU; z++) if (st[i][z] > -Infinity) { lebt = true; break; }
      if (!lebt) continue;
      for (let j = i + 1; j < n; j++) for (const o of moeglich(k, ws[i], ws[j], offen, f.dach, f.fassade, f.streng)) {
        const dw = o.art === 'wohnen' ? 1 : 0, dz = o.art === 'zimmer' ? 1 : 0, db = o.art === 'bad' || o.art === 'dusche' ? 1 : 0, dn = o.nord && (dw || dz) ? 1 : 0;
        for (let w = 0; w + dw < 2; w++) for (let z = 0; z + dz < NZ; z++) for (let b = 0; b + db < NB; b++) for (let x = 0; x + dn < NN; x++) {
          const s = st[i][zu(w, z, b, x)]; if (s === -Infinity) continue;
          const y = zu(w + dw, z + dz, b + db, x + dn), e = s + o.wert;
          if (e > st[j][y]) { st[j][y] = e; von[j * ZU + y] = i * ZU + zu(w, z, b, x); wahl[j * ZU + y] = o; }
        }
      }
    }
    spur.push({ k, ws, von, wahl, offen });
    stand = st[n - 1];
  }
  const ganz = Math.abs(flaeche(f.ring));
  let best = -Infinity, bz = -1;
  for (let w = 0; w < 2; w++) for (let z = 0; z < NZ; z++) for (let b = 0; b < NB; b++) for (let x = 0; x < NN; x++) {
    const i = zu(w, z, b, x); if (stand[i] === -Infinity) continue;
    const e = stand[i] - (w ? 0 : 60) - (b ? (z >= 3 && b < 2 ? (z > 3 ? 35 : 5) : 0) : 40) - (w + z > 1 && x > (w + z) / 2 ? 35 : 0) + JE_WOHNUNG[z] - 0.6 * uebergross(z + 1.5, ganz)
      - 1.5 * Math.max(0, gM - GANG_ANTEIL * ganz) - (gM > Math.max((GANG_HOECHST + 0.01) * ganz, 5.6) ? 30 + 5 * (gM - GANG_HOECHST * ganz) : 0) - 0.4 * Math.max(0, nn - 9) - 3 * verlust;
    if (e > best) { best = e; bz = i; }
  }
  if (bz < 0) return null;
  const w1 = bz & 1, z1 = ((bz - w1) / 2) % NZ, b1 = Math.floor((bz - w1) / 2 / NZ) % NB, n1 = Math.floor((bz - w1) / 2 / NZ / NB);
  const raeume: Loesung['raeume'] = [];
  let gut = !!w1 && !!b1 && !(z1 > 3 && b1 < 2) && !(w1 + z1 > 1 && n1 > (w1 + z1) / 2) && gM <= Math.max((GANG_HOECHST + 0.01) * ganz, 5.6), z = bz;
  for (const s of [...spur].reverse()) for (let j = s.ws.length - 1; j > 0;) {
    const o = s.wahl[j * ZU + z]!, v = s.von[j * ZU + z], i = Math.floor(v / ZU);
    raeume.push({ k: s.k, a: s.ws[i], b: s.ws[j], w: o, tuer: kontakt(s.k, s.ws[i], s.ws[j], s.offen) }); gut = gut && o.gut;
    j = i; z = v % ZU;
  }
  return { wert: best, gut, raeume, zimmer: z1, bau, gang };
}

/** Aus der Lösung die Räume mit ihren Wänden und Türen. */
function ausbauen(f: EFrage, l: Loesung): EWohnung {
  const raeume: ZRaum[] = [], tueren: ZTuer[] = [l.bau.tuer], P: Flaeche = [[f.ring]];
  const setze = (art: ZRaumArt, name: string, umriss: Punkt[]) => { if (umriss.length >= 3) raeume.push({ art, name, umriss, m2: mass(umriss), flaechenart: art === 'zimmer' || art === 'wohnen' ? 'HNF' : art === 'diele' ? 'VF' : 'NNF', whg: 0 }); };
  setze('diele', mass(l.gang) > 6 ? 'Diele und Gang' : 'Diele', l.gang);
  for (const x of l.bau.kaesten) if (x.art !== 'gang') { setze(x.art, x.name, groesstes(gemeinsam(P, [[x.r]]))); tueren.push(x.tuer!); }
  for (const { k, a, b, w, tuer } of l.raeume) {
    if (w.art === 'rest') continue;
    const r = feld(k, a, b)!, u = groesstes(ohne([[r]], ...wandKasten(a, LW), ...wandKasten(b, LW)));
    setze(w.art, NAME[w.art]!, u);
    if (!tuer) continue;
    // Die Tür am Ende des Stücks, das weiter von der Wohnungstür liegt: davor bleibt die Diele frei.
    const br = w.art === 'wohnen' ? 0.9 : w.art === 'zimmer' ? 0.8 : 0.7, p = punktBei(k.innen, k.sI, tuer.von), q = punktBei(k.innen, k.sI, tuer.bis), ll = abst(p, q), d: Punkt = [(q[0] - p[0]) / ll, (q[1] - p[1]) / ll], n: Punkt = [-d[1], d[0]];
    const m = Math.min(ll / 2, br / 2 + LW / 2 + 0.06), t = w.art === 'wohnen' && ll > 2 ? ll / 2 : abst(p, l.bau.tuer.a) > abst(q, l.bau.tuer.a) ? m : ll - m;
    const A = plus(p, d, t - br / 2, n, -LW / 2), B = plus(p, d, t + br / 2, n, -LW / 2);
    tueren.push({ a: A, b: B, auf: 1, wand: LW });
  }
  return { raeume, tueren, zimmer: l.zimmer + 1.5, wert: l.wert };
}

/** Hält die gebaute Wohnung die Regeln? «bad»: alle ausser der, dass in einem Raum WC, Lavabo und Dusche oder Wanne Platz haben. */
function wohnungGut(f: EFrage, w: EWohnung): boolean | 'bad' {
  const rs = w.raeume, ts = tuerenRichten(rs, w.tueren);
  if (rs.some(r => !hatTuer(rs, ts, r))) return false;
  // Jeder Raum ein Stück, vor jeder Tür 0.80 m (zeile-gang.ts).
  if (rs.some(r => !raumGeht(r.umriss, ts))) return false;
  // Eine Dusche allein genügt nur in der kleinsten Wohnung.
  if (mass(f.ring) > 55 && !rs.some(r => r.art === 'bad')) return false;
  const amRand = (m: Punkt) => f.ring.some((p, i) => abstandPunktStrecke(m, p, f.ring[(i + 1) % f.ring.length]) < 0.05) && f.fassade(m), stehen = f.dach ? null : VOLL, bt = f.bad ? badTueren(rs, ts, amRand, null, x => moebel(rs, x, amRand, { nurKueche: true }).some(m => m.art === 'kueche'), stehen) : ts;
  if (f.bad && !rs.some(r => (r.art === 'bad' || r.art === 'dusche') && istBad(nasszelle(r, bt, amRand, stehen)))) return 'bad';
  const ms = moebel(rs, bt, amRand, { nurKueche: true });
  return rs.filter(r => r.art === 'wohnen').every(() => ms.some(x => x.art === 'kueche'));
}

/** Die beste Wohnung in diesem Umriss; null, wo keine alle Masse hält. `mal`: so viele Gänge probiert die Suche. */
export function wohnungUmGang(frage: EFrage, mal: number, vorrat: Vorrat, vorlagen: Gang[] = []): EWohnung | null {
  // Der zweite Versuch hat seinen eigenen Vorrat: sonst fehlte er an grossen Häusern den Wohnungen, die danach kommen.
  const x = gangSuchen(frage, mal, frage.bad ? { rest: mal } : vorrat, vorlagen);
  // Fehlte nur das Bad, sucht die Studie noch einmal, von Anfang an mit Bädern, die eines sein können.
  return x === 'bad' ? (y => (y === 'bad' ? null : y))(gangSuchen({ ...frage, streng: true }, mal, { rest: mal }, vorlagen)) : x;
}
function gangSuchen(frage: EFrage, mal: number, vorrat: Vorrat, vorlagen: Gang[]): EWohnung | null | 'bad' {
  // Ein Fenster zählt nur, wenn sein ganzer Rahmen vor der Wohnung liegt: neben einer schrägen Wand fehlt sonst eines.
  const f: EFrage = { ...frage, licht: frage.licht.filter(l => [-1, 1].every(s => drinnen(frage.ring, [l.p[0] - l.n[0] * 0.17 - l.n[1] * s * (l.halb - 0.02), l.p[1] - l.n[1] * 0.17 + l.n[0] * s * (l.halb - 0.02)]))) };
  const ganz = Math.abs(flaeche(f.ring)), wf = wuerfel(Math.round(ganz * 100) + f.ring.length), segs = f.tuer.map((t, i) => ({ i, l: abst(...t) })).filter(x => x.l >= 1.05);
  if (!segs.length || ganz < 28 || ganz > 230) return null;
  const zw = (a: number, b: number) => a + (b - a) * wf(), R = (x: number) => Math.round(x * 10) / 10;
  // Richtungen des Arms: quer zum Podest oder im Lot zu einer Fassade der Wohnung.
  const winkel = (seg: number) => { const [a, b] = f.tuer[seg], w0 = Math.atan2(b[1] - a[1], b[0] - a[0]), ws = [0]; f.ring.forEach((p, i) => { const q = f.ring[(i + 1) % f.ring.length]; if (abst(p, q) < 4) return; for (const x of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { const w = Math.atan2(Math.sin(w0 + Math.PI / 2 - Math.atan2(q[1] - p[1], q[0] - p[0]) + x), Math.cos(w0 + Math.PI / 2 - Math.atan2(q[1] - p[1], q[0] - p[0]) + x)); if (Math.abs(w) < 1.05 && ws.every(y => Math.abs(y - w) > 0.06)) ws.push(w); } }); return ws; };
  const wk = new Map(segs.map(s => [s.i, winkel(s.i)] as const));
  const neu = (): Gang => {
    const s = segs[Math.floor(wf() * segs.length)], t = zw(0, Math.max(0, s.l - 1.3)), lang = zw(1.3, Math.min(7, ganz / 14)), li = zw(0, lang - 1.3);
    const g: Gang = { seg: s.i, von: R(t - li), bis: R(t - li + lang), arm: null, nass: null };
    if (wf() < 0.6) { const ws = wk.get(s.i)!; g.arm = { x: R(zw(g.von, g.bis - GB)), w: ws[Math.floor(wf() * ws.length)], l: R(zw(2, Math.min(8, ganz / 12))) }; if (wf() < 0.6) { g.bis = R(g.von + zw(1.3, 2)); g.arm.x = g.von; } }
    if (wf() < 0.85) g.nass = { am: g.arm && wf() < 0.6 ? 1 : 0, seite: wf() < 0.5 ? 1 : -1, ab: R(zw(0, 2.5)), tief: R(zw(1.6, 2.7)), art: Math.floor(wf() * 4) };
    return g;
  };
  const anders = (g: Gang): Gang => {
    const n: Gang = { ...g, arm: g.arm && { ...g.arm }, nass: g.nass && { ...g.nass } }, k = wf(), s = (wf() < 0.5 ? -1 : 1) * (wf() < 0.5 ? 0.2 : 0.7);
    if (k < 0.15) n.von = R(n.von + s); else if (k < 0.3) n.bis = R(n.bis + s); else if (k < 0.38) { n.von = R(n.von + s); n.bis = R(n.bis + s); if (n.arm) n.arm.x = R(n.arm.x + s); }
    else if (k < 0.6 && n.arm) { if (wf() < 0.6) n.arm.l = R(n.arm.l + s); else n.arm.x = R(n.arm.x + s); }
    else if (n.nass && k < 0.95) { const q = wf(); if (q < 0.35) n.nass.ab = R(Math.max(0, n.nass.ab + s)); else if (q < 0.6) n.nass.tief = R(Math.max(1.5, Math.min(2.9, n.nass.tief + s / 2))); else if (q < 0.8) n.nass.art = Math.floor(wf() * 4); else n.nass.seite = -n.nass.seite as 1 | -1; }
    else if (wf() < 0.5) n.nass = neu().nass; else n.arm = neu().arm;
    if (n.nass && n.nass.am === 1 && !n.arm) n.nass.am = 0;
    return n;
  };
  const merk = new Map<string, Loesung | null>();
  const hol = (g: Gang) => { const key = JSON.stringify(g); if (!merk.has(key)) { vorrat.rest--; let l: Loesung | null = null; try { l = teilen(f, g); } catch { /* Zahlen, an denen das Schneiden scheitert: kein Gang */ } merk.set(key, l); } return merk.get(key)!; };
  const schar: { g: Gang; l: Loesung }[] = [];
  let best = null as Loesung | null, seit = 0;
  const gute: { g: Gang; l: Loesung }[] = [];
  const nimm = (g: Gang, l: Loesung | null) => { if (!l) return; if (l.gut && (!best || l.wert > best.wert + 0.3)) { best = l; seit = 0; } if (l.gut && (ganz < 55 || l.bau.kaesten.some(x => x.art === 'bad') || l.raeume.some(x => x.w.art === 'bad'))) { gute.push({ g, l }); gute.sort((x, y) => y.l.wert - x.l.wert); if (gute.length > 8) gute.pop(); } schar.push({ g, l }); schar.sort((x, y) => y.l.wert - x.l.wert); if (schar.length > 6) schar.pop(); };
  // Zuerst die Gänge, die über oder unter dieser Wohnung schon aufgingen: am selben Treppenhaus passen sie oft wieder.
  for (const v of vorlagen) for (const s of segs) nimm({ ...v, seg: s.i }, hol({ ...v, seg: s.i }));
  const warm = best ? 0 : 0.4;
  for (let i = 0; i < mal && vorrat.rest > 0; i++) {
    // Kommt nichts Besseres mehr, genügt es.
    if (best && seit++ > Math.max(25, mal * 0.4) || i > mal * 0.5 && schar.length && schar[0].l.wert < -70) break;
    const g = i < mal * warm || !schar.length ? neu() : anders(schar[Math.floor(wf() * wf() * schar.length)].g);
    nimm(g, hol(g));
  }
  // Erst am gebauten Plan zeigt sich, ob die Küche eine Wand hat und jede Tür frei aufgeht.
  let nurBad = false;
  for (const { g, l } of gute) {
    const w = ausbauen(f, l), ok = wohnungGut(f, w);
    if (ok === 'bad') nurBad = true;
    if (ok !== true) continue;
    vorlagen.unshift(g); if (vorlagen.length > 8) vorlagen.pop();
    return w;
  }
  return nurBad ? 'bad' : null;
}

// --------------------------------------------------------------- Ein Geschoss um das Treppenhaus

/** Ein Geschoss im Achssystem des Hauses: lichter Umriss, Fenster, Fassaden aussen. */
export interface EGeschoss { ring: Punkt[]; licht: KLicht[]; eg: boolean; dach: boolean; fassade: (m: Punkt) => boolean; /** Unter dem Dach: wo man stehen kann (zeile-kopf.ts). */ hoch?: Hoch }
export interface EFassade { a: Punkt; b: Punkt; art: 'brandmauer' | 'strasse' | 'hof'; /** Liegt an der Strasse oder an der Seite neben ihr: dort darf der Eingang sein. */ eingang: boolean }
/** Das Treppenhaus: Ecke `o` an der Fassade, `d` an ihr entlang, `n` ins Haus; `s`: auf welcher Seite der Lift steht. */
interface Block { o: Punkt; d: Punkt; n: Punkt; s: 1 | -1 | 0; tief: number }
/** Alles, was dem Haus gehört, im Achssystem des Treppenhauses: lichte Räume und dieselben mit ihren Wänden. */
interface Haus { raeume: { art: ZRaumArt; name: string; r: Punkt[] }[]; tueren: ZTuer[]; block: Flaeche; tuer: [Punkt, Punkt][]; wert: number }

const kasten = (b: Block, x0: number, y0: number, x1: number, y1: number): Punkt[] => [plus(b.o, b.d, x0, b.n, y0), plus(b.o, b.d, x1, b.n, y0), plus(b.o, b.d, x1, b.n, y1), plus(b.o, b.d, x0, b.n, y1)];
function hausTeile(b: Block, g: EGeschoss, fassaden: EFassade[]): Haus[] {
  const T = b.tief, xl = b.s === -1 ? -(TH.lift + KW) : 0, xr = TH.breite + (b.s === 1 ? TH.lift + KW : 0), pv = T - TH.podest, F: Flaeche = [[g.ring]];
  // Reicht der Lauf bis auf wenige Zentimeter an eine Wand, füllt er den Rest.
  const luft = (x: number, dir: 1 | -1) => Math.min(...[T * 0.3, T - 0.7].map(y => { const o = plus(b.o, b.d, x, b.n, y); let t = 9; g.ring.forEach((p, i) => { const q = g.ring[(i + 1) % g.ring.length], ex = q[0] - p[0], ey = q[1] - p[1], dx = b.d[0] * dir, dy = b.d[1] * dir, det = dx * ey - dy * ex; if (Math.abs(det) < 1e-9) return; const u = ((p[0] - o[0]) * ey - (p[1] - o[1]) * ex) / det, w = ((p[0] - o[0]) * dy - (p[1] - o[1]) * dx) / det; if (u > -0.05 && w >= 0 && w <= 1) t = Math.min(t, u); }); return t; }));
  const gl = b.s === -1 ? 9 : luft(0.05, -1), gr = b.s === 1 ? 9 : luft(TH.breite - 0.05, 1), x0 = gl < 0.65 ? -gl - 0.3 : 0, x1 = gr < 0.65 ? TH.breite + gr + 0.3 : TH.breite;
  const lx0 = b.s === 1 ? TH.breite + KW : -(TH.lift + KW), ly0 = pv - KW - TH.lift;
  const th = groesstes(gemeinsam(F, vereint([[kasten(b, x0, -3, x1, T)]], [[kasten(b, b.s ? Math.min(xl, x0) : x0, pv, b.s ? Math.max(xr, x1) : x1, T)]])));
  if (!th.length) return [];
  const raeume: Haus['raeume'] = [{ art: 'treppenhaus', name: 'Treppenhaus', r: th }], tueren: ZTuer[] = [];
  if (b.s) { const l = kasten(b, lx0, ly0, lx0 + TH.lift, ly0 + TH.lift); raeume.push({ art: 'lift', name: 'Lift', r: l }); const m = lx0 + TH.lift / 2; tueren.push({ a: plus(b.o, b.d, m - 0.45, b.n, pv - KW / 2), b: plus(b.o, b.d, m + 0.45, b.n, pv - KW / 2), auf: 1, wand: KW, ohneBlatt: true }); }
  const huelle: Flaeche[] = [[[kasten(b, x0 - KW, -3, x1 + KW, T + KW)]], ...(b.s ? [[[kasten(b, xl - KW, ly0 - KW, xr + KW, T + KW)]] as Flaeche] : [])];
  // Türen nur vom Podest aus: an seiner Stirn und an seinen beiden Seiten.
  const vorn: [number, number] = [Math.min(xl, x0) + (x0 < 0 && xl === 0 ? 0.3 : 0), Math.max(xr, x1)], stirn: [Punkt, Punkt] = [plus(b.o, b.d, vorn[0], b.n, T + KW), plus(b.o, b.d, vorn[1], b.n, T + KW)];
  const links: [Punkt, Punkt] = [plus(b.o, b.d, xl - KW, b.n, pv), plus(b.o, b.d, xl - KW, b.n, T)], rechts: [Punkt, Punkt] = [plus(b.o, b.d, xr + KW, b.n, T), plus(b.o, b.d, xr + KW, b.n, pv)];
  const alle = [stirn, ...(x0 < 0 ? [] : [links]), ...(x1 > TH.breite ? [] : [rechts])];
  if (!g.eg) return [{ raeume, tueren, block: vereint(...huelle), tuer: alle, wert: 0 }];
  // ---- Erdgeschoss: der Eingang, gerade vom Podest durch das Haus oder neben dem Lauf an derselben Fassade.
  const out: Haus[] = [], B = TH.eingang;
  const mit = (k: Punkt[], m: Punkt, nach: Punkt, tuer: ZTuer, wert: number) => {
    const r = groesstes(gemeinsam(F, [[k]]));
    if (mass(r) < 2 || mass(r) > 26) return;
    // Wo der Streifen auf die Fassade trifft, muss man hereinkommen.
    const f = fassaden.map(e => { const ex = e.b[0] - e.a[0], ey = e.b[1] - e.a[1], det = nach[0] * ey - nach[1] * ex; if (Math.abs(det) < 1e-9) return null; const t = ((e.a[0] - m[0]) * ey - (e.a[1] - m[1]) * ex) / det, w = ((e.a[0] - m[0]) * nach[1] - (e.a[1] - m[1]) * nach[0]) / det, l = abst(e.a, e.b); return t > 0.2 && w >= 0 && w <= 1 ? { e, t, w: w * l, l, lot: Math.abs(det) / l } : null; }).filter(Boolean).sort((p, q) => p!.t - q!.t)[0];
    if (!f || !f.e.eingang || f.lot < 0.9 || f.w < B / 2 + 0.6 || f.l - f.w < B / 2 + 0.6 || f.t > 12) return;
    const licht = Math.min(9, ...g.licht.map(x => Math.abs((x.p[0] - m[0]) * nach[1] - (x.p[1] - m[1]) * nach[0]) + ((x.p[0] - m[0]) * nach[0] + (x.p[1] - m[1]) * nach[1] > 0 ? 0 : 9)));
    out.push({ raeume: [...raeume, { art: 'zugang', name: 'Eingang', r }], tueren: [...tueren, tuer], block: vereint(...huelle, [[dicker(gegenUhr(k), TW)]]), tuer: alle, wert: wert + (f.e.art === 'strasse' ? 0 : -6) - (licht < 0.3 ? 0 : 3) - 0.5 * mass(r) });
  };
  for (let x = xl; x + B <= xr + 0.01; x += (xr - xl - B) / 3 || 1) {
    const k = kasten(b, x, T, x + B, T + 25), m = plus(b.o, b.d, x + B / 2, b.n, T);
    mit(k, m, b.n, { a: plus(b.o, b.d, x + B / 2 - 0.6, b.n, T + KW / 2), b: plus(b.o, b.d, x + B / 2 + 0.6, b.n, T + KW / 2), auf: 1, wand: KW + 0.1, ohneBlatt: true }, 0);
    if (xr - xl - B < 0.05) break;
  }
  const quer = (x: number, dir: 1 | -1) => { const p = plus(b.o, b.d, x, b.n, pv + TH.podest / 2), k = kasten(b, Math.min(x, x + dir * 25), pv, Math.max(x, x + dir * 25), T), d: Punkt = [b.d[0] * dir, b.d[1] * dir]; mit(k, p, d, { a: plus(b.o, b.d, x + dir * (KW / 2), b.n, pv + 0.1), b: plus(b.o, b.d, x + dir * (KW / 2), b.n, T - 0.1), auf: 1, wand: KW + 0.1, ohneBlatt: true }, 0); };
  quer(xl, -1); quer(xr, 1);
  // Neben dem Lauf zurück an die Fassade des Treppenhauses.
  const zur = (dir: 1 | -1) => { const basis = dir === 1 ? xr + KW : xl - KW, e0 = Math.min(basis, basis + dir * B), k = kasten(b, e0, -3, e0 + B, T), m = plus(b.o, b.d, e0 + B / 2, b.n, T - 0.7); mit(k, m, [-b.n[0], -b.n[1]], { a: plus(b.o, b.d, basis - (dir * KW) / 2, b.n, pv + 0.15), b: plus(b.o, b.d, basis - (dir * KW) / 2, b.n, T - 0.15), auf: 1, wand: KW, ohneBlatt: true }, -2); };
  zur(1); zur(-1);
  return out;
}

interface Teilstueck { ring: Punkt[]; tuer: [Punkt, Punkt][]; m2: number; glas: number }
/** Die Arten, ein Geschoss um das Podest in Wohnungen zu teilen, die aussichtsreichsten zuerst. */
function wohnungenTeilen(g: EGeschoss, h: Haus, hoechstens: number): Teilstueck[][] {
  const rest = ohne([[g.ring]], h.block), B = h.block;
  const amBlock = (m: Punkt) => B.some(v => v[0].some((p, i) => { const q = v[0][(i + 1) % v[0].length], l = abst(p, q) || 1, t = ((m[0] - p[0]) * (q[0] - p[0]) + (m[1] - p[1]) * (q[1] - p[1])) / l; return t > -1e-3 && t < l + 1e-3 && Math.abs((m[0] - p[0]) * (q[1] - p[1]) - (m[1] - p[1]) * (q[0] - p[0])) / l < 0.02; }));
  let alle: { t: Teilstueck[]; w: number }[] = [{ t: [], w: 0 }];
  for (const v of rest) {
    const ring = glatt(gegenUhr(v[0]));
    if (v.length > 1) return [];
    if (Math.abs(flaeche(ring)) < 0.6) continue;
    const k = kette(ring, amBlock, g.licht);
    if (!k) return [];
    // Stücke des inneren Laufs, an denen das Podest liegt.
    const offen: [number, number][] = [];
    for (let i = 0; i + 1 < k.innen.length; i++) for (const [p, q] of h.tuer) {
      const a = k.innen[i], b = k.innen[i + 1], l = abst(a, b); if (l < 0.9) continue;
      const d: Punkt = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], lot = (z: Punkt) => Math.abs((z[0] - a[0]) * d[1] - (z[1] - a[1]) * d[0]), auf = (z: Punkt) => (z[0] - a[0]) * d[0] + (z[1] - a[1]) * d[1];
      if (lot(p) > 0.025 || lot(q) > 0.025) continue;
      const u = Math.max(0, Math.min(auf(p), auf(q))), w = Math.min(l, Math.max(auf(p), auf(q))); if (w - u > 0.95) offen.push([k.sI[i] + u, k.sI[i] + w]);
    }
    const ws = waende(k, { neben: [0], quer: 6, kern: offen.flatMap(([a, b]) => (b - a > 2.4 ? [0.3, 0.5, 0.7].map(t => a + (b - a) * t) : [])) }), n = ws.length;
    // Der beste Wert je Teilung ist geschätzt: Fläche, Fenster, Tür am Podest.
    const stueckVon = (i: number, j: number): { s: Teilstueck; w: number } | null => {
      const r = feld(k, ws[i], ws[j]); if (!r) return null;
      const m2 = flaeche(r) - ((wandlaenge(ws[i]) + wandlaenge(ws[j])) * TW) / 2; if (m2 < 0.05) return m2 > -0.1 ? { s: { ring: [], tuer: [], m2: 0, glas: 0 }, w: 0 } : null;
      const tuer: [Punkt, Punkt][] = [];
      for (let q = 0; q + 1 < k.innen.length; q++) for (const [x, y] of offen) { const von = Math.max(ws[j].sI + (j < n - 1 ? TW / 2 : 0), k.sI[q], x), bis = Math.min(ws[i].sI - (i ? TW / 2 : 0), k.sI[q + 1], y); if (bis - von >= 1.05) tuer.push([punktBei(k.innen, k.sI, von), punktBei(k.innen, k.sI, bis)]); }
      let glas = 0; for (const x of k.licht) if (x.s > ws[i].sA + x.l.halb && x.s < ws[j].sA - x.l.halb) glas += x.l.m2;
      const klein = m2 < (g.eg ? 14 : 6), w = klein ? -4 - m2 : !tuer.length ? -120 : 0.77 * m2 - 0.6 * Math.max(0, m2 - 125) - 1.5 * Math.max(0, 48 - m2) - 25 * Math.max(0, 0.075 * m2 - glas) - 3;
      return { s: { ring: [], tuer, m2, glas }, w };
    };
    const merk = new Map<number, ReturnType<typeof stueckVon>>(), hol = (i: number, j: number) => { const x = i * 1000 + j; if (!merk.has(x)) merk.set(x, stueckVon(i, j)); return merk.get(x)!; };
    const wege: { ix: number[]; w: number }[] = [];
    const lauf = (ix: number[], w: number) => {
      const i = ix[ix.length - 1], e = hol(i, n - 1);
      if (e) wege.push({ ix: [...ix, n - 1], w: w + e.w });
      if (ix.length < 4) for (let j = i + 1; j < n - 1; j++) { const x = hol(i, j); if (x && x.w > -60 && x.s.m2 > 24) lauf([...ix, j], w + x.w); }
    };
    lauf([0], 0);
    const gut = wege.sort((x, y) => y.w - x.w).slice(0, hoechstens).map(({ ix, w }) => ({ w, t: ix.slice(1).map((j, q) => { const i = ix[q], s = hol(i, j)!.s, r = feld(k, ws[i], ws[j])!, u = s.m2 ? groesstes(ohne([[r]], ...wandKasten(ws[i], TW), ...wandKasten(ws[j], TW))) : []; return { ...s, ring: u }; }).filter(s => s.m2 > 0.05) }));
    alle = alle.flatMap(x => gut.map(y => ({ t: [...x.t, ...y.t], w: x.w + y.w }))).sort((x, y) => y.w - x.w).slice(0, hoechstens);
  }
  return alle.filter(x => x.w > -100 && x.t.length).map(x => x.t);
}

/** Eine Tür aus einem Raum des Hauses, in der Mitte des Stücks am Podest. */
const hausTuer = ([a, b]: [Punkt, Punkt]): ZTuer => { const l = abst(a, b), d: Punkt = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n: Punkt = [-d[1], d[0]]; return { a: plus(a, d, l / 2 - 0.45, n, -KW / 2), b: plus(a, d, l / 2 + 0.45, n, -KW / 2), auf: 1, wand: KW }; };
/** Eine Tür in der Trennwand zwischen zwei Räumen des Hauses, wo sie mindestens einen Meter nebeneinander liegen. */
function nebenTuer(r: Punkt[], zugang: Punkt[]): ZTuer | null {
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length], l = abst(a, b); if (l < 1.1) continue;
    const d: Punkt = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n: Punkt = [-d[1], d[0]];
    for (let j = 0; j < zugang.length; j++) {
      const p = zugang[j], q = zugang[(j + 1) % zugang.length], lot = (z: Punkt) => (z[0] - a[0]) * n[0] + (z[1] - a[1]) * n[1], auf = (z: Punkt) => (z[0] - a[0]) * d[0] + (z[1] - a[1]) * d[1];
      if (Math.abs(lot(p) + TW) > 0.03 || Math.abs(lot(q) + TW) > 0.03) continue;
      const u = Math.max(0.05, Math.min(auf(p), auf(q))), w = Math.min(l - 0.05, Math.max(auf(p), auf(q)));
      if (w - u >= 1) return { a: plus(a, d, (u + w) / 2 - 0.45, n, -TW / 2), b: plus(a, d, (u + w) / 2 + 0.45, n, -TW / 2), auf: 1, wand: TW };
    }
  }
  return null;
}
interface GPlan { plan: ZGrundriss; wert: number }
/** Hält der fertige Grundriss eines Geschosses die Regeln? «bad»: alle ausser dem ganzen Bad. Die Prüfung kennt nur zeile.ts, mit Fenstern und Türen. */
export type GeschossPruefen = (geschoss: number, plan: ZGrundriss, kern: ZKern) => boolean | 'bad';
/** Die Arten, ein Geschoss zu planen, die beste zuerst: jede Teilung in Wohnungen, deren Wohnungen alle aufgehen. */
function geschossPlanen(g: EGeschoss, haeuser: Haus[], merk: Map<string, EWohnung | null>, vorrat: Vorrat, mal: number, teilungen: number, vorlagen: Gang[], bad = false): GPlan[] {
  const out: GPlan[] = [];
  for (const h of haeuser) for (const t of wohnungenTeilen(g, h, teilungen)) {
    if (vorrat.rest <= 0 && out.length) break;
    const raeume: ZRaum[] = h.raeume.map(r => ({ art: r.art, name: r.name, umriss: r.r, m2: mass(r.r), flaechenart: 'VF' as const, whg: null })), tueren = [...h.tueren], wohnungen: ZGrundriss['wohnungen'] = [];
    let wert = h.wert, ok = true;
    for (const s of t) {
      if (s.m2 < 0.6) continue;
      if (s.m2 < 14 && !g.dach || !s.tuer.length) {
        // Neben dem Eingang bleibt ein Stück ohne Wohnung: ein Raum des Hauses mit Tür vom Podest oder vom Eingang.
        const zu = s.tuer[0] ? hausTuer(s.tuer[0]) : g.eg ? nebenTuer(s.ring, h.raeume.find(r => r.art === 'zugang')?.r ?? []) : null;
        if (!zu || s.m2 > 20) { ok = false; break; }
        raeume.push({ art: 'velo', name: g.eg ? 'Veloraum' : 'Abstellraum', umriss: s.ring, m2: s.m2, flaechenart: 'NNF', whg: null }); tueren.push(zu); wert -= 0.5 * s.m2 + 3; continue;
      }
      const key = `${mal}${bad ? 'b' : ''}|${s.ring.map(p => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(' ')}|${s.tuer.map(x => x.map(p => p.map(q => q.toFixed(1))))}|${s.glas.toFixed(1)}`;
      if (!merk.has(key)) merk.set(key, wohnungUmGang({ ring: s.ring, tuer: s.tuer, licht: g.licht, dach: g.dach, fassade: g.fassade, bad }, mal, vorrat, vorlagen));
      const w = merk.get(key);
      if (w) {
        const nr = wohnungen.length;
        raeume.push(...w.raeume.map(r => ({ ...r, whg: nr }))); tueren.push(...w.tueren); wohnungen.push({ zimmer: w.zimmer, hnf: 0 }); wert += w.wert; continue;
      }
      // Wo keine Wohnung aufgeht: im Erdgeschoss ein Raum für Laden oder Büro, unter dem Dach ein Estrich.
      const tuer = hausTuer(s.tuer[0]);
      if (g.dach && s.m2 <= 45) { raeume.push({ art: 'velo', name: 'Estrich', umriss: s.ring, m2: s.m2, flaechenart: 'NNF', whg: null }); tueren.push(tuer); wert -= 0.6 * s.m2; }
      else if (g.eg && s.glas * 1.7 >= s.m2 / 10 && s.m2 >= 14) { raeume.push({ art: 'laden', name: 'Laden oder Büro', umriss: s.ring, m2: s.m2, flaechenart: 'HNF', whg: null }); tueren.push(tuer); wert += 0.7 * s.m2 - 25; }
      else { ok = false; break; }
    }
    if (ok && (wohnungen.length || g.dach)) out.push({ wert, plan: { raeume, tueren, wohnungen, hnf: 0 } });
  }
  return out.sort((x, y) => y.wert - x.wert);
}

/** Ein Dachgeschoss, in dem keine Wohnung aufgeht: das Treppenhaus und rundherum Estrich, jedes Stück mit einer Tür vom Podest. */
function estrichPlanen(g: EGeschoss, haeuser: Haus[]): ZGrundriss | null {
  for (const h of haeuser) for (const t of wohnungenTeilen(g, h, 5).sort((x, y) => x.length - y.length)) {
    const raeume: ZRaum[] = h.raeume.map(r => ({ art: r.art, name: r.name, umriss: r.r, m2: mass(r.r), flaechenart: 'VF' as const, whg: null })), tueren = [...h.tueren];
    const ok = t.filter(s => s.m2 >= 0.6).every(s => {
      const tuer = s.tuer.map(hausTuer).find(x => !g.hoch || tuerFrei(x, g.hoch));
      if (!tuer) return s.m2 < 6; // Ein Zipfel hinter der Schräge ohne Tür: Hohlraum.
      raeume.push({ art: 'velo', name: 'Estrich', umriss: s.ring, m2: s.m2, flaechenart: 'NNF', whg: null }); tueren.push(tuer); return true;
    });
    if (ok && tueren.length > h.tueren.length) return { raeume, tueren, wohnungen: [], hnf: 0 };
  }
  return null;
}
/**
 * Pläne für einen Flügel oder das ganze Haus, der beste zuerst. `galerie`: der Umriss des zweiten Dachgeschosses, das die Wohnungen
 * darunter über eine eigene Treppe erreichen.
 */
export function eckePlanen(gs: EGeschoss[], lauf: number, fassaden: EFassade[], galerie: Oben | null, vorrat: Vorrat, gut: GeschossPruefen): SPlan[] {
  const tief = TH.zwischen + lauf + TH.podest, voll = gs.filter(g => !g.dach), oben = voll[voll.length - 1], norm = voll[Math.min(1, voll.length - 1)], out: SPlan[] = [];
  const gleich = gs.map((g, i) => gs.findIndex((h, j) => j <= i && h.eg === g.eg && h.dach === g.dach && h.ring.length === g.ring.length && h.ring.every((p, q) => abst(p, g.ring[q]) < 1e-3)));
  // ---- Lagen des Treppenhauses an jeder freien Fassade des obersten Vollgeschosses, auf ihren Achsen und an ihren Enden.
  // Ohne Lift nur, wo es bei vier Wohnungen bleiben kann.
  const lifte = gs.reduce((t, g) => t + mass(g.ring), 0) > 700 ? [1, -1] as const : [1, -1, 0] as const;
  const lagen: Block[] = [];
  oben.ring.forEach((a, i) => {
    const b = oben.ring[(i + 1) % oben.ring.length], l = abst(a, b); if (l < TH.breite + 0.1) return;
    const d: Punkt = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n: Punkt = [-d[1], d[0]];
    const f = fassaden.filter(e => { const el = abst(e.a, e.b) || 1; return ((e.b[0] - e.a[0]) * d[0] + (e.b[1] - e.a[1]) * d[1]) / el > 0.97; }).map(e => ({ e, ab: Math.abs((e.b[0] - e.a[0]) * (mitte(a, b)[1] - e.a[1]) - (e.b[1] - e.a[1]) * (mitte(a, b)[0] - e.a[0])) / (abst(e.a, e.b) || 1) })).sort((x, y) => x.ab - y.ab)[0];
    if (!f || f.e.art === 'brandmauer') return;
    const an = oben.licht.filter(x => Math.abs((x.p[0] - a[0]) * n[0] + (x.p[1] - a[1]) * n[1]) < 0.05 && x.n[0] * n[0] + x.n[1] * n[1] < -0.9).map(x => (x.p[0] - a[0]) * d[0] + (x.p[1] - a[1]) * d[1]).filter(t => t > 0 && t < l);
    const xs = [0, l - TH.breite, KW, l - TH.breite - KW, ...an.map(t => t - TH.breite / 2)].filter((x, j, q) => x > -0.05 && x + TH.breite < l + 0.05 && q.findIndex(y => Math.abs(y - x) < 0.3) === j);
    for (const x of xs) for (const s of lifte) {
      const o: Block = { o: plus(a, d, x, n, 0), d, n, s, tief };
      const x0 = s === -1 ? -(TH.lift + KW) : 0, x1 = TH.breite + (s === 1 ? TH.lift + KW : 0), y0 = tief - TH.podest - (s ? KW + TH.lift : 0);
      if (gs.every(g => [[x0 + 0.05, tief - TH.podest], [x1 - 0.05, tief - TH.podest], [x0 + 0.05, tief - 0.05], [x1 - 0.05, tief - 0.05], [0.05, tief - TH.podest - 0.5], [TH.breite - 0.05, tief - TH.podest - 0.5], ...(s ? [[s === 1 ? x1 - 0.05 : x0 + 0.05, y0 + 0.05]] : [])].every(([u, v]) => drinnen(g.ring, plus(o.o, d, u, n, v))))) lagen.push(o);
    }
  });
  if (!lagen.length) return [];
  // ---- Zuerst kurz am Normalgeschoss und am Eingang, dann die besten Lagen ganz.
  const merk = new Map<string, EWohnung | null>(), eg = gs.find(g => g.eg)!;
  const erst = lagen.map(b => { const e = hausTeile(b, eg, fassaden); if (!e.length) return null; const h = hausTeile(b, { ...norm, eg: false }, fassaden); const th = h[0].raeume.reduce((s, r) => s + mass(r.r), 0); if (th > TH_HOECHST.m2 || th > TH_HOECHST.anteil * mass(norm.ring)) return null; return { b, e, s: Math.max(-1e9, ...wohnungenTeilen(norm, h[0], 1).map(t => t.reduce((s, x) => s + 0.77 * x.m2 - 0.6 * Math.max(0, x.m2 - 125) - 1.5 * Math.max(0, 48 - x.m2) - (x.tuer.length ? 0 : 99), 0))) + (b.s ? 0 : -4) + Math.max(...e.map(x => x.wert)) }; }).filter(x => x && x.s > -1e8).sort((x, y) => y!.s - x!.s).slice(0, 14) as { b: Block; e: Haus[]; s: number }[];
  // Fünf Lagen, die aufgehen, genügen: sie kommen nach ihrer geschätzten Fläche.
  const kurz = (xs: typeof erst, mal: number, wege: number, hoechst: number) => { let da = 0; return xs.map(x => { if (da >= hoechst) return { ...x, vorlagen: [], n: null }; const vorlagen: Gang[] = [], n = geschossPlanen({ ...norm, eg: false }, hausTeile(x.b, { ...norm, eg: false }, fassaden), merk, vorrat, mal, wege, vorlagen)[0] ?? null; if (n) da++; return { ...x, vorlagen, n }; }).filter(x => x.n).sort((x, y) => y.n!.wert - x.n!.wert); };
  let zweit = kurz(erst, 60, 3, 5);
  if (zweit.length < 2) zweit = [...zweit, ...kurz(erst.filter(x => !zweit.some(y => y.b === x.b)).slice(0, 8), 240, 3, 2)];
  for (const x of zweit.slice(0, 5)) {
    if (vorrat.rest <= 0) break;
    const b = x.b, lx = b.s === 1 ? TH.breite + KW : -(TH.lift + KW), ly = tief - TH.podest - KW - TH.lift;
    const kern: ZKern = { o: b.o, d: b.d, n: b.n, tiefe: tief, lauf, lift: b.s ? kasten(b, lx, ly, lx + TH.lift, ly + TH.lift) : null, mitte: plus(b.o, b.d, TH.breite / 2, b.n, tief - TH.podest / 2) };
    // Räume auffüllen, Türen richten; dieselbe Lösung im selben Geschoss ist derselbe Grundriss.
    const fertig = (i: number, p: ZGrundriss): ZGrundriss => {
      const raeume = p.raeume.map(r => ({ ...r })), tueren = abschliessen(gs[i].ring, raeume, p.tueren.map(t => ({ ...t })), i === gs.length - 1 ? galerie : null, gs[i].hoch ?? null);
      const wohnungen = p.wohnungen.map((w, n) => ({ zimmer: w.zimmer, hnf: raeume.filter(r => r.whg === n && r.flaechenart === 'HNF').reduce((s, r) => s + r.m2, 0) }));
      return { raeume, tueren, wohnungen, hnf: raeume.filter(r => r.flaechenart === 'HNF').reduce((s, r) => s + r.m2, 0) };
    };
    const je: GPlan[] = [];
    let anzahl = 0;
    for (let i = 0; i < gs.length; i++) {
      let p: GPlan | undefined = gleich[i] < i ? je[gleich[i]] : undefined;
      if (p && i === gs.length - 1 && galerie) p = undefined;
      const haeuser = p ? [] : gs[i].eg ? [...x.e].sort((q, r) => r.wert - q.wert).slice(0, 4) : hausTeile(x.b, gs[i], fassaden);
      // Gründlich nur, wenn die kurze Suche nichts bringt, das alle Regeln hält.
      // Fehlt am fertigen Geschoss ein ganzes Bad (Z047), sucht sie mit dieser Bedingung noch einmal: erst dort, denn oft nimmt das Bad beim
      // Auffüllen noch einen Rest oder eine Lukarne dazu.
      let ohneBad = false;
      if (!p) for (const [mal, bad] of [[80, false], [80, true], [240, false], [240, true]] as const) { if (bad && !ohneBad) continue; for (const q of geschossPlanen(gs[i], haeuser, merk, vorrat, mal, 5, x.vorlagen, bad).slice(0, 5)) { const f = fertig(i, q.plan), ok = gut(i, f, kern); if (ok === 'bad') ohneBad = true; if (ok === true) { p = { plan: f, wert: q.wert }; break; } } if (p || vorrat.rest <= 0 && (bad || !ohneBad)) break; }
      // Geht unter dem Dach keine Wohnung auf, weil Tür oder Licht fehlen, ist das Geschoss Estrich: gezeichnet, aber nicht gezählt.
      if (!p && gs[i].dach) { const q = estrichPlanen(gs[i], haeuser), f = q && fertig(i, q); if (f && gut(i, f, kern) === true) p = { plan: f, wert: -0.6 * mass(gs[i].ring) }; }
      if (!p) break;
      je.push(p); anzahl += p.plan.wohnungen.length;
    }
    if (je.length < gs.length || !x.b.s && anzahl > 4) continue;
    const geschosse = je.map(p => p.plan);
    const hinauf = !!galerie && geschosse[gs.length - 1].raeume.some(r => r.art === 'treppe');
    out.push({ kerne: [kern], geschosse, wert: je.reduce((s, p) => s + p.wert, 0) + (hinauf ? 0.8 * mass(galerie!.ring) : 0) });
  }
  return out.sort((x, y) => y.wert - x.wert);
}
