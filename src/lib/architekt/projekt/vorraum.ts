/**
 * Was eine Wohnung ab 3.5 Zimmern zwischen Wohnungstür und Wohnen braucht: ein Entrée (Abnahme 24. Dezember: «die
 * Wohnungstür führt direkt ins Wohnen»), und ab 4.5 Zimmern ein separates WC (Programm Unteraffoltern III). Beide werden
 * aus dem Wohnen geschnitten, wo das Muster keinen Korridor hat; bei 1.5 und 2.5 Zimmern öffnet die Tür ins Wohnen.
 *
 * Gesucht wird die Lage, die am wenigsten Hauptnutzfläche kostet und keinen Rest übriglässt, durch den niemand kommt.
 */
import { abziehen } from './aussenplatz';
import type { Hoch } from './dachgeschoss';
import { MASSE } from './katalog';
import { drin, gangNetz, gemerkt, offeneKanten, raumText, schwellen } from './kueche';
import { raum, rechteckM2 } from './raum';
import { Raster, schneidet, tuerRechteck } from './raster';
import type { Quelle, Raum, Rechteck, Tuer } from './typen';

const WL = MASSE.wandLeicht;
export const ENTREE = { breite: 1.3, tiefe: 1.25, m2: 4.5 } as const;
export const ENTREE_QUELLE: Quelle = { art: 'Annahme', text: 'Annahme: ab 3.5 Zimmern führt die Wohnungstür in ein Entrée oder einen Korridor, mindestens 1.20 m breit, nicht ins Wohnen (Praxis, nicht gelesen)' };

/** Fläche, auf der niemand mit 0.90 m Breite steht: Reste neben einem Einschnitt. */
const TOT = new WeakMap<Rechteck[], number>();
/** Dieselbe Liste wird für jede Lage eines Einschnitts wieder gefragt: gerechnet wird sie einmal. */
export function tot(teile: Rechteck[]): number {
  let n = TOT.get(teile);
  if (n === undefined) TOT.set(teile, (n = totRechnen(teile)));
  return n;
}
function totRechnen(teile: Rechteck[]): number {
  if (!teile.length) return Infinity;
  const R = new Raster(Math.min(...teile.map(t => t.x0)), Math.min(...teile.map(t => t.y0)), Math.max(...teile.map(t => t.x1)), Math.max(...teile.map(t => t.y1)), 0.1);
  for (const t of teile) R.fuellen(t, 1);
  // Belegt ist ein Feld, über dem irgendeine Lage des Quadrats steht: jede Lage reicht n Felder nach rechts und nach oben.
  const { n, ok } = R.platz(1.0, 1, false), { nx, ny } = R, hoch = new Uint8Array(nx);
  let s = 0;
  for (let j = 0, k = 0; j < ny; j++) for (let i = 0, quer = 0; i < nx; i++, k++) {
    quer = ok[k] ? n : quer && quer - 1;
    hoch[i] = quer ? n : hoch[i] && hoch[i] - 1;
    if (R.frei[k] && !hoch[i]) s++;
  }
  return s * 0.01;
}

/** Der Einschnitt für den Raum `q`: er selbst und die leichte Wand, wo er ans Wohnen grenzt. */
function mitWand(q: Rechteck, teile: Rechteck[]): Rechteck {
  const an = (r: Rechteck) => drin(r, teile) > 0.02;
  return { x0: an({ ...q, x0: q.x0 - 0.05, x1: q.x0 }) ? q.x0 - WL : q.x0, x1: an({ ...q, x0: q.x1, x1: q.x1 + 0.05 }) ? q.x1 + WL : q.x1, y0: an({ ...q, y0: q.y0 - 0.05, y1: q.y0 }) ? q.y0 - WL : q.y0, y1: an({ ...q, y0: q.y1, y1: q.y1 + 0.05 }) ? q.y1 + WL : q.y1 };
}

export interface Kandidat { q: Rechteck; weg: Rechteck; tuer: Tuer; kosten: number; /** Was vom Wohnen bleibt. */ rest: Rechteck[] }

