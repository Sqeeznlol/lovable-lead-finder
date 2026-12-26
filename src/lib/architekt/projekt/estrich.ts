/**
 * Wie man in einen Estrich im Dachgeschoss kommt (sechste Abnahme, 26. Dezember, Uster: 74 und 38 m² neben den Wohnungen, ohne Tür): eine
 * Tür vom Podest des Treppenhauses, sonst von einem Gang des Hauses, einem Estrich, der schon eine hat, oder aus der Wohnung daneben.
 * Unter der Schräge verlangt jede Tür ihre lichte Höhe (dachgeschoss.ts). Wo keine Platz hat, führt eine Luke aus dem Geschoss
 * darunter hinauf, über einem Gang oder Nebenraum: gezeichnet wird sie im Estrich, gestrichelt.
 */
import type { Hoch } from './dachgeschoss';
import { MASSE } from './katalog';
import { tuerRechteck } from './raster';
import type { Kern, Raum, Rechteck, Tuer, Wohnung } from './typen';

/** Ab dieser Fläche braucht ein Estrich einen Zugang, m² (Annahme); Tür und Luke, Meter. */
export const ESTRICH = { ab: 2, tuer: 0.9, luke: { breit: 0.7, lang: 1.2, licht: 1.2 } } as const;
export const istEstrich = (r: Pick<Raum, 'art' | 'name'>) => r.art === 'frei' && r.name === 'Estrich';

/** Die Türen durch die Wand zwischen zwei Rechtecken, entlang der gemeinsamen Kante alle 0.10 m, die Mitte zuerst; `auf` schlägt nach `b`. */
function tuerLagen(a: Rechteck, b: Rechteck): Tuer[] {
  const br: number = ESTRICH.tuer, dick = MASSE.wandTragend + 0.02, aus: Tuer[] = [];
  for (const [achse, a0, a1, b0, b1, quer] of [['y', a.x0, a.x1, b.x0, b.x1, [Math.max(a.y0, b.y0), Math.min(a.y1, b.y1)]], ['x', a.y0, a.y1, b.y0, b.y1, [Math.max(a.x0, b.x0), Math.min(a.x1, b.x1)]]] as ['x' | 'y', number, number, number, number, [number, number]][]) {
    const wand: [number, number] | null = b0 - a1 > 0.05 && b0 - a1 <= dick ? [a1, b0] : a0 - b1 > 0.05 && a0 - b1 <= dick ? [b1, a0] : null, frei = quer[1] - quer[0] - br - 0.1;
    if (!wand || frei < 0) continue;
    const m = (quer[0] + quer[1]) / 2;
    for (let i = 0; i * 0.1 <= frei / 2 + 1e-9; i++) for (const s of i ? [1, -1] : [1]) aus.push({ achse, bei: m + s * i * 0.1, wand, breite: br, auf: wand[0] === a1 ? 1 : -1 });
  }
  return aus;
}
const nah = (p: Rechteck, q: Rechteck, d: number) => p.x0 < q.x1 + d && p.x1 > q.x0 - d && p.y0 < q.y1 + d && p.y1 > q.y0 - d;

/**
 * Setzt Türen und Luken in `tueren` und an die Räume (`luke`). `unten`: die Räume des Geschosses darunter, in denen eine Leiter stehen kann.
 */
export function estrichZugang(frei: Raum[], kerne: Kern[], wohnungen: Wohnung[], tueren: Tuer[], hoch: Hoch, unten: Raum[]): void {
  const offen = frei.filter(r => istEstrich(r) && r.m2 >= ESTRICH.ab), zu: Raum[] = [];
  // Vom Treppenhaus nur aus dem Podest vor den Läufen, nicht von den Stufen.
  const podeste = kerne.flatMap(c => [...c.treppenhaus.teile.slice(1), { ...c.treppenhaus.teile[0], y0: Math.max(...c.laeufe.flatMap(l => l.stufen.map(s => s[0][1]))) }]);
  const gaenge = kerne.flatMap(c => c.nebenraeume).filter(r => r.flaechenart === 'VF').flatMap(r => r.teile);
  // In der Wohnung steht die Tür neben Küche und Möbeln, zuerst in Gang und Nebenraum.
  const inWohnung = wohnungen.flatMap(w => ['korridor', 'reduit', 'wohnen', 'zimmer'].flatMap(art => w.raeume.filter(r => r.art === art).map(r => ({ teile: r.teile, voll: [...(r.kuecheZeilen ?? []).map(z => z.r), ...(r.moebel ?? []).map(m => m.r)] }))));
  const finden = (r: Raum, von: Rechteck[], voll: Rechteck[] = []): Tuer | undefined => {
    for (const a of von) for (const b of r.teile) for (const t of tuerLagen(a, b)) { const q = tuerRechteck(t); if (hoch.hoch(q) && !tueren.some(x => nah(tuerRechteck(x), q, 0.05)) && !voll.some(x => nah(x, q, 0.8))) return t; }
  };
  for (const r of offen) { const t = finden(r, podeste) ?? finden(r, gaenge); if (t) { tueren.push(t); zu.push(r); } }
  for (let n = -1; n !== zu.length;) { n = zu.length; for (const r of offen) if (!zu.includes(r)) { const t = finden(r, zu.flatMap(x => x.teile)); if (t) { tueren.push(t); zu.push(r); } } }
  for (const r of offen) if (!zu.includes(r)) {
    let t: Tuer | undefined;
    for (const w of inWohnung) if ((t = finden(r, w.teile, w.voll))) break;
    if (t) { tueren.push(t); zu.push(r); continue; }
    const { breit, lang, licht } = ESTRICH.luke;
    luke: for (const b of r.teile) for (const u of unten.filter(x => x.flaechenart === 'VF' || x.flaechenart === 'NNF').flatMap(x => x.teile)) {
      const s: Rechteck = { x0: Math.max(b.x0, u.x0) + 0.1, x1: Math.min(b.x1, u.x1) - 0.1, y0: Math.max(b.y0, u.y0) + 0.1, y1: Math.min(b.y1, u.y1) - 0.1 };
      for (const [bx, by] of [[lang, breit], [breit, lang]]) if (s.x1 - s.x0 >= bx && s.y1 - s.y0 >= by) {
        const xm = (s.x0 + s.x1) / 2, q = [s.y0, s.y1 - by, (s.y0 + s.y1 - by) / 2].map((y0): Rechteck => ({ x0: xm - bx / 2, x1: xm + bx / 2, y0, y1: y0 + by })).sort((p, o) => hoch.bei(xm, (o.y0 + o.y1) / 2) - hoch.bei(xm, (p.y0 + p.y1) / 2))[0];
        if (hoch.bei(xm, (q.y0 + q.y1) / 2) >= licht) { r.luke = q; break luke; }
      }
    }
  }
}
