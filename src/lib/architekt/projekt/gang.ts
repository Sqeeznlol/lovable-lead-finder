/**
 * Kommt man in einem Raum mit 0.80 m Breite überall hin, auch zwischen den Möbeln? Eine Regel für Planer, Möbel, Küche und
 * Prüfung (Abnahme 25. Dezember: «jeder Raum ist begehbar» fragte nur, ob irgendeine Ecke des Raums erreichbar ist. An der
 * Dietlikerstrasse 50 liess das Sofa zur Küche 0.2 m, in Bülach stand die Küchenzeile im einzigen Durchgang ins Wohnen).
 *
 * Dieselbe Rechnung wie für die Quartiererhaltungszonen (zeile-gang.ts im Zweig «stadt», Stand 90fbcd4): ein Kreis von 0.80 m
 * in Feldern von 5 cm, von der Tür zu jeder anderen Tür, vor jede Fenstertür zum Aussenraum, an den Anfang, die Mitte und das
 * Ende jeder Küchenzeile, und kein Stück des Raums ab 1 m² ist abgeschnitten. Dort sind die Räume Vielecke, hier Rechtecke:
 * `netzAusTeilen` legt das Netz, `begehen` läuft es. Beim Zusammenführen legt zeile-gang.ts sein Netz über die
 * Vielecke und nimmt `GANG`, `Netz`, `Ziel` und `begehen` von hier.
 */
import { bitfeld, fluten, fuellen, gesetzt, kopie, schritte, schrumpfen, wachsen, zahl, type Bitfeld } from './bits';
import { offeneKanten } from './kueche';
import { schneidet, tuerRechteck } from './raster';
import type { Fenster, KuechenZeile, Raum, Rechteck, Tuer } from './typen';

/** Durchgang in jedem Raum und Feld des Netzes, Meter (Annahmen; das Netz rundet auf 5 cm). */
export const GANG = { breit: 0.8, feld: 0.05 } as const;
/** Ein abgeschnittenes Stück unter dieser Fläche ist ein Winkel, kein Teil des Raums, m² (Annahme). */
const STUECK_AB = 1.0;

/** Wohin man kommen muss: eine der Stellen genügt. */
export interface Ziel { name: string; orte: [number, number][] }
export interface Gegangen { /** Stücke, in die der Raum zerfällt, m²; das erste ist das vor der ersten Tür. */ stuecke: number[]; /** Ziele, die von dort nicht zu erreichen sind. */ verstellt: string[] }
/** Felder eines Raums, gesetzt: frei; sonst Wand, Möbel oder draussen (bits.ts). Aussen herum liegt überall mindestens ein volles Feld. */
export interface Netz { x0: number; y0: number; boden: Bitfeld }

/** Das Netz über einen Raum aus Rechtecken, ohne was `weg` verstellt. */
export function netzAusTeilen(teile: Rechteck[], weg: Rechteck[]): Netz {
  const F = GANG.feld, x0 = Math.min(...teile.map(t => t.x0)) - F, y0 = Math.min(...teile.map(t => t.y0)) - F;
  const nx = Math.ceil((Math.max(...teile.map(t => t.x1)) - x0) / F) + 1, ny = Math.ceil((Math.max(...teile.map(t => t.y1)) - y0) / F) + 1;
  const boden = bitfeld(nx, ny), a = (v: number, o: number) => Math.max(0, Math.ceil((v - o) / F - 0.5 - 1e-6)), b = (v: number, o: number, n: number) => Math.min(n - 1, Math.floor((v - o) / F - 0.5 - 1e-6));
  for (const [rs, wert] of [[teile, 1], [weg, 0]] as const) for (const r of rs) fuellen(boden, a(r.x0, x0), a(r.y0, y0), b(r.x1, x0, nx), b(r.y1, y0, ny), wert);
  return { x0, y0, boden };
}

