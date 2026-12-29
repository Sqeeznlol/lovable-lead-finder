/**
 * Was die Bauordnung einer Gemeinde regelt, gelesen aus dem rechtskräftigen
 * Erlass (2. Dezember, Julian zur Dietlikerstrasse 52 in Kloten: «auch die
 * BZO lesen und dann verstehen», «achte, dass überall andere BZO ist»,
 * «damit Tim auch sieht, von wo was und BZO eingelesen ist»).
 *
 * Jede Gemeinde hat ihre eigene Bauordnung. Hier steht nur, was gelesen
 * ist, mit Erlass, Stand, Artikel und Adresse des Dokuments; für jede
 * andere Gemeinde sagt CALC, dass ihre Bauordnung nicht eingelesen ist, und
 * verweist auf die Rechtsvorschriften im ÖREB-Kataster. Geraten wird nichts.
 *
 * Welche Fassung gilt, sagt der Kanton: der Zonenplan nennt zu jeder Zone
 * die Rechtsvorschriften (ÖREB-Kataster, oerebdocs.zh.ch). Für Kloten ist
 * das die Bau- und Zonenordnung vom 15. Juni 2013, Stand 2. Februar 2019
 * (Dokument 5484). Auf kloten.ch liegt daneben der Text der Teilrevision
 * 2022 mit umbenannten Zonen (L2 wird W2a): der gilt noch nicht und ist
 * hier nicht eingetragen. Die Artikel 22, 23 und 39 bis 41 lauten in beiden
 * Fassungen gleich.
 *
 * Abgeglichen am 2. Dezember mit allen 239 Zonenflächen, die der Zonenplan
 * des Kantons für Kloten führt: Kürzel, Ausnützung, Voll-, Dach- und
 * Untergeschosse stimmen für alle zwölf Wohnzonen überein (bzo.test.ts).
 */
import type { ZonenRegeln } from '@/lib/machbarkeit';
import { BAUORDNUNGEN } from '@/lib/bauordnungen-daten';

export interface BzoZone {
  /** Ausnützungsziffer der Regelüberbauung (1 = 100 %); null, wo die Zone eine Baumassenziffer nennt. */
  az: number | null;
  /** Baumassenziffer für Hauptgebäude (m³ je m² Land), wo die Bauordnung so rechnet (Bülach). */
  bmz?: number | null;
  /** null: die Bauordnung legt keine Zahl fest (Bülach: «im Rahmen der zulässigen Gebäude- und Firsthöhe frei»). */
  vollgeschosse: number | null;
  /** Anrechenbare Dachgeschosse, Attikageschoss, anrechenbare Untergeschosse: wie viele die Zone erlaubt. */
  dachgeschosse: number; attika: number; untergeschosse: number;
  /** null: die Grundmasstabelle nennt keine Höhe in Metern (Uster). */
  gebaeudehoehe: number | null;
  /** Boni auf die Grundziffer (0.1 = 10 %); 0: in dieser Zone keiner. */
  familie: number; areal: number; gewerbe: number;
  /** Mindestarealfläche der Arealüberbauung, wo sie je Zone verschieden ist (Bülach: 3 000 oder 5 000 m²). */
  arealMin?: number;
  firsthoehe?: number | null;
  /** Freiflächenziffer, mindestens (0.25 = 25 %). */
  freiflaeche?: number | null;
  /** Grünflächenziffer, mindestens: der harmonisierte Begriff (Maur). Eine andere Ziffer als die Freifläche, darum ein eigenes Feld. */
  gruenflaeche?: number;
  /** Die Höhe der Zone ist eine Gesamthöhe (bis zum höchsten Punkt des Dachs), keine Gebäude- oder Fassadenhöhe (Bülach WG 4.0). */
  hoeheArt?: 'Gesamthöhe';
  /** Ausnützungsziffer, wenn auf ein anrechenbares Untergeschoss verzichtet wird (Maur W1/25, Art. 34: 30 % statt 25 %). */
  azOhneUntergeschoss?: number;
  /** Überbauungsziffer für Hauptgebäude, höchstens (0.22 = 22 %; Stadt Zürich W2b). */
  ueberbauung?: number;
  /** Der Fussboden des untersten Vollgeschosses liegt nirgends am Haus höher als so über dem gewachsenen Boden, Meter (Stadt Zürich Art. 13 Abs. 3 lit. a). */
  bodenHoechstens?: number;
}

