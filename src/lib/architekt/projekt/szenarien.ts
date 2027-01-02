/**
 * Drei bis vier ganze Projekte je Variante der Studie, jedes mit einem
 * klaren Szenario (Julian, 19. Dezember: «drei, vier Pläne verschiedene
 * ... zu verschiedenen Szenarien, auch die Aussenwand und wie das Haus
 * aussehen sollte»). Damit ist auch die Frage 3.5 gegen 4.5 Zimmer keine
 * Entscheidung des Programms mehr: beide stehen da, Tim und Julian wählen.
 *
 * Ein Szenario ändert nur, was ein Architekt in einer Variantenstudie
 * ändert: den Wohnungsmix, nach dem die Breiten gewählt werden, ob der
 * Grundriss den Mustern des Orts folgt, und den Aufbau der Aussenwand
 * (und mit ihm die Wanddicke). Volumen und Ziffer bleiben die der Studie;
 * eine dickere Wand nimmt Fläche weg, nie dazu (über die Ziffer wird nie
 * gebaut).
 *
 * Die Empfehlung ist eine Regel, keine Meinung: zuerst die wenigsten
 * verletzten Regeln, dann die meisten ruhigen Zimmer, dann die höchste
 * Hauptnutzfläche (Annahme, bis Tim anders entscheidet). Verletzt eine Variante eine harte Regel (Begehbarkeit,
 * Recht), ist sie nie die Empfehlung (Abnahme 25. Dezember, Uster): gibt es eine ohne, gilt die, sonst keine. Dasselbe gilt,
 * wenn ihre Zeichnungen die Freigabe nicht bestehen (freigabe.ts): empfohlen wird nur, was sich auch zeigen lässt.
 */
import type { Baukoerper, Baurecht, Variante } from '@/lib/architekt/typen';
import type { FigurArt } from '@/lib/architekt/figuren';
import { mitWohnsonne, unterMindestwert } from '@/lib/architekt/bewertung';
import { achsen, bauprojekt, fugenVon, hatQuergiebel, UNGEPLANT, ungeplant } from './index';
import { BEGEHBAR_REGEL } from './begehbar';
import { MIX } from './katalog';
import { FIGUR_NAME } from '@/lib/architekt/figuren';
import { rechtBefunde, zifferAmHaus, type RechtMass } from '@/lib/architekt/rechtspruefung';
import { freigabe } from '@/lib/architekt/freigabe';
import { ERDE_GENAU } from './aussen';
import { besonnung, sonnenAnteil, zurStrasse } from './ort';
import { varianteZu } from './stand';
import type { Bauprojekt, Befund, ProjektErgebnis } from './typen';
import { WEG } from './weg';
import { uWert, wandBefunde, wandDicke, WANDAUFBAUTEN, type Wandaufbau, type WandArt } from './wand';

export type SzenarioId = 'ruhig' | 'zimmer' | 'familien' | 'maximal' | FigurArt;
export interface Vorgabe { id: SzenarioId; name: string; ziel: string; mix: Record<number, number>; ohneOrtMuster: boolean; wand: WandArt; zimmerMax?: number; mixGewicht?: number; kernKosten?: number }

/** Die Szenarien; Mix je als Annahme (Markt, nicht gelesen), wie der Grundmix in katalog.ts. */
export const SZENARIEN: Vorgabe[] = [
  { id: 'ruhig', name: 'Ruhig', ziel: 'Grundriss folgt dem Ort: über Eck oder Nebenräume zur Strasse, Zimmer zur ruhigen Seite', mix: MIX, ohneOrtMuster: false, wand: 'putz' },
  { id: 'zimmer', name: 'Mehr Zimmer', ziel: 'durchgesteckte Wohnungen, grösser, ohne Rücksicht auf die Strasse', mix: { 3.5: 0.3, 4.5: 0.7 }, ohneOrtMuster: true, wand: 'putz', mixGewicht: 3, kernKosten: 0.6 },
  { id: 'familien', name: 'Familien', ziel: 'grosse Wohnungen ab 4.5 Zimmern, Gärten im Erdgeschoss', mix: { 3.5: 0.2, 4.5: 0.6, 5.5: 0.2 }, ohneOrtMuster: false, wand: 'holz', mixGewicht: 8, kernKosten: 1 },
  { id: 'maximal', name: 'Viele Wohnungen', ziel: 'kleinere Wohnungen, so viele wie Platz haben', mix: { 1.5: 0.2, 2.5: 0.5, 3.5: 0.3 }, ohneOrtMuster: true, wand: 'klinker', zimmerMax: 3.5, mixGewicht: 3, kernKosten: 0 },
];

/** Dieselben Wohnungen mit einer anderen Aussenwand: die Wand ändert Dicke, Fläche und Aussehen, nicht den Mix. */
export interface Fassade { art: WandArt; wand: Wandaufbau; u: number; dicke: number; projekt: Bauprojekt; hnf: number; ausnuetzung: number; rot: Befund[]; /** Die Variante der Studie mit den Häusern dieses Projekts: daraus Lageplan, Schnitt A–A und Prüfliste (stand.ts). */ variante: Variante }

export interface Szenario {
  id: SzenarioId;
  name: string;
  ziel: string;
  projekt: Bauprojekt;
  wand: Wandaufbau;
  u: number;
  dicke: number;
  wohnungen: number;
  mixText: string;
  hnf: number;
  /** Ausnützung (AZ: Anteil) oder Baumasse je m² (BMZ) wie die Studie sie zählt, mit der Fläche innerhalb dieser Aussenwand. */
  ausnuetzung: number;
  zifferArt: 'AZ' | 'BMZ';
  /** Mittlerer Anteil der Sonnenstunden am 20. März an der Wohnseite; null ohne Ort. */
  sonne: number | null;
  zimmerStrasse: number;
  rot: Befund[];
  /** Die drei Aussenwände für diese Wohnungen, die eigene zuerst. */
  fassaden: Fassade[];
  /** Unterschied zur Empfehlung in einem Satz; leer bei der Empfehlung selbst. */
  gegen: string;
  /** Die Figur der Häuser: das Haus der Studie oder eine andere Figur im selben Baufeld (figuren.ts). */
  figur: { art: 'studie' | FigurArt; name: string };
}

