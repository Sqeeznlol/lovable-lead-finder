/**
 * Dürfen die Zeichnungen einer Variante gezeigt werden? (25. Dezember, nach der vierten Abnahme: ein Planset zeigte beim
 * Doppelhaus einen anderen First als die Seite, vor Loggien lag Erde, im Schnitt fehlte eine Decke. Eine Weiche für alle
 * Parzellen hielt darum auch die richtigen Zeichnungen zurück.)
 *
 * Gemessen wird am fertigen Projekt, und zwar an den Flächen, Linien und Zahlen, die Seite, Planset und Bericht zeichnen
 * (`ansichtenVon`, `schnittA`, `schnittB`, `deckenVon`, `daecherImSchnitt`, `axonometrie`, `dachaufsicht`, Räume und Möbel des
 * Grundrisses), nie an dem, was der Planer sich vornahm (`gestalt`, Befunde):
 *
 *   dach       je Haus dasselbe Dach in Plan, Ansichten, beiden Schnitten, Axonometrie, Dachaufsicht und Planset: geneigt oder
 *              flach, First, Traufe, Neigung, Richtung des Firsts; die Kote am First nennt den gezeichneten First;
 *              zusammengebaute Häuser tragen beide ein Schrägdach oder beide ein Flachdach
 *   erde       vor Loggia und Glas liegt das Gelände höchstens 0.15 m über dem Boden
 *   loggiatuer jede Glastür zur Loggia ist mindestens 1.90 m hoch
 *   wege       Küche, Aussenraum und jeder Raum sind mit Möbeln erreichbar
 *   wohnen     Wohnen höchstens das Anderthalbfache seines Masses
 *   schnitt    unter und über jedem Geschoss liegt eine Decke oder das Dach, jede Wand steht auf und reicht bis hinauf
 *              und keine Schnittlinie läuft mehr als 1 m in einer Wand entlang, in keinem Haus, das sie quert
 *   bild       jede Öffnung, jeder Balkon und jede Loggia auf einer Schnittlinie steht im Schnitt, jedes Dachteil in der Axonometrie,
 *              jedes Fenster und jede Lukarne des Plans in der Ansicht, die Rampe im Boden, unter keinem Haus Luft, vor keinem Fenster die Mauer
 *              des angebauten Hauses, das Ende eines Balkons oder seine Stütze (bildpruefung.ts, eigene Rechnung)
 *   weg        jeder Weg liegt in ganzer Breite auf dem eigenen Land, mit Höhenprofil und begrenzter Erdarbeit (aussenpruefung.ts)
 *   rampe      Zufahrt und Rampe sind befahrbar, die Garage liegt unter dem Boden (aussenpruefung.ts)
 *   boeschung  keine Böschung steiler als 1:1 ohne gezeichnete Stützmauer (aussenpruefung.ts)
 *   recht      Ziffer, Wohnanteil, Familienbonus, Grenz- und Gebäudeabstand, Höhe und Baumasse des gezeichneten Hauses halten
 *              (rechtspruefung.ts, eigene Rechnung)
 *   leer       in jedem Vollgeschoss eine Wohnung, zusammen höchstens 5 % der Hauptnutzfläche «nicht geplant»
 *   mauer      die gezeichneten Stützmauern stimmen mit einer frischen Suche überein, in jeder Zeichnung (mauerpruefung.ts)
 *   modell     das fertige 3D-Modell zeigt dasselbe Haus wie die Ansichten (modellpruefung.ts: Strahlen auf die Datei)
 *   schutz     auf der Parzelle steht kein im Kernzonenplan bezeichnetes Gebäude: dort wird kein Neubau gezeigt
 *
 * Das Ergebnis hängt am Projekt (`Bauprojekt.freigabe`), gesetzt in szenarien.ts und plan.ts. Wo es fehlt, ist nichts frei
 * (huelle-frei.ts). Toleranzen: Zeichnungen runden auf Zentimeter; 5 cm sieht man im Massstab 1:200 nicht (0.25 mm, Annahme).
 */
import { achseDurch, daecherImSchnitt, geschosseImSchnitt, hausZu, type Achse } from '@/components/architekt/schnitt-daten';
import type { Punkt } from './geometrie';
import { SCHUTZ_SATZ } from './schutz';
import type { Baukoerper, Variante } from './typen';
import { aussenPruefen } from './aussenpruefung';
import { axoWidersprueche, bildAusTeilen, dachplanWidersprueche, fundamentWidersprueche, garageImSchnitt, glasWidersprueche, mauernInAnsicht, messstand, planGegenAnsicht, schnittWidersprueche } from './bildpruefung';
import { DACH_AUFBAU } from './anbau-raeume';
import { ansichtenVon, bodenBei, fassadeLage, type Ansicht } from './projekt/ansicht';
import { axonometrie, gegenueber } from './projekt/axonometrie';
import { wegeImHaus } from './projekt/begehbar';
import { dachaufsicht, VORDACH_DACH } from './projekt/dach';
import { DACHRAND } from './projekt/hoehe';
import { achsen } from './projekt';
import { bauteillisten, deckenVon, SCHNITT_B_RAND, schnittA, schnittB, type SchnittB } from './projekt/schnitt-b';
import { mauernPruefen } from './mauerpruefung';
import { modellWidersprueche } from './modellpruefung';
import { glb } from './projekt/gltf';
import { schnittbild } from './projekt/schnittbild';
import { treppenVon } from './projekt/gast';
import { gruppenVon, versatzVon } from './projekt/sprache';
import { saalAb } from './projekt/teilen';
import type { Bauprojekt, Haus } from './projekt/typen';