/**
 * Höhe je nachdem, was neben den Vollgeschossen anrechenbar ist, wo die Bauordnung sie daran knüpft (Stäfa Art. 13 Abs. 2 und 3): `dach` mit
 * einem Dachgeschoss, auch dem bewohnten Attika, `unter` mit einem Untergeschoss, dann auch die Gesamthöhe `unterGesamt`. Nie beide zugleich.
 */
export interface BzoVorwirkung {
  titel: string; gelesen: string; fundstelle: string; wortlaut: string;
  /** Giebelseitig höchstens so viel mehr als die Fassadenhöhe, Meter. */
  giebel: number;
  /** Ab dieser Hangneigung gelten `amHang` und `tiefeAmHang` (0.1 = 10 %). */
  hang: number;
  /** Fassadenhöhe traufseitig, am Hang talseits, und Grünflächenziffer, nach dem heutigen Kürzel der Zone. */
  zonen: Record<string, { fassadenhoehe: number; amHang?: number; gruen?: number }>;
  abgraben: { tiefe: number; tiefeAmHang: number; umfang: number; fundstelle: string; wortlaut: string };
}
export interface BzoHoeheNach { dach: number; unter: number; unterGesamt: number }

/**
 * Abstände und Längen einer Zone für die Hülle eines Neubaus (Smart-Architekt, 18. Dezember 2026). Der
 * Zonenplan des Kantons führt sie nicht: sie stehen nur im Erlass.
 */
export interface BzoAbstand {
  /** Grundabstand, Meter; wo die Bauordnung zwei kennt, der kleine. */
  klein: number;
  /** Grosser Grundabstand vor der Hauptwohnseite. */
  gross?: number;
  /** Höchste Gebäudelänge, Meter. */
  laenge?: number;
  /** Mehrlängenzuschlag der Zone, wo die Bauordnung ihn je Zone verschieden regelt; sonst gilt `BzoHuelle.mehrlaenge`. */
  mehrlaenge?: BzoMehrlaenge[];
  /** Ob der kleinere Grundabstand im Streifen an der Strasse gilt (`BzoHuelle.anStrasse`). */
  anStrasse?: boolean;
}

/** Fassaden über `ab` Meter vergrössern den Grenzabstand um `anteil` der Mehrlänge. */
export interface BzoMehrlaenge {
  ab: number; anteil: number;
  /** Höchstmass des Grenzabstands samt Zuschlag (Kloten) oder des Zuschlags allein (Bülach, Maur). */
  hoechstens?: number; zuschlagHoechstens?: number;
  /** Gilt erst für Gebäude ab dieser Höhe; `hoeher`: erst darüber. */
  abHoehe?: number; hoeher?: boolean;
}

/**
 * Wohnen im Untergeschoss und Abgrabungen. `abgraben`: höchstens so tief, um ein Geschoss freizulegen, Meter; 0: nur untergeordnet, ohne Mass.
 * `umfang`: höchstens dieser Teil des Gebäudeumfangs. `sichtbarHoehe`: die zulässige Höhe gilt auch ab dem abgegrabenen Boden.
 * `nutzungFrei`: die Bauordnung zählt die Geschosse nicht. `lage`: Wohnen nur, wo das Untergeschoss mehrheitlich unter oder über dem
 * gewachsenen Boden liegt (`lageZonen`: nur in Zonen, deren Kürzel so beginnt). `anteil`: höchstens dieser Teil des Vollgeschosses darüber,
 * solange es mehrheitlich im Boden liegt. `flach`: am Haus mit weniger Neigung nur so tief (Maur). `zugaenge`: Hauszugänge und
 * Garagenzufahrten sind nur von der Tiefe ausgenommen oder von allem, auch vom Umfang; `gartenausgang`: Gartenausgänge ebenso.
 */
