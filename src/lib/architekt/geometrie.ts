/**
 * Flächenrechnung des Smart-Architekten, alles in Metern (LV95, Ost und
 * Nord). Diese Datei kennt kein Baurecht: sie misst, versetzt und
 * schneidet. Welche Kante welchen Abstand bekommt, sagt baurecht.ts.
 *
 * Ein Abstand ist die kürzeste Entfernung zur Grenze, also ein Streifen
 * mit runden Enden um jede Grenzstrecke. Das Baufeld ist die Parzelle
 * ohne diese Streifen. Ein Versatz der Kanten nach innen (wie ihn ein
 * Zeichenprogramm macht) ist an einspringenden Ecken falsch und kann
 * je Kante keine verschiedenen Masse.
 *
 * Gerechnet wird um einen Ursprung in der Nähe (die Zahlen des
 * Landesnetzes sind siebenstellig; die Schnittrechnung bleibt so genau).
 */
import pc from 'polygon-clipping';

export type Punkt = [number, number];
/** Ein geschlossener Umriss ohne wiederholten Schlusspunkt, gegen den Uhrzeigersinn. */
export type Ring = Punkt[];
/** Aussenring und Löcher. */
export type Vieleck = Ring[];
/** Eine Fläche aus einem oder mehreren Stücken. */
export type Flaeche = Vieleck[];

const EPS = 1e-9;

/**
 * Länge zweier Schenkel, auf das letzte Bit wie `Math.hypot` in Chrome und Node, viermal schneller und ohne Speicher dafür anzulegen: die
 * Rechnung fragt sie millionenfach (gemessen am 28. Dezember 2026 an 20 Millionen Paaren, kein Unterschied).
 */
export function weite(a: number, b: number): number {
  const p = Math.abs(a), q = Math.abs(b), m = p > q ? p : q;
  if (m === 0) return 0;
  const x = p / m, y = q / m;
  return Math.sqrt(x * x + y * y) * m;
}

/** Fläche mit Vorzeichen: positiv gegen den Uhrzeigersinn. */
export function ringMass(r: Ring): number {
  if (!r.length) return 0;
  // Um die erste Ecke: so bleibt die Rechnung auch im Landesnetz auf den Quadratmillimeter genau.
  const [ux, uy] = r[0];
  let s = 0;
  for (let i = 0; i < r.length; i++) {
    const x0 = r[i][0] - ux, y0 = r[i][1] - uy, x1 = r[(i + 1) % r.length][0] - ux, y1 = r[(i + 1) % r.length][1] - uy;
    s += x0 * y1 - x1 * y0;
  }
  return s / 2;
}

/** Schlusspunkt und doppelte Punkte weg, Drehsinn gegen den Uhrzeigersinn (Löcher: im Uhrzeigersinn). */
export function ringOrdnen(r: number[][], loch = false): Ring {
  const p: Ring = [];
  for (const q of r) {
    const v = p[p.length - 1];
    if (!v || Math.hypot(q[0] - v[0], q[1] - v[1]) > 1e-6) p.push([q[0], q[1]]);
  }
  if (p.length > 1 && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) <= 1e-6) p.pop();
  const m = ringMass(p);
  if ((m < 0) !== loch) p.reverse();
  return p;
}

/** GeoJSON (Polygon oder MultiPolygon) in eine Fläche. */
export function ausGeoJson(g: { type: string; coordinates: unknown }): Flaeche {
  const viele = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates) as number[][][][];
  // Ein Polygon ohne Ring (so etwas liefert ein Dienst im Fehlerfall) ist keine Fläche und darf die Lage nicht verwerfen.
  return viele.filter(v => Array.isArray(v) && v.length).map(v => v.map((r, i) => ringOrdnen(r, i > 0))).filter(v => v[0].length >= 3);
}

export const vieleckMass = (v: Vieleck): number => v.reduce((s, r, i) => s + (i === 0 ? Math.abs(ringMass(r)) : -Math.abs(ringMass(r))), 0);
export const flaecheMass = (f: Flaeche): number => f.reduce((s, v) => s + vieleckMass(v), 0);
export const ringUmfang = (r: Ring): number => r.reduce((s, p, i) => s + Math.hypot(r[(i + 1) % r.length][0] - p[0], r[(i + 1) % r.length][1] - p[1]), 0);

