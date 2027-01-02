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
export interface Fenster {
  a: Punkt; b: Punkt; seite: Seite | 'loggia'; flaeche: number; zu?: Seite; blick?: Seite;
  /** Im Dachgeschoss unter dem Schrägdach (dachgeschoss.ts): im Giebel, in einer Lukarne oder in der Dachfläche. */
  dach?: 'giebel' | 'lukarne' | 'dachfenster' | 'einschnitt';
  /** Nur Lukarne: ein Quergiebel (dachgeschoss.ts, `QUERGIEBEL`), von wo bis wo er an der Traufe steht, Aussenkanten; das Fenster sitzt in der Fassade. */
  quergiebel?: [number, number];
  /** Oberkante über dem Boden, wo sie nicht 0.50 m unter der Decke liegt (Giebel unter der Schräge). */
  oben?: number;
  /** Unterkante über dem Boden: gesetzt an den Fenstern von Treppenhaus und Keller (hausfenster.ts). */
  unten?: number;
  /** Fenstertür zum Aussenraum dieser Wohnung (aussenplatz.ts): bis zum Boden. */
  tuer?: Aussenplatz['art'];
  /** Über der Küchenzeile, mit Brüstung (kueche.ts). */
  kueche?: true;
}

/** Der private Aussenraum einer Wohnung (aussenplatz.ts), im Achssystem: ein Sitzplatz oder Balkon liegt vor der Fassade `seite`. */
export interface Aussenplatz { nr: string; art: 'sitzplatz' | 'balkon' | 'terrasse' | 'loggia'; seite: Seite; rechteck: Rechteck; m2: number; /** Nur Balkone übereinander: die Stützen unter der Platte, Mitte im Achssystem, Fuss über dem Erdgeschossboden (balkonstuetzen.ts). */ stuetzen?: { x: number; y: number; unten: number }[] }

/** Der Raum unter einem Schrägdach (dachgeschoss.ts), Meter: `rand` von der Fassade bis zur Innenkante der Räume. */
export interface Dachraum {
  neigung: number; art: 'sattel' | 'walm'; walmEnden: [boolean, boolean];
  /** Der First läuft quer zum Haus (Kopfbau, dach.ts): die Traufen liegen an den Stirnseiten, die Giebel vorn und hinten. Nur beim Satteldach. */
  quer?: true;
  /** Oberkante Dach an der Fassade über dem Boden des Dachgeschosses. */
  kniestock: number;
  rand: number;
  /** Anteil der Bodenfläche mit der verlangten lichten Höhe `raumhoehe` (§ 304 PBG: mindestens die Hälfte). */
  anteilHoch: number;
  raumhoehe: number;
  lichtRand: number;
  lichtFirst: number;
}

/**
 * Eine Tür in einer Wand. `achse` ist die Richtung der Wand ('x': waagrecht im Plan), `bei` die Mitte der
 * Öffnung entlang der Wand, `wand` die Lage der Wand quer dazu (von, bis). Das Blatt schlägt nach `auf` (+1/−1 quer zur Wand).
 */
export interface Tuer { achse: 'x' | 'y'; bei: number; wand: [number, number]; breite: number; auf: 1 | -1; ohneBlatt?: boolean; /** Haustür (eingang.ts). */ haus?: true; /** Schwelle über dem Boden des Geschosses, Meter: eine Tür auf das Zwischenpodest (eingang.ts, gast.ts). */ hoehe?: number }

/** Die Haustür an der Fassade `seite`, ihre Mitte `bei` entlang der Fassade (x oder y); `raum`: der Eingangsraum neben der Treppe (eingang.ts). */
export interface Hauseingang { kern: number; seite: Seite; bei: number; breite: number; raum?: Rechteck; /** Schwelle über dem Boden des Erdgeschosses: die Haustür führt auf das Zwischenpodest (eingang.ts). Fehlt: ebenerdig. */ hoehe?: number }

/** Ein Möbel im Raum (moebel.ts). */
export interface MoebelStueck { art: 'bett' | 'schrank' | 'tisch' | 'sofa'; r: Rechteck }
/** Ein Stück der Küchenzeile, 0.60 m tief, mit der Kante, von der aus man sie bedient (kueche.ts). */
export interface KuechenZeile { r: Rechteck; front: 'x0' | 'x1' | 'y0' | 'y1' }