export interface BzoHang { flach?: { unter: number; tiefe: number }; zugaenge?: 'tiefe' | 'alles'; gartenausgang?: boolean; fundAbgraben?: string; abgraben: number; umfang?: number | null; sichtbarHoehe?: boolean; nutzungFrei?: boolean; lage?: 'unter' | 'ueber'; lageZonen?: Record<string, 'unter' | 'ueber'>; anteil?: number; /** Höchstens dieser Teil der Aussenwand des Untergeschosses über dem gestalteten Boden (Bülach Ziff. 12.7). */ sichtbarAnteil?: number; fundstelle: string; wortlaut: string }

export type HauptseiteRegel = { art: 'sektor'; von: number; bis: number } | { art: 'laengsSued' };

export interface BzoHuelle {
  /**
   * Welche Fassung des kantonalen Rechts für diese Gemeinde gilt: «alt», solange ihre Bauordnung nicht an die
   * harmonisierten Baubegriffe angepasst ist (Übergangsbestimmung zur Änderung des PBG vom 14. September 2015),
   * sonst «neu». `stand` ist die Auskunft des Kantons dazu am Tag des Lesens (Dienst «AreIVHBZH»).
   */
  fassung: 'alt' | 'neu';
  stand: string;
  /** Wann gelesen (JJJJ-MM-TT), und wie viele Seiten das Dokument hat: die Fundstellen nennen die Seite im PDF. */
  gelesen: string; seiten: number;
  /** Wo es steht: Artikel und Seite. */
  fund: { grundmasse: string; abstand: string; mehrlaenge?: string; laenge?: string; hauptseite?: string; anStrasse?: string; strasse?: string; nichtbauzone?: string; unterirdisch?: string };
  mehrlaenge: BzoMehrlaenge[];
  /** Vor welcher Seite der grosse Grundabstand gilt, im Wortlaut. */
  hauptseite?: string;
  /**
   * Dieselbe Regel zum Rechnen: `sektor`, die Hauptwohnseite liegt in diesem Sektor (Azimut in Grad, 180 = Süd; Maur Art. 29);
   * `laengsSued`, die am meisten nach Süden gerichtete Längsseite (Stäfa Art. 14, Bülach Ziff. 11.2); ohne: die Studie wählt.
   */
  hauptseiteRegel?: HauptseiteRegel;
  /**
   * Darf ein Neubau ohne Zustimmung an ein bestehendes Haus auf der Grenze anschliessen? `zonen` null: in allen der Tafel. `tiefe`: bis so
   * weit hinter der Bauflucht (§ 287 lit. b PBG: 14 m, wo die Bauordnung nichts sagt). `gesamtlaenge`: beide Häuser zusammen höchstens so
   * lang wie die Gebäudelänge der Zone. `laengenZaehlen`: ihre Fassaden zählen für den Mehrlängenzuschlag zusammen.
   */
  grenzbau?: { zonen: string[] | null; tiefe: number; gesamtlaenge: boolean; laengenZaehlen: boolean; fundstelle: string; wortlaut: string };
  /** Unter diesem Gebäudeabstand zählen die Fassadenlängen benachbarter Gebäude für den Mehrlängenzuschlag zusammen (Stäfa Art. 14a Abs. 2). */
  laengenZusammen?: { unter: number; unterZonen?: Record<string, number>; zonen: string[]; fundstelle: string };
  /** Was die Bauordnung zu Untergeschossen am Hang sagt (architekt/hanggeschoss.ts); fehlt: nicht gelesen. */
  hang?: BzoHang;
  /** Kleinerer Grundabstand für Hauptgebäude entlang der Strasse, bis zu dieser Bautiefe. */
  anStrasse?: { abstand: number; tiefe: number };
  /** Abstand zu Strassen bzw. zu Wegen und Plätzen ohne Baulinie, wo die Bauordnung ihn selbst nennt; sonst § 265 PBG. */
  strasse?: number; weg?: number;
  /** Die Bauordnung zählt Plätze zu den Wegen, nicht zu den Strassen (Maur Art. 28: 3.5 m «gegenüber Plätzen und Wegen»). */
  plaetzeWieWege?: boolean;
  /** Abstand zur Grenze einer Nichtbauzone. */
  nichtbauzone?: number;
  /** Unterirdische Bauten: Abstand zur Nachbargrenze und zu Strassen ohne Baulinie. */
  unterirdisch?: { grenze?: number; strasse?: number; /** Zu Wegen, wo es ein anderes Mass ist (Stadt Zürich). */ weg?: number };
  /** Freiflächenziffer, wo sie nicht in der Tafel der Zonen steht (Kloten): so nur für die Studie. */
  freiflaeche?: { anteil: number; fundstelle: string };
  /** Von der nicht überbauten Fläche mindestens dieser Teil begrünt (Stadt Zürich). */
  begruenung?: { unbebaut: number; fundstelle: string };
  /**
   * Spiel-, Ruhe- und Erholungsflächen ab `ab` Wohnungen: Teil des Grundstücks (`grundflaeche`), der Wohnfläche, m² je Zimmer oder m² je m³
   * Baumasse. Sagt der Erlass nur «Mehrfamilienhäuser», gilt ab drei Wohnungen (Annahme).
   */
  spielflaeche?: { ab: number; grundflaeche?: number; grundflaecheZonen?: Record<string, number>; wohnflaeche?: number; zimmer?: number; baumasse?: number; fundstelle: string };
  /** Liegt der Erdgeschossboden höher über dem Boden als `ueber`, ist ein Vollgeschoss weniger zulässig, ausser am Hang mit mehr als `hangAb` Metern Unterschied (Winterthur Art. 69). */
  erdgeschossHoch?: { ueber: number; hangAb: number; fundstelle: string };
  hinweise: string[];
  zonen: Record<string, BzoAbstand>;
}

