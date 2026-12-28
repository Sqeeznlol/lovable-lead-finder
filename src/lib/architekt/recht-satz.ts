/**
 * Was am gezeichneten Haus nicht zulässig ist, für den Titel (27. Dezember 2026): «Baumasse 5'201 statt höchstens 4'511 m³». Gemessen wird in
 * rechtspruefung.ts, hier stehen nur die Wörter. Bis dahin nannte der Titel die Fläche eines Hauses, das die Baubehörde ablehnt, und die
 * Prüfliste hakte es ab.
 */
import type { Bauprojekt } from './projekt/typen';
import type { RechtMass } from './rechtspruefung';

const de = (n: number, s = 0) => n.toLocaleString('de-CH', { minimumFractionDigits: s, maximumFractionDigits: s });
const kurz = (m: RechtMass): string => {
  const s = m.einheit === 'm' ? 2 : 0;
  return `${m.regel === 'Untergeschoss' ? 'Keller über dem Boden' : m.regel} ${de(m.ist, s)} statt ${m.art === 'mindestens' ? 'mindestens' : 'höchstens'} ${de(m.soll, s)} ${m.einheit}`;
};

/** Der Titel eines Hauses, das ein gemessenes Mass verletzt; null, wo es alle hält oder nichts gemessen ist. `keine`: keine Variante ist empfohlen. */
export function rechtTitel(p: Pick<Bauprojekt, 'recht'> | null | undefined, keine: boolean): string | null {
  const schlecht = [...new Map((p?.recht ?? []).filter(m => !m.ok).map(m => [m.regel, m])).values()];
  if (!schlecht.length) return null;
  return `${keine ? 'Kein zulässiger Vorschlag' : 'So nicht zulässig'}: ${schlecht.slice(0, 2).map(kurz).join(', ')}${schlecht.length > 2 ? ` und ${schlecht.length - 2} weitere${schlecht.length === 3 ? 's' : ''}` : ''}`;
}
