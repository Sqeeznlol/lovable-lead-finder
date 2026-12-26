/**
 * Alle Bilder des Hauses in der Zeile aus einem einzigen Körper: Ansichten und Axonometrie sind dieselben Flächen aus
 * anderer Richtung, der Schnitt B–B geht durch denselben Umriss und dasselbe Dach. Vorher zeigte die Seite drei
 * verschiedene Dächer auf einem Haus (Gegenprüfung vom 24. Dezember 2026, Q22).
 *
 * Achssystem wie zeile-plan.ts: u entlang der Strasse, v in die Tiefe, z ab dem Erdgeschossboden.
 */
import { abstandPunktStrecke, gemeinsam, type Punkt } from '@/lib/architekt/geometrie';
import { hoeheAn } from '@/lib/architekt/hang-q';
import { baubareForm, dachEinzug, dachFlaechen, dachHoeheAn, dachTeile, dachWaende, LUKARNE, profilWaende, teileVon } from '@/lib/architekt/form-q';
import { richtungText } from './himmel';
import type { GemessenesGebaeude } from '@/lib/architekt/umgebung';
import { treppe, ZM } from './zeile-plan';
import { TH, type ZKern } from './zeile-spaenner';
import { aufGerade, abschnitteIn, schnittOeffnen, traufeVon, type Gerade, type SchnittOffen } from './zeile-schnitt';
import { DACHRAND } from './hoehe';
import type { ZDach, ZeilenProjekt, ZKante, ZSeite } from './zeile';

type P3 = [number, number, number];
export type BildArt = 'wand' | 'brandmauer' | 'giebel' | 'dach' | 'dachflaeche' | 'terrasse' | 'gelaender' | 'fenster' | 'tuer' | 'dachfenster' | 'gesims' | 'sockel' | 'traufe' | 'lukarne' | 'balkon' | 'erdgeschoss' | 'loggia' | 'dachwand' | 'dachrand' | 'nachbar' | 'nachbarHinten' | 'nachbarDach' | 'grund';
export interface BildFlaeche { punkte: Punkt[]; art: BildArt; /** Helligkeit nach dem Licht, 0 bis 1. */ licht: number; offen?: true }
/** Ein Mass zum Haus nebenan; ohne `linie` steht nur die Zahl, weil die Ansicht den Abstand verkürzt oder verlängert zeigt. */
export interface BildMass { a: Punkt; b: Punkt; text: string; nummer: string | null; mitte: Punkt; linie: boolean }
export interface Bild { flaechen: BildFlaeche[]; masse: BildMass[]; rahmen: [number, number, number, number]; /** Geländelinie der Ansicht, im Bild. */ gelaende: Punkt[] | null }
export interface Blick { /** Blickrichtung in der Ebene (u, v). */ d: Punkt; /** Winkel über dem Horizont, Grad; 0: Ansicht. */ hoehe: number }

const sub = (a: Punkt, b: Punkt): Punkt => [a[0] - b[0], a[1] - b[1]];
const einheit = (a: Punkt): Punkt => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; };

/** Höhe der Dachfläche über einem Punkt: 45° ab jeder Traufe mit geraden Kehlen, oben waagrecht (form-q.ts, wie die Rechnung). */
export const dachHoehe = (d: ZDach, p: Punkt): number => dachHoeheAn(d, p);

const abstandRing = (m: Punkt, r: Punkt[]) => { let d = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > m[1]) !== (r[j][1] > m[1]) && m[0] < ((r[j][0] - r[i][0]) * (m[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) d = !d; return d ? 0 : Math.min(...r.map((a, i) => abstandPunktStrecke(m, a, r[(i + 1) % r.length]))); };
/**
 * In welcher Folge gemalt wird, was auf dem Grundriss nebeneinander liegt: was entlang der Blickrichtung weiter weg ist, zuerst.
 * Verglichen wird je Paar auf gemeinsamen Sehstrahlen; die Mitte allein genügt nicht (eine lange Fläche hinter einer kurzen Wand).
 */
export function malFolge(teile: Punkt[][], d: Punkt, r: Punkt, /** Was auf einer Fläche sitzt, kommt nach ihr: [Fläche, Aufbau]. */ nachher: [number, number][] = []): number[] {
  const uv = teile.map(t => t.map(q => [q[0] * r[0] + q[1] * r[1], q[0] * d[0] + q[1] * d[1]] as Punkt)), xs = uv.map(t => [Math.min(...t.map(q => q[0])), Math.max(...t.map(q => q[0]))]);
  // Der Schnitt eines Strahls mit einem Teil: nächste und fernste Tiefe.
  const strahl = (t: Punkt[], x: number): [number, number] | null => { let a = Infinity, b = -Infinity; t.forEach((p, i) => { const q = t[(i + 1) % t.length]; if ((p[0] <= x) === (q[0] <= x)) return; const z = p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0]); a = Math.min(a, z); b = Math.max(b, z); }); return b < a ? null : [a, b]; };
  const n = teile.length, nach: number[][] = teile.map(() => []), grad = new Array<number>(n).fill(0);
  const fest = new Set(nachher.map(([i, j]) => `${Math.min(i, j)} ${Math.max(i, j)}`));
  for (const [i, j] of nachher) { nach[i].push(j); grad[j]++; }
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (fest.has(`${i} ${j}`)) continue;
    const a = Math.max(xs[i][0], xs[j][0]), b = Math.min(xs[i][1], xs[j][1]);
    if (b - a < 0.05) continue;
    let s = 0;
    for (const t of [0.08, 0.3, 0.5, 0.7, 0.92]) { const p = strahl(uv[i], a + (b - a) * t), q = strahl(uv[j], a + (b - a) * t); if (p && q) s += Math.sign(Math.round((p[0] + p[1] - q[0] - q[1]) * 200)); }
    if (s > 0) { nach[i].push(j); grad[j]++; } else if (s < 0) { nach[j].push(i); grad[i]++; }
  }
  const out: number[] = [], offen = new Set(teile.keys()), fern = uv.map(t => t.reduce((s, q) => s + q[1], 0) / t.length);
  while (offen.size) {
    // Ohne Kreis gibt es immer eines ohne Vorgänger; sonst kommt das fernste zuerst.
    const frei = [...offen].filter(i => grad[i] === 0), i = (frei.length ? frei : [...offen]).sort((p, q) => fern[q] - fern[p])[0];
    out.push(i); offen.delete(i); for (const j of nach[i]) grad[j]--;
  }
  return out;
}

/** Der Körper als Folge von Schichten von unten nach oben: jede verdeckt höchstens, was unter ihr liegt. */
interface Schicht { ring: Punkt[]; z0: number; z1: number; kanten: ZKante[]; geschosse: number[] }
function schichten(p: ZeilenProjekt): Schicht[] {
  const out: Schicht[] = [];
  p.geschosse.forEach((g, i) => {
    if (g.geschoss.unterDach) return;
    const l = out[out.length - 1];
    if (l && l.ring.length === g.aussen.length && l.ring.every((q, j) => Math.hypot(q[0] - g.aussen[j][0], q[1] - g.aussen[j][1]) < 0.02)) { l.z1 = g.geschoss.bis; l.geschosse.push(i); return; }
    out.push({ ring: g.aussen, z0: g.geschoss.von, z1: g.geschoss.bis, kanten: g.kanten, geschosse: [i] });
  });
  return out;
}

/** Traufe und First eines Nachbarhauses über dem Erdgeschossboden, gemessen in swissBUILDINGS3D; `giebel`: die Stirnseiten sind Giebel. */
export interface NachbarDach { traufe: number; first: number; giebel: boolean }
/**
 * Die Dächer der Nachbarhäuser aus der Messung des Bundes (umgebung-holen.ts): Traufe und First sind gemessen; die Form darüber ist
 * vereinfacht, ein Satteldach, wo zwei Neigungen überwiegen, sonst ein Walm. Ohne Messung oder ohne Höhe des Hauses: keine.
 */
