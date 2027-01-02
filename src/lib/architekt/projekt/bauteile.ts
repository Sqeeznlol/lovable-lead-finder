/**
 * Die eine Liste der Bauteile eines Hauses (fünfte Abnahme, 25. Dezember: von 24 freigegebenen Varianten widersprachen sich bei 15 zwei
 * Zeichnungen, weil jede sich ihre Bauteile selbst zusammensetzte: der Schnitt zog ein geschlossenes Dach über Lukarne und
 * Dacheinschnitt, liess Balkone weg und zeichnete das Attika ohne sein Treppenhaus).
 *
 * Jedes Bauteil ist ein Körper: ein Umriss im Grundriss (beliebige Ringe, nicht nur Rechtecke: Häuser mit Flügeln) zwischen einer
 * Unter- und einer Oberkante, jede fest oder von Ort zu Ort verschieden (Dach, Treppenlauf). Öffnungen sind schon abgezogen: eine Wand
 * mit Fenster ist Wand, Brüstung, Sturz und Glas. Schnitt A–A und B–B schneiden diese Liste (schnittbild.ts), die Axonometrie malt sie.
 *
 * Koordinaten: x und y im Achssystem des Hauses, z über seinem Erdgeschossboden. Die Lage der Öffnungen kommt aus dem Grundriss, ihre
 * Höhe aus `fensterHoehe` (dieselbe Funktion wie in der Ansicht), das Dach aus dem Dachmodell (dach.ts) der ganzen Figur.
 */
import { gemeinsam, flaecheMass, ohne, vereint, type Flaeche, type Punkt, type Ring } from '@/lib/architekt/geometrie';
import { DACH_AUFBAU } from '../anbau-raeume';
import { ansicht, BALKON_PLATTE, fensterHoehe, VORDACH } from './ansicht';
import { terrassenGelaender, vorFassade } from './aussenplatz';
import { STUETZE } from './balkonstuetzen';
import { dachmodell, type DachTeil } from './dach';
import { SCHACHTKOPF } from './dachgeschoss';
import { HAUSTUER, schwelleVon } from './eingang';
import { fundament, fundamentUm } from './fundament';
import { DACHRAND } from './hoehe';
import { achsen } from './index';
import { MASSE } from './katalog';
import { kernRaeume, letztesGeschoss, treppenloch, treppenZug } from './kern';
import { gelaendeAmHaus, mitGelaende, type Gelaende } from './ort';
import { ring } from './raum';
import { gruppenVon, versatzVon } from './sprache';
import { DECKE_DICKE } from './wand';
import type { Aussenplatz, Fenster, Grundriss, Haus, Kern, Raum, Rechteck, Seite } from './typen';

export type Hoehe = number | ((p: Punkt) => number);
/**
 * `raum`: die Luft im Haus (weiss, deckt was dahinter liegt). `glas`, `tuerblatt`, `gelaender`: dünn gezeichnet. `wand`, `abseite` und
 * `lukarneWand`: leichter Ausbau, grau wie im Grundriss. Alles andere ist geschnitten schwarz.
 */
export type BauteilArt = 'raum' | 'aussenwand' | 'tragwand' | 'wand' | 'abseite' | 'decke' | 'dachplatte' | 'treppe' | 'podest' | 'balkon' | 'stuetze' | 'sitzplatz' | 'vordach' | 'dachrand' | 'fundament'
  | 'dach' | 'lukarneWand' | 'lukarneDach' | 'aufbau' | 'kamin' | 'glas' | 'tuerblatt' | 'gelaender';
export interface Bauteil {
  art: BauteilArt;
  flaeche: Flaeche;
  unten: Hoehe; oben: Hoehe;
  /** Kurzname des Geschosses. */
  geschoss?: string;
  /** Was es ist, wo die Art es nicht sagt: das Glas einer Lukarne, das Geländer einer Loggia, die Dachfläche mit ihrem Index im Dachmodell. */
  von?: 'fenster' | 'loggia' | 'lukarne' | 'dachfenster' | 'einschnitt' | 'balkon' | 'terrasse' | 'treppe' | 'haustuer' | 'garage' | 'rampe';
  /** Seite der Fassade, zu der es gehört, und die Wohnung. */
  seite?: Seite; nr?: string;
  /** Teil eines Quergiebels: Mauer und Ziegel statt Blech. */
  quer?: true;
}
/** Wo ein Rechteck an der Fassade `s` liegt: von links nach rechts gesehen (u wie in der Ansicht). */
export function anFassade(r: Rechteck, s: Seite, k: { laenge: number; tiefe: number }): [number, number] {
  return s === 'hinten' ? [k.laenge - r.x1, k.laenge - r.x0] : s === 'vorn' ? [r.x0, r.x1] : s === 'ende' ? [k.tiefe - r.y1, k.tiefe - r.y0] : [r.y0, r.y1];
}
/** Der Kasten um eine Grundfläche. */
export const kasten = (f: Flaeche): Rechteck => { const q = f.flatMap(v => v[0]); return { x0: Math.min(...q.map(p => p[0])), x1: Math.max(...q.map(p => p[0])), y0: Math.min(...q.map(p => p[1])), y1: Math.max(...q.map(p => p[1])) }; };
/** Eine Öffnung in einer Wand: ihr Rechteck im Grundriss über die ganze Wanddicke, Unter- und Oberkante über dem Erdgeschossboden. */
export interface Oeffnung { art: 'fenster' | 'tuer' | 'haustuer' | 'loggia'; r: Rechteck; z0: number; z1: number; geschoss: string; /** Nur Haustür und Loggia: ihre Fassade, und wie tief die Loggia dahinter ist. */ seite?: Seite; tief?: number }
/** Die Treppe von einem Geschoss zum nächsten: Läufe als Stufenlinie (quer zum Haus y, z), Zwischenpodest. */
export interface Treppenlauf { geschoss: string; kern: Rechteck; x0: number; x1: number; punkte: Punkt[]; unten: (y: number) => number }
export interface Bauteilliste {
  teile: Bauteil[];
  oeffnungen: Oeffnung[];
  laeufe: Treppenlauf[];
  podeste: { r: Rechteck; z: number; geschoss: string }[];
  /** Wo die Decke unter einem Geschoss offen ist: Treppenauge und Liftschacht. */
  augen: { geschoss: string; r: Rechteck }[];
  /** Linien im Grundriss, an denen die Dachfläche ihre Neigung wechselt. */
  knicke: [Punkt, Punkt][];
  /** Die Dachfläche dieses Hauses an einem Punkt (Oberkante), null daneben; ohne Schrägdach null. */
  dach: ((p: Punkt) => number | null) | null;
  /** Die Flächen des Dachs dieses Hauses mit Giebeln, Lukarnen, Einschnitten, Dachfenstern und Kamin (dach.ts), im Landesnetz, z über seinem Erdgeschossboden. */
  dachTeile: DachTeil[];
}

