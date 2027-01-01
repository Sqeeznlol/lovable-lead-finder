/**
 * Wie eine Jury eine Variante liest (docs/architekt-wissen-wohnbau.md, Jurykriterien): fünf Kriterien, je 0 bis
 * 100, mit einem Mindestwert. Empfohlen wird die ausgewogene Variante, nicht die mit der grössten Fläche allein
 * (Julian zu Lachen 151, 19. Dezember: «ist das optisch schön, die Häuser?»).
 *
 * Gemessen wird nur, was die Studie weiss: Richtung und Lage der Häuser, Grundstück, Sonne am 20. März, Gewässer,
 * Ziffer und Volumen. Kein Urteil über Architektur im Einzelnen; die Zahlen sind eine Annahme der Studie.
 */
import { abstandPunktStrecke, flaecheMass, groesstesRechteck, ohne, ringUmfang, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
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
/** Ein Park ist mindestens so breit (Annahme der Studie, Jury zu c50fbe6). */
export const PARK_BREITE = 15;
/** Bis zu dieser Haustiefe gehen die Wohnungen durch (Annahme; durchgesteckter Wohnbereich: docs/architekt-wissen.md, Lärmoptimierter Grundriss). */
export const DURCHGESTECKT = 14;
/** Der Park soll mindestens diesen Teil des Baufelds haben (Annahme, Jury zu c50fbe6: «zum Beispiel 25 %»). */
export const PARK_ANTEIL = 0.25;

/** Das grösste Rechteck ohne Haus auf dem Grundstück, mindestens PARK_BREITE breit, in m²; parallel oder rechtwinklig zur Anlage. */
export function parkAmStueck(grundstueck: Flaeche, ringe: Punkt[][], richtung: number, breite = PARK_BREITE): number {
  const frei = ohne(grundstueck, ...ringe.filter(r => r.length).map(r => [[r]] as Flaeche));
  let m2 = 0;
  for (const f of frei) for (const r of [richtung, richtung + Math.PI / 2]) {
    const p = groesstesRechteck([f], r, 400, 400, breite, 0.5);
    if (p && p.tiefe >= breite - 1e-9 && p.laenge >= breite - 1e-9) m2 = Math.max(m2, p.laenge * p.tiefe);
  }
  return m2;
}

export const MINDEST: Record<Kriterium, number> = { setzung: 60, freiraum: 63, wohnwert: 40, wirtschaftlichkeit: 60, kompaktheit: 50 };

const de = (n: number, s = 0) => n.toLocaleString('de-CH', { maximumFractionDigits: s, minimumFractionDigits: s });
const parallel = (a: number, b: number) => Math.abs(Math.sin(2 * (a - b))) < 0.035;

/** Wie viele Gebäude es sind: zusammengebaute Teile sind eines. Ein Teil steht am anderen, wenn eine seiner Ecken auf dessen Wand liegt (bis 6 cm). */
export function gebaeudeZahl(ks: Pick<Variante['koerper'][number], 'geschosse'>[]): number {
  const ring = (k: (typeof ks)[number]) => k.geschosse.find(g => g.art === 'voll')?.umriss ?? [], am = (p: Punkt, r: Punkt[]) => r.some((a, i) => abstandPunktStrecke(p, a, r[(i + 1) % r.length]) < 0.06);
  const zu = ks.map((_, i) => i);
  for (let i = 0; i < ks.length; i++) for (let j = 0; j < ks.length; j++) if (zu[i] !== zu[j] && ring(ks[i]).some(p => am(p, ring(ks[j])))) { const von = zu[j]; zu.forEach((x, q) => { if (x === von) zu[q] = zu[i]; }); }
  return new Set(zu).size;
}

/**
 * `alsGebaeude`: zusammengebaute Teile zählen als ein Gebäude mit Garten, nicht als Siedlung mit einem 15 m breiten Park. So für Häuser mit einer
 * Form (formen.ts). Das heutige Doppelhaus bleibt eine Anlage, bis Julian es anders entscheidet.
 */
export function bewerten(v: Variante, { alsGebaeude = false }: { alsGebaeude?: boolean } = {}): Bewertung {
  const ks = v.koerper, zahl = alsGebaeude ? gebaeudeZahl(ks) : ks.length;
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
  const setzung = zahl < 2 ? 100 : Math.round(60 * (gleich / paare) + 40 * (inFlucht / ks.length));

  // ---- Freiraum: ein Park am Stück, kein Reststreifen (Jury zu c50fbe6, Befund 1): das grösste Rechteck ohne Haus auf
  // dem Grundstück, mindestens 15 m breit, gemessen am Baufeld. Voll bei 40 % des Baufelds; der Mindestwert verlangt
  // 25 % (Annahme der Studie, docs/smart-architekt.md).
  // Ein einzelnes Haus hat keinen Park, sondern einen Garten: dort zählt ein Stück ab 6 m Breite, voll bei 15 % des
  // Grundstücks (so bis c50fbe6).
  const anlage = zahl > 1;
  const parkM2 = parkAmStueck(v.baufeld.grundstueck, ks.map(k => k.geschosse.find(g => g.art === 'voll')?.umriss ?? []), ks[0]?.richtung ?? 0, anlage ? PARK_BREITE : 6);
  const G = flaecheMass(v.baufeld.grundstueck) || v.grundstueckM2;
  const B = v.baufeld.m2 || G;
  const freiraum = Math.round(Math.min(100, (anlage ? parkM2 / B / 0.4 : parkM2 / G / 0.15) * 100));

  // ---- Wohnwert: Sonne auf der Hauptwohnseite am 20. März, mit dem Schatten der Nachbarn und der anderen Häuser
  // nicht gerechnet (die Studie kennt dort nur Nachbarhäuser); dazu, wo ein Gewässer nahe ist, der Blick dorthin.
  // Ein Haus bis 14 m Tiefe hat durchgesteckte Wohnungen (Wohnen von Fassade zu Fassade): es zählt die sonnigere der
  // beiden Längsseiten. So hat am See eine Wohnung den Blick nach Norden und die Sonne von Süden (Jury, Befund 5).
  const sonneAn = (k: (typeof ks)[number], w: number) => {
    const p: Punkt = [k.mitte[0] + Math.cos(w) * k.tiefe / 2, k.mitte[1] + Math.sin(w) * k.tiefe / 2];
    return besonnung(p, w, v.ort!.sonne.maerz, v.ort!.nachbarhaeuser).anteil;
  };
  const sonneStirn = (k: (typeof ks)[number], w: number) => besonnung([k.mitte[0] + Math.cos(w) * k.laenge / 2, k.mitte[1] + Math.sin(w) * k.laenge / 2], w, v.ort!.sonne.maerz, v.ort!.nachbarhaeuser).anteil;
  const sonne = v.ort ? ks.map(k => {
    const vorn = k.vorn ?? 0;
    // Über Eck liegt Wohnen/Essen an den Stirnseiten und an der Sonnenseite (`hinten`), nach vorn schauen nur Zimmer: gemessen
    // an `vorn` stand «0 % Sonne» über Wohnungen, deren Wohnen nach Süden liegt (Abnahme 25. Dezember, Uster).
    if (k.grundriss === 'ueberEck') return [Math.PI / 2, -Math.PI / 2].reduce((t, d) => t + Math.max(sonneAn(k, vorn + Math.PI), sonneStirn(k, vorn + d)) / 2, 0);
    return k.tiefe <= DURCHGESTECKT + 1e-9 ? Math.max(sonneAn(k, vorn), sonneAn(k, vorn + Math.PI)) : sonneAn(k, vorn);
  }) : [];
  const sonneMittel = sonne.length ? sonne.reduce((s, x) => s + x, 0) / sonne.length : 0.5;
  const { wert: wohnwert, satz: wohnSatz } = wohnwertAus(v, sonneMittel, 'auf den Hauptwohnseiten');

  // ---- Wirtschaftlichkeit: was von der Ziffer gebaut ist.
  const { wert: wirtschaftlichkeit, satz: zifferSatz } = zifferAus(v);

  // ---- Kompaktheit: Volumen je Hüllfläche (Dach, Boden, Fassaden); 3 m³/m² gilt als voll (grosser Block).
  let V = 0, A = 0;
  for (const k of ks) for (const g of k.geschosse) {
    if (g.art === 'unter') continue;
    const m = flaecheMass([[g.umriss]]), h = g.bis - g.von;
    V += m * h; A += ringUmfang(g.umriss) * h;
  }
  for (const k of ks) { const g = k.geschosse.find(x => x.art === 'voll'); if (g) A += 2 * flaecheMass([[g.umriss]]); }
  const kompaktheit = Math.round(Math.min(100, (A ? V / A / 3 : 0) * 100));

  const saetze: Record<Kriterium, string> = {
    setzung: zahl < 2 ? 'Ein Haus.' : `${gleich} von ${paare} Paaren parallel oder rechtwinklig, ${inFlucht} von ${ks.length} Häusern in einer gemeinsamen Flucht.`,
    freiraum: !anlage ? `Grösster Garten am Stück ${de(parkM2)} m², ${de((parkM2 / G) * 100)} % des Grundstücks.` : parkM2 ? `Park am Stück (mindestens ${PARK_BREITE} m breit) ${de(parkM2)} m², ${de((parkM2 / B) * 100)} % des Baufelds (verlangt ${de(PARK_ANTEIL * 100)} %).` : `Kein Freiraum am Stück, der ${PARK_BREITE} m breit ist: zwischen den Häusern bleiben Streifen.`,
    wohnwert: wohnSatz,
    wirtschaftlichkeit: zifferSatz,
    kompaktheit: `${de(A ? V / A : 0, 2)} m³ Volumen je m² Hülle.`,
  };
  return zusammen({ setzung, freiraum, wohnwert, wirtschaftlichkeit, kompaktheit }, saetze);
}

function zusammen(werte: Record<Kriterium, number>, saetze: Record<Kriterium, string>): Bewertung {
  const unter = (Object.keys(werte) as Kriterium[]).filter(k => werte[k] < MINDEST[k]), xs = Object.values(werte);
  const gesamt = Math.round(0.5 * Math.min(...xs) + 0.5 * (xs.reduce((s, x) => s + x, 0) / xs.length));
  return { werte, mindest: MINDEST, unter, gesamt, saetze };
}

const zifferAus = (v: Variante) => ({ wert: Math.round(Math.min(100, (v.ziffer.erreicht / Math.max(1, v.ziffer.zulaessig)) * 100)), satz: `${de(v.ziffer.erreicht)} von ${de(v.ziffer.zulaessig)} ${v.ziffer.art === 'AZ' ? 'm²' : 'm³'} der Ziffer gebaut.` });
/** Ist die Ziffer am gezeichneten Haus gemessen, zählt sie auch hier (zehnte Abnahme: 1'212 im roten Satz, 1'271 m³ im Titel für dasselbe Haus). */
export function mitZiffer(b: Bewertung, v: Variante): Bewertung {
  const { wert, satz } = zifferAus(v);
  return zusammen({ ...b.werte, wirtschaftlichkeit: wert }, { ...b.saetze, wirtschaftlichkeit: satz });
}

/** Der Wohnwert aus dem Mittel der Sonne und, wo ein Gewässer nahe ist, dem Blick dorthin. */
function wohnwertAus(v: Variante, sonneMittel: number, wo: string): { wert: number; satz: string } {
  const ks = v.koerper, wasser = (v.ort?.wasser ?? []).flatMap(f => f.flatMap(x => x[0]));
  const blick = wasser.length ? ks.filter(k => {
    const q = wasser.reduce((b, p) => (Math.hypot(p[0] - k.mitte[0], p[1] - k.mitte[1]) < Math.hypot(b[0] - k.mitte[0], b[1] - k.mitte[1]) ? p : b));
    const w = Math.atan2(q[1] - k.mitte[1], q[0] - k.mitte[0]);
    // Blick hat ein Haus, dessen Hauptwohnseite oder eine Schmalseite (Terrasse) zum Wasser schaut.
    return Math.cos((k.vorn ?? 0) - w) > 0.3 || Math.abs(Math.cos(k.richtung - w)) > 0.7;
  }).length / Math.max(1, ks.length) : null;
  return {
    wert: Math.round(Math.min(100, (blick == null ? sonneMittel / 0.6 : 0.7 * sonneMittel / 0.6 + 0.3 * blick) * 100)),
    satz: `Sonne ${wo} am 20. März im Mittel ${de(sonneMittel * 100)} %${blick == null ? '' : `; ${de(blick * 100)} % der Häuser schauen zum Wasser`}.`,
  };
}

/** Sind die Wohnungen gezeichnet, zählt die Sonne an ihrem Wohnen (szenarien.ts, `sonneAmWohnen`), nicht die Richtung des Hauses. */
export function mitWohnsonne(b: Bewertung, v: Variante, sonne: number): Bewertung {
  const { wert, satz } = wohnwertAus(v, sonne, 'am Wohnen, je Wohnung an der besten Seite und im Schatten der Nachbarhäuser,');
  return zusammen({ ...b.werte, wohnwert: wert }, { ...b.saetze, wohnwert: satz });
}

/**
 * Die Empfehlung unter den rechenbaren Varianten ohne Vorbehalt: die erste (realistische), ausser sie fällt bei einem
 * Kriterium durch und eine andere (nicht «maximal») hält alle (Mindestwerte gehen vor), oder eine andere, die ebenso
 * viel hält, ist ausgewogener um mindestens 10 Punkte.
 */
export function ausgewogenste(vs: Variante[]): Variante | null {
  const erste = vs[0];
  if (!erste) return null;
  let best = erste;
  for (const v of vs.slice(1)) {
    const b = v.bewertung, a = best.bewertung;
    // «Maximal» ist die obere Grenze mit Vorbehalten (tiefe Häuser, Untergeschoss mit Wohnräumen), kein Entwurf.
    if (!b || !a || b.unter.length || v.art === 'maximal') continue;
    if ((a.unter.length && !b.unter.length) || (a.unter.length === 0) === (b.unter.length === 0) && b.gesamt >= a.gesamt + 10) best = v;
  }
  return best;
}

/**
 * Ein Haus der Quartiererhaltungszone füllt seine Hülle in der Zeile. Die Mindestwerte stammen aus Siedlungen mit Park und Ziffer: ein
 * Garten von 15 % des Grundstücks oder eine Ziffer, die es dort nicht gibt, sind im Blockrand kein Massstab (Abnahme vom 25. Dezember
 * 2026: roter Satz «Freiraum» über jedem Haus in einer Baulücke).
 */
export const imBlockrand = (v: Variante | null | undefined): boolean => !!v?.planKoerper;
/** Dieselben Zahlen im Blockrand als offene Angabe weiter unten, ohne Urteil. */
export function blockrandAngabe(v: Variante | null): string | null {
  const b = v?.bewertung;
  if (!b || !imBlockrand(v) || !b.unter.includes('freiraum')) return null;
  return `${b.saetze.freiraum.startsWith('Grösster Garten am Stück 0 m²') ? 'Auf dem Grundstück bleibt kein Garten, der 6 m breit ist.' : b.saetze.freiraum} Einen Mindestwert für den Freiraum gibt es im Blockrand in dieser Studie nicht; wie der Hof genutzt wird, ist offen.`;
}
/**
 * Hält das Haus, das dasteht, einen Mindestwert nicht, steht das oben als roter Befund mit der Zahl (Jury zu c50fbe6, Befund 5), vom ersten Bild
 * an. Bis zum 28. Dezember 2026 sprach der Satz für alle («Keine Variante ohne Vorbehalt hält …»): er musste auf den Vergleich warten, schob die
 * Seite dann nach unten, und an der Kehlhofstrasse 22 stimmte er nicht, weil das Einzelhaus 100 von 63 im Freiraum hat und nur das empfohlene Doppelhaus 0.
 */
export function bewertungsBefund(v: Variante | null): string | null {
  const b = v?.bewertung, unter = unterMindestwert(v);
  return unter && `Dieses Haus hält nicht alle Mindestwerte der Jury: ${b!.unter.map((k, i) => `${unter[i]} (${b!.saetze[k].replace(/\.$/, '')})`).join('; ')}.`;
}
/** Die Mindestwerte, die ein Haus nicht hält, je «Freiraum 0 statt mindestens 63»; null, wenn es alle hält oder sie dort nicht gelten. */
export function unterMindestwert(v: Variante | null): string[] | null {
  const b = v?.bewertung;
  return !b || !b.unter.length || imBlockrand(v) ? null : b.unter.map(k => `${KRITERIUM_TITEL[k]} ${b.werte[k]} statt mindestens ${b.mindest[k]}`);
}
