/**
 * Jede Regel mit Zahl in den Bauordnungsdateien, und wer sie liest (elfte Abnahme, 28. Dezember 2026: vier von fünf Ursachen, die die Seite sperrten,
 * waren Regeln, die eingelesen in der Datei standen und die keine Rechnung las: Dachhöhe in Maur, unterirdischer Strassenabstand, 50 % sichtbares
 * Untergeschoss in Bülach, Art. 69 in Winterthur).
 *
 *   gemessen    rechtspruefung.ts oder regelpruefung.ts misst sie am gezeichneten Haus; `regel` nennt das Mass
 *   gerechnet   die Suche hält sie ein oder ein Befund des Projekts prüft sie, nachgemessen wird sie nicht
 *   offen       sie kann das Haus betreffen, und niemand prüft sie: sie steht in der Prüfliste
 *   angabe      sie betrifft das gezeichnete Haus nicht: Fundstelle, Datum, Abgabe, Zuschlag für einen anderen Bau, Zone ohne Rechnung
 *
 * `regeln.test.ts` zählt jede Zahl und jeden Hinweis mit Zahl in den Dateien und wird rot, sobald einer hier fehlt.
 */
import { BAUORDNUNGEN } from '@/lib/bauordnungen-daten';
import type { RechtRegel } from './recht-geometrie';
import type { Baurecht } from './typen';

export type RegelStand = 'gemessen' | 'gerechnet' | 'offen' | 'angabe';
export interface FeldRegel { stand: RegelStand; /** Das Mass, das sie prüft. */ regel?: RechtRegel; /** Wo sie sonst gelesen wird oder warum nicht; bei «offen» der Text der Prüfliste. */ wo: string }

