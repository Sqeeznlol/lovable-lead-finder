/**
 * Wie die Häuser einer Variante heissen und wie viele es sind. Ein Haus mit Form ist eine Figur aus mehreren Baukörpern (docs/hausformen.md),
 * für den Leser aber ein Gebäude: «1 Haus mit zwei Flügeln», nicht «2 Häuser». Ein Doppelhaus in einer Flucht bleibt zwei Häuser, wie bisher.
 */
import type { Baukoerper } from '@/lib/architekt/typen';
import { achsen, fugenVon } from './index';
import { gaesteVon, istGast, trakteVon, wirtVon } from './gast';

const ZAHL = ['null', 'einem', 'zwei', 'drei', 'vier', 'fünf', 'sechs'];
/** Allein «Haus», sonst mit Buchstabe; Haupthaus und Flügel an einer Treppe heissen «Flügel A» und «Flügel B». */
export const hausName = (koerper: Pick<Baukoerper, 'erschliessung'>[], i: number): string => (koerper.length > 1 ? `${koerper[i]?.erschliessung ? 'Flügel' : 'Haus'} ${'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i] ?? i + 1}` : 'Haus');
/** «Flügel A und B», «Haus A, B und C»: gleiche Art einmal genannt. */
export function namenZusammen(namen: string[]): string {
  const art = new Map<string, string[]>();
  for (const n of namen) { const [a, b] = n.split(' '); art.set(a, [...(art.get(a) ?? []), ...(b ? [b] : [])]); }
  const und = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} und ${l[l.length - 1]}` : l[0] ?? '');
  return und([...art].map(([a, l]) => `${a}${l.length ? ` ${und(l)}` : ''}`));
}

/** Stirn an Stirn gebaut, aber verschieden tief oder in einer anderen Flucht: zusammen ein Haus mit Versatz. */
function versetztAn(a: Baukoerper, b: Baukoerper): boolean {
  if (Math.abs(Math.sin(a.richtung - b.richtung)) > 0.01 || !fugenVon(a, [b]).some(f => f.seite === 'anfang' || f.seite === 'ende')) return false;
  const { ey } = achsen(a), quer = (b.mitte[0] - a.mitte[0]) * ey[0] + (b.mitte[1] - a.mitte[1]) * ey[1];
  return Math.abs(a.tiefe - b.tiefe) > 0.05 || Math.abs(quer) > 0.05;
}
export interface Gebaeude { teile: number[]; art: 'haus' | 'fluegel' | 'versatz' }
/** Alles, was an diesem Haus hängt: Flügel an seiner Treppe, Trakte an seinen Wohnungen und an denen der Flügel. */
const anhang = (k: Baukoerper, alle: Baukoerper[]): Baukoerper[] => [...gaesteVon(k, alle).flatMap(g => [g, ...trakteVon(g, alle)]), ...trakteVon(k, alle)];
/** Die Baukörper nach Gebäuden: Haupthaus mit Flügeln, versetztes Haus, jedes andere für sich. */
export function gebaeudeVon(koerper: Baukoerper[]): Gebaeude[] {
  const aus: Gebaeude[] = [], weg = new Set<number>();
  koerper.forEach((k, i) => {
    if (weg.has(i) || (istGast(k) && wirtVon(k, koerper))) return;
    // Stösst ein Haus mit eigenem Treppenhaus an, gehört es mit allem, was an ihm hängt, zum selben Gebäude.
    const gaeste = anhang(k, koerper).map(o => koerper.indexOf(o)), hier = [k, ...gaeste.map(j => koerper[j])], neben = koerper.flatMap((o, j) => (j > i && !weg.has(j) && !gaeste.includes(j) && !istGast(o) && (gaeste.length || o.erschliessung ? [o, ...anhang(o, koerper)].some(a => hier.some(b => versetztAn(b, a))) : versetztAn(k, o)) ? [j, ...anhang(o, koerper).map(x => koerper.indexOf(x))] : []));
    for (const j of [...gaeste, ...neben]) weg.add(j);
    aus.push({ teile: [i, ...gaeste, ...neben], art: gaeste.length ? 'fluegel' : neben.length ? 'versatz' : 'haus' });
  });
  return aus;
}
/** «2 Häuser», «1 Haus mit zwei Flügeln», «3 Häuser, eines mit zwei Flügeln»; `dativ`: «in einem Haus», «in 3 Häusern». `zahl`: wie die Anzahl dasteht. */
export function gebaeudeText(koerper: Baukoerper[], o: { dativ?: boolean; zahl?: (n: number) => string } = {}): string {
  const g = gebaeudeVon(koerper), n = g.length, form = g.filter(x => x.art !== 'haus'), was = form[0] && (form[0].art === 'fluegel' ? `mit ${ZAHL[form[0].teile.length] ?? form[0].teile.length} Flügeln` : `aus ${ZAHL[form[0].teile.length] ?? form[0].teile.length} versetzten Teilen`);
  return `${(o.zahl ?? (o.dativ && n === 1 ? () => 'einem' : String))(n)} ${n === 1 ? 'Haus' : o.dativ ? 'Häusern' : 'Häuser'}${was ? (n === 1 ? ` ${was}` : `, eines ${was}`) : ''}`;
}
