/**
 * Was eine Schnittebene durch das Haus der Quartiererhaltungszone öffnet und was vor der Fassade steht: Fenster, Türen, Haustür, Loggien,
 * Dacheinschnitte, Lukarnen, Dachfenster, Balkone, Geländer, Dachrand. Gelesen aus dem gezeichneten Grundriss, denselben Angaben wie
 * Ansichten und Axonometrie (zeile-bild.ts); für A–A und B–B dasselbe.
 *
 * Bis zum 26. Dezember 2026 malte A–A in jedes Vollgeschoss Fenster ab 0.90 m Brüstung, ohne den Grundriss zu kennen (sechste Abnahme: an 17
 * von 17 Häusern anders als die Ansicht), und B–B zog geschlossene Wände über jedes Fenster.
 */
import { abstandPunktStrecke, ohne, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import { LUKARNE } from '@/lib/architekt/form-q';
import { VOLUMEN_ANNAHMEN } from '@/lib/architekt/volumen';
import { DACHRAND } from './hoehe';
import { STEHHOEHE } from './dachgeschoss';
import { LOGGIA } from './zeile-aussen';
import { tuerFlaeche } from './zeile-kopf';
import type { ZDach, ZeilenProjekt, ZGeschoss } from './zeile';

/** Platte und Geländer eines Balkons, Dachplatte einer Lukarne, Breite des Dachrands, Meter (wie in den Ansichten). */
export const TEILE = { platte: 0.22, gelaender: 1.0, lukarnendach: 0.25, rand: 0.2, wange: 0.15 } as const;
export type OeffnungArt = 'fenster' | 'tuer' | 'innentuer' | 'loggia' | 'dachfenster' | 'lukarne' | 'einschnitt';
/** Eine Öffnung auf der Schnittlinie: von x0 bis x1, von z0 bis z1 über dem Erdgeschossboden. */
export interface Oeffnung { art: OeffnungArt; x0: number; x1: number; z0: number; z1: number; geschoss: number }
/** Der Schnitt, wie er gemalt wird: im Bild, x entlang der Linie, y = −z. */
export interface SchnittOffen { schwarz: Punkt[][]; schraeg: Punkt[][]; dach: Punkt[][]; glas: [Punkt, Punkt][]; /** Türblätter und Geländer. */ fein: [Punkt, Punkt][]; oeffnungen: Oeffnung[] }

/** Eine Gerade durch das Haus: Ursprung und Richtung im Achssystem des Hauses. */
export interface Gerade { q0: Punkt; n: Punkt }
export const aufGerade = (g: Gerade, x: number): Punkt => [g.q0[0] + g.n[0] * x, g.q0[1] + g.n[1] * x];
/** Wo die Gerade eine Strecke kreuzt; null: nirgends. */
export function kreuzt(g: Gerade, a: Punkt, b: Punkt): number | null {
  const m: Punkt = [-g.n[1], g.n[0]], S = (q: Punkt) => (q[0] - g.q0[0]) * m[0] + (q[1] - g.q0[1]) * m[1], T = (q: Punkt) => (q[0] - g.q0[0]) * g.n[0] + (q[1] - g.q0[1]) * g.n[1], sa = S(a), sb = S(b);
  return (sa <= 0) === (sb <= 0) ? null : T(a) + ((T(b) - T(a)) * -sa) / (sb - sa);
}
/** Abschnitte der Geraden in einem Umriss. */
export function abschnitteIn(g: Gerade, ring: Punkt[]): [number, number][] {
  const xs = ring.flatMap((a, i) => { const x = kreuzt(g, a, ring[(i + 1) % ring.length]); return x == null ? [] : [x]; }).sort((a, b) => a - b);
  return Array.from({ length: Math.floor(xs.length / 2) }, (_, i) => [xs[2 * i], xs[2 * i + 1]] as [number, number]);
}
const einheit = (a: Punkt, b: Punkt): Punkt => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
/** Ein Streifen hinter einer Strecke der Fassade, `von` bis `bis` Meter ins Haus. */
export const streifen = (a: Punkt, b: Punkt, von: number, bis: number): Punkt[] => { const [x, y] = einheit(a, b), P = (q: Punkt, t: number): Punkt => [q[0] - y * t, q[1] + x * t]; return [P(a, von), P(b, von), P(b, bis), P(a, bis)]; };
const R = (x0: number, z0: number, x1: number, z1: number): Punkt[] => [[x0, -z0], [x1, -z0], [x1, -z1], [x0, -z1]];

/** Die Ringe ohne die Öffnungen; ein Loch in einer Wand teilt sie, damit jedes Stück ein einfacher Ring bleibt. */
function schneideAus(ringe: Punkt[][], weg: Punkt[][]): Punkt[][] {
  if (!weg.length) return ringe;
  const kasten = (r: Punkt[]) => [Math.min(...r.map(q => q[0])), Math.max(...r.map(q => q[0])), Math.min(...r.map(q => q[1])), Math.max(...r.map(q => q[1]))], wk = weg.map(kasten);
  const teile = (r: Punkt[]): Punkt[][] => {
    const [a, b, c, d] = kasten(r), nah = weg.filter((_, i) => wk[i][0] < b && wk[i][1] > a && wk[i][2] < d && wk[i][3] > c);
    if (!nah.length) return [r];
    return ohne([[r]], ...nah.map((w): Flaeche => [[w]])).flatMap(v => {
      if (v.length === 1) return [v[0]];
      const [x0, x1] = kasten(v[1]), m = (x0 + x1) / 2;
      return [[-1e3, m], [m, 1e3]].flatMap(([p, q]) => ohne([v], [[[[-1e3, -1e3], [p, -1e3], [p, 1e3], [-1e3, 1e3]]]], [[[[q, -1e3], [1e3, -1e3], [1e3, 1e3], [q, 1e3]]]]).map(w => w[0]));
    });
  };
  return ringe.flatMap(teile).filter(r => r.length > 2);
}

/** Die Lukarnen auf der Geraden: wo sie liegen, ihre Oberkante und ob die Gerade durch ihre Vorderseite tritt (`vorn`). */
export function lukarnenAuf(d: ZDach | null, g: Gerade): { x0: number; x1: number; oben: number; vorn: number | null }[] {
  if (!d) return [];
  const oben = d.fuss + LUKARNE.hoehe + TEILE.lukarnendach, tief = Math.max(0.3, oben - d.traufe);
  return d.lukarnen.flatMap(l => abschnitteIn(g, streifen(l.a, l.b, 0, tief)).filter(([a, b]) => b - a > 0.05).map(([x0, x1]) => ({ x0, x1, oben, vorn: kreuzt(g, l.a, l.b) })));
}

/** Wo ein Geschoss über den Rand des darüber hinausreicht und eine Tür hinausführt, steht ein Geländer (dieselbe Regel wie in den Ansichten). */
export const mitGelaender = (g: ZGeschoss, darueber: ZGeschoss | undefined, m: Punkt): boolean =>
  !!darueber && !darueber.geschoss.unterDach && !darueber.aussen.some((a, j) => abstandPunktStrecke(m, a, darueber.aussen[(j + 1) % darueber.aussen.length]) < 0.3) && darueber.fenster.some(f => f.whg != null && !f.dach && abstandPunktStrecke(m, f.a, f.b) < 9);

/**
 * Der rohe Schnitt (Wände, Decken, Dach als geschlossene Körper) mit seinen Öffnungen. `h`: Oberkante des Dachs auf der Geraden.
 */
export function schnittOeffnen(p: ZeilenProjekt, roh: { schwarz: Punkt[][]; schraeg: Punkt[][]; dach: Punkt[] | null }, g: Gerade, h: (x: number) => number): SchnittOffen {
  const wand = VOLUMEN_ANNAHMEN.wand, DECKE = 0.3, weg: Punkt[][] = [], wegDach: Punkt[][] = [], neu: Punkt[][] = [], glas: SchnittOffen['glas'] = [], fein: SchnittOffen['fein'] = [], oeffnungen: Oeffnung[] = [];
  const lot = (z: SchnittOffen['glas'], x: number, z0: number, z1: number) => z.push([[x, -z0], [x, -z1]]), d = p.dach;
  // Eine Öffnung in einer Wand: so tief wie sie, mit Glas oder Blatt in der Mitte.
  const oeffne = (art: OeffnungArt, geschoss: number, a: Punkt, b: Punkt, tief: number, z0: number, z1: number, mitte?: SchnittOffen['glas']) => {
    for (const [x0, x1] of abschnitteIn(g, streifen(a, b, -0.02, tief + 0.02))) {
      if (x1 - x0 < 0.05) continue;
      weg.push(R(x0, z0, x1, z1)); oeffnungen.push({ art, geschoss, x0, x1, z0, z1 });
      if (mitte) { const [m0, m1] = streifen(a, b, tief / 2, tief / 2), x = kreuzt(g, m0, m1); if (x != null) lot(mitte, x, z0, z1); }
    }
  };
  const aussenAn = (x: number, spann: [number, number][]) => spann.some(([a, b]) => x > a - 0.02 && x < b + 0.02);

  p.geschosse.forEach((G, i) => {
    const von = G.geschoss.von, bis = G.geschoss.bis;
    // Türen innen: 2.00 m hoch, das Mass, das auch unter der Schräge gilt (zeile-kopf.ts).
    for (const t of G.tueren) for (const [x0, x1] of abschnitteIn(g, tuerFlaeche({ ...t, wand: t.wand + 0.04 }))) {
      if (x1 - x0 < 0.05) continue;
      weg.push(R(x0, von, x1, von + STEHHOEHE)); oeffnungen.push({ art: 'innentuer', geschoss: i, x0, x1, z0: von, z1: von + STEHHOEHE });
      const x = kreuzt(g, t.a, t.b); if (x != null && !t.ohneBlatt) lot(fein, x, von, von + STEHHOEHE);
    }
    for (const f of G.fenster) {
      if (f.dach || f.lukarne) continue;
      oeffne(f.tuer ? 'tuer' : 'fenster', i, f.a, f.b, f.innen ? LOGGIA.wand : wand, f.z0, f.z1, f.tuer ? fein : glas);
      if (f.raumhoch) { const x = kreuzt(g, ...(streifen(f.a, f.b, 0.03, 0.03).slice(0, 2) as [Punkt, Punkt])); if (x != null) lot(fein, x, f.z0, f.z0 + TEILE.gelaender); }
    }
    for (const n of G.nischen ?? []) if (n.art === 'loggia') {
      const z1 = Math.min(bis - DECKE, von + 2.6), x = kreuzt(g, ...(streifen(n.a, n.b, 0.05, 0.05).slice(0, 2) as [Punkt, Punkt]));
      // Von der Fassade bis zur Glaswand im Freien, vorn unter der Decke ein Sturz bis auf die Höhe der Ansicht.
      for (const [x0, x1] of abschnitteIn(g, streifen(n.a, n.b, -0.02, n.tief + 0.01))) { if (x1 - x0 < 0.05) continue; weg.push(R(x0, von, x1, bis - DECKE)); oeffnungen.push({ art: 'loggia', geschoss: i, x0, x1, z0: von, z1 }); }
      if (z1 < bis - DECKE - 0.02) for (const [x0, x1] of abschnitteIn(g, streifen(n.a, n.b, 0, wand))) neu.push(R(x0, z1, x1, bis - DECKE));
      if (x != null) lot(fein, x, von, von + TEILE.gelaender);
    }
    // Balkone: Platte, vorn das Geländer.
    for (const b of G.balkone) for (const [x0, x1] of abschnitteIn(g, b.umriss)) {
      neu.push(R(x0, von - TEILE.platte, x1, von));
      for (const [a, z] of [[0, 1], [1, 2], [2, 3]]) { const x = kreuzt(g, b.umriss[a], b.umriss[z]); if (x != null) lot(fein, x + (x > (x0 + x1) / 2 ? -0.03 : 0.03), von, von + TEILE.gelaender); }
    }
    // Rand des Flachdachs und Geländer der Terrassen, wo das Geschoss frei endet.
    if (!G.geschoss.unterDach) {
      const drauf = p.geschosse[i + 1], ueber = drauf ? (drauf.geschoss.unterDach ? [[-Infinity, Infinity] as [number, number]] : abschnitteIn(g, drauf.aussen)) : [];
      for (const [x0, x1] of abschnitteIn(g, G.aussen)) for (const [x, s] of [[x0, 1], [x1, -1]] as const) {
        if (aussenAn(x, ueber)) continue;
        if (!d) neu.push(R(Math.min(x, x + s * TEILE.rand), bis, Math.max(x, x + s * TEILE.rand), bis + DACHRAND));
        if (mitGelaender(G, drauf, aufGerade(g, x))) lot(fein, x + s * 0.05, bis, bis + TEILE.gelaender);
      }
    }
  });

  if (d) {
    for (const l of lukarnenAuf(d, g)) {
      // Das Dach ist offen, darüber das flache Dach der Lukarne; vorn ihre Wand mit dem Fenster, seitlich die Wangen.
      wegDach.push(R(l.x0, -9, l.x1, 99)); oeffnungen.push({ art: 'lukarne', geschoss: -1, x0: l.x0, x1: l.x1, z0: d.fuss, z1: l.oben });
      neu.push(R(l.x0, l.oben - TEILE.lukarnendach, l.x1, l.oben));
      for (const [x, s] of [[l.x0, 1], [l.x1, -1]] as const) {
        const vorn = l.vorn != null && Math.abs(x - l.vorn) < 0.02, u = vorn ? d.fuss : h(x) - d.dicke * Math.SQRT2;
        if (l.oben - u > 0.3 || vorn) neu.push(R(Math.min(x, x + s * (vorn ? wand : TEILE.wange)), u, Math.max(x, x + s * (vorn ? wand : TEILE.wange)), l.oben));
      }
    }
    for (const e of d.einschnitte ?? []) for (const [x0, x1] of abschnitteIn(g, streifen(e.a, e.b, 0, e.tief))) {
      if (x1 - x0 < 0.05) continue;
      // Offen bis auf seinen Boden; vorn bleibt die Brüstung stehen.
      const br = e.boden + TEILE.gelaender, vorn = abschnitteIn(g, streifen(e.a, e.b, 0, wand));
      wegDach.push(R(x0, -9, x1, 99)); weg.push(R(x0, br, x1, 99), ...ohne([[R(x0, e.boden, x1, br)]], ...vorn.map(([a, b]): Flaeche => [[R(a, e.boden, b, br)]])).map(v => v[0]));
      for (const [a, b] of vorn) neu.push(R(a, d.fuss, b, br));
      oeffnungen.push({ art: 'einschnitt', geschoss: -1, x0, x1, z0: e.boden, z1: Infinity });
    }
    // Dachflächenfenster: in der Schräge ihrer Traufe, wie die Ansicht sie legt.
    p.geschosse.forEach((G, i) => { for (const f of G.fenster) if (f.dach) for (const [x0, x1] of abschnitteIn(g, dachfensterRing(d, f))) {
      if (x1 - x0 < 0.05) continue;
      wegDach.push(R(x0, -9, x1, 99)); glas.push([[x0, -h(x0) + 0.06], [x1, -h(x1) + 0.06]], [[x0, -h(x0) + 0.12], [x1, -h(x1) + 0.12]]);
      oeffnungen.push({ art: 'dachfenster', geschoss: i, x0, x1, z0: Math.min(h(x0), h(x1)), z1: Math.max(h(x0), h(x1)) });
    } });
  }
  const lukarnenFenster: Punkt[][] = [];
  p.geschosse.forEach((G, i) => { for (const f of G.fenster) if (f.lukarne) { const vor = weg.length; oeffne('fenster', i, f.a, f.b, wand, f.z0, f.z1, glas); lukarnenFenster.push(...weg.slice(vor)); } });
  // Unter der Lukarne hört die Hausseite nicht an der Schräge auf: ihre Wand steht in `neu`.
  return { schwarz: [...schneideAus(roh.schwarz, weg), ...schneideAus(neu, lukarnenFenster)], schraeg: schneideAus(roh.schraeg, weg), dach: roh.dach ? schneideAus([roh.dach], wegDach) : [], glas, fein, oeffnungen };
}
/**
 * Die Traufe, in deren Schräge ein Dachflächenfenster liegt: gleich gerichtet wie das Fenster, davon die nächste. Nur die nächste genügt nicht:
 * an 6 von 279 Fenstern gehörte sie zu einer anderen Dachfläche, und das Glas lag neben dem Dach (Q06 und Q20: über dem First).
 */
export function traufeVon(d: Pick<ZDach, 'traufen'>, f: { a: Punkt; b: Punkt }): [Punkt, Punkt] {
  const m: Punkt = [(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2], [x, y] = einheit(f.a, f.b), gleich = (t: [Punkt, Punkt]) => { const [u, v] = einheit(t[0], t[1]); return u * x + v * y > 0.96; }, wahl = d.traufen.filter(gleich);
  return [...(wahl.length ? wahl : d.traufen)].sort((u, v) => abstandPunktStrecke(m, u[0], u[1]) - abstandPunktStrecke(m, v[0], v[1]))[0];
}
/** Ein Dachflächenfenster im Grundriss: von seiner Unter- bis zu seiner Oberkante in der Schräge seiner Traufe. */
export function dachfensterRing(d: ZDach, f: { a: Punkt; b: Punkt; z0: number; z1: number }): Punkt[] {
  const t = traufeVon(d, f), [x, y] = einheit(t[0], t[1]);
  const auf = (q: Punkt, z: number): Punkt => { const s = (q[0] - t[0][0]) * x + (q[1] - t[0][1]) * y, w = z - d.traufe; return [t[0][0] + x * s - y * w, t[0][1] + y * s + x * w]; };
  return [auf(f.a, f.z0), auf(f.b, f.z0), auf(f.b, f.z1), auf(f.a, f.z1)];
}
