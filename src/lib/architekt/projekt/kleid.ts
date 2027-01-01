/**
 * Das Kleid eines Hauses: seine Oberfläche, nicht seine Wand. Dicke, Aufbau und U-Wert bleiben die der Aussenwand des Projekts
 * (wand.ts), darum ändert ein Kleid weder Flächen noch Abstände. Stoff und Farbe sind erfunden: wo sie gezeigt werden, steht Annahme.
 */
import type { WandArt } from './wand';

export interface Kleid {
  /** Der Stoff, den die Zeichnungen zeigen; er darf von der Aussenwand des Projekts abweichen. */
  stoff: WandArt;
}
