/**
 * Zonen ohne Ziffer in der Stadt Zürich: Quartiererhaltungszonen (QI, QII, QIII) und Kernzonen.
 *
 * Diese Zonen nennen weder Ausnützungs- noch Baumassenziffer. Wie viel gebaut werden darf, folgt aus der Hülle:
 * Vollgeschosse, Gebäude- und Firsthöhe, Dachgeschosse, Bautiefe ab der Bauflucht und die geschlossene Bauweise.
 * Die Ausnützung ist darum ein Ergebnis, keine Grenze.
 *
 * Gelesen in der «Bauordnung Stadt Zürich 2016» (AS 700.100, bereinigter Text mit Änderungen bis 29. Mai 2024,
 * ÖREB-Dokument 6, «V45 Stand 15.04.2026»; Seitenzahl im Druck gleich PDF-Seite), Art. 24b bis 24q in der Fassung
 * des Gemeinderatsbeschlusses vom 30. November 2016, in Kraft seit 1. November 2018. Gegengeprüft Angabe für Angabe
 * am Beschluss selbst (ÖREB-Dokument 6808, Genehmigung Nr. 0432/17 vom 5. Juli 2017, PDF-Seiten 37 bis 41) und an
 * einer zweiten Textauslesung (S. 22 bis 30). Nur was so zweimal gelesen ist, steht hier; Art. 5 bis 14 und die
 * Kernzonen sind nur einmal gelesen und rechnen darum nicht (Kernzone: nur Befund).
 *
 * Dritte Prüfung, 19. Dezember 2026: 45 Angaben geprüft, Angabe für Angabe gegen den Wortlaut (bereinigter Text S. 11,
 * 13, 23 bis 31; PBG in der Fassung bis 28. Februar 2017, zhlex, Stand 1. 7. 15, S. 61 bis 62 und 65): Art. 8 Abs. 1;
 * Art. 11 Abs. 1 und 2; Art. 24b Abs. 1 und 2; Art. 24cbis Abs. 1 (zwei Masse); Art. 24d Abs. 2 und 3 (zwei); Art. 24e;
 * Art. 24g Abs. 2, 3, 4, 5 lit. a und b; Art. 24l Abs. 1, 2, 3, 4, 6; Art. 24o Abs. 2 (fünf Grundmasse für 5
 * Vollgeschosse und der Grenzabstand), Abs. 4 (zwei Sätze), Abs. 5 (a und b), Abs. 6; Art. 24p Abs. 1–2, Abs. 3 (fünf
 * Grundmasse), Abs. 4; Art. 27 Abs. 1; Stand des Textes; § 270 Abs. 1 und 2, § 286 Abs. 2, § 287 lit. b und c PBG.
 * Berichtigt: Art. 24l Abs. 6 gilt nur für bestehende Gebäude (Stichtag 1. Januar 1999); Art. 24g Abs. 5 lit. b
 * steht auf S. 26, nicht 25; die Kernzone reicht über Art. 33 hinaus. Neu gelesen: Art. 24o Abs. 4 erlaubt die
 * geschlossene Bauweise ohne Beschränkung auf den seitlichen Bereich (anders Art. 24g Abs. 3 «im seitlichen Bereich»
 * und Art. 24l Abs. 2 «im rückwärtigen Bereich ist sie nicht zulässig»).
 *
 * Mehrhöhe (§ 270 Abs. 2 PBG): die Stadt Zürich hat ihre Bauordnung nicht an die Änderung vom 14. September 2015
 * angepasst, darum gilt § 270 in der Fassung bis 28. Februar 2017 (Übergangsbestimmungen Abs. 2). Dort: «Alle andern
 * Gebäude dürfen, sofern nicht der Grenzbau vorgeschrieben oder erlaubt ist, die im Abstand von 3,5 m parallel zur
 * Grenze verlaufende Linie nicht überschreiten» (Abs. 1), und erst dieser Abstand «vergrössert [sich] ab 12 m über dem
 * gewachsenen Boden weiter hinten und rückwärtig um das Mass der Mehrhöhe» (Abs. 2). Wo der Grenzbau erlaubt ist,
 * gilt weder der Abstand noch die Mehrhöhe. In QIII ist er es innerhalb der Bautiefe auch rückwärtig, sofern der
 * Nachbar dort ein Hauptgebäude anbauen kann (§ 287 lit. c PBG): die Studie nimmt das nur an, wo auf der
 * Nachbarparzelle schon ein Gebäude an dieser Grenze steht.
 */
import type { Herkunft, Mass } from '@/lib/architekt/typen';

export const BZO_ZUERICH = {
  titel: 'Bauordnung Stadt Zürich 2016 (AS 700.100)',
  stand: 'bereinigter Text mit Änderungen bis 29. Mai 2024 (V45, Stand 15.04.2026)',
  url: 'https://oerebdocs.zh.ch/documents?docid=6',
  gelesen: '19. Dezember 2026, gegengeprüft am GRB vom 30. November 2016 (docid 6808, PDF S. 37–41)',
} as const;

