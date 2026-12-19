/**
 * Die vier Ansichten eines Hauses (Nord, Ost, Süd, West), aus dem Grundriss
 * abgeleitet, wie sie ein Architekt 1:100 zeichnet: Geschosse mit
 * Deckenstirn, Fenster an ihrer Stelle im Grundriss (darum übereinander,
 * wo die Räume übereinander liegen), Brüstung, Loggien als Öffnung mit
 * Geländer, Attika mit seinem Rücksprung, Dachrand, Sockel und Gelände.
 *
 *   Fenster 2.00 m hoch, Sturz 0.50 m unter der nächsten Decke (wie das
 *   3D-Modell, gltf.ts). Geländer 1.00 m (SIA 358, Ziff. 3.2.1: Schutzhöhe
 *   1.00 m). Dachrand 0.30 m über der obersten Decke, Sockel 0.30 m
 *   (Annahme). Das Gelände steht als Linie auf Höhe des Erdgeschossbodens
 *   und, wo das Haus ein Untergeschoss hat und der Hang bekannt ist, mit
 *   seinem Gefälle entlang der Fassade (Ebene aus ort.ts).
 *
 * Koordinaten: u entlang der Fassade, wie man davor steht, von links nach
 * rechts; z Meter über dem Erdgeschossboden.
 */
import { achsen } from './index';
import { himmelsrichtung } from './ort';
import type { Haus, Seite } from './typen';

export const ANSICHT_QUELLE = {
  gelaender: 'SIA 358 Ziff. 3.2.1: Schutzhöhe von Geländern 1.00 m',
  annahme: 'Annahme: Fenster 2.00 m hoch, Sturz 0.50 m unter der Decke, Dachrand und Sockel je 0.30 m',
  zeichnung: 'Fenster auf gemeinsamen Achsen, Storenkasten 0.20 m im Sturz, Flügel bis 1.20 m, Sockel 0.30 m über dem Gelände, Attika heller (zurückversetzt), Untergeschoss gestrichelt; Bäume und Figur 1.75 m als Massstab',
  eingang: 'Haustür 1.00 m (HFA-Richtlinie WHA), Vordach 2.40 m breit (Annahme); Treppenhausfenster am Zwischenpodest, zwischen den Decken, ohne Storen',
};
const TUER = 1.0, TUER_H = 2.3, VORDACH = 2.4;
/** Podestfenster: Unterkante 0.25 m über dem Podest (innen Geländer 1.00 m), Oberkante 0.15 m unter der nächsten Decke (Annahme). */
export const PODEST_UNTEN = 0.25, PODEST_OBEN = 0.15;
const DECKE = 0.3, STURZ = 0.5, GELAENDER = 1.0, DACHRAND = 0.3;
/** Storenkasten 0.20 m hoch im Sturz, Flügel höchstens 1.20 m breit, Sockel 0.30 m über dem Gelände (Annahmen wie oben). */
export const STOREN = 0.2, FLUEGEL = 1.2, SOCKEL = 0.3, FIGUR = 1.75;
/** Fenster, deren Mitten näher als so viel liegen, stehen auf einer Achse (höchstens so weit verschoben). */
const ACHSE_FANG = 0.3;

export interface AnsichtRechteck { u0: number; u1: number; z0: number; z1: number; /** Fenster am Treppenpodest: ohne Storen. */ treppe?: boolean; /** Raumhohes Fenster am Wohnen, mit Geländer 1.00 m (sprache.ts). */ raumhoch?: boolean; /** Raum hinter dem Fenster. */ raum?: string }
export interface AnsichtGeschoss extends AnsichtRechteck { name: string; zurueck: boolean }
export interface Ansicht {
  seite: Seite;
  /** «Süd» usw.: wohin die Fassade schaut. */
  richtung: string;
  breite: number;
  geschosse: AnsichtGeschoss[];
  fenster: AnsichtRechteck[];
  loggien: (AnsichtRechteck & { gelaender: number })[];
  dach: number;
  /** Gelände an den beiden Enden der Fassade, Meter über dem EG-Boden. */
  gelaende: [number, number];
  /** Tiefster Punkt des Hauses (Untergeschoss). */
  unten: number;
  /** Haustür und Vordach am Treppenhaus, nur an der Zugangsseite (aussen.ts: Eingang am Treppenhaus auf der Rückseite). */
  eingaenge: (AnsichtRechteck & { vordach: AnsichtRechteck })[];
  /** Absturzsicherung der Dachterrasse vor dem zurückversetzten Attika, an der Fassadenflucht; null ohne Rücksprung auf dieser Seite. */
  terrasse: (AnsichtRechteck & { rueck: number }) | null;
  /** Gemeinsame Fensterachsen (u der Mitte): Fenster übereinander stehen auf derselben Achse (Lücke 5). */
  achsen: number[];
  /** Je Fenster der Storenkasten im Sturz (Rafflamellenstoren) und die Zahl der Flügel. */
  storen: (AnsichtRechteck | null)[];
  fluegel: number[];
  /** Sockel im eigenen Ton, der Unterkante des Geländes nach: Vieleck (u, z). */
  sockel: [number, number][];
  /** Was unter dem Gelände liegt (Untergeschoss), gestrichelt. */
  verdeckt: AnsichtRechteck[];
  /** Koten der Böden und des Dachrands: relativ und, wo bekannt, in m ü. M. */
  koten: { z: number; text: string }[];
  /** Bäume und eine Figur (1.75 m) als Massstab, neben dem Haus. */
  baeume: { u: number; hoehe: number; krone: number }[];
  figur: { u: number; hoehe: number };
  /** Gesims und Deckenbänder (z), aus der Architektursprache (sprache.ts); leer ohne. */
  gesimse: number[];
  /** Dach: flach mit Dachrand, oder Satteldach mit First über der Traufe (Giebel an den Stirnseiten). */
  dachform: { art: 'flach' } | { art: 'sattel'; first: number; giebel: boolean };
}