export function nachbarDaecher(p: ZeilenProjekt, gemessen: GemessenesGebaeude[], insNetz: (q: Punkt) => Punkt): Map<ZeilenProjekt['nachbarn'][number], NachbarDach> {
  const out = new Map<ZeilenProjekt['nachbarn'][number], NachbarDach>();
  if (p.kote == null) return out;
  for (const n of p.nachbarn) {
    const m = insNetz([n.umriss.reduce((s, q) => s + q[0], 0) / n.umriss.length, n.umriss.reduce((s, q) => s + q[1], 0) / n.umriss.length]);
    const g = gemessen.find(x => x.egid != null && x.egid === n.egid) ?? gemessen.filter(x => Math.hypot(x.mitte[0] - m[0], x.mitte[1] - m[1]) < 5).sort((a, b) => Math.hypot(a.mitte[0] - m[0], a.mitte[1] - m[1]) - Math.hypot(b.mitte[0] - m[0], b.mitte[1] - m[1]))[0];
    if (!g || g.first == null || g.traufe == null || g.first - p.kote < 2) continue;
    const schraeg = g.dach.filter(d => d.neigung >= 10 && d.azimut != null), summe = schraeg.reduce((s, d) => s + d.flaeche, 0);
    // Zwei Richtungen tragen mehr als vier Fünftel der Schräge: ein Satteldach.
    const je = new Map<number, number>(); for (const d of schraeg) { const k = Math.round((((d.azimut! % 180) + 180) % 180) / 30) % 6; je.set(k, (je.get(k) ?? 0) + d.flaeche); }
    const first = g.first - p.kote, traufe = Math.min(first, Math.max(2, g.traufe - p.kote));
    out.set(n, { traufe: summe < 8 ? first : traufe, first, giebel: summe > 0 && Math.max(0, ...je.values()) > 0.8 * summe });
  }
  return out;
}

