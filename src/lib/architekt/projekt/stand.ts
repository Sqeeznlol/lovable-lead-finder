/**
 * Eine Variante, ein Haus (Abnahme 25. Dezember: Lageplan und Schnitt A–A hingen am Grundprojekt, Ansichten, Axonometrie
 * und Grundrisse an der gewählten Karte; an der Kehlhofstrasse 22 in Maur stand oben ein Haus von 18.6 × 14.9 m mit einem
 * Eingang, darunter das empfohlene Doppelhaus mit zweien).
 *
 *   varianteZu   die Variante der Studie mit den Häusern eines Projekts: Umriss, Boden, Gelände, Dach. Sie gehört zu
 *                jedem Szenario und jeder Aussenwand (szenarien.ts), und jede Zeichnung liest nur sie.
 *   empfehlung   welche Variante der Studie zählt: die ausgewogenste, ausser keines ihrer Projekte geht auf.
 *   standVon     was die Seite, der Bericht und das Planset zeigen: Variante, Projekt und Aussenwand zu einer Wahl.
 */
import { ZUGANG_SATZ, zugangGezeichnet } from './ort';
import { bewerten, ausgewogenste, unterMindestwert } from '@/lib/architekt/bewertung';
import { hauptvariante, type Volumenstudie } from '@/lib/architekt/studie';
import { FORM_ANNAHMEN, stehtQuer } from '@/lib/architekt/formen';
import { istFormArt } from '@/lib/architekt/figuren';
import type { FormFigur, Variante } from '@/lib/architekt/typen';
import { dachEintragen } from './dach-eintragen';
import type { Fassade, SzenarienErgebnis, Szenario } from './szenarien';
import type { Bauprojekt, Befund, ProjektErgebnis } from './typen';
import type { ZeilenErgebnis } from './zeile';

/**
 * Lässt das Projekt das oberste Geschoss weg (Lift oder stufenloser Zugang ab fünf Wohnungen, index.ts, szenarien.ts), zählen
 * Flächen, Ziffer und Sätze der Variante es auch nicht mehr: sonst stünde oben ein Attika, das keine Zeichnung zeigt.
 */
function ohneOberstes(v: Variante, neu: Variante): void {
  const weg = v.koerper.flatMap((k, i) => (neu.koerper[i].geschosse.some(g => g.art === 'attika') ? [] : k.geschosse.filter(g => g.art === 'attika')));
  if (!weg.length) return;
  const summe = (f: (g: (typeof weg)[number]) => number) => weg.reduce((s, g) => s + f(g), 0), m3 = summe(g => g.gf * (g.bis - g.von));
  neu.gf -= summe(g => g.gf); neu.innen -= summe(g => g.innen); neu.innenFrei -= summe(g => g.innen - g.anrechenbar); neu.volumen -= m3;
  neu.hnf = v.innen > 0 ? (v.hnf * neu.innen) / v.innen : v.hnf;
  neu.ziffer = { ...neu.ziffer, erreicht: neu.ziffer.erreicht - (neu.ziffer.art === 'AZ' ? summe(g => g.anrechenbar) : m3) };
  if (!neu.koerper.some(k => k.geschosse.some(g => g.art === 'attika'))) {
    neu.satz = `${neu.satz.replace(/ und Attika(, wo das Haus tief genug ist)?/, '').split(':')[0]}: ohne Dachgeschoss und Attika, ${Math.round((neu.ziffer.erreicht / Math.max(1, neu.ziffer.zulaessig)) * 100)} % der ${neu.ziffer.art === 'AZ' ? 'Ausnützung' : 'Baumasse'} sind genutzt.`;
    neu.pruefen = neu.pruefen.filter(x => !x.startsWith('Das Attikageschoss springt'));
  }
}