/** Türen vom Raum `q` ins Wohnen: an jeder Seite, die ans Wohnen grenzt, an beiden Enden und in der Mitte. */
function tuerenVon(q: Rechteck, weg: Rechteck, breite: number): Tuer[] {
  const aus: Tuer[] = [], R = breite / 2 + 0.1;
  const quer = (y0: number, y1: number, auf: 1 | -1) => { for (const x of [(q.x0 + q.x1) / 2, q.x0 + R, q.x1 - R]) if (q.x1 - q.x0 >= breite + 0.15) aus.push({ achse: 'x', bei: r3(x), wand: [y0, y1], breite, auf }); };
  const laengs = (x0: number, x1: number, auf: 1 | -1) => { for (const y of [(q.y0 + q.y1) / 2, q.y0 + R, q.y1 - R]) if (q.y1 - q.y0 >= breite + 0.15) aus.push({ achse: 'y', bei: r3(y), wand: [x0, x1], breite, auf }); };
  if (weg.x0 < q.x0) laengs(weg.x0, q.x0, -1);
  if (weg.x1 > q.x1) laengs(q.x1, weg.x1, 1);
  if (weg.y0 < q.y0) quer(weg.y0, q.y0, -1);
  if (weg.y1 > q.y1) quer(q.y1, weg.y1, 1);
  return aus;
}
const r3 = (x: number) => Math.round(x * 1000) / 1000;

/** Die Türen, die ans Wohnen `teile` stossen, mit ihrer Schwelle. */
const GEMERKT = new Map<string, { k: Kandidat; v: Tuer | null } | null>();

const anWohnen = (tueren: Tuer[], teile: Rechteck[]) => tueren.filter(t => { const q = tuerRechteck(t), a = t.achse === 'x' ? { ...q, y0: q.y0 - 0.1, y1: q.y1 + 0.1 } : { ...q, x0: q.x0 - 0.1, x1: q.x1 + 0.1 }; return drin(a, teile) > 0.05 * t.breite; });