/** So viele Felder um seine Mitte belegt der Kreis: kein volles Feld näher als 8 Felder (0.40 m, mit dem halben Feld des Rasters). */
const RADIUS = 8, HALB = Array.from({ length: RADIUS }, (_, v) => Math.ceil(Math.sqrt(RADIUS * RADIUS - v * v)));
/** Je Zeile darüber und darunter: so viele Felder neben der Mitte liegen noch unter dem Kreis (0.40 m und das halbe Feld des Rasters). */
const DECKT = Array.from({ length: RADIUS + 1 }, (_, v) => Math.floor(Math.sqrt((GANG.breit / 2 / GANG.feld + 0.5) ** 2 - v * v)));

/** Um `s` Spalten nach rechts (1 bis 31). */
function nachRechts({ nx, ny, nw, z }: Bitfeld, s: number): Uint32Array {
  const aus = bitfeld(nx, ny).z, t = 32 - s, rand = nx & 31 ? (1 << (nx & 31)) - 1 : -1;
  for (let j = 0, k = 0; j < ny; j++) { for (let w = 0; w < nw; w++, k++) aus[k] = (z[k] << s) | (w ? z[k - 1] >>> t : 0); aus[k - 1] &= rand; }
  return aus;
}

/** Wo die Mitte des Kreises stehen kann: je Zeile, wo links und rechts genug frei ist, dann sieben Zeilen darüber und darunter. */
function stehen(boden: Bitfeld): Bitfeld {
  const { nx, ny, nw } = boden, breite = new Map<number, Uint32Array>();
  // `h` Felder nach beiden Seiten, das eigene mitgezählt: ein Streifen von 2h − 1 Feldern, in seiner Mitte abgelesen.
  for (const h of new Set(HALB)) breite.set(h, nachRechts(schrumpfen(kopie(boden), 2 * h - 1, 1), h - 1));
  const ok = bitfeld(nx, ny), je = HALB.map(h => breite.get(h)!);
  for (let j = RADIUS - 1; j <= ny - RADIUS; j++) for (let w = 0, k = j * nw; w < nw; w++, k++) {
    let x = je[0][k];
    for (let v = 1; x && v < RADIUS; v++) x &= je[v][k - v * nw] & je[v][k + v * nw];
    ok.z[k] = x;
  }
  return ok;
}

/** So viele freie Felder bestreicht der Kreis, wenn seine Mitte über alle Felder des Stücks läuft. */
function bestrichen(boden: Bitfeld, stueck: Bitfeld): number {
  const { ny, nw } = boden, breite = new Map<number, Uint32Array>();
  for (const h of new Set(DECKT)) breite.set(h, wachsen(kopie(stueck), h + 1, 1, h).z);
  const je = DECKT.map(h => breite.get(h)!), aus = bitfeld(boden.nx, ny);
  for (let j = 0; j < ny; j++) for (let w = 0, k = j * nw; w < nw; w++, k++) {
    if (!boden.z[k]) continue;
    let x = je[0][k];
    for (let v = 1; v <= RADIUS; v++) { if (j >= v) x |= je[v][k - v * nw]; if (j + v < ny) x |= je[v][k + v * nw]; }
    aus.z[k] = x & boden.z[k];
  }
  return zahl(aus);
}
/**
 * Läuft das Netz ab: zerfällt der Raum, und kommt man vor jedes Ziel? Die Fläche eines Stücks ist, was der Kreis darin bestreicht;
 * ohne `genau` steht für grosse Stücke nur die Fläche seiner Mitten da (die Suche fragt nur, ob es 1 m² ist).
 */
