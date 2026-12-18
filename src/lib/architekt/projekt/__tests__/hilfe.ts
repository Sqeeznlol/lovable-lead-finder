import { rechteckMit } from '@/lib/architekt/geometrie';
import type { Baukoerper, Geschoss, Variante } from '@/lib/architekt/typen';

/** Ein Haus von L × T Metern mit n Vollgeschossen (und Attika mit Rücksprung r je Längsseite), als Variante. */
export function testVariante(L: number, T: number, n: number, attikaRuecksprung: number | null = null, richtung = 0): Variante {
  const basis = { mitte: [2_690_000, 1_250_000] as [number, number], laenge: L, tiefe: T, richtung, ring: [] as [number, number][] };
  const h = rechteckMit(basis, L, T);
  const innen = (L - 0.8) * (T - 0.8);
  const geschosse: Geschoss[] = Array.from({ length: n }, (_, i) => ({
    name: i === 0 ? 'Erdgeschoss' : `${i}. Obergeschoss`, art: 'voll', umriss: h.ring, von: 3 * i, bis: 3 * i + 3, gf: L * T, innen, anrechenbar: innen,
  }));
  if (attikaRuecksprung != null) {
    const ta = T - 2 * attikaRuecksprung;
    geschosse.push({ name: 'Attika', art: 'attika', umriss: rechteckMit(h, L, ta).ring, von: 3 * n, bis: 3 * n + 3, gf: L * ta, innen: (L - 0.8) * (ta - 0.8), anrechenbar: 0 });
  }
  const k: Baukoerper = { mitte: basis.mitte, laenge: L, tiefe: T, richtung, hoehe: 3 * n, kote: 450, geschosse };
  const gross = rechteckMit(basis, L + 40, T + 40).ring;
  return {
    art: 'realistisch', titel: 'Realistisch', satz: '', parzellen: ['1'], grundstueckM2: (L + 40) * (T + 40),
    baufeld: { grundstueck: [[gross]], grundstueckM2: (L + 40) * (T + 40), grenze: [], flaeche: [[rechteckMit(basis, L + 10, T + 10).ring]], m2: 0, abzuege: [], offen: [] },
    koerper: [k], vollgeschosse: n, ziffer: { art: 'AZ', flaeche: 0, zulaessig: 0, erreicht: 0, bonus: 0, bonusText: null }, begrenzt: 'baufeld',
    gf: geschosse.reduce((s, g) => s + g.gf, 0), innen: geschosse.reduce((s, g) => s + g.innen, 0), innenFrei: 0, hnf: 0, volumen: 0, grundflaeche: L * T, annahmen: [], pruefen: [],
  };
}