/** Schneidet `q` aus dem Wohnen: die Lage gilt nur, wenn danach jede andere Tür und jedes Glas erreichbar bleibt. */
/** Ob die Teile ein Raum sind: von jedem zu jedem über Kanten von mindestens 0.60 m (Winterthur: ein Zimmer trennte ein Attikawohnen in zwei). */
function zusammen(teile: Rechteck[]): boolean {
  const da = new Set([0]), offen = [0];
  while (offen.length) {
    const a = teile[offen.pop()!];
    teile.forEach((b, i) => {
      if (da.has(i)) return;
      const x = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), y = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
      if ((x > -0.01 && y >= 0.6) || (y > -0.01 && x >= 0.6)) { da.add(i); offen.push(i); }
    });
  }
  return da.size === teile.length;
}
export function schneiden(wek: Raum, tueren: Tuer[], q: Rechteck, tuerBreite: number, min: number, eigene: (t: Tuer) => boolean, offen: Raum[], zaehlt = 0, grenze = Infinity, hoch?: Hoch): Kandidat | null {
  if (drin(q, wek.teile) < rechteckM2(q) - 0.01) return null;
  const weg = mitWand(q, wek.teile);
  const teile = wek.teile.flatMap(t => abziehen(t, weg)).filter(t => rechteckM2(t) > 1e-4);
  const m2 = teile.reduce((s, t) => s + rechteckM2(t), 0);
  if (m2 + zaehlt * rechteckM2(q) < min) return null;
  if (!zusammen(teile)) return null;
  // Schon die Fläche allein kostet so viel wie die beste Lage bisher: der Rest käme nur dazu.
  if (wek.m2 - m2 >= grenze) return null;
  // Eine Tür geht ganz in den neuen Raum oder gar nicht.
  const bleiben: Tuer[] = [];
  for (const t of anWohnen(tueren, wek.teile)) {
    const d = tuerRechteck(t), nah = t.achse === 'x' ? { ...d, y0: d.y0 - 0.05, y1: d.y1 + 0.05 } : { ...d, x0: d.x0 - 0.05, x1: d.x1 + 0.05 };
    if (!schneidet(nah, weg)) { bleiben.push(t); continue; }
    const ganz = t.achse === 'x' ? d.x0 >= q.x0 - 0.01 && d.x1 <= q.x1 + 0.01 && (Math.abs(d.y1 - q.y0) < 0.02 || Math.abs(d.y0 - q.y1) < 0.02) : d.y0 >= q.y0 - 0.01 && d.y1 <= q.y1 + 0.01 && (Math.abs(d.x1 - q.x0) < 0.02 || Math.abs(d.x0 - q.x1) < 0.02);
    if (!ganz || !eigene(t)) return null;
  }
  const r: Raum = { ...wek, teile, fenster: [] };
  // Auch der offene Übergang zum Korridor muss offen bleiben.
  bleiben.push(...offeneKanten(r, offen));
  const netz = gangNetz(teile, schwellen(r, bleiben, 0.6), 0.8);
  if (!netz) return null;
  const best = tuerenVon(q, weg, tuerBreite).map(t => ({ t })).find(x => {
    // Vor der neuen Tür liegt das Wohnen, und von ihr kommt man zu jeder anderen Tür.
    if (hoch && !hoch.hoch(tuerRechteck(x.t))) return false;
    const d = tuerRechteck(x.t), vor = x.t.achse === 'x' ? (x.t.auf > 0 ? { ...d, y0: d.y1, y1: d.y1 + 0.9 } : { ...d, y1: d.y0, y0: d.y0 - 0.9 }) : x.t.auf > 0 ? { ...d, x0: d.x1, x1: d.x1 + 0.9 } : { ...d, x1: d.x0, x0: d.x0 - 0.9 };
    return drin(vor, teile) > 0.98 * rechteckM2(vor) && netz(schwellen(r, [x.t], 0.6));
  });
  if (!best) return null;
  return { q, weg, tuer: best.t, rest: teile, kosten: wek.m2 - m2 + 6 * Math.max(0, tot(teile) - tot(wek.teile)) };
}

const anFassade = (q: Rechteck, band: Rechteck) => q.x0 < band.x0 + 0.05 || q.x1 > band.x1 - 0.05 || q.y0 < band.y0 + 0.05 || q.y1 > band.y1 - 0.05;

export const anwenden = (wek: Raum, k: Kandidat) => {
  wek.teile = wek.teile.flatMap(t => abziehen(t, k.weg)).filter(t => rechteckM2(t) > 1e-4);
  wek.m2 = wek.teile.reduce((s, t) => s + rechteckM2(t), 0);
  wek.umriss = [];
  if (wek.kuecheZone && schneidet(wek.kuecheZone, k.weg)) delete wek.kuecheZone;
};

/**
 * Setzt ein Entrée hinter die Wohnungstür, wo sie ins Wohnen führt. Gibt false, wenn keines Platz hat. Seine Fläche zählt zum
 * kleinsten Wohnen mit: vorher war es dessen Eingangsecke, und auf 32 m² (WEK_MIN) kam es mit ihr.
 */