/** Zahlenfelder: Pfad in der Datei, `*` für das Kürzel einer Zone, `[]` für ein Stück einer Liste; ein Muster auf `.**` gilt für alles darunter. */
export const FELDER: Record<string, FeldRegel> = {
  'zonen.*.az': { stand: 'gemessen', regel: 'Ausnützung', wo: '' }, 'zonen.*.azOhneUntergeschoss': { stand: 'gemessen', regel: 'Ausnützung', wo: '' },
  'zonen.*.bmz': { stand: 'gemessen', regel: 'Baumasse', wo: '' }, 'bmzSchraegdach.plus': { stand: 'gemessen', regel: 'Baumasse', wo: '' }, 'bmzSchraegdach.abNeigung': { stand: 'gemessen', regel: 'Baumasse', wo: '' },
  'zonen.*.ueberbauung': { stand: 'gemessen', regel: 'Überbauungsziffer', wo: '' },
  'zonen.*.freiflaeche': { stand: 'gemessen', regel: 'Frei- und Grünfläche', wo: '' }, 'zonen.*.gruenflaeche': { stand: 'gemessen', regel: 'Frei- und Grünfläche', wo: '' }, 'huelle.freiflaeche.anteil': { stand: 'gemessen', regel: 'Frei- und Grünfläche', wo: '' }, 'huelle.begruenung.unbebaut': { stand: 'gemessen', regel: 'Frei- und Grünfläche', wo: '' },
  'zonen.*.vollgeschosse': { stand: 'gemessen', regel: 'Geschosse', wo: '' }, 'zonen.*.dachgeschosse': { stand: 'gemessen', regel: 'Geschosse', wo: '' }, 'zonen.*.attika': { stand: 'gemessen', regel: 'Geschosse', wo: '' }, 'zonen.*.untergeschosse': { stand: 'gemessen', regel: 'Geschosse', wo: '' },
  'huelle.erdgeschossHoch.ueber': { stand: 'gemessen', regel: 'Geschosse', wo: '' }, 'huelle.erdgeschossHoch.hangAb': { stand: 'gemessen', regel: 'Geschosse', wo: '' },
  'zonen.*.gebaeudehoehe': { stand: 'gemessen', regel: 'Höhe über Boden', wo: '' }, 'hoeheNach.zonen.*.dach': { stand: 'gemessen', regel: 'Höhe über Boden', wo: '' }, 'hoeheNach.zonen.*.unter': { stand: 'gemessen', regel: 'Höhe über Boden', wo: '' }, 'hoeheNach.zonen.*.unterGesamt': { stand: 'gemessen', regel: 'Höhe über Boden', wo: '' },
  'zonen.*.firsthoehe': { stand: 'gemessen', regel: 'Firsthöhe', wo: '' }, 'schraegdach.hoehe': { stand: 'gemessen', regel: 'Firsthöhe', wo: '' },
  'schraegdach.neigung': { stand: 'gemessen', regel: 'Dachneigung', wo: '' }, 'schraegdach.neigungZonen.*': { stand: 'gemessen', regel: 'Dachneigung', wo: '' },
  'zonen.*.bodenHoechstens': { stand: 'gemessen', regel: 'Erdgeschossboden', wo: '' },
  'attikaaufbau.anteil': { stand: 'gemessen', regel: 'Treppenhaus im Attika', wo: '' }, 'dachaufbau.anteil': { stand: 'gemessen', regel: 'Dachaufbauten', wo: '' }, 'dachaufbau.anteilZonen.*': { stand: 'gemessen', regel: 'Dachaufbauten', wo: '' },
  'zonen.*.familie': { stand: 'gemessen', regel: 'Familienbonus', wo: '' }, 'familieRegel.**': { stand: 'gemessen', regel: 'Familienbonus', wo: '' },
  'huelle.zonen.*.klein': { stand: 'gemessen', regel: 'Grenzabstand', wo: '' }, 'huelle.zonen.*.gross': { stand: 'gemessen', regel: 'Grenzabstand', wo: '' }, 'huelle.mehrlaenge.[].**': { stand: 'gemessen', regel: 'Grenzabstand', wo: '' }, 'huelle.zonen.*.mehrlaenge.[].**': { stand: 'gemessen', regel: 'Grenzabstand', wo: '' }, 'huelle.laengenZusammen.**': { stand: 'gemessen', regel: 'Grenzabstand', wo: '' },
  'huelle.anStrasse.**': { stand: 'gemessen', regel: 'Grenzabstand', wo: '' }, 'huelle.hauptseiteRegel.**': { stand: 'gemessen', regel: 'Grenzabstand', wo: '' }, 'huelle.grenzbau.tiefe': { stand: 'gemessen', regel: 'Grenzabstand', wo: '' },
  'huelle.zonen.*.laenge': { stand: 'gemessen', regel: 'Gebäudelänge', wo: '' },
  'huelle.strasse': { stand: 'gemessen', regel: 'Strassenabstand', wo: '' }, 'huelle.weg': { stand: 'gemessen', regel: 'Strassenabstand', wo: '' },
  'huelle.unterirdisch.**': { stand: 'gemessen', regel: 'Unterirdische Bauten', wo: '' },
  'huelle.nichtbauzone': { stand: 'offen', wo: 'Abstand zu einer Nichtbauzone: ob eine angrenzt, ist nicht geprüft' },
  'huelle.hang.abgraben': { stand: 'gemessen', regel: 'Abgrabung', wo: '' }, 'huelle.hang.umfang': { stand: 'gemessen', regel: 'Abgrabung', wo: '' }, 'huelle.hang.flach.**': { stand: 'gemessen', regel: 'Abgrabung', wo: '' },
  'huelle.hang.anteil': { stand: 'gemessen', regel: 'Wohnen im Untergeschoss', wo: '' }, 'huelle.hang.sichtbarAnteil': { stand: 'gemessen', regel: 'Untergeschoss', wo: '' },
  'huelle.spielflaeche.**': { stand: 'gemessen', regel: 'Spiel- und Erholungsfläche', wo: '' },
  'vorwirkung.zonen.*.gruen': { stand: 'gemessen', regel: 'Frei- und Grünfläche', wo: 'Vorbehalt, vorwirkung.ts' }, 'vorwirkung.zonen.*.**': { stand: 'gemessen', regel: 'Höhe über Boden', wo: 'Vorbehalt, vorwirkung.ts' }, 'vorwirkung.giebel': { stand: 'gemessen', regel: 'Firsthöhe', wo: 'Vorbehalt, vorwirkung.ts' }, 'vorwirkung.hang': { stand: 'gemessen', regel: 'Abgrabung', wo: 'Vorbehalt, vorwirkung.ts' }, 'vorwirkung.abgraben.**': { stand: 'gemessen', regel: 'Abgrabung', wo: 'Vorbehalt, vorwirkung.ts' },
  'zonen.*.areal': { stand: 'angabe', wo: 'Zuschlag für eine Arealüberbauung: die Studie nimmt ihn nie von selbst' }, 'zonen.*.arealMin': { stand: 'angabe', wo: 'Arealüberbauung' }, 'arealMin': { stand: 'angabe', wo: 'Arealüberbauung' }, 'zonen.*.gewerbe': { stand: 'angabe', wo: 'Zuschlag für Gewerbe: die Studie zeichnet Wohnungen' },
  'ohneHuelle.**': { stand: 'angabe', wo: 'Zone ohne Rechnung, nur zum Nachlesen' }, 'belege.**': { stand: 'angabe', wo: 'Vergleich mit Studienaufträgen' },
  'bfs': { stand: 'angabe', wo: 'Nummer der Gemeinde' }, 'dokumentId': { stand: 'angabe', wo: 'Nummer des Erlasses' }, 'ausgenommen.**': { stand: 'angabe', wo: 'Nummer eines Erlasses' }, 'status.angaben': { stand: 'angabe', wo: 'Zahl der gegengeprüften Angaben' }, 'huelle.seiten': { stand: 'angabe', wo: 'Seiten des Erlasses' },
};