export type FreigabeRegel = 'dach' | 'erde' | 'loggiatuer' | 'wege' | 'wohnen' | 'schnitt' | 'schutz' | 'bild' | 'weg' | 'rampe' | 'recht' | 'boeschung' | 'leer' | 'modell' | 'mauer';
export interface FreigabeGrund { regel: FreigabeRegel; satz: string }
export interface Freigabe { frei: boolean; gruende: FreigabeGrund[] }

export const FREIGABE = { hoehe: 0.05, neigung: 1, richtung: 3, erde: 0.15, tuer: 1.9, wand: 1 } as const;
const zahl = (n: number) => n.toFixed(2), rel = (z: number) => `${z < -0.005 ? '−' : '+'}${Math.abs(z).toFixed(2)}`;
const GRAD = 180 / Math.PI;

/** Das Dach eines Hauses, wie eine Zeichnung es zeigt; Höhen über seinem Erdgeschossboden. Null: diese Zeichnung zeigt es nicht. */
export interface DachBild { bild: string; geneigt: boolean; /** First, beim Flachdach die oberste Decke. */ oben: number | null; traufe?: number | null; neigung?: number | null; /** Richtung des Firsts, 0 bis 180 Grad. */ richtung?: number | null }

const egVon = (h: Haus) => h.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')?.geschoss.von ?? 0;
const grad = (v: readonly [number, number]) => ((Math.atan2(v[1], v[0]) * GRAD) % 180 + 180) % 180;
/** Die Linie auf der höchsten Höhe: ihre Länge entlang der ersten Koordinate. */
const breiteOben = (q: [number, number][], z: number) => { const u = q.filter(p => p[1] > z - 0.02).map(p => p[0]); return u.length ? Math.max(...u) - Math.min(...u) : 0; };

/** Der Grundriss: Schrägen im Dachgeschoss, ein Attika mit senkrechten Wänden oder die Klappe in den Estrich. */
function dachImPlan(h: Haus): DachBild {
  const dg = h.grundrisse.find(g => g.dachraum), d = dg?.dachraum, eg = egVon(h), { ex, ey } = achsen(h.koerper);
  if (dg && d) return { bild: 'im Grundriss', geneigt: true, oben: dg.geschoss.von - eg + d.lichtFirst + DACH_AUFBAU, traufe: dg.geschoss.von - eg + d.kniestock, neigung: d.neigung, richtung: grad(d.quer ? ey : ex) };
  // Ohne Dachgeschoss zeigt der oberste Plan nur, ob eine Klappe in den Estrich führt (Grundriss.tsx).
  const estrich = !h.grundrisse.some(g => g.geschoss.art === 'attika') && !!h.gestalt && h.gestalt.dach !== 'flach';
  return { bild: 'im Grundriss', geneigt: estrich, oben: estrich ? null : Math.max(...h.grundrisse.map(g => g.geschoss.bis)) - eg };
}

/** Die vier Ansichten: First und Neigung aus den gemalten Dachflächen dieses Hauses, beim Flachdach der höchste Dachrand. */
function dachInAnsichten(bilder: Ansicht[], gi: number, ref: (a: Ansicht) => Haus, versatz: number[]): DachBild | null {
  const teile = bilder.map(a => ({ a, q: (a.dachTeile ?? []).filter(t => t.haus === gi && t.art === 'ziegel').flatMap(t => t.punkte), giebel: (a.dachTeile ?? []).filter(t => t.haus === gi && t.art === 'giebel').map(t => t.punkte) }));
  const alle = teile.flatMap(t => t.q);
  if (!alle.length) {
    const raender = bilder.flatMap(a => [a, ...(a.nebenan ?? []).map(n => n.a)]).filter(a => a.haus === gi).flatMap(a => (a.dachraender ?? []).map(r => r.z1));
    return raender.length ? { bild: 'in den Ansichten', geneigt: false, oben: Math.max(...raender) - DACHRAND - versatz[gi] } : null;
  }
  const first = Math.max(...alle.map(q => q[1]));
  const laengs = teile.map(t => ({ ...t, l: breiteOben(t.q, first) })).reduce((p, q) => (q.l > p.l ? q : p));
  const d = laengs.l > 0.5 ? fassadeLage(ref(laengs.a), laengs.a.seite).d : null;
  // Neigung: am Giebel seine Schräge, am Walm die der Walmfläche.
  const flanken = teile.flatMap(t => t.giebel).flatMap(g => {
    const i = g.reduce((b, q, n) => (q[1] > g[b][1] ? n : b), 0), n = g[(i + 1) % g.length], b = Math.abs(n[0] - g[i][0]);
    return b > 0.5 ? [Math.atan((g[i][1] - n[1]) / b) * GRAD] : [];
  });
  const quer = !flanken.length ? teile.filter(t => t !== laengs && t.q.length && breiteOben(t.q, first) < 0.05).flatMap(t => { const us = t.q.map(q => q[0]), b = Math.max(...us) - Math.min(...us); return b > 1 ? [Math.atan((first - Math.min(...t.q.map(q => q[1]))) / (b / 2)) * GRAD] : []; }) : [];
  const neigung = [...flanken, ...quer][0] ?? null;
  return { bild: 'in den Ansichten', geneigt: true, oben: first - versatz[gi], neigung, richtung: d ? grad(d) : null };
}