/** Wie die Zone ohne Ziffer gebaut wird. Jedes Mass mit Artikel und Seite. */
export interface Bauweise {
  /** QI, QII, QIII; «K» für Kernzonen (dann rechnet die Studie nicht, `kernzone`). */
  typ: 'QI' | 'QII' | 'QIII';
  /** Buchstabe des Gebiets aus dem Kürzel («5a» → «a»), Art. 24b Abs. 1; null: keiner. */
  gebiet: string | null;
  /**
   * Geschlossene Bauweise: zum Nachbarn ohne Grenzabstand. `rueckwaertig`: auch an der rückwärtigen Grenze innerhalb der
   * Bautiefe (QIII: Art. 24o Abs. 4 beschränkt sie nicht auf den seitlichen Bereich, anders als Art. 24g Abs. 3 und
   * 24l Abs. 2), dort nur, wo der Nachbar an diese Grenze ein Hauptgebäude anbauen kann (§ 287 lit. c PBG).
   */
  geschlossen: { erlaubt: boolean; rueckwaertig: boolean; herkunft: Herkunft };
  /** Bautiefe ab der vorherrschenden Bauflucht oder einer weiter zurückliegenden Baulinie. */
  bautiefe: Mass | null;
  /** Auf die vorherrschende Bauflucht bauen: an der Strasse ohne Baulinie kein Strassenabstand. */
  aufFlucht: Herkunft;
  /** Grenzabstand, wo einer gilt (rückwärtig, und seitlich in offener Bauweise). */
  grenzabstand: Mass;
  /** Sätze, die die Studie nennen muss. */
  hinweise: string[];
}

const fund = (stelle: string): Herkunft => ({ art: 'amtlich', quelle: `BZO Stadt Zürich, ${stelle}`, url: BZO_ZUERICH.url });

/** Gemeinde Zürich? Der Kanton schreibt «Zürich». */
const istStadt = (gemeinde: string | null | undefined) => /^z(ü|ue)rich$/i.test((gemeinde ?? '').trim());

/** Die Quartiererhaltungszone eines Kürzels («QIII/5a», «QII/4», «QI/5b»); null: keine. */
export function quartierZone(kuerzel: string | null | undefined): { typ: Bauweise['typ']; geschosse: number | null; gebiet: string | null } | null {
  const m = /^Q(III|II|I)(?:\/(\d)([a-d])?)?$/.exec((kuerzel ?? '').replace(/\s+/g, ''));
  if (!m) return null;
  return { typ: `Q${m[1]}` as Bauweise['typ'], geschosse: m[2] ? Number(m[2]) : null, gebiet: m[3] ?? null };
}

/** Kernzone der Stadt Zürich (Kürzel «K…»): Hauptgebäude nur in Baubereichen, Ortsbild (Art. 25 ff., Zusatzvorschriften je Gebiet ab Art. 45). */
export function istKernzoneZuerich(kuerzel: string | null | undefined, gemeinde: string | null | undefined): boolean {
  return istStadt(gemeinde) && /^K(\b|\d|\/|$)/.test((kuerzel ?? '').trim());
}

export const KERNZONE_BEFUND = 'Kernzone: Ortsbild, Bewilligung offen. Hauptgebäude stehen nur in Baubereichen, innerhalb von Baubegrenzungslinien oder anstelle von Bauten mit Profilerhaltung oder Profilangleichung (BZO Stadt Zürich, Art. 27, S. 30–31); was gebaut werden darf, legt der Kernzonenplan fest, nicht eine Ziffer. Die Studie rechnet hier kein Volumen.';

/**
 * Die Bauweise einer Quartiererhaltungszone der Stadt Zürich; null ausserhalb der Stadt oder in einer anderen Zone.
 * Geschosse und Höhen nimmt die Studie vom Zonenplan des Kantons: sie stimmen mit Art. 24g Abs. 2, 24l Abs. 1 und
 * 24o Abs. 2 überein (für QIII/5a: 5 Vollgeschosse, 2 Dachgeschosse, 1 Untergeschoss, 18 m, First 5 m).
 */
