/**
 * Vor welcher Fassade der grosse Grundabstand gilt, wo die Bauordnung es sagt (26. Dezember 2026, Abnahme am Tägernhügel 7 in Maur:
 * die Studie legte die Hauptwohnseite nach Westen, 252°, und hielt nach Süden nur 5.98 m; Art. 29 BZO: «Der grosse Grundabstand gilt für
 * die Hauptwohnseite im Sektor Südost bis Südwest»). Die Wohnseite des Grundrisses wählt weiter der Ort (projekt/ort.ts); hier geht es
 * nur um den Abstand.
 *
 *   sektor       die Fassade im Sektor (Azimut), auch wenn es die Schmalseite ist; liegen zwei darin, die südlichere
 *   laengsSued   die Längsseite, die am meisten nach Süden schaut (Stäfa Art. 14, Bülach Ziff. 11.2 Abs. 3)
 *   ohne Regel   wie bisher: die Wohnseite, die der Ort bestimmt (Horgen Ziff. 5.2.1 lässt die Wahl)
 */
import type { HauptseiteRegel } from '@/lib/bzo';

/** Azimut einer Richtung (0 = Ost, gegen den Uhrzeiger) in Grad, 0 = Nord, 90 = Ost, 180 = Süd. */
export const azimut = (w: number): number => (((90 - (w * 180) / Math.PI) % 360) + 360) % 360;

/** Richtung (Aussennormale) der Fassade mit dem grossen Grundabstand für ein Haus dieser Richtung; `sonst`: ohne Regel. */
export function hauptseiteNachRecht(regel: HauptseiteRegel | null | undefined, richtung: number, sonst: number): number {
  if (!regel) return sonst;
  const laengs = [richtung + Math.PI / 2, richtung - Math.PI / 2], quer = [richtung, richtung + Math.PI];
  const vonSued = (w: number) => Math.abs(azimut(w) - 180);
  if (regel.art === 'laengsSued') return vonSued(laengs[0]) <= vonSued(laengs[1]) + 1e-6 ? laengs[0] : laengs[1];
  // Bei zwei Fassaden auf der Grenze des Sektors zählt die Längsseite: 0.5° Spielraum für die Rundung der Richtung.
  const drin = [...laengs, ...quer].filter(w => azimut(w) >= regel.von - 0.5 && azimut(w) <= regel.bis + 0.5);
  return (drin.length ? drin : [...laengs, ...quer]).reduce((a, b) => (vonSued(b) < vonSued(a) - 1 ? b : a));
}
