/**
 * Die zwei Fassungen des Aui-Berichts (docs/aui-marke.md, Abschnitt 4), von Julian am 19. Dezember bestätigt
 * («Richtung stimmt»): «Investoren» mit rund 14 Seiten und Anhang, «Verkauf» mit rund 8 Seiten ohne Anhang.
 *
 * Hier steht nur, welche Blätter in welcher Folge kommen; was darauf steht, zeigt
 * `components/bericht/Seiten.tsx`. Die Zahl der Blätter ist fest, damit ein Druck nachzählbar ist (Test).
 */
import { huelleFrei } from '@/lib/architekt/huelle-frei';
import { gebaeudeVon } from '@/lib/architekt/projekt/namen';
import type { Haus } from '@/lib/architekt/projekt/typen';
import type { Bericht } from './index';

/**
 * «Nachweise» ist der Anhang der Investorenfassung als eigenes Dokument (Jury 19. Dezember: 24 bis 28 Seiten gegen
 * 18 bei OBERSEE; die Investorin liest 14 Blätter, wer prüft, bekommt die Nachweise dazu).
 */
export type Fassung = 'investoren' | 'verkauf' | 'nachweise';
export const FASSUNGEN: Record<Fassung, string> = { investoren: 'Investoren', verkauf: 'Verkauf', nachweise: 'Nachweise' };

/**
 * Von welchen Häusern das Regelgeschoss ein Blatt bekommt: vom ersten; hat das Haus eine Form, von jedem seiner Teile (1. Januar 2027: vom Haus
 * mit Flügel an der Lindengartenstrasse stand nur das Haupthaus da, die Wohnungen im Flügel fehlten).
 */
export const regelHaeuser = (p: Bericht['projekt']): Haus[] => { if (!p) return []; const g = gebaeudeVon(p.haeuser.map(h => h.koerper)).find(x => x.art !== 'haus'); return g ? g.teile.map(i => p.haeuser[i]) : p.haeuser.slice(0, 1); };

/** Hauptteil der Investorenfassung, in dieser Folge; die Ansichten nur, wo sie freigegeben sind (freigabe.ts). */
export const investoren = (b: Pick<Bericht, 'projekt'>) => [
  'Deckblatt', 'Zusammenfassung', 'Lage', 'Baurecht', 'Setzung', 'Ausnützung', 'Varianten', 'Würdigung', 'Eingepasst und Bestand', 'Schnitt A–A',
  ...(huelleFrei(b.projekt) ? ['Ansichten' as const] : []), 'Wohnungen', 'Kennzahlen', 'Regelgeschoss', ...regelHaeuser(b.projekt).slice(1).map(() => 'Regelgeschoss' as const), 'Kosten', 'Termine', 'Risiken', 'Energie', 'Wirtschaftlichkeit', 'Freigabepunkte',
] as const;

/** Die Nachweise zur Investorenfassung: alles Prüfmaterial (Regel 7). Lange Listen laufen über mehrere Blätter. */
export const ANHANG = [
  'Baurecht im Einzelnen', 'Baufeld und Ausnützung je Geschoss', 'Wohnungsliste', 'Preisverteilung',
  'Befunde, Chancen und Risiken', 'Fassadenschnitt und Wandaufbau', 'Markt und Sensitivität', 'Annahmen und Offenes', 'Quellen',
] as const;

export const VERKAUF = ['Titelbild', 'Lage', 'Projekt', 'Wohnungen 1', 'Wohnungen 2', 'Ausstattung', 'Preisliste', 'Umgebung', 'Kontakt'] as const;

/** Ohne Tims Freigabe steht im Verkauf weder Preis noch Platzhalter, nur dieser Satz beim Kontakt. */
/** Preise im Verkauf auf so viele Franken gerundet (Jury 19. Dezember: «CHF 807'792» wirkt falsch genau). */
export const PREIS_RUNDUNG = 10_000;
export const preisGerundet = (x: number) => Math.round(x / PREIS_RUNDUNG) * PREIS_RUNDUNG;
export const PREISE_AUF_ANFRAGE = 'Preise auf Anfrage';

/** Zeilen je Blatt: Hauptteil höchstens 8 (Regel 5), Anhang dichter. */
export const ZEILEN_HAUPT = 8;
export const ZEILEN_ANHANG = 16;
/** Höchstens so viele Wörter Fliesstext je Blatt (Regel 4). */
export const WOERTER = 60;

export const preisFreigegeben = (b: Pick<Bericht, 'kalkulation'>) => !!b.kalkulation?.preisFreigegeben;

/** Der Verkauf zeigt eine Preisliste nur mit Tims Freigabe und nur, wo sie zu den gezeichneten Wohnungen gehört. */
export const preiseZeigen = (b: Pick<Bericht, 'kalkulation' | 'preise'>) => preisFreigegeben(b) && b.preise.length > 0;

/** Eine Liste in Stücke für Blätter. Leer gibt ein leeres Stück, damit das Blatt mit einem Satz dasteht. */
export function stuecke<T>(liste: T[], je: number): T[][] {
  if (!liste.length) return [[]];
  const aus: T[][] = [];
  for (let i = 0; i < liste.length; i += je) aus.push(liste.slice(i, i + je));
  return aus;
}

/** Wie `stuecke`, aber nach der Höhe: ein Stück endet, bevor `hoehe` seiner Zeilen über `platz` liegt oder es `je` Zeilen hat. */
export function stueckeNachHoehe<T>(liste: T[], je: number, platz: number, hoehe: (teil: T[]) => number): T[][] {
  const aus: T[][] = [[]];
  for (const x of liste) { const t = aus[aus.length - 1]; if (t.length && (t.length >= je || hoehe([...t, x]) > platz)) aus.push([x]); else t.push(x); }
  return aus;
}

/** Fussnoten je Blatt im Anhang «Quellen» (zwei Spalten, 8 pt). */
export const QUELLEN_JE_BLATT = 24;

/** So viele Blätter hat der Verkauf: acht, mit Tims Freigabe dazu die Preisliste. */
export const verkaufBlaetter = (b: Pick<Bericht, 'kalkulation' | 'preise'>) => VERKAUF.length - (preiseZeigen(b) ? 0 : 1);

/**
 * Bilder der Visualisierung (`src/lib/architekt/visualisierung/`) im Bericht. Aus seit dem 19. Dezember (Julian:
 * «Bilder vorerst weglassen»): die 3D-Bilder sehen noch nach Modell aus. Titel ist dann das Luftbild mit der
 * Parzelle, die übrigen Stellen Axonometrie oder Lageplan. Auf `true`, sobald die Visualisierung trägt.
 */
export const VISUALISIERUNG_IM_BERICHT = false;
