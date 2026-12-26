/**
 * Stehen Ansichten, Axonometrie, Dachaufsicht und 3D-Modell dieses Projekts da? Nur mit offener Weiche (huelle-weiche.ts) und
 * bestandener Freigabe des Projekts (freigabe.ts). Seite, Planset und Bericht fragen nur hier.
 */
import { HUELLE_GEPRUEFT } from './huelle-weiche';
import type { Bauprojekt } from './projekt/typen';

export const huelleFrei = (p: Pick<Bauprojekt, 'freigabe'> | null | undefined): boolean => HUELLE_GEPRUEFT && !!p?.freigabe?.frei;

/** Der Satz an der Stelle der Bilder; null, wenn sie dastehen. */
export function huelleSatz(p: Pick<Bauprojekt, 'freigabe'> | null | undefined): string | null {
  if (huelleFrei(p)) return null;
  if (!HUELLE_GEPRUEFT) return 'Ansichten und Axonometrie sind in Überarbeitung.';
  return `Ansichten und Axonometrie dieser Variante sind nicht freigegeben. ${p?.freigabe ? p.freigabe.gruende.map(g => g.satz).join(' ') : 'Ihre Zeichnungen sind nicht nachgemessen.'}`;
}