export function begehen(n: Netz, ziele: Ziel[], genau = false): Gegangen {
  const F = GANG.feld, { boden } = n, ok = stehen(boden), { nx, ny, nw } = ok;
  const feld = ([x, y]: [number, number]): [number, number] => [Math.floor((x - n.x0) / F), Math.floor((y - n.y0) / F)];
  const ab = (i: number, j: number): Bitfeld => { const da = bitfeld(nx, ny); da.z[j * nw + (i >> 5)] |= 1 << (i & 31); return fluten(da, ok, 1); };
  /** Die Stücke in der Reihenfolge ihres ersten Felds; `ohne`: schon gefunden. */
  const stuecke = (rest: Bitfeld): Bitfeld[] => {
    const aus: Bitfeld[] = [];
    for (let k = 0; k < rest.z.length; k++) while (rest.z[k]) { const da = ab(((k % nw) << 5) + 31 - Math.clz32(rest.z[k] & -rest.z[k]), Math.floor(k / nw)); aus.push(da); for (let q = k; q < rest.z.length; q++) rest.z[q] &= ~da.z[q]; }
    return aus;
  };
  const start = ziele.length ? ziele[0].orte.map(feld).find(([i, j]) => gesetzt(ok, i, j)) : undefined;
  let haupt: Bitfeld | null = start ? ab(...start) : null, andere: Bitfeld[] | null = null;
  if (!ziele.length) {
    // Ohne Ziel gilt das grösste Stück, unter gleich grossen das erste.
    andere = stuecke(kopie(ok));
    const gross = andere.map(s => zahl(s)), h = gross.indexOf(Math.max(...gross));
    if (h >= 0) { haupt = andere[h]; andere = andere.filter((_, i) => i !== h); }
  }
  const verstellt = [...new Set(ziele.filter(z => !haupt || !z.orte.some(p => gesetzt(haupt!, ...feld(p)))).map(z => z.name))];
  // Schon ein verstelltes Ziel genügt der Suche.
  if (!genau && verstellt.length) return { stuecke: [0], verstellt };
  if (!andere) { const rest = kopie(ok); if (haupt) for (let k = 0; k < rest.z.length; k++) rest.z[k] &= ~haupt.z[k]; andere = stuecke(rest); }
  const m2 = (s: Bitfeld, istHaupt: boolean) => { const m = zahl(s); return (!genau && (istHaupt || m * F * F >= STUECK_AB) ? m : bestrichen(boden, s)) * F * F; };
  return { stuecke: [haupt ? m2(haupt, true) : 0, ...andere.map(s => m2(s, false)).filter(m => m >= STUECK_AB).sort((p, q) => q - p)], verstellt };
}

/**
 * Wie tief der längste Streifen eines Raums läuft, der schmaler als ein Durchgang ist, Meter: was ein Quadrat von 0.80 m nicht bestreicht, und
 * wie weit es von dem Teil entfernt ist, den es bestreicht. Eine Nische zählt mit ihrer Tiefe, ein Spalt zwischen zwei Zimmern mit seiner Länge.
 */
export function sackstreifen(teile: Rechteck[], ab = 0): number {
  // Ein Streifen liegt nur in schmalen Teilen und ist nie länger als sie zusammen; was `ab` nicht erreicht, zählt als keiner. Die meisten Räume sind damit schon gefragt.
  if (teile.reduce((s, t) => s + (Math.min(t.x1 - t.x0, t.y1 - t.y0) < GANG.breit ? t.x1 - t.x0 + t.y1 - t.y0 : 0), 0) <= ab) return 0;
  // Der Planer fragt dieselben Räume in vielen Lagen wieder: je Form einmal gerechnet.
  const form = teile.map(t => `${t.x0.toFixed(3)} ${t.y0.toFixed(3)} ${t.x1.toFixed(3)} ${t.y1.toFixed(3)}`).join('|'), da = STREIFEN.get(form);
  if (da != null) return da;
  if (STREIFEN.size > 20000) STREIFEN.clear();
  const tief = streifenRechnen(teile);
  STREIFEN.set(form, tief);
  return tief;
}
const STREIFEN = new Map<string, number>();
function streifenRechnen(teile: Rechteck[]): number {
  // Was das Quadrat bestreicht, ist breit genug; was übrig bleibt, hat die Tiefe seines weitesten Felds davon.
  const { boden } = netzAusTeilen(teile, []), B = Math.round(GANG.breit / GANG.feld) - 1, weit = wachsen(schrumpfen(kopie(boden), B, B), B, B);
  return zahl(weit) ? schritte(weit, boden) * GANG.feld : 0;
}
const drin = (teile: Rechteck[], [x, y]: [number, number]) => teile.some(t => x > t.x0 && x < t.x1 && y > t.y0 && y < t.y1);
/** Stellen, auf denen man vor einer Öffnung oder Zeile steht: die Mitte des Menschen 0.38 bis 0.60 m davor. */
const TIEFEN = [0.38, 0.43, 0.48, 0.53, 0.6];