export function entreeSetzen(raeume: Raum[], tueren: Tuer[], eingang: Tuer, minWohnen: number, band: Rechteck, hoch?: Hoch): boolean {
  const wek = raeume.find(r => r.art === 'wohnen');
  if (!wek || !anWohnen([eingang], wek.teile).length) return true;
  const e = tuerRechteck(eingang), y = (e.y0 + e.y1) / 2;
  // Auf welcher Seite der Tür die Wohnung liegt.
  const rechts = drin({ x0: e.x1, x1: e.x1 + 0.1, y0: e.y0, y1: e.y1 }, wek.teile) > 0.02, x0 = rechts ? e.x1 : e.x0;
  const spalte = wek.teile.filter(t => (rechts ? t.x0 <= x0 + 0.01 && t.x1 > x0 + 0.1 : t.x1 >= x0 - 0.01 && t.x0 < x0 - 0.1));
  const unten = Math.min(...spalte.filter(t => t.y0 <= y).map(t => t.y0)), oben = Math.max(...spalte.filter(t => t.y1 >= y).map(t => t.y1));
  // Liegt der Korridor gleich dahinter, offen zum Wohnen (Nebenraumschicht an der Strasse): er reicht bis zur Wohnungstür. Ein
  // Entrée mit Wänden schnitte dort Küche und Wohnen auseinander.
  const gang = raeume.find(r => r.art === 'korridor' && r.teile.length === 1), k = gang?.teile[0];
  if (gang && k && offeneKanten(wek, raeume).some(o => o.achse === 'y' && Math.abs(o.wand[0] - (rechts ? k.x0 : k.x1)) < 0.02)) {
    const b = rechts ? k.x0 - x0 : x0 - k.x1, q: Rechteck = { x0: rechts ? x0 : k.x1, x1: rechts ? k.x0 : x0, y0: Math.min(k.y0, e.y0 - 0.1), y1: Math.max(k.y1, e.y1 + 0.1) };
    if (b >= 1.2 - 1e-6 && b <= 2.2 && drin(q, wek.teile) > rechteckM2(q) - 0.01) {
      const teile = wek.teile.flatMap(t => abziehen(t, q)).filter(t => rechteckM2(t) > 1e-4), m2 = teile.reduce((s, t) => s + rechteckM2(t), 0);
      if (m2 + rechteckM2(q) >= minWohnen) {
        wek.teile = teile; wek.m2 = m2; wek.umriss = [];
        gang.teile = [k, q]; gang.m2 += rechteckM2(q); gang.umriss = [];
        return true;
      }
    }
  }
  const fertig = gemerkt(GEMERKT, `e${hoch?.key ?? ''}|${minWohnen}|${raumText(wek, tueren)}|${JSON.stringify([band, raeume.filter(r => r.art === 'korridor').map(r => r.teile)])}`, () => { const k = entreeSuchen(); return k ? { k, v: null } : null; });
  if (!fertig) return false;
  anwenden(wek, fertig.k);
  raeume.push(raum('korridor', 'Entrée', [fertig.k.q], 'VF'));
  tueren.push(fertig.k.tuer);
  return true;
  function entreeSuchen(): Kandidat | null {
  let best: Kandidat | null = null;
  for (const b of [1.3, 1.5, 1.8, 2.2, 2.6]) {
    const ys0 = [unten, e.y0 - 0.1, e.y0 - 0.35], ys1 = [oben, e.y1 + 0.1, e.y1 + 0.35];
    for (const a of ys0) for (const z of ys1) {
      if (a < unten - 1e-6 || z > oben + 1e-6 || a > e.y0 - 0.02 || z < e.y1 + 0.02 || z - a < ENTREE.tiefe - 0.06 || (z - a) * b > ENTREE.m2 + 1.5) continue;
      // Kein Streifen unter 1.00 m neben dem Entrée.
      if ((a - unten > 0.01 && a - unten < 1.0) || (oben - z > 0.01 && oben - z < 1.0 + WL)) continue;
      const k = schneiden(wek, tueren, rechts ? { x0, x1: x0 + b, y0: a, y1: z } : { x0: x0 - b, x1: x0, y0: a, y1: z }, MASSE.tuerZimmer, minWohnen, () => true, raeume.filter(x => x.art === 'korridor'), 1, best?.kosten, hoch);
      if (k && anFassade(k.q, band)) k.kosten += 3;
      if (k && (!best || k.kosten < best.kosten - 1e-9)) best = k;
    }
  }
  return best;
  }
}

