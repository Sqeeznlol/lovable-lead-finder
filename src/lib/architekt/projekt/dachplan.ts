/**
 * Wohnungen im obersten Geschoss, unter dem Schrägdach oder im Attika (Abnahme 24. Dezember: an der Neubrunnenstrasse
 * standen 254 von 340 m² Dachgeschoss als «nicht geplant» da, in Maur 59 m², in Lachen vier Felder des Attikas).
 *
 * Die Muster der Regelgeschosse (raeume.ts) stellen die Zimmer an die Rückseite hinter das Treppenhaus. Im Dach liegt
 * dort die Schräge und im Attika die Terrasse: das Geschoss beginnt erst auf der Höhe des Vorplatzes, und kein Muster
 * passte. Hier wird darum gesucht statt gesetzt:
 *
 *   1. Das ganze Feld einer Wohnung ist zuerst Wohnen: ihr Streifen und, wo er ihr gehört, der Bereich vor dem Treppenhaus.
 *   2. Daraus werden Zimmer geschnitten (an der Traufe, übereinander am Giebel, vor dem Treppenhaus), dann Bad, ab 4.5
 *      Zimmern WC, und ein Reduit, wo es Platz hat, jedes mit Wand und Tür.
 *   3. Es bleibt nur, was von der Wohnungstür aus überall erreichbar ist (kueche.ts, `durchgehend`).
 *   4. Geordnet nach Hauptnutzfläche und Zimmern, mit Abzug für tote Ecken, zu grosse oder zu kleine Zimmer (Annahmen,
 *      `WERT`). Küche, Fenster, Aussenraum und die Regeln prüft index.ts an den besten.
 *
 * Gerechnet wird in u (vom Treppenhaus weg) und y (quer zum Haus); in x erst am Schluss.
 */
import type { Hoch } from './dachgeschoss';
import { MASSE, WEK_MIN } from './katalog';
import { drin, durchgehend, gemerkt, schwellen } from './kueche';
import { abziehen } from './aussenplatz';
import { schneidet, tuerRechteck } from './raster';
import { raum, rechteckM2 } from './raum';
import type { Flaechenart, Raum, RaumArt, Rechteck, Seite, Tuer } from './typen';
import type { Lage, Streifen, WohnungsPlan } from './raeume';
import { tot } from './vorraum';

const { wandLeicht: WL, wandTragend: WT } = MASSE;
/** Was eine Lage wert ist, in m² Hauptnutzfläche (Annahmen): ein Zimmer mehr, Front zur Sonne für den Aussenraum, Bad an der Steigzone. */
export const WERT = { zimmer: 9, front: 14, steigzone: 3, reduit: 3, wohnenAb: 50, zimmerBis: 17 } as const;
const VORRANG = 1000, ZIMMER_MAX = 4.6, BAD: [number, number][] = [[2.5, 1.8], [1.8, 2.5]];

interface Stueck { art: RaumArt; name: string; fa: Flaechenart; q: Rechteck }
const R = (x0: number, y0: number, x1: number, y1: number): Rechteck => ({ x0, y0, x1, y1 });
const klemme = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const zimmer = (q: Rechteck): Stueck => ({ art: 'zimmer', name: 'Zimmer', fa: 'HNF', q });

/** Was die Wohnung an einer Seite der Fassade zeigt: für die Front zur Sonne. */
export interface DachLage extends Lage {
  /** Güte einer Seite (0 bis 1, Sonne und Ruhe), null: dort liegt keine offene Fassade. */
  gut: (s: Seite) => number | null;
  /** Lichte Höhe unter der Schräge; ohne: eine ebene Decke. */
  hoch?: Hoch;
  /** Im tiefen Haus liegt hinter `ya` oder `yb` eine andere Wohnung (tiefhaus.ts): dort hat kein Zimmer ein Fenster. */
  zu?: 'ya' | 'yb';
  /** Die andere Stirn ist angebaut: der Aussenraum hat nur im Giebel neben dem Treppenhaus Platz, Pläne mit Wohnen dort zuerst (nur bei einer Form). */
  amKern?: boolean;
}

