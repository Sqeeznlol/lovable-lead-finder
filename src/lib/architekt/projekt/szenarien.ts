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
 * Recht), ist sie nie die Empfehlung (Abnahme 25. Dezember, Uster): gibt es eine ohne, gilt die, sonst keine.
 */
import type { Baukoerper, Baurecht, Variante } from '@/lib/architekt/typen';
import type { FigurArt } from '@/lib/architekt/figuren';
import { achsen, bauprojekt, fugenVon, UNGEPLANT, ungeplant } from './index';
import { BEGEHBAR_REGEL } from './begehbar';
import { MIX } from './katalog';
import { FIGUR_NAME } from '@/lib/architekt/figuren';
import { sonnenAnteil, zurStrasse } from './ort';
import { varianteZu } from './stand';
import type { Bauprojekt, Befund, ProjektErgebnis } from './typen';
import { uWert, wandBefunde, wandDicke, WANDAUFBAUTEN, type Wandaufbau, type WandArt } from './wand';

export type SzenarioId = 'ruhig' | 'zimmer' | 'familien' | 'maximal' | FigurArt;
interface Vorgabe { id: SzenarioId; name: string; ziel: string; mix: Record<number, number>; ohneOrtMuster: boolean; wand: WandArt; zimmerMax?: number; mixGewicht?: number; kernKosten?: number }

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

const de = (n: number, s = 0) => n.toLocaleString('de-CH', { minimumFractionDigits: s, maximumFractionDigits: s });

/** Ein Szenario, das sein Ziel an diesem Ort nicht erreicht: es steht nicht als Variante da, nur als Satz (Jury 19. Dezember). */
export interface NichtErreicht { id: SzenarioId; name: string; grund: string }
export interface SzenarienErgebnis { szenarien: Szenario[]; /** Null: jede Variante verletzt eine harte Regel (Begehbarkeit, Recht), empfohlen ist dann keine. */ empfohlen: SzenarioId | null; /** Die Variante, die zuerst dasteht: die empfohlene, sonst die mit den wenigsten Verletzungen. */ zuerst: SzenarioId; grund: string; nichtErreicht: NichtErreicht[] }

const mixVon = (p: Bauprojekt) => p.mix.map(x => `${x.anzahl} × ${de(x.zimmer, 1)}`).join(', ');
const zimmerSumme = (p: Bauprojekt) => p.mix.reduce((t, m) => t + m.anzahl * m.zimmer, 0);
const familienAnteil = (p: Bauprojekt) => p.mix.filter(m => m.zimmer >= 4.5).reduce((t, m) => t + m.anzahl, 0) / Math.max(1, p.wohnungen.length);

/**
 * Erreicht das Szenario sein Ziel gegenüber dem Grundmix am Ort («ruhig»)? Sonst ist sein Name irreführend
 * (Jury 19. Dezember: «Viele Wohnungen» mit derselben Zahl Wohnungen). Massstab je Ziel, kein Geschmack:
 * mehr Zimmer, mehr Wohnungen, mindestens die Hälfte der Wohnungen ab 4.5 Zimmern.
 */
function zielVerfehlt(id: SzenarioId, p: Bauprojekt, basis: Bauprojekt | undefined): string | null {
  if (!basis || id === 'ruhig') return null;
  if (id === 'maximal' && p.wohnungen.length <= basis.wohnungen.length) return `nicht mehr als ${basis.wohnungen.length} Wohnungen; mit einem Treppenhaus passen hier nicht mehr`;
  if (id === 'zimmer' && zimmerSumme(p) <= zimmerSumme(basis)) return 'nicht mehr Zimmer als der Grundmix';
  if (id === 'familien' && (familienAnteil(p) < 0.5 || familienAnteil(p) <= familienAnteil(basis))) return `nur ${de(familienAnteil(p) * 100)} % der Wohnungen ab 4.5 Zimmern, 5.5 Zimmer haben keinen Platz`;
  return null;
}