/**
 * Das Haus mit Familienbonus (`Variante.art` «familien»): der Bonus gilt nur, wenn mehr als die Hälfte der gezeichneten Wohnungen mindestens
 * vier Zimmer hat und sie mehr als 40 % der Fläche ausmachen (Kloten Art. 23). Gesucht wird ein Mix, der das hält, der Reihe nach mit mehr
 * grossen Wohnungen (Anteile Annahme); an der Neubrunnenstrasse 15 hatten mit dem gewohnten Mix 9 von 19 vier Zimmer.
 */
const BONUS_MIX: Vorgabe[] = [
  { ...SZENARIEN[2] },
  { ...SZENARIEN[2], mix: { 2.5: 0.1, 4.5: 0.6, 5.5: 0.3 }, mixGewicht: 20, kernKosten: 1.5 },
  { ...SZENARIEN[2], mix: { 4.5: 0.5, 5.5: 0.5 }, mixGewicht: 40, kernKosten: 3 },
];

const de = (n: number, s = 0) => n.toLocaleString('de-CH', { minimumFractionDigits: s, maximumFractionDigits: s });

/** Ein Szenario, das sein Ziel an diesem Ort nicht erreicht: es steht nicht als Variante da, nur als Satz (Jury 19. Dezember). */
export interface NichtErreicht { id: SzenarioId; name: string; grund: string }
export interface SzenarienErgebnis { szenarien: Szenario[]; /** Null: jede Variante verletzt eine harte Regel (Begehbarkeit, Recht), empfohlen ist dann keine. */ empfohlen: SzenarioId | null; /** Statt «empfohlen», wo der Grenzabstand nur angenommen ist (`abstandVorbehalt`): die Variante, die sonst die Empfehlung wäre, und der Satz dazu. */ unterVorbehalt?: { id: SzenarioId; satz: string }; /** Die Variante, die zuerst dasteht: die empfohlene, sonst die mit den wenigsten Verletzungen. */ zuerst: SzenarioId; grund: string; nichtErreicht: NichtErreicht[];
  /** Zwischenstand: «varianten», wenn erst das erste geprüfte Haus dasteht (empfohlen ist noch keines), «waende», wenn nur die übrigen Aussenwände fehlen (die Empfehlung steht). */ laeuft?: 'varianten' | 'waende' }
/** Was beim ersten geprüften Haus steht, solange die übrigen Varianten rechnen. */
export const ERSTES_HAUS = 'Die erste Variante, nachgemessen und geprüft; die übrigen und die Empfehlung folgen.';
/** Der Grundmix in seiner Aussenwand, schon geplant (plan.ts, `nachRecht`): das Projekt und, wo es sie schon gab, seine Freigabe. */
export interface Geplant { projekt: Bauprojekt; freigabe?: Bauprojekt['freigabe'] }
/** Was an einer Variante das Haus bestimmt, ohne Namen und Sätze: «Realistisch» und «Maximal» sind an der Hälfte der Prüfparzellen dasselbe Haus. */
export function hausSchluessel({ art: _, titel: _t, annahmen: _a, pruefen: _p, satz: _s, figuren: _f, figurenNicht: _n, ...haus }: Variante): string { return JSON.stringify(haus); }
/** Dasselbe Haus, für eine andere Variante geplant: eigene Körper, weil das Dach hineingeschrieben wird. */
export const projektFuer = (v: Variante, p: Bauprojekt): Bauprojekt => ({ ...p, variante: v.art, haeuser: p.haeuser.map(h => ({ ...h })), befunde: [...p.befunde] });
/** Die Häuser einer anderen Variante mit demselben Haus, je Vorgabe, Aussenwand und Figur; null: dort ging kein Plan auf. */
export type Gerechnet = Map<string, Fassade | null>;

const mixVon = (p: Bauprojekt) => p.mix.map(x => `${x.anzahl} × ${de(x.zimmer, 1)}`).join(', ');
const zimmerSumme = (p: Bauprojekt) => p.mix.reduce((t, m) => t + m.anzahl * m.zimmer, 0);
const familienAnteil = (p: Bauprojekt) => p.mix.filter(m => m.zimmer >= 4.5).reduce((t, m) => t + m.anzahl, 0) / Math.max(1, p.wohnungen.length);

/**
 * Erreicht das Szenario sein Ziel gegenüber dem Grundmix am Ort («ruhig»)? Sonst ist sein Name irreführend
 * (Jury 19. Dezember: «Viele Wohnungen» mit derselben Zahl Wohnungen). Massstab je Ziel, kein Geschmack:
 * mehr Zimmer, mehr Wohnungen, mindestens die Hälfte der Wohnungen ab 4.5 Zimmern.
 */
export function zielVerfehlt(id: SzenarioId, p: Bauprojekt, basis: Bauprojekt | undefined): string | null {
  if (!basis || id === 'ruhig') return null;
  if (id === 'maximal' && p.wohnungen.length <= basis.wohnungen.length) return `nicht mehr als ${basis.wohnungen.length} Wohnungen; im Haus der Studie mit einem Treppenhaus passen nicht mehr`;
  if (id === 'zimmer' && zimmerSumme(p) <= zimmerSumme(basis)) return 'nicht mehr Zimmer als der Grundmix';
  if (id === 'familien') {
    const a = familienAnteil(p), vorher = familienAnteil(basis), gross = p.mix.some(m => m.zimmer >= 5.5) ? '' : ', grössere mit 5.5 Zimmern haben keinen Platz';
    // Was wirklich fehlt (siebte Abnahme, Horgen: «nur 100 % der Wohnungen ab 4.5 Zimmern»).
    if (a < 0.5) return `nur ${de(a * 100)} % der Wohnungen ab 4.5 Zimmern, gesucht ist mindestens die Hälfte${gross}`;
    if (a <= vorher) return `${vorher > 1 - 1e-9 ? 'schon im Grundmix haben alle Wohnungen 4.5 Zimmer oder mehr' : `nicht mehr Wohnungen ab 4.5 Zimmern als im Grundmix (${de(vorher * 100)} %)`}${gross}`;
  }
  return null;
}