/** Ein Querschnitt (B–B, oder A–A des Plansets): das geschnittene Band des Dachs. */
function dachImSchnitt(h: Haus, s: SchnittB, bild: string): DachBild {
  if (!s.dach) return { bild, geneigt: false, oben: Math.max(...s.geschosse.map(g => g.bis)) };
  const [p, q] = s.dach.band, neigung = Math.atan((q[1] - p[1]) / (q[0] - p[0])) * GRAD;
  // Entlang des Firsts geschnitten liegt das Band waagrecht: das sagt nichts über die Neigung.
  return { bild, geneigt: true, oben: s.dach.first, traufe: s.dach.traufe, neigung: neigung > 0.1 ? neigung : null };
}

/** Wie weit das gemalte Dach im Schnitt höchstens neben den Dachflächen der Aufsicht liegt, alle 0.25 m, Meter: auch wo das Dach eines anderen Flügels darüberläuft. */
function dachNeben(h: Haus, s: SchnittB, hoehe: (p: Punkt) => number | null, um: number): number {
  const stuecke = s.bild.teile.filter(t => t.art === 'dach');
  if (!s.dach || !stuecke.length) return 0;
  const { inLandesnetz } = achsen(h.koerper), T = h.koerper.tiefe, n = Math.ceil(s.tiefe / 0.25);
  let m = 0;
  for (let i = 0; i <= n; i++) {
    const t = 0.05 + ((s.tiefe - 0.1) * i) / n, da = stuecke.filter(q => q.t0 <= t && q.t1 >= t), z = hoehe(inLandesnetz([s.x, s.blick < 0 ? T - t : t]));
    // Wo Lukarne, Einschnitt oder Fenster das Dach öffnet, ist keines gemalt: das misst die Regel «bild».
    if (z != null && da.length) m = Math.max(m, Math.abs(Math.max(...da.map(q => q.o0 + ((q.o1 - q.o0) * (t - q.t0)) / (q.t1 - q.t0 || 1))) - (z - um)));
  }
  return m;
}

/** Schnitt A–A der Seite: nur Häuser, durch die seine Linie geht; quer zum First liegt dort der höchste Punkt. */
function dachInSchnittAA(p: Bauprojekt, v: Variante, a: Achse, versatz: (k: Baukoerper) => number): Map<number, DachBild> {
  const aus = new Map<number, DachBild>(), wand = p.wand ?? 0.4, da = daecherImSchnitt(a, v.koerper, p, versatz, wand);
  v.koerper.forEach((k, i) => {
    const z = hausZu(p, k), teile = geschosseImSchnitt(a, [k], versatz);
    if (!z || !teile.length) return;
    const d = da.find(x => x.index === i);
    if (!d) {
      // Läuft die Linie am Attika vorbei (Winkel: die Linie des einen Hauses quert das andere nur am Rand), zeigt der Schnitt dort mit Recht ein tieferes Dach.
      const hoch = k.geschosse.reduce((x, y) => (y.bis > x.bis ? y : x)), seiten = hoch.umriss.flatMap(v2 => v2[0]).map(q => (q[0] - a.o[0]) * a.u[1] - (q[1] - a.o[1]) * a.u[0]);
      const quert = Math.min(...seiten) < -0.01 && Math.max(...seiten) > 0.01;
      aus.set(z.i, { bild: 'im Schnitt A–A', geneigt: false, oben: quert ? Math.max(...teile.map(t => t.z1)) - versatz(k) : null }); return;
    }
    const flach = breiteOben(d.oben.map(q => [q.t, q.z] as [number, number]), d.first) > 0.5, { ey } = achsen(k);
    // Quer zum First im Walm geschnitten liegt das Dach oben auch waagrecht: das sagt nichts über die Richtung des Firsts.
    const quer = Math.abs(a.u[0] * ey[0] + a.u[1] * ey[1]) > 0.99 && !p.haeuser[z.i].gestalt?.firstQuer;
    aus.set(z.i, { bild: 'im Schnitt A–A', geneigt: true, oben: flach ? null : d.first - versatz(k), traufe: flach ? null : Math.min(...d.traufe) - versatz(k), richtung: flach && !quer ? grad(a.u) : null });
  });
  return aus;
}

