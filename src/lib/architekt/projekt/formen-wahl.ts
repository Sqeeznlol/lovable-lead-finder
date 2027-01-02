/**
 * Welches Haus mit einer Form das heutige ersetzt (docs/hausformen.md, Abschnitte 4 und 7). Die Suche (formen.ts) liefert einige Dutzend Umrisse; was davon ein
 * Haus ist, sagt erst der Plan. Der Reihe nach, zuerst für Versatz und Flügel, dann für die Häuser mit Trakt gegen deren Sieger:
 *
 *   Probe        ein Regelgeschoss je Umriss, für die besten dazu das Geschoss unter dem Dach: ohne Gelände, Wege und Parkplätze
 *   Plan         die besten ganz, wie jede Variante der Studie, am gezeichneten Haus nachgemessen
 *   Regel        mindestens so viel Hauptnutzfläche wie das heutige Haus, und nirgends schlechter (`woranEsFehlt`)
 *   Wahl         bis 3 % weniger Fläche zuerst der bessere Wohnungsmix, dann Strasse, Sonne und Nachbarn (`naechsteForm`)
 *   Freigabe     jede Zeichnung nachgemessen; die erste, die frei ist, gilt
 *
 * Alles ist gezählt (`FORM_GRENZEN`), nichts hängt an der Uhr. Gewinnt keine, bleibt das heutige Haus, und jede Form steht mit ihrem Grund da.
 */
import type { Baukoerper, FormFigur, Variante } from '@/lib/architekt/typen';
import { FORM_ANNAHMEN, FORM_GRENZEN, FORM_GRENZEN_DREI, FORM_GRENZEN_TRAKT, fugeRuecken, gliederung, stirnKuerzen, type Vorrat } from '@/lib/architekt/formen';
import { formMitMassen, hauptseiteFuer } from '@/lib/architekt/volumen';
import { FIGUR_NAME, mitTrakt, type FormArt } from '@/lib/architekt/figuren';
import { unterMindestwert } from '@/lib/architekt/bewertung';
import { bauprojekt } from './index';
import { ERDE_GENAU } from './aussen';
import { istGast } from './gast';
import { WEG } from './weg';
import { abstandVorbehalt, BODEN_RUECKEN, bodenVersetzt, freigabeMessen, haelt, hausPlanen, sonneAmWohnen, szenarioAus, SZENARIEN, zielVerfehlt, type Fassade, type Nachher, type NichtErreicht, type SzenarienErgebnis, type SzenarienRecht, type Szenario, type Vorgabe } from './szenarien';
import { standVon } from './stand';
import { WOHNUNG_GROSS } from './teilen';
import { WANDAUFBAUTEN, wandDicke, type WandArt } from './wand';

/** Woran sich eine Form misst: das Haus, das heute empfohlen ist, mit seiner Aussenwand. Geht heute keines auf, hält sie nur die Regeln. */
export interface Massstab {
  hnf: number; offenePlaetze: number; ohneAussenraum: number; unterMindestwert: number; groessteWohnung: number;
  /** Die Fläche der Empfehlung selbst: `hnf` ist mehr, wo «Maximal» mehr bringt; Sätze nennen diese (Kehlhofstrasse 22: 439 neben einer Karte mit 438). */
  gezeigt?: number;
  wand: WandArt;
  /** Ob das heutige Haus nur unter Vorbehalt dasteht: dann darf es auch die Form. */
  vorbehalt: boolean;
  /** Variante und Szenario des heutigen Hauses; null, wo keines aufgeht. */
  wahl: string | null;
  /** Sein Wohnungsmix: unter Formen mit fast gleich viel Fläche gewinnt die, die ihm näher ist (`mixFehler`). */
  mix?: Mix;
}
type Mix = Fassade['projekt']['mix'];

const de = (n: number, s = 0) => n.toLocaleString('de-CH', { minimumFractionDigits: s, maximumFractionDigits: s });
const offenePlaetze = (f: Pick<Fassade, 'projekt'>) => { const g = f.projekt.aussen?.park ?? f.projekt.garage; return g ? Math.max(0, g.noetig - g.plaetze) : 0; };
const ohneAussenraum = (f: Pick<Fassade, 'projekt'>) => f.projekt.wohnungen.filter(w => !w.aussenplatz && !(w.balkon > 0)).length;
const groessteWohnung = (f: Pick<Fassade, 'projekt'>) => Math.max(0, ...f.projekt.wohnungen.map(w => w.hnf));
const verfehlt = (f: Pick<Fassade, 'variante'>) => unterMindestwert(f.variante)?.length ?? 0;

/**
 * Das heutige Haus als Massstab: die Empfehlung über alle Varianten. Bringt ein anderes Haus, das ebenso hält, mehr Fläche («Maximal»), zählt dessen
 * Fläche: eine Form ersetzt nie ein Haus, neben dem ein grösseres dasteht.
 */
