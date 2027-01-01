/**
 * Welches Haus mit einer Form das heutige ersetzt (docs/hausformen.md, Abschnitt 4). Die Suche (formen.ts) liefert bis zu dreissig Umrisse; was
 * davon ein Haus ist, sagt erst der Plan. Der Reihe nach:
 *
 *   Probe        ein Regelgeschoss je Umriss, für die besten dazu das Geschoss unter dem Dach: ohne Gelände, Wege und Parkplätze
 *   Plan         die acht besten ganz, wie jede Variante der Studie, am gezeichneten Haus nachgemessen
 *   Regel        mindestens so viel Hauptnutzfläche wie das heutige Haus, und nirgends schlechter (`woranEsFehlt`)
 *   Freigabe     jede Zeichnung nachgemessen; die erste, die frei ist, gilt
 *
 * Alles ist gezählt (`FORM_GRENZEN`), nichts hängt an der Uhr. Gewinnt keine, bleibt das heutige Haus, und jede Form steht mit ihrem Grund da.
 */
import type { FormFigur, Variante } from '@/lib/architekt/typen';
import { FORM_ANNAHMEN, FORM_GRENZEN, gliederung } from '@/lib/architekt/formen';
import { FIGUR_NAME, type FormArt } from '@/lib/architekt/figuren';
import { unterMindestwert } from '@/lib/architekt/bewertung';
import { bauprojekt } from './index';
import { abstandVorbehalt, freigabeMessen, haelt, hausPlanen, sonneAmWohnen, szenarioAus, SZENARIEN, type Fassade, type Nachher, type NichtErreicht, type SzenarienErgebnis, type SzenarienRecht, type Szenario, type Vorgabe } from './szenarien';
import { standVon } from './stand';
import { WOHNUNG_GROSS } from './teilen';
import { WANDAUFBAUTEN, wandDicke, type WandArt } from './wand';

/** Woran sich eine Form misst: das Haus, das heute empfohlen ist, mit seiner Aussenwand. Geht heute keines auf, hält sie nur die Regeln. */
export interface Massstab {
  hnf: number; offenePlaetze: number; ohneAussenraum: number; unterMindestwert: number; groessteWohnung: number;
  wand: WandArt;
  /** Ob das heutige Haus nur unter Vorbehalt dasteht: dann darf es auch die Form. */
  vorbehalt: boolean;
  /** Variante und Szenario des heutigen Hauses; null, wo keines aufgeht. */
  wahl: string | null;
}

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
  return { hnf: Math.max(f.hnf, ...maximal), offenePlaetze: offenePlaetze(f), ohneAussenraum: ohneAussenraum(f), unterMindestwert: verfehlt(f), groessteWohnung: groessteWohnung(f), wand: f.art, vorbehalt, wahl: [s.basis.art, s.szenario!.id].join('.') };
}

/** Was einer Form gegenüber dem heutigen Haus fehlt, als Satzteil; null: sie ersetzt es, sobald ihre Zeichnungen frei sind. */
export function woranEsFehlt(f: Fassade, m: Massstab, vorbehalt: string | null = null): string | null {
  if (f.hnf < m.hnf - 0.05) return `${de(f.hnf)} statt ${de(m.hnf)} m² Hauptnutzfläche`;
  if (f.rot.length) return f.rot.map(b => `${b.regel} (${b.ist})`).join('; ');
  const p = offenePlaetze(f), a = ohneAussenraum(f), u = unterMindestwert(f.variante) ?? [], g = groessteWohnung(f);
  if (p > m.offenePlaetze + 1) return `${p} Parkplätze bleiben offen, beim heutigen Haus ${m.offenePlaetze}`;
  if (a > m.ohneAussenraum) return `${a} ${a === 1 ? 'Wohnung' : 'Wohnungen'} ohne Aussenraum`;
  if (u.length > m.unterMindestwert) return u.join('; ');
  if (g > Math.max(WOHNUNG_GROSS, m.groessteWohnung) + 0.5) return `eine Wohnung mit ${de(g)} m²`;
  if (vorbehalt && !m.vorbehalt) return vorbehalt;
  return null;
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
  const p = bauprojekt({ ...v, koerper, ort: v.ort ? { ...v.ort, gelaende: null } : v.ort, baufeld: { ...v.baufeld, grenze: [] } }, recht, { wand: wandDicke(WANDAUFBAUTEN[wand]), mix: s.mix, ohneOrtMuster: s.ohneOrtMuster, zimmerMax: s.zimmerMax, mixGewicht: s.mixGewicht, kernKosten: s.kernKosten });
  if ('grund' in p || p.haeuser.length < koerper.length) return 0;
  return p.haeuser.reduce((t, h) => t + h.grundrisse.reduce((u, g) => u + (g.geschoss.art === 'attika' ? 1 : voll) * g.wohnungen.reduce((x, w) => x + w.hnf, 0), 0), 0);
}

