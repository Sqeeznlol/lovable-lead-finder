/**
 * Wie viel am Haus abgegraben werden darf (28. Dezember 2026, zehnte Abnahme: 15 Empfehlungen gruben an über der Hälfte der Fassade, sechs in
 * Maur auf fast ebenem Land 0.84 statt 0.50 m tief; die Bauordnungsdateien führten beide Masse, und keine Rechnung las sie).
 *
 * Tiefe und Umfang stehen in der Bauordnung (`huelle.hang`): Maur 1.00 m, unter 10 % Hangneigung am Haus 0.50 m, Uster 1.00 m, Winterthur,
 * Horgen und Bülach 1.50 m; in Maur, Uster, Winterthur und Horgen höchstens am halben Gebäudeumfang. Wo der Erlass nur «untergeordnet» oder
 * «geringfügig» sagt (Stäfa, Kloten, Stadt Zürich) oder nicht gelesen ist, gilt die Annahme von 1.00 m, ohne Umfang.
 */
import type { Punkt } from './geometrie';
import type { Baurecht } from './typen';

/** `annahme`: Tiefe ohne Mass im Erlass, Meter. `ab`: erst ab hier zählt ein Punkt der Fassade als abgegraben, Meter (Genauigkeit der Zeichnung). */
export const ABGRABUNG = { annahme: 1, ab: 0.1 } as const;

type Darf = NonNullable<Baurecht['hang']>['darf'];

/** Neigung des Geländes unter einem Haus aus den Höhen rund um seinen Umriss (Ausgleichsebene), 0.1 = 10 %. */
export function neigungAm(punkte: Punkt[], z: (p: Punkt) => number): number {
  const n = punkte.length, mx = punkte.reduce((s, p) => s + p[0], 0) / n, my = punkte.reduce((s, p) => s + p[1], 0) / n, hs = punkte.map(z), mz = hs.reduce((s, h) => s + h, 0) / n;
  let xx = 0, yy = 0, xy = 0, xz = 0, yz = 0;
  punkte.forEach((p, i) => { const x = p[0] - mx, y = p[1] - my, h = hs[i] - mz; xx += x * x; yy += y * y; xy += x * y; xz += x * h; yz += y * h; });
  const det = xx * yy - xy * xy;
  return Math.abs(det) < 1e-9 ? 0 : Math.hypot((xz * yy - yz * xy) / det, (yz * xx - xz * xy) / det);
}

/** Höchste Tiefe der Abgrabung an einem Haus mit dieser Hangneigung, Meter; `annahme`, wo die Bauordnung kein Mass nennt oder nicht gelesen ist. */
export function abgrabungTief(darf: Darf | null | undefined, neigung: number): { tief: number; annahme: boolean } {
  if (!darf?.abgraben) return { tief: ABGRABUNG.annahme, annahme: true };
  return { tief: darf.flach && neigung < darf.flach.unter ? darf.flach.tiefe : darf.abgraben, annahme: false };
}