export interface Bzo {
  kanton: string; gemeinde: string;
  /** Der Erlass, sein Stand und wo er liegt: so kann jeder nachlesen. */
  titel: string; stand: string; url: string;
  /** Wann gelesen (JJJJ-MM-TT). */
  gelesen: string;
  /** `attika`: wo der Erlass die Zahl der Attikageschosse selbst nennt (Kloten); sonst folgt sie nur aus den Dachgeschossen. */
  artikel: { grundmasse: string; familie?: string; areal?: string; gewerbe?: string; attika?: string };
  familieBedingung?: string;
  /**
   * Die Bedingung in Zahlen, soweit sie sich an einem Projekt messen lässt:
   * mehr als dieser Anteil der Wohnungen hat mindestens so viele Zimmer, und
   * diese machen mehr als diesen Anteil der Fläche aus.
   */
  familieRegel?: { zimmerAb: number; anteilWohnungen: number; anteilFlaeche: number };
  /** Der Zonenplan legt für Teile der Gemeinde einen höchsten Wohnanteil fest (Fluglärm, Kloten): worauf er sich bezieht. */
  wohnanteil?: { fundstelle: string; wortlaut: string };
  /** Höhe je nach anrechenbarem Dach- oder Untergeschoss (`BzoHoeheNach`), wo die Tafel nur eine nennt (Stäfa; der Zonenplan führt die höhere). */
  hoeheNach?: { fundstelle: string; wortlaut: string; zonen: Record<string, BzoHoeheNach> };
  /** Eine genehmigte, noch nicht geltende Fassung, die schon vorwirkt (§ 234 PBG): was von ihr das Haus begrenzt (architekt/vorwirkung.ts). */
  vorwirkung?: BzoVorwirkung;
  /**
   * Nur die Studie rechnet damit, CALC nicht (Stadt Zürich, 28. Dezember 2026): dort stellte sie Boni und Arealflächen des gemeinsamen Projekts
   * um, und das ist nicht entschieden.
   */
  nurStudie?: boolean;
  /** Dokumente des Zonenplans, deren Grundstücke diese Bauordnung nicht regelt (Stadt Zürich: Flächen unter der BZO 91/99). */
  ausgenommen?: { dokumentId: number; text: string }[];
  /** Zuschlag auf die Baumassenziffer für Häuser unter einem Schrägdach: ab einer Neigung (Stäfa) oder mit begehbaren Räumen darunter (Winterthur). */
  bmzSchraegdach?: { plus: number; abNeigung?: number; begehbar?: boolean; zonen: string[]; fundstelle: string; wortlaut: string };
  /** Ab dieser Arealfläche (m²) ist eine Arealüberbauung zulässig; eine Zone kann ihre eigene nennen. */
  arealMin?: number;
  gewerbeBedingung?: string;
  /** Was sich laut Erlass ausschliesst oder zu klären ist. */
  hinweise: string[];
  zonen: Record<string, BzoZone>;
  /**
   * Was Projekte in dieser Gemeinde erreicht haben: m² Wohnfläche je m²
   * Land, aus Studien oder bewilligten Projekten, mit Quelle. Ein Massstab
   * neben der Formel, keine Regel.
   */
  belege?: { zone: string; von: number; bis: number; text: string }[];
  /** Abstände, Längen und Fassung für die Hülle; fehlt: nicht eingelesen. */
  huelle?: BzoHuelle;
  /**
   * Was die Bauordnung für Kernzonen über Bestand, Ersatz, Gestaltung und Abbruch sagt, im Wortlaut mit Fundstelle
   * (24. Dezember, Julian zur Bergstrasse 12 in Stäfa: «Kernzone aufpassen»). Die Regeln schränken nur ein: die
   * Studie rechnet mit ihnen keine Zahl, sie sagt, was für ein bestehendes oder bezeichnetes Gebäude gilt.
   */
  kernzone?: BzoKernzone;
  /**
   * Dachform, Dachaufbauten und Gestaltung im Wortlaut (24. Dezember, Julian: «die Form anpassen an Land, BZO»).
   * `zonen` null: gilt in allen Zonen der Gemeinde (Stäfa Art. 31). Schränkt nur ein, rechnet keine Zahl.
   */
  gestaltung?: BzoGestaltung;
  /**
   * Wie breit Lukarnen und Dacheinschnitte zusammen je Fassade sein dürfen und ob Einschnitte zulässig sind, für die Zonen
   * der Tafel (Wohnzonen; in Kernzonen gilt es nie). Im Wortlaut gelesen am 24. Dezember; ohne: ein Drittel nach § 292 PBG.
   */
  dachaufbau?: { anteil: number; anteilZonen?: Record<string, number>; einschnitt: boolean; fundstelle: string; wortlaut: string };
  /** So breit dürfen Aufbauten, die in den Rücksprung des Attikas ragen (Treppenhaus, Lift), je Fassade sein, wo die Bauordnung es eigens sagt; sonst § 292 PBG. */
  attikaaufbau?: { anteil: number; fundstelle: string; wortlaut: string };
  /** Schrägdach in den Zonen der Tafel: wie hoch der First höchstens über der zulässigen Fassadenhöhe liegt, Meter, und die grösste Neigung, Grad. */
  schraegdach?: { hoehe?: number; neigung?: number; neigungZonen?: Record<string, number>; fundstelle: string; fundNeigung?: string; wortlaut: string };
}

