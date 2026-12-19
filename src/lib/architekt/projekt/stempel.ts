/**
 * Der Raumstempel wie in der Baueingabe (architekt-wissen «Aus echten Plänen», Grundriss 2 und 3; Beleg RP S. 18,
 * 26; BPB S. 19-21; BP100 S. 5, 7; BB S. 3-4): Raumnummer (Wohnung.Raum), Name, Fläche mit zwei Stellen, FF
 * (Fensterfläche) und RH (lichte Höhe), dazu die Prüfung FF/BF ≥ 10 % nach § 302 Abs. 2 PBG für Wohn- und
 * Schlafräume. Auch Treppenhaus, Lift und Schacht haben einen Stempel mit Fläche.
 *
 * Lichte Höhe: Geschosshöhe weniger Decke 0.30 m (wand.ts, DECKE); Mindestmass 2.40 m in Vollgeschossen
 * (§ 304 PBG), als Annahme geprüft.
 */
import { DECKE_DICKE } from './wand';
import type { Raum } from './typen';

export const FF_ANTEIL = 0.1;
export const RH_MIN = 2.4;
export interface Raumstempel { nr: string; name: string; flaeche: string; ff: number | null; rh: number; anteil: number | null; ok: boolean | null }

const zwei = (n: number) => n.toLocaleString('de-CH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const wohnraum = (r: Raum) => r.art === 'wohnen' || r.art === 'zimmer';

/** `wohnung`: Kurzname wie «EG-1» (Kern: «TH»), `lauf` ab 1. */
export function raumstempel(r: Raum, wohnung: string, lauf: number, geschosshoehe: number): Raumstempel {
  const ff = r.fenster.length ? Math.round(r.fenster.reduce((s, f) => s + f.flaeche, 0) * 100) / 100 : null;
  const anteil = wohnraum(r) ? (ff ?? 0) / Math.max(0.01, r.m2) : null;
  return {
    nr: `${wohnung}.${String(lauf).padStart(2, '0')}`, name: r.name, flaeche: `${zwei(r.m2)} m²`,
    ff, rh: Math.round((geschosshoehe - DECKE_DICKE) * 100) / 100, anteil,
    ok: anteil == null ? null : anteil >= FF_ANTEIL - 1e-9,
  };
}
export const stempelText = (s: Raumstempel) => [`${s.nr} ${s.name}`, s.flaeche, `${s.ff != null ? `FF ${zwei(s.ff)} m² · ` : ''}RH ${zwei(s.rh)} m`, s.anteil != null ? `FF/BF ${Math.round(s.anteil * 100)} % ${s.ok ? '≥' : '<'} 10 %` : null].filter((x): x is string => !!x);
/** Kurzname der Wohnung aus ihrer Nummer («A EG-1» → «EG-1»). */
export const wohnungKurz = (nr: string) => nr.split(' ').slice(1).join(' ') || nr;
