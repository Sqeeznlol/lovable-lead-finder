/**
 * CALC YOU LATER: vom Lead zur Kaufpreisempfehlung.
 *
 * Die Idee (an Julian weitergegeben, 16. November): «De Lele muen chöne
 * en Lead inegeh und es muen mer alles usespucke: Landwert, welli HNF
 * möglich sött si, Kubatur, Baukoste, Verkaufserlös gschätzt, Gwünn,
 * Grössi vode Flächi, möglichi Chance, möglichi Risike ... Wichtig,
 * dases schnell Resultat git, wo verhebed.»
 *
 * Zwei Bewertungen, und die höhere zählt:
 *
 *   Neubau    was nach Erlös, Baukosten, Abbruch und Gewinn für das
 *             Land bleibt -- die Rechnung der Machbarkeitsstudie
 *   Bestand   was das Haus mit seinen Mieten wert ist: vermietbare
 *             Fläche aus dem Fussabdruck, mal Miete, geteilt durch die
 *             Rendite, zu der ein Käufer kauft
 *
 * Die Empfehlung ist dieser Wert minus einen Abschlag, weil die Rechnung
 * auf Annahmen steht. Sie ist ein Vorschlag: bestätigt oder geändert
 * wird sie von einem Menschen (kalkulation_schritt in der Datenbank).
 *
 * Chancen und Risiken sind Regeln über gemessenen Zahlen, kein
 * Sprachmodell: jeder Satz nennt die Zahl, auf der er steht.
 *
 * Diese Datei rechnet nur; geholt wird in calc-daten.ts.
 */
import { ANNAHMEN, bestandGf, chf, m2, studieRechnen, type Annahmen, type Eingabe, type Gebaeude, type Posten, type Studie, type ZonenRegeln } from '@/lib/machbarkeit';
import { MIETEN, MIETEN_JAHR } from '@/lib/mieten-daten';
import type { Spalten, VerlaufZeile } from '@/lib/preis-herleitung';
import { projektMix, projektSatz, projektZaehlt, type Projekt, type ProjektStatus } from '@/lib/bauprojekt';
import { bmzNachKanton, bzoAbgleich, bzoArealMin, bzoFuer, bzoHoechstens, bzoZone } from '@/lib/bzo';
import type { OerebRecht, OerebVorschrift } from '@/lib/oereb';
import { zoneSpalte } from '@/lib/liegenschaften';

export interface CalcAnnahmen extends Annahmen {
  /** Bruttorendite, zu der ein Käufer ein Mehrfamilienhaus kauft (0 bis 1). */
  rendite: number;
  /** Abschlag auf den Wert: die Luft, die bleibt, weil die Rechnung auf Annahmen steht (0 bis 1). */
  abschlag: number;
  /**
   * Baukosten je m² Nutzfläche für Wohnungen zum Verkauf, von Hand. Leer:
   * nach dem Verkaufspreis (baukostenNachErloes) mit den Zuschlägen für
   * Hang und Nähe zu Zürich. Das Feld `baukosten` (je m² Geschossfläche)
   * der Machbarkeit gilt hier nicht.
   */
  baukostenHnf: number | null;
  /** Baukosten je m² Nutzfläche für Mietwohnungen, vor den Zuschlägen. */
  baukostenMiete: number;
  /** Ab dieser gemeinsamen Fläche (m²) gilt eine Arealüberbauung, mit diesem Bonus auf die Nutzfläche (0 bis 1). */
  arealMin: number;
  arealBonus: number;
  /** Zuschlag auf die Baukosten eines kleinen Projekts (0 bis 1), und bis zu welchen Baukosten ein Projekt klein ist (CHF). */
  klein: number;
  kleinGrenze: number;
  /**
   * Was ein m² vermietbare Fläche im Bestand wert ist, als Anteil am
   * Verkaufspreis je m² (Erlös). Leer oder 0: nur der Ertragswert zählt.
   */
  bestandAnteil?: number;
  /** Dasselbe für Häuser ab Baujahr 1970 (Tim, 20. November), überall, nicht nur in der Stadt Zürich. */
  bestandAnteilJung?: number;
  /**
   * Lagezuschlag auf den Verkaufspreis je m² (0 bis 1) für eine Toplage
   * innerhalb des Orts: Seesicht, Hanglage, gesuchte Strasse. Der Preis des
   * Quartiers oder der Gemeinde kennt solche Lagen nicht. Leer oder 0:
   * keine Toplage. Ein Mensch setzt ihn, Aurora rät nicht.
   */
  lage?: number;
  /**
   * Die Anlegerrechnung für Neubau zum Vermieten (Julian, 2. Dezember, am
   * Beispiel Kloten): Mietwohnungen mit gutem Mix vermieten sich zu CHF 450
   * je m² und Jahr, Anleger kaufen solche Neubauten zu 3.1 % Bruttorendite,
   * dann Baukosten 6'500 und Gewinn 2'500 je m² Nutzfläche ab. Was bleibt,
   * kann man dem Eigentümer für das Land bieten.
   */
  renditeNeubau?: number;
  /** Miete im Neubau, CHF je m² und Jahr, wenn keine Inserate eingetragen sind; leer: Ort oder Statistik. */
  mieteNeubauJahr?: number;
  /** Gewinn je m² Nutzfläche beim Neubau zum Vermieten, fest statt in Prozent. */
  gewinnMieteM2?: number;
  /**
   * Ausnützungsbonus für Familienwohnungen (0 bis 1), auf die Nutzfläche der
   * Formel. Ob eine Gemeinde ihn kennt und unter welchen Bedingungen, steht
   * in ihrer Bauordnung (bzo.ts; Kloten: Art. 23); ein Mensch setzt ihn.
   */
  familienBonus?: number;
  /** Der Familienbonus ist abgeschaltet, auch wo die Bauordnung ihn kennt (sonst rechnet er dort von selbst mit). */
  familieAus?: boolean;
}

/** Julian, 2. Dezember: so viel Fläche je Familienwohnung (4.5 Zimmer), optimiert gebaut. */
export const FAMILIEN_WOHNUNG_M2 = 95;
export const FAMILIEN_BONUS = 0.1;

/**
 * Der Zuschlag, den der Knopf «Toplage» setzt (Julian, 22. November: «mach
 * den Lagezuschlag für Toplagen»). Aus Tims Urteil zur Mutschellenstrasse 49
 * in Wollishofen («an dieser prestigeträchtigen Lage ... würde auch 6 Mio.
 * bezahlen»): sein Preis 5.4 Mio. gegen 4.53 Mio. der Rechnung, +19 %,
 * gerundet 20 %. Ein Urteil ist wenig: unter «Annahmen» änderbar.
 */
export const TOPLAGE = 0.2;
/**
 * Julian, 16. November: «Wir brauchen eine Gewinnmarge von 20 %», und
 * «bei Miete rechnest du 6500/m² Baukosten». In den Baukosten sind die
 * Nebenkosten enthalten; der Abbruch kommt dazu.
 */
export const CALC_ANNAHMEN: CalcAnnahmen = {
  ...ANNAHMEN, marge: 0.2, rendite: 0.04, abschlag: 0.1, baukostenHnf: null, baukostenMiete: 6500,
  // Annahme: viele Zürcher Bauordnungen erlauben eine Arealüberbauung ab
  // einer Mindestfläche, mit mehr Ausnützung. Wie viel und ab wann, steht
  // in der Bauordnung der Gemeinde; die Felder lassen sich ändern.
  arealMin: 3000, arealBonus: 0.1,
  // Julian, 18. November (YOMORI): unter 10 Mio. Baukosten 30 % teurer.
  klein: 0.3, kleinGrenze: 10_000_000,
  // Tim, 20. November (Schöneggstrasse 18): «10k/m² HNF ... manchmal ist der
  // Bestand mehr wert als die zu günstig kapitalisierte Miete». 10'000 sind
  // 57.8 % der 17'300, die Stockwerkeigentum dort kostet. Gilt vorerst nur
  // in der Stadt Zürich (inStadtZuerich).
  // Seit dem 21. November mit den Preisen je Quartier: Tims zwei Urteile in
  // der Stadt geben 10'000 von 19'000 (Schöneggstrasse 18, Kreis 4) und
  // 12'000 von 19'650 (Mutschellenstrasse 49, Wollishofen), im Mittel 56.9 %.
  bestandAnteil: 0.569,
  // Tim, 20. November, Rietwisstrasse 7 in Uitikon (Baujahr 2019): «alle
  // Gebäude, welche nach 1970 gebaut wurden, haben noch eine lange
  // Lebensdauer ... im Bestand wesentlich mehr wert als bei einem Neubau ...
  // über Rendite oder über m² HNF ... 12000/m²». 12'000 von 16'700 Erlös
  // sind 71.9 %.
  bestandAnteilJung: 0.719,
  familienBonus: 0,
};

/**
 * Julians Anlegerrechnung je Ort (2. Dezember, Kloten, Projekt «WP90»):
 * «Investoren kaufen das zu 3.1 % Bruttorendite», «450 pro m² vermieten»,
 * «6500 Baukosten», «Gewinn 2500». Gilt nur, wo er sie genannt hat; sonst
 * bleibt die Rechnung mit der Statistik, 6'500 mit Zuschlägen und 20 %
 * Gewinn, ausser jemand setzt die Werte unter «Annahmen».
 */
export const ANLEGER_ORTE: Record<string, { mieteJahr: number; rendite: number; gewinnM2: number }> = {
  kloten: { mieteJahr: 450, rendite: 0.031, gewinnM2: 2500 },
};

/** Ab diesem Baujahr hat ein Haus noch eine lange Lebensdauer (Tim, 20. November). */
export const JUNG_AB = 1970;

/**
 * Welcher Anteil am Erlös für den Flächenwert gilt, und unter welchem Feld
 * der Annahmen er steht. Ältere Häuser nur in der Stadt Zürich (Julian,
 * 20. November); Häuser ab 1970 überall (Tim, am selben Tag). Ohne beides:
 * kein Flächenwert.
 */
export function flaechenAnteil(e: Pick<CalcEingabe, 'kanton' | 'umfeld' | 'annahmen'>, baujahr: number | null | undefined): { anteil: number; feld: 'bestandAnteil' | 'bestandAnteilJung' } | null {
  const a = e.annahmen;
  if (baujahr != null && baujahr >= JUNG_AB) return { anteil: a.bestandAnteilJung ?? CALC_ANNAHMEN.bestandAnteilJung!, feld: 'bestandAnteilJung' };
  if (inStadtZuerich(e)) return { anteil: a.bestandAnteil ?? CALC_ANNAHMEN.bestandAnteil!, feld: 'bestandAnteil' };
  return null;
}

/**
 * Die Hauptnutzfläche nach Julians Praxisformel, mit der Objekte
 * tatsächlich beurteilt werden (Migration 20260904120000, potential.ts):
 *
 *   Grundstück × Ausnützung ÷ Vollgeschosse × (Vollgeschosse + 0.66) × 0.77
 *
 * Das Attikageschoss zählt 0.66 eines Vollgeschosses, ausser die Zone
 * verbietet Dachgeschosse ausdrücklich. Eine Baumassenziffer wird über die
 * Geschosshöhe zur Ausnützung. Ohne Ziffer oder Vollgeschosse: null.
 */
export interface Praxis { hnf: number; az: number; vg: number; attika: number; text: string }
export function hnfPraxis(flaeche: number, zone: ZonenRegeln | null, a: Pick<Annahmen, 'geschosshoehe' | 'hnfFaktor' | 'dachFaktor'>): Praxis | null {
  const vg = pos(zone?.vollgeschosse);
  const az = pos(zone?.az) ?? (pos(zone?.bmz) ? zone!.bmz! / a.geschosshoehe : null);
  if (!(flaeche > 0) || !vg || !az) return null;
  const attika = zone!.dachgeschosse === 0 ? 0 : a.dachFaktor;
  const ziffer = pos(zone!.az) ? `AZ ${de(az, 2)}` : `BMZ ${de(zone!.bmz!, 2)} ÷ ${de(a.geschosshoehe, 1)} m`;
  return {
    hnf: (flaeche * az / vg) * (vg + attika) * a.hnfFaktor, az, vg, attika,
    text: `${m2(flaeche)} × ${ziffer} ÷ ${de(vg)} VG × ${de(vg + attika, 2)} × ${de(a.hnfFaktor, 2)}`,
  };
}

/** «Parzelle 3947» oder «Parzellen 3947, 4903 und 4902». */
export function parzellenText(teile: { nummer: string | null }[]): string {
  const nr = teile.map(t => t.nummer ?? 'ohne Nummer');
  if (nr.length === 1) return teile[0].nummer ? `Parzelle ${teile[0].nummer}` : 'der Nachbarparzelle';
  return `Parzellen ${nr.slice(0, -1).join(', ')} und ${nr[nr.length - 1]}`;
}

/** Eine Nachbarparzelle, die man dazukaufen kann. */
export interface NachbarTeil {
  egrid: string; nummer: string | null; flaeche: number; zone: ZonenRegeln | null; gebaeude: Gebaeude[];
  /** Was das Register auf dem Nachbarn als Projekt führt: bewilligt oder im Bau geht es auch dort der Formel vor. */
  projekt?: Projekt | null;
  /** Derselbe Eigentümer: die Parzelle gehört ins selbe Angebot, ihr Preis zählt zur Empfehlung. */
  angebot?: boolean;
}

/**
 * Wie ein Nachbar gerechnet wird. Mit eigener Ziffer nach der Praxisformel.
 * Nennt seine Bauzone Geschosse, aber keine Ziffer, mit der Dichte der
 * Hauptparzelle (Nutzfläche je m² Land). Ohne Bauzone gar nicht.
 *
 * Julian, 17. November, Zürich Aussersihl: alle sechs Nachbarn gesperrt
 * («keine Bauzone mit Ziffer»). Nachgesehen im Zonenplan des Kantons: die
 * Quartiererhaltungszone QI/5a nennt fünf Vollgeschosse und verweist für
 * alles Weitere auf die Bauordnung -- eine Bauzone, nur ohne Ziffer. Die
 * QIII daneben nennt nicht einmal Geschosse.
 */
export type NachbarArt = 'ziffer' | 'dichte' | 'keine';
export function nachbarArt(flaeche: number, zone: ZonenRegeln | null, a: Pick<Annahmen, 'geschosshoehe' | 'hnfFaktor' | 'dachFaktor'>): NachbarArt {
  // Schulhaus, Strasse, Wald: auch mit Ziffer nichts zum Dazukaufen.
  if (!(flaeche > 0) || !zone || zone.bauzone === false) return 'keine';
  if (hnfPraxis(flaeche, zone, a)) return 'ziffer';
  // Ob Bauzone, sagt der Zonenplan; wo die Angabe fehlt (ältere Entwürfe), die Geschosse.
  return zone.bauzone ?? pos(zone.vollgeschosse) != null ? 'dichte' : 'keine';
}

/**
 * Mit Nachbarn zusammen (Julian, 16. November: «Parzelle nebenan, wenn
 * man kaufen kann: dazukaufen, besseres Angebot»; 2. Dezember: «welche
 * Parzelle du nimmst zu welchem Preis, damit Tim auch sieht, von wo was»).
 *
 * Alle Parzellen rechnen als ein Projekt. Jede hat ihren Preis: was sie
 * allein wert ist, plus ihr Anteil an dem, was das gemeinsame Projekt mehr
 * hergibt als alle einzeln (Arealbonus, grösseres Projekt, bekannte
 * Projektzahlen). Geteilt wird der Mehrwert nach Nutzfläche: so gehen die
 * Preise auf, von welcher Parzelle aus man auch rechnet. Bis zum
 * 2. Dezember ging der ganze Mehrwert an die Parzelle, von der aus
 * gerechnet wurde; diese Zahl steht weiter da, als Spielraum.
 */