const KURZ: Record<string, string> = { Norden: 'Nord', Osten: 'Ost', Süden: 'Süd', Westen: 'West', Nordosten: 'Nordost', Südosten: 'Südost', Südwesten: 'Südwest', Nordwesten: 'Nordwest' };

/** Die Ansicht einer Seite. `neigung`/`fall`: Ebene des Geländes (ort.ts), sonst eben. */
export function ansicht(h: Haus, seite: Seite, wand: number, gel?: { neigung: number; fall: number | null } | null): Ansicht {
  const roh = ansichtRoh(h, seite, wand, gel);
  return ergaenzen(roh, h);
}

function ansichtRoh(h: Haus, seite: Seite, wand: number, gel?: { neigung: number; fall: number | null } | null): Omit<Ansicht, 'achsen' | 'storen' | 'fluegel' | 'sockel' | 'verdeckt' | 'koten' | 'baeume' | 'figur' | 'gesimse' | 'dachform'> {
  const k = h.koerper, { winkel, ex, ey } = achsen(k);
  const L = k.laenge, T = k.tiefe;
  const laengs = seite === 'vorn' || seite === 'hinten';
  const breite = laengs ? L : T;
  // Von aussen gesehen: rechts ist, was im Uhrzeigersinn weiter liegt.
  const u = (x: number, y: number) => seite === 'hinten' ? x : seite === 'vorn' ? L - x : seite === 'ende' ? y : T - y;
  const eg = h.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')?.geschoss.von ?? 0;
  const geschosse: AnsichtGeschoss[] = [], fenster: AnsichtRechteck[] = [], loggien: Ansicht['loggien'] = [], eingaenge: Ansicht['eingaenge'] = [];
  const voll = h.grundrisse.filter(g => g.geschoss.art === 'voll');
  const oberstesVoll = voll.reduce<(typeof voll)[number] | undefined>((a, g) => (!a || g.geschoss.bis > a.geschoss.bis ? g : a), undefined);
  let terrasse: Ansicht['terrasse'] = null;
  for (const g of h.grundrisse) {
    const von = g.geschoss.von - eg, bis = g.geschoss.bis - eg;
    const b = g.band;
    const a0 = laengs ? 0 : u(0, b.y0 - wand), a1 = laengs ? L : u(0, b.y1 + wand);
    const zurueck = g.geschoss.art === 'attika' && laengs;
    geschosse.push({ name: g.kurz, u0: Math.min(a0, a1), u1: Math.max(a0, a1), z0: von, z1: bis, zurueck });
    const istEG = g.geschoss.name === 'Erdgeschoss';
    // Hauseingang: am Treppenhaus auf der Rückseite (aussen.ts), wie ihn der Lageplan zeichnet.
    if (istEG && seite === 'hinten') for (const c of g.kerne) {
      const m = u((c.rahmen.x0 + c.rahmen.x1) / 2, 0);
      eingaenge.push({ u0: m - TUER / 2, u1: m + TUER / 2, z0: von, z1: von + TUER_H, vordach: { u0: m - VORDACH / 2, u1: m + VORDACH / 2, z0: von + TUER_H + 0.25, z1: von + TUER_H + 0.4 } });
    }
    const wohnRaeume = g.wohnungen.flatMap(w => w.raeume);
    for (const f of wohnRaeume.flatMap(r => r.fenster.map(f => ({ ...f, raum: r.art }))).filter(f => f.seite === seite)) {
      const hoehe = f.flaeche / Math.max(0.01, Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]));
      const p0 = u(f.a[0], f.a[1]), p1 = u(f.b[0], f.b[1]);
      const z1 = bis - STURZ, z0 = Math.max(von + DECKE, z1 - hoehe);
      fenster.push({ u0: Math.min(p0, p1), u1: Math.max(p0, p1), z0, z1, raum: f.raum, ...(f.raum === 'wohnen' && h.gestalt?.wohnenRaumhoch !== false && hoehe >= 1.9 ? { raumhoch: true } : {}) });
    }
    // Treppenhausfenster sitzen am Zwischenpodest (halbe Geschosshöhe, wie schnitt-b.ts die Läufe teilt), jedes auf
    // derselben Höhe über seinem Podest und ganz zwischen zwei Decken (Jury 19. Dezember: «quer über den Decken», «das
    // oberste auf anderer Höhe»). Ein Podest gibt es nur, wo die Treppe ins nächste Geschoss weitergeht. Kein Storenkasten.
    const naechstes = h.grundrisse.find(x => Math.abs(x.geschoss.von - g.geschoss.bis) < 0.01);
    if (naechstes?.kerne.length) for (const f of g.kerne.flatMap(c => c.treppenhaus.fenster).filter(f => f.seite === seite)) {
      const p0 = u(f.a[0], f.a[1]), p1 = u(f.b[0], f.b[1]);
      const podest = von + (bis - von) / 2;
      // Über der Haustür steht das Vordach: dort bleibt das Podestfenster des Erdgeschosses weg (es läge im Vordach).
      if (istEG && eingaenge.some(e => Math.min(p0, p1) < e.vordach.u1 && Math.max(p0, p1) > e.vordach.u0)) continue;
      fenster.push({ u0: Math.min(p0, p1), u1: Math.max(p0, p1), z0: podest + PODEST_UNTEN, z1: bis - PODEST_OBEN, treppe: true });
    }
    if (g.geschoss.art === 'attika' && laengs && oberstesVoll) {
      const vb = oberstesVoll.band;
      const rueck = seite === 'hinten' ? b.y0 - vb.y0 : vb.y1 - b.y1;
      if (rueck > 0.5) terrasse = { u0: 0, u1: L, z0: oberstesVoll.geschoss.bis - eg + DACHRAND, z1: oberstesVoll.geschoss.bis - eg + DACHRAND + GELAENDER, rueck };
    }
    const raeume = [...g.kerne.map(c => c.treppenhaus), ...wohnRaeume];
    for (const r of raeume.filter(r => r.art === 'loggia' && r.offen?.includes(seite))) {
      const t = r.teile[0];
      const p0 = laengs ? u(t.x0, 0) : u(0, t.y0), p1 = laengs ? u(t.x1, 0) : u(0, t.y1);
      loggien.push({ u0: Math.min(p0, p1), u1: Math.max(p0, p1), z0: von + DECKE, z1: bis, gelaender: von + DECKE + GELAENDER });
    }
  }
  // Hinter dem Geländer der Dachterrasse beginnt das Glas des Attikas erst über der Schutzhöhe (Jury 19. Dezember: «wirkt
  // wie eine Brüstung mitten durchs Glas»); das Geländer steht vorn und wird über den Fenstern gezeichnet.
  if (terrasse) for (const f of fenster) if (f.z0 >= terrasse.z0 - 0.01 && f.z0 < terrasse.z1) f.z0 = Math.min(f.z1 - 0.6, terrasse.z1);
  const dach = Math.max(...geschosse.map(g => g.z1)) + DACHRAND;
  const unten = Math.min(0, ...geschosse.map(g => g.z0));
  // Gelände entlang der Fassade: Gefälle der Ebene in Richtung der Fassade, um die Mitte auf dem EG-Boden.
  let gelaende: [number, number] = [0, 0];
  if (gel && gel.fall != null && unten < 0) {
    // Richtung, in der u wächst, im Landesnetz.
    const d = seite === 'hinten' ? ex : seite === 'vorn' ? [-ex[0], -ex[1]] : seite === 'ende' ? ey : [-ey[0], -ey[1]];
    const w = Math.atan2(d[1], d[0]);
    const steigung = -gel.neigung * Math.cos(w - gel.fall);
    gelaende = [-steigung * breite / 2, steigung * breite / 2].map(z => Math.max(unten, z)) as [number, number];
  }
  return { seite, richtung: KURZ[himmelsrichtung(winkel(seite))] ?? himmelsrichtung(winkel(seite)), breite, geschosse, fenster, loggien, dach, gelaende, unten, eingaenge, terrasse };
}