/** Lichte Höhe einer Innentür (Annahme), Dicke von Zwischenpodest, Lauf und Geländer. */
export const TUER_HOCH = 2.1, PODEST_DICKE = 0.2, LAUF_DICKE = 0.16, GELAENDER = { hoch: 1.0, dick: 0.05 } as const, GLAS_DICK = 0.04, RAND_BREIT = 0.2;
const LEICHT = MASSE.wandLeicht;

const fl = (r: Rechteck): Flaeche => [[ring(r)]];
const weit = (r: Rechteck, d: number): Rechteck => ({ x0: r.x0 - d, y0: r.y0 - d, x1: r.x1 + d, y1: r.y1 + d });
const lang = (s: Seite) => s === 'vorn' || s === 'hinten';
/** Ein Streifen von der Linie einer Öffnung (Achse `p0` bis `p1` entlang der Wand, `bei` quer dazu) nach `s`, von `v0` bis `v1`. */
const streifen = (s: Seite, bei: number, p0: number, p1: number, v0: number, v1: number): Rechteck =>
  s === 'vorn' ? { x0: p0, x1: p1, y0: bei + v0, y1: bei + v1 } : s === 'hinten' ? { x0: p0, x1: p1, y0: bei - v1, y1: bei - v0 } : s === 'ende' ? { y0: p0, y1: p1, x0: bei + v0, x1: bei + v1 } : { y0: p0, y1: p1, x0: bei - v1, x1: bei - v0 };
/** Ein Geländer entlang einer Strecke parallel zu einer Achse. */
const gelaenderBand = ([a, b]: [Punkt, Punkt], d = GELAENDER.dick / 2): Rechteck => ({ x0: Math.min(a[0], b[0]) - d, x1: Math.max(a[0], b[0]) + d, y0: Math.min(a[1], b[1]) - d, y1: Math.max(a[1], b[1]) + d });
const GEGEN: Record<Seite, Seite> = { vorn: 'hinten', hinten: 'vorn', anfang: 'ende', ende: 'anfang' };
const SEITEN: Seite[] = ['vorn', 'hinten', 'anfang', 'ende'];

/** Ob alle Kanten einer Fläche achsparallel laufen. */
const achsparallel = (f: Flaeche) => f.every(v => v.every(r => r.every((a, i) => { const b = r[(i + 1) % r.length]; return Math.abs(a[0] - b[0]) < 1e-6 || Math.abs(a[1] - b[1]) < 1e-6; })));
/**
 * Was ungerade oft in den Ringen von `f` liegt, ohne die Rechtecke `weg` und, wo gesetzt, nur in `nur`: als Rechtecke, jedes quer zum
 * Haus so lang wie möglich. Wände und Decken eines Hauses sind fast immer achsparallel, und die allgemeine Flächenrechnung brauchte dafür
 * je Haus bis 250 Millisekunden. Null, wo eine Kante schräg läuft (Häuser mit gedrehten Flügeln): dann rechnet sie.
 */
function inRechtecken(f: Flaeche, weg: Rechteck[] = [], nur?: Rechteck): Flaeche | null {
  if (!achsparallel(f)) return null;
  const kanten = f.flatMap(v => v.flatMap(r => r.flatMap((a, i): [Punkt, Punkt][] => { const b = r[(i + 1) % r.length]; return Math.abs(a[0] - b[0]) < 1e-6 ? [] : [[a, b]]; })));
  const xs = [...new Set([...kanten.flatMap(([a, b]) => [a[0], b[0]]), ...weg.flatMap(r => [r.x0, r.x1]), ...(nur ? [nur.x0, nur.x1] : [])])].sort((a, b) => a - b), offen = new Map<string, Rechteck>(), aus: Rechteck[] = [];
  for (let i = 0; i + 1 < xs.length; i++) {
    const [x0, x1] = [xs[i], xs[i + 1]], m = (x0 + x1) / 2;
    if (x1 - x0 < 1e-6) continue;
    let st: [number, number][] = [];
    if (!nur || (m > nur.x0 && m < nur.x1)) {
      const ys = kanten.filter(([a, b]) => (a[0] > m) !== (b[0] > m)).map(([a]) => a[1]).sort((a, b) => a - b);
      for (let k = 0; k + 1 < ys.length; k += 2) if (ys[k + 1] - ys[k] > 1e-6) st.push([ys[k], ys[k + 1]]);
      // Ringe, die sich an einer Kante berühren, geben dort ein Ende und einen Anfang: ein Stück.
      st = st.reduce<[number, number][]>((l, q) => { const v = l[l.length - 1]; if (v && q[0] - v[1] < 1e-6) v[1] = q[1]; else l.push([...q]); return l; }, []);
      for (const w of weg) if (m > w.x0 && m < w.x1) st = st.flatMap(([a, b]): [number, number][] => [[a, Math.min(b, w.y0)], [Math.max(a, w.y1), b]].filter(([p, q]) => q - p > 1e-6) as [number, number][]);
      if (nur) st = st.map(([a, b]): [number, number] => [Math.max(a, nur.y0), Math.min(b, nur.y1)]).filter(([a, b]) => b - a > 1e-6);
    }
    const jetzt = new Set(st.map(([a, b]) => `${a.toFixed(6)} ${b.toFixed(6)}`));
    for (const [k, r] of offen) if (!jetzt.has(k)) { aus.push(r); offen.delete(k); }
    for (const [a, b] of st) { const k = `${a.toFixed(6)} ${b.toFixed(6)}`, r = offen.get(k); if (r) r.x1 = x1; else offen.set(k, { x0, x1, y0: a, y1: b }); }
  }
  return [...aus, ...offen.values()].map(r => [ring(r)]);
}
/** Eine Fläche ohne Rechtecke, und ihr Teil in einem Rechteck: schnell, wo sie achsparallel ist. */
const ohneRechtecke = (f: Flaeche, weg: Rechteck[]): Flaeche => inRechtecken(f, weg) ?? (weg.length ? ohne(f, ...weg.map(fl)) : f);
const imRechteck = (f: Flaeche, r: Rechteck): Flaeche => inRechtecken(f, [], r) ?? gemeinsam(f, fl(r));
/** `a` ohne `b`, wo `b` ganz in `a` liegt. */
const ohneTeil = (a: Flaeche, b: Flaeche): Flaeche => (b.length ? inRechtecken([...a, ...b]) ?? ohne(a, b) : a);

/** Der Kern eines Geschosses an der Stelle eines anderen. */
const gleicherKern = (g: Grundriss | undefined, c: Kern) => g?.kerne.find(k => k.rahmen.x0 < c.rahmen.x1 - 0.1 && k.rahmen.x1 > c.rahmen.x0 + 0.1);

/** Die Wand, in der ein Fenster sitzt: in der Fassade liegt sie vor seiner Linie, an der Loggia dahinter (die Linie ist ihre Kante). */
function wandVor(f: Fenster, wand: number): { r: Rechteck; s: Seite; p0: number; p1: number; bei: number; d: number } | null {
  const s = f.seite === 'loggia' ? f.zu : f.seite;
  if (!s) return null;
  const i = lang(s) ? 0 : 1, d = f.seite === 'loggia' ? LEICHT : wand, p0 = Math.min(f.a[i], f.b[i]), p1 = Math.max(f.a[i], f.b[i]), bei = f.a[1 - i] - (f.seite === 'loggia' ? (s === 'vorn' || s === 'ende' ? d : -d) : 0);
  return { r: streifen(s, bei, p0, p1, 0, d), s, p0, p1, bei, d };
}