export function zeilenBild(p: ZeilenProjekt, blick: Blick, daecher: Map<ZeilenProjekt['nachbarn'][number], NachbarDach> | null = null): Bild {
  const e = (blick.hoehe * Math.PI) / 180, ce = Math.cos(e), se = Math.sin(e), d = einheit(blick.d), r: Punkt = [d[1], -d[0]];
  const B = ([u, v, z]: P3): Punkt => [u * r[0] + v * r[1], -(z * ce + (u * d[0] + v * d[1]) * se)];
  const tiefe = (q: Punkt) => q[0] * d[0] + q[1] * d[1];
  // Das Licht kommt von links über der Schulter: Flächen nach rechts liegen im Schatten.
  const L = einheit([-r[0] * 0.75 - d[0], -r[1] * 0.75 - d[1]]);
  const helle = (n: Punkt) => 0.5 + 0.5 * (n[0] * L[0] + n[1] * L[1]);
  const flaechen: BildFlaeche[] = [];
  const zeige = (pts: P3[], art: BildArt, licht = 1, offen?: true) => flaechen.push({ punkte: pts.map(B), art, licht, ...(offen ? { offen } : {}) });
  const normale = (a: Punkt, b: Punkt): Punkt => { const x = einheit(sub(b, a)); return [x[1], -x[0]]; };
  const sichtbar = (n: Punkt) => n[0] * d[0] + n[1] * d[1] < -1e-3;
  const fern = <T extends { a: Punkt; b: Punkt }>(xs: T[]) => [...xs].sort((x, y) => tiefe(y.a) + tiefe(y.b) - tiefe(x.a) - tiefe(x.b));

  // ---- Nachbarn: im Hintergrund zuerst; was vor dem Haus steht, nur als Fussabdruck.
  const eg = p.geschosse[0].aussen, mitte = (x: Punkt[]) => x.reduce((s, q) => s + tiefe(q), 0) / x.length;
  const boden = p.gelaendeLinie ? Math.min(...p.gelaendeLinie.map(x => x.z)) : 0;
  // Das Gelände entlang einer Kante des Erdgeschosses, von a nach b.
  const entlang = (a: Punkt, b: Punkt): { q: Punkt; z: number }[] => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = (q: Punkt) => ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / l;
    const auf = (p.gelaendeLinie ?? []).filter(x => abstandPunktStrecke(x.q, a, b) < 0.02).sort((x, y) => t(x.q) - t(y.q));
    return auf.length > 1 ? auf : [{ q: a, z: 0 }, { q: b, z: 0 }];
  };
  const nachbarn = [...p.nachbarn].sort((a, b) => mitte(b.umriss) - mitte(a.umriss));
  // In der Ansicht: was neben dem Haus steht, mit Abstand; was dahinter liegt, blass. Was davor stünde, fehlt.
  const quer = (ps: Punkt[]) => { const xs = ps.map(q => q[0] * r[0] + q[1] * r[1]); return [Math.min(...xs), Math.max(...xs)] as const; };
  const tief = (ps: Punkt[]) => { const xs = ps.map(tiefe); return [Math.min(...xs), Math.max(...xs)] as const; };
  const hq = quer(eg), ht = tief(eg), platz = [5, 5];
  // Je Seite ein Mass: das nächste Haus; ein eingeschossiges Nebengebäude nur, wo kein Haus steht.
  const jeSeite: ({ rang: number; mass: BildMass; platz: number } | null)[] = [null, null];
  for (const n of nachbarn) {
    const davor = mitte(n.umriss) < mitte(eg);
    let hinten = false;
    if (blick.hoehe === 0 && !n.angebaut) {
      const nq = quer(n.umriss), nt = tief(n.umriss), links = nq[1] <= hq[0] + 0.3, neben = (links || nq[0] >= hq[1] - 0.3) && nt[0] < ht[1] && nt[1] > ht[0];
      hinten = !neben && nt[0] >= ht[1] - 0.3 && n.abstand < 25;
      if (n.hoehe === 0 && !daecher?.get(n) || !neben && !hinten) continue;
      if (neben && n.abstand < 12) {
        const a = links ? hq[0] : hq[1], b = links ? nq[1] : nq[0], ende = links ? Math.max(nq[0], b - 6) : Math.min(nq[1], b + 6);
        const seite = links ? 0 : 1, rang = n.abstand + (n.hoehe <= 3 ? 100 : 0);
        if (!jeSeite[seite] || rang < jeSeite[seite]!.rang) jeSeite[seite] = { rang, platz: Math.abs(b - a) + 4.4, mass: { a: [a, -1.6], b: [b, -1.6], text: `${n.abstand.toLocaleString('de-CH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m`, nummer: n.nummer, mitte: [links ? Math.max((b + ende) / 2, b - 2.1) : Math.min((b + ende) / 2, b + 2.1), -1.6], linie: Math.abs(Math.abs(b - a) - n.abstand) < 0.3 } };
      }
    }
    const nd = daecher?.get(n) ?? null, hoch = nd ? nd.traufe : n.hoehe;
    if (hoch === 0 || davor && blick.hoehe > 0) { if (blick.hoehe > 0) zeige(n.umriss.map(q => [...q, boden] as P3), 'grund'); continue; }
    const um = nd ? baubareForm(n.umriss) : n.umriss, ks = um.map((a, i) => ({ a, b: um[(i + 1) % um.length] }));
    for (const k of fern(ks)) { const m = normale(k.a, k.b); if (sichtbar(m)) zeige([[...k.a, boden], [...k.b, boden], [...k.b, hoch], [...k.a, hoch]], hinten ? 'nachbarHinten' : 'nachbar', helle(m)); }
    if (nd && nd.first - nd.traufe > 0.5) {
      // Vereinfachtes Dach zwischen gemessener Traufe und gemessenem First, alle Flächen gleich steil.
      const l = ks.map(k => Math.hypot(k.b[0] - k.a[0], k.b[1] - k.a[1])), lang = ks[l.indexOf(Math.max(...l))], w = Math.atan2(lang.b[1] - lang.a[1], lang.b[0] - lang.a[0]);
      const teile = dachTeile(ks.map(k => ({ ...k, giebel: nd.giebel && ks.length === 4 && Math.abs(Math.cos(Math.atan2(k.b[1] - k.a[1], k.b[0] - k.a[0]) - w)) < 0.4 })));
      let run = 12; while (run > 0.5 && !dachEinzug(teile, run - 0.05, 0).length) run -= 0.25;
      const steil = (nd.first - nd.traufe) / run, z = (q: Punkt, a: Punkt, b: Punkt) => nd.traufe + steil * Math.max(0, ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1));
      const dach = dachFlaechen(teile, run);
      for (const t of teile) for (const { k } of t) if (k.giebel && !k.innen) { const m = normale(k.a, k.b), M: Punkt = [(k.a[0] + k.b[0]) / 2, (k.a[1] + k.b[1]) / 2]; if (sichtbar(m)) zeige([[...k.a, nd.traufe], [...k.b, nd.traufe], [...M, nd.first]], hinten ? 'nachbarHinten' : 'nachbar', helle(m)); }
      for (const f of fern(dach.schraeg)) { const m = normale(f.a, f.b); if (-(m[0] * d[0] + m[1] * d[1]) * ce + se * steil > 1e-3) zeige(f.ring.map(q => [...q, z(q, f.a, f.b)] as P3), hinten ? 'nachbarHinten' : 'nachbarDach', helle(m)); }
      if (blick.hoehe > 0) for (const o of dach.oben) zeige(o.map(q => [...q, nd.first] as P3), 'nachbarDach');
    } else if (blick.hoehe > 0) zeige(um.map(q => [...q, hoch] as P3), 'nachbarDach');
  }

  jeSeite.forEach((x, i) => { if (x) platz[i] = Math.max(platz[i], x.platz); });
  const masse = jeSeite.flatMap(x => (x ? [x.mass] : []));

  // ---- Das Haus, Schicht um Schicht.
  const sch = schichten(p);
  const fenster = p.geschosse.flatMap(g => g.fenster.filter(f => !f.lukarne));
  const wandfenster = (a: Punkt, b: Punkt, nr: number[], dach: boolean) => {
    for (const f of fenster) {
      if (f.dach || !nr.includes(f.geschoss) || !!p.geschosse[f.geschoss].geschoss.unterDach !== dach) continue;
      // Gemessen an der Fenstermitte: an einer gebogenen Fassade reicht ein Fenster über mehrere kurze Kanten.
      const fm: Punkt = [(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2], fl = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]), kl = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (abstandPunktStrecke(fm, a, b) > 0.09 || Math.abs((f.b[0] - f.a[0]) * (b[1] - a[1]) - (f.b[1] - f.a[1]) * (b[0] - a[0])) > 0.15 * fl * kl) continue;
      zeige([[...f.a, f.z0], [...f.b, f.z0], [...f.b, f.z1], [...f.a, f.z1]], f.tuer ? 'tuer' : 'fenster');
      // Liegt das Gelände vor der Haustür tiefer, führt eine Treppe hinauf: Stufen zu höchstens 17.5 cm.
      if (f.tuer && f.geschoss === 0 && p.gelaendeLinie) {
        const z = hoeheAn(p.gelaendeLinie.map(x => x.q), p.gelaendeLinie.map(x => x.z), fm), stufen = Math.ceil(-z / 0.175 - 1e-6), e2: Punkt = [((f.b[0] - f.a[0]) / fl) * 0.3, ((f.b[1] - f.a[1]) / fl) * 0.3], l2: Punkt = [f.a[0] - e2[0], f.a[1] - e2[1]], r2: Punkt = [f.b[0] + e2[0], f.b[1] + e2[1]];
        if (stufen > 1) { zeige([[...l2, z], [...r2, z], [...r2, 0], [...l2, 0]], 'sockel', 1); for (let i = 0; i <= stufen; i++) zeige([[...l2, z - (z * i) / stufen], [...r2, z - (z * i) / stufen]], 'gesims', 1, true); }
      }
      if (f.raumhoch) zeige([[...f.a, f.z0 + 1.0], [...f.b, f.z0 + 1.0]], 'gelaender', 1, true);
    }
  };
  // Loggien: die Öffnung in der Fassade, dahinter im Schatten die Glaswand, vorn das Geländer.
  const loggien = (a: Punkt, b: Punkt, nr: number[], n: Punkt) => {
    for (const i of nr) for (const l of p.geschosse[i].nischen ?? []) {
      if (l.art !== 'loggia' || abstandPunktStrecke(l.a, a, b) > 0.09 || abstandPunktStrecke(l.b, a, b) > 0.09) continue;
      const g = p.geschosse[i].geschoss, z0 = g.von + 0.02, z1 = Math.min(g.bis - 0.3, g.von + 2.6), t = einheit(sub(l.b, l.a)), rein = (q: Punkt, s: number): Punkt => [q[0] + t[0] * s, q[1] + t[1] * s];
      zeige([[...l.a, z0], [...l.b, z0], [...l.b, z1], [...l.a, z1]], 'loggia', helle(n) * 0.6);
      // Das Glas dahinter, wo es steht und so gross wie im Grundriss: schräg gesehen deckt die Leibung einen Teil davon.
      const glas = p.geschosse[i].fenster.find(f => f.innen && abstandPunktStrecke([(f.a[0] + f.b[0]) / 2 + n[0] * l.tief, (f.a[1] + f.b[1]) / 2 + n[1] * l.tief], l.a, l.b) < 0.1);
if (glas) {
        const bild = gemeinsam([[[[...l.a, z0], [...l.b, z0], [...l.b, z1], [...l.a, z1]].map(q => B(q as P3))]], [[[[...glas.a, glas.z0], [...glas.b, glas.z0], [...glas.b, glas.z1], [...glas.a, glas.z1]].map(q => B(q as P3))]]).map(v => v[0]).sort((x, y) => y.length - x.length)[0];
        if (bild) flaechen.push({ punkte: bild, art: 'fenster', licht: 1 });
      }
      const L2 = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]), N = Math.round(L2 / 0.22);
      zeige([[...l.a, z0 + 1], [...l.b, z0 + 1]], 'gelaender', 1, true);
      for (let j = 0; j <= N; j++) { const q = rein(l.a, (L2 * j) / N); zeige([[...q, z0], [...q, z0 + 1]], 'gelaender', 1, true); }
    }
  };
  sch.forEach((s, i) => {
    const ks = s.ring.map((a, j) => ({ a, b: s.ring[(j + 1) % s.ring.length], j }));
    // Nach Sehstrahlen geordnet, nicht nach der Mitte: am Winkel deckte sonst die lange Rückwand den Flügel davor zu (Q02, Q07, Q19).
    const vorn = ks.filter(k => sichtbar(normale(k.a, k.b)));
    for (const k of malFolge(vorn.map(x => [x.a, x.b]), d, r).map(j => vorn[j])) {
      const n = normale(k.a, k.b);
      const unten = i === 0 ? entlang(k.a, k.b).map(x => [...x.q, Math.min(0, x.z)] as P3) : [[...k.a, s.z0], [...k.b, s.z0]] as P3[], brand = s.kanten[k.j].art === 'brandmauer';
      zeige([...unten, [...k.b, s.z1], [...k.a, s.z1]], brand ? 'brandmauer' : 'wand', helle(n));
      // Sockel aus Stein bis 0.45 m über den Boden, und ein Gurt über dem Erdgeschoss: es ist höher als die übrigen (Art. 24cbis Abs. 5 BZO).
      if (i === 0 && !brand) zeige([...unten, [...k.b, 0.45], [...k.a, 0.45]], 'sockel', helle(n));
      const eg = p.geschosse[0].geschoss.bis;
      if (i === 0 && !brand) { zeige([[...k.a, 0.45], [...k.b, 0.45], [...k.b, eg], [...k.a, eg]], 'erdgeschoss', helle(n)); zeige([[...k.a, eg - 0.14], [...k.b, eg - 0.14], [...k.b, eg + 0.06], [...k.a, eg + 0.06]], 'traufe', helle(n)); }
      wandfenster(k.a, k.b, s.geschosse, false);
      loggien(k.a, k.b, s.geschosse, n);
    }
    const darueber = sch[i + 1];
    if (darueber || !p.dach) {
      // Flachdach: der Rand steht 0.30 m über der Decke, dieselbe Höhe wie in den Schnitten; hinten sieht man von oben seine Innenseite.
      const freiAn = (m: Punkt) => !darueber || !darueber.ring.some((a, j) => abstandPunktStrecke(m, a, darueber.ring[(j + 1) % darueber.ring.length]) < 0.05);
      const rand = (vorn: boolean) => { if (!p.dach) for (const k of ks) {
        const n = normale(k.a, k.b), l = Math.hypot(k.b[0] - k.a[0], k.b[1] - k.a[1]), N = Math.max(1, Math.round(l / 0.25)), q = (j: number): Punkt => [k.a[0] + ((k.b[0] - k.a[0]) * j) / N, k.a[1] + ((k.b[1] - k.a[1]) * j) / N];
        if (sichtbar(n) !== vorn) continue;
        for (let i = 0; i < N; i++) { if (!freiAn(q(i + 0.5))) continue; let j = i; while (j < N && freiAn(q(j + 0.5))) j++; zeige([[...q(i), s.z1], [...q(j), s.z1], [...q(j), s.z1 + DACHRAND], [...q(i), s.z1 + DACHRAND]], 'dachrand', helle(n)); i = j; }
      } };
      if (blick.hoehe > 0) { zeige(s.ring.map(q => [...q, s.z1] as P3), 'terrasse'); rand(false); }
      rand(true);
      // Wo das Geschoss darüber zurückspringt, steht ein Geländer.
      // Stück für Stück: an Q03 springt nur das Ende einer langen Fassade zurück, und das Geländer hing dort in der Luft.
      // Nur, wo man hinauskommt: auf das oberste Flachdach führt keine Tür, dort steht kein Geländer (Q01, 25. Dezember 2026).
      const oben = darueber ? p.geschosse[darueber.geschosse[0]] : p.geschosse.find((g, j) => g.geschoss.unterDach && j === s.geschosse[s.geschosse.length - 1] + 1);
      const tueren = (oben?.fenster ?? []).filter(f => f.whg != null && !f.dach);
      for (const k of ks) {
        if (!sichtbar(normale(k.a, k.b))) continue;
        const l = Math.hypot(k.b[0] - k.a[0], k.b[1] - k.a[1]), N = Math.max(1, Math.round(l / 0.5)), p2 = (i: number): Punkt => [k.a[0] + ((k.b[0] - k.a[0]) * i) / N, k.a[1] + ((k.b[1] - k.a[1]) * i) / N];
        const frei = Array.from({ length: N }, (_, i) => { const m = p2(i + 0.5); return !!darueber && !darueber.ring.some((a, j) => abstandPunktStrecke(m, a, darueber.ring[(j + 1) % darueber.ring.length]) < 0.3) && tueren.some(f => abstandPunktStrecke(m, f.a, f.b) < 9); });
        for (let i = 0; i < N; i++) {
          if (!frei[i]) continue;
          let j = i; while (j < N && frei[j]) j++;
          if (Math.hypot(p2(j)[0] - p2(i)[0], p2(j)[1] - p2(i)[1]) > 0.8) for (const h of [0.5, 1.0]) zeige([[...p2(i), s.z1], [...p2(i), s.z1 + h], [...p2(j), s.z1 + h], [...p2(j), s.z1]], 'gelaender', 1, true);
          i = j;
        }
      }
    }
  });
  // Balkone: Platte, Brüstung aus Stäben, die Unterseite nur aus der Nähe zu sehen.
  const balkone = p.geschosse.flatMap(g => g.balkone.map(b => ({ z: g.geschoss.von, u: b.umriss, a: b.umriss[0], b: b.umriss[3] }))).filter(b => sichtbar(normale(b.a, b.b)));
  for (const b of fern(balkone).sort((x, y) => x.z - y.z)) {
    const [q0, q1, q2, q3] = b.u, seiten: [Punkt, Punkt][] = [[q0, q1], [q1, q2], [q2, q3]];
    if (blick.hoehe > 0) zeige([q0, q1, q2, q3].map(q => [...q, b.z] as P3), 'terrasse');
    for (const [x, y] of seiten) { const n = normale(x, y); if (!sichtbar(n)) continue; zeige([[...x, b.z - 0.22], [...y, b.z - 0.22], [...y, b.z], [...x, b.z]], 'balkon', helle(n)); }
    for (const [x, y] of seiten) { const n = normale(x, y); if (!sichtbar(n)) continue; const l = Math.hypot(y[0] - x[0], y[1] - x[1]), N = Math.max(2, Math.round(l / 0.28)); zeige([[...x, b.z + 1], [...y, b.z + 1]], 'gelaender', 1, true); for (let i = 0; i <= N; i++) { const t: Punkt = [x[0] + ((y[0] - x[0]) * i) / N, x[1] + ((y[1] - x[1]) * i) / N]; zeige([[...t, b.z], [...t, b.z + 1]], 'gelaender', 1, true); } }
  }
  if (p.dach) dachZeigen(p.dach);

  function dachZeigen(da: ZDach) {
    const ring = da.umriss, h = da.oben - da.traufe, teile = teileVon(da), f = dachFlaechen(teile, h);
    const istTraufe = (m: Punkt) => da.traufen.some(([a, b]) => abstandPunktStrecke(m, a, b) < 0.02);
    const ks = ring.map((a, i) => { const b = ring[(i + 1) % ring.length]; return { a, b, traufe: istTraufe([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]) }; });
    // Flächen, Giebel und Wände in der Reihenfolge ihrer Tiefe; was in einer Fläche sitzt, kommt gleich nach ihr.
    const teil: { grund: Punkt[]; malen: () => void }[] = [], nachher: [number, number][] = [];
    // Lukarnen und Einschnitte sitzen in einer Dachfläche: sie kommen nach ihr (Q06: das Dach lag über einem Lukarnenfenster).
    const sitzt = (a: Punkt, b: Punkt, n: Punkt) => { const f0 = bei([(a[0] + b[0]) / 2 - n[0] * 0.3, (a[1] + b[1]) / 2 - n[1] * 0.3]), i = f0 ? teil.findIndex(t => t.grund === f0.q.ring) : -1; if (i >= 0) nachher.push([i, teil.length]); };
    const flaechenTeil = f.schraeg.map(q => {
      const n = normale(q.a, q.b), zu = -(n[0] * d[0] + n[1] * d[1]) * ce + se, kinder: (() => void)[] = [];
      teil.push({ grund: q.ring, malen: () => { if (zu > 1e-3) zeige(q.ring.map(x => [...x, da.traufe + Math.min(h, Math.max(0, -(x[0] - q.a[0]) * n[0] - (x[1] - q.a[1]) * n[1]))] as P3), 'dach', helle(n)); kinder.forEach(k => k()); } });
      return { q, n, zu, kinder };
    });
    // Zu welcher Fläche gehört, was an dieser Stelle im Dach sitzt?
    const bei = (m: Punkt) => [...flaechenTeil].sort((x, y) => abstandRing(m, x.q.ring) - abstandRing(m, y.q.ring))[0];
    for (const o of f.oben) teil.push({ grund: o, malen: () => { if (blick.hoehe > 0) zeige(o.map(q => [...q, da.oben] as P3), 'dachflaeche'); else { const us = o.map(q => q[0] * r[0] + q[1] * r[1]); flaechen.push({ punkte: [[Math.min(...us), -da.oben], [Math.max(...us), -da.oben]], art: 'gesims', licht: 1, offen: true }); } } });
    // Stossen zwei Dächer verschieden hoch aneinander, steht dazwischen eine Wand; sie schaut zum tieferen.
    for (const w of dachWaende(teile, h)) teil.push({ grund: [w.a, w.b], malen: () => { const n = normale(w.a, w.b); if (sichtbar(n)) zeige([[...w.a, da.traufe + w.unten[0]], [...w.b, da.traufe + w.unten[1]], [...w.b, da.traufe + w.oben[1]], [...w.a, da.traufe + w.oben[0]]], 'dachwand', helle(n)); } });
    for (const k of ks.filter(x => !x.traufe)) teil.push({ grund: [k.a, k.b], malen: () => {
      const n = normale(k.a, k.b);
      if (!sichtbar(n)) return;
      const l = Math.hypot(k.b[0] - k.a[0], k.b[1] - k.a[1]), N = Math.max(2, Math.ceil(l / 0.25));
      const oben: P3[] = Array.from({ length: N + 1 }, (_, i) => { const q: Punkt = [k.b[0] + ((k.a[0] - k.b[0]) * i) / N, k.b[1] + ((k.a[1] - k.b[1]) * i) / N]; return [...q, dachHoehe(da, q)] as P3; });
      const nr = p.geschosse.map((g, i) => (g.geschoss.unterDach ? i : -1)).filter(i => i >= 0);
      const brand = p.geschosse.filter(g => !g.geschoss.unterDach).at(-1)!.kanten.some(x => x.art === 'brandmauer' && abstandPunktStrecke([(k.a[0] + k.b[0]) / 2, (k.a[1] + k.b[1]) / 2], x.a, x.b) < 0.05);
      zeige([[...k.a, da.fuss], [...k.b, da.fuss], ...oben], brand ? 'brandmauer' : 'giebel', helle(n));
      wandfenster(k.a, k.b, nr, true);
    } });
    // Kniestock und Traufgesims gehören zur Fläche hinter ihnen.
    for (const k of ks.filter(x => x.traufe)) teil.push({ grund: [k.a, k.b], malen: () => {
      const n = normale(k.a, k.b);
      if (!sichtbar(n)) return;
      zeige([[...k.a, da.fuss], [...k.b, da.fuss], [...k.b, da.traufe], [...k.a, da.traufe]], 'wand', helle(n));
      // Das Hauptgesims steht in zwei Stufen vor der Fassade: es trennt Haus und Dach.
      zeige([[...k.a, da.traufe - 0.42], [...k.b, da.traufe - 0.42], [...k.b, da.traufe - 0.16], [...k.a, da.traufe - 0.16]], 'traufe', helle(n) * 0.7);
      zeige([[...k.a, da.traufe - 0.16], [...k.b, da.traufe - 0.16], [...k.b, da.traufe + 0.07], [...k.a, da.traufe + 0.07]], 'traufe', helle(n));
    } });
    // Dachflächenfenster liegen in der Schräge ihrer Traufe.
    for (const x of fenster) if (x.dach) {
      const m: Punkt = [(x.a[0] + x.b[0]) / 2, (x.a[1] + x.b[1]) / 2], t = traufeVon(da, x), n = normale(t[0], t[1]);
      if (-(n[0] * d[0] + n[1] * d[1]) * ce + se <= 0.2) continue;
      const rt = einheit(sub(t[1], t[0])), auf = (q: Punkt, z: number): P3 => { const s = (q[0] - t[0][0]) * rt[0] + (q[1] - t[0][1]) * rt[1], w = z - da.traufe; return [t[0][0] + rt[0] * s - n[0] * w, t[0][1] + rt[1] * s - n[1] * w, z]; };
      bei(m)?.kinder.push(() => zeige([auf(x.a, x.z0), auf(x.b, x.z0), auf(x.b, x.z1), auf(x.a, x.z1)], 'dachfenster', helle(n)));
    }
    // Lukarnen: Vorderseite in der Fassadenflucht, Wangen und ein flaches Dach, bis es die Schräge trifft.
    const oben = da.fuss + LUKARNE.hoehe + 0.25, tiefL = Math.max(0.3, oben - da.traufe);
    for (const l of da.lukarnen) {
      const n = normale(l.a, l.b), v = -(n[0] * d[0] + n[1] * d[1]);
      if (v * ce + se <= 1e-3) continue;
      const hin = (q: Punkt): Punkt => [q[0] - n[0] * tiefL, q[1] - n[1] * tiefL], t: Punkt = einheit(sub(l.b, l.a));
      sitzt(l.a, l.b, n);
      teil.push({ grund: [l.a, l.b, hin(l.b), hin(l.a)].map(q => [q[0] + n[0] * 0.02, q[1] + n[1] * 0.02] as Punkt), malen: () => {
        for (const [q, m] of [[l.a, [-t[0], -t[1]]], [l.b, t]] as [Punkt, Punkt][]) if (sichtbar(m)) zeige([[...q, da.traufe], [...q, oben], [...hin(q), oben]], 'lukarne', helle(m));
        if (blick.hoehe > 0) zeige([[...l.a, oben], [...l.b, oben], [...hin(l.b), oben], [...hin(l.a), oben]], 'dachflaeche');
        if (!sichtbar(n)) return;
        zeige([[...l.a, da.traufe], [...l.b, da.traufe], [...l.b, oben], [...l.a, oben]], 'lukarne', helle(n));
        for (const x of p.geschosse.flatMap(g => g.fenster.filter(y => y.lukarne))) { const m: Punkt = [(x.a[0] + x.b[0]) / 2, (x.a[1] + x.b[1]) / 2]; if (abstandPunktStrecke(m, l.a, l.b) < 0.1) zeige([[...x.a, x.z0], [...x.b, x.z0], [...x.b, x.z1], [...x.a, x.z1]], 'fenster'); }
      } });
    }
    // Dacheinschnitte: Boden und Rückwand hinter der Brüstung, die Seiten unter der Schräge.
    for (const l of da.einschnitte ?? []) {
      const n = normale(l.a, l.b), v = -(n[0] * d[0] + n[1] * d[1]);
      if (v * ce + se <= 1e-3) continue;
      const hin = (q: Punkt, x = l.tief): Punkt => [q[0] - n[0] * x, q[1] - n[1] * x], t: Punkt = einheit(sub(l.b, l.a)), hinten = Math.min(da.oben, da.traufe + l.tief), br = l.boden + 1;
      sitzt(l.a, l.b, n);
      teil.push({ grund: [l.a, l.b, hin(l.b), hin(l.a)].map(q => [q[0] + n[0] * 0.02, q[1] + n[1] * 0.02] as Punkt), malen: () => {
        if (blick.hoehe > 0) zeige([[...l.a, l.boden], [...l.b, l.boden], [...hin(l.b), l.boden], [...hin(l.a), l.boden]], 'terrasse');
        if (sichtbar(n)) {
          zeige([[...hin(l.a), l.boden], [...hin(l.b), l.boden], [...hin(l.b), hinten], [...hin(l.a), hinten]], 'loggia', helle(n));
          for (const x of p.geschosse.flatMap(g => g.fenster.filter(y => y.innen && y.geschoss === p.geschosse.indexOf(g)))) { const m: Punkt = [(x.a[0] + x.b[0]) / 2, (x.a[1] + x.b[1]) / 2]; if (Math.abs(x.z0 - l.boden) < 0.2 && abstandPunktStrecke(m, hin(l.a), hin(l.b)) < 0.1) zeige([[...x.a, x.z0], [...x.b, x.z0], [...x.b, x.z1], [...x.a, x.z1]], 'fenster'); }
        }
        // Die Seiten schauen in den Einschnitt: zu sehen ist die abgewandte.
        for (const [q, m] of [[l.a, t], [l.b, [-t[0], -t[1]]]] as [Punkt, Punkt][]) if (sichtbar(m) && blick.hoehe > 0) zeige([[...q, l.boden], [...hin(q), l.boden], [...hin(q), hinten], [...q, da.traufe]], 'lukarne', helle(m));
        if (sichtbar(n)) { zeige([[...l.a, da.fuss], [...l.b, da.fuss], [...l.b, br], [...l.a, br]], 'wand', helle(n)); zeige([[...l.a, br - 0.08], [...l.b, br - 0.08], [...l.b, br], [...l.a, br]], 'traufe', helle(n)); }
      } });
    }
    for (const i of malFolge(teil.map(x => x.grund), d, r, nachher)) teil[i].malen();
  }

  // ---- Gelände der Ansicht: entlang der sichtbaren Fassaden, nach links und rechts verlängert.
  let gelaende: Punkt[] | null = null;
  if (blick.hoehe === 0) {
    // Nur Fassaden, die wirklich herschauen: fast seitliche Wände brachten sonst das Gelände hinter dem Haus nach vorn.
    const quer2 = (q: Punkt) => q[0] * r[0] + q[1] * r[1];
    const stuecke = eg.map((q, i) => [q, eg[(i + 1) % eg.length]] as const).filter(([x, y]) => { const n = normale(x, y); return n[0] * d[0] + n[1] * d[1] < -0.5; })
      .flatMap(([x, y]) => { const e = entlang(x, y); return e.slice(1).map((w, i) => { const u = [e[i], w].map(o => ({ x: quer2(o.q), z: o.z, t: tiefe(o.q) })).sort((o, v) => o.x - v.x); return { a: u[0], b: u[1] }; }); });
    // Je Stelle zählt die vorderste Fassade.
    const linie = [...new Set(stuecke.flatMap(x => [x.a.x + 1e-3, x.b.x - 1e-3]))].sort((x, y) => x - y).flatMap(x => {
      const hier = stuecke.filter(o => o.a.x <= x && o.b.x >= x).map(o => { const f = (x - o.a.x) / (o.b.x - o.a.x || 1); return { x, z: o.a.z + (o.b.z - o.a.z) * f, t: o.a.t + (o.b.t - o.a.t) * f }; }).sort((o, v) => o.t - v.t)[0];
      return hier ? [hier] : [];
    });
    if (!linie.length) linie.push({ x: hq[0], z: boden, t: 0 }, { x: hq[1], z: boden, t: 0 });
    gelaende = [[linie[0].x - 30, -linie[0].z], ...linie.map(x => [x.x, -x.z] as Punkt), [linie[linie.length - 1].x + 30, -linie[linie.length - 1].z]];
  }
  // Der Ausschnitt gehört dem Haus; Nachbarn ragen hinein.
  const haus = [...eg.map(q => B([...q, boden])), ...sch.flatMap(s => s.ring.map(q => B([...q, s.z1]))), ...(p.dach ? p.dach.umriss.map(q => B([...q, p.dach!.oben])) : [])];
  const xs = haus.map(q => q[0]), ys = haus.map(q => q[1]), rand = blick.hoehe === 0 ? platz : [7, 7];
  return { flaechen, masse, gelaende, rahmen: [Math.min(...xs) - rand[0], Math.min(...ys) - (blick.hoehe === 0 ? 1.2 : 2), Math.max(...xs) + rand[1], Math.max(...ys) + (blick.hoehe === 0 ? 1.2 : 3)] };
}