export function massstabVon(e: Parameters<typeof standVon>[0]): Massstab {
  const s = standVon(e), f = s?.fassade, sz = s?.szenarien;
  const geht = !!f && !!sz && (sz.empfohlen != null || !!sz.unterVorbehalt) && haelt(f);
  if (!geht) return { hnf: 0, offenePlaetze: Infinity, ohneAussenraum: Infinity, unterMindestwert: Infinity, groessteWohnung: Infinity, wand: f?.art ?? 'putz', vorbehalt: false, wahl: null };
  const vorbehalt = sz.empfohlen == null;
  const maximal = e.szenarien.flatMap((x, i) => (e.studie.varianten[i].art === 'maximal' && !('grund' in e.studie.varianten[i]) && x?.empfohlen ? [x.szenarien.find(q => q.id === x.empfohlen)!.hnf] : []));
  return { hnf: Math.max(f.hnf, ...maximal), gezeigt: f.hnf, offenePlaetze: offenePlaetze(f), ohneAussenraum: ohneAussenraum(f), unterMindestwert: verfehlt(f), groessteWohnung: groessteWohnung(f), wand: f.art, vorbehalt, wahl: [s.basis.art, s.szenario!.id].join('.'), mix: f.projekt.mix };
}

/** Was einer Form gegenüber dem heutigen Haus fehlt, als Satzteil; null: sie ersetzt es, sobald ihre Zeichnungen frei sind. */
export function woranEsFehlt(f: Fassade, m: Massstab, vorbehalt: string | null = null): string | null {
  if (f.hnf < m.hnf - 0.05) return `${de(f.hnf)} statt ${de(m.hnf)} m² Hauptnutzfläche`;
  if (f.rot.length) return f.rot.map(b => `${b.regel} (${b.ist})`).join('; ');
  const p = offenePlaetze(f), a = ohneAussenraum(f), u = unterMindestwert(f.variante) ?? [], g = groessteWohnung(f);
  if (p > m.offenePlaetze + 1) return `${p} Parkplätze bleiben offen, beim Haus ohne Form ${m.offenePlaetze}`;
  if (a > m.ohneAussenraum) return `${a} ${a === 1 ? 'Wohnung' : 'Wohnungen'} ohne Aussenraum`;
  if (u.length > m.unterMindestwert) return u.join('; ');
  if (g > Math.max(WOHNUNG_GROSS, m.groessteWohnung) + 0.5) return `eine Wohnung mit ${de(g)} m²`;
  if (vorbehalt && !m.vorbehalt) return vorbehalt;
  return null;
}
/**
 * Ein Haus mit Trakt, das kaum mehr Fläche bringt (bis `MIX_SPIEL`), aber mehr Wohnungen an den Rändern des Mixes hat (bis 1.5, ab 6.5 Zimmern), ist kein
 * Gewinn: seine Zimmer hängen an einer Wohnung, die schon gross genug war (l-uster-3 in der Messung: zweimal 6.5 statt 5.5 Zimmer für 1.7 m²).
 */
export function schlechtererMix(f: Fassade, m: Massstab): string | null {
  if (!m.mix || f.hnf > m.hnf * (1 + MIX_SPIEL)) return null;
  const rand = (x: Mix) => x.reduce((t, y) => t + (y.zimmer <= 1.5 || y.zimmer >= 6.5 ? y.anzahl : 0), 0) / Math.max(1, x.reduce((t, y) => t + y.anzahl, 0));
  return rand(f.projekt.mix) > rand(m.mix) + 0.1 ? `kaum mehr Fläche, aber ${f.projekt.mix.filter(y => y.zimmer <= 1.5 || y.zimmer >= 6.5).map(y => `${y.anzahl} × ${de(y.zimmer, 1)} Zimmer`).join(', ')}` : null;
}
/** Ersetzt die Form das heutige Haus? Die Freigabe muss gemessen sein. */
export function formErsetzt(s: Szenario, m: Massstab, vorbehalt: string | null = s.projekt.vorbehalt ?? null): { ja: boolean; warum: string | null } {
  const f = s.fassaden[0], warum = woranEsFehlt(f, m, vorbehalt) ?? (f.projekt.freigabe?.frei ? null : f.projekt.freigabe?.gruende[0]?.satz ?? 'Die Zeichnungen sind nicht freigegeben.');
  return { ja: !warum, warum };
}

/** Die Teile einer Form ohne Gelände, nur mit den Geschossen der Probe. */
function probeKoerper(f: FormFigur, mitDach: boolean) {
  return f.koerper.slice(0, f.rechtecke.length).map(k => {
    const { graben: _g, gelaendeSpanne: _s, gelaendeUeberEg: _u, ...rest } = k, voll = k.geschosse.filter(g => g.art === 'voll'), regel = voll[1] ?? voll[0];
    return { ...rest, kote: null, geschosse: [{ ...regel, name: '1. Obergeschoss' }, ...(mitDach ? k.geschosse.filter(g => g.art === 'attika') : [])] };
  });
}
/**
 * Was ein Umriss ungefähr hergibt, m² Hauptnutzfläche der Teile: ein Regelgeschoss mal Vollgeschosse, mit `mitDach` dazu das Geschoss unter dem Dach
 * (am Plan gerechnet, an Bülach auf 2 % genau). 0: kein Plan.
 */
export function probeplan(v: Variante, f: FormFigur, recht: SzenarienRecht | undefined, wand: WandArt, mitDach = false, s: Vorgabe = SZENARIEN[0]): number {
  const koerper = probeKoerper(f, mitDach), voll = Math.max(...f.koerper.map(k => k.geschosse.filter(g => g.art === 'voll').length));
  const p = bauprojekt({ ...v, koerper, ort: v.ort ? { ...v.ort, gelaende: null } : v.ort, baufeld: { ...v.baufeld, grenze: [] } }, recht, { wand: wandDicke(WANDAUFBAUTEN[wand]), mix: s.mix, ohneOrtMuster: s.ohneOrtMuster, zimmerMax: s.zimmerMax, mixGewicht: s.mixGewicht, kernKosten: s.kernKosten, probe: true, geschosse: voll });
  if ('grund' in p || p.haeuser.length < koerper.length) return 0;
  return p.haeuser.reduce((t, h) => t + h.grundrisse.reduce((u, g) => u + (g.geschoss.art === 'attika' ? 1 : voll) * g.wohnungen.reduce((x, w) => x + w.hnf, 0), 0), 0);
}