/** Vor jeder Tür des Raums, auf seiner Seite. */
export function tuerZiele(teile: Rechteck[], tueren: Tuer[]): Ziel[] {
  return tueren.flatMap(t => {
    const [a, b] = t.wand, l = Math.max(0, t.breite / 2 - 0.3), q = [0, 0.05, -0.05, 0.1, -0.1, l, -l], ort = (tief: number, u: number): [number, number] => (t.achse === 'x' ? [t.bei + u, tief] : [tief, t.bei + u]);
    return ([[b, 1], [a, -1]] as const).filter(([w, s]) => drin(teile, ort(w + s * 0.1, 0))).slice(0, 1).map(([w, s]) => ({ name: 'Tür', orte: TIEFEN.flatMap(d => q.map(u => ort(w + s * d, u))) }));
  });
}
/** Vor jeder Fenstertür zum Aussenraum: irgendwo vor dem Glas, 0.30 m vom Rahmen weg. */
export function glasZiele(fenster: Fenster[]): Ziel[] {
  return fenster.filter(f => f.tuer).map(f => {
    const s = f.seite === 'loggia' ? f.zu ?? 'vorn' : f.seite, w = f.seite === 'loggia' ? 0.12 : 0, l = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]), n = Math.max(1, Math.round((l - 0.6) / 0.2));
    return { name: f.tuer === 'loggia' ? 'Loggia' : f.tuer === 'balkon' ? 'Balkon' : f.tuer === 'terrasse' ? 'Terrasse' : 'Sitzplatz', orte: Array.from({ length: n + 1 }, (_, i) => (l <= 0.6 ? 0.5 : (0.3 + ((l - 0.6) * i) / n) / l)).flatMap(u => TIEFEN.map((d): [number, number] => {
      const x = f.a[0] + (f.b[0] - f.a[0]) * u, y = f.a[1] + (f.b[1] - f.a[1]) * u, t = w + d;
      return s === 'vorn' ? [x, y - t] : s === 'hinten' ? [x, y + t] : s === 'ende' ? [x - t, y] : [x + t, y];
    })) };
  });
}
/** Am Anfang, in der Mitte und am Ende jeder Küchenzeile: der ganze Arbeitsgang, nicht nur eine Stelle davor. */
export function zeilenZiele(zeilen: KuechenZeile[]): Ziel[] {
  return zeilen.flatMap(({ r, front: f }) => {
    const quer = f === 'y0' || f === 'y1', a = quer ? r.x0 : r.y0, b = quer ? r.x1 : r.y1, h = Math.min(0.4, (b - a) / 2);
    return [a + h, (a + b) / 2, b - h].map(u => ({ name: 'Küche', orte: TIEFEN.flatMap(d => [0, 0.05, -0.05, 0.1, -0.1].map((q): [number, number] => (f === 'y1' ? [u + q, r.y1 + d] : f === 'y0' ? [u + q, r.y0 - d] : f === 'x1' ? [r.x1 + d, u + q] : [r.x0 - d, u + q]))) }));
  }).filter(z => !zeilen.some(o => z.orte.every(p => drin([o.r], p))));
}

