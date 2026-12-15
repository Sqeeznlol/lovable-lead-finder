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

export interface BzoZone {
  /** Ausnützungsziffer der Regelüberbauung (1 = 100 %); null, wo die Zone eine Baumassenziffer nennt. */
  az: number | null;
  /** Baumassenziffer für Hauptgebäude (m³ je m² Land), wo die Bauordnung so rechnet (Bülach). */
  bmz?: number | null;
  /** null: die Bauordnung legt keine Zahl fest (Bülach: «im Rahmen der zulässigen Gebäude- und Firsthöhe frei»). */
  vollgeschosse: number | null;
  /** Anrechenbare Dachgeschosse, Attikageschoss, anrechenbare Untergeschosse: wie viele die Zone erlaubt. */
  dachgeschosse: number; attika: number; untergeschosse: number;
  gebaeudehoehe: number;
  /** Boni auf die Grundziffer (0.1 = 10 %); 0: in dieser Zone keiner. */
  familie: number; areal: number; gewerbe: number;
  /** Mindestarealfläche der Arealüberbauung, wo sie je Zone verschieden ist (Bülach: 3 000 oder 5 000 m²). */
  arealMin?: number;
  firsthoehe?: number | null;
  /** Freiflächenziffer, mindestens (0.25 = 25 %). */
  freiflaeche?: number | null;
}

export interface Bzo {
  kanton: string; gemeinde: string;
  /** Der Erlass, sein Stand und wo er liegt: so kann jeder nachlesen. */
  titel: string; stand: string; url: string;
  /** Wann gelesen (JJJJ-MM-TT). */
  gelesen: string;
  artikel: { grundmasse: string; familie?: string; areal?: string; gewerbe?: string };
  familieBedingung?: string;
  /**
   * Die Bedingung in Zahlen, soweit sie sich an einem Projekt messen lässt:
   * mehr als dieser Anteil der Wohnungen hat mindestens so viele Zimmer, und
   * diese machen mehr als diesen Anteil der Fläche aus.
   */
  familieRegel?: { zimmerAb: number; anteilWohnungen: number; anteilFlaeche: number };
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
}

const w = (az: number, vg: number, dg: number, ug: number, hoehe: number, familie: number, gewerbe: number): BzoZone =>
  ({ az, vollgeschosse: vg, dachgeschosse: dg, attika: 1, untergeschosse: ug, gebaeudehoehe: hoehe, familie, areal: 0.1, gewerbe });

/** Eine Zone, die mit Baumassenziffer rechnet und keine Vollgeschosse festlegt; arealMin 0: keine Arealüberbauung. */
const bmzZone = (bmz: number, hoehe: number, first: number, frei: number, arealMin: number): BzoZone =>
  ({ az: null, bmz, vollgeschosse: null, dachgeschosse: 0, attika: 0, untergeschosse: 0, gebaeudehoehe: hoehe, firsthoehe: first || null,
    freiflaeche: frei, familie: 0, areal: arealMin ? 0.1 : 0, gewerbe: 0, ...(arealMin ? { arealMin } : {}) });

