/**
 * Möblierung als Nachweis der Nutzbarkeit (docs/architekt-wissen.md, «Aus
 * echten Plänen», Grundriss 1: Möbel in jedem Raum, auch 1:500; Raum ohne
 * Möbel ist ein Befund. Beleg BP200 S. 4-5, RP S. 19-25, VP S. 2).
 *
 *   Zimmer: im grössten Zimmer der Wohnung das Doppelbett 1.60 × 2.00 m,
 *   sonst 0.90 × 2.00 m, mit 0.60 m Umgang an beiden Längsseiten und am
 *   Fussende; ein Schrank 0.60 m tief, wo am Fussende Platz bleibt.
 *   Wohnen/Essen/Küche: Esstisch 1.80 × 0.90 m mit 0.60 m Stuhlzone rundum,
 *   Sofa 2.20 × 0.90 m, beide ausserhalb der Küchenzone und mit 1.20 m
 *   Arbeitsgang vor der Küchenzeile.
 *
 * Masse: Praxis der gelesenen Pläne (Betten 1.60 × 2.00 in den Richt- und
 * Bauprojekten), Umgang 0.60 m als Annahme. Passt das Bett nicht, steht es
 * trotzdem da (kleiner) und der Raum als Befund.
 */
import { gangFuer } from './gang';
import { drin, durchgehend, freieRechtecke, gemerkt, offeneKanten, offeneNachbarn, raumText, schwellen, vorZeile, wandstuecke, ARBEITSGANG } from './kueche';
import { schneidet } from './raster';
import type { Befund, KuechenZeile, MoebelStueck, Quelle, Raum, Rechteck, Tuer, Wohnung } from './typen';

export type MoebelArt = MoebelStueck['art'];
export type Moebel = MoebelStueck;

export const BETT_DOPPEL = { b: 1.6, l: 2.0 };
export const BETT_EINZEL = { b: 0.9, l: 2.0 };
export const UMGANG = 0.6;
const TISCH = { b: 1.8, t: 0.9 }, SOFA = { b: 2.2, t: 0.9 }, SCHRANK = 0.6;

export const MOEBEL_QUELLE: Quelle = {
  art: 'Praxis',
  text: 'Möblierung als Nachweis der Nutzbarkeit, Bett 1.60 × 2.00 m (echte Richt- und Bauprojekte, architekt-wissen «Aus echten Plänen», Grundriss 1); Umgang 0.60 m, Esstisch 1.80 × 0.90 m, Sofa 2.20 × 0.90 m als Annahme',
};

const flaeche = (t: Rechteck) => (t.x1 - t.x0) * (t.y1 - t.y0);
const groesstes = (teile: Rechteck[]) => teile.reduce((a, t) => (flaeche(t) > flaeche(a) ? t : a));
const ueber = (a: Rechteck, b: Rechteck) => a.x0 < b.x1 - 1e-6 && b.x0 < a.x1 - 1e-6 && a.y0 < b.y1 - 1e-6 && b.y0 < a.y1 - 1e-6;

/**
 * Ein Bett mit Umgang in t: Kopfende an der Wand, die nicht an der Fassade liegt (dort ist das Fenster).
 * Null, wenn es in keiner Richtung mit Umgang passt.
 */