export interface Raum {
  art: RaumArt;
  name: string;
  /** Umriss, gegen den Uhrzeigersinn; Rechtecke, wo der Raum aus mehreren besteht, vereint. */
  umriss: Punkt[];
  /** Weitere Teile, die nur über den offenen Korridor zusammenhängen: ohne sie zeichnete der Plan dort Wand. */
  weitere?: Punkt[][];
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
  /** Die Küchenzeile, gerade oder über Eck (kueche.ts): nur sie wird gezeichnet. */
  kuecheZeilen?: KuechenZeile[];
  /** Möbel, wo sie mit den Wegen der Wohnung gestellt sind (moebel.ts). */
  moebel?: MoebelStueck[];
  /** Nur Loggia: zu welchen Fassaden sie offen ist (über Eck zwei). */
  offen?: Seite[];
  /** Nur Loggia im Giebel des Dachgeschosses: Oberkante der Öffnung über dem Boden, unter der Schräge. */
  oben?: number;
  /** Nur Loggia: ein Dacheinschnitt an der Traufe (dachgeschoss.ts), offen nach oben: von der Brüstung im Dach bis zum Glas, `seite` die Traufe. */
  einschnitt?: 'vorn' | 'hinten';
  /** Nur Estrich ohne Platz für eine Tür: die Luke im Boden, aus dem Geschoss darunter (estrich.ts). */
  luke?: Rechteck;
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
  /** Fläche des privaten Aussenraums (`aussenplatz`), m²; 0 ohne. */
  balkon: number;
  aussenplatz?: Aussenplatz | null;
  /** Himmelsrichtungen der Fassaden mit Wohnräumen. */
  ausrichtung: string[];
  /** Weitester Weg in der Wohnung bis zur Wohnungstür, Luftlinie, Meter (VKF 16-15 Ziff. 2.4.4). */
  fluchtweg: number;
  /** Grundrissmuster (raeume.ts, `dach`: dachplan.ts): `laerm` Nebenraumschicht an der Strasse, `eck` Wohnen über Eck. */
  muster?: 'korridor' | 'ohne' | 'einbuendig' | 'laerm' | 'eck' | 'dach';
  /** Nur im Trakt (trakt.ts): Zimmer und Bad einer Wohnung nebenan, mit deren Nummer und Zimmerzahl. Gezählt wird sie dort (`ganzeWohnungen`). */
  teil?: true;
  /** Zu dieser Wohnung gehören die Räume im Trakt mit diesem Namen; `zimmer` zählt sie mit, `raeume` und `hnf` nicht. */
  trakt?: string;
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
  /** Im Attika: so breit steht das Treppenhaus im Rücksprung vor ihm, wo es dort schmaler ist als sein Rahmen (index.ts, `kernImAttika`). */
  aufbau?: { x0: number; x1: number };
  /** Höhe des Zwischenpodests als Anteil der Geschosshöhe, wo es nicht die Hälfte ist (kern.ts). */
  podestAnteil?: number;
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
  /** Unter dem Schrägdach: kein Geschoss mit ebener Decke (dachgeschoss.ts). */
  dachraum?: Dachraum;
  /** Was innerhalb der Aussenwand liegt, als Ringe (Achssystem). Im Attika mit dem Treppenhaus, wo es über den Rücksprung reicht. */
  innen: Flaeche;
  /** Aussenrand des Geschosses (mit Aussenwand). */
  aussen: Flaeche;
  /** Das Band quer zum Haus, in dem die Wohnungen liegen (innen), und die Länge innen. */
  band: Rechteck;
  kerne: Kern[];
  wohnungen: Wohnung[];
  /**
   * Räume für Gewerbe oder Büro in diesem Geschoss, statt Wohnungen (`Variante.nutzung.jeGeschoss` sagt, wie viel verlangt ist). Ihre
   * Fläche zählt nicht zum Wohnen (`Flaechen.gewerbe`); dieselben Räume stehen auch in `frei`, damit jede Zeichnung sie malt. Treppenhaus und Gänge teilen sich nach dem Verhältnis (§ 20 Abs. 2 ABV, rechtspruefung.ts).
   */
  gewerbe?: Raum[];
  /** Was keine Wohnung nimmt (Streifen ohne Grundriss, Bereich vor einem Treppenhaus). */
  frei: Raum[];
  /** Wände innerhalb der Aussenwand als Fläche (was zwischen den Räumen bleibt). */
  waende: Flaeche;
  /** Der tragende Teil davon: Wohnungstrennwände auf den Achsen und Wände des Treppenhauses (schwarz gezeichnet). */
  tragend: Flaeche;
  tueren: Tuer[];
  /**
   * Nur beim Gast und beim Trakt (`Baukoerper.erschliessung`): die Tür durch die Fuge auf das Podest des Wirts oder in die Wohnung nebenan, an der Stirnseite `seite`. `bei` und
   * `wand` wie bei `Tuer`, im Achssystem dieses Hauses. Der Wirt zeichnet dieselbe Öffnung in seinem eigenen Achssystem.
   */
  vomPodest?: { seite: 'anfang' | 'ende'; bei: number; wand: [number, number] };
  /** Nur beim Wirt: dieselben Türen, je Gast eine, in seinem Achssystem (gast.ts, `imWirt`); ohne Blatt, das hängt beim Gast. In einen Trakt auch an einer Längsseite (Winkel). */
  zuGaesten?: { seite: Seite; bei: number; wand: [number, number]; /** Auf das Zwischenpodest: so hoch über diesem Geschoss. */ hoehe?: number }[];
  /** Nur im Erdgeschoss: die Haustüren (eingang.ts), auch als Tür in `tueren`. */
  eingaenge?: Hauseingang[];
  /** Attika: Treppenhausaufbau über dem Rücksprung, mit Aussenwand (Ansicht, Axonometrie und Schnitt zeichnen ihn). */
  aufbauten?: Rechteck[];
  /** Was dieses Geschoss nicht unterbringt, je ein Satz. */
  hinweise: string[];
  /** Sitzplätze der Gartenwohnungen dieses Geschosses (aussen.ts), im Achssystem, mit der Seite, vor der sie liegen. */
  garten?: { nr: string; seite: Seite; sitzplatz: Rechteck }[];
  /** Balkone und Dachterrassen der Wohnungen dieses Geschosses (aussenplatz.ts). */
  plaetze?: Aussenplatz[];
  /** Nur im Dachgeschoss: was sein Plan zeichnet, mit dem Dach der ganzen Figur (bauteile.ts, `dachplaeneSetzen`). */
  dachplan?: import('./bauteile').DachgeschossPlan;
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
  /** Bewohntes Dachgeschoss unter dem Schrägdach; ohne: kein Schrägdach, oder nur ein Estrich. */
  dachraum?: Dachraum;
  /** Fenster von Treppenhaus und Keller stehen fest (hausfenster.ts): die Ansicht liest sie nur noch. */
  fensterFest?: true;
}

