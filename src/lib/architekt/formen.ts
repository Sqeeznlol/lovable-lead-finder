/**
 * Häuser mit einer Form statt Blöcke (docs/hausformen.md). Eine Form ist eine Figur aus mehreren Häusern, jedes ein Rechteck, Stirn an
 * Stirn zusammengebaut: `versatz` mit je einem Treppenhaus, `fluegel` um ein gemeinsames. Hier stehen die Begriffe der Suche.
 */
import type { Rechteck } from '@/lib/architekt/geometrie';
import type { FigurSuche, FormArt } from '@/lib/architekt/figuren';

/**
 * Wie weit ein Umriss vom Block entfernt ist: Versatz an der Längsseite zur Strasse und an der zum Garten, Meter, und der Anteil, den
 * das Haus von seinem kleinsten umschliessenden Rechteck füllt. `ok`: sichtbar kein Block (Annahme, Abschnitt 2 des Bauplans).
 */
export interface Gliederung { strasse: number; garten: number; fuellt: number; ok: boolean }

export interface FormSuche extends FigurSuche {
  /** Auf welcher Seite des Hauses der Garten liegt, quer zu `richtung`. */
  vorn: 1 | -1;
  /** Breiten des Treppenhauses, die in Frage kommen, Meter. */
  kernBreiten: number[];
}

export interface FormKandidat {
  art: FormArt;
  /** Die Teile, bei `fluegel` der Wirt zuerst. Eine Liste ohne feste Länge: drei Flügel folgen gleich nach der ersten Etappe. */
  rechtecke: Rechteck[];
  /** Breite des Treppenhauses, mit der gesucht ist (aus `kernBreiten`), Meter. */
  kern: number;
  wert: number;
  gliederung: Gliederung;
}