const NACH: Record<ZSeite, Punkt> = { S: [0, -1], H: [0, 1], L: [-1, 0], R: [1, 0] };
/** Die Ansichten: Strasse zuerst, dann Hof, freie Seiten und die Seitenstrasse der Ecke. Eine Brandmauer bekommt keine. */
export function zeilenAnsichten(p: ZeilenProjekt): { titel: string; blick: Blick }[] {
  const lang = (s: ZSeite) => p.geschosse[0].kanten.some(x => { const n = einheit([x.b[1] - x.a[1], -(x.b[0] - x.a[0])]); return x.art !== 'brandmauer' && n[0] * NACH[s][0] + n[1] * NACH[s][1] > 0.8 && Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]) > (s === 'L' || s === 'R' ? 4 : 2); });
  const vorn = strassenSeite(p), hinten = ({ S: 'H', H: 'S', L: 'R', R: 'L' } as const)[vorn];
  return [vorn, hinten, ...(['R', 'L', 'S', 'H'] as const).filter(s => s !== vorn && s !== hinten)].filter(s => s === vorn || s === hinten && p.seiten[s] !== 'brandmauer' || lang(s))
    .map(s => ({ titel: ohneStrasse(p) ? `Ansicht ${richtungText(p, NACH[s])}` : `Ansicht ${s === vorn ? 'Strasse' : p.seiten[s] === 'strasse' ? 'Seitenstrasse' : s === hinten ? 'Hof' : 'Seite'}, ${richtungText(p, NACH[s])}`, blick: { d: [-NACH[s][0], -NACH[s][1]] as Punkt, hoehe: 0 } }));
}
/** Ein Hofgebäude ohne Fassade an einer Strasse: dann heisst auch keine Ansicht so. */
export const ohneStrasse = (p: Pick<ZeilenProjekt, 'seiten'>): boolean => !Object.values(p.seiten).includes('strasse');
/** Die Titel der beiden Axonometrien. */
export const axoTitel = (p: ZeilenProjekt, vom: 'strasse' | 'hof'): string => { const n = NACH[strassenSeite(p)]; return ohneStrasse(p) ? `Axonometrie von ${richtungText(p, vom === 'strasse' ? n : [-n[0], -n[1]])}` : vom === 'strasse' ? 'Axonometrie von der Strasse' : 'Axonometrie vom Hof'; };
/** Die Seite an der Strasse: in der Zeile immer S; liegt das Treppenhaus an einer anderen Fassade, kann es jede sein. */
export const strassenSeite = (p: Pick<ZeilenProjekt, 'seiten'>): ZSeite => (['S', 'L', 'R', 'H'] as const).find(s => p.seiten[s] === 'strasse') ?? 'S';
/** Blick schräg von oben, über die Ecke, von der Strasse oder vom Hof her. */
export function schraegblick(p: ZeilenProjekt, vom: 'strasse' | 'hof'): Blick {
  const n = NACH[strassenSeite(p)], k = vom === 'strasse' ? -1 : 1;
  return { d: [n[0] * k * 0.78 + Math.abs(n[1]) * 0.62, n[1] * k * 0.78 + Math.abs(n[0]) * 0.62], hoehe: 32 };
}