export interface Flaechen { HNF: number; NNF: number; VF: number; FF: number; KF: number; AF: number; GF: number; innen: number }

/**
 * Die Rampe als vertiefter Körper: die Fahrbahn von `kopf` bis `fuss`, darüber der offene Einschnitt mit Mauern bis zum Gelände und
 * am Fuss das Tor zur Garage. Höhen in m ü. M. (ohne Gelände über dem Kopf der Rampe). Für Axonometrie und Schnitt.
 */
export interface Rampenkoerper {
  kopf: Punkt;
  fuss: Punkt;
  /** Fahrbahn zwischen den Mauern und Dicke der Mauern daneben, Meter. */
  breite: number;
  wand: number;
  /** Jeden Meter: Mitte der Fahrbahn, ihre Höhe und das Gelände darüber (Oberkante der Mauern). */
  punkte: { p: Punkt; z: number; oben: number }[];
  tor: { mitte: Punkt; breite: number; unten: number; licht: number };
}
/** Die ganze Parkierung (garage.ts): oberirdisch, wo Platz ist, sonst eine Tiefgarage; und der Keller. */
export interface Tiefgarage {
  /** Umriss der Tiefgarage; leer ohne. */
  umriss: Punkt[];
  /** Höhe ihres Bodens, m ü. M. (ohne Gelände über dem Boden des ersten Hauses). */
  sohle?: number;
  /** Namen der Häuser, unter denen sie liegt. */
  unterHaus?: string[];
  /** Alle gezeichneten Plätze zusammen. */
  plaetze: number;
  oberirdisch: number;
  unterirdisch: number;
  /** Oberirdische Felder und Fahrflächen (Zufahrt, Fahrgasse), Landesnetz. */
  felder: Punkt[][];
  zufahrt: Punkt[][];
  /** Woher die verlangte Zahl kommt. */
  quelle: string;
  /** Boden, den die oberirdische Parkierung nimmt, m². */
  belegt: number;
  noetig: number;
  reihen: { a: Punkt; b: Punkt; felder: number }[];
  rampe: { laenge: number; neigung: number; /** Lage der Rampe in der Garage. */ ring?: Punkt[]; koerper?: Rampenkoerper };
  keller: { anzahl: number; m2: number; platz: number; /** Ob der Grundriss Kellerräume zeichnet. */ gezeichnet: boolean };
  satz: string;
  /** Neues Gelände unter Zufahrt und Feldern (weg.ts). */
  gelaende?: import('@/lib/architekt/typen').Wegstueck[];
  /** Steilstes Stück der Zufahrt und des Geländes darunter, Anteil. */
  zufahrtNeigung?: { belag: number; gelaende: number };
  /** Mitte der Zufahrt von der Strasse her, mit der Höhe ihres Belags. */
  zufahrtProfil?: { p: Punkt; z: number }[];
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
  /** Ziffer, Wohnanteil, Abstände und Höhe, am gezeichneten Haus nachgemessen (rechtspruefung.ts); ohne: nicht gemessen. */
  recht?: import('../rechtspruefung').RechtMass[];
  /** Warum das Haus nur unter Vorbehalt zulässig ist: es verletzt die neue Bauordnung, die schon vorwirkt (vorwirkung.ts); null, wenn nicht. */
  vorbehalt?: string | null;
  /** Ob seine Zeichnungen gezeigt werden dürfen, am fertigen Projekt nachgemessen (freigabe.ts); ohne: nicht gemessen, nichts frei. */
  freigabe?: import('../freigabe').Freigabe;
}

export type ProjektErgebnis = Bauprojekt | { variante: Variante['art']; grund: string };