/** Räume ohne Wand oder Tür dazwischen (Korridor offen zum Wohnen) sind ein Raum: `r` und alles, was offen daran stösst, mit den Öffnungen. */
export function offeneGruppe(r: Raum, alle: Raum[], tueren: Tuer[]): { raeume: Raum[]; teile: Rechteck[] } {
  const raeume = [r], offen = tueren.filter(t => t.ohneBlatt).map(tuerRechteck), art = (x: Raum) => x.art === 'wohnen' || x.art === 'korridor';
  const an = (x: Raum, q: Rechteck) => x.teile.some(t => schneidet(t, q, 0.02));
  if (art(r)) for (let i = 0; i < raeume.length; i++) for (const o of alle) if (!raeume.includes(o) && art(o) && (offeneKanten(raeume[i], [o]).length || offen.some(q => an(raeume[i], q) && an(o, q)))) raeume.push(o);
  return { raeume, teile: [...raeume.flatMap(x => x.teile), ...offen.filter(q => raeume.filter(x => an(x, q)).length > 1).map(q => ({ x0: q.x0 - 0.01, y0: q.y0 - 0.01, x1: q.x1 + 0.01, y1: q.y1 + 0.01 }))] };
}

/**
 * Ob neben dem, was dazukommt, noch jeder hinkommt, für Küche und Möbel eines Raums: einmal vorbereitet, dann je Lage gefragt.
 * Was schon ohne sie nicht geht, wird ihnen nicht angelastet.
 */
export function gangFuer(r: Raum, alle: Raum[], tueren: Tuer[], fest: (x: Raum) => Rechteck[] = () => []): (dazu: Rechteck[], zeilen?: KuechenZeile[]) => boolean {
  const g = offeneGruppe(r, alle, tueren), andere = g.raeume.filter(x => x !== r).flatMap(fest), eigen = r.kuecheZeilen ?? [];
  const ziele = [...tuerZiele(g.teile, tueren.filter(t => !t.ohneBlatt)), ...glasZiele(g.raeume.flatMap(q => q.fenster))];
  const gehe = (zeilen: KuechenZeile[], dazu: Rechteck[], genau = false) => begehen(netzAusTeilen(g.teile, [...zeilen.map(z => z.r), ...andere, ...dazu]), [...ziele, ...zeilenZiele(zeilen)], genau);
  let roh: Gegangen | null = null;
  return (dazu, zeilen = eigen) => {
    const x = gehe(zeilen, dazu);
    if (x.stuecke.length < 2 && !x.verstellt.length) return true;
    const r = (roh ??= gehe([], [], true));
    return x.verstellt.every(v => r.verstellt.includes(v)) && gehe(zeilen, dazu, true).stuecke.length <= Math.max(1, r.stuecke.length);
  };
}

/** Was in einer Wohnung den Weg unterbricht: je Raum die abgeschnittenen Stücke und die verstellten Ziele, `mit`: was im Raum steht. */
export function gangPruefen(raeume: Raum[], tueren: Tuer[], mit: (r: Raum) => Rechteck[]): { raum: string; grund: string }[] {
  const aus: { raum: string; grund: string }[] = [], da = new Set<Raum>();
  for (const r of [...raeume].sort((a, b) => Number(b.art === 'wohnen') - Number(a.art === 'wohnen'))) {
    if (da.has(r) || (r.art !== 'wohnen' && r.art !== 'zimmer' && r.art !== 'korridor')) continue;
    const g = offeneGruppe(r, raeume, tueren);
    for (const x of g.raeume) da.add(x);
    const zeilen = g.raeume.flatMap(x => x.kuecheZeilen ?? []);
    const x = begehen(netzAusTeilen(g.teile, [...zeilen.map(z => z.r), ...g.raeume.flatMap(mit)]), [...tuerZiele(g.teile, tueren.filter(t => !t.ohneBlatt)), ...glasZiele(g.raeume.flatMap(q => q.fenster)), ...zeilenZiele(zeilen)], true);
    if (x.stuecke.length > 1) aus.push({ raum: r.name, grund: `zerfällt in ${x.stuecke.map(m => m.toFixed(1)).join(' und ')} m²` });
    for (const z of x.verstellt) aus.push({ raum: r.name, grund: `${z} nicht mit ${GANG.breit.toFixed(2)} m erreichbar` });
  }
  return aus;
}