export interface ParzellePreis {
  /** Die Parzelle, von der aus gerechnet wird, hat hier keine EGRID. */
  egrid: string | null; nummer: string | null; diese: boolean;
  flaeche: number; hnf: number | null;
  /** Die Zone nennt keine Ziffer: gerechnet mit der Dichte der Hauptparzelle. */
  geliehen?: boolean;
  /** Was sie allein wert ist (die höchste ihrer Bewertungen) und welche das ist. */
  wertAllein: number; wertArt: 'neubau' | 'miete' | 'bestand' | null;
  /** Ihr Anteil an der gemeinsamen Nutzfläche (0 bis 1): danach teilt sich der Mehrwert. */
  anteil: number;
  /** Ihr Preis im gemeinsamen Projekt. */
  wertProjekt: number;
  /** Preis minus Abschlag, auf 10'000 abgerundet. */
  empfehlung: number | null;
  /** Gehört ins selbe Angebot wie die Hauptparzelle. */
  angebot: boolean;
}
export interface Zusammen {
  teile: {
    egrid: string; nummer: string | null; flaeche: number; hnf: number | null; wertAllein: number;
    /** Die Zone nennt keine Ziffer: gerechnet mit der Dichte der Hauptparzelle. */
    geliehen?: boolean;
    /** Gerechnet mit dem bewilligten Projekt dieser Parzelle (Gebäuderegister), nicht mit der Formel. */
    fest?: boolean;
  }[];
  /** Jede Parzelle mit ihrem Preis, die Hauptparzelle zuerst. Entwürfe von vor dem 2. Dezember kennen das nicht. */
  parzellen?: ParzellePreis[];
  /** Nutzfläche je m² Land der Hauptparzelle -- gesetzt, wenn ein Nachbar damit gerechnet ist. */
  dichte?: number | null;
  flaeche: number; hnfOhneBonus: number; bonus: number; hnf: number; abbruch: number;
  /** Worauf der gerechnete Arealbonus nicht liegt, als Zusatz zum Bonus; null, wenn er auf der ganzen Summe liegt. Ältere Entwürfe kennen das nicht. */
  bonusNicht?: string | null;
  /** Was das Land aller Parzellen als ein Projekt wert ist. */
  landwert: number;
  /** Was die Nachbarn zusammen allein wert sind. */
  nachbarWert: number;
  /** Der Preis dieser Parzelle im Projekt. */
  fuerUns: number;
  /** Was das gemeinsame Projekt mehr hergibt als alle Parzellen einzeln. */
  mehr: number;
  /** Erst ab CHF 10'000 mehr zählt es, nicht wegen Rundung. */
  lohnt: boolean;
  /** Die Empfehlung für die Parzellen des Angebots. */
  empfehlung: number | null;
  /** Was für diese Parzelle bliebe, wenn jeder Nachbar zu seinem Wert allein verkauft: die Obergrenze beim Verhandeln. */
  spielraum?: number;
  /** Die gemeinsame Nutzfläche stammt aus einem Projekt, von Hand eingegeben. */
  projektHand?: boolean;
  /** Was die Parzellen des Angebots zusammen wert sind. */
  angebotWert?: number;
  /** Dieselbe Rechnung für alle zusammen als ein Projekt: was die Seite zeigt, wenn ein Nachbar dazugehört. */
  gesamt?: Bewertung;
  /** Chancen und Risiken des gemeinsamen Projekts, die Sätze zum Zusammenlegen zuerst. */
  chancen?: string[]; risiken?: string[];
}

/**
 * Was die Bauordnung der Gemeinde sagt und was davon gerechnet ist: damit
 * jeder sieht, dass sie gelesen ist und aus welchem Artikel was stammt.
 */
export interface Bauordnung {
  /** false: für diese Gemeinde ist keine Bauordnung eingelesen, Boni sind nicht geprüft. */
  eingelesen: boolean;
  gemeinde: string | null; kuerzel: string | null;
  titel: string | null; stand: string | null; url: string | null; gelesen: string | null;
  /** Rechtsvorschriften zur Zone im ÖREB-Kataster, wie der Zonenplan des Kantons sie nennt. */
  dokument: string | null;
  masse: { titel: string; wert: string }[];
  /** Woher die Masse stammen: Artikel der Bauordnung oder der Zonenplan. */
  masseQuelle: string;
  /**
   * erfuellt: nicht gerechnet, weil die Nutzfläche aus einem Projekt stammt, dessen Wohnungen laut Register
   * die messbaren Bedingungen erfüllen; die Zahlen dazu stehen in «detail».
   */
  boni: { titel: string; prozent: number; artikel: string; bedingung: string; stand: 'gerechnet' | 'moeglich' | 'erfuellt' | 'nicht'; text: string; detail?: string }[];
  hinweise: string[];
  /** Wo der Zonenplan des Kantons etwas anderes sagt als die Bauordnung. */
  abweichungen: string[];
  /** Die Nutzfläche Stufe um Stufe: Formel, mit Bonus, mit Attika, Obergrenze, was Projekte erreichten. */
  stufen: { titel: string; hnf: number; bis?: number; text: string; gerechnet?: boolean; projekt?: boolean }[];
  /** Die Vorschriften, die laut ÖREB-Kataster für dieses Grundstück gelten; leer ohne Auszug. */
  rechtskraft?: OerebVorschrift[];
  /** Ob die eingelesene Fassung unter diesen Vorschriften ist. null: kein Auszug oder nichts eingelesen. */
  fassung?: 'gleich' | 'anders' | null;
  /** Was laut ÖREB-Kataster ausser der Zone gilt, und Änderungen, die im Gang sind. */
  ausserdem?: string[]; aenderungen?: string[];
}

/**
 * Baukosten je m² Nutzfläche, inklusive Nebenkosten, nach dem Verkaufspreis:
 * wer teurer verkauft, baut teurer aus. Julian, 16. November: unter 15'000
 * je m² Verkaufspreis rund 6'000, darüber 7'000, über 20'000 8'000, über
 * 25'000 9'000 -- «triff etwas exaktere Annahmen in diesen Preisranges».
 * Darum keine Treppe, sondern eine Gerade durch die Mitte jeder Stufe
 * (12'500 → 6'000, 17'500 → 7'000, 22'500 → 8'000, 27'500 → 9'000),
 * unten bei 6'000 und oben bei 9'000 begrenzt.
 */
export function baukostenNachErloes(erloes: number): number {
  return Math.round(Math.min(9000, Math.max(6000, 6000 + (erloes - 12500) * 0.2)) / 50) * 50;
}

/**
 * Am Hang baut man teurer (Julian: «Hanglagen sind 10/20 % teurer»).
 * Neigung in Prozent aus dem Geländemodell des Bundes. Wo der Hang
 * beginnt, ist eine Annahme: ab 10 % Steigung +10 %, ab 20 % +20 %.
 */
export function hangZuschlag(neigung: number | null | undefined): number {
  if (neigung == null || !Number.isFinite(neigung)) return 0;
  return neigung >= 20 ? 0.2 : neigung >= 10 ? 0.1 : 0;
}

/** Zürich HB in Landeskoordinaten (Suchdienst des Bundes, 16. November). */
export const ZUERICH_HB: [number, number] = [2683190, 1248066];
/**
 * «Die Nähe an Zürich ist ebenfalls teurer» (Julian). Wie viel, hat er
 * nicht gesagt; angenommen: +10 % am Hauptbahnhof, gleichmässig weniger
 * bis 0 % in 25 km Entfernung.
 */
export function zuerichZuschlag(km: number | null | undefined): number {
  if (km == null || !Number.isFinite(km)) return 0;
  return Math.round(0.1 * Math.max(0, 1 - km / 25) * 1000) / 1000;
}
export const zuerichKm = (e: number, n: number) => Math.hypot(e - ZUERICH_HB[0], n - ZUERICH_HB[1]) / 1000;

/**
 * Julian, 18. November, am Projekt YOMORI (Wallisellerstrasse 9, Kloten):
 * «Bei Projekten unter 10 Mio. Baukosten sind die Baukosten 30 % höher.»
 * Ein kleiner Bau trägt Planung, Baustelle und Erschliessung auf wenig
 * Fläche. Gemessen wird an den Baukosten vor diesem Zuschlag. YOMORI:
 * 724 m² für CHF 5.5 Mio., also CHF 7'600 je m²; die Preisstufe ergab
 * dort CHF 6'410, mit Zuschlag CHF 8'330.
 */
export function kleinZuschlag(baukosten: number, a: Partial<Pick<CalcAnnahmen, 'klein' | 'kleinGrenze'>> = CALC_ANNAHMEN): number {
  // Eine Kalkulation von vor dem 18. November kennt die Felder nicht: dann gilt die Vorgabe.
  const grenze = a.kleinGrenze ?? CALC_ANNAHMEN.kleinGrenze, zuschlag = a.klein ?? CALC_ANNAHMEN.klein;
  return baukosten > 0 && baukosten < grenze ? zuschlag : 0;
}

/** Eine Wohnung aus einem Inserat: Fläche in m² und Netto-Miete im Monat. */
export interface Vergleich { flaeche: number; miete: number }
/** Eine Eigentumswohnung aus einem Inserat: Fläche in m² und Kaufpreis. */
export interface Kauf { flaeche: number; preis: number }

/**
 * Woher der Erlös je m² stammt. Er ist der grösste Hebel der Rechnung:
 * am 16. November rechnete die Hochweidstrasse 9 in Kilchberg mit
 * CHF 9'500, wo neue Wohnungen über CHF 20'000 je m² kosten.
 */
export interface ErloesQuelle {
  art: 'annahme' | 'amtlich' | 'berechnet' | 'angabe' | 'hand' | 'inserate' | 'land';
  text: string;
  /** Warum diese Zahl: Satz für Satz aus den Preisen der letzten Jahre (lib/preis-herleitung). */
  begruendung?: string[];
  verlauf?: VerlaufZeile[];
  spanne?: [number, number] | null;
  spalten?: Spalten;
}
export type { VerlaufZeile };
export const ERLOES_ANNAHME: ErloesQuelle = { art: 'annahme', text: 'Annahme, nicht für diesen Ort gemessen' };

/** Was ein Mensch weiss und die Register nicht. Leer heisst: nicht bekannt. */
export interface VonHand {
  /** Ausnützungsziffer und Vollgeschosse aus der Bauordnung, wo kein Zonenplan angebunden ist. */
  az?: number | null;
  vollgeschosse?: number | null;
  /** Vermietbare Fläche, m². */
  wohnflaeche?: number | null;
  /** Miete heute, CHF je m² und Monat. */
  mieteHeute?: number | null;
  /** Netto-Mietertrag im Jahr laut Mieterspiegel, CHF. */
  mietertragJahr?: number | null;
  /** Was Inserate in der Nachbarschaft verlangen (Homegate, Comparis), von Hand übertragen. */
  vergleiche?: Vergleich[];
  /**
   * Netto-Miete im Monat je Wohnung (Schlüssel: Wohnung.id), aus dem
   * Mieterspiegel des Eigentümers oder aus einem Inserat dieser Adresse.
   * Tim, 20. November: «Anzahl Wohnungen, deren Grösse und die inserierten Preise».
   */
  wohnungMiete?: Record<string, number>;
  /** Was Kaufinserate in der Nachbarschaft verlangen, von Hand übertragen. */
  kaeufe?: Kauf[];
  /**
   * Die Zahlen eines bekannten Projekts (Pläne, Bauentscheid, Angebot des
   * Bauherrn). Sie gehen Formel und Register vor (Julian, 18. November, am
   * Projekt YOMORI: 724 m² Nutzfläche, CHF 5.5 Mio. Baukosten).
   * Nutzfläche in m²; Baukosten in CHF gesamt, ohne Abbruch, mit allen
   * Zuschlägen: sie ersetzen Preisstufe, Hang, Nähe zu Zürich und Grösse.
   */
  projektHnf?: number | null;
  projektBaukosten?: number | null;
  /**
   * Dasselbe für das gemeinsame Projekt mit den angewählten Nachbarn
   * (2. Dezember, Dietlikerstrasse 50 und 52 in Kloten: die Studienaufträge
   * gelten für beide Parzellen zusammen, nicht für eine).
   */
  projektHnfZusammen?: number | null;
  projektBaukostenZusammen?: number | null;
}

export interface Preis { m: number; q25?: number | null; q75?: number | null }

/** Was das Umfeld sagt -- Grundlage der Chancen und Risiken. */
export interface Umfeld {
  gemeinde?: string | null;
  /** Bezahltes Wohnbauland in der Gemeinde, CHF je m² (amtlich, nur ZH und BL). */
  land?: Preis | null;
  /** Eigentumswohnungen und Einfamilienhäuser in der Gemeinde, CHF je Objekt (amtlich, nur ZH). */
  stwe?: Preis | null;
  efh?: Preis | null;
  /**
   * Stadt Zürich: was ganze Liegenschaften dieser Zone je m² Grundstück kosten (Statistik Stadt Zürich, LIMA;
   * lib/liegenschaften). zone ist die Spalte der Statistik: ein Nachbar in einer anderen Zone rechnet ohne.
   */
  liegenschaft?: { jeM2: number; zone: string; text: string } | null;
  denkmal?: boolean;
  isos?: boolean;
  /** Einträge im Kataster der belasteten Standorte. */
  belastet?: number | null;
  /** Güteklasse des öffentlichen Verkehrs, wie der Bund sie nennt. */
  oev?: string | null;
  /** Baugesuche im Umkreis in zwölf Monaten, und der Umkreis in Metern. */
  baugesuche?: number | null;
  baugesucheMeter?: number | null;
  /** Steigung des Geländes in Prozent (Geländemodell des Bundes). */
  neigung?: number | null;
  /** Luftlinie zum Zürcher Hauptbahnhof, km. */
  zuerichKm?: number | null;
}

export interface CalcEingabe {
  /** Nachbarparzellen, die man dazukaufen kann. */
  nachbarn?: NachbarTeil[];
  grundlage: Omit<Eingabe, 'annahmen'>;
  annahmen: CalcAnnahmen;
  kanton: string | null;
  hand: VonHand;
  umfeld: Umfeld;
  /** Das laufende Jahr -- nur für die Tests eine Eingabe. */
  jahr?: number;
  /** Woher der Erlös stammt; ohne Angabe eine Annahme. */
  erloesQuelle?: ErloesQuelle;
  /**
   * Nutzfläche je m² Land, geliehen von der Hauptparzelle: nur für einen
   * Nachbarn, dessen Bauzone keine Ziffer nennt (nachbarArt).
   */
  dichte?: number | null;
  /**
   * Was auf der Parzelle geplant, bewilligt oder im Bau ist (Gebäuderegister).
   * Ist es bewilligt oder im Bau, rechnet der Neubau mit seiner Wohnfläche
   * statt mit der Formel (Julian, 18. November).
   */
  projekt?: Projekt | null;
  /** Die Nummer dieser Parzelle, für die Tafel «Parzellen im Projekt». */
  parzelleNr?: string | null;
  /**
   * Nachbarparzellen, auf denen das Register ebenfalls ein Projekt führt (2. Dezember, Parzelle 6425 in Kloten:
   * bewilligt in einem Gesuch mit der Parzelle daneben, mit gemeinsamer Tiefgarage). Steht als Risiko da.
   */
  projektNachbarn?: { nummer: string | null; status: ProjektStatus; wohnungen: number; wohnflaeche: number | null }[];
  /** Nur für das gemeinsame Projekt: seine Nutzfläche ist die Summe von Projekten; so heisst sie, und daher stammt sie. */
  festTitel?: string | null; festText?: string | null;
  /**
   * Nur für das gemeinsame Projekt: der Bestand ist die Summe der Häuser
   * aller Parzellen, jedes mit seinem eigenen Wert (bestandSumme).
   */
  bestandFest?: Bestand | null;
  /** Nur für das gemeinsame Projekt: der Arealbonus, der in der Nutzfläche schon steckt (0 bis 1). */
  arealGerechnet?: number;
  /**
   * Was der ÖREB-Kataster des Kantons zum Grundstück sagt (oerebRecht): welche
   * Vorschriften gelten und was ausser der Zone darauf liegt. Die Rechnung
   * ändert es nicht; es zeigt, ob die eingelesene Bauordnung die geltende ist.
   */
  recht?: OerebRecht | null;
}

