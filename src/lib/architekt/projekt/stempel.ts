/**
 * Der Raumstempel wie in der Baueingabe (architekt-wissen «Aus echten Plänen», Grundriss 2 und 3; Beleg RP S. 18,
 * 26; BPB S. 19-21; BP100 S. 5, 7; BB S. 3-4): Raumnummer (Wohnung.Raum), Name, Fläche mit zwei Stellen, FF
 * (Fensterfläche) und RH (lichte Höhe), dazu die Prüfung FF/BF ≥ 10 % nach § 302 Abs. 2 PBG für Wohn- und
 * Schlafräume. Auch Treppenhaus, Lift und Schacht haben einen Stempel mit Fläche.
 *
 * Lichte Höhe: Geschosshöhe weniger Decke 0.30 m (wand.ts, DECKE). Mindestmass 2.40 m, in Kernzonen 2.30 m, gemessen
 * von OK fertigem Boden bis UK fertiger Decke: PBG ZH § 304 Abs. 1 bis 3 (neue Fassung) und § 304 alte Fassung, im
 * Wortlaut nachgelesen in docs/architekt-wissen.md Z. 20 bis 22 (Quelle zhlex 700.1). Die Decke als 0.30 m ist Annahme.
 *
 * Tageslicht knapp (Jury 19. Dezember: «11 % gegen 10 % ist zulässig, für eine Bauherrschaft aber ein
 * Gesprächspunkt»): unter 12 % steht die Prüfung gelb.
 */
import { DECKE_DICKE } from './wand';
import type { Raum } from './typen';

export const FF_ANTEIL = 0.1;
export const RH_MIN = 2.4;
export const FF_KNAPP = 0.12;
export const RH_QUELLE = 'PBG ZH § 304 (lichte Höhe 2.40 m, Kernzone 2.30 m)';
export interface Raumstempel { nr: string; name: string; flaeche: string; ff: number | null; rh: number; anteil: number | null; ok: boolean | null; /** Erfüllt, aber unter 12 %. */ knapp: boolean }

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
    knapp: anteil != null && anteil >= FF_ANTEIL - 1e-9 && anteil < FF_KNAPP - 1e-9,
  };
}
export const stempelText = (s: Raumstempel) => [`${s.nr} ${s.name}`, s.flaeche, `${s.ff != null ? `FF ${zwei(s.ff)} m² · ` : ''}RH ${zwei(s.rh)} m`, s.anteil != null ? `FF/BF ${Math.round(s.anteil * 100)} % ${s.ok ? '≥' : '<'} 10 %${s.knapp ? ' (knapp)' : ''}` : null].filter((x): x is string => !!x);
/** Kurzname der Wohnung aus ihrer Nummer («A EG-1» → «EG-1»). */
export const wohnungKurz = (nr: string) => nr.split(' ').slice(1).join(' ') || nr;

/**
 * Recht des Kantons der Parzelle (Jury 19. Dezember, Lachen: «PBG ZH § 304» und «§ 255» standen auf einer Schwyzer
 * Parzelle). Die lichte Höhe ist nur im Zürcher PBG gelesen; anderswo steht das Zürcher Mass als Annahme.
 */
export function rhQuelle(kanton: string | null | undefined): string {
  return !kanton || kanton === 'ZH' ? RH_QUELLE.split(' (')[0] : `Mindestmass ${kanton} nicht eingelesen, Annahme`;
}
/** Was die Ziffer im Attika und Untergeschoss frei lässt: ZH § 255 PBG, SZ Art. 9 Abs. 2 und 3 PBR. */
export function freiTitel(kanton: string | null | undefined): string {
  if (!kanton || kanton === 'ZH') return 'Frei nach § 255 PBG';
  if (kanton === 'SZ') return 'Frei nach Art. 9 PBR';
  return 'Frei (Annahme)';
}