function bettIn(t: Rechteck, bett: { b: number; l: number }, raum: Raum): { bett: Rechteck; fuss: Rechteck } | null {
  const w = t.x1 - t.x0, d = t.y1 - t.y0;
  // Längs zu y: Kopf an y0, ausser die Fassade liegt hinten (y0).
  if (w >= bett.b + 2 * UMGANG - 1e-6 && d >= bett.l + UMGANG - 1e-6) {
    const xm = (t.x0 + t.x1) / 2, kopfOben = !raum.fassaden.includes('hinten');
    const y0 = kopfOben ? t.y0 : t.y1 - bett.l;
    const b: Rechteck = { x0: xm - bett.b / 2, y0, x1: xm + bett.b / 2, y1: y0 + bett.l };
    return { bett: b, fuss: kopfOben ? { x0: t.x0, y0: b.y1 + UMGANG, x1: t.x1, y1: t.y1 } : { x0: t.x0, y0: t.y0, x1: t.x1, y1: b.y0 - UMGANG } };
  }
  if (d >= bett.b + 2 * UMGANG - 1e-6 && w >= bett.l + UMGANG - 1e-6) {
    const ym = (t.y0 + t.y1) / 2, kopfLinks = !raum.fassaden.includes('anfang');
    const x0 = kopfLinks ? t.x0 : t.x1 - bett.l;
    const b: Rechteck = { x0, y0: ym - bett.b / 2, x1: x0 + bett.l, y1: ym + bett.b / 2 };
    return { bett: b, fuss: kopfLinks ? { x0: b.x1 + UMGANG, y0: t.y0, x1: t.x1, y1: t.y1 } : { x0: t.x0, y0: t.y0, x1: b.x0 - UMGANG, y1: t.y1 } };
  }
  return null;
}

/** Ein Schrank 0.60 m tief an der Wand des freien Streifens am Fussende, mit 0.60 m davor. */
function schrankIn(f: Rechteck, bett: Rechteck): Rechteck | null {
  const w = f.x1 - f.x0, d = f.y1 - f.y0;
  if (f.y0 >= bett.y1 - 1e-6 && d >= SCHRANK && w >= 1.0) return { x0: f.x0 + 0.05, y0: f.y1 - SCHRANK, x1: f.x0 + 0.05 + Math.min(2.4, w - 0.1), y1: f.y1 };
  if (f.y1 <= bett.y0 + 1e-6 && d >= SCHRANK && w >= 1.0) return { x0: f.x0 + 0.05, y0: f.y0, x1: f.x0 + 0.05 + Math.min(2.4, w - 0.1), y1: f.y0 + SCHRANK };
  if (f.x0 >= bett.x1 - 1e-6 && w >= SCHRANK && d >= 1.0) return { x0: f.x1 - SCHRANK, y0: f.y0 + 0.05, x1: f.x1, y1: f.y0 + 0.05 + Math.min(2.4, d - 0.1) };
  if (f.x1 <= bett.x0 + 1e-6 && w >= SCHRANK && d >= 1.0) return { x0: f.x0, y0: f.y0 + 0.05, x1: f.x0 + SCHRANK, y1: f.y0 + 0.05 + Math.min(2.4, d - 0.1) };
  return null;
}

/** Der Teil des Wohnraums ohne Küchenzone (Zeile und Arbeitsgang), der grösste. */
function wohnFrei(r: Raum): Rechteck {
  const t = groesstes(r.teile), z = r.kuecheZone;
  if (!z || !ueber(t, z)) return t;
  const kandidaten: Rechteck[] = [{ ...t, y1: Math.min(t.y1, z.y0) }, { ...t, y0: Math.max(t.y0, z.y1) }, { ...t, x1: Math.min(t.x1, z.x0) }, { ...t, x0: Math.max(t.x0, z.x1) }].filter(k => k.x1 - k.x0 > 0.5 && k.y1 - k.y0 > 0.5);
  return kandidaten.length ? groesstes(kandidaten) : t;
}