export interface BzoGestaltung {
  stufe: 'eingelesen' | 'gegengeprueft';
  gelesen: string;
  quelle: string;
  regeln: { zonen: string[] | null; art: 'dachform' | 'dachaufbau' | 'dachfenster' | 'dacheinschnitt' | 'flachdach' | 'umgebung'; titel: string; fundstelle: string; wortlaut: string }[];
}

export interface BzoKernzone {
  /** Kürzel der Kernzonen, für die die Regeln gelten. */
  zonen: string[];
  stufe: 'eingelesen' | 'gegengeprueft';
  gelesen: string;
  quelle: string;
  regeln: { art: 'bestand' | 'ersatz' | 'bezeichnet' | 'gestaltung' | 'dach' | 'abbruch'; titel: string; fundstelle: string; wortlaut: string }[];
}

/**
 * Die eingelesenen Bauordnungen stehen als Daten in `src/data/bauordnungen/zh/<BFS>.json` (19. Dezember 2026,
 * «beginne mit Zürich für den Architekt»): je Gemeinde eine Datei mit Erlass, Stand, Dokument-ID, PBG-Fassung,
 * Prüfstand und Zonen; Lader und Abdeckung in `src/lib/bauordnungen.ts`. Die Stadt Zürich (261) führt dort nur
 * ihren Prüfstand und seit dem 28. Dezember 2026 die Wohnzonen; ihre Q-Zonen rechnet `architekt/zuerich-q.ts`, nicht diese Tafel.
 */