/** Die Form zu einem Sieger: sie steht nicht immer in `Variante.formen`, weil ihre Masse nachgestellt sein können. */
const FIGUR = new WeakMap<Szenario, Planung>();
export interface FormenErgebnis {
  /** Die Form, die das heutige Haus ersetzt; null, wo keine alles hält. */
  szenario: Szenario | null;
  nicht: NichtErreicht[];
  gezaehlt: { formen: number; proben: number; plaene: number; /** Geschosse in allen Plänen zusammen: ein hohes Haus kostet mehr als ein kleines. */ geschosse: number; freigaben: number };
}

/** Ab wann zwei Formen gleich viel Fläche haben (Anteil, Julian: dann entscheidet, was man von der Strasse aus sieht). */
export const GLEICH_VIEL = 0.01;
/** Bis zu so viel weniger Fläche gewinnt die Form mit dem besseren Wohnungsmix (Anteil; Auftrag vom 2. Januar 2027: an der Lindengartenstrasse 6 hatten fünf von neun Wohnungen 1.5 Zimmer). */
export const MIX_SPIEL = 0.03;
/**
 * Wie schlecht ein Wohnungsmix ist, 0 bis 2: der Anteil der Wohnungen mit 1.5 Zimmern und weniger und mit 6.5 und mehr, dazu halb, wie weit er vom Mix des
 * heutigen Hauses liegt. Auf Zehntel gerundet: eine Wohnung mehr oder weniger in einem grossen Haus entscheidet nichts.
 */
export function mixFehler(mix: Mix, heute: Mix | undefined): number {
  const n = (m: Mix) => Math.max(1, m.reduce((t, x) => t + x.anzahl, 0)), anteil = (m: Mix, z: number) => m.reduce((t, x) => t + (x.zimmer === z ? x.anzahl : 0), 0) / n(m);
  const rand = mix.reduce((t, x) => t + (x.zimmer <= 1.5 || x.zimmer >= 6.5 ? x.anzahl : 0), 0) / n(mix);
  const weit = heute?.length ? [...new Set([...mix, ...heute].map(x => x.zimmer))].reduce((t, z) => t + Math.abs(anteil(mix, z) - anteil(heute, z)), 0) / 2 : 0;
  return Math.round((rand + weit / 2) * 10) / 10;
}
/**
 * Von den gehaltenen Formen die nächste zur Freigabe: bis `MIX_SPIEL` weniger Fläche zuerst der Mix, unter gleich gutem Mix bis `GLEICH_VIEL` weniger der
 * Ort. `bisher`: unter diesen gibt es einen Boden. Was von ihnen ohne Rücksicht auf den Mix gewonnen hätte, kostet der bessere Mix keine Fläche
 * (2. Januar 2027, l-maur-7 in der Messung: 281.8 statt 287.2 m²).
 */
export function naechsteForm<T extends { f: Pick<Fassade, 'hnf' | 'projekt'> }>(da: T[], heute: Mix | undefined, ordnung: (a: T, b: T) => number, bisher: (x: T) => boolean = () => false): T {
  const gross = (l: T[], spiel: number) => { const max = Math.max(...l.map(x => x.f.hnf)); return l.filter(x => x.f.hnf >= max * (1 - spiel)); };
  const alt = da.filter(bisher), boden = alt.length ? gross(alt, GLEICH_VIEL).sort(ordnung)[0].f.hnf : 0;
  const nah = gross(da, MIX_SPIEL).filter(x => x.f.hnf >= boden - 0.05), fehler = nah.map(x => mixFehler(x.f.projekt.mix, heute)), best = Math.min(...fehler);
  return gross(nah.filter((_, i) => fehler[i] === best), GLEICH_VIEL).sort(ordnung)[0];
}

/**
 * Von gleich grossen Formen zuerst die, die man von der Strasse aus gegliedert sieht; dann die mit mehr Sonne am Wohnen (ab fünf Hundertsteln), dann
 * die, deren Teile so gross sind wie die Häuser nebenan.
 */
function reihenfolge(v: Variante, recht: SzenarienRecht | undefined): (a: Planung, b: Planung) => number {
  const nachbar = recht?.hausform?.laenge ?? null;
  const sieht = (x: Planung) => Number(gliederung(x.figur.rechtecke, v.ort?.laerm ?? null).strasse >= FORM_ANNAHMEN.versatzVon - 1e-6);
  const sonne = (x: Planung) => (v.ort ? Math.round((sonneAmWohnen(x.f.projekt, v.ort, true) ?? 0) * 20) : 0);
  const koernung = (x: Planung) => (nachbar == null ? 0 : x.figur.rechtecke.reduce((t, r) => t + Math.abs(r.laenge - nachbar), 0) / x.figur.rechtecke.length);
  return (a, b) => sieht(b) - sieht(a) || sonne(b) - sonne(a) || Math.round(koernung(a) - koernung(b)) || b.f.hnf - a.f.hnf;
}
interface Planung { figur: FormFigur; f: Fassade; mix: Vorgabe }