/** Ab 4.5 Zimmern ein WC, wo keines ist: aus dem Wohnen geschnitten, in einer Ecke nahe an Bad oder Treppenhaus. */
export function wcSetzen(raeume: Raum[], tueren: Tuer[], minWohnen: number, band: Rechteck, hoch?: Hoch): boolean {
  if (raeume.some(r => r.art === 'dusche')) return true;
  const wek = raeume.find(r => r.art === 'wohnen'), bad = raeume.find(r => r.art === 'bad');
  if (!wek || !bad) return false;
  const b0 = bad.teile[0], ent = raeume.filter(r => r.art === 'korridor').flatMap(r => r.teile);
  const fertig = gemerkt(GEMERKT, `w${hoch?.key ?? ''}|${minWohnen}|${raumText(wek, tueren)}|${JSON.stringify([band, b0, ent, raeume.filter(r => r.art === 'loggia').map(r => r.teile)])}`, () => { const k = wcSuchen(wek); return k ? { k, v: vomEntree(k, ent, hoch) } : null; });
  if (!fertig) return false;
  anwenden(wek, fertig.k);
  raeume.push(raum('dusche', 'WC', [fertig.k.q], 'NNF'));
  // Grenzt das Entrée oder der Korridor daran, geht die Tür dorthin statt ins Wohnen.
  tueren.push(fertig.v ?? fertig.k.tuer);
  return true;
  function wcSuchen(wek: Raum): Kandidat | null {
  let best: Kandidat | null = null;
  for (const [w, d] of [[1.2, 1.7], [1.7, 1.2], [1.2, 1.5], [1.5, 1.2]]) for (const t of wek.teile) for (const x of [t.x0, t.x1 - w]) for (const y of [t.y0, t.y1 - d]) {
    const q: Rechteck = { x0: x, x1: x + w, y0: y, y1: y + d };
    // Nicht an die Fassade und nicht vor das Glas einer Loggia: dort sind die Fenster des Wohnens.
    if (anFassade(q, band) || raeume.some(r => r.art === 'loggia' && r.teile.some(l => schneidet(l, q, 1.0)))) continue;
    const nah = Math.hypot(Math.max(0, b0.x0 - q.x1, q.x0 - b0.x1), Math.max(0, b0.y0 - q.y1, q.y0 - b0.y1));
    const k = schneiden(wek, tueren, q, 0.7, minWohnen, () => false, raeume.filter(x => x.art === 'korridor'), 0, best ? best.kosten - 0.6 * nah : undefined, hoch);
    if (!k) continue;
    k.kosten += 0.6 * nah;
    if (!best || k.kosten < best.kosten - 1e-9) best = k;
  }
  return best;
  }
}
function vomEntree(k: Kandidat, ent: Rechteck[], hoch?: Hoch): Tuer | null {
  const t = vomEntreeSuchen(k, ent);
  return t && hoch && !hoch.hoch(tuerRechteck(t)) ? null : t;
}
function vomEntreeSuchen(k: Kandidat, ent: Rechteck[]): Tuer | null {
  const { q } = k, B = 0.7;
  for (const e of ent) {
    const x0 = Math.max(q.x0, e.x0), x1 = Math.min(q.x1, e.x1), y0 = Math.max(q.y0, e.y0), y1 = Math.min(q.y1, e.y1);
    if (y1 - y0 >= B + 0.2 && Math.abs(q.x0 - e.x1 - WL) < 0.03) return { achse: 'y', bei: r3((y0 + y1) / 2), wand: [e.x1, q.x0], breite: B, auf: 1 };
    if (y1 - y0 >= B + 0.2 && Math.abs(e.x0 - q.x1 - WL) < 0.03) return { achse: 'y', bei: r3((y0 + y1) / 2), wand: [q.x1, e.x0], breite: B, auf: -1 };
    if (x1 - x0 >= B + 0.2 && Math.abs(q.y0 - e.y1 - WL) < 0.03) return { achse: 'x', bei: r3((x0 + x1) / 2), wand: [e.y1, q.y0], breite: B, auf: 1 };
    if (x1 - x0 >= B + 0.2 && Math.abs(e.y0 - q.y1 - WL) < 0.03) return { achse: 'x', bei: r3((x0 + x1) / 2), wand: [q.y1, e.y0], breite: B, auf: -1 };
  }
  return null;
}
