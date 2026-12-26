/**
 * Freie Sicht vor den Fenstern (Quartiererhaltungszonen der Stadt Zürich).
 *
 * Abnahme vom 25. Dezember 2026: 25 von 233 Grundrissen hatten ein Fenster vor der Mauer eines fremden Hauses, vier davon näher als
 * einen Meter. Weder das PBG noch die Bauordnung nennen dafür ein Mass: § 302 Abs. 2 PBG verlangt nur, dass Fenster «ins Freie
 * führen». Die Studie nimmt darum den kantonalen Mindestabstand von 3.5 m (§ 270 Abs. 1 PBG) als Annahme.
 *
 * Gemessen wird im Lot zur Fassade über die ganze Breite des Fensters bis zum nächsten fremden Haus der Amtlichen Vermessung, in
 * jedem Geschoss gleich: wie hoch das Haus nebenan ist, weiss die Rechnung nicht überall. Dahinter liegen Bad, Treppe oder Reduit.
 */
import { flaecheMass, gemeinsam, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import type { Lage } from '@/lib/architekt/typen';

/** Vor jedem Fenster frei bis zum nächsten fremden Haus, Meter (Annahme). */
export const SICHT = 3.5;
/** Vor der Haustür muss man vorbeikommen, Meter: Fluchtweg von 1.20 m Breite (Annahme). */
export const SICHT_TUER = 1.2;
export const SICHT_QUELLE = 'Annahme: 3.5 m wie der kantonale Mindestabstand (§ 270 Abs. 1 PBG); § 302 Abs. 2 PBG verlangt nur Fenster, die «ins Freie führen», und nennt wie die Bauordnung kein Mass';

/** Die Häuser, die stehen bleiben: was zur Hälfte oder mehr auf dem eigenen Grundstück liegt, weicht dem Neubau. */
export function fremdeHaeuser(lage: Pick<Lage, 'boden'>, eigenes: Flaeche): Punkt[][] {
  return lage.boden.filter(b => b.art === 'gebaeude').flatMap(b => b.umriss).filter(v => v[0]?.length >= 3)
    .filter(v => flaecheMass(gemeinsam([v], eigenes)) < flaecheMass([v]) / 2).map(v => v[0]);
}
/**
 * Wie weit es von `m` in Richtung `n` (Einheitsvektor nach aussen) bis zum nächsten Haus ist, auf einem Streifen von `halb` links und
 * rechts; Infinity: keines. Ein Haus hinter der Fassade zählt nicht, eines auf ihr mit null.
 */
export function freieSicht(m: Punkt, n: Punkt, halb: number, haeuser: Punkt[][]): number {
  let best = Infinity;
  for (const r of haeuser) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const uv = ([x, y]: Punkt): Punkt => [(x - m[0]) * -n[1] + (y - m[1]) * n[0], (x - m[0]) * n[0] + (y - m[1]) * n[1]];
    const [u0, v0] = uv(r[j]), [u1, v1] = uv(r[i]);
    if (Math.min(u0, u1) >= halb || Math.max(u0, u1) <= -halb || Math.min(v0, v1) >= best) continue;
    // Die Kante auf den Streifen beschnitten; ihr nächster Punkt liegt an einem der beiden Enden.
    const bei = (u: number) => (Math.abs(u1 - u0) < 1e-9 ? Math.min(v0, v1) : v0 + ((v1 - v0) * (u - u0)) / (u1 - u0));
    const a = bei(Math.max(-halb, Math.min(u0, u1))), b = bei(Math.min(halb, Math.max(u0, u1)));
    if (Math.max(a, b) < -0.05) continue;
    best = Math.min(best, Math.max(0, Math.min(a, b)));
  }
  return best;
}
/** Dasselbe für ein gezeichnetes Fenster von `a` nach `b` in einer Fassade gegen den Uhrzeigersinn: aussen liegt rechts. */
export function sichtVor(f: { a: Punkt; b: Punkt }, haeuser: Punkt[][]): number {
  const l = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]) || 1;
  return freieSicht([(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2], [(f.b[1] - f.a[1]) / l, -(f.b[0] - f.a[0]) / l], l / 2, haeuser);
}