export const BZO: Record<string, Bzo> = {
  'ZH:kloten': {
    kanton: 'ZH', gemeinde: 'Kloten',
    titel: 'Bau- und Zonenordnung der Stadt Kloten vom 15. Juni 2013', stand: '2. Februar 2019',
    url: 'https://oerebdocs.zh.ch/getDoc?docid=5484', gelesen: '2026-12-02',
    artikel: { grundmasse: 'Art. 19', familie: 'Art. 23', areal: 'Art. 39 bis 41', gewerbe: 'Art. 22' },
    familieBedingung: 'mehr als die Hälfte der Wohnungen hat mindestens 4 Zimmer, und diese Wohnungen machen über 40 % der Nutzfläche aus; unter sichernden Nebenbestimmungen',
    familieRegel: { zimmerAb: 4, anteilWohnungen: 0.5, anteilFlaeche: 0.4 },
    arealMin: 3000,
    gewerbeBedingung: 'ein bis zwei Drittel der Fläche für Wohnen und Arbeiten sind Gewerbe',
    hinweise: [
      'Gewerbe- und Familienbonus gibt es nicht zusammen (Art. 23 Abs. 2).',
      'Ob Familien- und Arealbonus zusammen gelten, sagt die Bauordnung nicht: mit der Baupolizei klären.',
      'Bei einer Arealüberbauung dürfen Vollgeschosszahl und Gebäudehöhe überschritten werden (Art. 42).',
      'Die Gebäudehöhe kann der Sicherheitszonenplan des Flughafens zusätzlich begrenzen (Art. 19, Fussnote 2).',
      'Wegen des Fluglärms kann der Zonenplan den Wohnanteil begrenzen (Art. 18 Abs. 4): im ÖREB-Auszug nachsehen.',
      'Ein Untergeschoss mit Wohnräumen muss mehrheitlich unter dem gewachsenen Boden liegen, sonst entfällt das Dachgeschoss (Art. 58).',
    ],
    // Art. 19, Tabelle «Grundmasse Wohnzonen»: Ausnützung, Vollgeschosse, anrechenbare Dachgeschosse,
    // anrechenbare Untergeschosse, Gebäudehöhe, Familienbonus, Gewerbebonus. Arealbonus überall 10 %, Attika überall 1.
    zonen: {
      L2: w(0.33, 2, 1, 1, 8.1, 0, 0),
      W2a: w(0.40, 2, 2, 1, 8.1, 0.1, 0),
      W2b: w(0.50, 2, 2, 1, 8.1, 0.1, 0),
      W2c: w(0.50, 2, 0, 1, 8.1, 0.1, 0),
      W3: w(0.65, 3, 2, 1, 11.4, 0.1, 0),
      W4: w(1.00, 4, 1, 1, 14.7, 0.1, 0),
      W5: w(1.20, 5, 1, 1, 18.0, 0.1, 0),
      WG2a: w(0.40, 2, 2, 1, 8.1, 0.1, 0.2),
      WG2b: w(0.50, 2, 2, 1, 8.1, 0.1, 0.2),
      WG3: w(0.65, 3, 2, 1, 11.4, 0.1, 0.2),
      WG4: w(1.00, 4, 1, 2, 14.7, 0.1, 0.1),
      WG5: w(1.20, 5, 1, 2, 18.0, 0.1, 0.1),
    },
    belege: [
      // Zusammenfassung der Studienaufträge, von Julian am 2. Dezember geschickt: vier Büros, Ausnützung 107 bis
      // 110 %, 20 bis 21 Wohnungen (10 bis 12 mit 4.5 Zimmern), Wohnfläche 1'894.6 bis 2'058.3 m² auf 739 + 833 m² Land.
      { zone: 'W4', von: 1.21, bis: 1.31, text: 'vier Studienaufträge für zwei Parzellen an der Dietlikerstrasse (1’572 m² Land, mit Familienbonus): 1’895 bis 2’058 m² Wohnfläche' },
    ],
  },
  // 15. Dezember, Julian zur Kehlhofstrasse 22 (WG2/45): «lies die BZO Maur ein und rechne neu». Gelesen im Dokument,
  // das der Zonenplan des Kantons für jede Maurer Bauzone nennt (7860): festgesetzt am 20. September 2022, genehmigt
  // am 26. September 2023. Kein Familienbonus; Arealüberbauung +10 % Ausnützung ab 4'000 m², nicht in Kern- und W1-Zonen.
  'ZH:maur': {
    kanton: 'ZH', gemeinde: 'Maur',
    titel: 'Bau- und Zonenordnung der Gemeinde Maur vom 20. September 2022', stand: '26. September 2023',
    url: 'https://oerebdocs.zh.ch/getDoc?docid=7860', gelesen: '2026-12-15',
    artikel: { grundmasse: 'Art. 13 und 15', areal: 'Art. 23 bis 27' },
    arealMin: 4000,
    hinweise: [
      'Grünflächenziffer mindestens 40 % in allen Wohnzonen (Art. 13, 15); die Baubehörde kann begründet weniger gestatten.',
      'Arealüberbauung: Ausnützung höchstens +10 %, externes Fachgutachten und Zustimmung einer Fachperson der Gemeinde (Art. 23, 25, 27).',
      'Bei Attikageschossen darf die Fassadenhöhe auf den fassadenbündigen Seiten um höchstens 3.30 m steigen, bei Schrägdach um das Mass von 45° Dachneigung, höchstens 5 m (Art. 13 und 15, je Abs. 1 und 2).',
      'In der Wohnzone W1 gilt ohne anrechenbares Untergeschoss eine Ausnützung von 30 % (Art. 34).',
      'Ohne Baulinien 6 m Abstand zur Strasse (Art. 28).',
    ],
    // Art. 13 (Wohnzonen) und 15 (Wohnzonen mit Gewerbeanteil): Ausnützung, Voll-, Dach- und Untergeschosse,
    // Fassadenhöhe (generelles Mass). Kein Familien- und kein Gewerbebonus.
    zonen: {
      'W1/25': { ...w(0.25, 1, 1, 1, 5.4, 0, 0), areal: 0 },
      'W2/35': w(0.35, 2, 1, 1, 7.5, 0, 0),
      'W2/45': w(0.45, 2, 2, 1, 7.5, 0, 0),
      'W3/60': w(0.60, 3, 2, 1, 10.5, 0, 0),
      'WG2/45': w(0.45, 2, 2, 1, 8.1, 0, 0),
      'WG3/60': w(0.60, 3, 2, 1, 11.4, 0, 0),
    },
  },
  // 10. Dezember, Julian zur Alten Winterthurerstrasse 5 (Parzelle 374, WG 3.0A): «warum nicht eingelesen die BZO?».
  // Gelesen im Dokument, das der Zonenplan des Kantons für jede Bülacher Zone nennt (6576): Änderungen bis
  // 8. Februar 2021. Bülach rechnet mit Baumassenziffer und legt keine Vollgeschosse fest; einen Familienbonus
  // kennt die Bauordnung nicht. Arealüberbauung (Ziffer 13): Baumassenziffer höchstens einen Zehntel mehr.
  'ZH:bülach': {
    kanton: 'ZH', gemeinde: 'Bülach',
    titel: 'Bau- und Zonenordnung der Stadt Bülach vom 8. Juli 1996', stand: '8. Februar 2021',
    url: 'https://oerebdocs.zh.ch/getDoc?docid=6576', gelesen: '2026-12-10',
    artikel: { grundmasse: 'Art. 4.1.1 und 5.1.1', areal: 'Art. 13.1 bis 13.3' },
    hinweise: [
      'Die Aufteilung auf Voll- und Dachgeschosse ist im Rahmen der Gebäude- und Firsthöhe frei (Art. 4.1.1 Abs. 2, 5.1.1 Abs. 2): die Bauordnung nennt keine Zahl der Vollgeschosse.',
      'Das Untergeschoss darf, wenn es mehrheitlich im gewachsenen Terrain liegt, bis zu einem Viertel des Vollgeschosses darüber Wohn- und Arbeitsräume haben (Art. 4.1.3, 5.1.3).',
      'In WG 2.2, WG 3.0A und WG 4.0 muss mindestens die Hälfte der Baumasse dem Wohnen dienen (Art. 5.1.2).',
      'Arealüberbauung: Baumassenziffer höchstens +10 %, Gebäudehöhe in W 3.0 und WG 3.0A bis 13.50 m, mindestens Minergie, Begutachtung durch die Kommission für Stadtgestaltung (Art. 13.2 bis 13.4).',
      'Attikageschosse müssen als Dachgeschosse erkennbar sein (Art. 12.11).',
      'Im Gebiet Cholplatz gelten für W 3.0 und WG 3.0A zusätzlich Sonderbauvorschriften (Fussnote zu Art. 4.1.1 und 5.1.1).',
      'Mehrwertausgleich bei Auf- und Umzonungen: 30 % des um CHF 100’000 gekürzten Mehrwerts (Art. 14.1).',
    ],
    // Art. 4.1.1 und 5.1.1: Baumassenziffer Hauptgebäude, Gebäudehöhe, Firsthöhe (in WG 4.0 Gesamthöhe), Freiflächenziffer.
    // Arealüberbauung nur in W 1.6, W 1.9, W 2.2 (ab 3 000 m²), W 3.0, WG 2.2 und WG 3.0A (ab 5 000 m²).
    zonen: {
      'W 1.3': bmzZone(1.3, 4.5, 5, 0.3, 0),
      'W 1.6': bmzZone(1.6, 7.5, 5, 0.3, 3000),
      'W 1.9': bmzZone(1.9, 7.5, 5, 0.3, 3000),
      'W 2.2': bmzZone(2.2, 7.5, 5, 0.3, 3000),
      'W 3.0': bmzZone(3.0, 10.5, 7, 0.25, 5000),
      'WG 2.2': bmzZone(2.2, 7.5, 5, 0.25, 5000),
      'WG 3.0A': bmzZone(3.0, 10.5, 7, 0.25, 5000),
      'WG 3.0B': bmzZone(3.0, 10.5, 7, 0.1, 0),
      'WG 4.0': { ...bmzZone(4.0, 13.5, 0, 0.1, 0), firsthoehe: null },
    },
  },
};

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
  if (z.bmz != null && plan.hoehe != null && Math.abs(plan.hoehe - z.gebaeudehoehe) > 0.001) a.push(`Höhe: Zonenplan ${plan.hoehe} m, Bauordnung ${z.gebaeudehoehe} m`);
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
 * maximal zulässigen Geschossfläche», Dezember 2021, Kapitel 6; gelesen am 10. Dezember 2026). Flachdach mit
 * Attika: Gebäudegrundfläche = Baumasse ÷ (Geschosshöhe × Vollgeschosse + 0.29 × Geschosshöhe), davon 85 %
 * ohne Aussenwand je Vollgeschoss, dazu das Attika mit 15 bis 65 % der Grundfläche (vor der Harmonisierung der
 * Baubegriffe). Geschosshöhe fürs Wohnen 2.70 bis 3.30 m (Abb. 37). Die Zahl der Vollgeschosse nennt die
 * Bauordnung nicht (Bülach); angenommen ist, was in die Gebäudehöhe passt.
 */
export function bmzNachKanton(baumasse: number, gebaeudehoehe: number): { von: number; bis: number; vollgeschosse: number } {
  const vg = Math.max(1, Math.floor(gebaeudehoehe / 3.3));
  const gf = (h: number, dach: number) => {
    const ggf = baumasse / (h * vg + 0.29 * h);
    return ggf * 0.85 * vg + ggf * dach;
  };
  return { von: gf(3.3, 0.15), bis: gf(2.7, 0.65), vollgeschosse: vg };
}