/**
 * Fehlen dem stufenlosen Zugang nur wenige Stufen, steht das Haus so viel höher oder tiefer, dass er aufgeht, wie ein Architekt
 * ±0.00 nach der Haustür setzt (Zufallsprüfung 25. Dezember: an drei von 42 Parzellen ging wegen zwei oder drei Stufen keine
 * Variante auf). Der neue Boden gilt nur, wenn dabei keine Regel verletzt ist: Höhe, Keller am Hang, Wege. Zusammengebaute
 * Häuser bleiben, wie sie stehen: ihre Böden gehören zusammen.
 */
export const BODEN_RUECKEN = 1.0;
/** Ein Haus mit seinem Erdgeschossboden um `d` Meter höher (negativ: tiefer). */
export const bodenVersetzt = (k: Baukoerper, d: number): Baukoerper => ({ ...k, kote: k.kote! + d, gelaendeUeberEg: (k.gelaendeUeberEg ?? 0) - d, ...(k.gelaendeSpanne ? { gelaendeSpanne: [k.gelaendeSpanne[0] - d, k.gelaendeSpanne[1] - d] as [number, number] } : {}), ...(k.graben ? { graben: k.graben.map(g => ({ ...g, boden: g.boden + d })) } : {}) });
/** Regeln am Zugang, die ein anderer Boden des Hauses lösen kann. */
const AM_ZUGANG = ['Stufenloser Zugang', 'Erdarbeit am Zugang', 'Zugang zum Haus'];
function stufenlosGestellt(v: Variante, p: Bauprojekt, plane: (v: Variante) => ProjektErgebnis, erlaubt: (p: Bauprojekt) => boolean): Bauprojekt {
  const rot = p.befunde.filter(b => b.hart && !b.ok);
  if (!rot.length || rot.some(b => !AM_ZUGANG.includes(b.regel)) || p.haeuser.some(h => h.koerper.versatz || fugenVon(h.koerper, v.koerper.filter(o => Math.hypot(o.mitte[0] - h.koerper.mitte[0], o.mitte[1] - h.koerper.mitte[1]) > 0.01)).length)) return p;
  // Je Haus: wie hoch die Stufen seiner Wege sind, und ob die Strasse höher liegt als die Haustür.
  const um = v.koerper.map(k => {
    const h = p.haeuser.find(x => Math.hypot(x.koerper.mitte[0] - k.mitte[0], x.koerper.mitte[1] - k.mitte[1]) < 0.01);
    const eigene = (p.aussen?.eingaenge ?? []).filter(e => h && (e.haus === h.name || e.haus.startsWith(`${h.name}, `))), wege = eigene.filter(e => e.profil?.treppen.length);
    // Liegt der Zugang zu tief im Hang oder zu hoch über ihm, rückt der Boden um das Fehlende.
    const tief = Math.max(0, ...eigene.map(e => (e.erde?.ab ?? 0) - WEG.ab)), hoch = Math.max(0, ...eigene.map(e => (e.erde?.auf ?? 0) - WEG.auf));
    if (k.kote != null && Math.max(tief, hoch) > ERDE_GENAU) return tief > hoch ? tief + 0.02 : -hoch - 0.02;
    const hoehe = Math.max(0, ...wege.map(e => e.profil!.treppen.reduce((t, x) => t + x.hoehe, 0)));
    const q = wege[0]?.profil?.punkte;
    return q && k.kote != null ? hoehe * Math.sign(q[q.length - 1].z - q[0].z) : 0;
  });
  // Fehlt mehr, hilft oft schon ein Teil davon: dann liegt die Haustür an der Stirnseite, wo das Gelände höher ist (Zürich, 39 %).
  const weit = um.some(u => Math.abs(u) > BODEN_RUECKEN), nurStufen = rot.every(b => b.regel === 'Stufenloser Zugang');
  if (um.some(Boolean) && !(weit && nurStufen)) for (const f of weit ? [0.4, 0.7, 1] : [1, 0.6, 1.4]) {
    const koerper = v.koerper.map((k, i): Baukoerper => {
      const d = weit ? Math.sign(um[i]) * Math.min(Math.abs(um[i]), BODEN_RUECKEN * f) : um[i] * f;
      return !d ? k : bodenVersetzt(k, d);
    });
    const n = plane({ ...v, koerper });
    if (!('grund' in n) && !n.befunde.some(b => b.hart && !b.ok) && erlaubt(n)) return n;
  }
  // Liegt die Strasse zu weit über oder unter dem Haus, bleibt das oberste Geschoss weg, wo dann vier Wohnungen bleiben: erst ab
  // fünf verlangt das Recht den stufenlosen Zugang (§ 239b PBG). Die Seite sagt es.
  if (rot.some(b => b.regel !== 'Stufenloser Zugang') || !v.koerper.some(k => k.geschosse.some(g => g.art === 'attika'))) return p;
  const n = plane({ ...v, koerper: v.koerper.map(k => ({ ...k, geschosse: k.geschosse.filter(g => g.art !== 'attika') })) });
  if ('grund' in n || n.befunde.some(b => b.hart && !b.ok)) return p;
  n.offen.push('Ohne Dachgeschoss und Attika gerechnet: zur Haustür führen Stufen, und ab fünf Wohnungen im Haus müsste ein Geschoss stufenlos zugänglich sein. Mit einem Eingang auf Strassenhöhe und einem Lift ab dort ginge mehr; das plant die Studie nicht.');
  return n;
}

/**
 * Fläche, für die kein Grundriss aufging, m². Bleibt davon mehr als ein Zwanzigstel der Hauptnutzfläche, ist die Variante
 * kein Vorschlag, sondern ein Satz (Zufallsprüfung 25. Dezember: eine Zeile von 37 m mit 20 leeren Feldern neben der
 * Empfehlung). Der Grundmix bleibt stehen, mit dem leeren Feld im Plan und einem Befund; empfohlen ist er nur, wenn keine
 * Variante ohne leeres Feld da ist.
 */
const leerText = (p: Bauprojekt): string | null => { const m = ungeplant(p); return m > UNGEPLANT * p.flaechen.HNF ? `${de(m)} m² blieben leer: dort hält kein Grundriss alle Mindestmasse` : null; };