/**
 * Schwerpunkt der Fläche (nicht der Ecken). Gerechnet um die erste Ecke: mit den siebenstelligen Zahlen des
 * Landesnetzes verlieren die Kreuzprodukte sonst ihre Genauigkeit (an der Dietlikerstrasse 50 lag der
 * Schwerpunkt 0.69 m daneben, gemessen am 18. Dezember 2026).
 */
export function schwerpunkt(f: Flaeche): Punkt {
  const u = f[0]?.[0]?.[0];
  if (!u) return [0, 0];
  let sx = 0, sy = 0, sa = 0;
  // Löcher laufen im Uhrzeigersinn: ihr Kreuzprodukt ist negativ und zieht sich von selbst ab.
  for (const v of f) for (const r of v) for (let i = 0; i < r.length; i++) {
    const x0 = r[i][0] - u[0], y0 = r[i][1] - u[1], x1 = r[(i + 1) % r.length][0] - u[0], y1 = r[(i + 1) % r.length][1] - u[1];
    const kreuz = x0 * y1 - x1 * y0;
    sx += (x0 + x1) * kreuz; sy += (y0 + y1) * kreuz; sa += kreuz;
  }
  if (Math.abs(sa) < EPS) return u;
  return [u[0] + sx / (3 * sa), u[1] + sy / (3 * sa)];
}

export function rahmen(f: Flaeche): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const v of f) for (const [x, y] of v[0]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return [x0, y0, x1, y1];
}

export const verschieben = (f: Flaeche, dx: number, dy: number): Flaeche => f.map(v => v.map(r => r.map(([x, y]) => [x + dx, y + dy] as Punkt)));
/** Drehen um den Ursprung, Winkel in Bogenmass gegen den Uhrzeigersinn. */
export function drehen(f: Flaeche, winkel: number): Flaeche {
  const c = Math.cos(winkel), s = Math.sin(winkel);
  return f.map(v => v.map(r => r.map(([x, y]) => [x * c - y * s, x * s + y * c] as Punkt)));
}

export interface Kante { nr: number; a: Punkt; b: Punkt; laenge: number; /** Richtung der Kante, 0 = Ost, in Bogenmass. */ richtung: number }

/** Die Kanten des Aussenrings, der Reihe nach. */
export function kanten(r: Ring): Kante[] {
  return r.map((a, i) => {
    const b = r[(i + 1) % r.length];
    return { nr: i, a, b, laenge: Math.hypot(b[0] - a[0], b[1] - a[1]), richtung: Math.atan2(b[1] - a[1], b[0] - a[0]) };
  });
}

/** Kürzeste Entfernung eines Punktes zu einer Strecke. */
export function abstandPunktStrecke(p: Punkt, a: Punkt, b: Punkt): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const t = l2 < EPS ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return weite(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** Kürzeste Entfernung zweier Strecken (0, wenn sie sich schneiden). */
export function abstandStrecken(a: Punkt, b: Punkt, c: Punkt, d: Punkt): number {
  const kreuz = (o: Punkt, p: Punkt, q: Punkt) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  const d1 = kreuz(c, d, a), d2 = kreuz(c, d, b), d3 = kreuz(a, b, c), d4 = kreuz(a, b, d);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return 0;
  return Math.min(abstandPunktStrecke(a, c, d), abstandPunktStrecke(b, c, d), abstandPunktStrecke(c, a, b), abstandPunktStrecke(d, a, b));
}

/** Wo ein Punkt zu einem Ring liegt: 0 ausserhalb, 1 innen, 2 auf dem Rand (0.1 µm). Gefragt wird millionenfach: ohne Zwischenlisten, und der Abstand zu einer Kante nur, wo ihr Rechteck den Punkt berührt. */
function lageImRing(r: Ring, p: Punkt): 0 | 1 | 2 {
  const px = p[0], py = p[1], n = r.length;
  let innen = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const a = r[j], b = r[i], xi = b[0], yi = b[1], xj = a[0], yj = a[1];
    if ((xi < xj ? xi : xj) - 1e-6 <= px && (xi > xj ? xi : xj) + 1e-6 >= px && (yi < yj ? yi : yj) - 1e-6 <= py && (yi > yj ? yi : yj) + 1e-6 >= py && abstandPunktStrecke(p, a, b) < 1e-7) return 2;
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) innen = !innen;
  }
  return innen ? 1 : 0;
}
/** Liegt der Punkt in der Fläche (Rand zählt als innen)? */
export function enthaelt(f: Flaeche, p: Punkt): boolean {
  for (const v of f) {
    if (!lageImRing(v[0], p)) continue;
    let imLoch = false;
    for (let i = 1; i < v.length && !imLoch; i++) imLoch = lageImRing(v[i], p) === 1;
    if (!imLoch) return true;
  }
  return false;
}

