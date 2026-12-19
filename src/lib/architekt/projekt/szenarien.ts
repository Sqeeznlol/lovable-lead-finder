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
 * Hauptnutzfläche (Annahme, bis Tim anders entscheidet).
 */
import type { Baurecht, Variante } from '@/lib/architekt/typen';
import { achsen, bauprojekt } from './index';
import { MIX } from './katalog';
import { sonnenAnteil, zurStrasse } from './ort';
import type { Bauprojekt, Befund } from './typen';
import { uWert, wandBefunde, wandDicke, WANDAUFBAUTEN, type Wandaufbau, type WandArt } from './wand';

export type SzenarioId = 'ruhig' | 'zimmer' | 'familien' | 'maximal';
interface Vorgabe { id: SzenarioId; name: string; ziel: string; mix: Record<number, number>; ohneOrtMuster: boolean; wand: WandArt; zimmerMax?: number; mixGewicht?: number; kernKosten?: number }

/** Die Szenarien; Mix je als Annahme (Markt, nicht gelesen), wie der Grundmix in katalog.ts. */
export const SZENARIEN: Vorgabe[] = [
  { id: 'ruhig', name: 'Ruhig', ziel: 'Grundriss folgt dem Ort: über Eck oder Nebenräume zur Strasse, Zimmer zur ruhigen Seite', mix: MIX, ohneOrtMuster: false, wand: 'putz' },
  { id: 'zimmer', name: 'Mehr Zimmer', ziel: 'durchgesteckte Wohnungen, grösser, ohne Rücksicht auf die Strasse', mix: { 3.5: 0.3, 4.5: 0.7 }, ohneOrtMuster: true, wand: 'putz', mixGewicht: 3, kernKosten: 0.6 },
  { id: 'familien', name: 'Familien', ziel: 'grosse Wohnungen ab 4.5 Zimmern, Gärten im Erdgeschoss', mix: { 3.5: 0.2, 4.5: 0.6, 5.5: 0.2 }, ohneOrtMuster: false, wand: 'holz', mixGewicht: 8, kernKosten: 1 },
  { id: 'maximal', name: 'Viele Wohnungen', ziel: 'kleinere Wohnungen, so viele wie Platz haben', mix: { 1.5: 0.2, 2.5: 0.5, 3.5: 0.3 }, ohneOrtMuster: true, wand: 'klinker', zimmerMax: 3.5, mixGewicht: 3, kernKosten: 0 },
];

/** Dieselben Wohnungen mit einer anderen Aussenwand: die Wand ändert Dicke, Fläche und Aussehen, nicht den Mix. */
export interface Fassade { art: WandArt; wand: Wandaufbau; u: number; dicke: number; projekt: Bauprojekt; hnf: number; ausnuetzung: number; rot: Befund[] }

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
}

const de = (n: number, s = 0) => n.toLocaleString('de-CH', { minimumFractionDigits: s, maximumFractionDigits: s });

/** Ein Szenario, das sein Ziel an diesem Ort nicht erreicht: es steht nicht als Variante da, nur als Satz (Jury 19. Dezember). */
export interface NichtErreicht { id: SzenarioId; name: string; grund: string }
export interface SzenarienErgebnis { szenarien: Szenario[]; empfohlen: SzenarioId; grund: string; nichtErreicht: NichtErreicht[] }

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

