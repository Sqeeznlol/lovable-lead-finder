/**
 * Die eingelesenen Bauordnungen als Daten, eine Datei je Gemeinde (`src/data/bauordnungen/zh/<BFS>.json`).
 * Warum Dateien statt Code: jede weitere Gemeinde kommt mit `tools/bzo-einlesen` als Rohfassung, ein Leser füllt
 * sie aus, ein zweiter prüft sie mit `tools/bzo-pruefen` gegen den Text. Erst dann steht `status.stufe` auf
 * «gegengeprueft» und die Studie rechnet mit ihren Abständen (CLAUDE.md: eingelesen erst nach Gegenprüfung).
 */
import type { Bzo } from '@/lib/bzo';
import kloten from '@/data/bauordnungen/zh/62.json';
import buelach from '@/data/bauordnungen/zh/53.json';
import maur from '@/data/bauordnungen/zh/195.json';
import zuerich from '@/data/bauordnungen/zh/261.json';
import winterthur from '@/data/bauordnungen/zh/230.json';
import uster from '@/data/bauordnungen/zh/198.json';
import staefa from '@/data/bauordnungen/zh/158.json';
import horgen from '@/data/bauordnungen/zh/295.json';

export interface Pruefstand {
  /** «roh»: nur angelegt; «eingelesen»: ein Leser; «gegengeprueft»: ein zweiter Leser hat jede Angabe gefunden. */
  stufe: 'roh' | 'eingelesen' | 'gegengeprueft';
  /** Wie viele Angaben gegengeprüft sind. */
  angaben: number;
  /** Wofür die Prüfung gilt (alle Wohnzonen, nur Q-Zonen …). */
  geltung: string;
  quelle?: string;
}

export interface Bauordnung extends Bzo {
  bfs: number;
  /** Dokument im ÖREB-Kataster (oerebdocs.zh.ch/getDoc?docid=…). */
  dokumentId: number;
  /** Fassung des PBG: «alt» bis die Gemeinde harmonisiert hat (Fassung bis 28. Februar 2017). */
  pbgFassung: 'alt' | 'neu';
  status: Pruefstand;
  /** Gilt die Datei nur für einen Teil der Zonen, steht hier, wo der Rest gerechnet wird (Stadt Zürich: Q-Zonen). */
  teil?: { datei: string; zonenPraefix: string[] };
  anmerkungen?: string[];
}

export const BAUORDNUNGEN: Bauordnung[] = [kloten, buelach, maur, zuerich, winterthur, uster, staefa, horgen] as unknown as Bauordnung[];