/** Das Dachmodell der Figur, in der das Haus steht, und sein Platz darin. */
function dachDer(h: Haus, alle: Haus[], wand: number) {
  if (!h.gestalt || h.gestalt.dach === 'flach' || !h.gestalt.neigung) return null;
  const liste = alle.includes(h) ? alle : [h], gruppe = gruppenVon(liste)[liste.indexOf(h)].map(i => liste[i]), versatz = versatzVon(gruppe), hi = gruppe.indexOf(h);
  return { m: dachmodell({ haeuser: gruppe }, wand, versatz), hi, dz: versatz[hi] };
}

/**
 * Alle Bauteile eines Hauses. `alle`: die Häuser des Projekts, damit das Dach das der ganzen Figur ist; `gel`: das Gelände (Geländer vor
 * raumhohem Glas stehen nur, wo es mehr als 1.00 m hinuntergeht).
 */
export function bauteile(h: Haus, gel?: Pick<Gelaende, 'neigung' | 'fall' | 'raster' | 'ebene'> | null, alle: Haus[] = [h]): Bauteilliste {
  const L = h.koerper.laenge, T = h.koerper.tiefe, wand = h.grundrisse[0].band.x0, { inLandesnetz } = achsen(h.koerper);
  const eg = h.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')?.geschoss.von ?? 0;
  const folge = [...h.grundrisse].sort((a, b) => a.geschoss.von - b.geschoss.von), schraeg = !!h.gestalt && h.gestalt.dach !== 'flach' && !!h.gestalt.neigung;
  const teile: Bauteil[] = [], oeffnungen: Oeffnung[] = [], laeufe: Treppenlauf[] = [], podeste: Bauteilliste['podeste'] = [], augen: Bauteilliste['augen'] = [];
  const setzen = (art: BauteilArt, flaeche: Flaeche, unten: Hoehe, oben: Hoehe, mehr: Partial<Bauteil> = {}) => { if (flaeche.length) teile.push({ art, flaeche, unten, oben, ...mehr }); };

  // ---- Das Dach zuerst: Wände und Abseiten reichen bis unter seine Fläche.
  const modell = schraeg ? dachDer(h, alle, wand) : null, zuHaus = (z: number) => z - (modell?.dz ?? 0) - eg;
  const lokal = (p: readonly number[]): Punkt => { const { ex, ey } = achsen(h.koerper), dx = p[0] - h.koerper.mitte[0], dy = p[1] - h.koerper.mitte[1]; return [dx * ex[0] + dy * ex[1] + L / 2, dx * ey[0] + dy * ey[1] + T / 2]; };
  const ebeneVon = (t: DachTeil) => (p: Punkt) => { const w = inLandesnetz(p), [a, n] = [t.punkte[0], t.normale]; return zuHaus(a[2] - (n[0] * (w[0] - a[0]) + n[1] * (w[1] - a[1])) / n[2]); };
  const eigene = modell ? modell.m.teile.filter(t => t.haus === modell.hi) : [], ziegel = eigene.filter(t => t.art === 'ziegel');
  // Läuft das Dach eines Flügels bis zur Kehle über dieses Haus, reichen Wände und Luft bis unter dieses (siebte Abnahme, Winkel: darunter stand das eigene, das es dort nicht gibt).
  const dach = modell ? (p: Punkt) => { const z = modell.m.ueber(inLandesnetz(p), modell.hi); return z == null ? null : zuHaus(z); } : null;
  const unterDach = (p: Punkt) => { const z = dach!(p); return z == null ? -Infinity : z - DACH_AUFBAU; };
  const drueber = modell ? modell.m.teile.filter(t => t.art === 'ziegel' && t.haus !== modell.hi && t.punkte.map(lokal).some(q => q[0] > -1 && q[0] < L + 1 && q[1] > -1 && q[1] < T + 1)) : [];
  const knicke = [...ziegel, ...drueber].flatMap(t => t.punkte.map((q, i): [Punkt, Punkt] => [lokal(q), lokal(t.punkte[(i + 1) % t.punkte.length])]));
  const lukarnen = modell ? modell.m.lukarnen.filter(l => l.haus === modell.hi) : [];
  // Auch der First einer Giebellukarne ist ein Knick: ohne ihn las das 3D-Modell die Höhe ihrer Stirnwand nur an den Ecken und liess den Giebel über
  // dem Fenster offen (siebte Abnahme: 187 von 198 Lukarnen).
  for (const { dach: [a, b] } of lukarnen) if (a && b) { const f = a.filter(p => b.some(q => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 1e-3)); if (f.length === 2) knicke.push([lokal(f[0]), lokal(f[1])]); }

  const bilder = Object.fromEntries(SEITEN.map(s => [s, ansicht(h, s, wand, gel)])) as Record<Seite, ReturnType<typeof ansicht>>;
  /** Lage entlang der Fassade in der Ansicht (ansicht.ts, `u`). */
  const uVon = (s: Seite, p: number) => (s === 'hinten' ? L - p : s === 'ende' ? T - p : p);
  /** Grundfläche eines Geschosses mit seiner Aussenwand; unter dem Schrägdach die des obersten Vollgeschosses. */
  const aussen = folge.map((g, i) => (g.dachraum && i ? folge[i - 1].aussen : g.aussen));

  /** Türen auf das Zwischenpodest, die über die Decke ihres Geschosses reichen: ihre Öffnung in der Wand und wie weit sie oben hinausstehen. */
  const hohe = (g: Grundriss | undefined) => (g?.tueren ?? []).flatMap(t => { const o = (t.hoehe ?? 0) + (t.haus ? HAUSTUER.hoehe : TUER_HOCH) - (g!.geschoss.bis - g!.geschoss.von), b = t.breite / 2; return t.hoehe && o > 0.02 ? [{ r: (t.achse === 'x' ? { x0: t.bei - b, x1: t.bei + b, y0: t.wand[0], y1: t.wand[1] } : { y0: t.bei - b, y1: t.bei + b, x0: t.wand[0], x1: t.wand[1] }) as Rechteck, o, haus: !!t.haus }] : []; });
  folge.forEach((g, i) => {
    const von = g.geschoss.von - eg, bis = g.geschoss.bis - eg, k = g.kurz, dg = !!g.dachraum && !!dach, uk: Hoehe = dg ? unterDach : bis - DECKE_DICKE;
    const raeume: (Raum & { nr?: string })[] = [...g.kerne.flatMap(kernRaeume), ...g.wohnungen.flatMap(w => w.raeume.map(r => ({ ...r, nr: w.nr }))), ...g.frei];
    const auf: { r: Rechteck; u: number; o: number; art: Oeffnung['art'] }[] = [];
    const oeffnen = (r: Rechteck, u: number, o: number, art: Oeffnung['art'], mehr: Partial<Oeffnung> = {}) => { auf.push({ r, u, o, art }); oeffnungen.push({ art, r, z0: von + u, z1: Math.min(von + o, dg ? Infinity : bis - DECKE_DICKE), geschoss: k, ...mehr }); };
    // Türen: Öffnung und das geschlossene Blatt als dünne Linie.
    for (const t of g.tueren) {
      const h2 = t.breite / 2, r: Rechteck = t.achse === 'x' ? { x0: t.bei - h2, x1: t.bei + h2, y0: t.wand[0], y1: t.wand[1] } : { y0: t.bei - h2, y1: t.bei + h2, x0: t.wand[0], x1: t.wand[1] }, o = t.haus ? HAUSTUER.hoehe : TUER_HOCH;
      const e = t.haus ? g.eingaenge?.find(q => (lang(q.seite) ? t.achse === 'x' : t.achse === 'y') && Math.abs(q.bei - t.bei) < 0.02) : undefined;
      const s = t.hoehe ?? 0;
      oeffnen(r, s, s + o, t.haus ? 'haustuer' : 'tuer', { ...(e ? { seite: e.seite } : {}), ...(s ? { z1: Math.min(von + s + o, bis) } : {}) });
      if (t.ohneBlatt) continue;
      const m = t.haus ? (t.wand[0] + t.wand[1]) / 2 : t.auf > 0 ? t.wand[1] - 0.02 : t.wand[0] + 0.02;
      setzen('tuerblatt', fl(t.achse === 'x' ? { ...r, y0: m - 0.02, y1: m + 0.02 } : { ...r, x0: m - 0.02, x1: m + 0.02 }), von + s, von + s + o, { geschoss: k, ...(t.haus ? { von: 'haustuer' as const } : {}) });
    }
    // Die Haustür auf dem Zwischenpodest des Geschosses darunter reicht bis in dieses: dieselbe Öffnung, auch durch die Decke in der Fassade.
    const durch = hohe(folge[i - 1]);
    for (const q of durch) oeffnen(q.r, 0, q.o, q.haus ? 'haustuer' : 'tuer', q.haus ? { seite: 'hinten' } : {});
    for (const r of raeume) {
      for (const f of r.fenster) {
        // Lukarnen und Dachflächenfenster sitzen in der Dachfläche, nicht in einer Wand.
        if ((f.dach === 'lukarne' && !f.quergiebel) || f.dach === 'dachfenster') continue;
        // Das Glas des Quergiebels und seine Stirn über der Traufe setzt das Dach unten.
        if (f.quergiebel) { const q = wandVor(f, wand); if (q) { auf.push({ r: q.r, u: 0, o: 99, art: 'fenster' }); oeffnungen.push({ art: 'fenster', r: q.r, z0: von, z1: von + f.oben!, geschoss: k }); setzen('gelaender', fl(streifen(q.s, q.bei, q.p0, q.p1, q.d - GELAENDER.dick, q.d)), von, von + GELAENDER.hoch, { geschoss: k, von: 'fenster', seite: q.s }); } continue; }
        const w = wandVor(f, wand);
        if (!w) continue;
        const [u, o] = fensterHoehe(f, bis - von), m = w.d / 2;
        oeffnen(w.r, u, o, 'fenster');
        setzen('glas', fl(streifen(w.s, w.bei, w.p0, w.p1, m - GLAS_DICK / 2, m + GLAS_DICK / 2)), von + u, von + o, { geschoss: k, von: f.dach === 'einschnitt' ? 'einschnitt' : f.seite === 'loggia' ? 'loggia' : 'fenster', seite: w.s, nr: r.nr });
        if (f.seite === 'loggia') continue;
        const us = [uVon(w.s, w.p0), uVon(w.s, w.p1)], a = bilder[w.s].fenster.find(q => q.mitGelaender && Math.abs(q.z0 - von - u) < 0.05 && q.u0 < Math.max(...us) - 0.3 && q.u1 > Math.min(...us) + 0.3);
        // Unter dem Schrägdach zeichnet das Dachmodell die Giebelfenster: raumhohes Glas im Giebel trägt sein Geländer.
        if (a || (dg && u < 0.05 && !f.tuer)) setzen('gelaender', fl(streifen(w.s, w.bei, w.p0, w.p1, w.d - GELAENDER.dick, w.d)), von + u, von + u + GELAENDER.hoch, { geschoss: k, von: 'fenster', seite: w.s });
      }
      if (r.art === 'loggia' && !r.einschnitt) for (const s of r.offen ?? []) {
        const t = r.teile[0], [p0, p1] = lang(s) ? [t.x0, t.x1] : [t.y0, t.y1], bei = s === 'vorn' ? t.y1 : s === 'hinten' ? t.y0 : s === 'ende' ? t.x1 : t.x0;
        oeffnen(streifen(s, bei, p0, p1, 0, wand), 0, r.oben ?? 99, 'loggia', { seite: s, tief: (lang(s) ? t.y1 - t.y0 : t.x1 - t.x0) + wand });
        setzen('gelaender', fl(streifen(s, bei, p0, p1, wand - GELAENDER.dick, wand)), von, von + GELAENDER.hoch, { geschoss: k, von: 'loggia', seite: s, nr: r.nr });
      }
    }
    // ---- Wände: ohne die Öffnungen bis unter Decke oder Dach, darin Brüstung und Sturz.
    const innenVoll = dg && i ? folge[i - 1].innen : g.innen, abseite: Flaeche = [];
    if (dg) {
      const aussenF = ohne(fl(weit(g.band, LEICHT)), fl(g.band), ...g.kerne.map(c => fl(weit(c.rahmen, 0.01))), ...raeume.filter(r => r.einschnitt).map(r => fl(r.teile[0])), ...raeume.flatMap(r => r.fenster).filter(f => f.quergiebel).map(f => fl({ x0: f.quergiebel![0], x1: f.quergiebel![1], y0: f.seite === 'vorn' ? T / 2 : -1, y1: f.seite === 'vorn' ? T + 1 : T / 2 })));
      abseite.push(...gemeinsam(aussenF, innenVoll));
      // Neben dem Treppenhaus, wo es über die Abseite hinaus an die Fassade reicht, stehen seine Wände weiter.
      for (const c of g.kerne) for (const [y0, y1] of [[c.rahmen.y0, g.band.y0]]) if (y1 - y0 > 0.02) for (const x of [c.rahmen.x0 - MASSE.wandTragend, c.rahmen.x1]) setzen('tragwand', gemeinsam(fl({ x0: x, x1: x + MASSE.wandTragend, y0, y1: y1 - LEICHT + 0.001 }), innenVoll), von, uk, { geschoss: k });
    }
    const lukAuf = dg ? lukarnen.filter(l => !l.quer).map(l => { const q = l.fuss.map(lokal); return { r: { x0: Math.min(...q.map(p => p[0])), x1: Math.max(...q.map(p => p[0])), y0: Math.min(...q.map(p => p[1])) - 9, y1: Math.max(...q.map(p => p[1])) + 9 }, u: zuHaus(l.z0) - von, o: 99, seite: l.seite }; }) : [];
    const wandTeile = (art: BauteilArt, f: Flaeche, off0: { r: Rechteck; u: number; o: number }[]) => {
      if (!f.length) return;
      // Reicht die Haustür auf dem Zwischenpodest in dieses Geschoss, liegt sie unter dem schmaleren Fenster des Treppenhauses: beide in gleich breite Streifen.
      const off = !durch.length ? off0 : off0.flatMap(q => { const mit = off0.filter(p => p !== q && p.r.x0 < q.r.x1 - 0.005 && p.r.x1 > q.r.x0 + 0.005 && p.r.y0 < q.r.y1 - 0.005 && p.r.y1 > q.r.y0 + 0.005), xs = [q.r.x0, ...mit.flatMap(p => [p.r.x0, p.r.x1]).filter(x => x > q.r.x0 + 0.005 && x < q.r.x1 - 0.005), q.r.x1].sort((a, b) => a - b); return xs.slice(1).map((x, n) => ({ ...q, r: { ...q.r, x0: xs[n], x1: x } })); });
      const da = off.map(q => ({ ...q, f: imRechteck(f, weit(q.r, 0.002)) })).filter(q => flaecheMass(q.f) > 1e-4);
      setzen(art, ohneRechtecke(f, da.map(q => weit(q.r, 0.002))), von, uk, { geschoss: k });
      for (const q of da) {
        // Zwei Öffnungen übereinander in derselben Wand (Treppenhaus, hausfenster.ts): dazwischen ein Stück Wand, nicht von jeder aus bis zu Boden und Decke.
        const gleiche = da.filter(p => p !== q && Math.abs(p.r.x0 - q.r.x0) < 0.01 && Math.abs(p.r.x1 - q.r.x1) < 0.01 && Math.abs(p.r.y0 - q.r.y0) < 0.01 && Math.abs(p.r.y1 - q.r.y1) < 0.01), unten = Math.max(0, ...gleiche.filter(p => p.o <= q.u + 1e-6).map(p => p.o));
        if (q.u - unten > 0.02) setzen(art, q.f, von + unten, von + q.u, { geschoss: k });
        if (gleiche.some(p => p.u >= q.o - 1e-6)) continue;
        if (dg ? q.o < 50 : von + q.o < (uk as number) - 0.02) setzen(art, q.f, von + q.o, uk, { geschoss: k });
      }
    };
    wandTeile('aussenwand', ohneTeil(dg ? aussen[i] : g.aussen, innenVoll), auf);
    wandTeile('tragwand', g.tragend, auf);
    wandTeile('wand', ohneTeil(g.waende, g.tragend), auf);
    // Vor einer Lukarne reicht die Abseite nur bis zu ihrem Sims.
    if (g.dachraum?.quer) wandTeile('abseite', abseite, []);
    else for (const s of ['vorn', 'hinten'] as const) wandTeile('abseite', imRechteck(abseite, { x0: -1, x1: L + 1, y0: s === 'vorn' ? T / 2 : -1, y1: s === 'vorn' ? T + 1 : T / 2 }), lukAuf.filter(q => q.seite === s));

    // ---- Decke unter dem Geschoss: so weit das obere oder das untere reicht, ohne Treppenauge und Schacht.
    const unter = folge[i - 1], loecher: Rechteck[] = [];
    if (unter) for (const c of unter.kerne) {
      const o = gleicherKern(g, c);
      if (!o) continue;
      loecher.push(treppenloch(c));
      if (c.lift && o.lift) loecher.push(c.lift.teile[0]);
    }
    for (const r of loecher) augen.push({ geschoss: k, r });
    loecher.push(...durch.map(q => q.r));
    const gleich = unter && flaecheMass(unter.aussen) === flaecheMass(g.aussen), grund = unter ? (dg || gleich ? aussen[i] : vereint(unter.aussen, g.aussen)) : g.aussen;
    setzen('decke', loecher.length ? ohneRechtecke(grund, loecher) : grund, von - DECKE_DICKE, von, { geschoss: k });
    const letzte = i === folge.length - 1;
    if (letzte && !dg) setzen(schraeg ? 'decke' : 'dachplatte', g.aussen, bis - DECKE_DICKE, bis, { geschoss: k });
    // Dachrand, wo über dem Geschoss Dach liegt.
    if (!schraeg && g.geschoss.art !== 'unter') {
      const frei = letzte ? g.aussen : ohne(g.aussen, folge[i + 1].aussen);
      if (flaecheMass(frei) > 0.05) for (const r of g.aussen.map(v => v[0])) for (const b of randStreifen(r, RAND_BREIT)) setzen('dachrand', gemeinsam([[b]], frei), bis, bis + DACHRAND, { geschoss: k });
    }
    // ---- Treppe zum nächsten Geschoss: jeder Lauf mit so vielen Steigungen, wie der Grundriss Stufenkanten zeichnet.
    const ueber = folge[i + 1];
    for (const c of g.kerne) if (gleicherKern(ueber, c)) {
      const hoehe = bis - von, anteil = c.podestAnteil ?? 0.5, loch = treppenloch(c), pr: Rechteck = { x0: loch.x0, x1: loch.x1, y0: c.rahmen.y0, y1: c.rahmen.y0 + MASSE.podest }, zP = von + hoehe * anteil;
      podeste.push({ r: pr, z: zP, geschoss: k });
      setzen('podest', fl(pr), zP - PODEST_DICKE, zP, { geschoss: k });
      c.laeufe.forEach((l, j) => {
        const ab = l.lauflinie[0][1] > l.lauflinie[l.lauflinie.length - 1][1], ys = l.stufen.map(s => s[0][1]).sort((a, b) => (ab ? b - a : a - b)), xs = l.stufen[0].map(p => p[0]), x0 = Math.min(...xs), x1 = Math.max(...xs);
        const s = (hoehe * (j ? 1 - anteil : anteil)) / ys.length, z0 = j ? zP : von, weg = Math.abs(ys[ys.length - 1] - ys[0]) || 1, steil = (s * (ys.length - 1)) / weg;
        const nase = (y: number) => z0 + Math.abs(y - ys[0]) * steil, punkte: Punkt[] = [[ys[0], z0], [ys[0], z0 + s]];
        for (let n = 1; n < ys.length; n++) punkte.push([ys[n], z0 + n * s], [ys[n], z0 + (n + 1) * s]);
        laeufe.push({ geschoss: k, kern: c.rahmen, x0, x1, punkte, unten: y => nase(y) - LAUF_DICKE });
        for (let n = 0; n + 1 < ys.length; n++) setzen('treppe', fl({ x0, x1, y0: Math.min(ys[n], ys[n + 1]), y1: Math.max(ys[n], ys[n + 1]) }), p => nase(p[1]) - LAUF_DICKE, z0 + (n + 1) * s, { geschoss: k });
        // Das Geländer am Auge, 1.00 m über den Stufenkanten.
        const xg = j ? x0 - 0.03 : x1 + 0.03;
        setzen('gelaender', fl({ x0: xg - 0.02, x1: xg + 0.02, y0: Math.min(...ys), y1: Math.max(...ys) }), p => nase(p[1]) + s, p => nase(p[1]) + s + GELAENDER.hoch, { geschoss: k, von: 'treppe' });
      });
    } else if (letztesGeschoss(h, g) && i && gleicherKern(unter, c)) { const z = treppenZug(c, true).gelaender; if (z) setzen('gelaender', fl(gelaenderBand(z)), von, von + GELAENDER.hoch, { geschoss: k, von: 'treppe' }); }

    // ---- Aussenräume vor der Fassade, Vordach.
    for (const p of g.plaetze ?? []) {
      for (const q of p.stuetzen ?? []) { const d = STUETZE.dick / 2; setzen('stuetze', fl({ x0: q.x - d, x1: q.x + d, y0: q.y - d, y1: q.y + d }), q.unten, von - BALKON_PLATTE, { geschoss: k, von: 'balkon', seite: p.seite, nr: p.nr }); }
      if (p.art === 'balkon') { setzen('balkon', fl(p.rechteck), von - BALKON_PLATTE, von, { geschoss: k, von: 'balkon', seite: p.seite, nr: p.nr }); for (const s of SEITEN) if (s !== GEGEN[p.seite]) setzen('gelaender', fl(gelaenderInnen(p, s)), von, von + GELAENDER.hoch, { geschoss: k, von: 'balkon', seite: p.seite, nr: p.nr }); }
      if (p.art === 'terrasse') for (const q of terrassenGelaender(p)) setzen('gelaender', fl(gelaenderBand(q)), von, von + GELAENDER.hoch, { geschoss: k, von: 'terrasse', seite: p.seite, nr: p.nr });
    }
    for (const p of g.garten ?? []) setzen('sitzplatz', fl(p.sitzplatz), von - 0.12, von, { geschoss: k, seite: p.seite, nr: p.nr });
    if (g.geschoss.name === 'Erdgeschoss') for (const e of g.eingaenge ?? []) setzen('vordach', fl(vorFassade(e.seite, e.bei - VORDACH.breite / 2, e.bei + VORDACH.breite / 2, VORDACH.tiefe, L, T)), von + schwelleVon(e) + VORDACH.unten, von + schwelleVon(e) + VORDACH.unten + VORDACH.dicke, { geschoss: k, seite: e.seite });
    // ---- Die Luft darin.
    if (!dg) setzen('raum', g.aussen, von, bis, { geschoss: k });
  });

  // ---- Unter der Bodenplatte, wo sie über dem Gelände liegt.
  for (const f of fundament(h, gel)) setzen('fundament', f.flaeche, f.unten, f.oben, { geschoss: f.geschoss, seite: f.seite });

  // ---- Schrägdach: jede Dachfläche mit ihrer Dicke, offen, wo eine Lukarne, ein Einschnitt, ein Fenster oder der Schacht durchgeht.
  if (modell && dach) {
    const oben = folge.filter(g => !g.dachraum).at(-1)!, boden = oben.geschoss.bis - eg, k = folge.at(-1)!.dachraum ? folge.at(-1)!.kurz : undefined, ringVon = (t: { punkte: readonly (readonly number[])[] }): Ring => t.punkte.map(lokal);
    const einschnitte = eigene.filter(t => t.art === 'einschnitt').map(ringVon), fenster = eigene.filter(t => t.art === 'dachFenster');
    const lk = lukarnen.map(l => ({ l, fuss: l.fuss.map(lokal), auf: l.dach.flatMap(d => gemeinsam([[d.map(lokal)]], [[l.fuss.map(lokal)]])) }));
    const schacht = folge.at(-1)!.dachraum ? folge.at(-1)!.kerne.flatMap(c => (c.lift ? [weit(c.lift.teile[0], 0.2)] : [])) : [];
    const loecher: Flaeche[] = [...einschnitte.map((r): Flaeche => [[r]]), ...lk.map(x => x.auf), ...fenster.map((t): Flaeche => [[ringVon(t)]]), ...schacht.map(fl)].filter(f => f.length);
    for (const t of ziegel) { const z = ebeneVon(t); setzen('dach', loecher.length ? ohne([[ringVon(t)]], ...loecher) : [[ringVon(t)]], p => z(p) - DACH_AUFBAU, z, { geschoss: k }); }
    for (const t of fenster) { const z = ebeneVon(t); setzen('glas', [[ringVon(t)]], p => z(p) - 0.09, p => z(p) - 0.05, { geschoss: k, von: 'dachfenster' }); }
    // Ohne Dachgeschoss (Estrich) trägt die Aussenwand das Dach bis unter seine Fläche.
    if (!folge.at(-1)!.dachraum) setzen('aussenwand', ohne(oben.aussen, oben.innen), boden, unterDach);
    setzen('raum', einschnitte.length ? ohne(oben.aussen, ...einschnitte.map((r): Flaeche => [[r]])) : oben.aussen, boden, p => dach(p) ?? boden, { geschoss: k });
    for (const { l, fuss, auf } of lk) {
      const xs = fuss.map(p => p[0]), ys = fuss.map(p => p[1]), [x0, x1] = [Math.min(...xs), Math.max(...xs)], z0 = zuHaus(l.z0), z1 = zuHaus(l.z1), vorn = l.seite === 'vorn', yf = vorn ? Math.max(...ys) : Math.min(...ys), innen = vorn ? -1 : 1;
      const quer = (a: number, b: number): Rechteck => ({ x0, x1, y0: Math.min(yf + innen * a, yf + innen * b), y1: Math.max(yf + innen * a, yf + innen * b) }), front = quer(0, LEICHT), lr = l.rahmen;
      const flaechen = l.dach.map(d => ({ ring: d.map(lokal), z: ((pk): ((p: Punkt) => number) => { const n = normal(pk); return p => { const w = inLandesnetz(p); return zuHaus(pk[0][2] - (n[0] * (w[0] - pk[0][0]) + n[1] * (w[1] - pk[0][1])) / n[2]); }; })(d) }));
      const uk = (p: Punkt) => Math.min(...flaechen.map(f => f.z(p))) - l.dicke;
      for (const f of flaechen) setzen('lukarneDach', [[f.ring]], p => f.z(p) - l.dicke, f.z, { geschoss: k, von: 'lukarne', seite: l.seite, ...(l.quer ? { quer: true as const } : {}) });
      setzen('raum', auf, p => (dach(p) ?? z0) - DACH_AUFBAU, p => Math.max(dach(p) ?? z0, uk(p)), { geschoss: k, von: 'lukarne' });
      if (l.quer) {
        // Die Stirn ist die Aussenwand, in voller Dicke bis unter das Dach des Giebels; das Glas steht in ihr bis zum Boden.
        const stirn = quer(0, wand), loch = { ...stirn, x0: x0 + lr, x1: x1 - lr }, glasUnten = z0 + l.bruestung, glasOben = z1 - l.sturz, mehr = { geschoss: k, von: 'lukarne' as const, seite: l.seite, quer: true as const };
        for (const w of [{ ...stirn, x1: x0 + lr }, { ...stirn, x0: x1 - lr }]) setzen('aussenwand', fl(w), p => unterDach(p), uk, mehr);
        setzen('aussenwand', fl(loch), glasOben, uk, mehr);
        setzen('glas', fl({ ...quer(0.08, 0.08 + GLAS_DICK), x0: x0 + lr, x1: x1 - lr }), glasUnten, glasOben, mehr);
        for (const x of [x0, x1 - LEICHT]) setzen('lukarneWand', gemeinsam(fl({ x0: x, x1: x + LEICHT, y0: vorn ? -1 : wand, y1: vorn ? T - wand : T + 1 }), auf), p => unterDach(p), p => Math.max(unterDach(p), uk(p)), mehr);
        continue;
      }
      const wange = [{ ...front, x1: x0 + lr }, { ...front, x0: x1 - lr }], loch = { ...front, x0: x0 + lr, x1: x1 - lr };
      for (const w of wange) setzen('lukarneWand', fl(w), p => unterDach(p), uk, { geschoss: k, von: 'lukarne', seite: l.seite });
      setzen('lukarneWand', fl(loch), p => unterDach(p), z0 + l.bruestung, { geschoss: k, von: 'lukarne', seite: l.seite });
      setzen('lukarneWand', fl(loch), z1 - l.sturz, uk, { geschoss: k, von: 'lukarne', seite: l.seite });
      setzen('glas', fl({ ...quer(LEICHT / 2 - GLAS_DICK / 2, LEICHT / 2 + GLAS_DICK / 2), x0: x0 + lr, x1: x1 - lr }), z0 + l.bruestung, z1 - l.sturz, { geschoss: k, von: 'lukarne', seite: l.seite });
      for (const x of [x0, x1 - LEICHT]) setzen('lukarneWand', gemeinsam(fl({ x0: x, x1: x + LEICHT, y0: -1, y1: T + 1 }), auf), p => unterDach(p), p => Math.max(unterDach(p), uk(p)), { geschoss: k, von: 'lukarne', seite: l.seite });
      // Der Sims zwischen Front und Abseite.
      const dgG = folge.at(-1)!; if (dgG.dachraum) { const b = vorn ? dgG.band.y1 : dgG.band.y0; setzen('lukarneWand', fl({ x0, x1, y0: Math.min(b, yf), y1: Math.max(b, yf) }), z0 - 0.05, z0, { geschoss: k, von: 'lukarne' }); }
    }
    // Dacheinschnitt: die Wand unter der Brüstung und die Wangen von der Brüstung bis zur Abseite.
    for (const r of folge.at(-1)!.wohnungen.flatMap(w => w.raeume).filter(r => r.einschnitt)) {
      const t = r.teile[0], b = folge.at(-1)!.band, vorn = r.einschnitt === 'vorn', y0 = vorn ? b.y1 : t.y0 - LEICHT, y1 = vorn ? t.y1 + LEICHT : b.y0;
      setzen('abseite', fl(vorn ? { x0: t.x0, x1: t.x1, y0: t.y1, y1: t.y1 + LEICHT } : { x0: t.x0, x1: t.x1, y0: t.y0 - LEICHT, y1: t.y0 }), boden, unterDach, { geschoss: k, von: 'einschnitt', seite: r.einschnitt });
      for (const x of [t.x0 - LEICHT, t.x1]) setzen('abseite', fl({ x0: x, x1: x + LEICHT, y0, y1 }), boden, unterDach, { geschoss: k, von: 'einschnitt' });
    }
    for (const r of schacht) { setzen('aufbau', ohne(fl(r), fl(weit(r, -0.2))), unterDach, boden + SCHACHTKOPF, { geschoss: k }); setzen('aufbau', fl(r), boden + SCHACHTKOPF - 0.2, boden + SCHACHTKOPF, { geschoss: k }); }
    for (const t of eigene.filter(t => t.art === 'kamin' && t.normale[2] > 0.9)) setzen('kamin', [[ringVon(t)]], p => (dach(p) ?? boden) - 0.02, zuHaus(t.punkte[0][2]));
  }
  // Die Bezüge der Aufbauten auf ihre Dachfläche zeigen in diese Liste.
  const nr = new Map(eigene.map((t, i) => [modell!.m.teile.indexOf(t), i])), bezug = (i: number | undefined) => (i == null ? undefined : nr.get(i));
  const dachTeile = eigene.map(({ auf, in: drin, ...t }): DachTeil => ({ ...t, punkte: t.punkte.map(q => [q[0], q[1], zuHaus(q[2])]), ...(bezug(auf) != null ? { auf: bezug(auf) } : {}), ...(bezug(drin) != null ? { in: bezug(drin) } : {}) }));
  return { teile, oeffnungen, laeufe, podeste, augen, knicke, dach, dachTeile };
}