export interface FormenErgebnis {
  /** Die Form, die das heutige Haus ersetzt; null, wo keine alles hält. */
  szenario: Szenario | null;
  nicht: NichtErreicht[];
  gezaehlt: { formen: number; proben: number; plaene: number; freigaben: number };
}

/** Ab wann zwei Formen gleich viel Fläche haben (Anteil, Julian: dann entscheidet, was man von der Strasse aus sieht). */
export const GLEICH_VIEL = 0.01;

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
interface Planung { figur: FormFigur; f: Fassade }

/** Sucht unter den Formen der Variante die, die das heutige Haus ersetzt. */
export function formenPruefen(v: Variante, recht: SzenarienRecht | undefined, m: Massstab, nachher?: Nachher): FormenErgebnis {
  const G = FORM_GRENZEN, gezaehlt = { formen: v.formen?.length ?? 0, proben: 0, plaene: 0, freigaben: 0 }, grund0 = SZENARIEN[0];
  const warum = new Map<FormArt, { rang: number; grund: string }>();
  // Je Art bleibt der Grund der Form stehen, die am weitesten kam.
  const merken = (art: FormArt, rang: number, grund: string) => { const da = warum.get(art); if (!da || rang > da.rang) warum.set(art, { rang, grund }); };
  for (const x of v.formenNicht ?? []) merken(x.art, 0, x.grund);
  const versuch = <T,>(tun: () => T): T | null => { try { return tun(); } catch { return null; } };
  const formen = (v.formen ?? []).slice(0, G.proben).map(f => { gezaehlt.proben++; return { f, wert: versuch(() => probeplan(v, f, recht, m.wand)) ?? 0 }; });
  for (const x of formen) if (!x.wert) merken(x.f.art, 1, `${x.f.satz.split(';')[0]}: kein Grundriss, der alle Mindestmasse hält`);
  // Das Regelgeschoss allein verwechselt Häuser, unter deren Dach viel oder nichts Platz hat: die besten einmal mit Dach.
  const mitDach = formen.filter(x => x.wert > 0).sort((a, b) => b.wert - a.wert).slice(0, G.genauer).map(x => { gezaehlt.proben++; return { f: x.f, wert: versuch(() => probeplan(v, x.f, recht, m.wand, true)) ?? 0 }; }).sort((a, b) => b.wert - a.wert);
  const geplant: Planung[] = [];
  const vorbehaltVon = (f: Fassade) => abstandVorbehalt(recht) ?? f.projekt.vorbehalt ?? null;
  const plane = (figur: FormFigur, s: Vorgabe = grund0): Fassade | null => {
    gezaehlt.plaene++;
    const f = versuch(() => hausPlanen(v, recht, s, m.wand, figur, { nachher }));
    // Der Flügel hat kein eigenes Treppenhaus; ein Plan, der ihm eines gibt, ist ein anderes Haus als das gesuchte.
    const eigene = f && figur.art === 'fluegel' && f.projekt.haeuser.some(h => h.koerper.erschliessung?.rolle === 'gast' && h.grundrisse.some(g => g.kerne.length > 0));
    if (!f || eigene || f.projekt.haeuser.length < figur.koerper.length) { merken(figur.art, 2, `${figur.satz.split(';')[0]}: kein Grundriss, der alle Mindestmasse hält`); return null; }
    const fehlt = woranEsFehlt(f, m, vorbehaltVon(f));
    if (fehlt) merken(figur.art, f.hnf >= m.hnf - 0.05 ? 4 + f.hnf / 1e5 : 3 + f.hnf / 1e5, `${figur.satz.split(';')[0]}: ${fehlt}`); else geplant.push({ figur, f });
    return f;
  };
  for (const x of mitDach) { if (gezaehlt.plaene >= G.plaene) break; plane(x.f); }
  // Die grösste zuerst; was bis ein Hundertstel weniger hat, gilt als gleich gross, dann entscheidet der Ort.
  const offen = [...geplant].sort((a, b) => b.f.hnf - a.f.hnf), ordnung = reihenfolge(v, recht);
  let sieger: Planung | null = null;
  while (!sieger && offen.length && gezaehlt.freigaben < G.freigaben) {
    const gleich = offen.filter(x => x.f.hnf >= offen[0].f.hnf * (1 - GLEICH_VIEL)).sort(ordnung), x = gleich[0];
    offen.splice(offen.indexOf(x), 1);
    gezaehlt.freigaben++;
    versuch(() => freigabeMessen(x.f, recht));
    if (x.f.projekt.freigabe?.frei) sieger = x; else merken(x.figur.art, 5, `${x.figur.satz.split(';')[0]}: ${x.f.projekt.freigabe?.gruende[0]?.satz ?? 'die Zeichnungen liessen sich nicht prüfen'}`);
  }
  const nicht = [...warum].filter(([art]) => art !== sieger?.figur.art).map(([art, x]): NichtErreicht => ({ id: art, name: FIGUR_NAME[art], grund: x.grund.replace(/\.$/, '') }));
  if (!sieger) return { szenario: null, nicht, gezaehlt };
  const { figur, f } = sieger;
  // Die Zahl der gezeichneten Häuser, nicht die Schätzung, mit der gesucht wurde.
  const ziel = figur.satz.replace(/; [\d’']+ statt [\d’']+ m[²³] \(/, `; ${de(f.hnf)}${m.hnf ? ` statt ${de(m.hnf)}` : ''} m² Hauptnutzfläche (`);
  return { szenario: szenarioAus(v, { id: figur.art, name: figur.name, ziel, figur: { art: figur.art, name: figur.name } }, [f]), nicht, gezaehlt };
}

/** Dieselbe Form in den beiden anderen Aussenwänden: sie ändern nichts an der Wahl und kommen zuletzt. */
export function formWaende(v: Variante, recht: SzenarienRecht | undefined, e: FormenErgebnis, nachher?: Nachher): FormenErgebnis {
  const s = e.szenario, figur = s && v.formen?.find(f => f.koerper.every((k, i) => { const h = s.fassaden[0].variante.koerper[i]; return h && Math.hypot(h.mitte[0] - k.mitte[0], h.mitte[1] - k.mitte[1]) < 0.01 && Math.abs(h.laenge - k.laenge) < 0.01 && Math.abs(h.tiefe - k.tiefe) < 0.01; }));
  if (!s || !figur) return e;
  const andere = (Object.keys(WANDAUFBAUTEN) as WandArt[]).filter(a => a !== s.fassaden[0].art).flatMap(a => { try { const f = hausPlanen(v, recht, SZENARIEN[0], a, figur, { nachher }); return f && f.projekt.haeuser.length === figur.koerper.length ? [freigabeMessen(f, recht)] : []; } catch { return []; } });
  return { ...e, szenario: { ...s, fassaden: [...s.fassaden, ...andere] } };
}

/** Das Ergebnis der Variante mit der Form darin: gewinnt sie, ist sie empfohlen, und der Satz nennt beide Zahlen. */
export function mitForm(e: SzenarienErgebnis, f: FormenErgebnis, m: Massstab): SzenarienErgebnis {
  const nichtErreicht = [...e.nichtErreicht, ...f.nicht.filter(x => !e.nichtErreicht.some(y => y.id === x.id))], s = f.szenario;
  if (!s) return { ...e, nichtErreicht };
  const heute = e.szenarien.find(x => x.id === e.zuerst), satz = `«${s.name}» empfohlen: ${de(s.hnf)}${m.hnf ? ` statt ${de(m.hnf)}` : ''} m² Hauptnutzfläche`;
  const vorbehalt = e.unterVorbehalt && { id: s.id, satz: e.unterVorbehalt.satz };
  const gegen = (x: Szenario) => `gegen «${s.name}»: ${x.hnf >= s.hnf ? '+' : '−'}${de(Math.abs(x.hnf - s.hnf))} m² HNF${x.wohnungen !== s.wohnungen ? `, ${x.wohnungen > s.wohnungen ? '+' : '−'}${Math.abs(x.wohnungen - s.wohnungen)} ${Math.abs(x.wohnungen - s.wohnungen) === 1 ? 'Wohnung' : 'Wohnungen'}` : ''}`;
  return {
    ...e, szenarien: [...e.szenarien.map(x => ({ ...x, gegen: gegen(x) })), s], empfohlen: vorbehalt ? null : s.id, ...(vorbehalt ? { unterVorbehalt: vorbehalt } : {}), zuerst: s.id,
    grund: `${satz}${heute && m.hnf ? ` («${heute.name}»)` : ''}; ${s.ziel.split(';')[0]}. Ein Haus mit einer Form ersetzt das heutige nur mit mindestens gleich viel Fläche, ohne verletzte Regel und mit höchstens einem offenen Parkplatz mehr.`,
    nichtErreicht,
  };
}