/**
 * Was eine Ansicht zur Zeichnung macht (Lücke 5): Fenster auf gemeinsamen Achsen, Storenkasten und Flügel, Sockel dem
 * Gelände nach, Untergeschoss gestrichelt, Koten, Bäume und Figur als Massstab.
 */
function ergaenzen(a: Omit<Ansicht, 'achsen' | 'storen' | 'fluegel' | 'sockel' | 'verdeckt' | 'koten' | 'baeume' | 'figur' | 'gesimse' | 'dachform'>, h: Haus): Ansicht {
  // Achsen: Mitten der Fenster, von links nach rechts, zusammengefasst, solange sie näher als der Fang liegen.
  const mitten = a.fenster.map(f => (f.u0 + f.u1) / 2).sort((x, y) => x - y);
  const gruppen: number[][] = [];
  for (const m of mitten) { const g = gruppen[gruppen.length - 1]; if (g && m - g[0] <= 2 * ACHSE_FANG) g.push(m); else gruppen.push([m]); }
  const achsen = gruppen.map(g => Math.round(((g[0] + g[g.length - 1]) / 2) * 1000) / 1000);
  const fenster = a.fenster.map(f => {
    const m = (f.u0 + f.u1) / 2, z = achsen.reduce((b, x) => (Math.abs(x - m) < Math.abs(b - m) ? x : b), achsen[0]);
    const d = Math.abs(z - m) <= ACHSE_FANG + 1e-9 ? z - m : 0;
    return { ...f, u0: f.u0 + d, u1: f.u1 + d };
  });
  const storen = fenster.map(f => (f.treppe ? null : { u0: f.u0 - 0.05, u1: f.u1 + 0.05, z0: f.z1, z1: f.z1 + STOREN }));
  const fluegel = fenster.map(f => Math.max(1, Math.ceil((f.u1 - f.u0) / FLUEGEL - 1e-9)));
  const [g0, g1] = a.gelaende;
  const sockel: [number, number][] = [[0, g0], [a.breite, g1], [a.breite, Math.max(g1, 0) + SOCKEL], [0, Math.max(g0, 0) + SOCKEL]];
  const tief = Math.min(g0, g1);
  const verdeckt = a.geschosse.filter(g => g.z0 < tief - 0.01).map(g => ({ u0: g.u0, u1: g.u1, z0: g.z0, z1: Math.min(g.z1, tief) }));
  const kote = h.koerper.kote, eg = h.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss')?.geschoss.von ?? 0;
  const rel = (z: number) => (Math.abs(z) < 0.005 ? '±0.00' : `${z > 0 ? '+' : '−'}${Math.abs(z).toFixed(2)}`);
  const koten = [...new Set(a.geschosse.map(g => Math.round(g.z0 * 100) / 100)), Math.round(a.dach * 100) / 100]
    .sort((x, y) => x - y).map(z => ({ z, text: kote == null ? rel(z) : `${rel(z)} = ${(kote + eg + z).toFixed(2)}` }));
  const baeume = [{ u: -4.5, hoehe: Math.min(12, Math.max(7, a.dach * 0.8)), krone: 2.6 }, { u: a.breite + 4.5, hoehe: Math.min(10, Math.max(6, a.dach * 0.65)), krone: 2.2 }];
  // Gesims über dem Erdgeschoss und Deckenbänder der Vollgeschosse (Fassade und Ansicht 3): an der Oberkante jedes
  // Vollgeschosses unter dem obersten, wo die Sprache es verlangt.
  const g = h.gestalt;
  const gesimse = g?.gesims ? a.geschosse.filter(x => !x.zurueck && x.z0 >= -0.01 && x.z1 < a.dach - 0.5).map(x => Math.round(x.z1 * 100) / 100) : [];
  // Satteldach: First längs des Hauses; an den Stirnseiten (anfang, ende) steht der Giebel.
  const giebel = a.seite === 'anfang' || a.seite === 'ende';
  const dachform: Ansicht['dachform'] = g?.dach === 'sattel' && g.neigung
    ? { art: 'sattel', first: Math.round((a.dach + Math.tan(g.neigung * Math.PI / 180) * h.koerper.tiefe / 2) * 100) / 100, giebel }
    : { art: 'flach' };
  return { ...a, fenster, achsen, storen, fluegel, sockel, verdeckt, koten, baeume, figur: { u: -1.5, hoehe: FIGUR }, gesimse, dachform };
}

/** Die vier Ansichten, nach Himmelsrichtung geordnet (Nord, Ost, Süd, West, soweit das Haus so steht). */
export function ansichten(h: Haus, wand: number, gel?: { neigung: number; fall: number | null } | null): Ansicht[] {
  const ORD = ['Nord', 'Nordost', 'Ost', 'Südost', 'Süd', 'Südwest', 'West', 'Nordwest'];
  return (['vorn', 'ende', 'hinten', 'anfang'] as Seite[]).map(s => ansicht(h, s, wand, gel)).sort((a, b) => ORD.indexOf(a.richtung) - ORD.indexOf(b.richtung));
}