/**
 * Der Streifen, den ein Abstand um eine Strecke sperrt. Die runden Enden
 * sind ein Vieleck, das den Kreis umschliesst: das Baufeld wird so nie
 * grösser, als der Abstand erlaubt (auf der sicheren Seite, höchstens
 * 2 % des Abstands an einspringenden Ecken).
 */
export function streifen(a: Punkt, b: Punkt, d: number, teile = 8): Ring {
  const w = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const aussen = d / Math.cos(Math.PI / (2 * teile));
  const ring: Ring = [];
  // Je Ende ein halbes Vieleck aus Tangenten: es beginnt und endet auf dem Kreis (dort schliessen die geraden
  // Seiten im Abstand d an), dazwischen liegen die Ecken ausserhalb des Kreises.
  const bogen = (m: Punkt, von: number) => {
    ring.push([m[0] + d * Math.cos(von), m[1] + d * Math.sin(von)]);
    for (let i = 0; i < teile; i++) { const t = von + (Math.PI * (i + 0.5)) / teile; ring.push([m[0] + aussen * Math.cos(t), m[1] + aussen * Math.sin(t)]); }
    ring.push([m[0] + d * Math.cos(von + Math.PI), m[1] + d * Math.sin(von + Math.PI)]);
  };
  bogen(b, w - Math.PI / 2);
  bogen(a, w + Math.PI / 2);
  return ring;
}

/** Auf einen Hundertstelmillimeter: Punkte, die dieselben sein sollen, sind es dann auch für die Schnittrechnung. */
const zuPc = (f: Flaeche, fein = 1e5): pc.MultiPolygon => {
  const rund = (x: number) => Math.round(x * fein) / fein;
  return f.map(v => v.map(r => { const q = r.map(([x, y]) => [rund(x), rund(y)] as pc.Pair); return [...q, q[0]]; }));
};
/**
 * Die Schnittrechnung versagt selten, wo zwei Kanten fast aufeinanderliegen («Unable to complete output ring»; Parzelle
 * Z014, 24. Dezember): dann noch einmal auf den Zehntel-, den ganzen und zuletzt fünf Millimeter gerundet.
 */
const mitRundung = (rechne: (fein: number) => pc.MultiPolygon): pc.MultiPolygon => {
  for (const fein of [1e5, 1e4, 1e3]) try { return rechne(fein); } catch { /* gröber gerundet noch einmal */ }
  return rechne(200);
};
const vonPc = (m: pc.MultiPolygon): Flaeche => m.map(v => v.map((r, i) => ringOrdnen(r, i > 0))).filter(v => v[0].length >= 3 && vieleckMass(v) > 1e-4);

/**
 * `polygon-clipping` bricht bei fast deckungsgleichen Kanten mit «Unable to complete output ring» ab (Lachen, 25. Dezember: sieben
 * Wege, die sich ein Stück teilen, von einem Grundstück abgezogen; das ganze Bauprojekt fiel aus). Hilft auch gröberes Runden
 * nicht (`mitRundung`), dann Stück um Stück, auf den Millimeter gerundet; ein Stück, das auch so nicht geht, bleibt stehen.
 */