/** Die besten Grundrisse eines Streifens, der beste zuerst; leer, wenn keine Wohnung Platz hat. */
export function dachPlaene(st: Streifen, lage: DachLage, zimmerMax: number, anzahl = 10): WohnungsPlan[] {
  const f = (n: number) => n.toFixed(3);
  const key = JSON.stringify([f(st.B), f(st.vorKern), !!st.ecke, f(lage.ya), f(lage.yb), lage.vorplatz.map(f), f(lage.kernVorn), zimmerMax, anzahl, lage.zu, lage.hoch?.key, lage.hoch && !/g,g$/.test(lage.hoch.key) ? [f(st.xE), st.s] : 0]);
  // Gemerkt wird die Suche ohne den Ort: gleiche Häuser stehen verschieden zur Sonne, nur die Reihenfolge ändert sich.
  const gutS = (s: Seite) => lage.gut(s) ?? 0;
  const mitOrt = (p: Fund) => p.wert + WERT.front * Math.max(p.front.vorn ? gutS('vorn') : 0, p.front.hinten ? gutS('hinten') : 0, st.ecke && p.front.stirn ? gutS(st.s === 1 ? 'ende' : 'anfang') : 0) + (lage.amKern && p.front.kern ? VORRANG : 0);
  const plaene = gemerkt(GEMERKT, key, () => suchen(st, lage, zimmerMax, anzahl)).map(p => ({ p, w: mitOrt(p) })).sort((a, b) => b.w - a.w).slice(0, anzahl).map(x => x.p);
  // Von u nach x, jedes Mal neu: der Aufrufer schneidet Loggia und Entrée in die Räume.
  const X = (u: number) => st.xE + st.s * u, r3 = (n: number) => Math.round(n * 1000) / 1000;
  const rx = (q: Rechteck): Rechteck => ({ x0: Math.min(X(q.x0), X(q.x1)), x1: Math.max(X(q.x0), X(q.x1)), y0: q.y0, y1: q.y1 });
  return plaene.map(p => ({
    raeume: p.raeume.map(r => raum(r.art, r.name, r.teile.map(rx), r.flaechenart)),
    tueren: p.tueren.map(t => (t.achse === 'x' ? { ...t, bei: r3(X(t.bei)) } : { ...t, wand: [r3(Math.min(X(t.wand[0]), X(t.wand[1]))), r3(Math.max(X(t.wand[0]), X(t.wand[1])))] as [number, number], auf: (t.auf * st.s) as 1 | -1 })),
    zimmer: p.zimmer, muster: 'dach', eingang: [X(-WT / 2), p.eingangY], hinweise: [],
  }));
}
/** `front`: an welcher Fassade das Wohnen mindestens 2.60 m Platz für einen Aussenraum hat. */
interface Fund { raeume: Raum[]; tueren: Tuer[]; zimmer: number; eingangY: number; wert: number; front: { vorn: boolean; hinten: boolean; stirn: boolean; kern: boolean } }
const GEMERKT = new Map<string, Fund[]>();