/** Esstisch und Sofa in einem freien Rechteck: nebeneinander entlang der längeren Seite. */
function wohnMoebel(f: Rechteck): Moebel[] {
  const w = f.x1 - f.x0, d = f.y1 - f.y0;
  const out: Moebel[] = [];
  const tischBox = { b: TISCH.b + 2 * UMGANG, t: TISCH.t + 2 * UMGANG };
  if (w >= d) {
    if (w < tischBox.b || d < tischBox.t) return out;
    const ym = (f.y0 + f.y1) / 2;
    out.push({ art: 'tisch', r: { x0: f.x0 + UMGANG, y0: ym - TISCH.t / 2, x1: f.x0 + UMGANG + TISCH.b, y1: ym + TISCH.t / 2 } });
    const rest = w - tischBox.b;
    if (rest >= SOFA.b + 0.4 && d >= SOFA.t + 0.4) out.push({ art: 'sofa', r: { x0: f.x1 - 0.2 - SOFA.b, y0: f.y1 - 0.1 - SOFA.t, x1: f.x1 - 0.2, y1: f.y1 - 0.1 } });
  } else {
    if (d < tischBox.b || w < tischBox.t) return out;
    const xm = (f.x0 + f.x1) / 2;
    out.push({ art: 'tisch', r: { x0: xm - TISCH.t / 2, y0: f.y0 + UMGANG, x1: xm + TISCH.t / 2, y1: f.y0 + UMGANG + TISCH.b } });
    const rest = d - tischBox.b;
    if (rest >= SOFA.b + 0.4 && w >= SOFA.t + 0.4) out.push({ art: 'sofa', r: { x0: f.x1 - 0.1 - SOFA.t, y0: f.y1 - 0.2 - SOFA.b, x1: f.x1 - 0.1, y1: f.y1 - 0.2 } });
  }
  return out;
}

export interface Moeblierung { moebel: Moebel[]; /** Raum, in den das Doppelbett mit Umgang nicht passt, oder ohne Möbel. */ befund: Befund | null }

/** Möbel eines Raums. `hauptzimmer`: das grösste Zimmer der Wohnung, es bekommt das Doppelbett. */
export function moeblieren(r: Raum, hauptzimmer = false, wo?: string): Moeblierung {
  // Mit den Wegen der Wohnung gestellt (`moebelStellen`): dieselben Möbel in jeder Zeichnung.
  if (r.moebel) return { moebel: r.moebel, befund: zuEng(r, hauptzimmer, wo) };
  if (r.art === 'zimmer') {
    const t = groesstes(r.teile);
    const soll = hauptzimmer ? BETT_DOPPEL : BETT_EINZEL;
    let p = bettIn(t, soll, r);
    let befund: Befund | null = null;
    if (!p) {
      befund = {
        regel: hauptzimmer ? 'Doppelbett 1.60 × 2.00 m mit Umgang' : 'Bett 0.90 × 2.00 m mit Umgang', hart: false, ok: false,
        ist: `${r.name} ${(t.x1 - t.x0).toFixed(2)} × ${(t.y1 - t.y0).toFixed(2)} m`, soll: `${(soll.b + 2 * UMGANG).toFixed(2)} × ${(soll.l + UMGANG).toFixed(2)} m frei`, quelle: MOEBEL_QUELLE, wo,
      };
      if (hauptzimmer) p = bettIn(t, BETT_EINZEL, r);
    }
    if (!p) {
      // Nicht einmal das Einzelbett mit Umgang: es steht an der Wand, damit man sieht, wie eng es ist.
      const b: Rechteck = { x0: t.x0, y0: t.y0, x1: t.x0 + Math.min(BETT_EINZEL.b, t.x1 - t.x0), y1: t.y0 + Math.min(BETT_EINZEL.l, t.y1 - t.y0) };
      return { moebel: [{ art: 'bett', r: b }], befund };
    }
    const moebel: Moebel[] = [{ art: 'bett', r: p.bett }];
    // Kein Schrank vor dem Fenster: liegt der freie Streifen am Fussende an der Fassade, bleibt er frei.
    const anFassade = (f: Rechteck) => (r.fassaden.includes('vorn') && Math.abs(f.y1 - t.y1) < 1e-6 && f.y0 > p!.bett.y0) || (r.fassaden.includes('hinten') && Math.abs(f.y0 - t.y0) < 1e-6 && f.y1 < p!.bett.y1)
      || (r.fassaden.includes('ende') && Math.abs(f.x1 - t.x1) < 1e-6 && f.x0 > p!.bett.x0) || (r.fassaden.includes('anfang') && Math.abs(f.x0 - t.x0) < 1e-6 && f.x1 < p!.bett.x1);
    const s = anFassade(p.fuss) ? null : schrankIn(p.fuss, p.bett);
    if (s) moebel.push({ art: 'schrank', r: s });
    return { moebel, befund };
  }
  if (r.art === 'wohnen') {
    const moebel = wohnMoebel(wohnFrei(r));
    return {
      moebel,
      befund: moebel.length ? null : { regel: 'Wohnen/Essen möblierbar', hart: false, ok: false, ist: `${r.name} ohne Platz für Esstisch 1.80 × 0.90 m mit Stuhlzone`, soll: '3.00 × 2.10 m frei ausserhalb der Küche', quelle: MOEBEL_QUELLE, wo },
    };
  }
  return { moebel: [], befund: null };
}