const aufMillimeter = (x: Flaeche): Flaeche => x.map(v => v.map(r => r.map(([a, b]): Punkt => [Math.round(a * 1e3) / 1e3, Math.round(b * 1e3) / 1e3])));
function stueckweise(f: Flaeche, weg: Flaeche[]): Flaeche {
  let aus = aufMillimeter(f);
  for (const v of weg.flat()) try { if (aus.length) aus = vonPc(pc.difference(zuPc(aus), zuPc(aufMillimeter([v])))); } catch { /* dieses Stück bleibt */ }
  return aus;
}
export function ohne(f: Flaeche, ...weg: Flaeche[]): Flaeche {
  const w = weg.filter(x => x.length);
  if (!f.length || !w.length) return f;
  try { return vonPc(mitRundung(k => pc.difference(zuPc(f, k), ...w.map(x => zuPc(x, k))))); } catch { return stueckweise(f, w); }
}
/**
 * Dasselbe für einen Ring, nur an den Stücken, deren Rechteck er berührt: die Schnittrechnung kostet je Aufruf, und in einem
 * Grundriss mit vierzig Räumen liegt fast jeder Streifen neben fast jedem Stück (vorher das halbe Zeichnen eines Geschosses).
 */
export function ohneNah(f: Flaeche, weg: Ring): Flaeche {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of weg) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const nah = (v: Vieleck) => {
    let a0 = Infinity, b0 = Infinity, a1 = -Infinity, b1 = -Infinity;
    for (const [x, y] of v[0]) { if (x < a0) a0 = x; if (x > a1) a1 = x; if (y < b0) b0 = y; if (y > b1) b1 = y; }
    return a0 < x1 && a1 > x0 && b0 < y1 && b1 > y0;
  };
  const drin = f.filter(nah);
  if (!drin.length) return f;
  return drin.length === f.length ? ohne(f, [[weg]]) : [...f.filter(v => !drin.includes(v)), ...ohne(drin, [[weg]])];
}
export function gemeinsam(a: Flaeche, b: Flaeche): Flaeche {
  if (!a.length || !b.length) return [];
  // Der Schnitt ist, was von `a` bleibt, wenn man abzieht, was nicht in `b` liegt.
  try { return vonPc(mitRundung(k => pc.intersection(zuPc(a, k), zuPc(b, k)))); } catch { return stueckweise(a, [stueckweise(a, [b])]); }
}
/**
 * Wie viel einer Fläche in einem konvexen Umriss liegt, m², auf Bruchteile eines Quadratzentimeters: Ring um Ring an den Kanten des Umrisses
 * abgeschnitten (Sutherland und Hodgman). Ein Bruchteil der Zeit einer Schnittrechnung, aber nur ein Mass, keine Fläche.
 */