/** So hoch über dem Boden liegt der Grundriss des Dachgeschosses, Meter (Annahme, wie im Werkplan). */
export const PLAN_HOEHE = 1.2;
/**
 * Der Grundriss des Dachgeschosses aus denselben Bauteilen: schwarz, was auf Planhöhe geschnitten ist (Giebel, Wände neben dem
 * Treppenhaus), grau die Abseiten und Wangen; darunter dünn der Kniestock an der Fassade. Bis zum 25. Dezember stand dort eine
 * Aussenwand von 0.47 m, wo der Schnitt eine Abseite von 0.12 m und die Fassade 1.70 m weiter aussen zeigte.
 */
export interface DachgeschossPlan { schwarz: Flaeche; grau: Flaeche; duenn: Flaeche; /** Glas der Lukarnen; Dachflächenfenster und die Dächer der Lukarnen, über der Planhöhe. */ glas: Rechteck[]; darueber: Flaeche }
/**
 * `alle`: die Häuser des Projekts. Ohne sie trägt eine Hälfte eines Doppelhauses das Dach eines Einzelhauses, und der Plan zeichnete andere
 * Lukarnen als jede andere Zeichnung (sechste Abnahme, Kehlhofstrasse 22: 7.86 bis 10.20 statt 7.99 bis 9.15 m, 1.5 m hinter der Fassade).
 */