export function bauweiseZuerich(kuerzel: string | null | undefined, gemeinde: string | null | undefined): Bauweise | null {
  if (!istStadt(gemeinde)) return null;
  const q = quartierZone(kuerzel);
  if (!q) return null;
  const gebiet = q.gebiet;
  const hinweise: string[] = [
    'Arealüberbauung ist in Quartiererhaltungszonen nicht zulässig, es gibt keinen Bonus (Art. 8 Abs. 1, S. 11).',
    'Mindestens die Hälfte der nicht überbauten Parzellenfläche ist zu begrünen, Flachdächer ohne Terrasse ebenfalls (Art. 11 Abs. 1 und 2, S. 13).',
    'Der Erdgeschossboden liegt nicht unter dem gewachsenen Boden in der Mitte der Strassenseite und höchstens 1 m über ihrem tiefsten Punkt (Art. 24cbis Abs. 1, S. 23).',
    'Dacheinschnitte und Dachaufbauten nur im 1. Dachgeschoss; im 2. Dachgeschoss nur Dachflächenfenster bis 1/8 der Bodenfläche (Art. 24d Abs. 2 und 3, S. 24).',
  ];
  if (q.typ === 'QIII') {
    // Art. 24o Abs. 5: Gebiet a 16 m, Gebiet b 12 m. Ohne Buchstabe nennt das Kürzel kein Gebiet: dann die kleinere Tiefe, als Annahme.
    const tiefe = gebiet === 'b' ? 12 : gebiet === 'a' ? 16 : 12;
    if (gebiet !== 'b') hinweise.push('Hofgebäude im Gebiet a: ohne besondere Bestimmungen, es gelten die Grundmasse der Randgebäude und die kantonalen Abstände (Art. 24p Abs. 1–2, S. 29); die Studie setzt nur das Randgebäude.');
    else hinweise.push('Hofgebäude im Gebiet b: 3 Vollgeschosse, kein Dachgeschoss, 11.5 m, First 3 m, Grenzabstand 3.5 m, Wohnanteil höchstens 66 % (Art. 24p Abs. 3–4, S. 30); nicht gesetzt.');
    hinweise.push('In den im Ergänzungsplan bezeichneten Bereichen darf nur zusammengebaut werden, wenn beide Gebäude gleichzeitig entstehen (Art. 24o Abs. 4, S. 29): welcher Ergänzungsplan die Parzelle deckt, ist nicht nachgesehen.');
    hinweise.push('Abweichungen von Geschosszahl, Gebäude- und Firsthöhe, hofseitiger Baubegrenzung und Vorsprüngen können bewilligt oder angeordnet werden (Art. 24e, S. 24).');
    return {
      typ: 'QIII', gebiet,
      geschlossen: { erlaubt: true, rueckwaertig: true, herkunft: fund('Art. 24o Abs. 4 (S. 29): geschlossene Bauweise zustimmungsfrei gestattet') },
      bautiefe: { wert: tiefe, herkunft: gebiet ? fund(`Art. 24o Abs. 5 (S. 29): Bautiefe im Gebiet ${gebiet} ${tiefe} m ab Bauflucht oder Baulinie`)
        : { art: 'annahme', quelle: 'Annahme: das Kürzel nennt kein Gebiet, darum die kleinere Bautiefe von 12 m nach Art. 24o Abs. 5 (S. 29)' } },
      aufFlucht: fund('Art. 24o Abs. 6 (S. 29): auf die vorherrschende Bauflucht bauen'),
      grenzabstand: { wert: 3.5, herkunft: fund('Art. 24o Abs. 2 (S. 29): Grenzabstand 3.5 m') },
      hinweise,
    };
  }
  if (q.typ === 'QII') {
    hinweise.push('Bei bestehenden Gebäuden (Stichtag 1. Januar 1999) darf ein bereits vorhandenes zweites Dachgeschoss ausgebaut werden (Art. 24l Abs. 6, S. 28).');
    return {
      typ: 'QII', gebiet,
      // Geschlossen nur bis zur Bautiefe von 16 m, rückwärtig nicht: die Studie baut ohnehin nicht tiefer.
      geschlossen: { erlaubt: true, rueckwaertig: false, herkunft: fund('Art. 24l Abs. 2 (S. 27): geschlossene Bauweise bis zu einer Bautiefe von 16 m, rückwärtig nicht') },
      bautiefe: { wert: 16, herkunft: fund('Art. 24l Abs. 3 (S. 28): Bautiefe 16 m ab Baulinie oder Strassenabstandslinie') },
      aufFlucht: fund('Art. 24l Abs. 4 (S. 28): Vorsprünge höchstens 1.5 m auf 1/3 der Fassadenlänge; Bauflucht als Annahme an der Strassengrenze'),
      grenzabstand: { wert: 3.5, herkunft: fund('Art. 24l Abs. 1 (S. 27): Grenzabstand 3.5 m') },
      hinweise,
    };
  }
  // QI: Gebiet a Bautiefe 20 m mit kantonalen Abständen; b, c, d bis zur Parallele in 12 m (Art. 24g Abs. 5).
  return {
    typ: 'QI', gebiet,
    geschlossen: { erlaubt: true, rueckwaertig: false, herkunft: fund('Art. 24g Abs. 3 (S. 25): geschlossene Bauweise seitlich zustimmungsfrei') },
    bautiefe: { wert: gebiet === 'a' ? 20 : 12, herkunft: gebiet === 'a' ? fund('Art. 24g Abs. 5 lit. a (S. 25): Gebiet a Bautiefe 20 m')
      : gebiet ? fund(`Art. 24g Abs. 5 lit. b (S. 26): Gebiet ${gebiet} bis zur Parallele in 12 m`) : { art: 'annahme', quelle: 'Annahme: das Kürzel nennt kein Gebiet, darum 12 m nach Art. 24g Abs. 5 lit. b (S. 26)' } },
    aufFlucht: fund('Art. 24g Abs. 4 (S. 25): auf die vorherrschende Bauflucht bauen'),
    grenzabstand: { wert: 3.5, herkunft: fund('Art. 24g Abs. 2 (S. 25): seitlicher Grenzabstand 3.5 m') },
    hinweise,
  };
}