export interface Neubau {
  gf: number; hnf: number;
  /** Volumen über Boden, m³: Geschossfläche mal Geschosshöhe. */
  kubatur: number;
  wohnungen: number;
  baukosten: number; abbruch: number; erloes: number;
  /** Was der Entwickler vom Erlös behält. */
  gewinn: number;
  landwert: number; jeM2: number;
  /** Baukosten je m³ Kubatur -- die Zahl, an der ein Bauherr die Annahme misst. */
  jeM3: number;
  /** Was eine Wohnung mittlerer Grösse in dieser Rechnung kostet. */
  wohnungPreis: number;
  /** Wie die Nutzfläche gerechnet ist: bewilligtes Projekt, Praxisformel, sonst Machbarkeit (Hülle). */
  hnfText: string;
  /** Gerechnet mit der Wohnfläche eines bewilligten Projekts (Gebäuderegister). */
  projekt: boolean;
  /** Gerechnet mit den Zahlen eines Projekts, von Hand eingegeben. */
  projektHand: boolean;
  /** Was die Formel ohne Projekt ergäbe, m² Nutzfläche. */
  hnfFormel: number;
  /** Baukosten je m² Nutzfläche mit Zuschlägen, und woraus sie bestehen. */
  baukostenJeM2: number;
  kosten: Kosten;
}

/** Die Baukosten je m² Nutzfläche und woraus sie bestehen. */
export interface Kosten { grund: number; hang: number; zuerich: number; klein: number; jeM2: number; vonHand: boolean }

/** Ein Neubau mit Mietwohnungen: was ein Anleger dafür zahlt, und was für das Land bleibt. */
export interface NeubauMiete {
  hnf: number;
  /** CHF je m² und Monat, und woher. */
  miete: number; mieteQuelle: string;
  ertrag: number; wert: number;
  baukosten: number; baukostenJeM2: number; abbruch: number; gewinn: number;
  landwert: number; jeM2: number;
  /** Rendite des Anlegers und fester Gewinn je m², wie gerechnet. */
  rendite: number; gewinnJeM2: number | null;
  /**
   * Die Zuschläge auf die Baukosten und was sie je m² ergäben. gerechnet: sie stecken im Preis. Julians Kette
   * (ANLEGER_ORTE) rechnet ohne sie; dann zeigt die Zahl, was sie kosten würden. Null bei Baukosten von Hand.
   */
  zuschlaege?: { hang: number; zuerich: number; klein: number; jeM2: number; gerechnet: boolean } | null;
}

export interface Bestand {
  wohnungen: number | null;
  baujahr: number | null;
  /** Vermietbare Fläche, m². */
  flaeche: number | null;
  /**
   * hand: eingegeben. register: Summe der Wohnungen im Gebäuderegister.
   * fussabdruck: geschätzt. gemischt: Haus mit Gewerbe, aus dem Fussabdruck,
   * weil das Register nur die Wohnungen führt.
   */
  flaecheArt: 'hand' | 'register' | 'fussabdruck' | 'gemischt' | null;
  /** Die Wohnungen laut Register, m²; bei «gemischt» der Teil der Fläche, der Wohnung ist. */
  flaecheWohnungen: number | null;
  /** Der Mieterspiegel: jede Wohnung mit Fläche und Miete, und woher die Miete stammt. */
  spiegel: SpiegelZeile[];
  /** CHF je m² und Monat. */
  mieteHeute: number | null;
  /** ertrag: Jahresertrag eingegeben. spiegel: Mieten je Wohnung eingegeben. hand: Miete je m² eingegeben. statistik: Durchschnitt des Kantons. */
  mieteArt: 'ertrag' | 'spiegel' | 'hand' | 'statistik';
  mieteQuelle: string;
  ertragHeute: number;
  /** Das Höhere aus Ertragswert und Flächenwert. */
  wert: number;
  /** Ertrag ÷ Rendite. */
  wertMiete: number;
  /** Fläche × Wert je m² (Tim, 20. November); null ohne Fläche oder Anteil. */
  wertFlaeche: number | null;
  /** CHF je m² vermietbare Fläche, für den Flächenwert. */
  jeM2: number | null;
  /** Welcher zählt. vergleich: Median der Einfamilienhäuser der Gemeinde, für Häuser mit ein oder zwei Wohnungen. */
  wertArt: 'miete' | 'flaeche' | 'vergleich' | 'liegenschaft';
  /**
   * Stadt Zürich: Grundstück × Preis ganzer Liegenschaften je m² Grundstück (15. Dezember, Julian zur Langstrasse 191:
   * «viel zu tief, müsste so zwischen 9 und 13 Mio. sein»). Fehlt in Entwürfen von vorher.
   */
  wertLiegenschaft?: number | null;
  liegenschaftJeM2?: number | null;
  liegenschaftText?: string | null;
  /**
   * Was Einfamilienhäuser in der Gemeinde kosten (Median, amtlich, nur ZH), für ein Haus mit ein oder zwei Wohnungen:
   * der Wert, wie es dasteht (15. Dezember, Julian: «gibt ja Objekte, die können wir nicht neu bauen, was der Wert
   * einfach so ist»). Fehlt in Entwürfen von vorher.
   */
  wertVergleich?: number | null;
  vergleichOrt?: string | null;
  /** Median der Inserate, CHF je m² und Monat; null ohne Inserate. */
  marktmiete: number | null;
  vergleiche: number;
  ertragMarkt: number | null;
  wertMarkt: number | null;
  /** Gesetzt, wenn hier die Häuser mehrerer Parzellen zusammengezählt sind. */
  haeuser?: number;
}

export interface SpiegelZeile {
  id: string; nr: string | null; geschoss: string | null; zimmer: number | null; flaeche: number | null;
  /** Netto-Miete im Monat, CHF; null ohne Fläche und ohne Eingabe. */
  miete: number | null;
  /** eingabe: Mieterspiegel oder Inserat. sonst: Fläche mal Miete je m². */
  quelle: 'eingabe' | 'gerechnet';
}

export interface Bewertung {
  studie: Studie;
  neubau: Neubau | null;
  neubauMiete: NeubauMiete | null;
  bestand: Bestand | null;
  /** Welche der drei Bewertungen den Preis bestimmt. */
  massgebend: 'neubau' | 'miete' | 'bestand' | null;
  wert: number | null;
  /** Wert minus Abschlag, auf 10'000 abgerundet; mit Nachbarn, wenn das mehr bringt. */
  empfehlung: number | null;
  /** Die Empfehlung für diese Parzelle allein. */
  empfehlungAllein: number | null;
  zusammen: Zusammen | null;
  /** Was die Bauordnung sagt; fehlt in Entwürfen von vor dem 2. Dezember. */
  bauordnung?: Bauordnung | null;
  /** Woher jede Zahl stammt: die Abschnitte der Machbarkeit und die Praxisformel. */
  herkunft: { titel: string; zeilen: Posten[] }[];
  /**
   * Der Massstab des Marktes: die Fläche zum Median dessen, was in der
   * Gemeinde für Wohnbauland bezahlt wurde (amtlich, nur ZH und BL).
   */
  landMarkt: { jeM2: number; wert: number } | null;
  erloesQuelle: ErloesQuelle;
  /**
   * Der Erlös je m² Nutzfläche, bei dem für dieses Grundstück genau der
   * Median dessen bleibt, was in der Gemeinde für Bauland bezahlt wurde.
   * Ein Abgleich mit dem Markt, auf 100 gerundet; null ohne amtlichen Landpreis.
   */
  erloesLand: number | null;
  /** Median der Kaufinserate je m²; null ohne Inserate. */
  erloesInserate: number | null;
  kaeufe: number;
  chancen: string[];
  risiken: string[];
}

/** Die Stadt Zürich, nicht der Kanton: die Gemeinde heisst in den amtlichen Preisen wie im Register «Zürich». */
export const inStadtZuerich = (e: Pick<CalcEingabe, 'kanton' | 'umfeld'>): boolean =>
  e.kanton === 'ZH' && (e.umfeld?.gemeinde ?? '').trim().toLowerCase() === 'zürich';

const pos = (v: number | null | undefined): number | null => (v != null && Number.isFinite(v) && v > 0 ? v : null);
const de = (n: number, stellen = 0) => n.toLocaleString('de-CH', { maximumFractionDigits: stellen });
// Uster nennt für seine Wohnzonen keine Höhe in Metern: eine leere Angabe darf die Seite nie abstürzen lassen.
const hoeheText = (z: { gebaeudehoehe: number | null }) => (z.gebaeudehoehe != null ? `${de(z.gebaeudehoehe, 1)} m` : 'keine Zahl in der Bauordnung');
const prozent = (anteil: number) => Math.round(anteil * 100);
/** Ein Satz endet mit einem Punkt -- auch wenn er auf «Mio.» ausgeht, nur mit einem. */
const satz = (s: string) => (s.endsWith('.') ? s : `${s}.`);

export function median(werte: number[]): number | null {
  const s = werte.filter(w => Number.isFinite(w)).sort((a, b) => a - b);
  if (!s.length) return null;
  const mitte = Math.floor(s.length / 2);
  return s.length % 2 ? s[mitte] : (s[mitte - 1] + s[mitte]) / 2;
}

/**
 * Was Mieter im Kanton im Durchschnitt zahlen, CHF je m² und Monat
 * (Bundesamt für Statistik, Strukturerhebung). Mit Baujahr der Wert der
 * Bauperiode. Es sind Bestandsmieten: ein Inserat verlangt meist mehr.
 */
export function mieteStatistik(kanton: string | null | undefined, baujahr?: number | null): { wert: number; text: string } | null {
  const k = kanton ? MIETEN[kanton.toUpperCase()] : null;
  if (!k) return null;
  const i = baujahr ? k.perioden.findIndex(([bis]) => baujahr <= bis) : -1;
  const wert = i >= 0 ? k.perioden[i][1] : null;
  if (wert == null) return { wert: k.total, text: `Durchschnitt Kanton ${kanton!.toUpperCase()}, BFS ${MIETEN_JAHR}` };
  const von = i > 0 ? k.perioden[i - 1][0] + 1 : null, bis = k.perioden[i][0];
  const periode = von == null ? `bis ${bis}` : bis >= 9999 ? `ab ${von}` : `${von} bis ${bis}`;
  return { wert, text: `Durchschnitt Kanton ${kanton!.toUpperCase()} für Baujahre ${periode}, BFS ${MIETEN_JAHR}` };
}

/** Die Zone, wie gerechnet wird: was ein Mensch eingibt, gilt vor Zonenplan und Liste. */
export function zoneMitHand(zone: ZonenRegeln | null, hand: VonHand): ZonenRegeln | null {
  const az = pos(hand.az), vg = pos(hand.vollgeschosse);
  if (!az && !vg) return zone;
  return {
    bezeichnung: zone?.bezeichnung ?? null, abkuerzung: zone?.abkuerzung ?? null, gemeinde: zone?.gemeinde ?? null,
    az: az ?? zone?.az ?? null, bmz: zone?.bmz ?? null, uez: zone?.uez ?? null,
    vollgeschosse: vg ?? zone?.vollgeschosse ?? null, dachgeschosse: zone?.dachgeschosse ?? null, untergeschosse: zone?.untergeschosse ?? null,
    hoehe: zone?.hoehe ?? null, hoeheArt: zone?.hoeheArt ?? null, firsthoehe: zone?.firsthoehe ?? null, wohnanteilMin: zone?.wohnanteilMin ?? null,
    rechtsstatus: zone?.rechtsstatus ?? null, dokument: zone?.dokument ?? null, quelle: 'hand', bauzone: zone?.bauzone ?? null,
  };
}

/**
 * Die Häuser mehrerer Parzellen als ein Bestand. Jedes Haus zählt mit
 * seinem eigenen Wert (dem Höheren aus Ertrag und Fläche): zusammenlegen
 * ändert an den Häusern nichts.
 */
export function bestandSumme(teile: Bestand[]): Bestand {
  if (teile.length === 1) return teile[0];
  const summe = (f: (b: Bestand) => number | null | undefined) => teile.reduce((s, b) => s + (f(b) ?? 0), 0);
  const [haupt] = teile;
  const flaeche = summe(b => b.flaeche) || null, ertragHeute = summe(b => b.ertragHeute);
  const markt = teile.every(b => b.wertMarkt != null);
  return {
    ...haupt, haeuser: teile.length, wohnungen: summe(b => b.wohnungen) || null, flaeche, flaecheWohnungen: null,
    spiegel: teile.flatMap(b => b.spiegel), mieteHeute: flaeche ? ertragHeute / 12 / flaeche : null,
    mieteQuelle: [...new Set(teile.map(b => b.mieteQuelle))].join('; '),
    ertragHeute, wert: summe(b => b.wert), wertMiete: summe(b => b.wertMiete),
    // Der Flächenwert gilt je Haus (Baujahr, Lage): als Summe steht nur, was je Haus zählt.
    wertFlaeche: null, jeM2: null, wertArt: 'miete', wertVergleich: null, vergleichOrt: null, wertLiegenschaft: null, liegenschaftJeM2: null, liegenschaftText: null,
    ertragMarkt: markt ? summe(b => b.ertragMarkt) : null, wertMarkt: markt ? summe(b => b.wertMarkt) : null,
  };
}

