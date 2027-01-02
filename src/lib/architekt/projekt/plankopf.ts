/**
 * Plankopf, Plannummer, Inhaltsseite und Reihenfolge des Plansets wie in echten Planunterlagen (Lücken 3 und 4,
 * docs/smart-architekt.md; architekt-wissen «Aus echten Plänen», Planset 1 bis 4):
 *
 *   Reihenfolge: Inhalt, Situation, Grundrisse von unten nach oben (UG, EG, OG, Attika), Dachaufsicht, Schnitte,
 *   Ansichten, Fassadenschnitt, Umgebung, Kennzahlen (BPB S. 2-3, 18-27; BP200 S. 2-8; BP100 S. 2; VP S. 1-6).
 *   Plannummer Projekt.Haus.Phase.Typ+Lauf, Typ-Hunderter fest: 1 Grundriss, 2 Schnitt, 3 Ansicht, 4 Detail
 *   (BB alle Blätter; BP100 S. 4-27); Phase SIA 31 Vorprojekt. Situation, Umgebung, Kennzahlen: Typ 0.
 *   Plankopf: Phase, Objekt mit Adresse, Planinhalt, Massstab, Plannummer, Datum, Format, «±0.00 = … m ü. M.»,
 *   Kataster-Nr., Bauherrschaft leer (BB S. 2-9; BP100 S. 4).
 */
import { istGast } from './gast';
import { huelleFrei } from '@/lib/architekt/huelle-frei';
import { gruppenVon } from './sprache';
import type { Bauprojekt } from './typen';

export const PHASE = { nr: 31, text: 'Vorprojekt (SIA 112, Phase 31)' };
export type BlattArt = 'inhalt' | 'situation' | 'grundriss' | 'dach' | 'schnitt' | 'ansicht' | 'detail' | 'umgebung' | 'kennzahlen';
const TYP: Record<BlattArt, number> = { inhalt: 0, situation: 0, grundriss: 1, dach: 1, schnitt: 2, ansicht: 3, detail: 4, umgebung: 0, kennzahlen: 0 };

export interface Blatt { nr: string; art: BlattArt; inhalt: string; massstab: string; haus?: number; geschoss?: number; seite?: string; schnitt?: 'A' | 'B'; gruppe: string }

/** «P-A.31.101»: Projekt, Haus (A, B …), Phase, Typ und Lauf. */
export function plannummer(haus: number | null, art: BlattArt, lauf: number): string {
  const h = haus == null ? '0' : String.fromCharCode(65 + haus);
  return `P-${h}.${PHASE.nr}.${TYP[art]}${String(lauf).padStart(2, '0')}`;
}

/** Die Blätter des Plansets in der Reihenfolge echter Pläne. */
export function planfolge(p: Bauprojekt): Blatt[] {
  const out: Blatt[] = [], frei = huelleFrei(p);
  const lauf: Record<string, number> = {};
  const add = (b: Omit<Blatt, 'nr'>) => {
    const key = `${b.haus ?? '-'}-${TYP[b.art]}`;
    lauf[key] = (lauf[key] ?? 0) + 1;
    out.push({ ...b, nr: plannummer(b.haus ?? null, b.art, lauf[key]) });
  };
  // Zusammengebaute Häuser sind ein Gebäude mit einem Dach: eine Dachaufsicht, ein Blatt Ansichten.
  const gruppen = gruppenVon(p.haeuser), gebaeude = (i: number) => gruppen[i].map(j => p.haeuser[j].name).join(' und ');
  add({ art: 'inhalt', inhalt: 'Inhaltsverzeichnis', massstab: 'o. M.', gruppe: 'Übersicht' });
  add({ art: 'situation', inhalt: 'Situation', massstab: '1:500', gruppe: 'Architektur' });
  p.haeuser.forEach((h, i) => {
    [...h.grundrisse].sort((a, b) => a.geschoss.von - b.geschoss.von).forEach(g => add({ art: 'grundriss', inhalt: `${h.name} Grundriss ${g.geschoss.name}`, massstab: '1:200', haus: i, geschoss: h.grundrisse.indexOf(g), gruppe: 'Architektur' }));
    if (frei && gruppen[i][0] === i) add({ art: 'dach', inhalt: `${gebaeude(i)} Dachaufsicht`, massstab: '1:200', haus: i, gruppe: 'Architektur' });
  });
  p.haeuser.forEach((h, i) => {
    if (i === 0) add({ art: 'schnitt', inhalt: `${h.name} Schnitt A–A`, massstab: '1:200', haus: i, schnitt: 'A', gruppe: 'Architektur' });
    // Der Flügel hat kein eigenes Treppenhaus: sein B–B ist der des Haupthauses, ein Blatt dafür wäre leer.
    if (!istGast(h.koerper)) add({ art: 'schnitt', inhalt: `${h.name} Schnitt B–B durch das Treppenhaus`, massstab: '1:200', haus: i, schnitt: 'B', gruppe: 'Architektur' });
  });
  if (frei) p.haeuser.forEach((_, i) => gruppen[i][0] === i && add({ art: 'ansicht', inhalt: `${gebaeude(i)} Ansichten`, massstab: '1:200', haus: i, gruppe: 'Architektur' }));
  add({ art: 'detail', inhalt: 'Fassadenschnitt mit Aufbauten', massstab: '1:20', haus: 0, gruppe: 'Details' });
  add({ art: 'umgebung', inhalt: 'Umgebung', massstab: '1:500', gruppe: 'Konzepte' });
  add({ art: 'kennzahlen', inhalt: 'Kennzahlen, Wohnungen, Befunde', massstab: 'o. M.', gruppe: 'Konzepte' });
  return out;
}

export interface PlankopfFelder { phase: string; objekt: string; inhalt: string; massstab: string; nr: string; datum: string; format: string; hoehe: string; kataster: string; bauherrschaft: string }

/** Die Felder des Plankopfs. `kote`: EG-Boden in m ü. M.; `parzellen`: Kataster-Nr.; `datum`: Monat Jahr. */
export function plankopf(b: Blatt, objekt: string, kote: number | null, parzellen: string[], datum: Date): PlankopfFelder {
  const monat = datum.toLocaleDateString('de-CH', { month: 'long', year: 'numeric' });
  return {
    phase: PHASE.text, objekt, inhalt: b.inhalt, massstab: b.massstab, nr: b.nr, datum: monat, format: 'A3 quer',
    hoehe: kote == null ? '±0.00 = EG-Boden (Höhe offen)' : `±0.00 = ${kote.toFixed(2)} m ü. M.`,
    kataster: parzellen.length ? `Kat.-Nr. ${parzellen.join(', ')}` : 'Kat.-Nr. offen', bauherrschaft: '',
  };
}