export function dachgeschossPlan(h: Haus, g: Grundriss, alle: Haus[]): DachgeschossPlan | null {
  if (!g.dachraum) return null;
  const l = bauteile(h, null, alle), z = g.geschoss.von - (h.grundrisse.find(x => x.geschoss.name === 'Erdgeschoss')?.geschoss.von ?? 0) + PLAN_HOEHE, eigen = l.teile.filter(b => b.geschoss === g.kurz);
  const voll = [...h.grundrisse].filter(x => x.geschoss.art === 'voll').sort((a, b) => b.geschoss.bis - a.geschoss.bis)[0], T = h.koerper.tiefe, L = h.koerper.laenge, b = g.band, [w0, w1] = g.dachraum.walmEnden, quer = !!g.dachraum.quer;
  // Der Giebel, so weit das Dach dort höher als die Planhöhe liegt; an einer abgewalmten Stirn steht keiner.
  const ab = Math.min(quer ? b.x0 : b.y0, Math.max(0, (PLAN_HOEHE + DACH_AUFBAU - g.dachraum.kniestock) / Math.tan((g.dachraum.neigung * Math.PI) / 180)));
  const giebel = gemeinsam(ohne(voll.aussen, voll.innen), fl(quer ? { x0: ab, x1: L - ab, y0: -1, y1: T + 1 } : { x0: w0 ? L / 2 : -1, x1: w1 ? L / 2 : L + 1, y0: ab, y1: T - ab }));
  const grau = eigen.filter(x => (x.art === 'abseite' || x.art === 'lukarneWand') && typeof x.unten === (x.art === 'abseite' ? 'number' : 'function') && typeof x.oben === 'function')
    // Die Wangen einer Lukarne nur, wo das Dach unter der Planhöhe liegt; weiter innen sind sie Schräge über dem Raum.
    .flatMap(x => (x.art === 'abseite' ? x.flaeche : [{ y0: -1, y1: ab }, { y0: T - ab, y1: T + 1 }].flatMap(r => gemeinsam(x.flaeche, fl({ x0: -1, x1: L + 1, ...r })))));
  const neben = eigen.filter(x => x.art === 'tragwand' && x.flaeche.every(v => v[0].every(p => p[1] <= b.y0 + 0.01 || p[1] >= b.y1 - 0.01))).flatMap(x => x.flaeche);
  // Am Quergiebel steht die Aussenwand durch: links und rechts des Glases so schwarz wie im Giebel.
  const stirn = eigen.filter(x => x.art === 'aussenwand' && x.quer && x.von === 'lukarne' && typeof x.unten === 'function').flatMap(x => x.flaeche);
  return { schwarz: [...giebel, ...neben, ...stirn], grau, duenn: [...voll.aussen, ...voll.innen], glas: eigen.filter(x => x.art === 'glas' && x.von === 'lukarne' && (x.oben as number) > z).map(x => kasten(x.flaeche)), darueber: eigen.filter(x => x.von === 'dachfenster' || x.art === 'lukarneDach').flatMap(x => x.flaeche) };
}