export interface SchnittB {
  /** Rechtecke und Vielecke im Bild (x von der Fassade mit dem Treppenhaus ins Haus, z nach oben; schon gespiegelt: y = −z). */
  schwarz: Punkt[][]; stufen: Punkt[][]; ansicht: Punkt[][]; raeume: { x: number; y: number; text: string; breite: number; /** Im Dreieck unter dem First: Höhe seines Bodens; wo die Schrift Platz hat, sagt `platzImDach`. */ boden?: number }[];
  dach: Punkt[] | null; koten: { z: number; text: string }[]; gelaende: Punkt[]; rahmen: [number, number, number, number]; treppen: string[];
  /** Das geschnittene Haus als Flächen: das Papier, auf dem die Räume stehen, damit das Gelände nicht hindurchscheint. */
  haus: Punkt[][];
  /** Eine Aussenwand, die fast längs geschnitten wird: über 0.60 m hinaus keine Mauermasse, sondern die Wand in der Schräge. */
  schraeg: Punkt[][];
  /** Dasselbe mit Fenstern, Türen, Loggien, Balkonen und Dachaufbauten, wie es gemalt wird (zeile-schnitt.ts). */
  offen: SchnittOffen;
  /** Die Linie des Schnitts im Grundriss und die Blickrichtung. */
  linie: [Punkt, Punkt]; blick: Punkt;
}
/**
 * Wo eine Schrift von `hoehe` und `breite` Metern unter dem First zwischen den Schrägen Platz hat: ihre Mitte und Grundlinie; null: nirgends.
 * Bis zum 25. Dezember 2026 stand sie auf fester Höhe, und das schwarze Dach deckte sie zu.
 */
