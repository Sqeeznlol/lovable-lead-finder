/**
 * Wie eine Jury eine Variante liest (docs/architekt-wissen-wohnbau.md, Jurykriterien): fünf Kriterien, je 0 bis
 * 100, mit einem Mindestwert. Empfohlen wird die ausgewogene Variante, nicht die mit der grössten Fläche allein
 * (Julian zu Lachen 151, 19. Dezember: «ist das optisch schön, die Häuser?»).
 *
 * Gemessen wird nur, was die Studie weiss: Richtung und Lage der Häuser, Grundstück, Sonne am 20. März, Gewässer,
 * Ziffer und Volumen. Kein Urteil über Architektur im Einzelnen; die Zahlen sind eine Annahme der Studie.
 */
import { flaecheMass, groesstesRechteck, groesstesStueck, ohne, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import { besonnung } from '@/lib/architekt/projekt/ort';
import type { Variante } from '@/lib/architekt/typen';

export type Kriterium = 'setzung' | 'freiraum' | 'wohnwert' | 'wirtschaftlichkeit' | 'kompaktheit';

export interface Bewertung {
  /** Je Kriterium 0 bis 100. */
  werte: Record<Kriterium, number>;
  /** Die Mindestwerte (Annahme der Studie). */
  mindest: Record<Kriterium, number>;
  /** Kriterien unter ihrem Mindestwert. */
  unter: Kriterium[];
  /** Ausgewogen: halb der schwächste Wert, halb das Mittel. */
  gesamt: number;
  /** Je Kriterium ein Satz mit Zahl. */
  saetze: Record<Kriterium, string>;
}

export const KRITERIUM_TITEL: Record<Kriterium, string> = {
  setzung: 'Städtebau und Setzung', freiraum: 'Freiraum', wohnwert: 'Wohnwert, Sonne und Aussicht',
  wirtschaftlichkeit: 'Wirtschaftlichkeit und Fläche', kompaktheit: 'Umwelt und Kompaktheit',
};

/** Annahme der Studie: darunter fällt eine Variante beim Kriterium durch. */
export const MINDEST: Record<Kriterium, number> = { setzung: 60, freiraum: 30, wohnwert: 40, wirtschaftlichkeit: 60, kompaktheit: 50 };

const de = (n: number, s = 0) => n.toLocaleString('de-CH', { maximumFractionDigits: s, minimumFractionDigits: s });
const parallel = (a: number, b: number) => Math.abs(Math.sin(2 * (a - b))) < 0.035;

export function bewerten(v: Variante): Bewertung {
  const ks = v.koerper;
  // ---- Setzung: parallel oder rechtwinklig zueinander, und gemeinsame Fluchten (Kante oder Achse auf 10 cm).
  let paare = 0, gleich = 0;
  for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) { paare++; if (parallel(ks[i].richtung, ks[j].richtung)) gleich++; }
  const spanne = (k: (typeof ks)[number], ax: number, ay: number) => {
    const w = k.geschosse.find(g => g.art === 'voll')?.umriss.map(p => p[0] * ax + p[1] * ay) ?? [k.mitte[0] * ax + k.mitte[1] * ay];
    return [Math.min(...w), Math.max(...w)];
  };
  const inFlucht = ks.filter((k, i) => ks.some((g, j) => {
    if (i === j || !parallel(k.richtung, g.richtung)) return false;
    for (const r of [k.richtung, k.richtung + Math.PI / 2]) {
      const [a0, a1] = spanne(k, Math.cos(r), Math.sin(r)), [b0, b1] = spanne(g, Math.cos(r), Math.sin(r));
      if (Math.abs(a0 - b0) < 0.1 || Math.abs(a1 - b1) < 0.1 || Math.abs(a0 + a1 - b0 - b1) < 0.2) return true;
    }
    return false;
  })).length;
  const setzung = ks.length < 2 ? 100 : Math.round(60 * (gleich / paare) + 40 * (inFlucht / ks.length));

  // ---- Freiraum: das grösste zusammenhängende Rechteck ohne Haus auf dem Grundstück, gemessen am Grundstück
  // (ab 15 % voll). Reststreifen zwischen verstreuten Häusern zählen nicht.
  const fuss: Flaeche = ks.map(k => [k.geschosse.find(g => g.art === 'voll')?.umriss ?? []]).filter(x => x[0].length);
  const frei = ohne(v.baufeld.grundstueck, ...fuss.map(f => [f]));
  const r0 = ks[0]?.richtung ?? 0;
  const stueck = groesstesStueck(frei);
  const park = stueck ? groesstesRechteck([stueck], r0, 400, 400, 6, 0.5) : null;
  const parkM2 = park ? park.laenge * park.tiefe : 0;
  const G = flaecheMass(v.baufeld.grundstueck) || v.grundstueckM2;
  const freiraum = Math.round(Math.min(100, (parkM2 / G / 0.15) * 100));

  // ---- Wohnwert: Sonne auf der Hauptwohnseite am 20. März, mit dem Schatten der Nachbarn und der anderen Häuser
  // nicht gerechnet (die Studie kennt dort nur Nachbarhäuser); dazu, wo ein Gewässer nahe ist, der Blick dorthin.
  const sonne = v.ort ? ks.map(k => {
    const vorn = k.vorn ?? 0;
    const p: Punkt = [k.mitte[0] + Math.cos(vorn) * k.tiefe / 2, k.mitte[1] + Math.sin(vorn) * k.tiefe / 2];
    return besonnung(p, vorn, v.ort!.sonne.maerz, v.ort!.nachbarhaeuser).anteil;
  }) : [];
  const sonneMittel = sonne.length ? sonne.reduce((s, x) => s + x, 0) / sonne.length : 0.5;
  const wasser = (v.ort?.wasser ?? []).flatMap(f => f.flatMap(x => x[0]));
  const blick = wasser.length ? ks.filter(k => {
    const q = wasser.reduce((b, p) => (Math.hypot(p[0] - k.mitte[0], p[1] - k.mitte[1]) < Math.hypot(b[0] - k.mitte[0], b[1] - k.mitte[1]) ? p : b));
    const w = Math.atan2(q[1] - k.mitte[1], q[0] - k.mitte[0]);
    // Blick hat ein Haus, dessen Hauptwohnseite oder eine Schmalseite (Terrasse) zum Wasser schaut.
    return Math.cos((k.vorn ?? 0) - w) > 0.3 || Math.abs(Math.cos(k.richtung - w)) > 0.7;
  }).length / Math.max(1, ks.length) : null;
  const wohnwert = Math.round(Math.min(100, (blick == null ? sonneMittel / 0.6 : 0.7 * sonneMittel / 0.6 + 0.3 * blick) * 100));

  // ---- Wirtschaftlichkeit: was von der Ziffer gebaut ist.
  const wirtschaftlichkeit = Math.round(Math.min(100, (v.ziffer.erreicht / Math.max(1, v.ziffer.zulaessig)) * 100));

  // ---- Kompaktheit: Volumen je Hüllfläche (Dach, Boden, Fassaden); 3 m³/m² gilt als voll (grosser Block).
  let V = 0, A = 0;
  for (const k of ks) for (const g of k.geschosse) {
    if (g.art === 'unter') continue;
    const [p0, p1, p2] = g.umriss;
    const l = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), t = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), h = g.bis - g.von;
    V += l * t * h; A += 2 * (l + t) * h;
  }
  for (const k of ks) { const g = k.geschosse.find(x => x.art === 'voll'); if (g) A += 2 * flaecheMass([[g.umriss]]); }
  const kompaktheit = Math.round(Math.min(100, (A ? V / A / 3 : 0) * 100));

  const werte: Record<Kriterium, number> = { setzung, freiraum, wohnwert, wirtschaftlichkeit, kompaktheit };
  const unter = (Object.keys(werte) as Kriterium[]).filter(k => werte[k] < MINDEST[k]);
  const xs = Object.values(werte);
  const gesamt = Math.round(0.5 * Math.min(...xs) + 0.5 * (xs.reduce((s, x) => s + x, 0) / xs.length));
  const saetze: Record<Kriterium, string> = {
    setzung: ks.length < 2 ? 'Ein Haus.' : `${gleich} von ${paare} Paaren parallel oder rechtwinklig, ${inFlucht} von ${ks.length} Häusern in einer gemeinsamen Flucht.`,
    freiraum: `Grösster Freiraum am Stück ${de(parkM2)} m², ${de((parkM2 / G) * 100)} % des Grundstücks.`,
    wohnwert: `Sonne auf den Hauptwohnseiten am 20. März im Mittel ${de(sonneMittel * 100)} %${blick == null ? '' : `; ${de(blick * 100)} % der Häuser schauen zum Wasser`}.`,
    wirtschaftlichkeit: `${de(v.ziffer.erreicht)} von ${de(v.ziffer.zulaessig)} ${v.ziffer.art === 'AZ' ? 'm²' : 'm³'} der Ziffer gebaut.`,
    kompaktheit: `${de(A ? V / A : 0, 2)} m³ Volumen je m² Hülle.`,
  };
  return { werte, mindest: MINDEST, unter, gesamt, saetze };
}

/**
 * Die Empfehlung unter den rechenbaren Varianten ohne Vorbehalt: die erste (realistische), ausser sie fällt bei einem
 * Kriterium durch und eine andere (nicht «maximal») hält alle und ist ausgewogener, oder eine andere ist ausgewogener
 * um mindestens 10 Punkte.
 */
export function ausgewogenste(vs: Variante[]): Variante | null {
  const erste = vs[0];
  if (!erste) return null;
  let best = erste;
  for (const v of vs.slice(1)) {
    const b = v.bewertung, a = best.bewertung;
    // «Maximal» ist die obere Grenze mit Vorbehalten (tiefe Häuser, Untergeschoss mit Wohnräumen), kein Entwurf.
    if (!b || !a || b.unter.length || v.art === 'maximal') continue;
    if ((a.unter.length && !b.unter.length && b.gesamt > a.gesamt) || b.gesamt >= a.gesamt + 10) best = v;
  }
  return best;
}
