/**
 * Variante «eingepasst» und Weiterbauen am Bestand (docs/aui-learnings.md, Lücke 10; Regeln 21 bis 25).
 *
 * Rechnet nichts neu, sondern liest Volumenstudie und Gebäuderegister:
 *  - eingepasst: je Haus das oberste Vollgeschoss weg (Regel 24, Wettbewerb 1 S. 22, 38); Verlust an Fläche aus den
 *    gezeichneten Geschossen, Reserve zur Höhe aus deren Höhe (Regel 25, Wettbewerb 2 S. 66, 84).
 *  - stille Reserve: was die Ziffer über dem Erreichten noch zulässt (Regel 23, Erläuterungsbericht S. 12, 15).
 *  - Bestand: nur wo das Register Gebäude mit Grundfläche und Geschossen führt; Weiterbauen (Aufstockung um ein Geschoss
 *    bis zur Ziffer) gegen Ersatzneubau (Regel 21, Umbau Areal 1 S. 9). Julians CALC-Formel bleibt unberührt.
 */
import type { Variante } from '@/lib/architekt/typen';
import type { Gebaeude } from '@/lib/machbarkeit';

export interface Eingepasst {
  vollgeschosse: number;
  /** Fläche innen, die das oberste Vollgeschoss trägt (so vergleichbar bei AZ, BMZ und Grundflächenziffer). */
  verlust: number;
  /** Anteil an der Fläche innen der Volumenstudie. */
  anteil: number;
  /** Geschossfläche ohne das Geschoss (SIA 416, mit Aussenwand). */
  gf: number;
  /** HNF ohne das Geschoss (anteilig, Annahme). */
  hnf: number;
  /** Höhe unter der Maximalkote, m: die Höhe des weggelassenen Geschosses. */
  reserveHoehe: number;
  satz: string;
  quelle: string;
}

export interface BestandVergleich {
  gebaeude: number;
  /** Geschossfläche des Bestands, Grundfläche × Geschosse laut Register. */
  gf: number;
  geschosse: number;
  baujahr: number | null;
  wohnungen: number | null;
  /** Aufstockung um ein Geschoss des grössten Hauses, begrenzt durch die Restausnützung. */
  aufstockung: number;
  /** Weiterbauen zusammen, gegen Ersatzneubau (GF der Volumenstudie). */
  weiterbauenGf: number;
  neubauGf: number;
  weg: 'weiterbauen' | 'ersatzneubau';
  grund: string;
  quelle: string;
}

export interface Weiterbauen {
  eingepasst: Eingepasst | null;
  /** Restausnützung in der Einheit der Ziffer, mit Satz «Aufstockung um … vorbereitbar»; null, wenn ausgeschöpft. */
  reserve: { wert: number; einheit: 'm²' | 'm³'; satz: string } | null;
  bestand: BestandVergleich | null;
  /** Warum kein Bestand verglichen wird. */
  ohneBestand: string | null;
}

/** Bestand jünger als 30 Jahre: Weiterbauen zuerst prüfen (Regel 21, Umbau Areal 1 S. 9). */
export const BESTAND_JUNG = 30;
/** Annahme: Weiterbauen lohnt, wenn es mindestens 80 % der Fläche des Ersatzneubaus bringt. */
export const WEITERBAUEN_ANTEIL = 0.8;

const de = (n: number, s = 0) => n.toLocaleString('de-CH', { maximumFractionDigits: s, minimumFractionDigits: s });

export function eingepasst(v: Variante): Eingepasst | null {
  let verlust = 0, gf = 0, hoehe = 0, voll = 0;
  for (const k of v.koerper) {
    const vg = k.geschosse.filter(g => g.art === 'voll').sort((a, b) => a.von - b.von);
    voll = Math.max(voll, vg.length);
    // Ein Haus mit einem Vollgeschoss bleibt: ohne Vollgeschoss gäbe es kein Haus.
    if (vg.length < 2) continue;
    const oben = vg[vg.length - 1];
    verlust += oben.innen;
    gf += oben.gf;
    hoehe = Math.max(hoehe, oben.bis - oben.von);
  }
  if (verlust <= 0) return null;
  const anteil = v.innen > 0 ? verlust / v.innen : 0;
  const hnf = v.hnf * (1 - anteil);
  return {
    vollgeschosse: voll - 1, verlust, anteil, gf: v.gf - gf, hnf, reserveHoehe: hoehe,
    satz: `Ein Vollgeschoss weniger (${voll - 1} statt ${voll}): ${de(verlust)} m² Fläche innen weniger (${de(anteil * 100)} %), dafür ${de(hoehe, 1)} m unter der zulässigen Höhe.`,
    quelle: 'berechnet · oberstes Vollgeschoss je Haus der Volumenstudie; HNF anteilig nach Fläche innen (Annahme); eingepasste Variante als Qualität nach Wettbewerb 1 S. 22, 38',
  };
}

/** Ein Geschoss braucht mindestens so viel Höhe, Meter von Boden zu Boden (wie die Volumenstudie, volumen.ts). */
const GESCHOSS_MIN = 2.7;
/** Warum auf dieses Haus kein Geschoss mehr passt; null, wenn eines Platz hätte. `darf`: Vollgeschosse nach Bauordnung, `luft`: Höhe, die bis zur zulässigen bleibt. */
export function keinGeschossMehr(v: Variante, darf: number | null, luft: number | null): string | null {
  const gebaut = Math.min(...v.koerper.map(k => k.geschosse.filter(g => g.art === 'voll').length));
  if (darf != null && gebaut >= darf) return darf === 1 ? 'das eine zulässige Vollgeschoss ist gebaut' : `alle ${darf} zulässigen Vollgeschosse sind gebaut`;
  return luft != null && luft < GESCHOSS_MIN ? `bis zur zulässigen Höhe bleiben ${de(Math.max(0, luft), 2)} m` : null;
}

