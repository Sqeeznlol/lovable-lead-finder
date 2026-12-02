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
  /** Ausnützungsziffer der Regelüberbauung (1 = 100 %). */
  az: number;
  vollgeschosse: number;
  /** Anrechenbare Dachgeschosse, Attikageschoss, anrechenbare Untergeschosse: wie viele die Zone erlaubt. */
  dachgeschosse: number; attika: number; untergeschosse: number;
  gebaeudehoehe: number;
  /** Boni auf die Grundziffer (0.1 = 10 %); 0: in dieser Zone keiner. */
  familie: number; areal: number; gewerbe: number;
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
  /** Ab dieser Arealfläche (m²) ist eine Arealüberbauung zulässig. */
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
};

/** Die eingelesene Bauordnung der Gemeinde; null, wenn sie nicht gelesen ist. */
export function bzoFuer(kanton: string | null | undefined, gemeinde: string | null | undefined): Bzo | null {
  if (!kanton || !gemeinde) return null;
  return BZO[`${kanton.trim().toUpperCase()}:${gemeinde.trim().toLowerCase()}`] ?? null;
}

/** Die Zone dieser Bauordnung, nach dem Kürzel des Zonenplans («W4»). */
export function bzoZone(b: Bzo | null, abkuerzung: string | null | undefined): BzoZone | null {
  const k = (abkuerzung ?? '').trim();
  return b && k ? b.zonen[k] ?? null : null;
}

/** Wo der Zonenplan des Kantons etwas anderes sagt als die Bauordnung: eine Zeile je Abweichung. */
export function bzoAbgleich(z: BzoZone, plan: Pick<ZonenRegeln, 'az' | 'vollgeschosse' | 'dachgeschosse' | 'untergeschosse'>): string[] {
  const p = (x: number) => `${Math.round(x * 100)} %`;
  const a: string[] = [];
  if (plan.az != null && Math.abs(plan.az - z.az) > 0.001) a.push(`Ausnützung: Zonenplan ${p(plan.az)}, Bauordnung ${p(z.az)}`);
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
export function bzoHoechstens(flaeche: number, z: BzoZone, bonus: number, hnfFaktor: number): { gf: number; hnf: number; geschosse: number; oben: number; unten: number } {
  const oben = z.attika > 0 || z.dachgeschosse > 0 ? 1 : 0, unten = z.untergeschosse > 0 ? 1 : 0;
  const geschosse = z.vollgeschosse + oben + unten;
  const gf = flaeche * z.az * (1 + bonus) / z.vollgeschosse * geschosse;
  return { gf, hnf: gf * hnfFaktor, geschosse, oben, unten };
}