/** Die Variante zu einem Projekt: seine Häuser, nicht die des Grundprojekts. `figur`: eine andere Figur im selben Baufeld. */
export function varianteZu(v: Variante, p: Bauprojekt, figur?: NonNullable<Variante['figuren']>[number]): Variante {
  const basis: Variante = figur ? { ...v, ...figur.werte, koerper: figur.koerper, ziffer: { ...v.ziffer, erreicht: figur.erreicht } } : v;
  // Jedes Projekt trägt seine eigenen Körper: sonst schriebe das Dach des einen ins andere.
  for (const h of p.haeuser) h.koerper = { ...h.koerper };
  const koerper = basis.koerper.map(k => p.haeuser.find(h => Math.hypot(h.koerper.mitte[0] - k.mitte[0], h.koerper.mitte[1] - k.mitte[1]) < 0.01)?.koerper ?? { ...k });
  const neu: Variante = { ...basis, koerper, pruefen: [...basis.pruefen] };
  ohneOberstes(basis, neu);
  dachEintragen(neu, p);
  const form = figur && istFormArt(figur.art) ? figur as FormFigur : null;
  if (figur) {
    neu.bewertung = bewerten(neu, { alsGebaeude: !!form });
    // Was die Studie über das Haus des Grundprojekts sagte, stimmt für die andere Figur nicht mehr (gedruckte Nachweise, 1. Januar 2027: 19 statt 21 % überbaut).
    neu.pruefen = neu.pruefen.map(x => x.replace(/überbaut sind \d+ % des Grundstücks/, `überbaut sind ${Math.round((neu.grundflaeche / neu.grundstueckM2) * 100)} % des Grundstücks`));
  }
  if (form) neu.annahmen = neu.annahmen.map(x => (x.titel === 'Grundriss der Häuser' ? { ...x, wert: `${form.rechtecke.length === 2 ? 'zwei' : 'drei'} Rechtecke ${stehtQuer(form.rechtecke) ? (form.rechtecke.length === 2 ? 'quer zueinander' : 'aneinander, eines quer') : 'Stirn an Stirn, quer versetzt'}: ${form.rechtecke.map(r => `${r.laenge.toLocaleString('de-CH', { maximumFractionDigits: 1 })} × ${r.tiefe.toLocaleString('de-CH', { maximumFractionDigits: 1 })} m`).join(' und ')}`, herkunft: { art: 'annahme', quelle: FORM_ANNAHMEN.quelle } } : x));
  const zugang = zugangGezeichnet((p.aussen?.eingaenge ?? []).filter(e => e.weg && !e.an).map(e => e.weg![e.weg!.length - 1]), v.baufeld.grenze, v.baufeld.grundstueck);
  if (zugang && neu.setzung) neu.setzung = neu.setzung.map(x => (ZUGANG_SATZ.test(x) ? zugang : x));
  return neu;
}

type Rechnung = { studie: Volumenstudie; projekte: ProjektErgebnis[]; szenarien: (SzenarienErgebnis | null)[]; /** Quartiererhaltungszonen: das gezeichnete Haus je Variante (zeile.ts). */ zeilen?: (ZeilenErgebnis | null)[] };

/**
 * Harte Verletzungen des gezeichneten Hauses in den Quartiererhaltungszonen; null, wo die Variante nicht dazugehört. Ohne
 * Zeichnung (noch gesucht, oder kein Grundriss gefunden) ist keine verletzt: das Volumen hält das Recht, und die Seite sagt,
 * dass der Grundriss fehlt.
 */
function rotInHuelle(e: Rechnung, v: Variante): Befund[] | null {
  if (!v.planKoerper) return null;
  const z = e.zeilen?.find(x => x?.variante === v.art) ?? null;
  return z && !('grund' in z) ? z.befunde.filter(b => b.hart && !b.ok) : [];
}

/** Ob eine Variante der Studie ein Projekt ohne harte Verletzung hat. */
function gehtAuf(e: Rechnung, v: Variante): boolean {
  const huelle = rotInHuelle(e, v);
  if (huelle) return !huelle.length;
  const i = e.studie.varianten.indexOf(v), sz = e.szenarien[i];
  // Unter Vorbehalt (Abstände nicht gelesen) geht sie auf, empfohlen ist sie nicht.
  if (sz) return sz.empfohlen != null || !!sz.unterVorbehalt;
  const p = e.projekte[i];
  return !!p && !('grund' in p) && !p.befunde.some(b => b.hart && !b.ok) && p.freigabe?.frei !== false;
}