/** Was gestellt ist, aber nicht genügt: kein Doppelbett im Hauptzimmer, kein Bett, kein Esstisch. */
function zuEng(r: Raum, hauptzimmer: boolean, wo?: string): Befund | null {
  const hat = (art: MoebelArt) => r.moebel!.find(m => m.art === art);
  if (r.art === 'wohnen' && !hat('tisch')) return { regel: 'Wohnen/Essen möblierbar', hart: false, ok: false, ist: `${r.name} ohne Platz für Esstisch 1.80 × 0.90 m mit Stuhlzone`, soll: '3.00 × 2.10 m frei ausserhalb der Küche', quelle: MOEBEL_QUELLE, wo };
  if (r.art !== 'zimmer') return null;
  const b = hat('bett')?.r, breit = b ? Math.min(b.x1 - b.x0, b.y1 - b.y0) : 0, soll = hauptzimmer ? BETT_DOPPEL : BETT_EINZEL, t = groesstes(r.teile);
  return breit >= soll.b - 1e-6 ? null : { regel: hauptzimmer ? 'Doppelbett 1.60 × 2.00 m mit Umgang' : 'Bett 0.90 × 2.00 m mit Umgang', hart: false, ok: false, ist: `${r.name} ${(t.x1 - t.x0).toFixed(2)} × ${(t.y1 - t.y0).toFixed(2)} m`, soll: `${(soll.b + 2 * UMGANG).toFixed(2)} × ${(soll.l + UMGANG).toFixed(2)} m frei`, quelle: MOEBEL_QUELLE, wo };
}

const anWand = (s: ReturnType<typeof wandstuecke>[number], a: number, b: number, t: number): Rechteck => (s.front === 'y1' ? { x0: a, x1: b, y0: s.linie, y1: s.linie + t } : s.front === 'y0' ? { x0: a, x1: b, y0: s.linie - t, y1: s.linie } : s.front === 'x1' ? { x0: s.linie, x1: s.linie + t, y0: a, y1: b } : { x0: s.linie - t, x1: s.linie, y0: a, y1: b });
/** Das Möbel an der Wand mit Umgang: `seite` links und rechts, `vorn` davor. */
const mitUmgang = (s: ReturnType<typeof wandstuecke>[number], a: number, b: number, t: number, seite: number, vorn: number) => anWand(s, a - seite, b + seite, t + vorn);

/**
 * Stellt die Möbel so, dass jede Tür und jede Fenstertür frei bleibt und man zwischen ihnen durchkommt (0.60 m). Zuerst
 * wie bisher (Bett mitten an der Wand, Tisch und Sofa im freien Teil); verstellt das einen Weg, sucht jedes Möbel seine
 * Wand. Abnahme 24. Dezember: die Prüfung läuft jeden Weg nach (begehbar.ts).
 */