/** Ob der Flügel ein halbes Geschoss tiefer steht: derselbe Umriss, ein anderes Haus. */
const halbe = (f: FormFigur) => f.koerper.some(k => k.erschliessung?.rolle === 'gast' && k.erschliessung.halb);
/** Dieselben Teile an derselben Stelle. */
const gleich = (a: FormFigur, b: FormFigur) => a.art === b.art && halbe(a) === halbe(b) && a.rechtecke.every((r, i) => { const q = b.rechtecke[i]; return Math.abs(r.laenge - q.laenge) + Math.abs(r.tiefe - q.tiefe) + Math.hypot(r.mitte[0] - q.mitte[0], r.mitte[1] - q.mitte[1]) < 0.05; });

/** Hauptnutzfläche der Teile der Form, ohne die übrigen Häuser der Parzelle. */
const teileHnf = (x: FormFigur, f: Fassade): number => f.projekt.haeuser.filter(h => x.koerper.slice(0, x.rechtecke.length).some(k => Math.hypot(h.koerper.mitte[0] - k.mitte[0], h.koerper.mitte[1] - k.mitte[1]) < 0.01)).reduce((t, h) => t + h.grundrisse.reduce((u, g) => u + g.wohnungen.reduce((y, w) => y + w.hnf, 0), 0), 0);
/** So nah an die nötige Fläche muss die Erwartung kommen, damit sich ein ganzer Plan lohnt (sie irrt sich um einige Hundertstel). */
const KNAPP = 0.96;

/** Was sich am Hang und am Zugang löst, wenn der Boden höher oder tiefer liegt oder Treppenhaus und Wohnen die Seite wechseln. */
const AM_GELAENDE = /^(Erdarbeit am Zugang|Stufenloser Zugang|Zugang zum Haus|Loggien und Fenster über dem Erdreich|Untergeschoss)/;
/** So weit müsste der Boden höher (positiv) oder tiefer liegen, damit Keller, Erdarbeit und Stufen aufgehen, Meter; 0: daran liegt es nicht; null: es ist mehr, als er rücken darf. */
function bodenRuck(f: Fassade): number | null {
  const keller = f.projekt.recht?.find(x => x.regel === 'Untergeschoss' && !x.ok), ein = f.projekt.aussen?.eingaenge ?? [];
  const tief = Math.max(0, ...ein.map(e => (e.erde?.ab ?? 0) - WEG.ab)), hoch = Math.max(0, ...ein.map(e => (e.erde?.auf ?? 0) - WEG.auf));
  const stufen = ein.map(e => { const q = e.profil?.punkte; return q?.length ? e.profil!.treppen.reduce((t, x) => t + x.hoehe, 0) * Math.sign(q[q.length - 1].z - q[0].z) : 0; }).reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a), 0);
  const um = keller ? -(keller.ist - keller.soll) - 0.03 : Math.max(tief, hoch) > ERDE_GENAU ? (tief > hoch ? tief + 0.02 : -hoch - 0.02) : stufen;
  return Math.abs(um) <= BODEN_RUECKEN ? um : null;
}
/** So viel Baumasse zu viel nimmt eine kürzere Form; mehr wäre ein anderes Haus (Annahme). */
const MASSE_KUERZEN = 0.06;
/**
 * Dieselbe Form anders geplant, höchstens drei Arten: liegt es am Gelände, mit dem Boden höher oder tiefer (alle Teile gleich viel), dann mit dem
 * Treppenhaus auf der anderen Seite (erst im Teil, an dem es liegt, dann in beiden); fehlen Parkplätze, mit grösseren Wohnungen, die weniger davon
 * brauchen; fehlt ein Aussenraum, mit dem Treppenhaus auf der anderen Seite, dann mit der Fuge einen Viertelmeter daneben; ist eine Wohnung zu gross, mit mehr Gewicht auf dem Wohnungsmix, dann mit einer Fuge, die bis 0.5 m rückt.
 */