/**
 * Die Variante der Studie, die zählt. Geht keines ihrer Projekte auf (harte Verletzung oder kein Grundriss), eine andere,
 * die aufgeht, «Maximal» zuletzt; geht keine auf, bleibt die ausgewogenste, und die Seite sagt es oben.
 */
export function empfohleneVariante(e: Rechnung): Variante | null {
  const h = hauptvariante(e.studie);
  if (!h) return h;
  const gut = e.studie.varianten.filter((v): v is Variante => !('grund' in v) && !v.vorbehalt && v.art !== 'zustimmung' && gehtAuf(e, v)), rang = new Map(gut.map(v => [v, rangVon(e, v)]));
  // Ohne Vorbehalt vor mit Vorbehalt, auch «Maximal»; sonst ist «Maximal» die obere Grenze und nur dann gemeint, wenn nichts anderes aufgeht.
  const wahl = gut.some(v => v.art !== 'maximal' && rang.get(v)! < 2) ? gut.filter(v => v.art !== 'maximal') : gut.some(v => rang.get(v)! < 2) ? gut.filter(v => rang.get(v)! < 2) : gut.filter(v => v.art !== 'maximal');
  const best = Math.min(...wahl.map(v => rang.get(v)!)), oben = wahl.filter(v => rang.get(v) === best);
  const da = oben.includes(h) ? h : ausgewogenste(oben) ?? gut[0] ?? h, voll = gut.find(v => v.art === 'maximal');
  return voll && da !== voll && rang.get(voll)! <= (rang.get(da) ?? 2) && hnfVon(e, da) > 0 && hnfVon(e, voll) >= VIEL_MEHR * hnfVon(e, da) ? voll : da;
}
/**
 * Bringt «Maximal» so viel Mal die Nutzfläche der übrigen Varianten, ist jene nicht die obere Grenze, sondern das Haus für die Parzelle: am Hang ging das übliche
 * im Plan nicht auf und wurde klein (zwölfte Abnahme: 351 m² empfohlen neben zulässigen 980; 3 von 213 Empfehlungen). Annahme.
 */
export const VIEL_MEHR = 1.25;
/** Gezeichnete Hauptnutzfläche der Variante im zuerst gezeigten Projekt; 0, solange keines dasteht. */
const hnfVon = (e: Rechnung, v: Variante): number => { const s = e.szenarien[e.studie.varianten.indexOf(v)]; return s?.szenarien.find(q => q.id === s.zuerst)?.hnf ?? 0; };
/** 0: empfohlen und über allen Mindestwerten der Jury; 1: empfohlen; 2: nur unter Vorbehalt. */
function rangVon(e: Rechnung, v: Variante): 0 | 1 | 2 {
  const s = e.szenarien[e.studie.varianten.indexOf(v)], x = s?.szenarien.find(q => q.id === s.zuerst);
  return s?.unterVorbehalt ? 2 : x && unterMindestwert(x.fassaden[0].variante) ? 1 : 0;
}

export interface Stand {
  /** Die Variante der Studie, zu der die Wahl gehört; die Reiter «Realistisch», «Maximal». */
  basis: Volumenstudie['varianten'][number];
  /** Was jede Zeichnung zeigt; null, wo die Variante sich nicht rechnen lässt. */
  variante: Variante | null;
  szenarien: SzenarienErgebnis | null;
  szenario: Szenario | null;
  fassade: Fassade | null;
  projekt: Bauprojekt | null;
  /** Kein Projekt: warum. */
  grund: string | null;
}

/** Die Wahl in der Adresse (`&variante=`): «realistisch», «realistisch.doppel» oder «realistisch.doppel.holz». */
export const wahlText = (art: string, szenario?: string | null, wand?: string | null) => [art, szenario, szenario ? wand : null].filter(Boolean).join('.');

