import type { Punkt } from '@/lib/architekt/geometrie';

/** Himmelsrichtung, aus der eine Fassade kommt: die Ansicht «Nordost» zeigt die Fassade, die nach Nordosten schaut. */
export function richtungText(p: { richtung: number }, n: Punkt): string {
  const w = Math.atan2(n[1], n[0]) + p.richtung, i = ((Math.round((w * 4) / Math.PI) % 8) + 8) % 8;
  return ['Ost', 'Nordost', 'Nord', 'Nordwest', 'West', 'Südwest', 'Süd', 'Südost'][i];
}
