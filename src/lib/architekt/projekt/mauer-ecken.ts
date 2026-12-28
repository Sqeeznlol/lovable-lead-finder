/**
 * Stützmauern laufen um die Ecke durch (neunte Abnahme, 27. Dezember: neben der Ecke eines Parkfelds brach die Mauer 0.2 bis 0.65 m weit ab, dort stand die
 * Erde bis 1.84 m hoch senkrecht, ohne Mauer). Die Linie einer Mauer rückt neben dem Belag um ihre halbe Dicke hinaus; der gerade Strich zurück auf den
 * Absatz streift dann die Ecke des Belags, und die Mauer endete davor und begann dahinter neu. Hier werden solche Enden verbunden: gerade, wo es geht, sonst
 * um eine oder zwei Ecken des Belags, aber nur, wo der Boden auf dem ganzen Stück wirklich springt.
 */
import type { Punkt } from '@/lib/architekt/geometrie';
import type { Wegstueck } from '@/lib/architekt/typen';

export interface Mauerzug { l: Punkt[]; sprung: number }
type Belag = Pick<Wegstueck, 'mitte' | 'laenge' | 'tiefe' | 'richtung'>;
/** So weit liegen zwei Enden höchstens auseinander und so viel länger ist der Umweg höchstens, Meter; schärfer als `knick` biegt keine Mauer, Bogenmass. Auch ein einzelner Punkt zählt, der Rest eines kurzen Absatzes hinter der Ecke. */
const LUECKE = { weit: 1.6, umweg: 0.9, knick: 2.2 } as const;
const weit = (a: Punkt, b: Punkt) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const knick = (a: Punkt, b: Punkt, c: Punkt) => Math.abs(Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])));

/** Die Ecken eines Belags, um `luft` hinausgerückt. */
const eckenVon = (b: Belag, luft: number): Punkt[] => { const c = Math.cos(b.richtung), s = Math.sin(b.richtung), x = b.laenge / 2 + luft, y = b.tiefe / 2 + luft; return ([[x, y], [-x, y], [-x, -y], [x, -y]] as Punkt[]).map(([u, v]) => [b.mitte[0] + u * c - v * s, b.mitte[1] + u * s + v * c]); };

/**
 * `frei`: ob die Mauer zwischen zwei Punkten auf keinem Belag und in keinem Haus steht; `springt`: ob der Boden rechts eines Zugs höher
 * liegt als links.
 */
export function umDieEcken(zuege: Mauerzug[], belaege: Belag[], luft: number, frei: (a: Punkt, b: Punkt) => boolean, springt: (zug: Punkt[]) => boolean): Mauerzug[] {
  const aus = [...zuege], alleEcken = belaege.flatMap(b => eckenVon(b, luft));
  // Das Gelände zu fragen ist teuer (neben einer langen Aussentreppe liegen Dutzende Ecken): jede Ecke, jede Strecke und jeder Zug einmal.
  const gemerkt = (m: Map<string, boolean>, l: Punkt[], f: () => boolean) => { const n = l.map(q => `${q[0].toFixed(3)} ${q[1].toFixed(3)}`).join('|'); let x = m.get(n); if (x === undefined) m.set(n, x = f()); return x; };
  const freie = new Map<string, boolean>(), springen = new Map<string, boolean>(), geht = (a: Punkt, b: Punkt) => gemerkt(freie, [a, b], () => frei(a, b));
  for (let runde = 0; runde < 40; runde++) {
    const kand: { i: number; j: number; zug: Punkt[]; l: Punkt[]; mass: number }[] = [];
    for (let i = 0; i < aus.length; i++) for (let j = 0; j < aus.length; j++) {
      // Auch die beiden Enden desselben Zugs: rund um ein Parkfeld läuft die Mauer im Kreis.
      if (i === j && (aus[i].l.length < 5 || weit(aus[i].l[0], aus[i].l[aus[i].l.length - 1]) < 0.02)) continue;
      const A = aus[i].l, B = aus[j].l;
      if (weit(A[A.length - 1], B[0]) > LUECKE.weit) continue;
      const ecken = alleEcken.filter(e => weit(e, A[A.length - 1]) < LUECKE.weit && weit(e, B[0]) < LUECKE.weit && geht(e, e));
      // Auch vom vorletzten Punkt aus: der letzte liegt manchmal schon hinter der Ecke.
      for (const n of [0, 1]) for (const m of [0, 1]) {
        if (A.length - n < 1 + n || B.length - m < 1 + m) continue;
        const X = A.slice(0, A.length - n), Y = B.slice(m), a = X[X.length - 1], b = Y[0], d = weit(a, b);
        for (const z of [[], ...ecken.map(e => [e]), ...(ecken.length < 13 ? ecken.flatMap(e => ecken.filter(f => f !== e).map(f => [e, f])) : [])]) {
          const zug = [a, ...z, b], lang = zug.slice(1).reduce((s, q, k) => s + weit(zug[k], q), 0);
          if (lang > d + LUECKE.umweg) continue;
          const ganz = [...X.slice(-2, -1), ...zug, ...Y.slice(1, 2)];
          if (ganz.slice(2).some((q, k) => weit(ganz[k], ganz[k + 1]) > 0.02 && weit(ganz[k + 1], q) > 0.02 && knick(ganz[k], ganz[k + 1], q) > LUECKE.knick)) continue;
          kand.push({ i, j, zug, l: (i === j ? [...X.slice(m), ...z, Y[0]] : [...X, ...z, ...Y]).filter((q, k, l) => !k || weit(l[k - 1], q) > 0.02), mass: lang + 0.3 * (n + m) + 0.1 * z.length });
        }
      }
    }
    // Das kürzeste Stück, das frei steht und dem Absatz folgt.
    const best = kand.sort((a, b) => a.mass - b.mass).find(({ zug }) => zug.slice(1).every((q, k) => weit(zug[k], q) <= 0.05 || geht(zug[k], q)) && (zug.slice(1).reduce((s, q, k) => s + weit(zug[k], q), 0) <= 0.05 || gemerkt(springen, zug, () => springt(zug))));
    if (!best) break;
    const { i, j, l } = best;
    aus[i] = { l, sprung: Math.max(aus[i].sprung, aus[j].sprung) };
    if (i !== j) aus.splice(j, 1);
  }
  return aus.filter(x => x.l.length > 1);
}