function reserveVon(v: Variante, voll: string | null): Weiterbauen['reserve'] {
  const rest = v.ziffer.zulaessig - v.ziffer.erreicht;
  if (!(rest > 1)) return null;
  const einheit = v.ziffer.art === 'AZ' ? 'm²' : 'm³';
  // Die Grundflächenziffer misst die überbaute Fläche: ihr Rest ist ein Anbau, keine Aufstockung.
  if (v.ziffer.grundflaeche) return { wert: rest, einheit, satz: `Restfläche der Ziffer ${de(rest)} m²: Anbau möglich, keine Aufstockung (die Ziffer misst die überbaute Fläche).` };
  // Wo alle Geschosse gebraucht sind, gibt es nichts aufzustocken (elfte Abnahme: «Aufstockung um 524 m²» über vier von vier Vollgeschossen).
  if (voll) return { wert: rest, einheit, satz: `Restausnützung ${de(rest)} ${einheit}: keine Aufstockung, ${voll}; mehr Fläche ginge nur neben dem Haus.` };
  return { wert: rest, einheit, satz: `Restausnützung ${de(rest)} ${einheit}: Aufstockung um ${de(rest)} ${einheit} im Tragwerk vorbereitbar, wenn die Höhe sie zulässt (prüfen).` };
}

export function weiterbauen(a: { variante: Variante | null; gebaeude: Gebaeude[]; jahr: number; geschosshoehe: number; /** Vollgeschosse nach Bauordnung. */ darf?: number | null; /** Höhe, die am gezeichneten Haus bis zur zulässigen bleibt, Meter. */ luft?: number | null }): Weiterbauen {
  const v = a.variante;
  if (!v) return { eingepasst: null, reserve: null, bestand: null, ohneBestand: 'Ohne Variante kein Vergleich.' };
  const mit = a.gebaeude.filter(g => (g.grundflaeche ?? 0) > 0 && (g.geschosse ?? 0) > 0);
  const basis = { eingepasst: eingepasst(v), reserve: reserveVon(v, keinGeschossMehr(v, a.darf ?? null, a.luft ?? null)) };
  if (!mit.length) return { ...basis, bestand: null, ohneBestand: a.gebaeude.length ? 'Das Register führt die Gebäude ohne Grundfläche oder Geschosse: kein Vergleich mit dem Bestand.' : 'Kein Bestand im Gebäuderegister geladen: kein Vergleich Weiterbauen gegen Ersatzneubau.' };
  const gf = mit.reduce((s, g) => s + g.grundflaeche! * g.geschosse!, 0);
  const haupt = [...mit].sort((x, y) => y.grundflaeche! - x.grundflaeche!)[0];
  // Bestand an der Ziffer: GF mit Aussenwand als anrechenbar (eher zu viel, die Reserve also eher zu klein), bei BMZ × Geschosshöhe.
  const bestandZiffer = v.ziffer.art === 'AZ' ? gf : gf * a.geschosshoehe;
  const rest = Math.max(0, v.ziffer.zulaessig - bestandZiffer);
  const restGf = v.ziffer.art === 'AZ' ? rest : rest / a.geschosshoehe;
  const hoeher = haupt.geschosse! < v.vollgeschosse;
  const aufstockung = hoeher ? Math.min(haupt.grundflaeche!, restGf) : 0;
  const baujahre = mit.map(g => g.baujahr).filter((j): j is number => j != null);
  const baujahr = baujahre.length ? Math.min(...baujahre) : null;
  const wohnungen = mit.reduce((s, g) => s + (g.wohnungen ?? 0), 0) || null;
  const weiterbauenGf = gf + aufstockung;
  const neubauGf = v.gf;
  const jung = baujahr != null && a.jahr - baujahr <= BESTAND_JUNG;
  const reicht = weiterbauenGf >= WEITERBAUEN_ANTEIL * neubauGf;
  const weg = jung && reicht ? 'weiterbauen' : 'ersatzneubau';
  const anteil = neubauGf > 0 ? weiterbauenGf / neubauGf : 0;
  const alter = baujahr == null ? 'Baujahr unbekannt' : `Baujahr ${baujahr}, ${a.jahr - baujahr} Jahre`;
  const auf = aufstockung > 0 ? `mit Aufstockung um ${de(aufstockung)} m²` : hoeher ? 'ohne Aufstockung (Ziffer ausgeschöpft)' : `ohne Aufstockung (schon ${haupt.geschosse} Geschosse)`;
  const grund = weg === 'weiterbauen'
    ? `${alter}: Weiterbauen ${auf} bringt ${de(anteil * 100)} % der Fläche des Ersatzneubaus; Tragwerk, Raumhöhe und Nutzlast vor dem Abbruch prüfen.`
    : `${alter}; Weiterbauen ${auf} bringt ${de(anteil * 100)} % der Fläche des Ersatzneubaus${jung ? '' : `, der Bestand ist älter als ${BESTAND_JUNG} Jahre`}: Ersatzneubau.`;
  return {
    ...basis, ohneBestand: null,
    bestand: {
      gebaeude: mit.length, gf, geschosse: haupt.geschosse!, baujahr, wohnungen, aufstockung, weiterbauenGf, neubauGf, weg, grund,
      quelle: `Gebäuderegister (Grundfläche × Geschosse, als anrechenbar gezählt); Aufstockung ein Geschoss des grössten Hauses bis zur Ziffer; Weiterbauen ab ${de(WEITERBAUEN_ANTEIL * 100)} % der Fläche (Annahme) und Bestand bis ${BESTAND_JUNG} Jahre (Umbau Areal 1 S. 9)`,
    },
  };
}
