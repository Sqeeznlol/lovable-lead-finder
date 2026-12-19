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
  eingang: 'Haustür 1.00 m (HFA-Richtlinie WHA), Vordach 2.40 m breit (Annahme); Treppenhausfenster auf halber Geschosshöhe am Podest',
};
const TUER = 1.0, TUER_H = 2.3, VORDACH = 2.4;
const DECKE = 0.3, STURZ = 0.5, GELAENDER = 1.0, DACHRAND = 0.3;

export interface AnsichtRechteck { u0: number; u1: number; z0: number; z1: number }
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
}

const KURZ: Record<string, string> = { Norden: 'Nord', Osten: 'Ost', Süden: 'Süd', Westen: 'West', Nordosten: 'Nordost', Südosten: 'Südost', Südwesten: 'Südwest', Nordwesten: 'Nordwest' };

/** Die Ansicht einer Seite. `neigung`/`fall`: Ebene des Geländes (ort.ts), sonst eben. */
export function ansicht(h: Haus, seite: Seite, wand: number, gel?: { neigung: number; fall: number | null } | null): Ansicht {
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
    for (const f of wohnRaeume.flatMap(r => r.fenster).filter(f => f.seite === seite)) {
      const hoehe = f.flaeche / Math.max(0.01, Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]));
      const p0 = u(f.a[0], f.a[1]), p1 = u(f.b[0], f.b[1]);
      const z1 = bis - STURZ, z0 = Math.max(von + DECKE, z1 - hoehe);
      fenster.push({ u0: Math.min(p0, p1), u1: Math.max(p0, p1), z0, z1 });
    }
    // Treppenhausfenster sitzen am Zwischenpodest, eine halbe Geschosshöhe versetzt: daran erkennt man die Treppe an der
    // Fassade (Jury 19. Dezember). Im Erdgeschoss der Zugangsseite steht die Haustür, im obersten Geschoss bleibt es unter der Decke.
    for (const f of g.kerne.flatMap(c => c.treppenhaus.fenster).filter(f => f.seite === seite)) {
      if (istEG && seite === 'hinten') continue;
      const p0 = u(f.a[0], f.a[1]), p1 = u(f.b[0], f.b[1]);
      const oben = g === oberstesVoll || g.geschoss.art !== 'voll';
      const mitte = oben ? bis - STURZ - 0.6 : bis;
      fenster.push({ u0: Math.min(p0, p1), u1: Math.max(p0, p1), z0: mitte - 0.6, z1: mitte + 0.6 });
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

/** Die vier Ansichten, nach Himmelsrichtung geordnet (Nord, Ost, Süd, West, soweit das Haus so steht). */
export function ansichten(h: Haus, wand: number, gel?: { neigung: number; fall: number | null } | null): Ansicht[] {
  const ORD = ['Nord', 'Nordost', 'Ost', 'Südost', 'Süd', 'Südwest', 'West', 'Nordwest'];
  return (['vorn', 'ende', 'hinten', 'anfang'] as Seite[]).map(s => ansicht(h, s, wand, gel)).sort((a, b) => ORD.indexOf(a.richtung) - ORD.indexOf(b.richtung));
}