export const BZO: Record<string, Bzo> = Object.fromEntries(
  // Gerechnet wird nur mit Gegengeprüftem (CLAUDE.md): eine Datei «eingelesen» zählt in der Übersicht, nicht in CALC.
  BAUORDNUNGEN.filter((o) => o.status.stufe === 'gegengeprueft' && Object.keys(o.zonen).length > 0 && !o.nurStudie)
    .map((o) => [`${o.kanton}:${o.gemeinde.toLowerCase()}`, o as Bzo]),
);

/**
 * Die Bauordnung für die Studie: dieselbe wie `bzoFuer`, dazu die, mit der CALC nicht rechnet (`nurStudie`), aber nur für ihre eigenen Zonen und
 * nicht für Grundstücke, die sie ausnimmt. `ausgenommen`: der Satz dazu.
 */
export function bzoStudie(kanton: string | null | undefined, gemeinde: string | null | undefined, zone: Pick<ZonenRegeln, 'abkuerzung' | 'dokument'>): { bzo: Bzo | null; ausgenommen: string | null } {
  const calc = bzoFuer(kanton, gemeinde);
  if (calc) return { bzo: calc, ausgenommen: null };
  const o = BAUORDNUNGEN.find((x) => x.nurStudie && x.status.stufe === 'gegengeprueft' && x.kanton === kanton?.trim().toUpperCase() && x.gemeinde.toLowerCase() === gemeinde?.trim().toLowerCase());
  if (!o || !((zone.abkuerzung ?? '').trim() in o.zonen)) return { bzo: null, ausgenommen: null };
  const weg = o.ausgenommen?.find((x) => new RegExp(`\\b${x.dokumentId}\\b`).test(zone.dokument ?? ''));
  return weg ? { bzo: null, ausgenommen: weg.text } : { bzo: o as Bzo, ausgenommen: null };
}

/** Die eingelesene Bauordnung der Gemeinde; null, wenn sie nicht gelesen ist. */
export function bzoFuer(kanton: string | null | undefined, gemeinde: string | null | undefined): Bzo | null {
  if (!kanton || !gemeinde) return null;
  return BZO[`${kanton.trim().toUpperCase()}:${gemeinde.trim().toLowerCase()}`] ?? null;
}

/** Ab welcher Arealfläche die Zone eine Arealüberbauung zulässt: ihre eigene Zahl, sonst die der Gemeinde. */
export function bzoArealMin(b: Bzo | null, z: BzoZone | null): number | null {
  return z?.arealMin ?? b?.arealMin ?? null;
}

/** Die Zone dieser Bauordnung, nach dem Kürzel des Zonenplans («W4»). */
export function bzoZone(b: Bzo | null, abkuerzung: string | null | undefined): BzoZone | null {
  const k = (abkuerzung ?? '').trim();
  return b && k ? b.zonen[k] ?? null : null;
}

/** Wo der Zonenplan des Kantons etwas anderes sagt als die Bauordnung: eine Zeile je Abweichung. */
export function bzoAbgleich(z: BzoZone, plan: Partial<Pick<ZonenRegeln, 'az' | 'bmz' | 'vollgeschosse' | 'dachgeschosse' | 'untergeschosse' | 'hoehe'>>): string[] {
  const p = (x: number) => `${Math.round(x * 100)} %`;
  const a: string[] = [];
  if (z.az != null && plan.az != null && Math.abs(plan.az - z.az) > 0.001) a.push(`Ausnützung: Zonenplan ${p(plan.az)}, Bauordnung ${p(z.az)}`);
  if (z.bmz != null && plan.bmz != null && Math.abs(plan.bmz - z.bmz) > 0.001) a.push(`Baumassenziffer: Zonenplan ${plan.bmz} m³/m², Bauordnung ${z.bmz} m³/m²`);
  // Wo die Bauordnung mit Baumasse rechnet, vergleicht nur die Höhe; Geschosse legt sie nicht fest.
  if (z.bmz != null && plan.hoehe != null && z.gebaeudehoehe != null && Math.abs(plan.hoehe - z.gebaeudehoehe) > 0.001) a.push(`Höhe: Zonenplan ${plan.hoehe} m, Bauordnung ${z.gebaeudehoehe} m`);
  if (z.vollgeschosse == null) return a;
  if (plan.vollgeschosse != null && plan.vollgeschosse !== z.vollgeschosse) a.push(`Vollgeschosse: Zonenplan ${plan.vollgeschosse}, Bauordnung ${z.vollgeschosse}`);
  if (plan.dachgeschosse != null && plan.dachgeschosse !== z.dachgeschosse) a.push(`Dachgeschosse: Zonenplan ${plan.dachgeschosse}, Bauordnung ${z.dachgeschosse}`);
  if (plan.untergeschosse != null && plan.untergeschosse !== z.untergeschosse) a.push(`Untergeschosse: Zonenplan ${plan.untergeschosse}, Bauordnung ${z.untergeschosse}`);
  return a;
}

