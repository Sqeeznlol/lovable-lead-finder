/**
 * Wie viele Befunde eines Projekts eingehalten, nicht eingehalten oder offen sind, und die wichtigsten beim Namen (neunte Abnahme, 27. Dezember: die
 * Zusammenfassung schrieb «alle 54 Befunde eingehalten», sobald keine harte Regel verletzt war; in Horgen waren 13 nicht eingehalten).
 */
import type { Befund } from '@/lib/architekt/projekt/typen';

/** Was ein Käufer zuerst wissen will, in dieser Folge; der Rest in der Folge der Studie. */
const WICHTIG = [/^Parkpl|^Abstellpl/, /Zugang über Nachbarland/, /^Weg zum Hauseingang|^Stufenloser Zugang/, /Privater Aussenraum/, /Lärmseite/, /^Wohnungsgrösse/, /^Wohnen in der Grösse/, /Möblierung/, /^Hauptnutzfläche je/, /Zufahrt/, /Sonne/];
const rang = (b: Befund) => { const i = WICHTIG.findIndex(r => r.test(b.regel)); return i < 0 ? WICHTIG.length : i; };

export interface BefundStand { alle: number; ein: number; /** Hart, und nicht eingehalten. */ verletzt: Befund[]; /** Weich, und nicht eingehalten. */ nicht: Befund[]; /** Weich, und die Studie konnte es nicht prüfen. */ offen: Befund[] }
/** Gezählt wie auf der Seite («Befunde mit Quelle · 54»): jeder Befund einmal. */
export function befundStand(befunde: Befund[]): BefundStand {
  const schlecht = befunde.filter(b => !b.ok), weich = schlecht.filter(b => !b.hart), ungeprueft = (b: Befund) => /^offen\b/i.test(b.ist);
  return { alle: befunde.length, ein: befunde.length - schlecht.length, verletzt: schlecht.filter(b => b.hart), nicht: weich.filter(b => !ungeprueft(b)), offen: weich.filter(ungeprueft) };
}
/** «41 von 54 Befunden eingehalten; 13 nicht: Parkplätze, Weg zum Hauseingang, Lärmseite und weitere.» Höchstens `namen` beim Namen. */
export function befundSatz(befunde: Befund[], namen = 3): string {
  const s = befundStand(befunde);
  const liste = (l: Befund[]) => { const n = [...new Set([...l].sort((a, b) => rang(a) - rang(b)).map(b => b.regel))]; return n.length <= namen + 1 ? n.join(', ') : `${n.slice(0, namen).join(', ')} und weitere`; };
  if (s.ein === s.alle) return `alle ${s.alle} Befunde eingehalten`;
  return [`${s.ein} von ${s.alle} Befunden eingehalten`, s.verletzt.length ? `${s.verletzt.length} verletzt: ${liste(s.verletzt)}` : '', s.nicht.length ? `${s.nicht.length} nicht: ${liste(s.nicht)}` : '', s.offen.length ? `${s.offen.length} offen: ${liste(s.offen)}` : ''].filter(Boolean).join('; ');
}