export function nachgestellt(figur: FormFigur, f: Fassade, m: Massstab): { figur: FormFigur; mix?: Vorgabe }[] {
  if (!f.rot.length && offenePlaetze(f) > m.offenePlaetze + 1) return ['familien', 'zimmer'].map(id => ({ figur, mix: SZENARIEN.find(s => s.id === id)! }));
  if (!f.rot.length && groessteWohnung(f) > Math.max(WOHNUNG_GROSS, m.groessteWohnung)) {
    // Ein, zwei Meter zu viel (Uster: 152 m²) nimmt die Fuge: der Teil mit der grossen Wohnung wird kürzer, der andere länger, die Stirnen bleiben stehen.
    const gross = f.projekt.wohnungen.reduce((a, w) => (w.hnf > a.hnf ? w : a)).haus, h = f.projekt.haeuser.find(x => x.name === gross), teil = figur.koerper.slice(0, figur.rechtecke.length).findIndex(k => h && Math.hypot(h.koerper.mitte[0] - k.mitte[0], h.koerper.mitte[1] - k.mitte[1]) < 0.01);
    // Ein halber Meter Haus sind rund sechs Quadratmeter Wohnung; fehlt mehr, lohnen die Pläne nicht.
    const zuviel = groessteWohnung(f) - Math.max(WOHNUNG_GROSS, m.groessteWohnung), kuerzer = teil < 0 || figur.rechtecke.length > 2 || zuviel > 6 ? [] : [0.25, 0.5].flatMap(um => { const g = formMitMassen(figur, fugeRuecken(figur.rechtecke, teil ? um : -um)); return g ? [{ figur: g }] : []; });
    return [{ figur, mix: { ...SZENARIEN[0], mixGewicht: 3, kernKosten: 0.1 } }, ...kuerzer];
  }
  // Am Hang zählt zur Baumasse auch, was unter dem Erdgeschoss bis zum Boden steht: fehlen ein paar Hundertstel, wird der längere Teil an seiner freien Stirn kürzer.
  const masse = f.projekt.recht?.find(x => x.regel === 'Baumasse' && !x.ok), zuViel = masse ? masse.ist / masse.soll - 1 : 0;
  if (masse && zuViel <= MASSE_KUERZEN && figur.rechtecke.length === 2 && f.rot.every(b => b.regel === 'Baumasse' || AM_GELAENDE.test(b.regel))) {
    const g = formMitMassen(figur, stirnKuerzen(figur.rechtecke, zuViel + 0.005));
    return g ? [{ figur: g }] : [];
  }
  const gelaende = f.rot.length > 0 && f.rot.every(b => AM_GELAENDE.test(b.regel));
  if (!gelaende && !(f.rot.length === 0 && ohneAussenraum(f) > m.ohneAussenraum)) return [];
  const mit = (tun: (k: Baukoerper, i: number) => Baukoerper): FormFigur => ({ ...figur, koerper: figur.koerper.map((k, i) => (i < figur.rechtecke.length ? tun(k, i) : k)) }), wenden = (k: Baukoerper) => ({ ...k, vorn: (k.vorn ?? hauptseiteFuer(k.richtung)) + Math.PI });
  const um = gelaende && figur.koerper.every(k => k.kote != null) ? bodenRuck(f) : 0;
  if (um == null) return [];
  const namen = f.rot.map(b => b.ist).join(' ');
  // Fehlt einer Wohnung der Aussenraum, nimmt ihr oft nur das Dach oder die Fuge den Platz: einen Viertelmeter daneben geht er auf (Uster: 14.5 + 24.0 m
  // mit zwei Wohnungen ohne, 14.75 + 23.75 m mit einer wie heute).
  const rueckt = gelaende || figur.rechtecke.length > 2 ? [] : [0.25, -0.25].flatMap(x => { const g = formMitMassen(figur, fugeRuecken(figur.rechtecke, x)); return g ? [{ figur: g }] : []; });
  const einer = figur.art === 'versatz' && f.rot.length ? ['A', 'B'].findIndex((n, i) => new RegExp(`\\b(Haus )?${n}\\b`).test(namen) && i < figur.rechtecke.length) : -1;
  return [...(um ? [{ figur: mit(k => bodenVersetzt(k, um)) }] : []), ...(einer >= 0 ? [{ figur: mit((k, i) => (i === einer ? wenden(k) : k)) }] : []), { figur: mit(wenden) }, ...rueckt];
}

/** Geschosse, lange Häuser mehrfach: ein Geschoss von 30 m rechnet so lange wie zwei von 15. */
const aufwand = (f: FormFigur) => Math.round(f.koerper.reduce((t, k) => t + k.geschosse.length * Math.max(1, k.laenge / GESCHOSS_LANG), 0));
const GESCHOSS_LANG = 15;

/** Fast dieselbe Form: gleiche Tiefen, jeder Teil höchstens 1.5 m daneben. */
const aehnlich = (a: FormFigur, b: FormFigur) => a.art === b.art && halbe(a) === halbe(b) && a.rechtecke.every((r, i) => Math.abs(r.tiefe - b.rechtecke[i].tiefe) < 0.05 && Math.hypot(r.mitte[0] - b.rechtecke[i].mitte[0], r.mitte[1] - b.rechtecke[i].mitte[1]) < 1.5);

/** Die grössten zuerst, aber von fast gleichen erst je eine: sonst füllen Geschwister derselben Form die ganze Auswahl. */
export function verschiedene<T extends { f: FormFigur; wert: number }>(xs: T[]): T[] {
  const erst: T[] = [], rest: T[] = [];
  for (const x of xs.filter(y => y.wert > 0).sort((a, b) => b.wert - a.wert)) (erst.some(y => aehnlich(x.f, y.f)) ? rest : erst).push(x);
  return [...erst, ...rest];
}