export interface HinweisRegel extends FeldRegel {
  liste: 'hinweise' | 'huelle' | 'gestaltung';
  /** So beginnt der Hinweis in der Datei. */
  beginn: string;
  /** Nur in diesen Zonen, nach dem Beginn des Kürzels; fehlt: in allen gelesenen. */
  zonen?: RegExp;
}
type H = [HinweisRegel['liste'], string, RegelStand, string, (RechtRegel | null)?, RegExp?];
const h = (liste: H[0], beginn: string, stand: RegelStand, wo: string, regel?: RechtRegel | null, zonen?: RegExp): HinweisRegel => ({ liste, beginn, stand, wo, ...(regel ? { regel } : {}), ...(zonen ? { zonen } : {}) });
const ABGABE = 'Abgabe oder Verfahren, nicht das Haus', AREAL = 'gilt nur für eine Arealüberbauung', ANDERE = 'Zone ohne Rechnung', RESERVE = 'Erleichterung, die die Studie nicht nimmt';

/** Hinweise mit Zahl je Gemeinde (BFS), aus `hinweise`, `huelle.hinweise` und `gestaltung.regeln`. */
export const HINWEISE: Record<number, HinweisRegel[]> = {
  158: [
    h('hinweise', 'Die Bauordnung rechnet mit Baumassenziffer', 'gemessen', 'die neue Bauordnung als Vorbehalt (vorwirkung.ts)', 'Höhe über Boden'), h('hinweise', 'bmz ist die Grundziffer', 'gemessen', '', 'Baumasse'),
    h('hinweise', 'Zweigeschossige Wohnzonen: neben 2', 'gemessen', '', 'Höhe über Boden'), h('hinweise', 'W3/2.4 und WG3/2.4', 'gemessen', '', 'Höhe über Boden'), h('hinweise', 'W3/2.4* (im Zonenplan', 'gemessen', '', 'Baumasse'),
    h('hinweise', 'Kernzonen KA, KB, KS', 'gerechnet', 'Neubau nach den Grundmassen, bezeichnete Gebäude nach schutz.ts'), h('hinweise', 'Zentrumszone Z (Art. 10)', 'offen', 'Zentrumsgebiet: ob Gestaltungsplanpflicht besteht (Art. 27a)', null, /^Z/),
    h('hinweise', 'Arealüberbauung ab', 'angabe', AREAL), h('hinweise', 'Besondere Gebäude: zusätzlich', 'angabe', RESERVE), h('hinweise', 'Gewerbeerleichterung (Art. 16)', 'angabe', 'aufgehoben'), h('hinweise', 'Quartiererhaltungszone Q', 'angabe', ANDERE),
    h('hinweise', 'Spiel- und Erholungsflächen', 'offen', 'Abstellplätze: 1 je Wohnung bis 2 Zimmer, 1.5 ab 3 Zimmern, Besucher 1 je 4 Wohnungen (Art. 41); gerechnet sind 1.1 je Wohnung'), h('hinweise', 'Mehrwertabgabe', 'angabe', ABGABE),
    h('huelle', 'Mehrlängenzuschlag nur', 'gemessen', '', 'Grenzabstand'), h('huelle', 'Kernzonen: der grosse Grundabstand', 'offen', 'Kern- und Zentrumszone: grosser Grundabstand vor der von der Strasse abgekehrten Seite (Art. 5 und 11)', null, /^[KZ]/),
    h('huelle', 'In W2/1.0 an bezeichneten Orten', 'offen', 'Aussichtsschutz: an bezeichneten Orten 12 m zwischen den Gebäuden frei (Art. 14 Abs. 3), im Zonenplan nachsehen', null, /^W2\/1\.0/), h('huelle', 'Geschlossene Bauweise bis', 'gemessen', '', 'Grenzabstand'), h('huelle', 'Besondere Gebäude 2 m', 'angabe', 'die Studie zeichnet keine besonderen Gebäude'),
    h('gestaltung', 'Dachaufbauten sind insbesondere', 'offen', 'Kernzone: Schleppgauben höchstens 1.2 m hoch, Form und Lage der Dachaufbauten (Art. 8 Abs. 4)', null, /^K/), h('gestaltung', 'Je 40 m2', 'offen', 'Kernzone: höchstens ein Dachfenster je 40 m² Dachfläche (Art. 8 Abs. 5)', null, /^K/), h('gestaltung', 'Flachdächer grösser als 30 m2', 'offen', 'Flachdächer über 30 m² begrünen (Art. 31 Abs. 2)'),
  ],
  195: [
    h('hinweise', 'Grünflächenziffer mindestens', 'gemessen', '', 'Frei- und Grünfläche'), h('hinweise', 'Arealüberbauung: Ausnützung', 'angabe', AREAL), h('hinweise', 'Bei Attikageschossen darf', 'gemessen', 'Attika fassadenbündig zeichnet die Studie nur mit dem Treppenhaus', 'Firsthöhe'),
    h('hinweise', 'In der Wohnzone W1 gilt', 'gemessen', '', 'Ausnützung'), h('hinweise', 'Ohne Baulinien 6 m', 'gemessen', '', 'Strassenabstand'),
    h('huelle', 'Liegen zwei Bauten weniger', 'gemessen', '', 'Grenzabstand'), h('huelle', 'Vorspringende Gebäudeteile über', 'offen', 'Vorspringende Gebäudeteile über einem Drittel des Fassadenabschnitts vergrössern den Abstand (Art. 33)'), h('huelle', 'Geschlossene Überbauung bis', 'gemessen', '', 'Grenzabstand'),
    h('huelle', 'Mit offener Brüstung', 'angabe', RESERVE), h('huelle', 'Dachneigung höchstens 35°', 'gemessen', '', 'Dachneigung'), h('huelle', 'Abstellplätze Wohnen: 1 je 80', 'offen', 'Abstellplätze: 1 je 80 m² Gesamtnutzfläche, mindestens 1 je Wohnung, Besucher 1 je 4 Wohnungen (Art. 41); gerechnet sind 1.1 je Wohnung'),
    h('huelle', 'Ab fünf Wohnungen eine', 'gemessen', '', 'Spiel- und Erholungsfläche'),
  ],
  198: [
    h('hinweise', 'Die Bauordnung ist nicht nach IVHB', 'angabe', 'Herkunft der Angaben'), h('hinweise', 'Nicht in der Tafel, darum', 'angabe', ANDERE), h('hinweise', 'Die Bauordnung nennt für Kern-', 'gemessen', '', 'Höhe über Boden'), h('hinweise', 'K3/4 Kirchuster', 'angabe', ANDERE), h('hinweise', 'Kernzonen K3/4, K3 und Dorfzone', 'angabe', ANDERE),
    h('hinweise', 'D2: Hauptfassade', 'angabe', ANDERE), h('hinweise', 'Ortsbildschutzzonen:', 'angabe', ANDERE), h('hinweise', 'Wohnanteil: Z3 und Z5', 'gerechnet', 'Wohnen im Untergeschoss nach Lage (hanggeschoss.ts)'), h('hinweise', 'Arealüberbauung in Z3', 'angabe', AREAL),
    h('hinweise', 'Grenzabstände in Wohnzonen 1 m kleiner', 'angabe', RESERVE), h('hinweise', 'Mehr als ein Dachgeschoss', 'gemessen', '', 'Geschosse'), h('hinweise', 'Spielflächen mindestens', 'gemessen', '', 'Spiel- und Erholungsfläche'),
    h('huelle', 'Mehrlängenzuschlag 1/3', 'gemessen', '', 'Grenzabstand'), h('huelle', 'Geschlossene Bauweise im Rahmen', 'gemessen', '', 'Grenzabstand'), h('huelle', 'Gewerbeerleichterung: eingeschossige', 'angabe', RESERVE),
  ],
  230: [
    h('hinweise', 'Winterthur rechnet in Wohnzonen', 'gemessen', '', 'Baumasse'), h('hinweise', 'Baumassenausgleich:', 'gemessen', '', 'Baumasse'), h('hinweise', 'Je 3.3 m weniger', 'angabe', RESERVE), h('hinweise', 'Wohnzonen mit Gewerbeerleichterung', 'angabe', RESERVE), h('hinweise', 'Kleinbauten und Anbauten bis zusammen', 'angabe', RESERVE),
    h('hinweise', 'Arealüberbauung: in allen Wohnzonen', 'angabe', AREAL), h('hinweise', 'Zentrumszonen: Ausnützungsziffer', 'angabe', ANDERE), h('hinweise', 'Quartiererhaltungszonen: das Bauvolumen', 'angabe', ANDERE), h('hinweise', 'Untergeschoss: liegt der', 'gemessen', '', 'Geschosse'), h('hinweise', 'Am Hang (über 2 m) darf', 'angabe', RESERVE),
    h('hinweise', 'Kein Familienbonus. Mehrwertabgabe', 'angabe', ABGABE), h('hinweise', 'Gebiete mit Sonderbauvorschriften', 'offen', 'Sonderbauvorschriften für besondere Siedlungen und Terrassenüberbauungen (Art. 41 bis 45 und 58): ob der Zonenplan die Parzelle bezeichnet'),
    h('huelle', 'Mehrlängenzuschlag ab 14 m', 'angabe', 'aufgehoben'), h('huelle', 'Ein Strassenabstand steht', 'gemessen', '', 'Strassenabstand'), h('huelle', 'W2/1.0: nur freistehende', 'offen', 'In W2/1.0 nur freistehende Einfamilienhäuser (Art. 55): die Studie zeichnet Wohnungen', null, /^W2\/1\.0/),
    h('huelle', 'Kleinbauten und Anbauten bis 3.5 m', 'angabe', RESERVE), h('huelle', 'Quartiererhaltungszonen: kantonalrechtliche', 'angabe', ANDERE),
  ],
  261: [
    h('hinweise', 'Gegengeprüft am GRB', 'angabe', 'Herkunft der Angaben'), h('hinweise', 'Arealüberbauung ab', 'angabe', AREAL), h('hinweise', 'Je weggelassenes Vollgeschoss', 'angabe', RESERVE), h('hinweise', 'In Gebieten mit erhöhter Ausnützung', 'offen', 'Gebiet mit erhöhter Ausnützung oder bezeichnete Strasse (Art. 13 Abs. 2, 14 Abs. 2): im Ergänzungsplan nachsehen'),
    h('hinweise', 'In den Ergänzungsplänen bezeichnete', 'offen', 'An bezeichneten Strassen im Erdgeschoss nur Gewerbe (Art. 6a): im Ergänzungsplan nachsehen'), h('hinweise', 'Mindestens zwei Drittel', 'gemessen', 'Flachdächer ohne Terrasse sind zu begrünen: Ausführung', 'Frei- und Grünfläche'),
    h('huelle', 'Der Fussboden des untersten', 'gemessen', '', 'Erdgeschossboden'), h('huelle', 'Hauptgebäude mit weniger als 7 m', 'gemessen', '', 'Grenzabstand'), h('huelle', 'Zusammenbauen ist erlaubt', 'angabe', RESERVE), h('huelle', 'Attikageschoss: an den Traufseiten', 'gemessen', '', 'Treppenhaus im Attika'),
  ],
  295: [
    h('hinweise', 'Horgen rechnet mit Baumassenziffer', 'gemessen', '', 'Baumasse'), h('hinweise', 'In W 1.2 und W 1.6', 'angabe', RESERVE), h('hinweise', 'WG 4.8: keine', 'offen', 'WG 4.8: mindestens 15 % der Gesamtnutzfläche Gewerbe (Ziff. 5.5.2)', null, /^WG 4\.8/), h('hinweise', 'WG 1.6 und WG 2.5', 'angabe', RESERVE), h('hinweise', 'Zentrumszonen: Za', 'offen', 'Zentrumszone: Erdgeschoss zur Strasse ohne Wohnungen (Ziff. 4.4)', null, /^Z/),
    h('hinweise', 'Arealüberbauung in allen', 'angabe', AREAL), h('hinweise', 'Kein Familienbonus. Freiflächen', 'gemessen', '', 'Spiel- und Erholungsfläche'), h('hinweise', 'Parkplätze: 1 je Wohnung', 'offen', 'Parkplätze: 1 je Wohnung unter 80 m², 1.5 darüber, Besucher 1 je 6 Wohnungen (Ziff. 10.5.1); gerechnet sind 1.1 je Wohnung'), h('hinweise', 'Industriezonen I6', 'angabe', ANDERE),
    h('huelle', 'Mehrlängenzuschlag ab 15 m', 'offen', 'Mehrlängenzuschlag: ein Gebäude nebenan, das näher als die Summe der kleinen Grundabstände steht, zählt zur Länge (Ziff. 5.2.2)', null, /^W/), h('huelle', 'Strassenabstand ohne Baulinie', 'gemessen', '', 'Strassenabstand'), h('huelle', 'Verkehrsbaulinien zählen', 'gemessen', 'zählen in Horgen nicht für die Höhe', 'Höhe über Boden'),
  ],
  53: [
    h('hinweise', 'Die Aufteilung auf Voll-', 'gemessen', '', 'Höhe über Boden'), h('hinweise', 'Das Untergeschoss darf', 'gemessen', '', 'Wohnen im Untergeschoss'), h('hinweise', 'In WG 2.2, WG 3.0A', 'angabe', 'die Studie zeichnet Wohnungen, die Hälfte ist eingehalten'), h('hinweise', 'Arealüberbauung: Baumassenziffer', 'angabe', AREAL),
    h('hinweise', 'Attikageschosse müssen als', 'gemessen', '', 'Treppenhaus im Attika'), h('hinweise', 'Im Gebiet Cholplatz', 'offen', 'Gebiet Cholplatz: Sonderbauvorschriften (Fussnote zu Ziff. 4.1.1 und 5.1.1)', null, /^WG? 3\.0/), h('hinweise', 'Mehrwertausgleich bei', 'angabe', ABGABE),
    h('huelle', 'Welche Höhe der Mehrlängenzuschlag', 'offen', 'Mehrlängenzuschlag: welche Höhe er meint, sagt Ziff. 11.1 nicht; gerechnet ist die der Fassade'), h('huelle', 'Die Grundabstände dürfen um', 'angabe', RESERVE), h('huelle', 'Balkone und Wintergärten', 'gerechnet', 'Balkone (aussenplatz.ts)'), h('huelle', 'Geschlossene Überbauung bis', 'gemessen', '', 'Grenzabstand'),
    h('huelle', 'Besondere Gebäude haben', 'angabe', RESERVE), h('huelle', 'Bei der Arealüberbauung', 'angabe', AREAL),
  ],
  62: [
    h('hinweise', 'Gewerbe- und Familienbonus', 'gerechnet', 'die Studie nimmt keinen Gewerbebonus'), h('hinweise', 'Bei einer Arealüberbauung', 'angabe', AREAL), h('hinweise', 'Die Gebäudehöhe kann der', 'offen', 'Höhe unter dem Sicherheitszonenplan des Flughafens (Art. 19, Fussnote 2)'),
    h('hinweise', 'Wegen des Fluglärms', 'gemessen', '', 'Wohnanteil'), h('hinweise', 'Ein Untergeschoss mit Wohnräumen', 'gemessen', '', 'Dach- oder Untergeschoss'),
    h('huelle', 'Besondere Gebäude zählen', 'angabe', 'die Studie zeichnet keine besonderen Gebäude'), h('huelle', 'Liegen zwei Hauptgebäude', 'gemessen', '', 'Grenzabstand'), h('huelle', 'Ob im Streifen von 14 m', 'gemessen', 'gerechnet ist er', 'Grenzabstand'), h('huelle', 'Im Streifen an der Strasse', 'gerechnet', 'Balkone (aussenplatz.ts)'),
    h('huelle', 'Grenzbau ist erlaubt', 'gemessen', '', 'Grenzabstand'), h('huelle', 'Freiflächenziffer mindestens', 'gemessen', '', 'Frei- und Grünfläche'), h('huelle', 'Ab acht Wohnungen', 'gemessen', '', 'Spiel- und Erholungsfläche'), h('huelle', 'Abstellplätze regelt', 'offen', 'Abstellplätze: das Parkplatzreglement ist nicht eingelesen (Art. 62); gerechnet sind 1.1 je Wohnung'),
  ],
};