/**
 * Wie viel Geschossfläche die Bauordnung höchstens zulässt, und warum das
 * mehr ist als Ausnützung mal Grundstück: Flächen in Dach- und
 * Untergeschossen zählen nach § 255 Abs. 2 PBG nur, soweit sie je Geschoss
 * die Fläche eines durchschnittlichen Vollgeschosses überschreiten. Wo die
 * Zone ein Attika- oder Dachgeschoss und ein anrechenbares Untergeschoss
 * erlaubt, kommen also bis zu zwei Geschosse dazu, die keine Ausnützung
 * brauchen. Das Attikageschoss ist zurückversetzt, das Untergeschoss nur
 * am Hang voll nutzbar: es ist die Obergrenze, nicht der Regelfall.
 */
export function bzoHoechstens(flaeche: number, z: BzoZone, bonus: number, hnfFaktor: number): { gf: number; hnf: number; geschosse: number; oben: number; unten: number } | null {
  // Ohne Ausnützungsziffer und Vollgeschosse (Bülach: Baumasse) gibt es diese Rechnung nicht.
  if (z.az == null || !z.vollgeschosse) return null;
  const oben = z.attika > 0 || z.dachgeschosse > 0 ? 1 : 0, unten = z.untergeschosse > 0 ? 1 : 0;
  const geschosse = z.vollgeschosse + oben + unten;
  const gf = flaeche * z.az * (1 + bonus) / z.vollgeschosse * geschosse;
  return { gf, hnf: gf * hnfFaktor, geschosse, oben, unten };
}

/**
 * Wie viel Geschossfläche eine Baumasse nach dem Modell des Kantons Zürich ergibt («Modell zur Berechnung der
 * maximal zulässigen Geschossfläche», Amt für Raumentwicklung, 22. Dezember 2021, Kapitel 6 und 9.1). Flachdach
 * mit Attika: Gebäudegrundfläche = Baumasse ÷ (Geschosshöhe × Vollgeschosse + Brutto-Anteil des Attikas ×
 * Geschosshöhe), davon 85 % ohne Aussenwand je Vollgeschoss, dazu das Attika mit seinem Netto-Anteil. Die Zahl
 * der Vollgeschosse nennt die Bauordnung nicht (Bülach); angenommen ist, was in die Gebäudehöhe passt.
 *
 * Das Modell paart Kleinstes mit Kleinstem (Kap. 9.1, an Abb. 59 nachgerechnet): die grösste Grundfläche entsteht
 * mit 2.70 m Geschosshöhe und dem kleinsten Attika (brutto 0.29, netto 0.15), die kleinste mit 3.30 m und dem
 * grössten (brutto 0.71, netto 0.65); Werte der Wohnzonen vor der Harmonisierung der Baubegriffe. Bis zum
 * 18. Dezember 2026 stand hier der kleinste Brutto-Anteil mit beiden Netto-Anteilen: für 1'614 m³ in drei
 * Geschossen ergab das 401 bis 581 m² statt 422 bis 491 m² (gefunden beim ganzen Lesen des Dokuments).
 */
export function bmzNachKanton(baumasse: number, gebaeudehoehe: number): { von: number; bis: number; vollgeschosse: number } {
  const vg = Math.max(1, Math.floor(gebaeudehoehe / 3.3));
  const gf = (h: number, brutto: number, netto: number) => {
    const ggf = baumasse / (h * vg + brutto * h);
    return ggf * 0.85 * vg + ggf * netto;
  };
  return { von: gf(3.3, 0.71, 0.65), bis: gf(2.7, 0.29, 0.15), vollgeschosse: vg };
}
