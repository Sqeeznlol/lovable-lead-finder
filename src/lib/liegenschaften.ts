/**
 * Was ganze Liegenschaften in der Stadt Zürich kosten, je m² Grundstück
 * (Statistik Stadt Zürich, LIMA, od5141; public/liegenschaften-zh.json,
 * geschrieben von tools/liegenschaften_zh.py im Ablauf «Preise»).
 *
 * Julian, 15. Dezember, zur Langstrasse 191: «viel zu tief, müsste so
 * zwischen 9 und 13 Mio. sein». CALC rechnete das Haus über Fläche und
 * Miete: 446 m² zu 12'000, 4.82 Mio. nach Abschlag. Was ganze Häuser in
 * der Stadt kosten, sagt die Stadt selbst, je m² Grundstück: in der
 * Quartiererhaltungszone im Quartier Gewerbeschule 2023 bis 2025 CHF
 * 50'086, 33'221 und 39'015; auf 237 m² sind das mit dem mittleren Wert
 * 9.25 Mio. Geprüft an Tims Urteilen vom November: Mutschellenstrasse 49
 * (Kreis 2, W5) 5.22 Mio. gegen Tims 5.4 Mio.; Schöneggstrasse 18 (102 m²)
 * 3.06 Mio., unter dem Flächenwert, den Tim bestätigt hat, zählt also nicht.
 */

export type Jahreswert = [preis: number, zahl: string | null];
export interface LiegenschaftenZh {
  stand: number;
  quelle: string;
  /** Gebiet («Gewerbeschule», «Kreis 5», «Ganze Stadt») → Spalte der Zone → Jahr → [Preis, Zahl der Verkäufe]. */
  gebiete: Record<string, Record<string, Record<string, Jahreswert>>>;
}

export interface Liegenschaftspreis {
  /** CHF je m² Grundstück: der mittlere der Jahreswerte. */
  jeM2: number;
  gebiet: string;
  zone: string;
  jahre: { jahr: number; preis: number; zahl: string | null }[];
  /** Ein Satz mit Herkunft, für die Seite und die Risiken. */
  text: string;
}

const ZONE_NAME: Record<string, string> = {
  QU: 'Quartiererhaltungszone', KE: 'Kernzone', ZE: 'Zentrumszone', W2: 'Wohnzone W2', W23: 'Wohnzone W3', W34: 'Wohnzone W4', W45: 'Wohnzone W5', W56: 'Wohnzone W6',
};

/**
 * Die Spalte der Statistik zu einer Zone der Stadt Zürich (Kürzel wie im Zonenplan: «QI/4c», «W5», «K», «Z5»). Seit
 * der BZO 2016 stehen W3 bis W6 in den Spalten W23 bis W56 (laut Bemerkungen des Datensatzes). Industrie-, Freihalte-
 * und Zonen für öffentliche Bauten führt die Statistik nicht.
 */
export function zoneSpalte(abkuerzung: string | null | undefined): string | null {
  const a = (abkuerzung ?? '').trim().toUpperCase();
  if (/^Q/.test(a)) return 'QU';
  if (/^K/.test(a)) return 'KE';
  if (/^Z/.test(a)) return 'ZE';
  const w = /^W\s?(\d)/.exec(a);
  return w ? ({ 2: 'W2', 3: 'W23', 4: 'W34', 5: 'W45', 6: 'W56' } as Record<string, string>)[w[1]] ?? null : null;
}

/** Wie viele Verkäufe die Stadt nennt; bei «1–3» (wenige, damit keiner erkennbar ist) die Mitte. */
export function verkaeufe(zahl: string | null | undefined): number {
  const n = (zahl ?? '').match(/\d+/g)?.map(Number) ?? [];
  return n.length ? n.reduce((s, x) => s + x, 0) / n.length : 0;
}

const median = (w: number[]) => { const s = [...w].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const de = (n: number) => Math.round(n).toLocaleString('de-CH');

/** Ab so vielen Verkäufen in drei Jahren gilt das Gebiet; sonst der Kreis, dann die ganze Stadt. */
export const MINDEST_VERKAEUFE = 5;

/**
 * Der Preis je m² Grundstück für ganze Liegenschaften: im Quartier, sonst im Kreis, sonst in der ganzen Stadt, je
 * nachdem, wo in den letzten drei Jahren genug Häuser dieser Zone verkauft wurden. Der Wert ist der mittlere der drei
 * Jahresmediane: ein einzelnes Jahr mit wenigen Verkäufen schwankt stark (Gewerbeschule 33'221 bis 50'086).
 */
export function liegenschaftPreis(d: LiegenschaftenZh | null | undefined, quartier: { qname: string; knr: number } | null | undefined, zoneAbkuerzung: string | null | undefined): Liegenschaftspreis | null {
  const spalte = zoneSpalte(zoneAbkuerzung);
  if (!d || !spalte) return null;
  const kette = [quartier?.qname, quartier ? `Kreis ${quartier.knr}` : null, 'Ganze Stadt'].filter((x): x is string => !!x);
  const jahre = [d.stand - 2, d.stand - 1, d.stand];
  const zuWenig: string[] = [];
  for (const gebiet of kette) {
    const reihe = d.gebiete[gebiet]?.[spalte] ?? {};
    const werte = jahre.filter(j => reihe[j]).map(j => ({ jahr: j, preis: reihe[j][0], zahl: reihe[j][1] }));
    if (werte.reduce((s, w) => s + verkaeufe(w.zahl), 0) < MINDEST_VERKAEUFE && gebiet !== 'Ganze Stadt') { zuWenig.push(gebiet); continue; }
    if (!werte.length) return null;
    const jeM2 = median(werte.map(w => w.preis));
    const wo = gebiet === 'Ganze Stadt' ? 'in der ganzen Stadt' : gebiet.startsWith('Kreis') ? `im ${gebiet}` : `im Quartier ${gebiet}`;
    const text = `Ganze Liegenschaften in der ${ZONE_NAME[spalte]} ${wo}, Median je m² Grundstück: `
      + werte.map(w => `${w.jahr} CHF ${de(w.preis)} (${w.zahl ?? '?'} Verkäufe)`).join(', ')
      + `; gerechnet mit dem mittleren Wert CHF ${de(jeM2)} (Statistik Stadt Zürich)`
      + (zuWenig.length ? `. ${zuWenig.join(' und ')}: zu wenige Verkäufe für einen eigenen Wert` : '');
    return { jeM2, gebiet, zone: spalte, jahre: werte, text };
  }
  return null;
}

/** Für das Umfeld der Rechnung (Umfeld.liegenschaft): nur, was sie braucht. */
export function liegenschaftUmfeld(d: LiegenschaftenZh | null | undefined, quartier: { qname: string; knr: number } | null | undefined, zone: string | null | undefined) {
  const p = liegenschaftPreis(d, quartier, zone);
  return p ? { jeM2: p.jeM2, zone: p.zone, text: p.text } : null;
}

let geladen: Promise<LiegenschaftenZh | null> | null = null;
export function liegenschaftenLaden(): Promise<LiegenschaftenZh | null> {
  geladen ??= fetch('/liegenschaften-zh.json').then(r => (r.ok ? r.json() as Promise<LiegenschaftenZh> : null)).catch(() => { geladen = null; return null; });
  return geladen;
}