/**
 * Fehlen dem stufenlosen Zugang nur wenige Stufen, steht das Haus so viel höher oder tiefer, dass er aufgeht, wie ein Architekt
 * ±0.00 nach der Haustür setzt (Zufallsprüfung 25. Dezember: an drei von 42 Parzellen ging wegen zwei oder drei Stufen keine
 * Variante auf). Der neue Boden gilt nur, wenn dabei keine Regel verletzt ist: Höhe, Keller am Hang, Wege. Zusammengebaute
 * Häuser bleiben, wie sie stehen: ihre Böden gehören zusammen.
 */
export const BODEN_RUECKEN = 1.0;
function stufenlosGestellt(v: Variante, p: Bauprojekt, plane: (v: Variante) => ProjektErgebnis): Bauprojekt {
  const rot = p.befunde.filter(b => b.hart && !b.ok);
  if (!rot.length || rot.some(b => b.regel !== 'Stufenloser Zugang') || p.haeuser.some(h => h.koerper.versatz || fugenVon(h.koerper, v.koerper.filter(o => Math.hypot(o.mitte[0] - h.koerper.mitte[0], o.mitte[1] - h.koerper.mitte[1]) > 0.01)).length)) return p;
  // Je Haus: wie hoch die Stufen seiner Wege sind, und ob die Strasse höher liegt als die Haustür.
  const um = v.koerper.map(k => {
    const h = p.haeuser.find(x => Math.hypot(x.koerper.mitte[0] - k.mitte[0], x.koerper.mitte[1] - k.mitte[1]) < 0.01);
    const wege = (p.aussen?.eingaenge ?? []).filter(e => h && (e.haus === h.name || e.haus.startsWith(`${h.name}, `)) && e.profil?.treppen.length);
    const hoehe = Math.max(0, ...wege.map(e => e.profil!.treppen.reduce((t, x) => t + x.hoehe, 0)));
    const q = wege[0]?.profil?.punkte;
    return q && k.kote != null ? hoehe * Math.sign(q[q.length - 1].z - q[0].z) : 0;
  });
  if (um.some(Boolean) && !um.some(u => Math.abs(u) > BODEN_RUECKEN)) for (const f of [1, 0.6, 1.4]) {
    const koerper = v.koerper.map((k, i): Baukoerper => {
      const d = um[i] * f;
      return !d ? k : { ...k, kote: k.kote! + d, gelaendeUeberEg: (k.gelaendeUeberEg ?? 0) - d, ...(k.gelaendeSpanne ? { gelaendeSpanne: [k.gelaendeSpanne[0] - d, k.gelaendeSpanne[1] - d] as [number, number] } : {}), ...(k.graben ? { graben: k.graben.map(g => ({ ...g, boden: g.boden + d })) } : {}) };
    });
    const n = plane({ ...v, koerper });
    if (!('grund' in n) && !n.befunde.some(b => b.hart && !b.ok)) return n;
  }
  // Liegt die Strasse zu weit über oder unter dem Haus, bleibt das oberste Geschoss weg, wo dann vier Wohnungen bleiben: erst ab
  // fünf verlangt das Recht den stufenlosen Zugang (§ 239b PBG). Die Seite sagt es.
  if (!v.koerper.some(k => k.geschosse.some(g => g.art === 'attika'))) return p;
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

export function szenarien(v: Variante, recht?: Parameters<typeof bauprojekt>[1] & Partial<Pick<Baurecht, 'zone'>>, nachher?: (v: Variante, p: Bauprojekt) => void): SzenarienErgebnis | null {
  const aus: Szenario[] = [];
  const nichtErreicht: NichtErreicht[] = [];
  const innenAlt = (v.planKoerper ?? v.koerper).reduce((t, k) => t + k.geschosse.filter(g => g.art === 'voll').reduce((u, g) => u + g.innen, 0), 0);
  const rechne = (s: Vorgabe, art: WandArt, figur?: NonNullable<Variante['figuren']>[number]): Fassade | null => {
    const vx: Variante = figur ? { ...v, koerper: figur.koerper, ziffer: { ...v.ziffer, erreicht: figur.erreicht } } : v;
    const wand = WANDAUFBAUTEN[art];
    const dicke = wandDicke(wand);
    const plane = (x: Variante) => bauprojekt(x, recht, { wand: dicke, mix: s.mix, ohneOrtMuster: s.ohneOrtMuster, zimmerMax: s.zimmerMax, mixGewicht: s.mixGewicht, kernKosten: s.kernKosten });
    let p = plane(vx);
    if ('grund' in p) return null;
    p = stufenlosGestellt(vx, p, plane);
    const hoehe = Math.max(...p.haeuser.flatMap(h => h.grundrisse.map(g => g.geschoss.bis))) + 0.3;
    p.befunde.push(...wandBefunde(wand, hoehe));
    const innenNeu = p.haeuser.reduce((t, h) => t + h.grundrisse.filter(g => g.geschoss.art === 'voll').reduce((u, g) => u + (g.band.x1 - g.band.x0) * (g.band.y1 - g.band.y0), 0), 0);
    // Was der Kanton am Projekt noch prüft (Schwyz), gehört vor die Empfehlung.
    nachher?.(vx, p);
    const alt = vx === v ? innenAlt : vx.koerper.reduce((t, k) => t + k.geschosse.filter(g => g.art === 'voll').reduce((u, g) => u + g.innen, 0), 0);
    const ausnuetzung = (vx.ziffer.erreicht * (alt > 0 ? Math.min(1, innenNeu / alt) : 1)) / Math.max(1, vx.ziffer.flaeche);
    return { art, wand, u: uWert(wand), dicke, projekt: p, hnf: p.flaechen.HNF, ausnuetzung, rot: p.befunde.filter(b => b.hart && !b.ok), variante: varianteZu(v, p, figur) };
  };
  let basis: Bauprojekt | undefined;
  // Wie die Figur der Studie heisst: ein Haus ist ein Einzelhaus, mehrere stehen frei.
  const studieFigur = v.planKoerper?.length === 1 ? 'Haus in der Zeile' : v.koerper.length === 1 ? 'Einzelhaus' : `${v.koerper.length} freistehende Häuser`;
  // Jede Variante hat ihre eigene Aussenwand, solange eine frei ist (Julian, 19. Dezember: «die Häuser sehen immer gleich
  // aus»): sonst standen «Ruhig» und «Mehr Zimmer» beide verputzt da.
  const benutzt = new Set<WandArt>();
  for (const s of SZENARIEN) {
    const frei = (Object.keys(WANDAUFBAUTEN) as WandArt[]).find(a => !benutzt.has(a));
    const art = benutzt.has(s.wand) && frei ? frei : s.wand;
    let eigen = rechne(s, art);
    if (!eigen) continue;
    let p = eigen.projekt;
    if (s.id === 'ruhig') basis = p;
    const verfehlt = zielVerfehlt(s.id, p, basis) ?? (s.id === 'ruhig' ? null : leerText(p));
    if (verfehlt) { nichtErreicht.push({ id: s.id, name: s.name, grund: verfehlt }); continue; }
    // Gleich ist derselbe Mix mit bis 2 % Unterschied in der Hauptnutzfläche: dann zählt das erste Szenario.
    const mixText = mixVon(p);
    if (aus.some(a => a.mixText === mixText && Math.abs(a.hnf - p.flaechen.HNF) <= 0.02 * a.hnf)) continue;
    let andere = (Object.keys(WANDAUFBAUTEN) as WandArt[]).filter(a => a !== art).map(a => rechne(s, a)).filter((f): f is Fassade => !!f);
    // Geht der Grundriss mit dieser Wand nicht auf, mit einer anderen aber schon, steht das Haus mit der anderen da.
    const sauber = eigen.rot.length ? andere.find(f => !f.rot.length) : undefined;
    if (sauber) { andere = [eigen, ...andere.filter(f => f !== sauber)]; eigen = sauber; p = eigen.projekt; if (s.id === 'ruhig') basis = p; }
    benutzt.add(eigen.art);
    const sonne = v.ort ? sonneAmWohnen(p, v.ort) : null;
    const zimmerStrasse = p.haeuser.reduce((t, h) => {
      const { winkel } = achsen(h.koerper);
      return t + h.grundrisse.flatMap(g => g.wohnungen).flatMap(w => w.raeume).filter(r => r.art === 'zimmer' && r.fassaden.some(sd => zurStrasse(winkel(sd), v.ort))).length;
    }, 0);
    aus.push({
      id: s.id, name: s.name, ziel: s.ziel, projekt: p, wand: eigen.wand, u: eigen.u, dicke: eigen.dicke,
      wohnungen: p.wohnungen.length, mixText: mixVon(p),
      hnf: eigen.hnf, ausnuetzung: eigen.ausnuetzung, zifferArt: v.ziffer.art, sonne, zimmerStrasse, rot: eigen.rot,
      fassaden: [eigen, ...andere], gegen: '', figur: { art: 'studie', name: studieFigur },
    });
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
      const g = 'grund' in p0 ? p0.grund.split(/(?<=\.) /)[0].replace(/^Haus [A-Z]: /, '').replace(/\.$/, '') : 'kein Grundriss, der alle Mindestmasse hält';
      nichtErreicht.push({ id: f.art, name: f.name, grund: `${f.satz.split(';')[0]}: ${g}` });
      continue;
    }
    // Ein Flügel ohne Grundriss ist kein Haus: die Figur stünde halb leer da, und die Zeichnungen zeigten verschiedene Häuser.
    const leer = eigen.projekt.haeuser.length < f.koerper.length ? `für ${f.koerper.length - eigen.projekt.haeuser.length === 1 ? 'eines der Häuser' : 'die Häuser'} geht kein Grundriss auf` : leerText(eigen.projekt);
    if (leer) { nichtErreicht.push({ id: f.art, name: f.name, grund: `${f.satz.split(';')[0]}: ${leer}` }); continue; }
    let andere = (Object.keys(WANDAUFBAUTEN) as WandArt[]).filter(a => a !== frei).map(a => rechne(grund0, a, f)).filter((x): x is Fassade => !!x);
    const sauber = eigen.rot.length ? andere.find(x => !x.rot.length) : undefined;
    if (sauber) { andere = [eigen, ...andere.filter(x => x !== sauber)]; eigen = sauber; }
    benutzt.add(eigen.art);
    const p = eigen.projekt;
    const zimmerStrasse = p.haeuser.reduce((t, h) => {
      const { winkel } = achsen(h.koerper);
      return t + h.grundrisse.flatMap(g => g.wohnungen).flatMap(w => w.raeume).filter(r => r.art === 'zimmer' && r.fassaden.some(sd => zurStrasse(winkel(sd), v.ort))).length;
    }, 0);
    aus.push({
      id: f.art, name: f.name, ziel: f.satz, projekt: p, wand: eigen.wand, u: eigen.u, dicke: eigen.dicke,
      wohnungen: p.wohnungen.length, mixText: mixVon(p),
      hnf: eigen.hnf, ausnuetzung: eigen.ausnuetzung, zifferArt: v.ziffer.art, sonne: v.ort ? sonneAmWohnen(p, v.ort) : null, zimmerStrasse, rot: eigen.rot,
      fassaden: [eigen, ...andere], gegen: '', figur: { art: f.art, name: f.name },
    });
  }
  for (const f of v.figurenNicht ?? []) nichtErreicht.push({ id: f.art, name: FIGUR_NAME[f.art], grund: f.grund });
  if (!aus.length) return null;
  // Ein Haus, in dem ein Weg abbricht, ist kein Vorschlag: es steht als Satz da, solange eine Variante ohne diesen Fehler da ist
  // (Zufallsprüfung 25. Dezember: am Winkel stand die Haustür vor dem Flügel).
  const unbegehbar = (a: Szenario) => a.rot.find(b => b.regel === BEGEHBAR_REGEL);
  if (aus.some(a => !a.rot.length)) for (const a of aus.filter(unbegehbar)) {
    aus.splice(aus.indexOf(a), 1);
    nichtErreicht.push({ id: a.id, name: a.name, grund: `nicht begehbar: ${unbegehbar(a)!.ist}` });
  }
  // «Ruhig» heisst es nur, wenn kein Zimmer an der Strasse liegt oder es deutlich die wenigsten hat; sonst ist es der
  // Grundmix am Ort. In Lachen stand «Ruhig empfohlen: 47 Zimmer an der Strasse» (Julians PDF, 19. Dezember).
  const r = aus.find(a => a.id === 'ruhig');
  if (r && !ruhigVerdient(r, aus)) { r.name = 'Ausgewogen'; r.ziel = 'Grundmix 20 % 2.5, 45 % 3.5, 35 % 4.5 Zimmer, Grundriss nach dem Ort'; }
  // Eine andere Figur wird nur empfohlen, wenn sie mindestens 90 % der grössten Hauptnutzfläche bringt (Annahme): sonst
  // gewann in Kloten ein Doppelhaus mit der halben Fläche, weil es weniger Zimmer an der Strasse hatte.
  const hnfMax = Math.max(...aus.map(a => a.hnf));
  const waehlbar = aus.filter(a => a.figur.art === 'studie' || a.hnf >= 0.9 * hnfMax);
  // Ohne harte Verletzung zuerst unter den grossen, dann unter allen; geht keine auf, ist keine empfohlen.
  const auf = (xs: Szenario[]) => xs.filter(a => !a.rot.length);
  const sortiert = [...(auf(waehlbar).length ? auf(waehlbar) : auf(aus).length ? auf(aus) : waehlbar)].sort((a, b) => a.rot.length - b.rot.length || Number(!!leerText(a.projekt)) - Number(!!leerText(b.projekt)) || a.zimmerStrasse - b.zimmerStrasse || b.hnf - a.hnf);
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
  const grund = `${e.rot.length ? `Keine Variante geht auf, keine ist empfohlen. Am wenigsten verletzt «${e.name}»: ${e.rot.map(b => b.regel).join(', ')};` : `«${e.name}» empfohlen: keine verletzte Regel,`} ${e.zimmerStrasse ? `${e.zimmerStrasse} Zimmer an der Strasse` : 'kein Zimmer an der Strasse'}, ${de(e.hnf)} m² Hauptnutzfläche (Regel: erst wenige Verstösse, dann ruhige Zimmer, dann Fläche).${tausch}`;
  return { szenarien: aus, empfohlen: e.rot.length ? null : e.id, zuerst: e.id, grund, nichtErreicht };
}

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
 */
export function sonneAmWohnen(p: Pick<Bauprojekt, 'haeuser'>, ort: NonNullable<Variante['ort']>): number | null {
  const werte: number[] = [];
  for (const h of p.haeuser) {
    const { winkel } = achsen(h.koerper);
    for (const w of h.grundrisse.flatMap(g => g.wohnungen)) {
      const seiten = w.raeume.filter(r => r.art === 'wohnen').flatMap(r => r.fassaden);
      if (seiten.length) werte.push(Math.max(...seiten.map(sd => sonnenAnteil(winkel(sd), ort))));
    }
  }
  return werte.length ? werte.reduce((a, b) => a + b, 0) / werte.length : null;
}