export function moebelStellen(raeume: Raum[], tueren0: Tuer[]): void {
  const haupt0 = raeume.filter(r => r.art === 'zimmer').reduce<Raum | null>((a, r) => (!a || r.m2 > a.m2 ? r : a), null);
  for (const r of raeume) if (r.art === 'zimmer' || r.art === 'wohnen') {
    const tueren = [...tueren0, ...offeneKanten(r, raeume)];
    r.moebel = gemerkt(GESTELLT, `${r === haupt0}|${raumText(r, tueren)}|${r.art === 'wohnen' ? JSON.stringify(raeume.filter(x => x.art === 'korridor').map(x => x.teile)) : ''}|${JSON.stringify(offeneNachbarn(r, raeume))}|${(r.kuecheZeilen ?? []).map(z => `${z.front}${z.r.x0.toFixed(3)},${z.r.y0.toFixed(3)},${z.r.x1.toFixed(3)},${z.r.y1.toFixed(3)}`).join(';')}`, () => { stellen(r, r === haupt0, tueren, offeneNachbarn(r, raeume), gangFuer(r, raeume, tueren0)); return r.moebel!; });
  }
}
const GESTELLT = new Map<string, Moebel[]>();

function stellen(r: Raum, istHaupt: boolean, tueren: Tuer[], nachbarn: Rechteck[], geht: (dazu: Rechteck[]) => boolean): void {
  const haupt = istHaupt ? r : null;
  {
    r.moebel = undefined;
    // Frei bleibt vor jeder Tür 0.80 m (ihr Blatt) und vor der Fenstertür zum Aussenraum; vor anderem Glas darf ein Sofa stehen.
    const sw = schwellen({ ...r, fenster: r.fenster.filter(f => f.tuer) }, tueren, 0.8);
    const zeilen = (r.kuecheZeilen ?? []).map(z => z.r), gang = (r.kuecheZeilen ?? []).flatMap(z => [z.r, vorZeile(z, ARBEITSGANG)]);
    const passt = (m: Moebel[]) => m.every(x => !sw.some(q => schneidet(q, x.r)) && drin(x.r, r.teile) > flaeche(x.r) - 0.02) && durchgehend([...r.teile, ...nachbarn], sw, [...zeilen, ...m.map(x => x.r)], UMGANG + 0.1) && geht(m.map(x => x.r));
    if (r.art === 'zimmer') {
      const alt = moeblieren(r, r === haupt);
      if (!alt.befund && passt(alt.moebel)) { r.moebel = alt.moebel; return; }
      if (!alt.befund && passt(alt.moebel.slice(0, 1))) { r.moebel = mitSchrank(r, alt.moebel[0], sw, tueren, passt); return; }
      r.moebel = [];
      suche: for (const bett of r === haupt ? [BETT_DOPPEL, BETT_EINZEL] : [BETT_EINZEL]) for (const seiten of r === haupt && bett === BETT_DOPPEL ? [2] : [2, 1]) {
        const kand = wandstuecke(r, tueren).flatMap(s => stufen(s.a, s.b - bett.b).flatMap(a => {
          const b = anWand(s, a, a + bett.b, bett.l), um = seiten === 2 ? [mitUmgang(s, a, a + bett.b, bett.l, UMGANG, UMGANG)] : [anWand(s, a - UMGANG, a + bett.b, bett.l + UMGANG), anWand(s, a, a + bett.b + UMGANG, bett.l + UMGANG)];
          return um.some(u => drin(u, r.teile) > flaeche(u) - 0.02) ? [{ r: b, k: (s.fassade ? 3 : 0) + Math.abs((s.a + s.b) / 2 - a - bett.b / 2) }] : [];
        })).sort((a, b) => a.k - b.k);
        for (const c of kand) if (passt([{ art: 'bett', r: c.r }])) { r.moebel = mitSchrank(r, { art: 'bett', r: c.r }, sw, tueren, passt); break suche; }
      }
      return;
    }
    // Wohnen: Tisch nahe an der Küche, mit 0.60 m Stuhlzone; Sofa mit dem Rücken an einer Wand oder am Glas, 0.60 m davor frei.
    const alt = wohnMoebel(wohnFrei(r)).filter(x => !gang.some(g => schneidet(g, x.r)));
    if (alt.length === 2 && passt(alt)) { r.moebel = alt; return; }
    const zk = zeilen[0] ?? r.teile[0], bei: [number, number] = [(zk.x0 + zk.x1) / 2, (zk.y0 + zk.y1) / 2];
    const m: Moebel[] = [];
    const tb = TISCH.b + 2 * UMGANG, tt = TISCH.t + 2 * UMGANG, steht = (q: Rechteck) => passt([{ art: 'tisch', r: innen(q) }]);
    // Ist es eng, darf die Stuhlzone in den Weg vor einer Tür reichen, der Tisch nicht.
    const box = freieRechtecke(r.teile, [...gang, ...sw], tb, tt, bei).slice(0, 60).find(steht) ?? freieRechtecke(r.teile, gang, tb, tt, bei).slice(0, 120).find(steht);
    if (box) m.push({ art: 'tisch', r: innen(box) });
    const sofas = wandstuecke({ ...r, fenster: r.fenster.filter(f => f.tuer) }, tueren).flatMap(s => stufen(s.a, s.b - SOFA.b).map(a => ({ r: anWand(s, a, a + SOFA.b, SOFA.t), vor: mitUmgang(s, a, a + SOFA.b, SOFA.t, 0, UMGANG), k: (s.fassade ? 1 : 0) - 0.3 * Math.hypot((a + a + SOFA.b) / 2 - bei[0], s.linie - bei[1]) })))
      .filter(x => drin(x.vor, r.teile) > flaeche(x.vor) - 0.02 && !gang.some(g => schneidet(g, x.r)) && !(box && schneidet(box, x.r))).sort((a, b) => a.k - b.k);
    const sofa = sofas.find(x => passt([...m, { art: 'sofa', r: x.r }]));
    if (sofa) m.push({ art: 'sofa', r: sofa.r });
    r.moebel = m;
  }
}
const innen = (q: Rechteck): Rechteck => ({ x0: q.x0 + UMGANG, y0: q.y0 + UMGANG, x1: q.x1 - UMGANG, y1: q.y1 - UMGANG });
const stufen = (a: number, b: number) => { if (b < a - 1e-6) return []; const s = [(a + b) / 2, a, b, ...[a + UMGANG, b - UMGANG].filter(x => x > a && x < b)]; for (let x = a + 0.3; x < b; x += 0.3) s.push(x); return s; };
/** Zum Bett ein Schrank an einer freien Wand, 1.00 bis 2.40 m breit; ohne, wo keiner frei steht. */
function mitSchrank(r: Raum, bett: Moebel, sw: Rechteck[], tueren: Tuer[], passt: (m: Moebel[]) => boolean): Moebel[] {
  for (const l of [2.4, 1.8, 1.2, 1.0]) for (const s of wandstuecke(r, tueren)) if (!s.fassade) for (const a of [s.a, s.b - l]) {
    if (s.b - s.a < l - 1e-6) continue;
    const q = anWand(s, a, a + l, SCHRANK), vor = mitUmgang(s, a, a + l, SCHRANK, 0, UMGANG);
    if (schneidet(vor, bett.r) || drin(vor, r.teile) < flaeche(vor) - 0.02 || !passt([bett, { art: 'schrank', r: q }])) continue;
    return [bett, { art: 'schrank', r: q }];
  }
  return [bett];
}