/** Variante, Projekt und Aussenwand zu einer Wahl; ohne gültige Wahl die Empfehlung. */
export function standVon(e: Rechnung, wahl?: string | null): Stand | null {
  if (!e.studie.varianten.length) return null;
  const [art, id, wand] = (wahl ?? '').split('.');
  const h = empfohleneVariante(e), basis = e.studie.varianten.find(x => x.art === art) ?? h ?? e.studie.varianten[0];
  const i = e.studie.varianten.indexOf(basis);
  if ('grund' in basis) return { basis, variante: null, szenarien: null, szenario: null, fassade: null, projekt: null, grund: basis.grund };
  const sz = e.szenarien[i] ?? null, szenario = sz ? sz.szenarien.find(x => x.id === id) ?? sz.szenarien.find(x => x.id === sz.zuerst) ?? sz.szenarien[0] : null;
  if (szenario) {
    const fassade = szenario.fassaden.find(f => f.art === wand) ?? szenario.fassaden[0];
    return { basis, variante: fassade.variante, szenarien: sz, szenario, fassade, projekt: fassade.projekt, grund: null };
  }
  const p = e.projekte[i] ?? null;
  return { basis, variante: basis, szenarien: sz, szenario: null, fassade: null, projekt: p && !('grund' in p) ? p : null, grund: p && 'grund' in p ? p.grund : p ? null : 'Kein Bauprojekt gerechnet.' };
}

/** Der Vorbehalt oben, wo die Abstände nur angenommen sind: keine Variante heisst dann «empfohlen»; null sonst. */
export function vorbehaltOben(e: Rechnung): string | null {
  const h = empfohleneVariante(e);
  return (h && e.szenarien[e.studie.varianten.indexOf(h)]?.unterVorbehalt?.satz) ?? null;
}

/** Was oben steht, wenn die Empfehlung nicht aufgeht: ein Satz mit den Regeln; null, wenn sie aufgeht. */
export function gehtNichtAuf(e: Rechnung): string | null {
  const h = empfohleneVariante(e);
  // Steht erst das erste geprüfte Haus da (szenarien.ts, `laeuft`) oder rechnet eine Variante noch, ist nichts verglichen: weder empfohlen noch verworfen.
  if (!h || gehtAuf(e, h) || e.szenarien.some(s => s?.laeuft === 'varianten') || e.studie.varianten.some(v => 'grund' in v && v.laeuft)) return null;
  const huelle = rotInHuelle(e, h);
  if (huelle) return `Keine Variante geht auf; keine ist empfohlen: ${huelle.map(b => `${b.regel} (${b.ist}; verlangt ${b.soll})`).join('; ')}.`;
  const s = standVon(e, h.art);
  if (!s?.projekt) return `Keine Variante geht auf: ${s?.grund ?? 'kein Grundriss, der alle Mindestmasse hält'}`;
  const rot = s.projekt.befunde.filter(b => b.hart && !b.ok);
  // Was die Freigabe der Zeichnungen fand, soweit es keine der roten Regeln schon sagt (Wege, Wohnen und Gelände stehen in beiden).
  const nur = (s.projekt.freigabe?.gruende ?? []).filter(g => !rot.length || g.regel === 'dach' || g.regel === 'schnitt' || g.regel === 'loggiatuer' || g.regel === 'bild' || g.regel === 'modell' || g.regel === 'rampe' || g.regel === 'boeschung' || g.regel === 'schutz').map(g => g.satz);
  return `Keine Variante geht auf; keine ist empfohlen. Gezeigt ist die mit den wenigsten Verletzungen${s.szenario ? `, «${s.szenario.name}»` : ''}: ${[rot.map(b => `${b.regel} (${b.ist}; verlangt ${b.soll})`).join('; ') + (rot.length ? '.' : ''), ...nur].filter(Boolean).join(' ')}`;
}
