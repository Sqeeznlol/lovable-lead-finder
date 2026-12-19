/**
 * Die Begriffe des Bauprojekts (Stufe 3 des Auitekts, docs/smart-architekt.md):
 * aus jedem Haus der Volumenstudie ein Grundriss je Geschoss mit Treppenhaus,
 * Lift und Wohnungen, wie ihn ein Architekt als erste Studie zeichnet.
 *
 * Gerechnet wird im Achssystem des Hauses, in Metern: x entlang der Fassade
 * (0 bis Länge), y quer dazu von der Rückseite (0) zur Wohnseite (Tiefe).
 * Die Wohnseite ist die Längsseite, die mehr nach Süden schaut
 * (`hauptseiteFuer`). Ins Landesnetz geht es nur einmal, mit `inLandesnetz`.
 *
 * Namen von Eigentümern kommen hier nirgends vor.
 */
import type { Flaeche, Punkt } from '@/lib/architekt/geometrie';
import type { Annahme, Baukoerper, Geschoss, Variante } from '@/lib/architekt/typen';
import type { Aussenraum } from './aussen';

/** Woher eine Regel oder ein Mass kommt, in den Stufen von docs/architekt-wissen.md. */
export type QuellenArt = 'Gesetz' | 'Norm' | 'Empfehlung' | 'Praxis' | 'Annahme';
export interface Quelle { art: QuellenArt; text: string; url?: string }

export type RaumArt = 'wohnen' | 'zimmer' | 'bad' | 'dusche' | 'reduit' | 'korridor' | 'loggia' | 'treppenhaus' | 'lift' | 'schacht' | 'technik' | 'frei';
/** SIA 416: Hauptnutzfläche, Nebennutzfläche, Verkehrsfläche, Funktionsfläche; Aussenfläche (Loggia) zählt zu keiner. */
export type Flaechenart = 'HNF' | 'NNF' | 'VF' | 'FF' | 'AF';

/** Ein Rechteck im Achssystem des Hauses. */
export interface Rechteck { x0: number; y0: number; x1: number; y1: number }

/** Eine Seite des Hauses: Rückseite, Wohnseite, Stirnseite am Anfang (x = 0) oder am Ende. */
export type Seite = 'hinten' | 'vorn' | 'anfang' | 'ende';

/**
 * Ein Fenster in der Aussenwand (oder zur Loggia): von a nach b auf der Fassadenlinie. Zur Loggia: `zu` ist die
 * Richtung vom Raum zur Loggia, `blick` die Fassade, zu der die Loggia offen ist.
 */
export interface Fenster { a: Punkt; b: Punkt; seite: Seite | 'loggia'; flaeche: number; zu?: Seite; blick?: Seite }

/**
 * Eine Tür in einer Wand. `achse` ist die Richtung der Wand ('x': waagrecht im Plan), `bei` die Mitte der
 * Öffnung entlang der Wand, `wand` die Lage der Wand quer dazu (von, bis). Das Blatt schlägt nach `auf` (+1/−1 quer zur Wand).
 */
export interface Tuer { achse: 'x' | 'y'; bei: number; wand: [number, number]; breite: number; auf: 1 | -1; ohneBlatt?: boolean }

export interface Raum {
  art: RaumArt;
  name: string;
  /** Umriss, gegen den Uhrzeigersinn; Rechtecke, wo der Raum aus mehreren besteht, vereint. */
  umriss: Punkt[];
  teile: Rechteck[];
  m2: number;
  flaechenart: Flaechenart;
  /** An welchen Fassaden der Raum liegt. */
  fassaden: Seite[];
  fenster: Fenster[];
  /** Nur Wohnen/Essen/Küche: Fläche der Küchenzone (BBV I § 36). */
  kueche?: number;
  /** Nur Wohnen/Essen/Küche: wo die Küche liegt (Zeile an ihrer Rückwand). */
  kuecheZone?: Rechteck;
  /** An welcher Kante der Küchenzone die Zeile steht; ohne: an y0. */
  kuecheAn?: 'y0' | 'y1';
  /** Nur Loggia: zu welchen Fassaden sie offen ist (über Eck zwei). */
  offen?: Seite[];
}

export interface Wohnung {
  nr: string;
  haus: string;
  geschoss: string;
  /** 2.5, 3.5 …: Zimmer plus Wohnen (1) und Essen (0.5). */
  zimmer: number;
  raeume: Raum[];
  /** SIA 416: Wohnen/Essen/Küche und Zimmer. */
  hnf: number;
  /** Bad, Dusche/WC, Reduit. */
  nnf: number;
  /** Korridor in der Wohnung. */
  vf: number;
  balkon: number;
  /** Himmelsrichtungen der Fassaden mit Wohnräumen. */
  ausrichtung: string[];
  /** Weitester Weg in der Wohnung bis zur Wohnungstür, Luftlinie, Meter (VKF 16-15 Ziff. 2.4.4). */
  fluchtweg: number;
  /** Grundrissmuster (raeume.ts): `laerm` Nebenraumschicht an der Strasse, `eck` Wohnen über Eck. */
  muster?: 'korridor' | 'ohne' | 'einbuendig' | 'laerm' | 'eck';
}