/** Was fest eingebaut ist, für jede Zeichnung dieselbe Lage: Küchenzeile, Wanne, Dusche, WC, Lavabo. Die Dusche ist begehbar. */
export interface Einbau { art: 'kueche' | 'wanne' | 'dusche' | 'wc' | 'lavabo'; r: Rechteck; fest: boolean; front?: KuechenZeile['front'] }
export function ausstattung(r: Raum, tueren: Tuer[]): Einbau[] {
  if (r.art === 'wohnen') return (r.kuecheZeilen ?? []).map(z => ({ art: 'kueche', r: z.r, fest: true, front: z.front }));
  if (r.art !== 'bad' && r.art !== 'dusche') return [];
  const t = r.teile[0], sw = schwellen(r, tueren, 0.7), aus: Einbau[] = [];
  // Jeder Apparat in die erste Ecke, in der er vor keiner Tür und auf keinem anderen steht: Wanne oder Dusche, WC, Lavabo.
  const setze = (art: Einbau['art'], masse: [number, number][], fest: boolean) => {
    for (const [b, d] of masse) for (const [ex, ey] of [[1, 1], [1, 0], [0, 1], [0, 0]]) {
      const q: Rechteck = { x0: ex ? t.x1 - b - 0.05 : t.x0 + 0.05, x1: ex ? t.x1 - 0.05 : t.x0 + 0.05 + b, y0: ey ? t.y1 - d - 0.05 : t.y0 + 0.05, y1: ey ? t.y1 - 0.05 : t.y0 + 0.05 + d };
      if (q.x0 < t.x0 || q.y0 < t.y0 || sw.some(s => schneidet(s, q)) || aus.some(a => schneidet(a.r, q)) || (fest && !durchgehend([t], sw, [...aus.filter(a => a.fest).map(a => a.r), q], 0.7))) continue;
      aus.push({ art, r: q, fest }); return;
    }
  };
  if (r.art === 'bad') setze('wanne', [[1.7, 0.75], [0.75, 1.7]], true);
  else if (r.name !== 'WC') setze('dusche', [[0.9, 0.9]], false);
  setze('wc', [[0.4, 0.6], [0.6, 0.4]], true);
  setze('lavabo', [[0.6, 0.45], [0.45, 0.6], [0.4, 0.3], [0.3, 0.4]], true);
  return aus;
}
/** Möbel aller Räume einer Wohnung, je Raum in der Reihenfolge von `w.raeume`. */
export function wohnungMoebel(w: Wohnung): Moeblierung[] {
  const zimmer = w.raeume.filter(r => r.art === 'zimmer');
  const haupt = zimmer.length ? zimmer.reduce((a, r) => (r.m2 > a.m2 ? r : a)) : null;
  return w.raeume.map(r => moeblieren(r, r === haupt, w.nr));
}