export function m2ImUmriss(r: Ring, f: Flaeche): number {
  const s = ringMass(r) < 0 ? -1 : 1, [x0, y0, x1, y1] = rahmen([[r]]);
  const ring = (q: Ring): number => {
    let a0 = Infinity, b0 = Infinity, a1 = -Infinity, b1 = -Infinity;
    for (const [x, y] of q) { if (x < a0) a0 = x; if (x > a1) a1 = x; if (y < b0) b0 = y; if (y > b1) b1 = y; }
    if (a0 >= x1 || a1 <= x0 || b0 >= y1 || b1 <= y0) return 0;
    let da = q;
    for (let i = 0; i < r.length && da.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length], dx = (b[0] - a[0]) * s, dy = (b[1] - a[1]) * s, neu: Ring = [];
      const seite = (p: Punkt) => dx * (p[1] - a[1]) - dy * (p[0] - a[0]);
      for (let j = 0, v = da[da.length - 1], sv = seite(v); j < da.length; j++) {
        const p = da[j], sp = seite(p);
        if ((sp >= 0) !== (sv >= 0)) { const u = sv / (sv - sp); neu.push([v[0] + (p[0] - v[0]) * u, v[1] + (p[1] - v[1]) * u]); }
        if (sp >= 0) neu.push(p);
        v = p; sv = sp;
      }
      da = neu;
    }
    return Math.abs(ringMass(da));
  };
  return f.reduce((m, v) => m + v.reduce((t, q, i) => (i ? t - ring(q) : ring(q)), 0), 0);
}
/** So nah an einer Schwelle entscheidet die genaue Schnittrechnung, m²: sie rundet auf den Hundertstelmillimeter und lässt Splitter weg. */
const KNAPP = 0.01;
/** Ob vom konvexen Umriss `r` weniger als `luft` m² neben der Fläche liegen. */
export function fastGanzIn(r: Ring, f: Flaeche, luft: number): boolean {
  const daneben = Math.abs(ringMass(r)) - m2ImUmriss(r, f);
  return Math.abs(daneben - luft) > KNAPP ? daneben < luft : flaecheMass(ohne([[r]], f)) < luft;
}
/** Ob sich zwei konvexe Umrisse höchstens auf weniger als `luft` m² überdecken. */
export function kaumGemeinsam(a: Ring, b: Ring, luft: number): boolean {
  const m = m2ImUmriss(a, [[b]]);
  return Math.abs(m - luft) > KNAPP ? m < luft : flaecheMass(gemeinsam([[a]], [[b]])) < luft;
}
export function vereint(...f: Flaeche[]): Flaeche {
  const w = f.filter(x => x.length);
  if (!w.length) return [];
  if (w.length === 1) return w[0];
  const eins = (x: Flaeche[]) => vonPc(pc.union(zuPc(x[0]), ...x.slice(1).map(zuPc)));
  try { return eins(w); } catch { /* wie unten */ }
  // Um einen nahen Ursprung gerechnet, geht es meist: im Landesnetz fehlen die letzten Stellen (Lachen, 26. Dezember: drei Stücke der Zufahrt, und alle Szenarien fielen aus).
  const [x0, y0] = w[0][0][0][0].map(Math.floor), um = (x: Flaeche, d: number): Flaeche => x.map(v => v.map(q => q.map(([a, b]): Punkt => [a + d * x0, b + d * y0])));
  try { return um(eins(w.map(x => um(x, -1))), 1); } catch { /* wie unten */ }
  try { return vonPc(mitRundung(k => pc.union(zuPc(w[0], k), ...w.slice(1).map(x => zuPc(x, k))))); } catch {
    // Wie bei `ohne`: Stück um Stück auf den Millimeter; was sich
    // so nicht verbinden lässt, liegt mit dem, was es nicht schon überdeckt, daneben. Die Fläche stimmt.
    return w.flat().reduce((aus: Flaeche, v) => { const n = aufMillimeter([v]); try { return aus.length ? vonPc(pc.union(zuPc(aus), zuPc(n))) : n; } catch { return [...aus, ...ohne(n, aus)]; } }, []);
  }
}

/**
 * Mehrere Parzellen zu einem Grundstück. Die gemeinsame Grenze verschwindet nur, wenn beide Seiten dieselben
 * Stützpunkte haben; aus verschiedenen Abrufen oder gerundet stimmen sie oft nur auf Zentimeter. Darum werden
 * die Ecken der einen Parzelle auf die der anderen gelegt und fehlende eingefügt, bevor vereint wird; Splitter
 * unter einem halben Quadratmeter fallen weg. (Am 18. Dezember 2026 blieb an der Dietlikerstrasse 50 und 52
 * die innere Grenze stehen, und zwischen den Parzellen wurde ein Grenzabstand gerechnet.)
 */
export function zusammenlegen(teile: Flaeche[], toleranz = 0.03): Flaeche {
  const da = teile.filter(t => t.length);
  if (da.length <= 1) return da[0] ?? [];
  const fertig: Flaeche[] = [da[0]];
  for (const neu of da.slice(1)) {
    let n = neu;
    for (let i = 0; i < fertig.length; i++) {
      n = eckenAnpassen(n, fertig[i], toleranz);
      // Und umgekehrt: Ecken der neuen Parzelle, die auf einer Kante der alten liegen, bekommt auch die alte.
      fertig[i] = eckenEinfuegen(fertig[i], n, toleranz);
    }
    fertig.push(n);
  }
  const eins = vereint(...fertig);
  return eins.map(v => [v[0], ...v.slice(1).filter(l => Math.abs(ringMass(l)) >= 0.5)]).filter(v => vieleckMass(v) >= 0.5);
}