/** Der Plan jedes Dachgeschosses, einmal mit allen Häusern gerechnet: Seite, Planset und Bericht malen `Grundriss.dachplan`, die Freigabe misst ihn. */
export function dachplaeneSetzen(haeuser: Haus[]): void {
  for (const h of haeuser) for (const g of h.grundrisse) { const plan = dachgeschossPlan(h, g, haeuser); if (plan) g.dachplan = plan; }
}

/** Das Geländer eines Balkons an seiner Kante `s`, innerhalb der Platte. */
function gelaenderInnen(p: Aussenplatz, s: Seite): Rechteck {
  const r = p.rechteck, d = GELAENDER.dick;
  return s === 'vorn' ? { ...r, y0: r.y1 - d } : s === 'hinten' ? { ...r, y1: r.y0 + d } : s === 'ende' ? { ...r, x0: r.x1 - d } : { ...r, x1: r.x0 + d };
}
/** Je Kante eines Rings ein Streifen nach innen, `d` breit. */
function randStreifen(r: Ring, d: number): Ring[] {
  const links = r.reduce((s, a, i) => { const b = r[(i + 1) % r.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) > 0 ? 1 : -1;
  return r.flatMap((a, i): Ring[] => { const b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-6) return []; const n: Punkt = [(-(b[1] - a[1]) / l) * d * links, ((b[0] - a[0]) / l) * d * links]; return [[a, b, [b[0] + n[0], b[1] + n[1]], [a[0] + n[0], a[1] + n[1]]]]; });
}
function normal(p: readonly (readonly number[])[]): [number, number, number] {
  let x = 0, y = 0, z = 0;
  p.forEach((a, i) => { const b = p[(i + 1) % p.length]; x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]); });
  return [x, y, z];
}

