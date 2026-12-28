/**
 * Gestaltungs- und Quartierpläne auf der Parzelle für den Bericht, auch im Verfahren (neunte Abnahme, 27. Dezember: der Gestaltungsplan in Auflage an der
 * Kehlhofstrasse 22 stand auf der Seite, im Bericht mit keinem Wort). Dieselben Festlegungen und dieselben Wörter wie die Tafel «Was die Form bestimmt»
 * (architekt/grundlage.ts); im Kanton Schwyz stehen sie im ÖREB-Auszug, den der Bericht nicht lädt.
 */
import { SONDERNUTZUNG, statusWort } from '@/lib/architekt/grundlage';
import type { Lage } from '@/lib/architekt/typen';

export interface Sondernutzung { satz: string; /** Pläne, die noch nicht gelten. */ verfahren: string[]; quelle: string }
export function sondernutzungImBericht(lage: Pick<Lage, 'festlegungen' | 'luecken' | 'kanton'>): Sondernutzung | null {
  if (lage.kanton === 'SZ') return { satz: 'Ob ein Gestaltungsplan gilt, steht im ÖREB-Auszug des Kantons Schwyz; hier nicht geladen.', verfahren: [], quelle: 'ÖREB-Auszug des Kantons Schwyz' };
  const quelle = 'amtlich · ÖREB des Kantons Zürich, überlagernde Festlegungen und Quartierpläne auf der Parzelle';
  if (lage.luecken.some(l => /überlagernde Festlegungen/i.test(l))) return { satz: 'Ob ein Gestaltungsplan gilt, ist nicht geladen.', verfahren: [], quelle };
  const da = lage.festlegungen.filter(f => SONDERNUTZUNG.test(f.text)), kurz = (t: string | null | undefined) => statusWort(t).replace(/, noch nicht rechtskräftig$/, '');
  if (!da.length) return null;
  const gilt = [...new Set(da.filter(f => !statusWort(f.rechtsstatus)).map(f => f.text))], verfahren = [...new Set(da.filter(f => statusWort(f.rechtsstatus)).map(f => `${f.text} (${kurz(f.rechtsstatus)})`))];
  return { satz: [gilt.length ? `Es gilt: ${gilt.join(', ')}.` : '', verfahren.length ? `Noch nicht rechtskräftig: ${verfahren.join(', ')}. Beim Bauamt klären, ob das Projekt schon jetzt eingeschränkt ist.` : ''].filter(Boolean).join(' '), verfahren, quelle };
}