/**
 * Wo die Abstände der Zone nicht gelesen sind, heisst keine Variante «empfohlen» (zehnte Abnahme, Stadt Zürich: 13 von 14 Empfehlungen in
 * Wohnzonen hielten 3.5 bis 4.4 m, die Bauordnung verlangt 5 m): der Satz mit dem Vorbehalt; null, wo sie gelesen sind.
 */
export function abstandVorbehalt(r: Partial<Pick<Baurecht, 'abstaendeGelesen' | 'grundabstand' | 'gemeinde' | 'kuerzel'>> | null | undefined): string | null {
  if (!r || r.abstaendeGelesen !== false) return null;
  return `Vorbehalt: Grenzabstand, Zuschläge und Gebäudelänge ${r.gemeinde ? `von ${r.gemeinde}${r.kuerzel ? ` (${r.kuerzel})` : ''} ` : ''}sind nicht gelesen; gerechnet ist die Annahme von ${de(r.grundabstand?.wert ?? 3.5, 1)} m, und die Bauordnung verlangt meist mehr.`;
}

/** Was die Szenarien vom Recht lesen, und womit sie das gezeichnete Haus nachmessen. */
export type SzenarienRecht = Parameters<typeof bauprojekt>[1] & Partial<Pick<Baurecht, 'zone'>> & { /** Ein im Kernzonenplan bezeichnetes Gebäude steht auf der Parzelle (schutz.ts). */ bezeichnet?: boolean; /** Ziffer, Wohnanteil, Abstände und Höhe am gezeichneten Haus nachmessen (rechtspruefung.ts). */ rechtPruefen?: (p: Bauprojekt, v: Variante) => RechtMass[]; /** Eine neue Bauordnung, die schon vorwirkt: was das Haus davon verletzt, als Satz (vorwirkung.ts). */ vorbehaltPruefen?: (p: Bauprojekt, v: Variante) => string | null };
/** Eine andere Figur im selben Baufeld (figuren.ts) oder ein Haus mit einer Form (formen.ts). */
export type FigurHaus = NonNullable<Variante['figuren']>[number];

/** Was ein Kanton am fertigen Projekt noch prüft und umschreibt (Schwyz). */
export type Nachher = (v: Variante, p: Bauprojekt) => void;

/** Ein ganzes Haus zu einem Szenario, einer Aussenwand und einer Figur, am gezeichneten Plan nachgemessen; null: kein Grundriss geht auf. Ohne Freigabe (`freigabeMessen`). */
export function hausPlanen(v: Variante, recht: SzenarienRecht | undefined, s: Vorgabe, art: WandArt, figur?: FigurHaus, { nachher, da }: { nachher?: Nachher; da?: Geplant } = {}): Fassade | null {
  const vx: Variante = figur ? { ...v, koerper: figur.koerper, ziffer: { ...v.ziffer, erreicht: figur.erreicht } } : v;
  const wand = WANDAUFBAUTEN[art];
  const dicke = wandDicke(wand);
  const plane = (x: Variante) => bauprojekt(x, recht, { wand: dicke, mix: s.mix, ohneOrtMuster: s.ohneOrtMuster, zimmerMax: s.zimmerMax, mixGewicht: s.mixGewicht, kernKosten: s.kernKosten });
  const roh = da?.projekt ?? plane(vx);
  if ('grund' in roh) return null;
  const p = stufenlosGestellt(vx, roh, plane, n => !recht?.rechtPruefen || recht.rechtPruefen(n, varianteZu(v, n, figur)).every(m => m.ok));
  const hoehe = Math.max(...p.haeuser.flatMap(h => h.grundrisse.map(g => g.geschoss.bis))) + 0.3;
  p.befunde.push(...wandBefunde(wand, hoehe));
  const innenNeu = p.haeuser.reduce((t, h) => t + h.grundrisse.filter(g => g.geschoss.art === 'voll').reduce((u, g) => u + (g.band.x1 - g.band.x0) * (g.band.y1 - g.band.y0), 0), 0);
  // Was der Kanton am Projekt noch prüft (Schwyz), gehört vor die Empfehlung.
  nachher?.(vx, p);
  const alt = (figur ? vx.koerper : v.planKoerper ?? v.koerper).reduce((t, k) => t + k.geschosse.filter(g => g.art === 'voll').reduce((u, g) => u + g.innen, 0), 0);
  const ausnuetzung = (vx.ziffer.erreicht * (alt > 0 ? Math.min(1, innenNeu / alt) : 1)) / Math.max(1, vx.ziffer.flaeche);
  const variante = varianteZu(v, p, figur), sonne = variante.ort ? sonneAmWohnen(p, variante.ort, true) : null;
  if (variante.bewertung && sonne != null) variante.bewertung = mitWohnsonne(variante.bewertung, variante, sonne);
  // Das gezeichnete Haus gegen das Recht: mit dem Wohnungsmix, den es hat, und dem Dach, das es trägt.
  if (recht?.rechtPruefen) { p.recht = recht.rechtPruefen(p, variante); p.befunde.push(...rechtBefunde(p.recht)); zifferAmHaus(variante, p.recht); }
  if (recht?.vorbehaltPruefen) p.vorbehalt = recht.vorbehaltPruefen(p, variante);
  if (p === da?.projekt && da.freigabe) p.freigabe = da.freigabe;
  const f: Fassade = { art, wand, u: uWert(wand), dicke, projekt: p, hnf: p.flaechen.HNF, ausnuetzung, rot: p.befunde.filter(b => b.hart && !b.ok), variante };
  if (!p.haeuser.some(h => h.grundrisse.some(hatQuergiebel))) return f;
  // Ein Quergiebel ist Gestalt, kein Grund, ein Haus zu verlieren: verletzt es mit ihm eine Regel, gilt dasselbe Haus ohne ihn, wenn es aufgeht; dasselbe nach der Freigabe.
  const ohne = () => hausPlanen(figur ? v : { ...v, koerper: schlicht(v.koerper) }, recht, s, art, figur && { ...figur, koerper: schlicht(figur.koerper) }, { nachher });
  if (amQuergiebel(p, f.rot.map(b => b.regel))) { const g = ohne(); if (g && !g.rot.length) return g; }
  OHNE_GIEBEL.set(p, ohne);
  return f;
}
/** Was sich mit dem Quergiebel nicht ändert: scheitert ein Haus (auch) daran, hilft es nicht, es ohne ihn noch einmal zu planen. */
const OHNE_EINFLUSS = new Set(['Stufenloser Zugang', 'Zugang zum Haus', 'Weg zum Hauseingang', 'Zugang über Nachbarland', 'Keller am Hang', 'Grenzabstand', 'Gebäudeabstand', 'Strassenabstand', 'Gebäudelänge', 'Überbauungsziffer', 'Abgrabung', 'Untergeschoss', 'Erdgeschossboden', 'Höhe über Boden', 'weg', 'rampe', 'boeschung', 'mauer', 'schutz']);
/** Ob das Haus einen Quergiebel trägt und jeder dieser Gründe an ihm liegen kann. */
export const amQuergiebel = (p: Pick<Bauprojekt, 'haeuser'>, gruende: string[]): boolean => gruende.length > 0 && gruende.every(g => !OHNE_EINFLUSS.has(g)) && p.haeuser.some(h => h.grundrisse.some(hatQuergiebel));
const schlicht = (ks: Baukoerper[]): Baukoerper[] => ks.map(k => ({ ...k, ohneQuergiebel: true as const }));
const OHNE_GIEBEL = new WeakMap<Bauprojekt, () => Fassade | null>();
/** Die Freigabe misst jede Zeichnung nach und kostet so viel wie der halbe Plan: erst, wenn das Haus als Variante dasteht. */
export function freigabeMessen(f: Fassade, recht?: SzenarienRecht): Fassade {
  const messen = (x: Fassade) => (x.projekt.freigabe ??= freigabe(x.projekt, x.variante, { bezeichnet: recht?.bezeichnet })), ohne = OHNE_GIEBEL.get(f.projekt);
  const m = messen(f);
  if (m.frei || !ohne || !amQuergiebel(f.projekt, m.gruende.map(g => g.regel))) return f;
  OHNE_GIEBEL.delete(f.projekt);
  const g = ohne();
  if (g && g.rot.length <= f.rot.length && messen(g).frei) Object.assign(f, g);
  return f;
}
/** Wie viele Zimmer zur Strasse schauen. */
const zimmerZurStrasse = (p: Bauprojekt, ort: Variante['ort']): number => p.haeuser.reduce((t, h) => {
  const { winkel } = achsen(h.koerper);
  return t + h.grundrisse.flatMap(g => g.wohnungen).flatMap(w => w.raeume).filter(r => r.art === 'zimmer' && r.fassaden.some(sd => zurStrasse(winkel(sd), ort))).length;
}, 0);
/** Das Szenario zu einem geplanten Haus; `fassaden`: die eigene Aussenwand zuerst. */
export function szenarioAus(v: Variante, kopf: Pick<Szenario, 'id' | 'name' | 'ziel' | 'figur'>, fassaden: Fassade[]): Szenario {
  const f = fassaden[0], p = f.projekt;
  return {
    ...kopf, projekt: p, wand: f.wand, u: f.u, dicke: f.dicke, wohnungen: p.wohnungen.length, mixText: mixVon(p),
    hnf: f.hnf, ausnuetzung: f.ausnuetzung, zifferArt: v.ziffer.art, sonne: v.ort ? sonneAmWohnen(p, v.ort) : null, zimmerStrasse: zimmerZurStrasse(p, v.ort), rot: f.rot, fassaden, gegen: '',
  };
}

