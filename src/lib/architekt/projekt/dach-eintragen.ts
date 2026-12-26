/**
 * Das Dach des Projekts in die Volumenstudie eintragen (24. Dezember): die Studie setzt über den Vollgeschossen ein
 * zurückversetztes Attika. Plant das Projekt nach den Nachbarn ein Schrägdach, sagten Titel, Lageplan und Schnitt A–A
 * weiter «Attika», während Grundriss und Schnitt B–B ein Dachgeschoss zeigten.
 */
import type { Baukoerper, Variante } from '../typen';
import type { Bauprojekt } from './typen';

export function dachEintragen(v: Variante, p: Pick<Bauprojekt, 'haeuser'>): void {
  for (const h of p.haeuser) {
    const g = h.gestalt;
    if (!g || g.dach === 'flach' || !g.neigung) continue;
    const dach = { art: g.dach, neigung: g.neigung, bewohnt: h.grundrisse.some(x => x.dachraum && x.wohnungen.length > 0) };
    // Am Hang trägt das Projekt eine Kopie des Körpers (mit den Hauszugängen): beide bekommen das Dach.
    h.koerper.schraegdach = dach;
    for (const k of v.koerper) if (k.mitte === h.koerper.mitte) k.schraegdach = dach;
  }
  if (!v.koerper.some(k => k.schraegdach)) return;
  v.satz = v.satz.replace(/( Vollgeschoss(?:en)?) und Attika(?:, wo das Haus tief genug ist)?/, `$1${dachWort(v.koerper)}`);
  // Den Rücksprung gibt es nur, wo noch ein Attika steht.
  if (!v.koerper.some(k => mitAttika(k))) v.pruefen = v.pruefen.filter(s => !s.startsWith('Das Attikageschoss springt'));
}

/** Steht über den Vollgeschossen ein Attika? Unter dem Schrägdach nicht (Quartiererhaltungszonen: `unterDach`, huelle-q.ts). */
export const mitAttika = (k: Pick<Baukoerper, 'geschosse' | 'schraegdach'>) => !k.schraegdach && k.geschosse.some(g => g.art === 'attika' && !g.unterDach);

const NAME = { sattel: 'Satteldach', walm: 'Walmdach' } as const;

/** « und Attika», « und Dachgeschoss», « unter einem Satteldach» (Estrich), « unter Schrägdächern» oder leer: was über den Vollgeschossen liegt. */
export function dachWort(koerper: Pick<Baukoerper, 'geschosse' | 'schraegdach'>[]): string {
  const dg = Math.max(0, ...koerper.map(k => k.geschosse.filter(g => g.unterDach).length));
  if (dg) return ` und ${dg === 1 ? 'Dachgeschoss' : `${dg} Dachgeschosse`}`;
  const n = koerper.length, schraeg = koerper.filter(k => k.schraegdach), attika = koerper.filter(mitAttika).length;
  if (n > 0 && attika === n) return ' und Attika';
  if (!schraeg.length) return '';
  if (schraeg.every(k => k.schraegdach!.bewohnt) && schraeg.length === n) return ' und Dachgeschoss';
  if (schraeg.length < n) return ', teils unter Schrägdach';
  return n === 1 ? ` unter einem ${NAME[schraeg[0].schraegdach!.art]}` : ' unter Schrägdächern';
}