function suchen(st: Streifen, lage: DachLage, zimmerMax: number, anzahl: number): Fund[] {
  const { B, vorKern: vk } = st, { ya, yb, vorplatz, kernVorn } = lage, D = yb - ya;
  const ea = Math.max(ya, vorplatz[0]) + 0.1, eb = Math.min(yb, vorplatz[1]) - 0.1;
  if (eb - ea < MASSE.tuer || B < 1.3 || D < 3.4) return [];
  // Eine Tür in u und y: hoch genug unter der Schräge?
  const frei2 = (t: Tuer) => { if (!lage.hoch) return true; const q = tuerRechteck(t), a = st.xE + st.s * q.x0, b = st.xE + st.s * q.x1; return lage.hoch.hoch({ ...q, x0: Math.min(a, b), x1: Math.max(a, b) }); };
  const eingangY = (ea + eb) / 2, vkY0 = Math.max(ya, kernVorn + WT), vkT = yb - vkY0, mitVk = vk > 0.5 && vkT > 0.8;
  const X0 = -WT - vk, feld: Rechteck[] = [R(0, ya, B, yb), ...(mitVk ? [R(X0, vkY0, -WT, yb), R(-WT, vkY0, 0, yb)] : [])];
  const innenMass = (x0: number, y0: number, x1: number, y1: number) => y1 <= yb + 1e-6 && ((x0 >= -1e-6 && x1 <= B + 1e-6 && y0 >= ya - 1e-6) || (mitVk && x0 >= X0 - 1e-6 && x1 <= -WT + 1e-6 && y0 >= vkY0 - 1e-6));
  const innen = (q: Rechteck) => innenMass(q.x0, q.y0, q.x1, q.y1);
  // Vor der Wohnungstür bleibt eine Fläche frei, 1.20 m tief.
  const vorTuer = R(0, eingangY - 0.5, 1.2, eingangY + 0.5);
  /** Der Raum mit seinen Wänden; an der Wand zwischen Streifen und Vorfeld des Treppenhauses ist sie tragend. */
  const mitWand = (q: Rechteck): Rechteck => ({ x0: Math.abs(q.x0) < 0.01 ? -WT : q.x0 - WL, x1: Math.abs(q.x1 + WT) < 0.01 ? 0 : q.x1 + WL, y0: q.y0 - WL, y1: q.y1 + WL });
  const frei = (q: Rechteck, andere: Rechteck[]) => innen(q) && !schneidet(q, vorTuer) && !andere.some(a => schneidet(mitWand(a), q));

  // ---- Zimmer im Streifen: an einer Traufe nebeneinander oder zwei übereinander am Giebel.
  const imStreifen: Rechteck[][] = [[]];
  for (const vorn of [true, false]) if (lage.zu !== (vorn ? 'yb' : 'ya')) for (let k = 1; k <= Math.min(3, zimmerMax); k++) for (const uMin of [0, 1.2 + WL]) {
    const a = B - uMin, voll = (a - (k - 1) * WL) / k;
    const lagen: [number, number][] = voll >= 3 - 1e-6 && voll <= ZIMMER_MAX + 1e-6 ? [[uMin, voll]] : [];
    for (const rest of [1.6, 2.2, 3.0, 3.8]) { const w = Math.min(4.2, (a - rest - k * WL) / k); if (w >= 3 - 1e-6) lagen.push([uMin, w], [B - k * w - (k - 1) * WL, w]); }
    for (const [u, w] of lagen) for (const t of new Set([klemme(15.5 / w, 3, 4.6), klemme(13 / w, 3, 4.2), D - 1.8 - WL]) ) if (t >= 3 - 1e-6 && t <= 4.7 && t <= D) {
      imStreifen.push(Array.from({ length: k }, (_, i) => R(u + i * (w + WL), vorn ? yb - t : ya, u + i * (w + WL) + w, vorn ? yb : ya + t)));
    }
  }
  const h2 = (D - WL) / 2;
  if (st.ecke && !lage.zu && zimmerMax >= 2 && h2 >= 3 - 1e-6) for (const w of new Set([klemme(15.5 / h2, 3, ZIMMER_MAX), klemme(13 / h2, 3, ZIMMER_MAX)])) if (B - w >= 3) imStreifen.push([R(B - w, ya, B, ya + h2), R(B - w, ya + h2 + WL, B, yb)]);
  if (st.ecke && D <= 5.5) for (const w of [3.0, 3.6, 4.2]) if (B - w - WL >= 1.3) imStreifen.push([R(B - w, ya, B, yb)]);

  // ---- Zimmer vor dem Treppenhaus, daneben ein Reduit, wo es zu breit wäre.
  const imVorfeld: { z: Rechteck[]; neben: Rechteck[] }[] = [{ z: [], neben: [] }];
  if (mitVk && lage.zu !== 'yb' && zimmerMax >= 1 && vk >= MASSE.zimmerBreiteMin && vkT >= 3 - 1e-6) for (const w of [vk, vk - 1.4 - WL]) if (w >= 3 - 1e-6) {
    for (const t of new Set([vkT, klemme(15.5 / w, 3, 4.4), klemme(13 / w, 3, 4.2)])) if (t <= vkT + 1e-6 && w * t <= 18 && (t > vkT - 0.01 || vkT - t - WL >= 1.2)) {
      imVorfeld.push({ z: [R(X0, yb - t, X0 + w, yb)], neben: w < vk ? [R(X0 + w + WL, yb - t, -WT, yb)] : [] });
    }
  }

  const kand: { teile: Stueck[]; gang: Rechteck[]; wert: number; zahl: number }[] = [];
  for (const zs of imStreifen) for (const v of imVorfeld) {
    const alleZ = [...zs, ...v.z], zahl = alleZ.length;
    if (zahl > zimmerMax || zs.some(z => schneidet(z, vorTuer))) continue;
    const basis = [...alleZ, ...v.neben], m2 = alleZ.map(rechteckM2);
    if (m2.some(m => m < 10)) continue;
    // Das Bad: 2.50 × 1.80 m an jeder Kante, an der es passt.
    const us = [0, 1.2 + WL, B, -WT, X0, ...zs.flatMap(z => [z.x0, z.x1, z.x0 - WL, z.x1 + WL])], ys = [ya, yb, vkY0, ...basis.flatMap(z => [z.y0 - WL, z.y1 + WL, z.y0, z.y1])];
    const gesehen = new Set<number>(), basisWand = basis.map(mitWand);
    for (const [b, t] of mitVk && vk < 2.7 ? [...BAD, [vk, 1.8] as [number, number]] : BAD) for (const u of us) for (let links = 0; links < 2; links++) for (const y of ys) for (let unten = 0; unten < 2; unten++) {
      const u0 = links ? u - b : u, y0 = unten ? y - t : y;
      // Die meisten Lagen ragen aus dem Streifen: das steht fest, bevor etwas angelegt ist.
      if (!innenMass(u0, y0, u0 + b, y0 + t)) continue;
      const bad = R(u0, y0, u0 + b, y0 + t), k = (Math.round(u0 * 100) * 1e5 + Math.round(y0 * 100)) * 10 + Math.round(b * 2);
      if (gesehen.has(k) || schneidet(bad, vorTuer) || basisWand.some(a => schneidet(a, bad))) continue;
      // Neben dem Bad bleibt keine Ritze: es steht an der Wand oder lässt 0.90 m frei.
      if ([bad.x0 >= -0.01 ? bad.x0 : bad.x0 - X0, bad.x1 > 0 ? B - bad.x1 : -WT - bad.x1, yb - bad.y1, bad.y0 - (bad.x0 >= -0.01 ? ya : vkY0)].some(l => l > 0.01 && l < 0.9 + WL)) continue;
      if (basis.some(z => { const dx = Math.max(z.x0 - bad.x1, bad.x0 - z.x1), dy = Math.max(z.y0 - bad.y1, bad.y0 - z.y1); return (dy < -0.05 && dx > WT + 0.01 && dx < 0.9 + 2 * WL) || (dy < -0.05 && dx > WL + 0.01 && dx < WT - 0.01) || (dx < -0.05 && dy > WL + 0.01 && dy < 0.9 + 2 * WL); })) continue;
      gesehen.add(k);
      const stuecke: Stueck[] = [...alleZ.map(zimmer), ...v.neben.map(q => ({ art: 'reduit' as const, name: 'Reduit', fa: 'NNF' as const, q })), { art: 'bad', name: 'Bad', fa: 'NNF', q: bad }];
      const belegt = [...basis, bad];
      const daneben = (w: number): Rechteck | null => [R(bad.x1 + WL, bad.y0, bad.x1 + WL + w, bad.y1), R(bad.x0 - WL - w, bad.y0, bad.x0 - WL, bad.y1), R(bad.x0, bad.y1 + WL, bad.x1, bad.y1 + WL + w), R(bad.x0, bad.y0 - WL - w, bad.x1, bad.y0 - WL)].find(q => frei(q, belegt)) ?? null;
      let ok = true;
      if (zahl >= 3) { const wc = daneben(1.2); if (wc) { stuecke.push({ art: 'dusche', name: 'WC', fa: 'NNF', q: wc }); belegt.push(wc); } else ok = false; }
      if (!ok) continue;
      // Ein Gang vor dem Zimmer am Treppenhaus, wo dahinter Bad und Reduit liegen: er zählt als Verkehrsfläche.
      const gang: Rechteck[] = [];
      if (v.z.length && bad.x1 < 0 && bad.y0 < vkY0 + 0.01) {
        const g = R(X0, bad.y1 + WL, 0, v.z[0].y0 - WL);
        if (g.y1 - g.y0 < 1.2 - 1e-6) continue;
        gang.push(g);
        const r = bad.x0 > X0 + 1.4 + WL ? R(X0, bad.y0, bad.x0 - WL, bad.y1) : null;
        if (r && !belegt.some(a => schneidet(mitWand(a), r))) { stuecke.push({ art: 'reduit', name: 'Reduit', fa: 'NNF', q: r }); belegt.push(r); }
      }
      const rest = feld.reduce((s, q) => s + rechteckM2(q), 0) - belegt.reduce((s, q) => s + drin(mitWand(q), feld), 0) - gang.reduce((s, q) => s + rechteckM2(q), 0);
      const min = WEK_MIN[Math.min(5.5, zahl + 1.5)] ?? 36;
      if (rest < 0.87 * min) continue;
      const nah = bad.y0 < kernVorn + 0.6 && bad.y1 > kernVorn - 4 && Math.min(Math.abs(bad.x0), Math.abs(bad.x1 + WT)) < 0.6;
      const gr = Math.max(0, ...m2), kl = Math.min(...m2, gr);
      const wert = rest + m2.reduce((a, b2) => a + b2, 0) + WERT.zimmer * zahl + (nah ? WERT.steigzone : 0) + (stuecke.some(x => x.name === 'Reduit') ? WERT.reduit : 0)
        - 0.4 * Math.max(0, rest - WERT.wohnenAb) - m2.reduce((s, m) => s + Math.max(0, m - WERT.zimmerBis) + (m < 12 ? 3 : 0), 0) - (gr > 1.6 * kl ? 5 : 0) - 1.5 * Math.max(0, min - rest);
      kand.push({ teile: stuecke, gang, wert, zahl });
    }
  }
  kand.sort((a, b) => b.wert - a.wert);

  // ---- Von den besten an: Wohnen als Rest, Türen, Wege.
  const aus: Fund[] = [];
  // Von jeder Lage der Zimmer höchstens drei Lagen des Bads: sonst waren die besten vierzig fast derselbe Plan.
  const jeLage = new Map<string, number>();
  let versucht = 0;
  for (const k of kand) {
    if (aus.length >= anzahl * 2 || versucht > 400) break;
    const lageZ = k.teile.filter(x => x.art === 'zimmer').map(x => `${x.q.x0.toFixed(1)}${x.q.y0.toFixed(1)}`).join();
    if ((jeLage.get(lageZ) ?? 0) >= 3) continue;
    versucht++;
    let wohn = feld;
    for (const x of k.teile) { const w = mitWand(x.q); wohn = wohn.flatMap(q => abziehen(q, w)); }
    for (const g of k.gang) wohn = wohn.flatMap(q => abziehen(q, g));
    // Ein Rest ohne offenen Anschluss ist kein Wohnen, sondern Wand: höchstens eine Handbreite.
    const lose = wohn.filter(q => !wohn.some(o => o !== q && beruehrt(o, q) >= 0.6) && wohn.length > 1);
    if (lose.some(q => Math.min(q.x1 - q.x0, q.y1 - q.y0) > 0.3)) continue;
    wohn = wohn.filter(q => !lose.includes(q) && rechteckM2(q) > 1e-4);
    if (!wohn.length) continue;
    const wege = [...wohn, ...k.gang], tueren: Tuer[] = [];
    if (drin(vorTuer, wege) < 0.98 * rechteckM2(vorTuer)) continue;
    let ok = true;
    for (const x of k.teile) { const t = tuerFuer(x, wege, k.gang, tueren, frei2); if (!t) { ok = false; break; } tueren.push(t); }
    if (!ok) continue;
    tueren.push({ achse: 'y', bei: eingangY, wand: [-WT, 0], breite: MASSE.tuer, auf: 1 });
    if (!durchgehend(wege, schwellen({ ...raum('wohnen', '', wege, 'HNF') }, tueren, 0.6), [], 0.9)) continue;
    jeLage.set(lageZ, (jeLage.get(lageZ) ?? 0) + 1);
    const breit = (an: (q: Rechteck) => number, l: (q: Rechteck) => number) => wohn.some(q => Math.abs(an(q)) < 0.01 && l(q) >= 2.6);
    const front = { vorn: breit(q => q.y1 - yb, q => q.x1 - q.x0), hinten: breit(q => q.y0 - ya, q => q.x1 - q.x0), stirn: breit(q => q.x1 - B, q => q.y1 - q.y0), kern: mitVk && breit(q => q.x0 - X0, q => q.y1 - q.y0) };
    aus.push({ raeume: [...k.teile.map(x => raum(x.art, x.name, [x.q], x.fa)), ...k.gang.map(g => raum('korridor', 'Korridor', [g], 'VF')), raum('wohnen', 'Wohnen/Essen/Küche', wohn, 'HNF')], tueren, zimmer: k.zahl, eingangY, front, wert: k.wert - 2 * tot(wege) });
  }
  return aus;
}