function eckenVon(f: Flaeche): Punkt[] { return f.flatMap(v => v.flatMap(r => r)); }

/** Auf jeder Kante von `f` die Ecken von `an` einfügen, die näher als die Toleranz an ihr liegen. */
function eckenEinfuegen(f: Flaeche, an: Flaeche, toleranz: number): Flaeche {
  const fremd = eckenVon(an);
  return f.map(v => v.map(r => {
    const neu: Ring = [];
    for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length];
      neu.push(a);
      const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
      if (l2 < EPS) continue;
      const dazwischen: { t: number; p: Punkt }[] = [];
      for (const p of fremd) {
        const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2;
        if (t <= 0 || t >= 1) continue;
        if (Math.hypot(p[0] - a[0], p[1] - a[1]) < toleranz || Math.hypot(p[0] - b[0], p[1] - b[1]) < toleranz) continue;
        if (Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy)) < toleranz) dazwischen.push({ t, p });
      }
      dazwischen.sort((x, y) => x.t - y.t).forEach(x => neu.push(x.p));
    }
    return neu;
  }));
}

/** Die Ecken von `f` auf die von `an` legen, wo sie näher als die Toleranz liegen, und deren Ecken auf den eigenen Kanten einfügen. */
function eckenAnpassen(f: Flaeche, an: Flaeche, toleranz: number): Flaeche {
  const fremd = eckenVon(an);
  const gelegt = f.map(v => v.map(r => {
    const neu: Ring = [];
    for (const p of r) {
      let best: Punkt = p, d = toleranz;
      for (const q of fremd) { const e = Math.hypot(p[0] - q[0], p[1] - q[1]); if (e < d) { d = e; best = q; } }
      const vor = neu[neu.length - 1];
      if (!vor || vor[0] !== best[0] || vor[1] !== best[1]) neu.push(best);
    }
    if (neu.length > 1 && neu[0][0] === neu[neu.length - 1][0] && neu[0][1] === neu[neu.length - 1][1]) neu.pop();
    return neu;
  }).filter(r => r.length >= 3)).filter(v => v.length);
  return eckenEinfuegen(gelegt, an, toleranz);
}

export interface Sperre { a: Punkt; b: Punkt; abstand: number }

/**
 * Was von der Fläche bleibt, wenn zu jeder Strecke ihr Abstand
 * eingehalten wird. Strecken mit Abstand 0 sperren nichts (Grenzbau).
 */
export function mitAbstand(f: Flaeche, sperren: Sperre[]): Flaeche {
  // Ein Streifen nach dem anderen: die Streifen benachbarter Kanten teilen ihre Ecke, und beim Vereinen so vieler
  // fast deckungsgleicher Bögen versagt die Schnittrechnung («Unable to find segment», gemessen am 18. Dezember).
  let rest = f;
  for (const x of sperren) {
    if (x.abstand <= EPS || !rest.length) continue;
    rest = ohneNah(rest, streifen(x.a, x.b, x.abstand));
  }
  return rest;
}

/** Rundum derselbe Abstand nach innen. */
export const nachInnen = (f: Flaeche, d: number): Flaeche =>
  mitAbstand(f, f.flatMap(v => v.flatMap(r => kanten(r).map(k => ({ a: k.a, b: k.b, abstand: d })))));

/** Das grösste Stück einer Fläche; null, wenn nichts bleibt. */
export function groesstesStueck(f: Flaeche): Vieleck | null {
  let best: Vieleck | null = null, m = 0;
  for (const v of f) { const a = vieleckMass(v); if (a > m) { m = a; best = v; } }
  return best;
}