/** Axonometrie und Dachaufsicht: die gemalten Dachflächen dieses Hauses im Raum. */
function dachAusFlaechen(bild: string, flaechen: (readonly [number, number, number])[][]): DachBild | null {
  const q = flaechen.flat();
  if (!q.length) return null;
  const hoch = Math.max(...q.map(p => p[2])), oben = q.filter(p => p[2] > hoch - 0.02), steil = q.some(p => p[2] < hoch - 0.1);
  if (!steil) return { bild, geneigt: false, oben: hoch };
  let l = 0.5, d: [number, number] | null = null;
  for (const a of oben) for (const b of oben) { const n = Math.hypot(b[0] - a[0], b[1] - a[1]); if (n > l) { l = n; d = [b[0] - a[0], b[1] - a[1]]; } }
  // Neigung aus der grössten Fläche: ihre Normale nach Newell.
  const n = flaechen.map(f => { let x = 0, y = 0, z = 0; f.forEach((a, i) => { const b = f[(i + 1) % f.length]; x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]); }); return [Math.hypot(x, y), Math.abs(z)]; }).reduce((a, b) => (Math.hypot(...b) > Math.hypot(...a) ? b : a));
  return { bild, geneigt: true, oben: hoch, neigung: Math.atan2(n[0], n[1]) * GRAD, richtung: d ? grad(d) : null };
}

/** Der erste Unterschied zwischen zwei Zeichnungen desselben Dachs, als Satz; null, wenn sie dasselbe zeigen. */
export function dachUnterschied(name: string, a: DachBild, b: DachBild): string | null {
  const art = (x: DachBild) => (x.geneigt ? 'ein Schrägdach' : 'ein Flachdach');
  if (a.geneigt !== b.geneigt) return `${name}: ${a.bild} steht ${art(a)}, ${b.bild} ${art(b)}.`;
  if (a.oben != null && b.oben != null && Math.abs(a.oben - b.oben) > FREIGABE.hoehe) return `${name}: ${a.geneigt ? 'der First' : 'das Dach'} liegt ${a.bild} auf ${rel(a.oben)}, ${b.bild} auf ${rel(b.oben)}.`;
  if (a.traufe != null && b.traufe != null && Math.abs(a.traufe - b.traufe) > FREIGABE.hoehe) return `${name}: die Traufe liegt ${a.bild} auf ${rel(a.traufe)}, ${b.bild} auf ${rel(b.traufe)}.`;
  if (a.neigung != null && b.neigung != null && Math.abs(a.neigung - b.neigung) > FREIGABE.neigung) return `${name}: das Dach ist ${a.bild} ${Math.round(a.neigung)}° geneigt, ${b.bild} ${Math.round(b.neigung)}°.`;
  if (a.richtung != null && b.richtung != null) { const d = Math.abs(a.richtung - b.richtung); if (Math.min(d, 180 - d) > FREIGABE.richtung) return `${name}: der First läuft ${a.bild} anders als ${b.bild}.`; }
  return null;
}