export interface Kern {
  /** Lage im Haus: von x0 bis x1, von der Rückseite bis `y1`. */
  rahmen: Rechteck;
  treppenhaus: Raum;
  /** Ohne Lift unter fünf Wohnungen im Haus (§ 239b PBG). */
  lift: Raum | null;
  nebenraeume: Raum[];
  /** Läufe der Treppe für die Zeichnung: je Lauf die Stufenkanten (Strecken) und die Lauflinie. */
  laeufe: { stufen: [Punkt, Punkt][]; lauflinie: Punkt[] }[];
  steigungen: number;
  steigung: number;
  auftritt: number;
}

export interface Befund {
  regel: string;
  /** Hart: verletzt, gilt der Plan nicht. Weich: ein Hinweis. */
  hart: boolean;
  ok: boolean;
  ist: string;
  soll: string;
  quelle: Quelle;
  /** Wo: Wohnungsnummer oder Geschoss. */
  wo?: string;
}

export interface Grundriss {
  geschoss: Geschoss;
  kurz: string;
  /** Was innerhalb der Aussenwand liegt, als Ringe (Achssystem). Im Attika mit dem Treppenhaus, wo es über den Rücksprung reicht. */
  innen: Flaeche;
  /** Aussenrand des Geschosses (mit Aussenwand). */
  aussen: Flaeche;
  /** Das Band quer zum Haus, in dem die Wohnungen liegen (innen), und die Länge innen. */
  band: Rechteck;
  kerne: Kern[];
  wohnungen: Wohnung[];
  /** Was keine Wohnung nimmt (Streifen ohne Grundriss, Bereich vor einem Treppenhaus). */
  frei: Raum[];
  /** Wände innerhalb der Aussenwand als Fläche (was zwischen den Räumen bleibt). */
  waende: Flaeche;
  /** Der tragende Teil davon: Wohnungstrennwände auf den Achsen und Wände des Treppenhauses (schwarz gezeichnet). */
  tragend: Flaeche;
  tueren: Tuer[];
  /** Was dieses Geschoss nicht unterbringt, je ein Satz. */
  hinweise: string[];
  /** Sitzplätze der Gartenwohnungen dieses Geschosses (aussen.ts), im Achssystem, mit der Seite, vor der sie liegen. */
  garten?: { nr: string; seite: Seite; sitzplatz: Rechteck }[];
}

export type Gebaeudetyp = 'zweispaenner' | 'einspaenner';

export interface Haus {
  name: string;
  koerper: Baukoerper;
  typ: Gebaeudetyp;
  typText: string;
  /** Wohnseite (y wächst dorthin) als Winkel im Landesnetz, 0 = Ost. */
  vorn: number;
  /** Achsen der tragenden Wände entlang x, Meter. */
  achsen: number[];
  grundrisse: Grundriss[];
  /** Haustyp, Dach, Attika und Fassadenordnung (sprache.ts). */
  gestalt?: import('./sprache').Hausgestalt;
}

export interface Flaechen { HNF: number; NNF: number; VF: number; FF: number; KF: number; AF: number; GF: number; innen: number }

export interface Tiefgarage {
  umriss: Punkt[];
  plaetze: number;
  noetig: number;
  reihen: { a: Punkt; b: Punkt; felder: number }[];
  rampe: { laenge: number; neigung: number };
  keller: { anzahl: number; m2: number; platz: number };
  satz: string;
}

export interface Bauprojekt {
  variante: Variante['art'];
  haeuser: Haus[];
  wohnungen: Wohnung[];
  flaechen: Flaechen;
  /** Mix nach Zimmerzahl: Anzahl je Zimmerzahl. */
  mix: { zimmer: number; anzahl: number }[];
  garage: Tiefgarage | null;
  /** Hauseingänge, Gärten und freie Fläche um die Häuser (aussen.ts). */
  aussen?: Aussenraum;
  befunde: Befund[];
  annahmen: Annahme[];
  /** Was das Projekt nicht unterbringt oder nicht prüft, je ein Satz. */
  offen: string[];
  /** Dicke der Aussenwand, mit der geplant ist, Meter (wand.ts). */
  wand?: number;
  /** Architektursprache des Projekts (sprache.ts). */
  sprache?: import('./sprache').Architektursprache;
}

export type ProjektErgebnis = Bauprojekt | { variante: Variante['art']; grund: string };