/** Was die Bauordnung zur Zone sagt und was davon gerechnet ist (Bewertung.bauordnung). */
function bauordnungLesen(o: {
  kanton: string | null; gemeinde: string | null | undefined; zone: ZonenRegeln | null; flaeche: number; praxis: Praxis | null;
  a: CalcAnnahmen; familie: number; areal: number; hnf: number;
  /** Die Nutzfläche stammt aus einem Projekt: kein Bonus und keine Stufe ist «gerechnet». */
  fest: boolean;
  /** Wie das Projekt heisst («Bewilligtes Projekt») und woher seine Fläche stammt; seine Wohnungen, wo das Register sie nennt. */
  festTitel?: string | null; festText?: string | null;
  mix?: ReturnType<typeof projektMix>;
  recht: OerebRecht | null;
}): Bauordnung | null {
  const { zone, a } = o;
  if (!zone) return null;
  const b = bzoFuer(o.kanton, o.gemeinde), z = bzoZone(b, zone.abkuerzung);
  const rechtskraft = o.recht?.vorschriften ?? [];
  const kataster = {
    rechtskraft, ausserdem: o.recht?.ausserdem ?? [], aenderungen: o.recht?.aenderungen ?? [],
    // Gleich ist die Fassung, wenn der Kataster genau das eingelesene Dokument nennt.
    fassung: (b && z && rechtskraft.some(v => v.url) ? (rechtskraft.some(v => v.url === b.url) ? 'gleich' : 'anders') : null) as Bauordnung['fassung'],
  };
  const pz = (x: number) => `${de(Math.round(x * 1000) / 10, 1)} %`;
  const kopf = { gemeinde: o.gemeinde ?? zone.gemeinde ?? null, kuerzel: zone.abkuerzung, dokument: zone.dokument };
  if (!b || !z) {
    const masse = [
      pos(zone.az) ? { titel: 'Ausnützung', wert: pz(zone.az!) } : null,
      pos(zone.bmz) ? { titel: 'Baumassenziffer', wert: `${de(zone.bmz!, 2)} m³/m²` } : null,
      pos(zone.vollgeschosse) ? { titel: 'Vollgeschosse', wert: de(zone.vollgeschosse!) } : null,
      zone.dachgeschosse != null ? { titel: 'Dachgeschosse', wert: de(zone.dachgeschosse) } : null,
      zone.untergeschosse != null ? { titel: 'Untergeschosse', wert: de(zone.untergeschosse) } : null,
      pos(zone.hoehe) ? { titel: zone.hoeheArt ?? 'Höhe', wert: `${de(zone.hoehe!, 1)} m` } : null,
    ].filter((x): x is { titel: string; wert: string } => !!x);
    return {
      eingelesen: false, ...kopf, ...kataster, titel: null, stand: null, url: null, gelesen: null, masse,
      masseQuelle: zone.quelle === 'kanton' ? 'Zonenplan des Kantons' : zone.quelle === 'hand' ? 'von Hand eingegeben' : 'eigene Liste',
      boni: [], abweichungen: [], stufen: [],
      hinweise: [b ? `Die Zone ${zone.abkuerzung ?? zone.bezeichnung ?? ''} steht nicht in der eingelesenen Bauordnung von ${b.gemeinde}: Boni sind nicht geprüft.`
        : `Die Bauordnung von ${kopf.gemeinde ?? 'dieser Gemeinde'} ist nicht eingelesen: Boni für Familienwohnungen, Arealüberbauung oder Gewerbe und die Grenzabstände sind nicht geprüft.`],
    };
  }
  const arealMin = bzoArealMin(b, z);
  const arealOk = !!arealMin && o.flaeche >= arealMin;
  const boni: Bauordnung['boni'] = [];
  if (z.familie > 0) {
    // Stammt die Nutzfläche aus einem Projekt des Registers, lässt sich die Bedingung an seinen Wohnungen messen.
    const r = b.familieRegel, mx = o.fest && r && !(o.familie > 0) ? o.mix ?? null : null;
    const erfuellt = mx && r ? mx.gross / mx.wohnungen > r.anteilWohnungen && mx.flaecheGross / mx.flaeche > r.anteilFlaeche : null;
    boni.push({
      titel: 'Familienwohnungen', prozent: z.familie, artikel: b.artikel.familie ?? '', bedingung: b.familieBedingung ?? '',
      stand: o.familie > 0 ? 'gerechnet' : erfuellt ? 'erfuellt' : erfuellt === false ? 'nicht' : 'moeglich',
      text: o.familie > 0 ? 'gerechnet' : erfuellt ? 'im Projekt erfüllt' : erfuellt === false ? 'im Projekt nicht erfüllt' : o.fest ? 'offen: Nutzfläche laut Projekt' : 'nicht gerechnet',
      ...(mx && r ? { detail: `${o.festTitel ?? 'Projekt'}: ${de(mx.gross)} von ${de(mx.wohnungen)} Wohnungen ab ${de(r.zimmerAb)} Zimmern, ${de(Math.round(mx.flaecheGross / mx.flaeche * 100))} % der Wohnfläche (Gebäuderegister)` } : {}),
    });
  }
  if (z.areal > 0) boni.push({
    titel: 'Arealüberbauung', prozent: z.areal, artikel: b.artikel.areal ?? '', bedingung: `ab ${m2(arealMin ?? 0)} Arealfläche`,
    stand: o.areal > 0 ? 'gerechnet' : arealOk ? 'moeglich' : 'nicht',
    text: o.areal > 0 ? 'gerechnet' : arealOk ? (o.familie > 0 ? 'nicht zusätzlich gerechnet' : 'möglich, nicht gerechnet') : `nicht erfüllt: ${m2(o.flaeche)}`,
  });
  if (z.gewerbe > 0) boni.push({
    titel: 'Gewerbe', prozent: z.gewerbe, artikel: b.artikel.gewerbe ?? '', bedingung: b.gewerbeBedingung ?? '', stand: 'moeglich', text: 'nicht gerechnet: CALC rechnet Wohnungen',
  });
  const stufen: Bauordnung['stufen'] = [];
  if (o.praxis) {
    const fam = z.familie > 0 ? z.familie : 0;
    // Was gerechnet ist, bestimmt die Bonusstufe; sonst zeigt sie, was der Familienbonus brächte.
    const faktor = o.areal > 0 ? (1 + o.areal) * (o.familie > 0 ? 1 + o.familie : 1) : 1 + fam;
    const bonusTitel = o.areal > 0 ? (o.familie > 0 ? 'mit Familien- und Arealbonus' : `mit Arealbonus (+${prozent(o.areal)} %)`) : `mit Familienbonus (+${prozent(fam)} %)`;
    // Ohne Ausnützungsziffer und Vollgeschosse (Bülach rechnet mit Baumasse) gibt es keine Stufen über der Formel.
    const h = bzoHoechstens(o.flaeche, z, faktor - 1, a.hnfFaktor);
    const jeGeschoss = h ? h.hnf / h.geschosse : 0;
    stufen.push({ titel: 'Praxisformel', hnf: o.praxis.hnf, text: `${de(o.praxis.vg)} Vollgeschosse und ${de(o.praxis.attika, 2)} Geschoss darüber, ohne Bonus` });
    if (faktor > 1) stufen.push({ titel: bonusTitel, hnf: o.praxis.hnf * faktor, text: [o.areal > 0 ? b.artikel.areal : null, o.areal > 0 && !(o.familie > 0) ? null : b.artikel.familie].filter(Boolean).join(', ') });
    if (h?.oben) stufen.push({ titel: 'mit ganzem Attika- oder Dachgeschoss', hnf: jeGeschoss * (z.vollgeschosse! + 1), text: 'zählt nicht zur Ausnützung, soweit es ein durchschnittliches Vollgeschoss nicht übersteigt (§ 255 Abs. 2 PBG)' });
    // Keine «Obergrenze»: gerechnet ist sie mit dem Anteil Nutzfläche der Formel, und Projekte kamen schon darüber.
    if (h?.unten) stufen.push({ titel: 'dazu ein anrechenbares Untergeschoss', hnf: h.hnf, text: `rechnerisch das Höchste bei ${prozent(a.hnfFaktor)} % Nutzfläche an der Geschossfläche; nur, wo das Gelände Wohnräume im Untergeschoss zulässt` });
    for (const s of stufen) s.gerechnet = !o.fest && o.hnf > 0 && Math.abs(s.hnf - o.hnf) < o.hnf * 0.005;
    for (const x of b.belege ?? []) if (x.zone === zone.abkuerzung) stufen.push({ titel: 'in Projekten erreicht', hnf: o.flaeche * x.von, bis: o.flaeche * x.bis, text: `${x.text}; umgerechnet auf dieses Grundstück` });
    // Womit gerechnet ist, wenn nicht mit einer Stufe der Formel: das Projekt als eigene Zeile.
    if (o.fest && o.festTitel && o.hnf > 0) stufen.push({ titel: o.festTitel, hnf: o.hnf, text: o.festText ?? '', gerechnet: true, projekt: true });
  } else if (z.bmz && z.vollgeschosse == null && z.gebaeudehoehe != null && o.flaeche > 0) {
    // Baumasse ohne Vollgeschosse (Bülach, 10. Dezember, Julian: «beides machen»): CALC teilt die Baumasse durch
    // die Geschosshöhe der Annahmen; daneben steht, was das Modell des Kantons aus derselben Baumasse macht.
    const volumen = o.flaeche * z.bmz * (1 + o.areal);
    const k = bmzNachKanton(volumen, z.gebaeudehoehe);
    stufen.push({ titel: 'Baumasse ÷ Geschosshöhe', hnf: volumen / a.geschosshoehe * a.hnfFaktor,
      text: `${m2(o.flaeche)} × ${de(z.bmz, 2)} m³/m² ÷ ${de(a.geschosshoehe, 1)} m × ${prozent(a.hnfFaktor)} %` });
    stufen.push({ titel: 'Modell des Kantons', hnf: k.von * a.hnfFaktor, bis: k.bis * a.hnfFaktor,
      text: `Flachdach mit Attika, ${de(k.vollgeschosse)} Vollgeschosse in ${de(z.gebaeudehoehe, 1)} m, Geschosshöhe 3.30 bis 2.70 m, ohne Aussenwand (Kanton Zürich, Modell maximale Geschossfläche 2021); × ${prozent(a.hnfFaktor)} %` });
    for (const s of stufen) s.gerechnet = !o.fest && o.hnf > 0 && s.bis == null && Math.abs(s.hnf - o.hnf) < o.hnf * 0.005;
    if (o.fest && o.festTitel && o.hnf > 0) stufen.push({ titel: o.festTitel, hnf: o.hnf, text: o.festText ?? '', gerechnet: true, projekt: true });
  }
  return {
    eingelesen: true, ...kopf, ...kataster, titel: b.titel, stand: b.stand, url: b.url, gelesen: b.gelesen,
    masse: z.az != null ? [
      { titel: 'Ausnützung', wert: pz(z.az) }, { titel: 'Vollgeschosse', wert: de(z.vollgeschosse ?? 0) },
      { titel: 'Dachgeschosse, anrechenbar', wert: de(z.dachgeschosse) }, { titel: 'Attikageschoss', wert: de(z.attika) },
      { titel: 'Untergeschosse, anrechenbar', wert: de(z.untergeschosse) }, { titel: 'Gebäudehöhe', wert: hoeheText(z) },
    ] : [
      // Eine Bauordnung mit Baumasse (Bülach) nennt keine Ausnützung und keine Zahl der Geschosse.
      ...(z.bmz != null ? [{ titel: 'Baumassenziffer, Hauptgebäude', wert: `${de(z.bmz, 2)} m³/m²` }] : []),
      { titel: 'Vollgeschosse', wert: z.vollgeschosse != null ? de(z.vollgeschosse) : 'frei im Rahmen der Höhen' },
      { titel: z.firsthoehe === null && z.bmz != null && z.bmz >= 4 ? 'Gesamthöhe' : 'Gebäudehöhe', wert: hoeheText(z) },
      ...(z.firsthoehe ? [{ titel: 'Firsthöhe', wert: `${de(z.firsthoehe, 1)} m` }] : []),
      ...(z.freiflaeche ? [{ titel: 'Freiflächenziffer, mindestens', wert: `${prozent(z.freiflaeche)} %` }] : []),
    ],
    masseQuelle: b.artikel.grundmasse, boni, hinweise: b.hinweise,
    abweichungen: zone.quelle === 'kanton' ? bzoAbgleich(z, zone) : [], stufen,
  };
}