export function szenarien(v: Variante, recht?: SzenarienRecht, nachher?: Nachher, o: { geplant?: Geplant; gerechnet?: Gerechnet; /** Was schon steht: zuerst ein geprüftes Haus, dann alle Varianten in ihrer Aussenwand. */ zwischen?: (e: SzenarienErgebnis) => void } = {}): SzenarienErgebnis | null {
  const aus: Szenario[] = [];
  const nichtErreicht: NichtErreicht[] = [];
  const suche = (s: Vorgabe, art: WandArt, figur?: FigurHaus): Fassade | null => {
    // Der Grundmix verputzt ist beim Nachmessen schon geplant worden: dasselbe Haus wird nicht zweimal gesucht.
    const da = !figur && s === SZENARIEN[0] && art === s.wand ? o.geplant : undefined;
    if (da) o = { ...o, geplant: undefined };
    return hausPlanen(v, recht, s, art, figur, { nachher, da });
  };
  const rechne: typeof suche = (s, art, figur) => {
    if (!o.gerechnet) return suche(s, art, figur);
    const name = JSON.stringify([s.id, art, figur]), da = o.gerechnet.get(name);
    if (da === undefined) { const f = suche(s, art, figur); o.gerechnet.set(name, f); return f; }
    if (!da) return null;
    const projekt = projektFuer(v, da.projekt), variante = varianteZu(v, projekt, figur);
    if (variante.bewertung) variante.bewertung = da.variante.bewertung;
    if (projekt.recht) zifferAmHaus(variante, projekt.recht);
    const ohne = OHNE_GIEBEL.get(da.projekt);
    if (ohne) OHNE_GIEBEL.set(projekt, ohne);
    return { ...da, projekt, variante };
  };
  const geprueft = (f: Fassade): Fassade => freigabeMessen(f, recht);
  const waende = (s: Vorgabe, arten: WandArt[], figur?: FigurHaus) => arten.map(a => rechne(s, a, figur)).filter((f): f is Fassade => !!f).map(geprueft);
  let basis: Bauprojekt | undefined;
  // Wie die Figur der Studie heisst: ein Haus ist ein Einzelhaus, mehrere stehen frei.
  const studieFigur = v.planKoerper?.length === 1 ? 'Haus in der Zeile' : v.koerper.length === 1 ? 'Einzelhaus' : `${v.koerper.length} freistehende Häuser`;
  // Jede Variante hat ihre eigene Aussenwand, solange eine frei ist (Julian, 19. Dezember: «die Häuser sehen immer gleich
  // aus»): sonst standen «Ruhig» und «Mehr Zimmer» beide verputzt da.
  const benutzt = new Set<WandArt>();
  // Mit Familienbonus zählt nur ein Mix aus grossen Wohnungen, und der erste, der ihn verdient; verdient ihn keiner, steht der letzte rot da.
  let bonus: Fassade | null = null;
  const vorgaben = v.art !== 'familien' ? SZENARIEN : [BONUS_MIX.find((s, i) => { bonus = null; if (i === BONUS_MIX.length - 1) return true; bonus = rechne(s, s.wand); return !!bonus && haelt(bonus) && haelt(geprueft(bonus)); })!];
  // Hält ein Haus in seiner Aussenwand, ändern die beiden anderen nichts an der Empfehlung: sie kommen zuletzt.
  const spaeter: { zu: Szenario; s: Vorgabe; waende: WandArt[]; figur?: FigurHaus }[] = [], uebrige = (art: WandArt) => (Object.keys(WANDAUFBAUTEN) as WandArt[]).filter(a => a !== art);
  /** Warum ein Haus nur unter Vorbehalt dasteht: Abstände nicht gelesen, oder es verletzt die neue Bauordnung, die schon vorwirkt. */
  const vorbehaltVon = (x: Pick<Szenario, 'projekt'>): string | null => abstandVorbehalt(recht) ?? x.projekt.vorbehalt ?? null;
  // Das erste Haus, das hält, steht schon da, während die übrigen gesucht werden; empfohlen ist es damit nicht.
  let gemeldet = !o.zwischen;
  const melden = (x: Szenario) => {
    if (gemeldet || !haelt(x.fassaden[0])) return;
    gemeldet = true;
    // Gilt es nur unter Vorbehalt, steht der Vorbehalt schon beim ersten Haus.
    const vorbehalt = vorbehaltVon(x);
    o.zwischen!({ szenarien: [{ ...x, ...(x.id === 'ruhig' && !ruhigVerdient(x, [x]) ? AUSGEWOGEN : {}) }], empfohlen: null, ...(vorbehalt ? { unterVorbehalt: { id: x.id, satz: vorbehalt } } : {}), zuerst: x.id, grund: vorbehalt ? `${ERSTES_HAUS} ${vorbehalt}` : ERSTES_HAUS, nichtErreicht: [], laeuft: 'varianten' });
  };
  for (const s of vorgaben) {
    const frei = (Object.keys(WANDAUFBAUTEN) as WandArt[]).find(a => !benutzt.has(a));
    const art = benutzt.has(s.wand) && frei ? frei : s.wand;
    let eigen = bonus ?? rechne(s, art);
    if (!eigen) continue;
    let p = eigen.projekt;
    if (s.id === 'ruhig') basis = p;
    const verfehlt = zielVerfehlt(s.id, p, basis) ?? (s.id === 'ruhig' ? null : leerText(p));
    if (verfehlt) { nichtErreicht.push({ id: s.id, name: s.name, grund: verfehlt }); continue; }
    // Gleich ist derselbe Mix mit bis 2 % Unterschied in der Hauptnutzfläche: dann zählt das erste Szenario.
    const mixText = mixVon(p);
    if (aus.some(a => a.mixText === mixText && Math.abs(a.hnf - p.flaechen.HNF) <= 0.02 * a.hnf)) continue;
    const haeltSo = haelt(geprueft(eigen));
    let andere = haeltSo ? [] : waende(s, uebrige(art));
    // Geht der Grundriss mit dieser Wand nicht auf, mit einer anderen aber schon, steht das Haus mit der anderen da.
    const sauber = andere.find(haelt);
    if (sauber) { andere = [eigen, ...andere.filter(f => f !== sauber)]; eigen = sauber; p = eigen.projekt; if (s.id === 'ruhig') basis = p; }
    benutzt.add(eigen.art);
    aus.push(szenarioAus(v, { id: s.id, name: s.name, ziel: s.ziel, figur: { art: 'studie', name: studieFigur } }, [eigen, ...andere]));
    if (haeltSo) spaeter.push({ zu: aus[aus.length - 1], s, waende: uebrige(art) });
    melden(aus[aus.length - 1]);
  }
  // Andere Figuren im selben Baufeld (Jury 24. Dezember: die Varianten unterschieden sich nur in der Aussenwand): je
  // Figur ein ganzes Projekt mit dem Grundmix am Ort, mit der nächsten freien Aussenwand.
  const grund0 = SZENARIEN[0];
  for (const f of v.figuren ?? []) {
    const frei = (Object.keys(WANDAUFBAUTEN) as WandArt[]).find(a => !benutzt.has(a)) ?? (['putz', 'holz', 'klinker'] as WandArt[])[aus.length % 3];
    let eigen = rechne(grund0, frei, f);
    if (!eigen) {
      // Der Grund aus dem Projekt, ohne den Namen des Hauses (beide Häuser einer Figur scheitern gleich).
      const p0 = bauprojekt({ ...v, koerper: f.koerper }, recht, { wand: wandDicke(WANDAUFBAUTEN[frei]) });
      const g = 'grund' in p0 ? p0.grund.split(/(?<=\.) /)[0].replace(/^(?:Haus|Flügel) [A-Z]: /, '').replace(/\.$/, '') : 'kein Grundriss, der alle Mindestmasse hält';
      nichtErreicht.push({ id: f.art, name: f.name, grund: `${f.satz.split(';')[0]}: ${g}` });
      continue;
    }
    // Ein Flügel ohne Grundriss ist kein Haus: die Figur stünde halb leer da, und die Zeichnungen zeigten verschiedene Häuser.
    const leer = eigen.projekt.haeuser.length < f.koerper.length ? `für ${f.koerper.length - eigen.projekt.haeuser.length === 1 ? 'eines der Häuser' : 'die Häuser'} geht kein Grundriss auf` : leerText(eigen.projekt);
    if (leer) { nichtErreicht.push({ id: f.art, name: f.name, grund: `${f.satz.split(';')[0]}: ${leer}` }); continue; }
    const haeltSo = haelt(geprueft(eigen));
    let andere = haeltSo ? [] : waende(grund0, uebrige(frei), f);
    const sauber = andere.find(haelt);
    if (sauber) { andere = [eigen, ...andere.filter(x => x !== sauber)]; eigen = sauber; }
    benutzt.add(eigen.art);
    aus.push(szenarioAus(v, {
      // Die Zahl der gezeichneten Häuser, nicht die Schätzung, mit der gesucht wurde.
      id: f.art, name: f.name, ziel: f.satz.replace(/; [\d’']+ statt [\d’']+ (?=m[²³])/, `; ${de(eigen.variante.ziffer.erreicht)} statt ${de((aus.find(a => a.figur.art === 'studie')?.fassaden[0].variante ?? v).ziffer.erreicht)} `),
      figur: { art: f.art, name: f.name },
    }, [eigen, ...andere]));
    if (haeltSo) spaeter.push({ zu: aus[aus.length - 1], s: grund0, waende: uebrige(frei), figur: f });
    melden(aus[aus.length - 1]);
  }
  for (const f of v.figurenNicht ?? []) nichtErreicht.push({ id: f.art, name: FIGUR_NAME[f.art], grund: f.grund });
  if (!aus.length) return null;
  // Ein Haus, in dem ein Weg abbricht, ist kein Vorschlag: es steht als Satz da, solange eine Variante ohne diesen Fehler da ist
  // (Zufallsprüfung 25. Dezember: am Winkel stand die Haustür vor dem Flügel).
  const unbegehbar = (a: Szenario) => a.rot.find(b => b.regel === BEGEHBAR_REGEL);
  if (aus.some(haelt)) for (const a of aus.filter(unbegehbar)) {
    aus.splice(aus.indexOf(a), 1);
    nichtErreicht.push({ id: a.id, name: a.name, grund: `nicht begehbar: ${unbegehbar(a)!.ist}` });
  }
  // «Ruhig» heisst es nur, wenn kein Zimmer an der Strasse liegt oder es deutlich die wenigsten hat; sonst ist es der
  // Grundmix am Ort. In Lachen stand «Ruhig empfohlen: 47 Zimmer an der Strasse» (Julians PDF, 19. Dezember).
  const r = aus.find(a => a.id === 'ruhig');
  if (r && !ruhigVerdient(r, aus)) Object.assign(r, AUSGEWOGEN);
  // Eine andere Figur wird nur empfohlen, wenn sie mindestens 90 % der grössten Hauptnutzfläche bringt (Annahme): sonst
  // gewann in Kloten ein Doppelhaus mit der halben Fläche, weil es weniger Zimmer an der Strasse hatte.
  const hnfMax = Math.max(...aus.map(a => a.hnf)), gross = (a: Szenario) => a.figur.art === 'studie' || a.hnf >= 0.9 * hnfMax;
  // Weniger als die Hälfte der verlangten Parkplätze gegen eine Variante mit mehr wiegt schwerer als ein Zimmer an der Strasse (Annahme; Lachen: derselbe
  // Bau mit 9 oder 36 von 51 Plätzen, je nachdem, vor welcher Wohnung der Sitzplatz liegt).
  const ohnePlatz = (a: Szenario) => { const g = a.projekt.garage; return Number(!!g && g.plaetze < g.noetig / 2); };
  // Zuerst, was über einen Vorschlag entscheidet, eines nach dem anderen: keine harte Verletzung, kein Vorbehalt, alle Mindestwerte der Jury, dann die
  // Grösse. Bis zur elften Abnahme sah die Regel die Mindestwerte nicht: an der Kehlhofstrasse 22 in Maur gewann ein Doppelhaus mit Freiraum 0, weil es
  // weniger Zimmer an der Strasse hatte, vor dem Einzelhaus, das alle hält.
  // Geht keine auf, zählt nur, welche am wenigsten verletzt.
  const verfehlt = (a: Szenario) => unterMindestwert(a.fassaden[0].variante)?.length ?? 0, wo = (xs: Szenario[], f: (a: Szenario) => boolean) => (xs.some(f) ? xs.filter(f) : xs);
  // Hält keine alle Mindestwerte, zählen die, die am wenigsten verfehlen.
  const wenigste = (xs: Szenario[]) => { const n = Math.min(...xs.map(verfehlt)); return xs.filter(a => verfehlt(a) === n); };
  const kandidaten = wo(aus.some(haelt) ? wenigste(wo(aus.filter(haelt), a => !vorbehaltVon(a))) : aus, gross);
  const sortiert = [...kandidaten].sort((a, b) => a.rot.length - b.rot.length || Number(!!leerText(a.projekt)) - Number(!!leerText(b.projekt)) || ohnePlatz(a) - ohnePlatz(b) || a.zimmerStrasse - b.zimmerStrasse || b.hnf - a.hnf);
  const e = sortiert[0];
  for (const a of aus) if (a !== e) {
    const teile = [`${a.hnf >= e.hnf ? '+' : '−'}${de(Math.abs(a.hnf - e.hnf))} m² HNF`];
    const dz = zimmerSumme(a.projekt) - zimmerSumme(e.projekt);
    if (Math.round(dz)) teile.push(`${dz > 0 ? '+' : '−'}${de(Math.abs(dz))} Zimmer`);
    const dw = a.wohnungen - e.wohnungen;
    if (dw) teile.push(`${dw > 0 ? '+' : '−'}${Math.abs(dw)} ${Math.abs(dw) === 1 ? 'Wohnung' : 'Wohnungen'}`);
    const ds = a.zimmerStrasse - e.zimmerStrasse;
    if (ds) teile.push(`${Math.abs(ds)} Zimmer ${ds > 0 ? 'mehr' : 'weniger'} an der Strasse`);
    a.gegen = `gegen «${e.name}»: ${teile.join(', ')}`;
  }
  // Der Tausch in einem Satz (Jury: Tim soll ihn sehen); in m², weil die Studie keinen Verkaufspreis kennt (der steht in CALC).
  const mehr = aus.filter(a => a !== e && a.hnf > e.hnf).sort((a, b) => b.hnf - a.hnf)[0];
  const tausch = mehr ? ` «${mehr.name}» brächte ${de(mehr.hnf - e.hnf)} m² Hauptnutzfläche mehr${mehr.zimmerStrasse > e.zimmerStrasse ? `, dafür ${mehr.zimmerStrasse - e.zimmerStrasse} Zimmer mehr an der Strasse` : ''}${mehr.rot.length > e.rot.length ? ` und ${mehr.rot.length - e.rot.length} verletzte Regeln mehr` : ''}; den Wert der Fläche rechnet CALC.` : '';
  const vorbehalt = haelt(e) ? vorbehaltVon(e) : null;
  const grund = `${!haelt(e) ? `Keine Variante geht auf, keine ist empfohlen. Am wenigsten verletzt «${e.name}»: ${woran(e).join(', ')};` : vorbehalt ? `Keine Empfehlung, «${e.name}» steht nur unter Vorbehalt zuerst. ${vorbehalt} Sonst keine verletzte Regel, ${offenText(e.projekt)};` : `«${e.name}» empfohlen: keine verletzte Regel, ${offenText(e.projekt)};`} ${e.zimmerStrasse ? `${e.zimmerStrasse} Zimmer an der Strasse` : 'kein Zimmer an der Strasse'}, ${de(e.hnf)} m² Hauptnutzfläche (Regel: erst keine Verstösse, dann alle Mindestwerte der Jury, dann mindestens die Hälfte der Parkplätze, dann ruhige Zimmer, dann Fläche).${tausch}`;
  const ergebnis: SzenarienErgebnis = { szenarien: aus, empfohlen: haelt(e) && !vorbehalt ? e.id : null, ...(vorbehalt ? { unterVorbehalt: { id: e.id, satz: vorbehalt } } : {}), zuerst: e.id, grund, nichtErreicht };
  if (spaeter.length) o.zwischen?.({ ...ergebnis, laeuft: 'waende' });
  for (const x of spaeter) x.zu.fassaden.push(...waende(x.s, x.waende, x.figur));
  return ergebnis;
}
/** Wie der Grundmix heisst, wo er «Ruhig» nicht verdient. */
const AUSGEWOGEN = { name: 'Ausgewogen', ziel: 'Grundmix 20 % 2.5, 45 % 3.5, 35 % 4.5 Zimmer, Grundriss nach dem Ort' };