/** Wo in einem Querschnitt eine Decke, ein Dach oder das Auflager einer Wand fehlt, je ein Satz. */
export function schnittLuecken(s: SchnittB): string[] {
  const aus: string[] = [], decken = deckenVon(s), lang = (l: [number, number][], a: number, b: number) => {
    // Was von a bis b nicht bedeckt ist, Meter.
    let frei = 0, x = a;
    for (const [p, q] of [...l].sort((m, n) => m[0] - n[0])) { if (q <= x) continue; if (p > x) frei += Math.max(0, Math.min(p, b) - x); x = Math.max(x, q); if (x >= b) break; }
    return frei + Math.max(0, b - x);
  };
  const bei = (z: number) => decken.filter(d => Math.abs(d.z - z) < 0.03).map((d): [number, number] => [d.t0, d.t1]);
  const auge = (z: number): [number, number][] => s.geschosse.filter(g => g.auge && Math.abs(g.von - z) < 0.03).map(g => g.auge!);
  // Unterkante des Dachs an der Stelle t.
  const unten = s.dach ? s.dach.band.slice(s.dach.band.length / 2) : [], dachU = (t: number) => { for (let i = 1; i < unten.length; i++) { const [p, q] = [unten[i - 1], unten[i]]; if (t >= Math.min(p[0], q[0]) - 1e-6 && t <= Math.max(p[0], q[0]) + 1e-6) return p[1] + ((q[1] - p[1]) * (t - p[0])) / (q[0] - p[0] || 1); } return null; };
  s.geschosse.forEach((g, i) => {
    const boden = lang([...bei(g.von), ...(i ? auge(g.von) : [])], g.t0, g.t1);
    if (boden > 0.05) aus.push(`unter dem Geschoss ${g.name} fehlt die Decke auf ${zahl(boden)} m`);
    if (!g.dach) { const oben = lang([...bei(g.bis), ...auge(g.bis)], g.t0, g.t1); if (oben > 0.05) aus.push(`über dem Geschoss ${g.name} fehlt die Decke auf ${zahl(oben)} m`); }
    for (const w of g.waende) {
      const m = (w.t0 + w.t1) / 2, b = w.t1 - w.t0, hoch = Math.max(w.za, w.zb);
      // Sie steht auf der Decke, oder auf der Wand darunter, wo das Treppenauge an ihr endet.
      if (w.z0 < g.von + 0.03) {
        const darunter = i ? s.geschosse[i - 1].waende.filter(x => Math.max(x.za, x.zb) > g.von - s.decke - 0.05).map((x): [number, number] => [x.t0, x.t1]) : [];
        const frei = lang([...bei(g.von), ...darunter], w.t0, w.t1);
        if (frei > Math.min(0.1, b / 2)) aus.push(`im Geschoss ${g.name} steht eine Wand ohne Auflager`);
      } else if (!g.waende.some(x => x !== w && Math.abs(Math.max(x.za, x.zb) - w.z0) < 0.05 && x.t0 < w.t1 && x.t1 > w.t0) && !(hoch >= g.bis - s.decke - 0.05 || g.dach)) aus.push(`im Geschoss ${g.name} hängt eine Wand in der Luft`);
      // Sie reicht bis unter die Decke oder das Dach, ausser es ist die Brüstung unter einem Glas.
      const soll = g.dach ? dachU(m) : g.bis - s.decke;
      if (soll != null && hoch < soll - 0.06 && !g.glas.some(q => q.t > w.t0 - 0.05 && q.t < w.t1 + 0.05 && Math.abs(q.z0 - hoch) < 0.05)) aus.push(`im Geschoss ${g.name} endet eine Wand ${zahl(soll - hoch)} m unter ${g.dach ? 'dem Dach' : 'der Decke'}`);
    }
  });
  if (s.dach) {
    for (const k of s.dach.knie) {
      const u = dachU((k.t0 + k.t1) / 2);
      if (u == null || k.z1 < u - 0.02) aus.push('das Dach liegt nicht auf der Aussenwand auf');
      if (lang(bei(k.z0), k.t0, k.t1) > 0.05) aus.push('der Kniestock steht nicht auf der Decke');
    }
    const ohne = s.geschosse.filter(g => !g.dach && g.bis > s.dach!.knie[0].z0 + 0.05);
    if (ohne.length) aus.push(`das Geschoss ${ohne[0].name} stösst durch das Dach`);
  }
  return [...new Set(aus)];
}

/** Wie lang eine Schnittlinie höchstens in einer Wand läuft, Meter: an den gemalten Stücken, in halber Höhe und unter der Decke jedes Geschosses, in allen Häusern des Bilds. */
export function wandLaengs(teile: SchnittB['bild']['teile']): number {
  const wand = teile.filter(t => t.art === 'aussenwand' || t.art === 'tragwand' || t.art === 'wand');
  let lang = 0;
  for (const { haus, geschoss } of wand.filter((t, i) => wand.findIndex(q => q.haus === t.haus && q.geschoss === t.geschoss) === i)) {
    const l = wand.filter(t => t.haus === haus && t.geschoss === geschoss), hoehen = [...new Set(l.flatMap(t => { const u = Math.min(t.u0, t.u1), o = Math.max(t.o0, t.o1); return [u + 0.05, (u + o) / 2, o - 0.05]; }).map(z => Math.round(z * 100) / 100))];
    for (const z of hoehen) { let von = NaN, bis = -Infinity; for (const t of l.filter(q => Math.min(q.u0, q.u1) <= z && Math.max(q.o0, q.o1) >= z).sort((a, b) => a.t0 - b.t0)) { if (!(t.t0 <= bis + 0.02)) { von = t.t0; bis = t.t1; } else bis = Math.max(bis, t.t1); lang = Math.max(lang, bis - von); } }
  }
  return lang;
}

/** Was in den Ansichten vor den Öffnungen eines Gebäudes liegt und wie hoch seine Loggiatüren sind. */
export function oeffnungen(bilder: Ansicht[]): { erde: { was: string; um: number }[]; tuer: number[] } {
  const erde: { was: string; um: number }[] = [], tuer: number[] = [];
  for (const a of bilder.flatMap(b => [b, ...(b.nebenan ?? []).map(n => n.a)])) {
    const hoch = (u0: number, u1: number) => Math.max(bodenBei(a, u0), bodenBei(a, u1), ...(a.boden ?? []).filter(q => q[0] > u0 && q[0] < u1).map(q => q[1]));
    for (const [was, liste] of [['einer Loggia', a.loggien], ['einem Fenster', a.fenster], ['einer Haustür', a.eingaenge], ['einem Kellerfenster', a.kellerfenster ?? []]] as [string, { u0: number; u1: number; z0: number; raumhoch?: boolean }[]][])
      for (const x of liste) erde.push({ was: x.raumhoch ? 'raumhohem Glas' : was, um: hoch(x.u0, x.u1) - x.z0 });
    for (const l of a.loggien) if (l.glas) tuer.push(l.glas.z1 - l.glas.z0);
  }
  return { erde: erde.filter(e => e.um > FREIGABE.erde + 0.005).sort((p, q) => q.um - p.um), tuer: tuer.filter(t => t < FREIGABE.tuer - 1e-6) };
}

