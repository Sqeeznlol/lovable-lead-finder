/**
 * Geschosse je Zone (Jury 19. Dezember, Lachen: Blatt Baurecht nennt für die W2 höchstens 2 Vollgeschosse, Setzung und
 * Schnitt sagten «3 Vollgeschosse und Attika»). Die drei Geschosse hat nur das Haus in der WG3; der Bericht nennt darum
 * jede Zone mit ihrer Zahl, nie das Höchste über alles.
 */
interface Koerper { zone?: string | null; geschosse: { art: string }[] }

const satz = (n: number, attika: boolean) => `${n} Vollgeschoss${n === 1 ? '' : 'e'}${attika ? ' und Attika' : ''}`;

export function geschosseText(koerper: Koerper[]): string {
  if (!koerper.length) return '';
  const je = new Map<string, { n: number; attika: boolean }>();
  for (const k of koerper) {
    const z = k.zone ?? '', n = k.geschosse.filter(g => g.art === 'voll').length, a = k.geschosse.some(g => g.art === 'attika');
    const alt = je.get(z);
    je.set(z, { n: Math.max(alt?.n ?? 0, n), attika: (alt?.attika ?? false) || a });
  }
  const werte = [...je.values()];
  if (werte.every(w => w.n === werte[0].n && w.attika === werte[0].attika)) return satz(werte[0].n, werte[0].attika);
  return [...je.entries()].sort((x, y) => x[1].n - y[1].n).map(([z, w]) => `${z ? `${z}: ` : ''}${satz(w.n, w.attika)}`).join(', ');
}