/** Sucht unter den Formen der Variante die, die das heutige Haus ersetzt. */
export function formenPruefen(v: Variante, recht: SzenarienRecht | undefined, m: Massstab, nachher?: Nachher): FormenErgebnis {
  const G = FORM_GRENZEN, gezaehlt = { formen: v.formen?.length ?? 0, proben: 0, plaene: 0, geschosse: 0, freigaben: 0 }, grund0 = SZENARIEN[0];
  const warum = new Map<FormArt, { rang: number; grund: string }>();
  // Je Art bleibt der Grund der Form stehen, die am weitesten kam.
  const merken = (art: FormArt, rang: number, grund: string) => { const da = warum.get(art); if (!da || rang > da.rang) warum.set(art, { rang, grund }); };
  for (const x of v.formenNicht ?? []) merken(x.art, 0, x.grund);
  const versuch = <T,>(tun: () => T): T | null => { try { return tun(); } catch { return null; } };
  const geplant: Planung[] = [];
  let sieger: Planung | null = null;
  const vorbehaltVon = (f: Fassade) => abstandVorbehalt(recht) ?? f.projekt.vorbehalt ?? null, beste = () => Math.max(m.hnf, sieger?.f.hnf ?? 0, ...geplant.map(y => y.f.hnf));
  const plane = (figur: FormFigur, s: Vorgabe = grund0): { f: Fassade; fehlt: string | null } | null => {
    gezaehlt.plaene++; gezaehlt.geschosse += aufwand(figur);
    const f = versuch(() => hausPlanen(v, recht, s, m.wand, figur, { nachher }));
    // Flügel und Trakt haben kein eigenes Treppenhaus; ein Plan, der ihm eines gibt, ist ein anderes Haus als das gesuchte.
    const eigene = f && f.projekt.haeuser.some(h => istGast(h.koerper) && h.grundrisse.some(g => g.kerne.length > 0));
    if (!f || eigene || f.projekt.haeuser.length < figur.koerper.length) { merken(figur.art, 2, `${figur.satz.split(';')[0]}: kein Grundriss, der alle Mindestmasse hält`); return null; }
    const fehlt = woranEsFehlt(f, m, vorbehaltVon(f)) ?? (mitTrakt(figur.art) ? schlechtererMix(f, m) : null);
    if (fehlt) merken(figur.art, f.hnf >= m.hnf - 0.05 ? 4 + f.hnf / 1e5 : 3 + f.hnf / 1e5, `${figur.satz.split(';')[0]}: ${fehlt}`); else geplant.push({ figur, f, mix: s });
    return { f, fehlt };
  };
  /** Was die übrigen Häuser der Parzelle beitragen, m²; null, bis ein Plan es zeigt. */
  let feste: number | null = v.formen?.some(f => f.koerper.length > f.rechtecke.length) ? null : 0;
  /** Formen, die am stufenlosen Zugang scheiterten, über alle Arten. */
  let ohneStufen = 0;
  /** Was die Freigabe sperrte. */
  const gesperrt: FormFigur[] = [];
  const alte = familie(x => !mitTrakt(x), G), trakte = familie(x => mitTrakt(x) && x !== 'dreiteilig', FORM_GRENZEN_TRAKT), drei = familie(x => x === 'dreiteilig', FORM_GRENZEN_DREI), familien = [alte, trakte, drei];
  const nichtErreicht = (ausser: FormArt | null) => [...warum].filter(([art]) => art !== ausser).map(([art, x]): NichtErreicht => ({ id: art, name: FIGUR_NAME[art], grund: x.grund.replace(/\.$/, '') }));
  const hintan = (figur: FormFigur) => { for (const f of familien) f.hintan(figur); };

  /** Proben, Pläne und Nachstellen für einen Teil der Arten, mit eigenem Vorrat: was eine neue Art versucht, nimmt keiner anderen einen Plan weg. */
  function familie(nur: (art: FormArt) => boolean, G: Vorrat) {
    const formen = (v.formen ?? []).filter(f => nur(f.art)).slice(0, G.proben).map(f => { gezaehlt.proben++; return { f, wert: versuch(() => probeplan(v, f, recht, m.wand)) ?? 0 }; });
    for (const x of formen) if (!x.wert) merken(x.f.art, 1, `${x.f.satz.split(';')[0]}: kein Grundriss, der alle Mindestmasse hält`);
    // Die Suche misst Flächen, der Plan braucht Breiten: bei den besten rückt die Fuge, und die Probe zeigt, wo die Wohnungen aufgehen.
    // Geht gar keine auf, rückt sie bei den grössten: dort fehlt oft nur ein halber Meter.
    const gehtAuf = verschiedene(formen), naechste = gehtAuf.length ? gehtAuf : verschiedene(formen.map((f, i) => ({ f: f.f, wert: formen.length - i })));
    for (const x of naechste.slice(0, G.feiner)) for (const um of FORM_ANNAHMEN.rucke) {
      const f = versuch(() => formMitMassen(x.f, fugeRuecken(x.f.rechtecke, um)));
      if (!f || formen.some(y => gleich(y.f, f))) continue;
      gezaehlt.proben++;
      formen.push({ f, wert: versuch(() => probeplan(v, f, recht, m.wand)) ?? 0 });
    }
    // Das Regelgeschoss allein verwechselt Häuser, unter deren Dach viel oder nichts Platz hat: die besten einmal mit Dach.
    const arten = new Set(formen.filter(x => x.wert > 0).map(x => x.f.art)), jeArt = [...arten].map(art => verschiedene(formen.filter(x => x.f.art === art)));
    const wartend = jeArt.flatMap(x => x.slice(0, Math.ceil(G.genauer / jeArt.length))).map(x => { gezaehlt.proben++; return { f: x.f, wert: versuch(() => probeplan(v, x.f, recht, m.wand, true)) ?? 0 }; }).filter(x => x.wert > 0).sort((a, b) => b.wert - a.wert);
    // Wie viel vom Probeplan im ganzen Haus bleibt (Eingang, Lift, Dach), lernt die Suche je Art aus den Plänen dieser Parzelle: so nimmt eine Art, deren
    // Probe zu viel verspricht, der anderen nicht die Pläne weg.
    const bleibt = new Map<FormArt, number[]>(), anteil = (art: FormArt) => { const x = bleibt.get(art); return x ? Math.max(...x) : 1; };
    let plaene = 0, geschosse = 0, nachgeplant = 0, nachGeschosse = 0;
    const knapp: { figur: FormFigur; f: Fassade }[] = [];
    // Woran eine Form am Gelände, an den Wegen oder an den Parkplätzen scheitert, scheitern meist auch die, die fast gleich dastehen: erst kommen andere.
    // Scheitern fünf Formen einer Art an derselben Regel (am stufenlosen Zugang drei: die Strasse liegt für alle gleich hoch), liegt es an der Parzelle,
    // nicht an der Form: dann sucht diese Art nicht weiter. Ein Trakt fragt nach drei solchen Häusern ohne ihn nur noch einmal.
    const jeRegel = new Map<string, number>(), zaehlen = (art: FormArt, f: Fassade) => { for (const b of f.rot) { const n = `${art}|${b.regel}`, z = (jeRegel.get(n) ?? 0) + 1; jeRegel.set(n, z); const zugang = b.regel === 'Stufenloser Zugang' && ++ohneStufen; if (z === (zugang ? (mitTrakt(art) && zugang > 3 ? 1 : 3) : 5) && !geplant.some(y => y.figur.art === art)) for (const y of wartend.splice(0)) if (y.f.art !== art) wartend.push(y); } };
    return {
      hintan: (figur: FormFigur) => { for (const y of wartend) if (aehnlich(figur, y.f)) y.wert *= 0.92; },
      planen: () => {
        while (plaene < G.plaene && geschosse < G.geschosse) {
          // Drei Pläne je Art, danach nur, was das heutige Haus und die beste bisher erreichen kann.
          // Ein Haus mit Trakt misst sich von Anfang an: seine Probe verspricht eher zu viel, und jeder Plan kostet so viel wie drei Proben.
          const lohnt = wartend.filter(x => ((!mitTrakt(x.f.art) || feste == null) && (bleibt.get(x.f.art)?.length ?? 0) < 3) || x.wert * anteil(x.f.art) + (feste ?? 0) >= KNAPP * beste());
          if (!lohnt.length) {
            for (const x of wartend) if (!bleibt.has(x.f.art)) merken(x.f.art, 2 + x.wert / 1e5, `${x.f.satz.split(';')[0]}: brächte nach der Probe rund ${de(x.wert + (feste ?? 0))} statt ${de(beste())} m² Hauptnutzfläche`);
            return;
          }
          const x = lohnt.reduce((p, q) => { const np = bleibt.has(p.f.art), nq = bleibt.has(q.f.art); return np !== nq ? (np ? q : p) : q.wert * anteil(q.f.art) > p.wert * anteil(p.f.art) ? q : p; });
          wartend.splice(wartend.indexOf(x), 1);
          plaene++; geschosse += aufwand(x.f);
          const erst = plane(x.f);
          if (erst) feste = erst.f.hnf - teileHnf(x.f, erst.f);
          bleibt.set(x.f.art, [...(bleibt.get(x.f.art) ?? []), erst ? teileHnf(x.f, erst.f) / x.wert : 0.7]);
          if (erst?.fehlt && erst.f.hnf >= m.hnf - 0.05) { knapp.push({ figur: x.f, f: erst.f }); hintan(x.f); zaehlen(x.f.art, erst.f); }
        }
      },
      // Genug Fläche, aber eine Sache fehlt: nachgestellt, statt verworfen, wo es mehr brächte als die beste bisher.
      nachstellen: () => {
        for (const x of knapp.splice(0).sort((p, q) => q.f.hnf - p.f.hnf)) for (const w of nachgestellt(x.figur, x.f, m)) {
          if (nachgeplant >= G.nachgestellt || nachGeschosse >= G.nachGeschosse || ((geplant.length || sieger) && x.f.hnf <= beste())) break;
          nachgeplant++; nachGeschosse += aufwand(w.figur);
          if (plane(w.figur, w.mix)?.fehlt === null) break;
        }
      },
    };
  }
  // Die grösste zuerst; was fast gleich gross ist, entscheiden Wohnungsmix und Ort (`naechsteForm`). Hält keine die Freigabe, plant die Suche mit dem
  // Rest ihres Vorrats weiter, diesmal nur am heutigen Haus gemessen.
  const ordnung = reihenfolge(v, recht);
  const suche = (fs: typeof familien, freigaben: number) => {
    const bisher = sieger, bis = gezaehlt.freigaben + freigaben;
    for (let neu = true; neu && sieger === bisher;) {
      const vorher = gezaehlt.plaene;
      for (const f of fs) { f.planen(); f.nachstellen(); }
      while (sieger === bisher && geplant.length && gezaehlt.freigaben < bis) {
        // Nur, was die Freigabe sperrte: wem im ersten Plan drei Parkplätze fehlten, der geht mit grösseren Wohnungen auf (Kloten: 1'615 m², gewählt wurden 1'462).
        const scheu = (x: Planung) => gesperrt.some(y => aehnlich(x.figur, y)), da = geplant.some(x => !scheu(x)) ? geplant.filter(x => !scheu(x)) : geplant;
        const x = naechsteForm(bisher ? [...da, bisher] : da, m.mix, ordnung, y => !mitTrakt(y.figur.art));
        // Was schon gewonnen hat, ist nur mit mehr Fläche oder besserem Mix zu schlagen.
        if (x === bisher) { geplant.length = 0; return; }
        geplant.splice(geplant.indexOf(x), 1);
        gezaehlt.freigaben++;
        versuch(() => freigabeMessen(x.f, recht));
        if (x.f.projekt.freigabe?.frei) { sieger = x; break; }
        gesperrt.push(x.figur); hintan(x.figur);
        merken(x.figur.art, 5, `${x.figur.satz.split(';')[0]}: ${x.f.projekt.freigabe?.gruende[0]?.satz ?? 'die Zeichnungen liessen sich nicht prüfen'}`);
      }
      neu = gezaehlt.plaene > vorher;
    }
  };
  // Erst Versatz und Flügel bis zum Sieger, dann die Trakte gegen ihn: so verliert keine Parzelle durch sie ihre Form oder Fläche (2. Januar 2027, l-maur-5
  // in der Messung: ein Winkelhaus mit 749 m² stand da, bevor der Flügel mit 764 m² fertig gesucht war).
  suche([alte], FORM_GRENZEN.freigaben);
  const erster = sieger as Planung | null;
  geplant.length = 0;
  suche([trakte, drei], FORM_GRENZEN_TRAKT.freigaben);
  if (!sieger) return { szenario: null, nicht: nichtErreicht(null), gezaehlt };
  const { figur, f }: Planung = sieger;
  if (erster && erster !== sieger) merken(erster.figur.art, 6, `${erster.figur.satz.split(';')[0]}: ${de(erster.f.hnf)} statt ${de(f.hnf)} m² Hauptnutzfläche`);
  const nicht = nichtErreicht(figur.art);
  // Die Zahl der gezeichneten Häuser, nicht die Schätzung, mit der gesucht wurde.
  const ziel = figur.satz.replace(/; [\d’']+ statt [\d’']+ m[²³] \(/, `; ${de(f.hnf)}${m.hnf ? ` statt ${de(m.gezeigt ?? m.hnf)}` : ''} m² Hauptnutzfläche (`);
  const szenario = szenarioAus(v, { id: figur.art, name: figur.name, ziel, figur: { art: figur.art, name: figur.name } }, [f]);
  FIGUR.set(szenario, sieger);
  return { szenario, nicht, gezaehlt };
}

/** Dieselbe Form in den beiden anderen Aussenwänden: sie ändern nichts an der Wahl und kommen zuletzt. */
export function formWaende(v: Variante, recht: SzenarienRecht | undefined, e: FormenErgebnis, nachher?: Nachher): FormenErgebnis {
  const s = e.szenario, da = s && FIGUR.get(s);
  if (!s || !da) return e;
  const { figur, mix } = da;
  const andere = (Object.keys(WANDAUFBAUTEN) as WandArt[]).filter(a => a !== s.fassaden[0].art).flatMap(a => { try { const f = hausPlanen(v, recht, mix, a, figur, { nachher }); return f && f.projekt.haeuser.length === figur.koerper.length ? [freigabeMessen(f, recht)] : []; } catch { return []; } });
  return { ...e, szenario: { ...s, fassaden: [...s.fassaden, ...andere] } };
}

/** Die Szenarien, deren Grund ein Ziel nennt (`zielVerfehlt`); die übrigen Einträge sind Figuren. */
const ZIELE: string[] = ['maximal', 'zimmer', 'familien'];
/** Das Ergebnis der Variante mit der Form darin: gewinnt sie, ist sie empfohlen, und der Satz nennt beide Zahlen. */
export function mitForm(e: SzenarienErgebnis, f: FormenErgebnis, m: Massstab): SzenarienErgebnis {
  const s = f.szenario, grundmix = e.szenarien.find(x => x.id === 'ruhig')?.projekt;
  // Gemessen waren die Ziele am Haus ohne Form. Was die Form erreicht, ist erreichbar (Abnahme 1. Januar 2027, Lindengartenstrasse 6: «nicht mehr als 5 Wohnungen»
  // neben einem empfohlenen Haus mit 9).
  const offen = s && grundmix ? e.nichtErreicht.filter(x => !ZIELE.includes(x.id) || zielVerfehlt(x.id, s.projekt, grundmix) != null) : e.nichtErreicht;
  const nichtErreicht = [...offen, ...f.nicht.filter(x => !offen.some(y => y.id === x.id))];
  if (!s) return { ...e, nichtErreicht };
  const heute = e.szenarien.find(x => x.id === e.zuerst), satz = `«${s.name}» empfohlen: ${de(s.hnf)}${m.hnf ? ` statt ${de(m.gezeigt ?? m.hnf)}` : ''} m² Hauptnutzfläche`;
  const vorbehalt = e.unterVorbehalt && { id: s.id, satz: e.unterVorbehalt.satz };
  // Der Unterschied der Zahlen, wie sie auf den Karten stehen: 423 gegen 429 sind 6, auch wenn es ungerundet 5.3 sind.
  const um = (x: Szenario) => Math.round(x.hnf) - Math.round(s.hnf);
  const gegen = (x: Szenario) => `gegen «${s.name}»: ${um(x) >= 0 ? '+' : '−'}${de(Math.abs(um(x)))} m² HNF${x.wohnungen !== s.wohnungen ? `, ${x.wohnungen > s.wohnungen ? '+' : '−'}${Math.abs(x.wohnungen - s.wohnungen)} ${Math.abs(x.wohnungen - s.wohnungen) === 1 ? 'Wohnung' : 'Wohnungen'}` : ''}`;
  return {
    ...e, szenarien: [...e.szenarien.map(x => ({ ...x, gegen: gegen(x) })), s], empfohlen: vorbehalt ? null : s.id, ...(vorbehalt ? { unterVorbehalt: vorbehalt } : {}), zuerst: s.id,
    grund: `${satz}${heute && m.hnf ? ` («${heute.name}»)` : ''}; ${s.ziel.split(';')[0]}. Ein Haus mit einer Form ist nur empfohlen, wenn es mindestens gleich viel Fläche bringt, keine Regel verletzt und höchstens einen Parkplatz mehr offen lässt.`,
    nichtErreicht,
  };
}