/** Befunde der Möblierung über das ganze Projekt: ein Befund je Raum, der nicht passt. */
export function moebelBefunde(wohnungen: Wohnung[]): Befund[] {
  return wohnungen.flatMap(w => wohnungMoebel(w).map(m => m.befund).filter((b): b is Befund => !!b));
}

/** Ein Befund für das Projekt: eingehalten, wenn jedes Bett und jeder Esstisch mit Umgang passt. */
export function moebelBefund(wohnungen: Wohnung[]): Befund {
  const b = moebelBefunde(wohnungen);
  return {
    regel: 'Möblierung: Bett und Esstisch mit Umgang', hart: false, ok: !b.length,
    ist: b.length ? `${b.length} ${b.length === 1 ? 'Raum' : 'Räume'} zu eng, z. B. ${b[0].wo}: ${b[0].ist} für ${b[0].regel}` : 'jedes Zimmer und jedes Wohnen möbliert',
    soll: `Doppelbett ${BETT_DOPPEL.b.toFixed(2)} × ${BETT_DOPPEL.l.toFixed(2)} m im grössten Zimmer, ${UMGANG.toFixed(2)} m Umgang`, quelle: MOEBEL_QUELLE,
    wo: b.map(x => x.wo).filter((x, i, a) => a.indexOf(x) === i).join(', ') || undefined,
  };
}
