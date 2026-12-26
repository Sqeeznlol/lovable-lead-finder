/**
 * Fahrwege, die ein Auto wirklich fährt: Kurven mit Radius, eine Rampe mit ausgerundeten Enden, die ersten Meter an der Strasse
 * flach. Bis zur fünften Abnahme (25. Dezember) stiess die Zufahrt im rechten Winkel auf die Rampe, ohne Kurve.
 *
 *   Kurve      Aussenradius 7.50 m bei 4.30 m Breite, also innen 3.20 m, Mitte 5.35 m (VSS 40 291:2021-12 Tab. 11, Einbahn); gerade
 *              3.50 m breit (Annahme, wie bisher). Knicke unter 8° ohne Kurve (Annahme).
 *   Rampe      höchstens 15 % ungedeckt (Ziff. 20.5); Kuppe mit 20 m, Wanne mit 30 m ausgerundet (Ziff. 20.6, Tab. 13): von 0 auf 15 %
 *              sind das 3.00 und 4.50 m. Lichte Höhe 2.30 m (Ziff. 17).
 *   Einfahrt   auf den ersten 5 m ab der Strassengrenze höchstens 8 % (Verkehrserschliessungsverordnung ZH, Anhang 2, Typ A).
 *
 * Fundstellen in docs/architekt-wissen.md («Parkieren»).
 */
import type { Punkt } from '@/lib/architekt/geometrie';

export const FAHRT = { breite: 3.5, kurve: { radius: 5.35, breite: 4.3, abGrad: 8 }, neigung: 0.15, kuppe: 20, wanne: 30, licht: 2.3, einfahrt: { bis: 5, neigung: 0.08 }, wand: 0.25 } as const;

const plus = (a: Punkt, u: Punkt, x: number): Punkt => [a[0] + u[0] * x, a[1] + u[1] * x];
const richtung = (a: Punkt, b: Punkt): Punkt => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };

export interface Fahrspur { /** Mitte der Spur, in den Kurven alle 10°. */ mitte: Punkt[]; /** Die Fläche, je Gerade und je Kurvenstück ein Viereck. */ flaeche: Punkt[][]; laenge: number }

/** Die Spur entlang eines Linienzugs, mit Bogen an jedem Knick; null, wo zwischen zwei Knicken für die Bögen kein Platz ist. */
export function fahrspur(zug: Punkt[]): Fahrspur | null {
  const { radius: R, breite: B, abGrad } = FAHRT.kurve, z = zug.filter((p, i) => !i || Math.hypot(p[0] - zug[i - 1][0], p[1] - zug[i - 1][1]) > 0.05);
  if (z.length < 2) return null;
  const mitte: { p: Punkt; b: number }[] = [{ p: z[0], b: FAHRT.breite }];
  let frei = Math.hypot(z[1][0] - z[0][0], z[1][1] - z[0][1]);
  for (let i = 1; i + 1 < z.length; i++) {
    const u = richtung(z[i - 1], z[i]), v = richtung(z[i], z[i + 1]), w = Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]), l = Math.hypot(z[i + 1][0] - z[i][0], z[i + 1][1] - z[i][1]);
    if (Math.abs(w) < (abGrad * Math.PI) / 180) { mitte.push({ p: z[i], b: FAHRT.breite }); frei = l; continue; }
    if (Math.abs(w) > 2.4) return null;
    const t = R * Math.tan(Math.abs(w) / 2);
    if (t > frei + 1e-6 || t > l + 1e-6) return null;
    const a = plus(z[i], u, -t), n: Punkt = [-u[1] * Math.sign(w), u[0] * Math.sign(w)], c = plus(a, n, R), k = Math.max(2, Math.ceil(Math.abs(w) / (Math.PI / 18)));
    for (let j = 0; j <= k; j++) { const x = (w * j) / k, dx = a[0] - c[0], dy = a[1] - c[1]; mitte.push({ p: [c[0] + dx * Math.cos(x) - dy * Math.sin(x), c[1] + dx * Math.sin(x) + dy * Math.cos(x)], b: B }); }
    frei = l - t;
  }
  mitte.push({ p: z[z.length - 1], b: FAHRT.breite });
  const pk = mitte.filter((q, i) => !i || Math.hypot(q.p[0] - mitte[i - 1].p[0], q.p[1] - mitte[i - 1].p[1]) > 1e-3), flaeche: Punkt[][] = [];
  let laenge = 0;
  // An jedem Punkt quer zur mittleren Richtung: so stossen die Vierecke ohne Lücke aneinander.
  const quer = pk.map((q, i) => { const a = i ? richtung(pk[i - 1].p, q.p) : richtung(q.p, pk[1].p), b = i + 1 < pk.length ? richtung(q.p, pk[i + 1].p) : a, m = richtung([0, 0], [a[0] + b[0], a[1] + b[1]]); return [-m[1], m[0]] as Punkt; });
  for (let i = 1; i < pk.length; i++) {
    const h = Math.min(pk[i - 1].b, pk[i].b) === B ? B / 2 : FAHRT.breite / 2, p = pk[i - 1].p, q = pk[i].p;
    laenge += Math.hypot(q[0] - p[0], q[1] - p[1]);
    flaeche.push([plus(p, quer[i - 1], -h), plus(q, quer[i], -h), plus(q, quer[i], h), plus(p, quer[i - 1], h)]);
  }
  return { mitte: pk.map(q => q.p), flaeche, laenge };
}

/** Länge einer geraden Rampe über `h` Meter, mit Kuppe oben und Wanne unten. */
export function rampenLaenge(h: number): number {
  const s = FAHRT.neigung, kurz = (s * s * (FAHRT.kuppe + FAHRT.wanne)) / 2;
  // Reicht die Höhe nicht für die volle Neigung, bleibt es bei den beiden Bögen.
  return h >= kurz ? h / s + (s * (FAHRT.kuppe + FAHRT.wanne)) / 2 : Math.sqrt(2 * h * (FAHRT.kuppe + FAHRT.wanne));
}
/** Wie tief die Rampe `x` Meter nach ihrem Kopf liegt. */
export function rampenTiefe(h: number, x: number): number {
  const L = rampenLaenge(h), s = Math.min(FAHRT.neigung, Math.sqrt((2 * h) / (FAHRT.kuppe + FAHRT.wanne))), a = s * FAHRT.kuppe, b = s * FAHRT.wanne;
  if (x <= 0) return 0;
  if (x >= L) return h;
  if (x < a) return (x * x) / (2 * FAHRT.kuppe);
  if (x > L - b) return h - ((L - x) * (L - x)) / (2 * FAHRT.wanne);
  return (a * a) / (2 * FAHRT.kuppe) + s * (x - a);
}