/**
 * Dasselbe für ein Haus, von dem es nur den Baukörper gibt (die Volumenstudie ohne Grundriss): Aussenwände, Decken, Dachrand. Der Schnitt
 * A–A zeichnet damit auch ohne Bauprojekt.
 */
export function bauteileAusKoerper(k: Haus['koerper'], wand: number, gel?: Pick<Gelaende, 'neigung' | 'fall' | 'raster' | 'ebene'> | null): Bauteilliste {
  const { ex, ey, inLandesnetz } = achsen(k), eg = k.geschosse.find(g => g.name === 'Erdgeschoss')?.von ?? 0, lok = (p: Punkt): Punkt => { const dx = p[0] - k.mitte[0], dy = p[1] - k.mitte[1]; return [dx * ex[0] + dy * ex[1] + k.laenge / 2, dx * ey[0] + dy * ey[1] + k.tiefe / 2]; };
  const gs = k.geschosse.filter(g => g.art !== 'attika' || !k.schraegdach).map(g => ({ g, f: [[g.umriss.map(lok)]] as Flaeche })).sort((a, b) => a.g.von - b.g.von), teile: Bauteil[] = [];
  gs.forEach(({ g, f }, i) => {
    const von = g.von - eg, bis = g.bis - eg, r = f[0][0], drauf = gs[i + 1]?.f;
    teile.push({ art: 'raum', flaeche: f, unten: von, oben: bis, geschoss: g.name }, { art: 'decke', flaeche: i ? vereint(gs[i - 1].f, f) : f, unten: von - DECKE_DICKE, oben: von, geschoss: g.name });
    for (const b of randStreifen(r, wand)) teile.push({ art: 'aussenwand', flaeche: gemeinsam([[b]], f), unten: von, oben: bis - DECKE_DICKE, geschoss: g.name });
    if (!drauf) teile.push({ art: 'dachplatte', flaeche: f, unten: bis - DECKE_DICKE, oben: bis, geschoss: g.name });
    const frei = drauf ? ohne(f, drauf) : f;
    if (g.art !== 'unter' && !k.schraegdach && flaecheMass(frei) > 0.05) for (const b of randStreifen(r, RAND_BREIT)) teile.push({ art: 'dachrand', flaeche: gemeinsam([[b]], frei), unten: bis, oben: bis + DACHRAND, geschoss: g.name });
  });
  if (gs.length && mitGelaende(gel)) { const z = gelaendeAmHaus(k, gel); for (const f of fundamentUm(gs[0].f.map(v => v[0]), wand, gs[0].g.von - eg - DECKE_DICKE, p => z(inLandesnetz(p)), gs[0].g.name)) teile.push({ art: 'fundament', flaeche: f.flaeche, unten: f.unten, oben: f.oben, geschoss: f.geschoss, seite: f.seite }); }
  return { teile, oeffnungen: [], laeufe: [], podeste: [], augen: [], knicke: [], dach: null, dachTeile: [] };
}