export function platzImDach(dach: Punkt[], boden: number, breite: number, hoehe: number): { x: number; z: number } | null {
  const innen = dach.slice(dach.length / 2), z = boden + 0.35 * hoehe, oben = z + hoehe, frei = innen.filter(q => -q[1] >= oben).map(q => q[0]);
  if (!frei.length) return null;
  const a = Math.min(...frei), b = Math.max(...frei);
  return b - a >= breite && innen.every(q => q[0] < a || q[0] > b || -q[1] >= oben) ? { x: (a + b) / 2, z } : null;
}
/** Steht eine Schrift um (x, z) herum ganz unter dem Dach? Wo der Schnitt nur die niedrige Schräge trifft, bleibt sie weg. */
export const schriftUnterDach = (dach: Punkt[], x: number, z: number, breite: number, hoehe: number): boolean => dach.slice(dach.length / 2).every(q => Math.abs(q[0] - x) > breite / 2 + 0.05 || -q[1] >= z + hoehe);
/** Schnitt B–B der Länge nach durch den ersten Treppenlauf: quer durch das Haus, von einer Fassade zur anderen. */
export function zeilenSchnittB(p: ZeilenProjekt): SchnittB {
  // Der Schnitt liegt im ersten Lauf dort, wo er am wenigsten in einer Wand der Länge nach läuft (Z053: grauer Block im Erdgeschoss).
  const lang = (s: SchnittB) => s.schraeg.reduce((m, r) => m + Math.abs(r[1][0] - r[0][0]) * Math.abs(r[2][1] - r[1][1]), 0);
  const c = p.kerne[0], bei = (x: number) => schnittBei(p, { q0: [c.o[0] + c.d[0] * ZM.lauf * x, c.o[1] + c.d[1] * ZM.lauf * x], n: c.n }, c);
  let best = bei(0.5);
  for (const x of [0.35, 0.65, 0.2, 0.8]) { if (lang(best) < 0.5) break; const s = bei(x); if (lang(s) < lang(best) - 0.5) best = s; }
  return best;
}
/** Schnitt A–A: dasselbe Haus, geschnitten von einer Geraden im Landesnetz (`achseDurch`); x läuft wie auf ihr. */
export function zeilenSchnittA(p: ZeilenProjekt, achse: { o: Punkt; u: Punkt }): SchnittB { return schnittBei(p, geradeA(p, achse), null); }
export function geradeA(p: Pick<ZeilenProjekt, 'richtung' | 'ursprung'>, achse: { o: Punkt; u: Punkt }): Gerade {
  const c = Math.cos(p.richtung), s = Math.sin(p.richtung), x = achse.o[0] - p.ursprung[0], y = achse.o[1] - p.ursprung[1];
  return { q0: [x * c + y * s, -x * s + y * c], n: [achse.u[0] * c + achse.u[1] * s, -achse.u[0] * s + achse.u[1] * c] };
}
/** Der Schnitt auf einer Geraden; `c`: das Treppenhaus, dessen ersten Lauf sie der Länge nach trifft (B–B), oder keines. */
function schnittBei(p: ZeilenProjekt, gerade: Gerade, c: ZKern | null): SchnittB {
  const DECKE = 0.3, an = (x: number): Punkt => aufGerade(gerade, x), quer = (ring: Punkt[]) => abschnitteIn(gerade, ring);
  const R = (x0: number, z0: number, x1: number, z1: number): Punkt[] => [[x0, -z0], [x1, -z0], [x1, -z1], [x0, -z1]];
  const schraeg: Punkt[][] = [], schwarz: Punkt[][] = [], stufen: Punkt[][] = [], ansicht: Punkt[][] = [], raeume: SchnittB['raeume'] = [], treppen: string[] = [];
  const voll = p.geschosse.filter(g => !g.geschoss.unterDach).at(-1)!, [ua, ub] = quer(voll.aussen)[0];
  const h = (x: number) => (p.dach ? dachHoehe(p.dach, an(x)) : Infinity), y1 = c ? c.tiefe - TH.podest : 0;
  /** Die Unterseite des Dachs. */
  const unten = (x: number) => { const y = h(x); return y - (p.dach && y < p.dach.oben - 1e-6 ? p.dach.dicke * Math.SQRT2 : p.dach?.dicke ?? 0); };
  // Eine Wand unter dem Dach: oben schliesst sie an die Schräge an oder, wo darüber noch ein Boden liegt, an dessen Decke.
  const unterDach = (ziel: Punkt[][], a: number, b: number, von: number, bis: number | null) => {
    const n = Math.max(1, Math.ceil((b - a) / 0.1)), oben = Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n)
      .map(x => [x, -Math.max(von, bis != null && h(x) > bis + 0.3 ? bis - DECKE : unten(x))] as Punkt);
    if (oben.some(q => -q[1] > von + 0.02)) ziel.push([[a, -von], ...oben, [b, -von]]);
  };
  const boeden = new Set<ZeilenProjekt['geschosse'][number]>(); // was der Schnitt an Dachböden trifft
  const mitKern = p.geschosse.filter(g => !g.galerie && g.raeume.some(r => r.art === 'treppenhaus')), oben0 = p.geschosse.at(-1)!.geschoss;
  p.geschosse.forEach((g, i) => {
    const G = g.geschoss, dachraum = !!G.unterDach, spann = dachraum ? ([[ua, ub]] as [number, number][]) : quer(g.aussen);
    const decke = (x: number) => Math.min(G.bis - DECKE, h(x) - (p.dach ? p.dach.dicke * Math.SQRT2 : 0));
    // Decke unter dem Geschoss, offen über Lauf und Zwischenpodest.
    const loch: [number, number][] = c && i > 0 && mitKern.includes(g) ? [[Math.min(-0.02, (spann[0]?.[0] ?? 0) + 0.35), y1]] : [];
    for (const [a, b] of spann) {
      let st: [number, number][] = [[a, b]];
      for (const [x, y] of loch) st = st.flatMap(([s, t]) => [[s, Math.min(t, x)], [Math.max(s, y), t]] as [number, number][]).filter(([s, t]) => t - s > 0.02);
      for (const [s, t] of st) {
        // Unter dem Dach nur so weit, wie das Dach darüber liegt.
        let x = s, y = t;
        if (dachraum) { while (x < y && h(x) < G.von + 0.05) x += 0.05; while (y > x && h(y) < G.von + 0.05) y -= 0.05; }
        if (y - x > 0.05) { schwarz.push(R(x, G.von - DECKE, y, G.von)); boeden.add(g); }
      }
    }
    // Springt das Geschoss darüber zurück, deckt eine Terrasse den Rest.
    if (!dachraum) {
      const drauf = p.geschosse[i + 1], ueber = drauf ? (drauf.geschoss.unterDach ? [[ua, ub] as [number, number]] : quer(drauf.aussen)) : [];
      let frei = spann;
      for (const [x, y] of ueber) frei = frei.flatMap(([s, t]) => [[s, Math.min(t, x)], [Math.max(s, y), t]] as [number, number][]).filter(([s, t]) => t - s > 0.05);
      if (drauf) for (const [s, t] of frei) schwarz.push(R(s, G.bis - DECKE, t, G.bis));
    }
    // Räume entlang der Linie; was dazwischen liegt, ist Wand.
    // Eine Loggia steht offen bis an die Fassade; Dacheinschnitte schneidet `schnittOeffnen` aus.
    const teile = [...g.raeume.filter(r => r.art !== 'entree' && r.art !== 'treppe'), ...(dachraum ? [] : (g.nischen ?? []).map(q => ({ art: 'loggia' as const, name: 'Loggia', umriss: q.umriss })))].flatMap(r => quer(r.umriss).map(x => ({ r, x }))).sort((a, b) => a.x[0] - b.x[0]);
    for (const t of teile) raeume.push({ x: (t.x[0] + t.x[1]) / 2, y: -(G.von + 1.1), text: t.r.name === 'Wohnen/Essen/Küche' ? 'Wohnen' : t.r.name, breite: t.x[1] - t.x[0] });
    let bis = dachraum ? null : spann[0]?.[0] ?? null;
    for (const t of teile) {
      if (bis != null && t.x[0] - bis > 0.03 && (t.x[0] - bis < 0.75 || !dachraum)) {
        // Aussen die Mauer in ihrer Stärke; der Rest einer schräg geschnittenen Wand ist kein Block.
        const w = t.x[0] - bis > 0.6 ? bis + 0.4 : t.x[0];
        schwarz.push(R(bis, G.von, w, decke((bis + w) / 2)));
        if (w < t.x[0]) schraeg.push(R(w, G.von, t.x[0], decke((w + t.x[0]) / 2)));
      }
      bis = Math.max(bis ?? -Infinity, t.x[1]);
    }
    if (dachraum) {
      // Die beiden Hausseiten stehen immer vom Boden bis unter das Dach: am Giebel und unter einer höheren Traufe ist die Seite hoch.
      if (g === p.geschosse.find(x => x.geschoss.unterDach)) for (const [a, b] of [[ua, ua + 0.4], [ub - 0.4, ub]]) unterDach(schwarz, a, b, G.von, null);
      // Wo zwischen zwei Räumen (oder Raum und Hausseite) mehr als eine Wandstärke liegt und das Dach hoch genug ist, läuft die Linie in einer
      // Wand: ihre Stärke schwarz, der Rest in der Schräge. Unter 1.50 m ist es die Abseite, nicht Wand; Einschnitte bleiben offen.
      const belegt = [...teile.map(t => t.x), ...(g.nischen ?? []).flatMap(n => quer(n.umriss))].sort((a, b) => a[0] - b[0]);
      let von = ua + 0.4;
      for (const [x, y] of [...belegt, [ub - 0.4, ub - 0.4]]) {
        let a = von, b = x;
        const mitte = teile.some(t => Math.abs(t.x[1] - von) < 0.01) && teile.some(t => Math.abs(t.x[0] - x) < 0.01);
        while (a < b && unten(a) < G.von + 1.5) a += 0.02;
        while (b > a && unten(b) < G.von + 1.5) b -= 0.02;
        if (b - a > 0.03 && !(mitte && x - von < 0.75)) {
          // Neben der Hausseite steht deren Mauer schon: dort bleibt der Rest in der Schräge; die Wand am Treppenhaus steht immer.
          const amTh = teile.some(t => t.r.art === 'treppenhaus' && Math.abs(t.x[1] - von) < 0.01);
          const w = b - a <= 0.6 ? b : amTh || (von > ua + 0.41 && x < ub - 0.41) ? a + 0.4 : a;
          if (w > a) unterDach(schwarz, a, w, G.von, G.bis);
          if (w < b) unterDach(schraeg, w, b, G.von, G.bis);
        }
        von = Math.max(von, y);
      }
    }
    if (!dachraum && bis != null && spann.length) {
      const e = spann[spann.length - 1][1], w = e - bis > 0.6 ? e - 0.4 : bis;
      schwarz.push(R(w, G.von, e, decke(bis)));
      if (w > bis) schraeg.push(R(bis, G.von, w, decke(bis)));
    }
    // Treppe zum nächsten Geschoss mit Treppenhaus: der erste Lauf geschnitten vom Podest zur Fassade, der zweite in Ansicht zurück.
    if (c && mitKern.indexOf(g) >= 0 && mitKern.indexOf(g) < mitKern.length - 1) {
      const t = treppe(G.bis - G.von), n = t.steigungen / 2, zm = G.von + n * t.steigung, x = (k: number) => y1 - k * t.auftritt;
      if (!treppen.some(q => q.includes(`${t.steigungen} ×`))) treppen.push(`${g.kurz} ${t.steigungen} × ${(t.steigung * 100).toFixed(1)} / ${(t.auftritt * 100).toFixed(1)} cm`);
      const lauf = (z: number, rauf: 1 | -1): Punkt[] => {
        const o: Punkt[] = [];
        for (let k = 0; k < n; k++) { const zu = z + (rauf === 1 ? k : n - k - 1) * t.steigung; o.push([x(k), -(rauf === 1 ? zu : zu + t.steigung)], [x(k), -(rauf === 1 ? zu + t.steigung : zu)]); if (k === n - 1) o.pop(); o.push([x(Math.min(k + 1, n - 1)), o[o.length - 1][1]]); }
        const a = o[0], b = o[o.length - 1];
        return [...o, [b[0], b[1] + 0.32], [a[0], a[1] + 0.32]];
      };
      stufen.push(lauf(G.von, 1)); ansicht.push(lauf(zm, -1));
      schwarz.push(R(Math.min(0, spann[0][0] + 0.4), zm - 0.2, x(n - 1), zm));
    }
  });
  // Über einem einzelnen Dachgeschoss liegt bis zum First ein Estrich: eine Decke darunter, kein gezählter Raum.
  if (p.dach && oben0.unterDach && p.dach.oben - oben0.bis > 0.8 + p.dach.dicke) {
    let x = ua, y = ub;
    while (x < y && h(x) < oben0.bis + 0.3) x += 0.05;
    while (y > x && h(y) < oben0.bis + 0.3) y -= 0.05;
    if (y - x > 0.3) {
      schwarz.push(R(x, oben0.bis - DECKE, y, oben0.bis));
      raeume.push({ x: (x + y) / 2, y: -(oben0.bis + 0.7), text: 'Estrich, nicht gezählt', breite: y - x, boden: oben0.bis });
    }
  }
  // Am Hang reicht der Keller bis unter das Gelände: das Haus steht auf ihm, es schwebt nicht.
  if (p.keller) for (const [a, b] of quer(p.geschosse[0].aussen)) { const z = p.keller.von; schwarz.push(R(a, z, a + 0.3, -DECKE), R(b - 0.3, z, b, -DECKE), R(a, z - DECKE, b, z)); raeume.push({ x: (a + b) / 2, y: -(z + 1.1), text: 'Keller', breite: b - a }); }
  let dach: Punkt[] | null = null;
  if (p.dach) {
    const N = Math.max(8, Math.ceil((ub - ua) / 0.05)), xs = Array.from({ length: N + 1 }, (_, i) => ua + ((ub - ua) * i) / N);
    dach = [...xs.map(x => [x, -h(x)] as Punkt), ...[...xs].reverse().map(x => [x, -unten(x)] as Punkt)];
    // Wo der Schnitt von einem Dach auf ein höheres trifft, steht die Wand dazwischen.
    for (const w of profilWaende(xs.map(x => [x, h(x)]))) schwarz.push(R(w.hoch > 0 ? w.t : w.t - 0.3, w.unten - p.dach.dicke * Math.SQRT2, w.hoch > 0 ? w.t + 0.3 : w.t, w.oben));
  } else { const g = p.geschosse.at(-1)!, o = quer(g.aussen); for (const [a, b] of o) schwarz.push(R(a, g.geschoss.bis - DECKE, b, g.geschoss.bis)); }
  // Die oberste Kote steht am gezeichneten First: der Schnitt trifft das Dach oft tiefer als an seiner höchsten Stelle (bis zum 25. Dezember
  // 2026 stand dort die höchste, an 35 von 231 Schnitten bis 2.60 m über der Zeichnung in der Luft). Dachböden nur, wo er sie trifft.
  const zahl = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(2)}`, top = dach ? Math.max(...dach.map(q => -q[1])) : oben0.bis + DACHRAND;
  const koten = [...p.geschosse.filter(g => !g.geschoss.unterDach || boeden.has(g)).map(g => ({ z: g.geschoss.von, text: g.geschoss.von === 0 ? '±0.00' : zahl(g.geschoss.von) })), ...(dach ? [] : [{ z: oben0.bis, text: zahl(oben0.bis) }]), { z: top, text: zahl(top) }];
  // Untere Geschosse können weiter reichen als das oberste (Q22): der Ausschnitt gehört dem ganzen Haus.
  const alle = p.geschosse.filter(g => !g.geschoss.unterDach).flatMap(g => quer(g.aussen)).flat(), xa = Math.min(ua, ...alle), xb = Math.max(ub, ...alle);
  // Gelände an beiden Enden: das Mittel der zwei Ecken, die dem Schnittpunkt am nächsten liegen.
  const ende = (x: number) => (p.gelaendeLinie ? hoeheAn(p.gelaendeLinie.map(q => q.q), p.gelaendeLinie.map(q => q.z), an(x)) : 0);
  return {
    schraeg, schwarz, stufen, ansicht, raeume, dach, koten, treppen, linie: [an(xa - 1.2), an(xb + 1.2)], blick: c ? [c.d[0], c.d[1]] : [-gerade.n[1], gerade.n[0]],
    offen: schnittOeffnen(p, { schwarz, schraeg, dach }, gerade, h),
    haus: [...p.geschosse.filter(g => !g.geschoss.unterDach).flatMap(g => quer(g.aussen).map(([a, b]) => R(a, g.geschoss.von - DECKE, b, g.geschoss.bis))), ...(p.keller ? quer(p.geschosse[0].aussen).map(([a, b]) => R(a, p.keller!.von - DECKE, b, 0)) : []), ...(dach ? [[[ua, -p.dach!.fuss], ...dach.slice(0, dach.length / 2), [ub, -p.dach!.fuss]] as Punkt[]] : [])],
    gelaende: [[xa - 5, -ende(xa)], [xa, -ende(xa)], [xb, -ende(xb)], [xb + 6, -ende(xb)]], rahmen: [xa - 5, -top - 1, xb + 6, Math.max(1.4, p.keller ? 1 - p.keller.von : 0)],
  };
}