/**
 * Was an einem Projekt ohne harte Verletzung noch offen ist, mit Zahl: Parkplätze, Stufen zur Haustür, die übrigen weichen Befunde (sechste Abnahme:
 * «keine verletzte Regel» stand über einem Haus mit 14 Wohnungen und keinem einzigen von 16 Parkplätzen).
 */
export function offenText(p: Pick<Bauprojekt, 'garage' | 'aussen' | 'befunde'>): string {
  const g = p.garage, stufen = (p.aussen?.eingaenge ?? []).reduce((s, e) => s + (e.profil?.treppen ?? []).reduce((t, x) => t + x.stufen, 0), 0), genannt = [...(g && g.plaetze < g.noetig ? [/^Parkplätze/] : []), ...(stufen ? [/^(Weg zum Hauseingang|Stufenloser Zugang)/] : [])];
  const rest = new Set(p.befunde.filter(b => !b.ok && !genannt.some(r => r.test(b.regel))).map(b => b.regel)).size;
  const teile = [...(g && g.plaetze < g.noetig ? [g.plaetze ? `erst ${g.plaetze} von ${g.noetig} Parkplätzen gelöst` : `keiner der ${g.noetig} verlangten Parkplätze gelöst`] : []), ...(stufen ? [`${stufen} Stufen bis zur Haustür`] : [])];
  if (rest) teile.push(`${rest} ${teile.length ? (rest === 1 ? 'weiterer ' : 'weitere ') : ''}${rest === 1 ? 'Punkt' : 'Punkte'} unter «Noch offen»`);
  return teile.length ? `aber offen: ${teile.join(', ')}` : 'und nichts offen';
}
type Gemessen = Pick<Fassade, 'rot' | 'projekt'>;
/** Keine harte Regel verletzt, mindestens eine Wohnung, und die Zeichnungen sind freigegeben. */
export const haelt = (f: Gemessen): boolean => !f.rot.length && f.projekt.wohnungen.length > 0 && f.projekt.freigabe?.frei !== false;
/** Woran es fehlt, in Stichworten: die harten Regeln, und «Zeichnungen», wo nur die Freigabe fehlt. */
const woran = (f: Gemessen): string[] => (f.rot.length ? f.rot.map(b => b.regel) : ['Zeichnungen nicht freigegeben']);