/** Wie lang zwei Rechtecke offen aneinander stossen. */
function beruehrt(a: Rechteck, b: Rechteck): number {
  const x = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), y = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  return Math.abs(x) < 0.01 ? y : Math.abs(y) < 0.01 ? x : 0;
}

/** Eine Tür in den Raum: in einer Ecke, davor 0.90 m frei; lieber zum Gang als ins Wohnen. */
function tuerFuer(x: Stueck, wege: Rechteck[], gang: Rechteck[], da: Tuer[], hoch: (t: Tuer) => boolean): Tuer | null {
  const { q } = x, b = x.art === 'zimmer' || x.art === 'bad' ? MASSE.tuerZimmer : 0.7, h = b / 2 + 0.1, V = 0.9;
  const kand: { t: Tuer; vor: Rechteck; k: number }[] = [];
  const quer = (y: number, wand: [number, number], auf: 1 | -1, aussen: 1 | -1) => { for (const [i, bei] of [q.x0 + h, q.x1 - h, (q.x0 + q.x1) / 2].entries()) { const y0 = aussen > 0 ? wand[1] : wand[0] - V; kand.push({ t: { achse: 'x', bei, wand, breite: b, auf }, vor: R(bei - b / 2, y0, bei + b / 2, y0 + V), k: i === 2 ? 1 : 0 }); } };
  const laengs = (wand: [number, number], auf: 1 | -1, aussen: 1 | -1) => { for (const [i, bei] of [q.y0 + h, q.y1 - h, (q.y0 + q.y1) / 2].entries()) { const x0 = aussen > 0 ? wand[1] : wand[0] - V; kand.push({ t: { achse: 'y', bei, wand, breite: b, auf }, vor: R(x0, bei - b / 2, x0 + V, bei + b / 2), k: i === 2 ? 1 : 0 }); } };
  if (q.x1 - q.x0 >= 2 * h) { quer(q.y1, [q.y1, q.y1 + WL], -1, 1); quer(q.y0, [q.y0 - WL, q.y0], 1, -1); }
  if (q.y1 - q.y0 >= 2 * h) { laengs(Math.abs(q.x1 + WT) < 0.01 ? [-WT, 0] : [q.x1, q.x1 + WL], -1, 1); laengs(Math.abs(q.x0) < 0.01 ? [-WT, 0] : [q.x0 - WL, q.x0], 1, -1); }
  const gut = kand.filter(c => hoch(c.t) && drin(c.vor, wege) > 0.98 * rechteckM2(c.vor) && !da.some(d => schneidet(tuerRechteck(d), tuerRechteck(c.t), 0.1)));
  for (const c of gut) if (gang.length && drin(c.vor, gang) > 0.5 * rechteckM2(c.vor)) c.k -= 2;
  return gut.sort((p, r) => p.k - r.k)[0]?.t ?? null;
}