/** Was das kantonale Recht begrenzt und die Studie nicht rechnet; gilt neben jeder Bauordnung der alten Fassung. */
const BAULINIENHOEHE = 'Höhe im Abstand der Verkehrsbaulinien (§§ 278 und 279 Abs. 2 PBG, Fassung bis 2017), wo die Bauordnung sie nicht ausschliesst';

/** Alle Zahlen und Hinweise mit Zahl einer Datei, mit dem Eintrag, der sie führt; ohne Eintrag steht `regel` leer (regeln.test.ts). */
export function regelnDerDatei(d: Record<string, unknown>): { pfad: string; regel: FeldRegel | null }[] {
  const teil = d as { bfs: number; zonen?: object; hinweise?: string[]; huelle?: { zonen?: object; hinweise?: string[] }; ohneHuelle?: { zonen?: object }; vorwirkung?: { zonen?: object }; gestaltung?: { regeln?: { wortlaut?: string }[] } };
  const zonen = new Set([teil.zonen, teil.huelle?.zonen, teil.ohneHuelle?.zonen, teil.vorwirkung?.zonen].flatMap(z => Object.keys(z ?? {}))), aus: { pfad: string; regel: FeldRegel | null }[] = [];
  const muster = Object.keys(FELDER).sort((a, b) => b.length - a.length);
  const feld = (pfad: string) => { const g = FELDER[pfad] ?? FELDER[muster.find(m => m.endsWith('.**') && pfad.startsWith(m.slice(0, -2))) ?? '']; return g ?? null; };
  const gehe = (x: unknown, pfad: string[]): void => {
    if (typeof x === 'number') aus.push({ pfad: pfad.join('.'), regel: feld(pfad.join('.')) });
    else if (Array.isArray(x)) x.forEach(y => gehe(y, [...pfad, '[]']));
    else if (x && typeof x === 'object') for (const [k, y] of Object.entries(x)) gehe(y, [...pfad, zonen.has(k) || /Zonen$/.test(pfad[pfad.length - 1] ?? '') ? '*' : k]);
  };
  gehe(d, []);
  const listen: [HinweisRegel['liste'], string[]][] = [['hinweise', teil.hinweise ?? []], ['huelle', teil.huelle?.hinweise ?? []], ['gestaltung', (teil.gestaltung?.regeln ?? []).map(r => r.wortlaut ?? '')]];
  for (const [liste, texte] of listen) for (const t of texte) if (/\d/.test(t)) aus.push({ pfad: `${liste}: ${t.slice(0, 60)}`, regel: (HINWEISE[teil.bfs] ?? []).find(r => r.liste === liste && t.startsWith(r.beginn)) ?? null });
  return aus;
}

/** Was die Bauordnung mit Zahl sagt, dieses Haus betreffen kann und niemand prüft, je ein Satz (Prüfliste, «Übrige Regeln»). */
export function offeneRegeln(r: Pick<Baurecht, 'kuerzel' | 'gemeinde' | 'nichtbauzone' | 'fassung' | 'erlass'>): string[] {
  const bfs = r.erlass ? BAUORDNUNGEN.find(b => b.gemeinde === r.gemeinde)?.bfs : null, kuerzel = r.kuerzel?.trim() ?? '';
  if (bfs == null || !HINWEISE[bfs]) return [];
  return [
    ...(r.nichtbauzone ? [FELDER['huelle.nichtbauzone'].wo] : []),
    ...HINWEISE[bfs].filter(x => x.stand === 'offen' && (!x.zonen || x.zonen.test(kuerzel))).map(x => x.wo),
    // Horgen (Ziff. 10.3) und Stäfa (Art. 32) nehmen die Verkehrsbaulinien für die Höhe aus.
    ...(r.fassung === 'alt' && bfs !== 295 && bfs !== 158 ? [BAULINIENHOEHE] : []),
  ];
}