export function szenarien(v: Variante, recht?: Parameters<typeof bauprojekt>[1] & Partial<Pick<Baurecht, 'zone'>>): SzenarienErgebnis | null {
  const aus: Szenario[] = [];
  const nichtErreicht: NichtErreicht[] = [];
  const innenAlt = v.koerper.reduce((t, k) => t + k.geschosse.filter(g => g.art === 'voll').reduce((u, g) => u + g.innen, 0), 0);
  const rechne = (s: Vorgabe, art: WandArt): Fassade | null => {
    const wand = WANDAUFBAUTEN[art];
    const dicke = wandDicke(wand);
    const p = bauprojekt(v, recht, { wand: dicke, mix: s.mix, ohneOrtMuster: s.ohneOrtMuster, zimmerMax: s.zimmerMax, mixGewicht: s.mixGewicht, kernKosten: s.kernKosten });
    if ('grund' in p) return null;
    const hoehe = Math.max(...p.haeuser.flatMap(h => h.grundrisse.map(g => g.geschoss.bis))) + 0.3;
    p.befunde.push(...wandBefunde(wand, hoehe));
    const innenNeu = p.haeuser.reduce((t, h) => t + h.grundrisse.filter(g => g.geschoss.art === 'voll').reduce((u, g) => u + (g.band.x1 - g.band.x0) * (g.band.y1 - g.band.y0), 0), 0);
    const ausnuetzung = (v.ziffer.erreicht * (innenAlt > 0 ? Math.min(1, innenNeu / innenAlt) : 1)) / Math.max(1, v.ziffer.flaeche);
    return { art, wand, u: uWert(wand), dicke, projekt: p, hnf: p.flaechen.HNF, ausnuetzung, rot: p.befunde.filter(b => b.hart && !b.ok) };
  };
  let basis: Bauprojekt | undefined;
  // Jede Variante hat ihre eigene Aussenwand, solange eine frei ist (Julian, 19. Dezember: «die Häuser sehen immer gleich
  // aus»): sonst standen «Ruhig» und «Mehr Zimmer» beide verputzt da.
  const benutzt = new Set<WandArt>();
  for (const s of SZENARIEN) {
    const frei = (Object.keys(WANDAUFBAUTEN) as WandArt[]).find(a => !benutzt.has(a));
    const art = benutzt.has(s.wand) && frei ? frei : s.wand;
    const eigen = rechne(s, art);
    if (!eigen) continue;
    const p = eigen.projekt;
    if (s.id === 'ruhig') basis = p;
    const verfehlt = zielVerfehlt(s.id, p, basis);
    if (verfehlt) { nichtErreicht.push({ id: s.id, name: s.name, grund: verfehlt }); continue; }
    // Gleich ist derselbe Mix mit bis 2 % Unterschied in der Hauptnutzfläche: dann zählt das erste Szenario.
    const mixText = p.mix.map(x => `${x.anzahl} × ${de(x.zimmer, 1)}`).join(', ');
    if (aus.some(a => a.mixText === mixText && Math.abs(a.hnf - p.flaechen.HNF) <= 0.02 * a.hnf)) continue;
    benutzt.add(art);
    const andere = (Object.keys(WANDAUFBAUTEN) as WandArt[]).filter(a => a !== art).map(a => rechne(s, a)).filter((f): f is Fassade => !!f);
    const sonne = v.ort ? sonneAmWohnen(p, v.ort) : null;
    const zimmerStrasse = p.haeuser.reduce((t, h) => {
      const { winkel } = achsen(h.koerper);
      return t + h.grundrisse.flatMap(g => g.wohnungen).flatMap(w => w.raeume).filter(r => r.art === 'zimmer' && r.fassaden.some(sd => zurStrasse(winkel(sd), v.ort))).length;
    }, 0);
    aus.push({
      id: s.id, name: s.name, ziel: s.ziel, projekt: p, wand: eigen.wand, u: eigen.u, dicke: eigen.dicke,
      wohnungen: p.wohnungen.length, mixText,
      hnf: eigen.hnf, ausnuetzung: eigen.ausnuetzung, zifferArt: v.ziffer.art, sonne, zimmerStrasse, rot: eigen.rot,
      fassaden: [eigen, ...andere], gegen: '',
    });
  }
  if (!aus.length) return null;
  // «Ruhig» heisst es nur, wenn kein Zimmer an der Strasse liegt oder es deutlich die wenigsten hat; sonst ist es der
  // Grundmix am Ort. In Lachen stand «Ruhig empfohlen: 47 Zimmer an der Strasse» (Julians PDF, 19. Dezember).
  const r = aus.find(a => a.id === 'ruhig');
  if (r && !ruhigVerdient(r, aus)) { r.name = 'Ausgewogen'; r.ziel = 'Grundmix 20 % 2.5, 45 % 3.5, 35 % 4.5 Zimmer, Grundriss nach dem Ort'; }
  const sortiert = [...aus].sort((a, b) => a.rot.length - b.rot.length || a.zimmerStrasse - b.zimmerStrasse || b.hnf - a.hnf);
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
  const grund = `«${e.name}» empfohlen: ${e.rot.length ? `${e.rot.length} verletzte ${e.rot.length === 1 ? 'Regel' : 'Regeln'}` : 'keine verletzte Regel'}, ${e.zimmerStrasse ? `${e.zimmerStrasse} Zimmer an der Strasse` : 'kein Zimmer an der Strasse'}, ${de(e.hnf)} m² Hauptnutzfläche (Regel: erst wenige Verstösse, dann ruhige Zimmer, dann Fläche).${tausch}`;
  return { szenarien: aus, empfohlen: e.id, grund, nichtErreicht };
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