/** Ob die Variante «Ruhig» heissen darf: kein Zimmer an der Strasse, oder höchstens halb so viele wie jede andere. */
export function ruhigVerdient(r: Pick<Szenario, 'zimmerStrasse'>, alle: Pick<Szenario, 'zimmerStrasse'>[]): boolean {
  if (r.zimmerStrasse === 0) return true;
  const andere = alle.filter(a => a !== r);
  return andere.length > 0 && andere.every(a => r.zimmerStrasse * 2 <= a.zimmerStrasse);
}

/**
 * Sonne am Wohnen: je Wohnung die beste Fassade des Wohnraums (Sonnenstunden am 20. März), gemittelt über alle
 * Wohnungen. Vorher zählte die Seite `vorn` des Hauses: bei Grundrissen über Eck liegt das Wohnen an der Stirnseite,
 * `vorn` schaut nach Norden, und die Variante stand mit «Sonne 1 %» da, während die Ort-Tafel 55 bis 91 % nannte
 * (Lachen, Parzelle 151, 19. Dezember).
 * `schatten`: an der Mitte jedes Fensters gemessen, im Schatten der Nachbarhäuser.
 */
export function sonneAmWohnen(p: Pick<Bauprojekt, 'haeuser'>, ort: NonNullable<Variante['ort']>, schatten = false): number | null {
  const werte: number[] = [];
  for (const h of p.haeuser) {
    const { winkel, inLandesnetz } = achsen(h.koerper);
    for (const g of h.grundrisse) for (const w of g.wohnungen) {
      // Hinter einer Loggia zählt die Seite, zu der sie offen ist.
      const fenster = w.raeume.filter(r => r.art === 'wohnen').flatMap(r => r.fenster).map(f => ({ f, w: winkel(f.seite === 'loggia' ? f.blick ?? 'vorn' : f.seite) }));
      if (fenster.length) werte.push(Math.max(...fenster.map(({ f, w: blick }) => (schatten ? besonnung(inLandesnetz([(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2]), blick, ort.sonne.maerz, ort.nachbarhaeuser, Math.max(0, g.geschoss.von) + 1).anteil : sonnenAnteil(blick, ort)))));
    }
  }
  return werte.length ? werte.reduce((a, b) => a + b, 0) / werte.length : null;
}