export function bewerten(e: CalcEingabe): Bewertung {
  // Eine Toplage hebt den Verkaufspreis je m²; alles, was daran hängt
  // (Neubau, Baukostenstufe, Flächenwert des Bestands), folgt.
  const lage = pos(e.annahmen.lage) ? Math.min(1, e.annahmen.lage!) : 0;
  const a = lage ? { ...e.annahmen, erloes: Math.round((e.annahmen.erloes * (1 + lage)) / 100) * 100 } : e.annahmen;
  const u = e.umfeld, g = e.grundlage;
  const zone = zoneMitHand(g.zone, e.hand);
  const studie = studieRechnen({ ...g, zone, annahmen: a });
  const flaeche = studie.flaeche;
  const ort = u.gemeinde || 'der Gemeinde';
  // Nutzfläche nach der Praxisformel; nur wo die Zone keine Ziffer nennt,
  // die Machbarkeit mit Hülle und Grenzabständen.
  const bauzone = pos(g.bauzoneM2) && g.bauzoneM2! < flaeche * 0.98 ? g.bauzoneM2! : flaeche;
  const praxis = hnfPraxis(bauzone, zone, a);
  // Ein Nachbar ohne eigene Ziffer und ohne Umriss: die Dichte der Hauptparzelle.
  const geliehen = !praxis && !studie.rechenbar && pos(e.dichte) && nachbarArt(flaeche, zone, a) === 'dichte' ? flaeche * e.dichte! : null;
  // Ein bewilligtes Projekt hat seine eigenen Zahlen: sie gelten vor jeder Formel.
  const projekt = projektZaehlt(e.projekt) ? e.projekt : null;
  // Zahlen eines Projekts von Hand gehen allem vor: sie stammen aus den Plänen.
  const handHnf = pos(e.hand.projektHnf), handKosten = pos(e.hand.projektBaukosten);
  // Das gemeinsame Projekt mehrerer Parzellen rechnet ohne Nachbarn und mit deren Summe als Nutzfläche (arealGerechnet gesetzt).
  const imProjekt = e.arealGerechnet !== undefined;
  // Stammt die Nutzfläche aus einem Projekt statt aus der Formel, ist kein Bonus der Bauordnung «gerechnet».
  const fest = imProjekt ? !!pos(e.hand.projektHnfZusammen) || !!e.festTitel : !!handHnf || !!projekt;
  const festTitel = !fest ? null : imProjekt ? e.festTitel ?? 'Gemeinsames Projekt, von Hand eingegeben'
    : handHnf ? 'Projekt, von Hand eingegeben' : projekt!.status === 'im Bau' ? 'Projekt im Bau' : 'Bewilligtes Projekt';
  const festText = !fest ? null : imProjekt && e.festTitel ? e.festText ?? 'Wohnfläche laut Gebäuderegister'
    : !imProjekt && !handHnf ? 'Wohnfläche laut Gebäuderegister' : 'aus Plänen oder Angaben des Bauherrn';
  // Die Boni der Bauordnung gehören in die Formel (2. Dezember, Julian: «unsere Formel dann auch anpassen mit den
  // anderen, da muss auch das rein»). Wo die Bauordnung gelesen ist und die Zone ihn kennt, rechnet der Familienbonus
  // von selbst mit; «familieAus» schaltet ihn ab. Wo nichts gelesen ist, gilt er nur, wenn ihn jemand setzt.
  // Die Arealüberbauung zählt ab der Arealfläche der Bauordnung auch für eine einzelne Parzelle.
  // Projektzahlen kennen ihren eigenen Wert: auf sie kommt kein Bonus.
  const bzo = bzoFuer(e.kanton, u.gemeinde), bzoZ = bzoZone(bzo, zone?.abkuerzung);
  const familie = pos(a.familienBonus) ? Math.min(0.5, a.familienBonus!) : !a.familieAus && bzoZ && bzoZ.familie > 0 ? bzoZ.familie : 0;
  const arealMinZone = bzoArealMin(bzo, bzoZ);
  const arealSelbst = !imProjekt && bzoZ && bzoZ.areal > 0 && arealMinZone && bauzone >= arealMinZone ? bzoZ.areal : 0;
  // Für das gemeinsame Projekt gilt, was die eingelesene Bauordnung für die Zone sagt (Bülach WG 3.0A: ab 5 000 m²,
  // WG 3.0B gar nicht); nur wo nichts eingelesen ist, gelten die beiden Annahmen.
  const arealGrenze = bzoZ ? (bzoZ.areal > 0 ? arealMinZone ?? a.arealMin : Infinity) : a.arealMin;
  const arealProzent = bzoZ ? bzoZ.areal : a.arealBonus;
  // Ob zwei Boni zusammen gelten, sagt eine Bauordnung selten (Kloten sagt es nicht): gerechnet wird der grössere,
  // der andere steht als Chance da.
  const bonusFormel = Math.max(familie, arealSelbst);
  // Die geliehene Dichte trägt den Bonus der Hauptparzelle schon (Projekt oder Formel): auf sie kommt keiner obendrauf,
  // auch nicht im Wert des Nachbarn allein (sonst stand er mit dem Bonus über den Knopf zweimal da, und das gemeinsame
  // Projekt war «weniger wert als die Parzellen einzeln»).
  const formelHnf = geliehen ?? (praxis?.hnf ?? (studie.rechenbar ? studie.hnfNeu : 0)) * (1 + bonusFormel);
  const rechenbar = !!handHnf || !!projekt || !!praxis || studie.rechenbar || geliehen != null;
  const hnf = handHnf ?? (projekt ? projekt.wohnflaeche : formelHnf);
  const gf = handHnf || projekt || geliehen != null ? hnf / a.hnfFaktor : (praxis ? praxis.hnf / a.hnfFaktor : studie.rechenbar ? studie.gfNeu : 0) * (1 + bonusFormel);
  const wohnungenNeu = !handHnf && projekt && projekt.wohnungen ? projekt.wohnungen : Math.floor(hnf / a.wohnungM2);

  // ---- Neubau: was für das Land bleibt
  const zuschlag = (1 + hangZuschlag(u.neigung)) * (1 + zuerichZuschlag(u.zuerichKm));
  // Je m² Nutzfläche, für eine Nutzfläche nf: ob ein Projekt klein ist, hängt an seiner Grösse.
  const kostenBei = (erloes: number, nf = hnf): Kosten => {
    if (handKosten && hnf > 0) { const je = Math.round(handKosten / hnf); return { grund: je, hang: 0, zuerich: 0, klein: 0, jeM2: je, vonHand: true }; }
    if (a.baukostenHnf) return { grund: a.baukostenHnf, hang: 0, zuerich: 0, klein: 0, jeM2: a.baukostenHnf, vonHand: true };
    const grund = baukostenNachErloes(erloes);
    const vor = grund * zuschlag, klein = kleinZuschlag(nf * vor, a);
    return { grund, hang: hangZuschlag(u.neigung), zuerich: zuerichZuschlag(u.zuerichKm), klein, jeM2: Math.round(vor * (1 + klein) / 10) * 10, vonHand: false };
  };
  const abbruch = (studie.gfBestand ?? 0) * a.abbruch;
  // Landwert = Erlös − Baukosten − Abbruch − Gewinn, alles je m² Nutzfläche.
  const landBei = (erloes: number) => hnf * (erloes * (1 - a.marge) - kostenBei(erloes).jeM2) - abbruch;
  let neubau: Neubau | null = null;
  if (rechenbar) {
    const kosten = kostenBei(a.erloes);
    const erloes = hnf * a.erloes, baukosten = handKosten ?? hnf * kosten.jeM2;
    const kubatur = gf * a.geschosshoehe;
    const landwert = erloes - baukosten - abbruch - erloes * a.marge;
    neubau = {
      gf, hnf, kubatur, wohnungen: wohnungenNeu, baukosten, abbruch, erloes, projekt: !handHnf && !!projekt, projektHand: !!handHnf, hnfFormel: formelHnf,
      hnfText: handHnf ? 'Projekt, von Hand eingegeben'
        : projekt ? `${projektSatz(projekt)} (Gebäuderegister${projekt.stand ? `, Stand ${projekt.stand}` : ''})`
        : praxis ? `Praxisformel: ${praxis.text}` : geliehen != null ? 'Annahme: dieselbe Dichte wie die Hauptparzelle' : 'Machbarkeit: Ziffer und Hülle, die engere gilt',
      gewinn: erloes * a.marge, landwert, jeM2: flaeche ? landwert / flaeche : 0,
      jeM3: kubatur > 0 ? baukosten / kubatur : 0, wohnungPreis: a.erloes * a.wohnungM2,
      baukostenJeM2: kosten.jeM2, kosten,
    };
  }

  // ---- Neubau zum Vermieten: was ein Anleger zahlt, minus Bau und Gewinn
  let neubauMiete: NeubauMiete | null = null;
  const neuMiete = median((e.hand.vergleiche ?? []).filter(v => pos(v.flaeche) && pos(v.miete)).map(v => v.miete / v.flaeche));
  const neuStatistik = mieteStatistik(e.kanton, 9999);
  // Wo Julian die Neubaumiete genannt hat, gilt sie; die Statistik kennt nur Durchschnitte aller neuen Wohnungen.
  const anleger = ANLEGER_ORTE[(u.gemeinde ?? '').trim().toLowerCase()] ?? null;
  const mieteJahr = pos(a.mieteNeubauJahr) ? a.mieteNeubauJahr! : anleger?.mieteJahr ?? null;
  const gewinnM2 = pos(a.gewinnMieteM2) ? a.gewinnMieteM2! : anleger?.gewinnM2 ?? null;
  const neuPraxis = mieteJahr ? mieteJahr / 12 : null;
  const renditeNeu = pos(a.renditeNeubau) ? a.renditeNeubau! : anleger?.rendite ?? a.rendite;
  // Julians Kette rechnet 6'500 ohne Zuschläge; ohne sie gelten Zuschläge und 20 % Gewinn wie bisher.
  const kette = !!(anleger || gewinnM2);
  if (rechenbar && pos(renditeNeu) && (neuMiete || neuPraxis || neuStatistik)) {
    const miete = neuMiete ?? neuPraxis ?? neuStatistik!.wert;
    const ertrag = hnf * miete * 12, wert = ertrag / renditeNeu;
    const vor = a.baukostenMiete * zuschlag, klein = kleinZuschlag(hnf * vor, a);
    const mitZuschlag = Math.round(vor * (1 + klein) / 10) * 10;
    const baukostenJeM2 = handKosten ? Math.round(handKosten / hnf) : kette ? a.baukostenMiete : mitZuschlag;
    const baukosten = handKosten ?? hnf * baukostenJeM2;
    const gewinn = gewinnM2 ? hnf * gewinnM2 : wert * a.marge;
    const landwert = wert - baukosten - abbruch - gewinn;
    neubauMiete = {
      hnf, miete, mieteQuelle: neuMiete ? 'Median der eingetragenen Inserate'
        : neuPraxis ? `Annahme: CHF ${de(mieteJahr!)} je m² und Jahr im Neubau mit gutem Wohnungsmix (${pos(a.mieteNeubauJahr) ? 'von Hand' : 'Julian, 2. Dezember'})` : neuStatistik!.text,
      ertrag, wert, baukosten, baukostenJeM2, abbruch, gewinn, landwert, jeM2: flaeche ? landwert / flaeche : 0, rendite: renditeNeu, gewinnJeM2: gewinnM2,
      zuschlaege: handKosten ? null : { hang: hangZuschlag(u.neigung), zuerich: zuerichZuschlag(u.zuerichKm), klein, jeM2: mitZuschlag, gerechnet: !kette },
    };
  }

  // ---- Bestand: was das Haus mit seinen Mieten wert ist
  const haupt = [...g.gebaeude].sort((x, y) => (y.grundflaeche ?? 0) - (x.grundflaeche ?? 0))[0];
  const wohnungen = g.gebaeude.reduce((s, x) => s + (x.wohnungen ?? 0), 0) || null;
  const vergleiche = (e.hand.vergleiche ?? []).filter(v => pos(v.flaeche) && pos(v.miete));
  const ertragHand = pos(e.hand.mietertragJahr);
  const flaecheHand = pos(e.hand.wohnflaeche);
  // Die Wohnungen laut Register: ihre Fläche ist die vermietbare, genauer als jeder Fussabdruck.
  const liste = g.gebaeude.flatMap(x => x.wohnungsliste ?? []);
  const flaecheRegister = liste.length && liste.every(w => pos(w.flaeche)) ? liste.reduce((s, w) => s + w.flaeche!, 0) : null;
  const schaetzung = studie.gfBestand != null ? studie.gfBestand * a.hnfFaktor : null;
  // Ein Haus mit Gewerbe: das Register kennt nur die Wohnungen, Läden und Büros fehlen.
  const gemischt1040 = !flaecheHand && flaecheRegister != null && schaetzung != null && schaetzung > flaecheRegister
    && g.gebaeude.some(x => x.kategorie === 1040);
  // Ein Wohnhaus mit Nebennutzung (1030), dessen unterste Wohnung über dem Parterre liegt: darunter sind Läden oder
  // Büros, die das Register nicht führt (15. Dezember, Julian zur Langstrasse 191: «kann nicht sein ... Hauptnutzfläche
  // 75 m² ... chegge auch die Stöcke»; Wohnungen im 1. bis 4. Stock, das Parterre ohne Wohnung). Gezählt wird je Geschoss
  // ohne Wohnung die Grundfläche mal den Anteil Nutzfläche, nicht das ganze Haus: unter 1030 stehen auch Bauernhäuser
  // mit Scheune, deren Fläche keine Miete bringt.
  const stockNr = (t: string | null | undefined) => (t === 'Parterre' ? 0 : Number(/^(\d+)\. Stock$/.exec(t ?? '')?.[1] ?? NaN));
  const haus1030 = g.gebaeude.length === 1 && g.gebaeude[0].kategorie === 1030 ? g.gebaeude[0] : null;
  const stoecke = haus1030 ? (haus1030.wohnungsliste ?? []).map(w => stockNr(w.geschoss)) : [];
  const ohneWohnung = haus1030 && stoecke.length && stoecke.every(Number.isFinite) && pos(haus1030.grundflaeche) && pos(haus1030.geschosse)
    ? Math.min(Math.min(...stoecke), haus1030.geschosse! - 1) : 0;
  // Erst ab drei Wohnungen: ein Haus mit ein oder zwei Wohnungen über dem Parterre ist eher ein Bauernhaus mit Scheune
  // (Kehlhofstrasse 22, Maur: 1810, Wohnungen im 1. und 2. Stock, 401 m² Grundfläche) als ein Haus mit Laden.
  const unten = !flaecheHand && flaecheRegister != null && ohneWohnung > 0 && (wohnungen ?? 0) >= 3 ? haus1030!.grundflaeche! * a.hnfFaktor * ohneWohnung : 0;
  const gemischt = gemischt1040 || unten > 0;
  const flaecheB = flaecheHand ?? (gemischt1040 ? schaetzung : unten > 0 ? flaecheRegister! + unten : flaecheRegister) ?? schaetzung;
  const statistik = mieteStatistik(e.kanton, haupt?.baujahr);
  const mieteHand = pos(e.hand.mieteHeute);
  const satzJeM2 = mieteHand ?? statistik?.wert ?? null;
  const eingegeben = e.hand.wohnungMiete ?? {};
  const spiegel: SpiegelZeile[] = liste.map(w => {
    const m = pos(eingegeben[w.id]);
    return { ...w, miete: m ?? (pos(w.flaeche) && satzJeM2 ? w.flaeche! * satzJeM2 : null), quelle: m ? 'eingabe' : 'gerechnet' };
  });
  const ausSpiegel = spiegel.some(z => z.quelle === 'eingabe') && spiegel.every(z => z.miete != null) && !flaecheHand
    ? spiegel.reduce((s, z) => s + z.miete!, 0) * 12 : null;
  // Bei Gewerbe im Haus kommt zum Mieterspiegel der Rest der Fläche, zur Miete je m².
  const rest = gemischt && satzJeM2 ? (flaecheB! - flaecheRegister!) * satzJeM2 * 12 : 0;
  const ertragHeute = ertragHand ?? (ausSpiegel != null ? ausSpiegel + rest : null) ?? (flaecheB && satzJeM2 ? flaecheB * satzJeM2 * 12 : null);
  // Ein Mehrfamilienhaus laut Register, oder jemand hat Mieten eingetragen.
  const vermietet = (wohnungen ?? 0) >= 3 || !!ertragHand || !!mieteHand || !!flaecheHand || vergleiche.length > 0 || ausSpiegel != null;
  // Ein Haus mit ein oder zwei Wohnungen hat auch einen Wert, wie es dasteht, nicht nur als Bauland (15. Dezember,
  // Julian: «nicht nur auf den Neubau, sondern auch Ist-Preis ... Objekte, die können wir nicht neu bauen»). Vorher
  // rechnete CALC hier nur den Neubau (Kehlhofstrasse 22, Maur: zwei Wohnungen, Bestand «keiner»). Massstab ist, was
  // Einfamilienhäuser in der Gemeinde kosten (amtlich), dazu Ertrag und Fläche wie beim Mehrfamilienhaus; das
  // Höchste zählt. Häuser mit Gewerbe nicht: deren Wert kommt aus den Mieten.
  const klein = wohnungen != null && wohnungen <= 2 && !gemischt1040 && g.gebaeude.every(x => x.kategorie == null || x.kategorie < 1040);
  const wertVergleich = klein && pos(u.efh?.m) ? u.efh!.m : null;
  // Stadt Zürich: so werden ganze Häuser dieser Zone gehandelt, je m² Grundstück (Langstrasse 191: 237 m² zu CHF
  // 39'015 sind 9.25 Mio., Julian erwartete 9 bis 13; CALC rechnete 5.36 Mio. aus der Fläche). Nur mit Haus darauf,
  // nur in der Zone, für die der Preis gilt.
  const lg = u.liegenschaft;
  const wertLiegenschaft = inStadtZuerich(e) && lg && pos(lg.jeM2) && flaeche > 0 && g.gebaeude.length > 0 && zoneSpalte(g.zone?.abkuerzung) === lg.zone
    ? flaeche * lg.jeM2 : null;
  let bestand: Bestand | null = null;
  if (e.bestandFest !== undefined) bestand = e.bestandFest;
  else if ((vermietet || klein || wertLiegenschaft != null) && ertragHeute && pos(a.rendite)) {
    const marktmiete = median(vergleiche.map(v => v.miete / v.flaeche));
    const ertragMarkt = marktmiete && flaecheB ? flaecheB * marktmiete * 12 : null;
    const eingabeZahl = spiegel.filter(z => z.quelle === 'eingabe').length;
    const art: Bestand['mieteArt'] = ertragHand ? 'ertrag' : ausSpiegel ? 'spiegel' : mieteHand ? 'hand' : 'statistik';
    const wertMiete = ertragHeute / a.rendite;
    // Entwürfe von vor dem 20. November kennen den Anteil nicht: dann gilt Tims Vorgabe. 0 schaltet den Flächenwert ab.
    // Ältere Häuser nur in der Stadt Zürich, Häuser ab 1970 überall (flaechenAnteil).
    const anteil = flaechenAnteil(e, haupt?.baujahr)?.anteil ?? 0;
    const jeM2 = pos(anteil) && pos(a.erloes) ? Math.round((a.erloes * anteil!) / 100) * 100 : null;
    const wertFlaeche = jeM2 && flaecheB ? flaecheB * jeM2 : null;
    bestand = {
      wohnungen, baujahr: haupt?.baujahr ?? null, flaeche: flaecheB,
      flaecheArt: flaecheHand ? 'hand' : gemischt ? 'gemischt' : flaecheRegister ? 'register' : flaecheB ? 'fussabdruck' : null,
      flaecheWohnungen: flaecheRegister,
      spiegel,
      mieteHeute: art === 'ertrag' || art === 'spiegel' ? (flaecheB ? ertragHeute / 12 / flaecheB : null) : satzJeM2,
      mieteArt: art,
      mieteQuelle: art === 'ertrag' ? 'Mietertrag laut Eingabe'
        : art === 'spiegel' ? `${eingabeZahl} von ${spiegel.length} Wohnungen laut Eingabe${eingabeZahl < spiegel.length ? `, die übrigen mit ${mieteHand ? 'der eingegebenen Miete je m²' : statistik!.text}` : ''}${gemischt ? `; Gewerbe (${de(Math.round(flaecheB! - flaecheRegister!))} m²) mit ${mieteHand ? 'der eingegebenen Miete je m²' : statistik!.text}` : ''}`
        : art === 'hand' ? 'Miete laut Eingabe' : statistik!.text,
      ertragHeute, wert: Math.max(wertMiete, wertFlaeche ?? 0, wertVergleich ?? 0, wertLiegenschaft ?? 0), wertMiete, wertFlaeche, jeM2,
      wertArt: wertLiegenschaft != null && wertLiegenschaft > Math.max(wertMiete, wertFlaeche ?? 0, wertVergleich ?? 0) ? 'liegenschaft'
        : wertVergleich != null && wertVergleich > Math.max(wertMiete, wertFlaeche ?? 0) ? 'vergleich'
        : wertFlaeche != null && wertFlaeche > wertMiete ? 'flaeche' : 'miete',
      wertLiegenschaft, liegenschaftJeM2: wertLiegenschaft != null ? lg!.jeM2 : null, liegenschaftText: wertLiegenschaft != null ? lg!.text : null,
      wertVergleich, vergleichOrt: wertVergleich != null ? ort : null, marktmiete, vergleiche: vergleiche.length,
      ertragMarkt, wertMarkt: ertragMarkt ? ertragMarkt / a.rendite : null,
    };
  }

  // ---- die höhere Bewertung zählt
  const kandidaten = ([['neubau', neubau?.landwert], ['miete', neubauMiete?.landwert], ['bestand', bestand?.wert]] as const)
    .filter((k): k is readonly ['neubau' | 'miete' | 'bestand', number] => k[1] != null && k[1] > 0);
  const bester = kandidaten.reduce<typeof kandidaten[number] | null>((m, k) => (!m || k[1] > m[1] ? k : m), null);
  const massgebend: Bewertung['massgebend'] = bester?.[0] ?? null;
  const wert = bester?.[1] ?? null;
  // Das Land, wenn man neu baut: zum Verkaufen oder zum Vermieten, was mehr bringt.
  const wN = Math.max(neubau?.landwert ?? 0, neubauMiete?.landwert ?? 0) || null;
  const wB = bestand?.wert ?? null;
  // Welcher Neubau das Land bewertet (wie wN): das Vermieten, sobald es mehr bringt als das Verkaufen, auch wenn der
  // Bestand den Preis bestimmt. Dann stammen die Sätze zum Land und seinen Zuschlägen aus dem Vermieten (2. Dezember:
  // «bleibt nichts für das Land» stand neben CHF 3.05 Mio. Land aus dem Vermieten).
  const landMiete = neubauMiete && neubauMiete.landwert > Math.max(neubau?.landwert ?? 0, 0) ? neubauMiete : null;
  const runden = (w: number | null) => { const r = w ? Math.floor((w * (1 - a.abschlag)) / 10000) * 10000 : 0; return r > 0 ? r : null; };
  const empfehlungAllein = runden(wert);

  // ---- mit Nachbarn zusammen: ein Projekt, ein Preis je Parzelle
  let zusammen: Zusammen | null = null;
  const nachbarn = (e.nachbarn ?? []).filter(n => nachbarArt(n.flaeche, n.zone, a) !== 'keine');
  if (nachbarn.length && neubau && flaeche > 0) {
    // Was diese Parzelle je m² Land hergibt: damit rechnet ein Nachbar, dessen Zone keine Ziffer nennt.
    const dichte = hnf / flaeche;
    const teile = nachbarn.map(n => {
      // Ein bewilligtes Projekt geht auch beim Nachbarn der Formel vor (2. Dezember, Parzellen 6424 und 6425 in
      // Kloten: nach Formel 1'269 m², bewilligt 1'580 m²). Das Projekt dieser Parzelle gehört nicht zum Nachbarn.
      const np = projektZaehlt(n.projekt) ? n.projekt : null;
      const eigen = np ? null : hnfPraxis(n.flaeche, n.zone, a)?.hnf ?? null;
      const allein = bewerten({ ...e, grundlage: { flaeche: n.flaeche, bebaubarM2: null, zone: n.zone, gebaeude: n.gebaeude, registerVollstaendig: true }, hand: {}, nachbarn: [], dichte, projekt: n.projekt ?? null, projektNachbarn: undefined, parzelleNr: n.nummer });
      // Der Familienbonus gilt für das ganze Projekt, also auch für die Fläche des Nachbarn.
      return { egrid: n.egrid, nummer: n.nummer, flaeche: n.flaeche, hnf: np ? np.wohnflaeche : eigen != null ? eigen * (1 + familie) : n.flaeche * dichte, geliehen: !np && eigen == null, fest: !!np,
        wertAllein: allein.wert ?? 0, wertArt: allein.massgebend, bestand: allein.bestand, gfBestand: bestandGf(n.gebaeude) ?? 0, angebot: !!n.angebot };
    });
    const flaecheZ = flaeche + teile.reduce((s, t) => s + t.flaeche, 0);
    const hnfOhneBonus = hnf + teile.reduce((s, t) => s + t.hnf, 0);
    // Zahlen eines gemeinsamen Projekts gehen vor; sie kennen ihren eigenen Bonus.
    const handZ = pos(e.hand.projektHnfZusammen);
    const areal = !handZ && flaecheZ >= arealGrenze ? arealProzent : 0;
    // Wie bei einer Parzelle zählt ein Bonus, der grössere. Jeder Teil trägt schon seinen eigenen: der wird
    // herausgerechnet, dann gilt für alle die Stufe des Projekts.
    const stufe = Math.max(familie, areal);
    const ohne = (x: number, drin: number) => x / (1 + drin);
    // Zahlen eines Projekts, aus dem Register oder von Hand, zählen, wie sie dastehen: auf sie kommt kein Bonus, auch
    // nicht ab der Arealfläche (2. Dezember: zwei bewilligte Projekte auf zusammen 3'106 m² standen mit 3'334 m² als
    // «Gebäuderegister» da, wo das Register 3'031 m² führt). Der Bonus des Projekts gilt für die Teile nach Formel.
    // Dasselbe gilt für die geliehene Dichte eines Projekts: ein Nachbar ohne eigene Ziffer neben einem Projekt
    // rechnet mit dessen Dichte, wie sie ist (vorher kam die Stufe obendrauf: neben einem bewilligten Projekt
    // standen so CHF 0.85 Mio. «mehr als alle Parzellen einzeln» da, die es nicht gibt).
    const starr = (t: { fest?: boolean; geliehen: boolean }) => !!t.fest || (t.geliehen && fest);
    const hnfZ = handZ ?? (fest ? hnf : ohne(hnf, bonusFormel) * (1 + Math.max(stufe, bonusFormel)))
      + teile.reduce((s, t) => s + (starr(t) ? t.hnf : ohne(t.hnf, t.geliehen ? bonusFormel : familie) * (1 + stufe)), 0);
    // Besteht das Ganze aus Projekten (Register, diese Parzelle auch von Hand), rechnet keine Formel und kein Bonus:
    // die Nutzfläche heisst dann auch so.
    const alleFest = !handZ && fest && teile.every(t => t.fest);
    // Rechnet keine Parzelle nach Formel (Projekte und Nachbarn mit der Dichte eines Projekts), zählt kein Bonus.
    const ohneFormel = !handZ && fest && teile.every(starr);
    // Ein Nachbar mit eigenem Projekt zählt mit dessen Wohnfläche, nicht mit der geliehenen Dichte: der Titel der
    // Nutzfläche nennt dann beides («Nachbarn mit dessen Dichte» stand über 4'234 m², in denen 1'580 m² aus dem
    // Register stecken; mit der Dichte wären es 2'286 m²).
    const auchFest = teile.some(t => t.fest);
    // Der Arealbonus, soweit er über den Familienbonus hinaus zählt.
    const bonus = areal > familie && !ohneFormel ? areal : 0;
    // Worauf der Bonus nicht liegt, steht bei ihm, aus denselben Teilen, die «starr» nennt: Parzellen mit eigenem
    // Projekt und, neben einem Projekt, Nachbarn mit dessen Dichte (2. Dezember: «+10 %, nicht auf Parzellen mit
    // eigenem Projekt» stand bei 3'921 m²; Parzelle 7 ohne Projekt trug auch keinen, nach dem Satz wären es 4'041 m²).
    const mitDichte = teile.filter(t => !t.fest && starr(t));
    const bonusNicht = bonus > 0 && (fest || teile.some(t => t.fest))
      ? `nicht auf Parzellen mit eigenem Projekt${mitDichte.length ? ` und nicht auf ${parzellenText(mitDichte)} mit der Dichte des Projekts` : ''}` : null;
    const abbruchZ = abbruch + teile.reduce((s, t) => s + t.gfBestand * a.abbruch, 0);
    // Die ganze Kalkulation als ein Projekt (2. Dezember, Julian: «wenn ich das anwähle,
    // muss die gesamte CALC dann wieder stimmen»): alle Grundstücke, alle Häuser, die
    // gemeinsame Nutzfläche. Verkaufen oder Vermieten, was mehr bringt; ob das Projekt
    // klein ist, entscheidet seine eigene Grösse. Mieten und Flächen von Hand gehören zum
    // Haus dieser Parzelle: der Bestand ist die Summe der Häuser, nicht neu gerechnet.
    const haeuser = [bestand, ...teile.map(t => t.bestand)].filter((x): x is Bestand => !!x);
    const gesamt = bewerten({
      ...e, nachbarn: [], projekt: null, projektNachbarn: undefined, dichte: undefined, arealGerechnet: bonus, bestandFest: haeuser.length ? bestandSumme(haeuser) : null,
      festTitel: alleFest ? (handHnf ? 'Projekte aller Parzellen' : 'Bewilligte Projekte aller Parzellen')
        : ohneFormel ? (auchFest ? 'Projekte der Parzellen, Nachbarn ohne Ziffer mit der Dichte dieser Parzelle' : 'Projekt dieser Parzelle, Nachbarn mit dessen Dichte') : null,
      festText: alleFest ? (handHnf ? 'diese Parzelle von Hand, die übrigen laut Gebäuderegister' : null)
        : ohneFormel ? `${auchFest ? 'Projekte der Nachbarn laut Gebäuderegister; ' : ''}Nachbarn ohne eigene Ziffer rechnen mit der Dichte des Projekts${auchFest ? ' dieser Parzelle' : ''}, eine Annahme` : null,
      grundlage: { ...g, flaeche: flaecheZ, bebaubarM2: null, bauzoneM2: null, gebaeude: [...g.gebaeude, ...nachbarn.flatMap(n => n.gebaeude)] },
      hand: { az: e.hand.az, vollgeschosse: e.hand.vollgeschosse, vergleiche: e.hand.vergleiche, kaeufe: e.hand.kaeufe, projektHnf: hnfZ, projektHnfZusammen: handZ, projektBaukosten: e.hand.projektBaukostenZusammen ?? null },
    });
    const landwert = gesamt.wert ?? 0;
    const eigen = wert ?? 0;
    const nachbarWert = teile.reduce((s, t) => s + t.wertAllein, 0);
    const mehr = landwert - nachbarWert - eigen;
    // Erst ab CHF 10'000 mehr zählt es als Mehrwert, nicht wegen Rundung.
    const lohnt = mehr >= 10000;
    const preis = (allein: number, nf: number): Pick<ParzellePreis, 'anteil' | 'wertProjekt' | 'empfehlung'> => {
      const anteil = hnfOhneBonus > 0 ? nf / hnfOhneBonus : 0, wertProjekt = allein + (lohnt ? mehr * anteil : 0);
      return { anteil, wertProjekt, empfehlung: runden(wertProjekt) };
    };
    const parzellen: ParzellePreis[] = [
      { egrid: null, nummer: e.parzelleNr ?? null, diese: true, flaeche, hnf, wertAllein: eigen, wertArt: massgebend, angebot: true, ...preis(eigen, hnf) },
      ...teile.map(t => ({ egrid: t.egrid, nummer: t.nummer, diese: false, flaeche: t.flaeche, hnf: t.hnf, geliehen: t.geliehen, wertAllein: t.wertAllein, wertArt: t.wertArt, angebot: t.angebot, ...preis(t.wertAllein, t.hnf) })),
    ];
    const angebotWert = parzellen.filter(p => p.angebot).reduce((s, p) => s + p.wertProjekt, 0);
    zusammen = {
      teile: teile.map(t => ({ egrid: t.egrid, nummer: t.nummer, flaeche: t.flaeche, hnf: t.hnf, geliehen: t.geliehen, wertAllein: t.wertAllein, ...(t.fest ? { fest: true } : {}) })),
      parzellen, dichte: teile.some(t => t.geliehen) ? dichte : null,
      flaeche: flaecheZ, hnfOhneBonus, bonus, bonusNicht, hnf: hnfZ, abbruch: abbruchZ,
      landwert, nachbarWert, fuerUns: parzellen[0].wertProjekt, mehr, lohnt, spielraum: landwert - nachbarWert,
      projektHand: !!handZ, angebotWert, empfehlung: runden(angebotWert), gesamt,
    };
  }
  // Gehört ein Nachbar ins selbe Angebot, gilt der Preis für alle Parzellen des Angebots.
  // Sonst zählt das gemeinsame Projekt nur, wenn es dieser Parzelle mehr bringt als allein.
  const imAngebot = !!zusammen?.parzellen?.some(p => !p.diese && p.angebot);
  const empfehlung = zusammen && (imAngebot || (zusammen.lohnt && (zusammen.empfehlung ?? 0) > (empfehlungAllein ?? 0))) ? zusammen.empfehlung : empfehlungAllein;

  // ---- der Erlös am Markt gemessen
  const erloesQuelle = e.erloesQuelle ?? ERLOES_ANNAHME;
  const kaeufe = (e.hand.kaeufe ?? []).filter(k => pos(k.flaeche) && pos(k.preis));
  const erloesInserate = median(kaeufe.map(k => k.preis / k.flaeche));
  // Der Erlös, bei dem genau der Landpreis der Gemeinde bleibt. Die
  // Baukosten steigen mit dem Erlös; darum gesucht statt umgestellt.
  let erloesLand: number | null = null;
  if (u.land && neubau && neubau.hnf > 0) {
    const ziel = u.land.m * flaeche;
    let lo = 2000, hi = 80000;
    if (landBei(hi) >= ziel && landBei(lo) <= ziel) {
      for (let i = 0; i < 40; i++) { const mitte = (lo + hi) / 2; if (landBei(mitte) < ziel) lo = mitte; else hi = mitte; }
      erloesLand = Math.round(hi / 100) * 100;
    }
  }

  // ---- Chancen und Risiken: jeder Satz mit seiner Zahl
  const chancen: string[] = [], risiken: string[] = [];
  // Was die Bauordnung sagt, steht in ihrer eigenen Tafel (bauordnung); hier nur, was es in Zahlen heisst.
  const familieZaehlt = !fest && familie > 0 && familie >= arealSelbst, arealZaehlt = !fest && arealSelbst > familie;
  const bauordnung = bauordnungLesen({
    kanton: e.kanton, gemeinde: u.gemeinde, zone, flaeche: bauzone, praxis, a, hnf, fest, festTitel, festText, recht: e.recht ?? null,
    mix: !imProjekt && !handHnf && projekt && bzo?.familieRegel ? projektMix(projekt, bzo.familieRegel.zimmerAb) : null,
    familie: familieZaehlt ? familie : 0, areal: imProjekt ? e.arealGerechnet ?? 0 : arealZaehlt ? arealSelbst : 0,
  });
  const bonusFamilie = bauordnung?.boni.find(x => x.titel === 'Familienwohnungen');
  if (arealZaehlt) chancen.push(`Arealüberbauung gerechnet: ${prozent(arealSelbst)} % mehr Nutzfläche (${bzo!.artikel.areal}), das Grundstück misst ${m2(bauzone)}.`);
  if (!fest && familie > 0 && arealSelbst > 0 && praxis) {
    chancen.push(`Familien- und Arealbonus zusammen wären ${m2(praxis.hnf * Math.min(familie, arealSelbst))} mehr Nutzfläche: gerechnet ist einer, ob beide zusammen gelten, sagt die Bauordnung nicht.`);
  }
  if (familieZaehlt && bonusFamilie) chancen.push(`Familienbonus gerechnet: ${prozent(familie)} % mehr Nutzfläche (${bonusFamilie.artikel}); die Bedingungen stehen unter «Bauordnung».`);
  else if (familieZaehlt && bauordnung?.eingelesen) risiken.push(`Familienbonus gerechnet (${prozent(familie)} % mehr Nutzfläche): die Zone ${bauordnung.kuerzel ?? ''} kennt ihn laut Bauordnung nicht.`);
  else if (familieZaehlt) risiken.push(`Familienbonus gerechnet (${prozent(familie)} % mehr Nutzfläche): ob die Bauordnung von ${ort} ihn kennt, ist nicht geprüft.`);
  else if (!fest && !familie && bonusFamilie && praxis) chancen.push(`Familienbonus nicht gerechnet: ${prozent(bonusFamilie.prozent)} % mehr Ausnützung wären ${m2(praxis.hnf * bonusFamilie.prozent)} mehr Nutzfläche (${bonusFamilie.artikel}).`);
  if (bauordnung?.fassung === 'anders') {
    risiken.push(`Laut ÖREB-Kataster gilt für dieses Grundstück «${bauordnung.rechtskraft!.map(v => v.titel).join('», «')}»; eingelesen ist die Fassung vom ${bauordnung.stand}: die Bauordnung neu einlesen.`);
  }
  for (const x of bauordnung?.aenderungen ?? []) risiken.push(`ÖREB-Kataster, ${x}. Was heute gilt, kann sich ändern.`);
  // Die Formel zählt über den Vollgeschossen 0.66 Geschoss; die Bauordnung lässt oft ein ganzes zu, dazu ein Untergeschoss.
  const obergrenze = (bauordnung?.stufen ?? []).filter(x => x.bis == null && !x.projekt).slice(-1)[0];
  if (obergrenze && !fest && obergrenze.hnf > hnf * 1.05) {
    chancen.push(`Die Bauordnung lässt mehr zu, als gerechnet ist: bis ${m2(obergrenze.hnf)} Nutzfläche statt ${m2(hnf)}; Stufe um Stufe unter «Bauordnung».`);
  }
  if (lage) chancen.push(`Toplage: Verkaufspreis ${Math.round(lage * 100)} % über dem des Orts, CHF ${de(a.erloes)} statt ${de(e.annahmen.erloes)} je m² (Annahme).`);
  const jahr = e.jahr ?? new Date().getFullYear();
  const registerStand = e.projekt?.stand ? `, Stand ${e.projekt.stand}` : '';
  if (handHnf && !imProjekt) {
    chancen.push(`Gerechnet mit den Zahlen des Projekts, von Hand eingegeben: ${m2(handHnf)} Nutzfläche${handKosten ? `, ${chf(handKosten)} Baukosten` : ''}${formelHnf > 0 ? `; die Formel ergäbe ${m2(formelHnf)}` : ''}.`);
  } else if (projekt && !imProjekt) {
    chancen.push(`${satz(projektSatz(projekt))} Gerechnet ist mit diesem Projekt (Gebäuderegister${registerStand})${formelHnf > 0 ? `; die Formel ergäbe ${m2(formelHnf)} Nutzfläche` : ''}.`);
  } else if (e.projekt && !imProjekt) {
    // Eingereicht, aber nicht bewilligt: es kann noch scheitern, darum rechnet die Formel.
    risiken.push(`${satz(projektSatz(e.projekt))} So plant der Eigentümer selbst (Gebäuderegister${registerStand}); gerechnet ist nach der Formel${formelHnf > 0 ? ` mit ${m2(formelHnf)} Nutzfläche` : ''}.`);
  }
  // Zwei Projekte Seite an Seite sind oft eines: ein Gesuch, eine Tiefgarage, eine Zufahrt.
  if (e.projekt && !imProjekt) for (const x of (e.projektNachbarn ?? []).slice(0, 3)) {
    const was = [x.status, x.wohnungen ? `${de(x.wohnungen)} ${x.wohnungen === 1 ? 'Wohnung' : 'Wohnungen'}` : null, x.wohnflaeche ? `${m2(x.wohnflaeche)} Wohnfläche` : null].filter(Boolean).join(', ');
    risiken.push(`Auch auf ${x.nummer ? `Parzelle ${x.nummer}` : 'der Nachbarparzelle'} führt das Register ein Projekt (${was}). Liegen beide in einem Gesuch, etwa mit gemeinsamer Tiefgarage, lässt sich diese Parzelle nicht ohne die andere bauen: Eigentümer und Dienstbarkeiten klären oder beide zusammen rechnen.`);
  }

  if (neubau) {
    const unbebaut = studie.gfBestand == null && g.gebaeude.length === 0 && g.registerVollstaendig !== false;
    if (unbebaut) chancen.push('Unbebaut: kein Abbruch und keine Mieter.');
    else if (studie.ausgenuetzt != null && studie.ausgenuetzt < 0.7 && studie.reserve) {
      chancen.push(`Erst ${prozent(studie.ausgenuetzt)} % ausgenützt: ${m2(studie.reserve)} Geschossfläche sind noch frei.`);
    }
    if (u.land) {
      // Bestimmt das Vermieten den Preis, wird dessen Landwert am Markt gemessen (2. Dezember,
      // Neubrunnenstrasse 15 in Kloten: 2'130 je m² aus dem Verkaufen standen «im Rahmen»,
      // die Empfehlung ruhte aber auf 4'760 je m² aus dem Vermieten).
      const vermieten = landMiete;
      const landJe = vermieten ? vermieten.jeM2 : neubau.jeM2;
      const je = Math.round(landJe / 10) * 10, weg = vermieten ? ' aus dem Neubau zum Vermieten' : '';
      // Welcher Erlös zum bezahlten Landpreis passt: das macht die Abweichung handhabbar.
      const passt = !vermieten && erloesLand ? ` Zum Landpreis passt ein Erlös um CHF ${de(erloesLand)} je m² Nutzfläche, gerechnet ist mit CHF ${de(a.erloes)}.` : '';
      if (landJe > (u.land.q75 ?? u.land.m) * 1.25) {
        risiken.push(`Der Landwert von CHF ${de(je)} je m²${weg} liegt deutlich über dem, was in ${ort} für Bauland bezahlt wird (Median CHF ${de(u.land.m)}): ${vermieten ? 'Miete, Rendite und Baukosten' : 'Erlös und Baukosten'} prüfen.${passt}`);
      } else if (landJe < (u.land.q25 ?? u.land.m) * 0.75) {
        risiken.push(`In ${ort} wird für Bauland mehr bezahlt (Median CHF ${de(u.land.m)} je m²), als die Rechnung hergibt (CHF ${de(je)}): zu diesem Preis verkauft kaum jemand.${passt}`);
      } else {
        chancen.push(`Der Landwert von CHF ${de(je)} je m²${weg} liegt im Rahmen dessen, was in ${ort} für Bauland bezahlt wird (Median CHF ${de(u.land.m)}).`);
      }
    }
    if (massgebend === 'miete' && neubauMiete) {
      // Der Hebel beim Vermieten ist die Rendite des Anlegers: was drei Zehntel mehr kosten.
      const m = neubauMiete, hoeher = m.rendite + 0.003;
      const weniger = (m.ertrag / m.rendite - m.ertrag / hoeher) * (m.gewinnJeM2 ? 1 : 1 - a.marge);
      risiken.push(`Der Preis hängt an der Rendite des Anlegers: bei ${de(hoeher * 100, 1)} statt ${de(m.rendite * 100, 1)} % bleiben ${chf(weniger)} weniger für das Land.`);
    }
    // Was eine Wohnung kostet, gehört zum Weg Verkaufen: bewertet das Vermieten das Land, steht es nicht hier.
    if (u.stwe && !landMiete) {
      const p = neubau.wohnungPreis;
      if (u.stwe.q75 && p > u.stwe.q75) {
        risiken.push(`Die Rechnung verkauft eine Wohnung von ${de(a.wohnungM2)} m² für ${chf(p)}. Drei Viertel der Eigentumswohnungen in ${ort} gingen für weniger als ${chf(u.stwe.q75)} weg.`);
      } else if (u.stwe.q25 && p < u.stwe.q25) {
        // Die Statistik nennt den Preis je Wohnung, nicht ihre Grösse: darum kein Schluss auf den Preis je m².
        chancen.push(`${satz(`Tief gerechnet: eine Wohnung von ${de(a.wohnungM2)} m² kostet hier ${chf(p)}`)} Drei Viertel der Eigentumswohnungen in ${ort} gingen für mehr als ${chf(u.stwe.q25)} weg; wie gross sie waren, sagt die Statistik nicht.`);
      } else if (p <= u.stwe.m) {
        chancen.push(satz(`Vorsichtig gerechnet: eine Wohnung von ${de(a.wohnungM2)} m² für ${chf(p)}, der Median in ${ort} liegt bei ${chf(u.stwe.m)}`));
      }
    }
    if (neubau.landwert <= 0 && !landMiete) risiken.push('Mit diesen Annahmen bleibt nach Baukosten und Gewinn nichts für das Land.');
    if (!projekt && studie.begrenzt === 'huelle') {
      risiken.push(`Die Grenzabstände begrenzen das Volumen, nicht die Ziffer: gerechnet mit ${de(a.grenzabstand, 1)} m rundum, die Bauordnung kann mehr verlangen.`);
    }
    if (!projekt && !e.festTitel && g.bebaubarM2 == null) risiken.push('Ohne Umriss gerechnet: ob das Volumen zwischen den Grenzabständen Platz hat, ist offen.');
    if (zone?.quelle === 'hand') risiken.push('Ziffer oder Geschosse sind von Hand eingegeben: in der Bauordnung nachsehen.');
    else if (zone?.quelle === 'bestand') risiken.push('Die Zone stammt aus der eigenen Liste, nicht aus dem amtlichen Zonenplan.');
    if (!projekt && !studie.ziffer) risiken.push('Die Zone nennt keine Ziffer: es entscheiden Gestaltungsvorschriften und der Einzelfall.');
    if (!projekt && studie.ausgenuetzt != null && studie.ausgenuetzt > 1) risiken.push('Der Bestand ist grösser als heute erlaubt: ein Neubau fiele kleiner aus.');
    if (neubau.landwert > 0 && neubau.wohnungen < 3) {
      risiken.push(`Nur rund ${neubau.wohnungen} ${neubau.wohnungen === 1 ? 'Wohnung' : 'Wohnungen'}: Planung und Nebenkosten fallen stärker ins Gewicht.`);
    }
    const bauzone = pos(g.bauzoneM2);
    if (bauzone && bauzone < flaeche * 0.98) risiken.push(`Nur ${m2(bauzone)} von ${m2(flaeche)} liegen in der Bauzone.`);
  }
  if (haupt?.baujahr && haupt.baujahr <= jahr - 45) {
    chancen.push(`Baujahr ${haupt.baujahr}: bei einem Haus dieses Alters steht eine grosse Sanierung an.`);
  }
  if ((u.baugesuche ?? 0) >= 3) {
    chancen.push(`${u.baugesuche} Baugesuche im Umkreis von ${de(u.baugesucheMeter ?? 300)} m in zwölf Monaten: hier wird gebaut.`);
  }
  // Der Bund schreibt «A - sehr gute Erschliessung»: die Klasse und ihr Name, ohne den Strich.
  const oev = u.oev?.trim().match(/^([AB])\b(?:\s*[-–]\s*(.+))?$/);
  if (oev) chancen.push(satz(`Öffentlicher Verkehr: Güteklasse ${oev[1]}${oev[2] ? `, ${oev[2]}` : ''}`));

  if (bestand) {
    if (bestand.marktmiete && bestand.mieteHeute && bestand.marktmiete > bestand.mieteHeute * 1.1 && bestand.wertMarkt) {
      chancen.push(`Die Inserate liegen ${prozent(bestand.marktmiete / bestand.mieteHeute - 1)} % über der heutigen Miete: neu vermietet wäre das Haus ${chf(bestand.wertMarkt)} wert.`);
    }
    if (bestand.wertArt === 'liegenschaft') {
      risiken.push(`Der Wert des Hauses ist der Preis, zu dem ganze Liegenschaften hier gehandelt werden (${bestand.liegenschaftText}). Zustand, Mieten und Ausbau dieses Hauses stecken darin nicht: Mieterspiegel verlangen, Haus besichtigen.`);
    } else if (bestand.wertArt === 'vergleich') {
      risiken.push(`Der Wert des Hauses ist der Median der Einfamilienhäuser in ${ort} (amtlich): Grösse, Zustand und Baujahr dieses Hauses sind nicht berücksichtigt. Haus besichtigen.`);
    } else if (bestand.mieteArt === 'statistik') risiken.push(`Die heutige Miete ist nicht bekannt: gerechnet mit dem ${bestand.mieteQuelle}. Mieterspiegel verlangen.`);
    if ((bestand.wohnungen ?? 0) >= 3) risiken.push(`${bestand.wohnungen} Wohnungen ${bestand.haeuser ? `in ${bestand.haeuser} Häusern` : 'im Haus'}: Kündigungen und Erstreckungen brauchen Zeit.`);
  }
  if (wN != null && wB != null) {
    const wie = bestand?.wertArt === 'liegenschaft' ? 'zum Preis ganzer Liegenschaften' : bestand?.wertArt === 'flaeche' ? 'nach seiner Fläche' : bestand?.wertArt === 'vergleich' ? `zum Preis der Einfamilienhäuser in ${ort}` : 'mit den heutigen Mieten';
    if (wN > wB) chancen.push(`Als Bauland ist die Liegenschaft ${chf(wN - wB)} mehr wert als ${wie}.`);
    else risiken.push(`${wie[0].toUpperCase()}${wie.slice(1)} ist das Haus ${chf(wB - wN)} mehr wert als das Land: ein Abbruch lohnt sich nicht.`);
  }
  if (neubau && erloesQuelle.art === 'annahme' && !u.land) {
    risiken.push(`Der Erlös von CHF ${de(a.erloes)} je m² ist eine Annahme, nicht für diesen Ort gemessen: zwei, drei Kaufinserate eintragen.`);
  }
  if (erloesInserate && Math.abs(erloesInserate / a.erloes - 1) > 0.15) {
    risiken.push(`Die Kaufinserate verlangen CHF ${de(Math.round(erloesInserate / 100) * 100)} je m², gerechnet ist mit CHF ${de(a.erloes)}.`);
  }
  // Die Praxisformel kennt keine Grenzabstände. Sind sie enger, steht es hier.
  if (!projekt && praxis && studie.rechenbar && studie.begrenzt === 'huelle' && studie.hnfNeu < praxis.hnf * 0.9) {
    risiken.push(`Mit ${de(a.grenzabstand, 1)} m Grenzabstand rundum haben nur ${m2(studie.hnfNeu)} Nutzfläche Platz; gerechnet ist nach der Praxisformel mit ${m2(praxis.hnf)}.`);
  }
  // Zahlen eines Projekts tragen keinen Arealbonus: rechnet eine Parzelle mit ihrem Projekt, steht beim Bonus, worauf
  // er nicht liegt (2. Dezember: «Summe je Parzelle, +10 %» stand bei 3'326 m², die Summe mal 1.10 wären 3'471 m²).
  const arealNicht = zusammen?.bonusNicht ? `, ${zusammen.bonusNicht}` : '';
  if (zusammen) {
    const wer = parzellenText(zusammen.teile);
    const areal = zusammen.bonus > 0 ? `, mit Arealüberbauung (+${prozent(zusammen.bonus)} % ab ${m2(arealGrenze)}${arealNicht})` : '';
    const vorC = chancen.length, vorR = risiken.length;
    // Rechnen alle Parzellen mit ihrem Projekt, ist kein Bonus gerechnet: der Satz zum Familienbonus gilt dann nicht.
    const alleProjekt = !zusammen.projektHand && fest && zusammen.teile.every(t => t.fest || t.geliehen);
    if (!zusammen.projektHand && !alleProjekt && familie > 0 && zusammen.flaeche >= arealGrenze && arealProzent > 0 && zusammen.bonus === 0) {
      chancen.push(`Mit ${wer} sind es ${m2(zusammen.flaeche)}: eine Arealüberbauung wäre möglich. Gerechnet ist der Familienbonus; ob beide Boni zusammen gelten, sagt die Bauordnung nicht.`);
    }
    if (zusammen.projektHand) chancen.push(`Mit ${wer} als ein Projekt, gerechnet mit dessen Nutzfläche von Hand: ${m2(zusammen.hnf)}; ${fest || zusammen.teile.some(t => t.fest) ? 'die Parzellen einzeln ergäben zusammen' : 'die Formel ergäbe'} ${m2(zusammen.hnfOhneBonus)}.`);
    // Ein bewilligtes Projekt geht auch beim Nachbarn der Formel vor: sagen, wo damit gerechnet ist.
    const festTeile = zusammen.teile.filter(t => t.fest);
    if (!zusammen.projektHand && festTeile.length && projekt && !handHnf && festTeile.length === zusammen.teile.length) {
      chancen.push(`Mit ${wer} als ein Projekt: gerechnet ist mit den bewilligten Projekten aller Parzellen, zusammen ${m2(zusammen.hnf)} Wohnfläche (Gebäuderegister).`);
    } else if (!zusammen.projektHand) for (const t of festTeile) {
      chancen.push(`${t.nummer ? `Parzelle ${t.nummer}` : 'Die Nachbarparzelle'} rechnet mit ihrem bewilligten Projekt (${m2(t.hnf ?? 0)} Wohnfläche, Gebäuderegister), nicht mit der Formel.`);
    }
    if (zusammen.lohnt) {
      chancen.push(`Mit ${wer} als ein Projekt${areal}: ${chf(zusammen.mehr)} mehr als alle Parzellen einzeln, geteilt nach Nutzfläche; für diese Parzelle ${chf(zusammen.fuerUns - (wert ?? 0))} mehr.`);
    } else if (zusammen.mehr <= -10000) {
      risiken.push(`Mit ${wer} als ein Projekt ist das Land ${chf(-zusammen.mehr)} weniger wert als die Parzellen einzeln: jede zählt mit ihrem eigenen Wert.`);
    }
    // Baukosten von Hand gehören zum Projekt dieser Parzelle. Das gemeinsame Projekt kennt nur seine eigenen
    // («Baukosten des gemeinsamen Projekts»); ohne sie rechnet es alle Parzellen mit den Baukosten je m² der
    // Annahmen, und der Vergleich mit den Parzellen einzeln hinkt (2. Dezember: so standen CHF 2.25 Mio. «mehr» da).
    if (handKosten && !pos(e.hand.projektBaukostenZusammen)) {
      risiken.push(`Die Baukosten von Hand (${chf(handKosten)}) gelten für diese Parzelle allein. Das gemeinsame Projekt rechnet ohne sie, mit den Baukosten je m² aus den Annahmen: für den Vergleich die «Baukosten des gemeinsamen Projekts» eintragen.`);
    }
    const ohne = zusammen.teile.filter(t => t.geliehen);
    if (ohne.length && zusammen.dichte) {
      const fuer = ohne.length === 1 ? (ohne[0].nummer ? `Parzelle ${ohne[0].nummer}` : 'die Nachbarparzelle') : parzellenText(ohne);
      risiken.push(`Für ${fuer} nennt die Zone keine Ziffer: gerechnet mit der Dichte dieser Parzelle (${de(zusammen.dichte, 2)} m² Nutzfläche je m² Land), eine Annahme.`);
    }
    // Die Seite zeigt mit Nachbarn das gemeinsame Projekt: dazu gehören dessen Chancen und Risiken, nicht die der einen Parzelle.
    zusammen.chancen = [...chancen.slice(vorC), ...(zusammen.gesamt?.chancen ?? [])];
    zusammen.risiken = [...risiken.slice(vorR), ...(zusammen.gesamt?.risiken ?? [])];
  }
  // Zuschläge gehören zum Weg, der den Preis bestimmt oder, beim Bestand, das Land bewertet (2. Dezember, Parzelle
  // 6425 in Kloten: «Kleines Projekt, 30 % teurer gerechnet» stand unter einem Preis aus dem Vermieten, in dem kein
  // Zuschlag steckt).
  const zs = landMiete ? landMiete.zuschlaege ?? null
    : neubau && !neubau.kosten.vonHand ? { ...neubau.kosten, gerechnet: true } : null;
  if (zs?.gerechnet && zs.klein > 0) {
    risiken.push(`Kleines Projekt: unter ${chf(a.kleinGrenze ?? CALC_ANNAHMEN.kleinGrenze)} Baukosten, darum ${prozent(zs.klein)} % teurer gerechnet (Planung und Baustelle auf wenig Fläche).`);
  }
  if (zs?.gerechnet && zs.hang > 0) {
    risiken.push(`Hanglage: das Gelände steigt um ${de(Math.round(u.neigung!))} %, die Baukosten sind ${prozent(zs.hang)} % höher gerechnet.`);
  }
  // Julians Kette rechnet die Baukosten der Mietwohnungen ohne Zuschläge. Was sie kosten würden, steht als Zahl da;
  // ob sie gelten sollen, entscheidet Julian.
  if (zs && !zs.gerechnet && neubauMiete && zs.jeM2 > neubauMiete.baukostenJeM2) {
    const teile = [
      zs.hang > 0 ? `+${prozent(zs.hang)} % Hang, das Gelände steigt um ${de(Math.round(u.neigung!))} %` : null,
      zs.zuerich > 0 ? `+${de(zs.zuerich * 100, 1)} % Nähe zu Zürich` : null,
      zs.klein > 0 ? `+${prozent(zs.klein)} % kleines Projekt` : null,
    ].filter(Boolean).join('; ');
    risiken.push(`Die Anlegerrechnung rechnet CHF ${de(neubauMiete.baukostenJeM2)} Baukosten je m² ohne Zuschläge. Mit den Zuschlägen, die sonst gelten (${teile}), wären es CHF ${de(zs.jeM2)} je m²: ${chf(neubauMiete.hnf * (zs.jeM2 - neubauMiete.baukostenJeM2))} weniger für das Land.`);
  }
  if (u.denkmal) risiken.push('Denkmalschutz ist eingetragen: Abbruch und Umbau sind eingeschränkt.');
  if (u.isos) risiken.push('Ortsbild von nationaler Bedeutung (ISOS): Neubauten werden streng beurteilt.');
  if ((u.belastet ?? 0) > 0) risiken.push('Im Kataster der belasteten Standorte eingetragen: Untersuchung und Entsorgung einrechnen.');
  if (wohnungen != null && wohnungen <= 2 && u.efh && empfehlung != null && u.efh.m > empfehlung && bestand?.wertArt !== 'vergleich') {
    risiken.push(`Einfamilienhäuser in ${ort} gehen im Median für ${chf(u.efh.m)} weg: liegt das Angebot darunter, verkauft der Eigentümer eher an eine Familie.`);
  }

  const landMarkt = u.land && flaeche ? { jeM2: u.land.m, wert: u.land.m * flaeche } : null;
  // ---- jede Zahl mit ihrer Herkunft: die Machbarkeit, dazu die Praxisformel
  const amtlich = zone?.quelle === 'kanton' ? 'amtlich' : 'annahme';
  const herkunft: Bewertung['herkunft'] = [
    ...(handHnf ? [{ titel: 'Projekt, von Hand eingegeben', zeilen: [
      // Drei Arten kennt die Herkunft (amtlich, berechnet, Annahme): eine Zahl von Hand ist keine amtliche.
      { titel: 'Nutzfläche', wert: m2(handHnf), art: 'annahme' as const, quelle: 'von Hand, aus Plänen oder Angaben des Bauherrn' },
      ...(handKosten ? [{ titel: 'Baukosten', wert: chf(handKosten), art: 'annahme' as const, quelle: 'von Hand, ohne Abbruch, mit allen Zuschlägen' }] : []),
    ] }] : []),
    ...(e.projekt ? [{ titel: `${e.projekt.status === 'projektiert' ? 'Eingereichtes' : e.projekt.status === 'im Bau' ? 'Begonnenes' : 'Bewilligtes'} Projekt (Gebäuderegister)`, zeilen: [
      { titel: 'Stand', wert: e.projekt.status, art: 'amtlich' as const, quelle: `Gebäuderegister des Bundes${registerStand}` },
      { titel: 'Neubauten mit Wohnungen', wert: de(e.projekt.gebaeude), art: 'amtlich' as const, quelle: 'Gebäuderegister' },
      { titel: 'Wohnungen', wert: de(e.projekt.wohnungen), art: 'amtlich' as const, quelle: 'Gebäuderegister' },
      ...(e.projekt.wohnflaeche ? [{ titel: 'Wohnfläche', wert: m2(e.projekt.wohnflaeche), art: 'amtlich' as const, quelle: 'Summe der Wohnungsflächen im Register' }] : []),
      ...(e.projekt.geschosse ? [{ titel: 'Geschosse', wert: de(e.projekt.geschosse), art: 'amtlich' as const, quelle: 'Gebäuderegister' }] : []),
    ] }] : []),
    ...studie.abschnitte.map(s => (s.titel === 'Was Platz hat'
      ? { titel: 'Was zwischen den Grenzabständen Platz hat (Machbarkeit)', zeilen: s.zeilen.filter(z => z.titel !== 'Wohnungen') }
      : s)),
    ...(praxis ? [{ titel: fest ? 'Hauptnutzfläche nach Praxisformel (zum Vergleich: gerechnet ist das Projekt)' : 'Hauptnutzfläche nach Praxisformel (gerechnet)', zeilen: [
      { titel: 'Grundstück in der Bauzone', wert: m2(bauzone), art: 'amtlich' as const, quelle: 'Amtliche Vermessung' },
      { titel: pos(zone?.az) ? 'Ausnützungsziffer' : 'Ausnützung aus Baumassenziffer', wert: de(praxis.az, 2), art: amtlich as Posten['art'],
        quelle: pos(zone?.az) ? 'Zone' : `BMZ ${de(zone!.bmz!, 2)} ÷ ${de(a.geschosshoehe, 1)} m Geschosshöhe` },
      { titel: 'Vollgeschosse', wert: de(praxis.vg), art: amtlich as Posten['art'], quelle: 'Zone' },
      { titel: 'Attika', wert: praxis.attika ? `${de(praxis.attika, 2)} Vollgeschoss` : 'keines', art: 'annahme' as const,
        quelle: praxis.attika ? 'Praxisformel' : 'die Zone erlaubt kein Dachgeschoss' },
      { titel: 'Hauptnutzfläche', wert: m2(praxis.hnf), art: 'berechnet' as const, quelle: praxis.text },
      { titel: 'Wohnungen', wert: `rund ${de(Math.floor(praxis.hnf / a.wohnungM2))}`, art: 'annahme' as const, quelle: `je ${de(a.wohnungM2)} m² Hauptnutzfläche` },
    ] }] : []),
    // Was die Bauordnung sagt und was davon gerechnet ist (Julian, 2. Dezember: «damit Tim auch sieht, von wo was»).
    ...(bauordnung?.eingelesen ? [{ titel: 'Bauordnung', zeilen: [
      { titel: 'Erlass', wert: bauordnung.kuerzel ? `Zone ${bauordnung.kuerzel}` : '–', art: 'amtlich' as const, quelle: `${bauordnung.titel}, Stand ${bauordnung.stand}; rechtskräftig laut ÖREB-Kataster, gelesen am ${bauordnung.gelesen!.split('-').reverse().join('.')}` },
      ...bauordnung.masse.map(x => ({ titel: x.titel, wert: x.wert, art: 'amtlich' as const, quelle: bauordnung.masseQuelle })),
      ...bauordnung.boni.map(x => ({ titel: `Bonus ${x.titel}`, wert: `+${prozent(x.prozent)} %, ${x.text}`, art: (x.stand === 'gerechnet' ? 'annahme' : 'amtlich') as Posten['art'], quelle: `${x.artikel}: ${x.bedingung}${x.detail ? `. ${x.detail}` : ''}` })),
    ] }] : []),
    ...(neubau ? [{ titel: 'Neubau zum Verkaufen', zeilen: [
      { titel: 'Verkaufspreis je m² Nutzfläche', wert: `CHF ${de(a.erloes)}`, art: (erloesQuelle.art === 'amtlich' || erloesQuelle.art === 'berechnet' ? erloesQuelle.art : 'annahme') as Posten['art'], quelle: `${erloesQuelle.text}${lage ? `; mit ${prozent(lage)} % Toplage` : ''}` },
      { titel: 'Baukosten je m² Nutzfläche', wert: `CHF ${de(neubau.baukostenJeM2)}`, art: 'annahme' as const,
        quelle: neubau.kosten.vonHand ? 'von Hand' : `Stufe nach Verkaufspreis CHF ${de(neubau.kosten.grund)} (Julian, 16. November)${neubau.kosten.hang ? `, +${prozent(neubau.kosten.hang)} % Hang` : ''}${neubau.kosten.zuerich ? `, +${de(neubau.kosten.zuerich * 100, 1)} % Nähe zu Zürich` : ''}${neubau.kosten.klein ? `, +${prozent(neubau.kosten.klein)} % kleines Projekt` : ''}` },
      { titel: 'Gewinn', wert: `${de(a.marge * 100, 1)} % des Erlöses`, art: 'annahme' as const, quelle: 'Julian, 16. November' },
      { titel: 'Bleibt für das Land', wert: chf(neubau.landwert), art: 'berechnet' as const, quelle: 'Erlös minus Baukosten, Abbruch und Gewinn' },
    ] }] : []),
    ...(neubauMiete ? [{ titel: 'Neubau zum Vermieten', zeilen: [
      { titel: 'Miete je m² und Jahr', wert: `CHF ${de(Math.round(neubauMiete.miete * 12))}`, art: 'annahme' as const, quelle: neubauMiete.mieteQuelle },
      { titel: 'Rendite des Anlegers', wert: `${de(neubauMiete.rendite * 100, 1)} %`, art: 'annahme' as const,
        quelle: pos(a.renditeNeubau) ? 'von Hand' : anleger ? `Julian, 2. Dezember, für ${ort}` : 'wie die Rendite des Käufers im Bestand' },
      { titel: 'Baukosten je m² Nutzfläche', wert: `CHF ${de(neubauMiete.baukostenJeM2)}`, art: 'annahme' as const, quelle: handKosten ? 'laut Projekt, von Hand' : kette ? 'Julian: CHF 6’500 für Mietwohnungen, ohne Zuschläge' : 'Julian: CHF 6’500 für Mietwohnungen, mit Zuschlägen für Hang, Nähe zu Zürich und Grösse' },
      { titel: 'Gewinn', wert: neubauMiete.gewinnJeM2 ? `CHF ${de(neubauMiete.gewinnJeM2)} je m² Nutzfläche` : `${de(a.marge * 100, 1)} % des Werts`, art: 'annahme' as const,
        quelle: pos(a.gewinnMieteM2) ? 'von Hand' : anleger ? `Julian, 2. Dezember, für ${ort}` : 'Julian, 16. November' },
      { titel: 'Wert beim Anleger', wert: chf(neubauMiete.wert), art: 'berechnet' as const, quelle: 'Mietertrag im Jahr ÷ Rendite' },
      { titel: 'Bleibt für das Land', wert: chf(neubauMiete.landwert), art: 'berechnet' as const, quelle: 'Wert minus Baukosten, Abbruch und Gewinn' },
    ] }] : []),
    ...(zusammen?.parzellen ? [{ titel: 'Parzellen im Projekt', zeilen: [
      { titel: 'Land zusammen', wert: m2(zusammen.flaeche), art: 'amtlich' as const, quelle: 'Amtliche Vermessung, alle Parzellen' },
      { titel: 'Nutzfläche zusammen', wert: m2(zusammen.hnf), art: (zusammen.projektHand ? 'annahme' : 'berechnet') as Posten['art'],
        quelle: zusammen.projektHand ? 'laut Projekt, von Hand' : `Summe je Parzelle${zusammen.bonus > 0 ? `, +${prozent(zusammen.bonus)} % Arealüberbauung ab ${m2(arealGrenze)}${arealNicht}` : ''}` },
      { titel: 'Wert des Landes als ein Projekt', wert: chf(zusammen.landwert), art: 'berechnet' as const, quelle: 'dieselbe Rechnung für alle Parzellen zusammen, die höchste Bewertung zählt' },
      ...zusammen.parzellen.map(x => ({
        titel: x.nummer ? `Parzelle ${x.nummer}` : x.diese ? 'Diese Parzelle' : 'Nachbarparzelle', wert: chf(x.wertProjekt), art: 'berechnet' as const,
        quelle: `allein ${chf(x.wertAllein)}${zusammen!.lohnt ? `, dazu ${de(x.anteil * 100, 1)} % vom Mehrwert ${chf(zusammen!.mehr)} (Anteil an der Nutzfläche)` : ''}`,
      })),
    ] }] : []),
  ];

  return { studie, neubau, neubauMiete, bestand, massgebend, wert, empfehlung, empfehlungAllein, zusammen, bauordnung, herkunft, landMarkt, erloesQuelle, erloesLand, erloesInserate, kaeufe: kaeufe.length, chancen, risiken };
}
