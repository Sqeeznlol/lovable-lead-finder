/** Möbel und Apparate im Grundriss des Hauses in der Zeile: sie zeigen die Grösse der Räume und stehen nur, wo sie Platz haben. */
import type { Punkt } from '@/lib/architekt/geometrie';
import { nasszelle, tuerPlatz, ueberdeckt } from './zeile-bad';
import { raumBegehen, tuerZiele } from './zeile-gang';
import { beschneiden, drinnen, mass, ZM, type ZRaum, type ZTuer } from './zeile-plan';
import { TH, type ZKern } from './zeile-spaenner';
import { stiegeVorplatz } from './zeile-stiege';

export { tuerPlatz };
export interface ZMoebel { art: 'bett' | 'kueche' | 'tisch' | 'wanne' | 'dusche' | 'wc' | 'lavabo' | 'schrank'; umriss: Punkt[] }
type Kasten = [number, number, number, number];
const kasten = ([u0, v0, u1, v1]: Kasten): Punkt[] => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
/**
 * Ganz im Raum, auf einen halben Zentimeter: ein Bett liegt nie über einer Wand. Bis zum 25. Dezember 2026 durften 0.03 m² fehlen, so viel
 * wie ein Wandstück von 12 × 25 cm (Z012, Dachgeschoss).
 */
const drin = (r: Punkt[], [a, b, c, d]: Kasten) => mass(beschneiden(r, a + 0.005, b + 0.005, c - 0.005, d - 0.005)) > (c - a - 0.01) * (d - b - 0.01) - 1e-4;
/** Platz für ein Rechteck l × t mit der Längsseite an einer waagrechten oder lotrechten Wand, die keine Fassade ist; `gut`: was sonst noch gelten muss. */
function anWand(r: ZRaum, l: number, t: number, gesperrt: Punkt[][], fassade: (m: Punkt) => boolean, gut: (q: Kasten) => boolean): Kasten | null {
  const u = r.umriss, ks = u.map((a, i) => ({ a, b: u[(i + 1) % u.length] })).map(k => ({ ...k, l: Math.hypot(k.b[0] - k.a[0], k.b[1] - k.a[1]) })).filter(k => k.l >= l - 0.01).sort((a, b) => b.l - a.l);
  for (const k of ks) {
    const w = Math.abs(k.a[1] - k.b[1]) < 0.03, s = Math.abs(k.a[0] - k.b[0]) < 0.03;
    if (!w && !s || fassade([(k.a[0] + k.b[0]) / 2, (k.a[1] + k.b[1]) / 2])) continue;
    // Gegen den Uhrzeigersinn liegt der Raum links der Kante; eine Spur schräg, steht das Möbel an ihrer vorderen Ecke.
    const innen = w ? Math.sign(k.b[0] - k.a[0]) : -Math.sign(k.b[1] - k.a[1]), x0 = w ? 1 : 0, an = innen > 0 ? Math.max(k.a[x0], k.b[x0]) : Math.min(k.a[x0], k.b[x0]);
    const lo = w ? Math.min(k.a[0], k.b[0]) : Math.min(k.a[1], k.b[1]), hi = lo + k.l;
    for (let x = lo; x + l <= hi + 0.01; x += 0.15) {
      const q: Kasten = w ? [x, Math.min(an, an + innen * t), x + l, Math.max(an, an + innen * t)] : [Math.min(an, an + innen * t), x, Math.max(an, an + innen * t), x + l];
      if (drin(u, q) && !gesperrt.some(b => ueberdeckt(kasten(q), b)) && gut(q)) return q;
    }
  }
  return null;
}

/**
 * Ein Raum an der Strassenecke steht schräg zum Achssystem des Hauses: gestellt wird im Lot seiner längsten Wand. `oben`: das Geschoss,
 * in dem die Treppen der Wohnungen ankommen; `nurKueche`: für die Suche, die nur nach ihr fragt.
 */