/** Die Freigabe eines fertigen Projekts; `v` ist die Variante mit seinen Häusern (stand.ts, `varianteZu`). */
export function freigabe(p: Bauprojekt, v: Variante, o: { bezeichnet?: boolean } = {}): Freigabe {
  const gruende: FreigabeGrund[] = [], nein = (regel: FreigabeRegel, satz: string) => { if (!gruende.some(g => g.satz === satz)) gruende.push({ regel, satz }); };
  if (o.bezeichnet) nein('schutz', SCHUTZ_SATZ);
  const gel = v.ort?.gelaende ?? null, hs = p.haeuser, gruppen = gruppenVon(hs), wand = p.wand ?? 0.4, listen = bauteillisten(hs, gel), treppen = treppenVon(hs);
  if (hs.length < v.koerper.length) nein('schnitt', `Für ${v.koerper.length - hs.length === 1 ? 'ein Haus' : `${v.koerper.length - hs.length} Häuser`} der Variante ist kein Grundriss gezeichnet.`);

  // ---- j) das Recht, am gezeichneten Haus gemessen
  for (const m of p.recht ?? []) if (!m.ok) nein('recht', `${m.regel}: ${m.satz}.`);

  // ---- a) ein Dach je Haus in jeder Zeichnung
  const k0 = v.koerper[0], versatzA = (k: Baukoerper) => (k.kote != null && k0.kote != null ? k.kote - k0.kote : 0);
  const aa = k0 ? dachInSchnittAA(p, v, achseDurch(k0), versatzA) : new Map<number, DachBild>();
  const axoBild = axonometrie(p, wand, v.baufeld.grundstueck, gel, undefined, listen), axo = axoBild.flaechen;
  /** Die gemalten Ziegelflächen; ohne sie die oberste Decke (die der unteren Geschosse liegen verdeckt). */
  const axoDach = (n: number) => { const alle = axo.filter(f => f.dach?.haus === n), z = alle.filter(f => f.art !== 'dach'), oben = Math.max(...alle.map(f => f.dach!.punkte[0][2])); return (z.length ? z : alle.filter(f => f.dach!.punkte[0][2] > oben - 0.01)).map(f => f.dach!.punkte); };
  for (const i of gruppen.map((g, n) => (g[0] === n ? n : -1)).filter(n => n >= 0)) {
    const gruppe = gruppen[i].map(n => hs[n]), versatz = versatzVon(gruppe), bilder = ansichtenVon(p, hs[i], gel), auf = dachaufsicht(p, hs[i]);
    const ref = (a: Ansicht) => gruppe[a.haus ?? 0];
    const arten = new Set<boolean>();
    gruppe.forEach((h, gi) => {
      const n = gruppen[i][gi], sa = n === 0 ? schnittA(h, gel, hs, listen) : null, sb = schnittB(h, gel, undefined, hs, listen);
      const inAnsicht = dachInAnsichten(bilder, gi, ref, versatz), flach = !auf.modell || !auf.modell.teile.some(t => t.haus === gi && t.art === 'ziegel');
      const alle: (DachBild | null)[] = [
        dachImPlan(h), sb && dachImSchnitt(h, sb, 'im Schnitt B–B'), sa && dachImSchnitt(h, sa, 'im Schnitt A–A des Plansets'), aa.get(n) ?? null,
        dachAusFlaechen('in der Axonometrie', axoDach(n)),
        flach ? { bild: 'in der Dachaufsicht', geneigt: false, oben: gruppe.length === 1 ? auf.dachrand - DACHRAND - egVon(h) : null } : dachAusFlaechen('in der Dachaufsicht', auf.modell!.teile.filter(t => t.haus === gi && t.art === 'ziegel').map(t => t.punkte.map(q => [q[0], q[1], q[2] - versatz[gi] - egVon(h)] as [number, number, number]))),
      ];
      if (!inAnsicht) { nein('dach', `${h.name}: keine Ansicht zeigt sein Dach.`); return; }
      arten.add(inAnsicht.geneigt);
      for (const b of alle) { const s = b && dachUnterschied(h.name, inAnsicht, b); if (s) nein('dach', s); }
      if (auf.modell) for (const [s, name] of [[sb, 'Schnitt B–B'], [sa, 'Schnitt A–A des Plansets']] as const) if (s?.dach) { const d = dachNeben(h, s, auf.modell.hoehe, versatz[gi] + egVon(h)); if (d > 2 * FREIGABE.hoehe) nein('dach', `${h.name}: im ${name} liegt das Dach bis ${zahl(d)} m neben dem der Dachaufsicht.`); }
      // Je Treppe ein Schnitt: ein Flügel am Treppenhaus des Haupthauses hat keinen eigenen, sein Haupthaus muss ihn haben.
      if (!sb && treppen.some(t => t[0] === h)) nein('schnitt', `${h.name}: der Schnitt B–B durch das Treppenhaus fehlt.`);
      // ---- f) Decken und Wände in beiden Schnitten
      for (const [s, name] of [[sb, 'Schnitt B–B'], [sa, 'Schnitt A–A']] as const) if (s) for (const t of schnittLuecken(s)) nein('schnitt', `${h.name}, ${name}: ${t}.`);
    });
    if (arten.size > 1) nein('dach', `${gruppe.map(h => h.name).join(' und ')} sind zusammengebaut, die einen unter einem Schrägdach, die anderen unter einem Flachdach.`);
    // Die Kote am First nennt den gezeichneten First, die am Dachrand den Rand.
    for (const a of bilder) {
      const z = (a.dachTeile ?? []).filter(t => t.art === 'ziegel' && t.haus === a.haus).flatMap(t => t.punkte.map(q => q[1])), k = a.koten.filter(x => x.text.startsWith('First '));
      if (z.length && !k.some(x => Math.abs(x.z - Math.max(...z)) <= FREIGABE.hoehe)) nein('dach', `${ref(a).name}: die Ansicht ${a.richtung} schreibt ${k.length ? `First ${rel(k[k.length - 1].z)}` : 'keinen First'}, gezeichnet ist er auf ${rel(Math.max(...z))}.`);
    }
    // ---- b) und c) Gelände vor den Öffnungen, Höhe der Loggiatüren
    const { erde, tuer } = oeffnungen(bilder), name = gruppe.map(h => h.name).join(' und ');
    if (erde.length) nein('erde', `${name}: vor ${erde[0].was} liegt das Gelände ${zahl(erde[0].um)} m über der Unterkante, zulässig sind ${zahl(FREIGABE.erde)} m${erde.length > 1 ? ` (${erde.length} Öffnungen)` : ''}.`);
    if (tuer.length) nein('loggiatuer', `${name}: eine Tür zur Loggia ist in der Ansicht nur ${zahl(Math.min(...tuer))} m hoch, verlangt sind ${zahl(FREIGABE.tuer)} m.`);
  }

  // ---- g) Zeichnung gegen Zeichnung, mit eigener Rechnung (bildpruefung.ts)
  const m = messstand(p, gel);
  for (const [i, h] of hs.entries()) for (const [s, name] of [[schnittB(h, gel, undefined, hs, listen), 'Schnitt B–B'], [i === 0 ? schnittA(h, gel, hs, listen) : null, 'Schnitt A–A']] as const) if (s) {
    const bild = bildAusTeilen(s.bild), { ey, inLandesnetz } = achsen(h.koerper), T = h.koerper.tiefe, laengs = wandLaengs(s.bild.teile);
    if (laengs > FREIGABE.wand) nein('schnitt', `${h.name}, ${name}: die Linie läuft ${zahl(laengs)} m in einer Wand entlang.`);
    for (const x of schnittWidersprueche(m, h, s.x, bild, y => (s.blick < 0 ? T - y : y))) nein('bild', `${h.name}, ${name}: ${x}.`);
    // Ein Vordach ohne sein Fenster ist ein schwarzes Stück über dem geschlossenen Dach.
    const mein = s.bild.teile.filter(t => t.haus === s.haus), glas = mein.filter(t => t.art === 'glas' && t.von === 'lukarne');
    if (mein.some(t => t.art === 'lukarneDach' && !glas.some(q => Math.abs((q.t0 + q.t1) / 2 - (t.t0 + t.t1) / 2) < 2.5))) nein('bild', `${h.name}, ${name}: die Ebene läuft nur durch das Vordach einer Lukarne.`);
    for (const x of garageImSchnitt(p, bild, inLandesnetz([s.x, s.blick < 0 ? T : 0]), [ey[0] * s.blick, ey[1] * s.blick], (h.koerper.kote ?? 0) + s.eg, s.t0 - SCHNITT_B_RAND, s.t1 + SCHNITT_B_RAND)) nein('bild', `${h.name}, ${name}: ${x}.`);
  }
  // Der Schnitt A–A der Seite zeigt alle Häuser, die seine Linie quert, nicht nur die angebauten.
  if (k0 && hs.length > 1) { const a = achseDurch(k0), l = wandLaengs(schnittbild(hs.map((h, index) => ({ liste: listen.get(h)!, koerper: h.koerper, dz: 0, index })), { o: a.o, u: a.u, n: a.blick }).teile); if (l > FREIGABE.wand) nein('schnitt', `Schnitt A–A: die Linie läuft ${zahl(l)} m in der Wand eines anderen Hauses entlang.`); }
  // Die Seite zeigt auf Wunsch auch die andere Seite des Hauses: sie wird gleich gemessen.
  for (const b of [axoBild, axonometrie(p, wand, v.baufeld.grundstueck, gel, gegenueber(axoBild.blick), listen)]) for (const x of axoWidersprueche(p, gel, b)) nein('bild', `Axonometrie von ${b.blick.name}: ${x}.`);
  for (const x of [...planGegenAnsicht(m), ...dachplanWidersprueche(m), ...mauernInAnsicht(p, gel), ...fundamentWidersprueche(p, gel, listen), ...glasWidersprueche(p)]) nein('bild', `${x}.`);

  // Stützmauern: die gezeichneten gegen eine frische Suche, und dieselbe Mauer in jeder Zeichnung.
  for (const x of mauernPruefen(p, v, gel, axoBild, hs.flatMap((h, i) => [{ name: 'Schnitt B–B', h, s: schnittB(h, gel, undefined, hs, listen) }, { name: 'Schnitt A–A', h, s: i === 0 ? schnittA(h, gel, hs, listen) : null }]).flatMap(q => (q.s ? [{ ...q, s: q.s }] : [])))) nein('mauer', `${x}.`);

  // ---- h) Wege, Zufahrt und Rampe
  for (const x of aussenPruefen(p, v)) nein(x.regel, x.satz);

  // ---- i) kein leeres Geschoss (sechste Abnahme: 208 m² «nicht geplant» im Erdgeschoss eines empfohlenen Hauses), am gemalten Plan gemessen
  const wohnM2 = hs.flatMap(h => h.grundrisse).flatMap(g => g.wohnungen).reduce((s, w) => s + w.hnf, 0), leer = hs.flatMap(h => h.grundrisse.map(g => ({ h, g, m2: g.frei.filter(r => r.name === 'nicht geplant').flatMap(r => r.teile).reduce((s, t) => s + (t.x1 - t.x0) * (t.y1 - t.y0), 0) })));
  for (const { h, g, m2 } of leer) if (g.geschoss.art === 'voll' && !g.wohnungen.length) nein('leer', `${h.name}, ${g.kurz}: keine Wohnung${m2 > 0.5 ? `, ${Math.round(m2)} m² «nicht geplant»` : ''}.`);
  const summe = leer.reduce((s, q) => s + q.m2, 0);
  if (summe > 0.05 * wohnM2) nein('leer', `${Math.round(summe)} m² sind im Plan «nicht geplant», mehr als 5 % der Hauptnutzfläche.`);

  // ---- d) und e) Wohnungen
  for (const h of hs) {
    const wege = wegeImHaus(h, wand, v, achsen(h.koerper).inLandesnetz, hs);
    if (wege.length) nein('wege', `${h.name}, ${wege[0].geschoss}, ${wege[0].ziel}: ${wege[0].grund}${wege.length > 1 ? ` (${wege.length} Stellen)` : ''}.`);
    for (const g of h.grundrisse) for (const w of g.wohnungen) {
      if (!w.teil && !w.raeume.some(r => r.kuecheZeilen?.length)) nein('wege', `${h.name}, ${g.kurz}, ${w.nr}: keine Küche gezeichnet.`);
      if (w.aussenplatz && !w.raeume.some(r => r.fenster.some(f => f.tuer))) nein('wege', `${h.name}, ${g.kurz}, ${w.nr}: zum Aussenraum führt keine Tür.`);
      const m2 = w.raeume.filter(r => r.art === 'wohnen').flatMap(r => r.teile).reduce((s, t) => s + (t.x1 - t.x0) * (t.y1 - t.y0), 0);
      if (m2 > saalAb(w.zimmer) + 0.05) nein('wohnen', `${h.name}, ${g.kurz}, ${w.nr}: ${Math.round(m2)} m² Wohnen in ${w.zimmer} Zimmern, höchstens ${Math.round(saalAb(w.zimmer))} m².`);
      // Türen zur Loggia im Dachgeschoss: dort steht das Glas im Giebel oder im Einschnitt, nicht in `loggien`.
      if (g.dachraum) for (const f of w.raeume.flatMap(r => r.fenster)) if (f.tuer === 'loggia') { const l = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]), t = f.flaeche / Math.max(0.01, l); if (t < FREIGABE.tuer - 1e-6) nein('loggiatuer', `${h.name}, ${g.kurz}, ${w.nr}: die Tür zur Loggia ist nur ${zahl(t)} m hoch, verlangt sind ${zahl(FREIGABE.tuer)} m.`); }
    }
  }
  // ---- j) Das 3D-Modell: dieselbe Datei, die der Knopf herunterlädt (die Aussenwand ändert daran nur die Farbe). Zuletzt, und nur, was sonst frei wäre: es ist das Teuerste.
  if (!gruende.length) for (const x of modellWidersprueche(glb(p, { gel, grundstueck: v.baufeld.grundstueck }), p, gel, m)) nein('modell', `3D-Modell: ${x}.`);
  return { frei: !gruende.length, gruende };
}