export interface Rechteck {
  /** Mitte, in denselben Koordinaten wie die Fläche. */
  mitte: Punkt;
  /** Länge entlang der Richtung, Tiefe quer dazu, Meter. */
  laenge: number; tiefe: number;
  /** Richtung der Längsseite, 0 = Ost, Bogenmass. */
  richtung: number;
  ring: Ring;
}

/** Wo die Fläche auf der Höhe `y` liegt: Anfang und Ende jedes Stücks, der Reihe nach. */
function schnitte(f: Flaeche, y: number): number[] {
  const xs: number[] = [];
  for (const v of f) for (const r of v) for (let i = 0; i < r.length; i++) {
    const p = r[i], q = r[(i + 1) % r.length], y0 = p[1], y1 = q[1];
    if ((y0 > y) !== (y1 > y)) xs.push(p[0] + ((y - y0) * (q[0] - p[0])) / (y1 - y0));
  }
  xs.sort((a, b) => a - b);
  let n = 0;
  for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > EPS) { xs[n++] = xs[i]; xs[n++] = xs[i + 1]; }
  xs.length = n;
  return xs;
}
/** Was zwei Reihen von Abschnitten gemeinsam haben, nach `aus`; zurück kommt, wie viele Zahlen es sind. */
function abschnitteGemeinsam(a: ArrayLike<number>, na: number, b: number[], aus: Float64Array): number {
  let n = 0;
  for (let i = 0; i < na; i += 2) for (let j = 0; j < b.length; j += 2) { const lo = Math.max(a[i], b[j]), hi = Math.min(a[i + 1], b[j + 1]); if (hi - lo > EPS) { aus[n++] = lo; aus[n++] = hi; } }
  return n;
}

/**
 * Das grösste Rechteck in der Fläche, dessen Längsseite in der gegebenen
 * Richtung liegt, höchstens `maxLaenge` lang und `maxTiefe` tief. Gesucht
 * wird auf Linien im Abstand `schritt`; das Ergebnis wird am Schluss
 * genau gegen die Fläche geprüft und sonst verkleinert. `lage`: wo das Haus steht, wenn mehr Platz ist, als es lang
 * ist (-1 am Anfang, 0 in der Mitte, 1 am Ende).
 */