export function moebel(raeume: ZRaum[], tueren: ZTuer[], fassade: (m: Punkt) => boolean, wie: { oben?: boolean; nurKueche?: boolean } = {}): ZMoebel[] {
  return raeume.flatMap(r => {
    if (r.whg == null || wie.nurKueche && r.art !== 'wohnen') return [];
    // WC, Lavabo und Dusche oder Wanne stellt zeile-bad.ts, wie sie Planer und Prüfung kennen.
    if (r.art === 'bad' || r.art === 'dusche') return r.apparate ?? nasszelle(r, tueren, fassade);
    const lang = r.umriss.map((a, i) => { const b = r.umriss[(i + 1) % r.umriss.length]; return { l: Math.hypot(b[0] - a[0], b[1] - a[1]), w: Math.atan2(b[1] - a[1], b[0] - a[0]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as Punkt }; }).filter(k => !fassade(k.m)).sort((a, b) => b.l - a.l)[0];
    const w = lang?.w ?? 0, c = Math.cos(w), s = Math.sin(w), D = ([x, y]: Punkt): Punkt => [x * c + y * s, -x * s + y * c], Z = ([x, y]: Punkt): Punkt => [x * c - y * s, x * s + y * c];
    // Was schon da ist: Eingangsbereich, Treppen samt dem Platz vor ihrer ersten oder nach ihrer letzten Stufe, Türen mit ihrem Flügel.
    const treppen = raeume.filter(x => x.art === 'treppe').map(x => x.umriss.map(D)), da = [
      ...raeume.filter(x => x.art === 'entree' && x.whg === r.whg).map(x => x.umriss.map(D)), ...treppen,
      ...raeume.flatMap(x => (x.stiege ? [stiegeVorplatz(x.stiege, !!wie.oben).map(D)] : [])), ...tueren.flatMap(t => { const p = tuerPlatz(r.umriss, t); return p ? [p.map(D)] : []; }),
    ];
    return moebelIm({ ...r, umriss: r.umriss.map(D) }, da, treppen, tueren.map(t => ({ ...t, a: D(t.a), b: D(t.b) })), q => fassade(Z(q)), !!wie.nurKueche).map(x => ({ ...x, umriss: x.umriss.map(Z) }));
  });
}
function moebelIm(r: ZRaum, da: Punkt[][], treppen: Punkt[][], tueren: ZTuer[], fassade: (m: Punkt) => boolean, nurKueche: boolean): ZMoebel[] {
  const out: ZMoebel[] = [], gesperrt = [...da], steht = treppen.filter(t => t.some(p => drinnen(r.umriss, p)) || drinnen(r.umriss, [(t[0][0] + t[2][0]) / 2, (t[0][1] + t[2][1]) / 2])), ziele = tuerZiele(r.umriss, tueren);
  /** Mit dem Möbel kommt man noch von jeder Tür in den Raum und an das Möbel: ein Bett versperrt keine Nische, in der die Tür liegt. */
  const gehtNoch = (q: Kasten, vor: Punkt[], ganz: boolean) => {
    const x = raumBegehen(r.umriss, [...steht, ...out.filter(m => m.art === 'kueche' || m.art === 'bett').map(m => m.umriss), kasten(q)], [...ziele, { name: 'Möbel', orte: vor }]);
    return !x.verstellt.length && (ganz ? x.stuecke.length < 2 : x.stuecke.slice(1).every(m => m <= x.stuecke[0]));
  };
  const stelle = (art: ZMoebel['art'], l: number, t: number, frei?: (q: Kasten) => Punkt[], ganz = false) => { const q = anWand(r, l, t, gesperrt, fassade, x => !frei || gehtNoch(x, frei(x), ganz)); if (q) { gesperrt.push(kasten(q)); out.push({ art, umriss: kasten(q) }); } return !!q; };
  // Vor der Mitte jeder langen Seite; eine genügt.
  const davor = ([a, b, c, d]: Kasten): Punkt[] => { const quer = c - a > d - b, m = quer ? (a + c) / 2 : (b + d) / 2; return [0.43, 0.5, 0.6].flatMap(x => [0, 0.3, -0.3].flatMap(y => (quer ? [[m + y, b - x], [m + y, d + x]] : [[a - x, m + y], [c + x, m + y]]) as Punkt[])); };
  if (r.art === 'wohnen') {
    if (!stelle('kueche', 4.2, 0.6, davor) && !stelle('kueche', 3.0, 0.6, davor)) stelle('kueche', 2.4, 0.6, davor);
    if (nurKueche) return out;
    const us = r.umriss.map(p => p[0]), vs = r.umriss.map(p => p[1]);
    // Der Esstisch frei im Raum, mit einem Meter Luft.
    suche: for (let v = Math.min(...vs) + 1; v < Math.max(...vs) - 1.9; v += 0.3) for (let u = Math.min(...us) + 1; u < Math.max(...us) - 3; u += 0.3) {
      const luft: Kasten = [u - 0.8, v - 0.7, u + 2.8, v + 1.6];
      if (drin(r.umriss, luft) && !gesperrt.some(b => ueberdeckt(kasten(luft), b))) { out.push({ art: 'tisch', umriss: kasten([u, v, u + 2, v + 0.9]) }); break suche; }
    }
  }
  if (r.art === 'zimmer' && r.name !== 'Galerie') {
    // Mit dem Kopf an der Wand, sonst längs an ihr. Zuerst, wo der Boden ein Stück bleibt und man bis ans Fenster kommt; schmaler nur, wo
    // keines von 1.60 m geht.
    ([[1.6, true], [1.4, true], [1.6, false], [1.4, false], [0.9, true], [0.9, false]] as const).some(([b, ganz]) => stelle('bett', b, 2.05, davor, ganz) || stelle('bett', 2.05, b, davor, ganz));
    stelle('schrank', 1.8, 0.6);
  }
  return out;
}

/** Stufenkanten eines Treppenhauses, Lauflinie und Auge, für den Grundriss. */
export function kernZeichnung(c: ZKern, auftritt: number, steigungen: number): { stufen: [Punkt, Punkt][]; lauflinie: Punkt[]; auge: Punkt[] } {
  // x quer über die Läufe, y von der Fassade ins Haus.
  const P = (x: number, y: number): Punkt => [c.o[0] + c.d[0] * x + c.n[0] * y, c.o[1] + c.d[1] * x + c.n[1] * y];
  const y1 = c.tiefe - TH.podest, n = steigungen / 2, ye = y1 - (n - 1) * auftritt, B = TH.breite, stufen: [Punkt, Punkt][] = [];
  for (let k = 0; k < n; k++) { const y = y1 - k * auftritt; stufen.push([P(0, y), P(ZM.lauf, y)], [P(B - ZM.lauf, y), P(B, y)]); }
  const a = ZM.lauf / 2, b = B - ZM.lauf / 2;
  return { stufen, lauflinie: [P(a, y1 + 0.4), P(a, ye - 0.6), P(b, ye - 0.6), P(b, y1 + 0.1)], auge: [P(ZM.lauf, y1), P(ZM.lauf, ye), P(B - ZM.lauf, ye), P(B - ZM.lauf, y1)] };
}
