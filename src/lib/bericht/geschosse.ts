/**
 * Geschosse je Zone (Jury 19. Dezember, Lachen: Blatt Baurecht nennt für die W2 höchstens 2 Vollgeschosse, Setzung und
 * Schnitt sagten «3 Vollgeschosse und Attika»). Die drei Geschosse hat nur das Haus in der WG3; der Bericht nennt darum
 * jede Zone mit ihrer Zahl, nie das Höchste über alles.
 */
import { dachWort } from '@/lib/architekt/projekt/dach-eintragen';
import type { Baukoerper } from '@/lib/architekt/typen';

type Koerper = Pick<Baukoerper, 'zone' | 'geschosse' | 'schraegdach'>;

const satz = (n: number, dach: string) => `${n} Vollgeschoss${n === 1 ? '' : 'e'}${dach}`;

export function geschosseText(koerper: Koerper[]): string {
  if (!koerper.length) return '';
  const je = new Map<string, { n: number; dach: string }>();
  for (const k of koerper) {
    const z = k.zone ?? '', n = k.geschosse.filter(g => g.art === 'voll').length, dach = dachWort([k]);
    const alt = je.get(z);
    je.set(z, { n: Math.max(alt?.n ?? 0, n), dach: alt?.dach || dach });
  }
  const werte = [...je.values()];
  if (werte.every(w => w.n === werte[0].n && w.dach === werte[0].dach)) return satz(werte[0].n, werte[0].dach);
  return [...je.entries()].sort((x, y) => x[1].n - y[1].n).map(([z, w]) => `${z ? `${z}: ` : ''}${satz(w.n, w.dach)}`).join(', ');
}