export function groesstesRechteck(f: Flaeche, richtung: number, maxLaenge: number, maxTiefe: number, minTiefe = 0, schritt = 0.25, lage: -1 | 0 | 1 = 0, auchTiefer = false): Rechteck | null {
  if (!f.length) return null;
  const g = drehen(f, -richtung);
  const [, y0, , y1] = rahmen(g);
  const ys: number[] = [];
  for (let y = y0 + schritt / 2; y < y1; y += schritt) ys.push(y);
  if (!ys.length) return null;
  const zeilen = ys.map(y => schnitte(g, y));
  let best: { x0: number; x1: number; ya: number; yb: number; mass: number } | null = null;
  const maxZeilen = Math.max(1, Math.floor(maxTiefe / schritt));
  // Zwei Zwischenspeicher im Wechsel: die Suche schneidet hunderttausend Zeilen, jede neu angelegt kostete ein Achtel des ganzen Speichers.
  const puffer = [new Float64Array(64), new Float64Array(64)];
  for (let i = 0; i < zeilen.length; i++) {
    let band: ArrayLike<number> = zeilen[i], n = zeilen[i].length;
    for (let k = 1; k <= maxZeilen && i + k - 1 < zeilen.length && n; k++) {
      if (k > 1) { const zu = zeilen[i + k - 1], platz = band === puffer[0] ? 1 : 0; if (puffer[platz].length < n * zu.length) puffer[platz] = new Float64Array(n * zu.length); n = abschnitteGemeinsam(band, n, zu, puffer[platz]); band = puffer[platz]; }
      if (!n) break;
      const tiefe = k * schritt;
      if (tiefe + EPS < minTiefe) continue;
      for (let q = 0; q < n; q += 2) {
        const a = band[q], b = band[q + 1], laenge = Math.min(b - a, maxLaenge);
        // Die Längsseite ist die längere: sonst fände eine andere Richtung dasselbe Haus. `auchTiefer`: ein schmales Haus darf
        // mit der kurzen Seite zur Wohnseite stehen.
        if (!auchTiefer && laenge + EPS < tiefe) continue;
        const mass = laenge * tiefe;
        if (!best || mass > best.mass + 1e-6) {
          // Ist mehr Platz als das Haus lang ist: in die Mitte, oder an ein Ende, damit daneben ein zweites Platz hat.
          const x0 = lage < 0 ? a : lage > 0 ? b - laenge : (a + b) / 2 - laenge / 2;
          best = { x0, x1: x0 + laenge, ya: ys[i] - schritt / 2, yb: ys[i + k - 1] + schritt / 2, mass };
        }
      }
    }
  }
  if (!best) return null;
  // Genau prüfen: ragt eine Ecke der Fläche zwischen zwei Suchlinien hinein, wird das Rechteck rundum enger.
  for (let enger = 0; enger <= 1.0001; enger += 0.05) {
    const x0 = best.x0 + enger, x1 = best.x1 - enger, ya = best.ya + enger, yb = best.yb - enger;
    if (x1 - x0 <= 0 || yb - ya <= 0) return null;
    const lokal: Ring = [[x0, ya], [x1, ya], [x1, yb], [x0, yb]];
    const draussen = flaecheMass(ohne([[lokal]], g));
    if (draussen < 0.01) {
      const ring = drehen([[lokal]], richtung)[0][0];
      const mitte = drehen([[[[(x0 + x1) / 2, (ya + yb) / 2]]]], richtung)[0][0][0];
      return { mitte, laenge: x1 - x0, tiefe: yb - ya, richtung, ring };
    }
  }
  // Ein Einschnitt, schmaler als der Suchschritt, lag zwischen zwei Suchlinien: feiner suchen, statt nichts zu finden.
  return schritt > 0.03 ? groesstesRechteck(f, richtung, maxLaenge, maxTiefe, minTiefe, schritt / 2, lage, auchTiefer) : null;
}

/** Richtungen der Kanten einer Fläche, zusammengefasst auf `grad` genau, die längsten zuerst (0 bis 180°). */
export function hauptrichtungen(r: Ring, grad = 3): { richtung: number; laenge: number }[] {
  const topf = new Map<number, { summe: number; x: number; y: number }>();
  const alle = kanten(r);
  // Kurze Kanten (Rundungen) zählen nicht; besteht der Umriss nur aus solchen, zählen alle: sonst gäbe es keine Richtung.
  const lang = alle.some(k => k.laenge >= 0.5);
  for (const k of alle) {
    if (lang && k.laenge < 0.5) continue;
    let w = k.richtung % Math.PI; if (w < 0) w += Math.PI;
    const key = Math.round((w * 180) / Math.PI / grad) % Math.round(180 / grad);
    const t = topf.get(key) ?? { summe: 0, x: 0, y: 0 };
    // Mit doppeltem Winkel mitteln: 179° und 1° sind fast dieselbe Richtung.
    t.summe += k.laenge; t.x += Math.cos(2 * w) * k.laenge; t.y += Math.sin(2 * w) * k.laenge;
    topf.set(key, t);
  }
  return [...topf.values()].map(t => ({ richtung: ((Math.atan2(t.y, t.x) / 2) + Math.PI) % Math.PI, laenge: t.summe })).sort((a, b) => b.laenge - a.laenge);
}

/** Ein Rechteck um seine Mitte verkleinern oder vergrössern. */
export function rechteckMit(r: Rechteck, laenge: number, tiefe: number, mitte: Punkt = r.mitte): Rechteck {
  const c = Math.cos(r.richtung), s = Math.sin(r.richtung);
  const ecke = (u: number, v: number): Punkt => [mitte[0] + u * c - v * s, mitte[1] + u * s + v * c];
  return { mitte, laenge, tiefe, richtung: r.richtung, ring: [ecke(-laenge / 2, -tiefe / 2), ecke(laenge / 2, -tiefe / 2), ecke(laenge / 2, tiefe / 2), ecke(-laenge / 2, tiefe / 2)] };
}
