/**
 * Freigabe der Stützmauern (elfte Abnahme, S3: am Rainweg in Horgen stand die Mauer im Schnitt B–B und in der Ansicht, im Lageplan, in der
 * Axonometrie und im 3D-Modell fehlte sie; die Liste kam aus Höhen, die der Rechner von einem früheren Stand der Wege behalten hatte).
 *
 *   1. Die Mauern werden im fertigen Gelände nochmals gesucht, auf einer Kopie der Gruben: nichts Behaltenes kann dabei helfen. Was die frische
 *      Suche findet, ist gezeichnet, und was gezeichnet ist, findet sie.
 *   2. Lageplan, Planset, beide Schnitte und die Axonometrie zeigen dieselben Mauern wie diese Suche. Ansichten und 3D-Modell prüfen
 *      bildpruefung.ts (`mauernInAnsicht`) und modellpruefung.ts gegen die gezeichnete Liste.
 */
import { achseDurch, profilAmHaus, type Achse } from '@/components/architekt/schnitt-daten';
import type { Flaeche, Punkt } from './geometrie';
import type { AxoFlaeche, Blick } from './projekt/axonometrie';
import { achsen } from './projekt';
import type { Ort } from './projekt/ort';
import type { SchnittB } from './projekt/schnitt-b';
import { mauerLinien, mauernImSchnitt, mauernVon, stuetzmauern } from './projekt/stuetzmauer';
import type { Bauprojekt } from './projekt/typen';
import type { Stuetzmauer, Variante } from './typen';

/** So weit darf eine Linie neben der anderen liegen, so viel Länge darf fehlen, und ab dieser Höhe wird gefragt, Meter. */
const SOLL = { neben: 0.45, fehlt: 0.6, hoch: 0.4, imSchnitt: 0.7 } as const;
type Gel = Ort['gelaende'] | null;
const weit = (p: Punkt, a: Punkt, b: Punkt) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
const paare = (l: Punkt[]) => l.slice(1).map((b, i): [Punkt, Punkt] => [l[i], b]);

/** Wie viele Meter der Linien `a` weiter als `SOLL.neben` von jeder Linie aus `b` liegen, alle 0.10 m gefragt. */
export function ohneGegenstueck(a: Punkt[][], b: Punkt[][]): number {
  const da = b.flatMap(paare);
  return a.flatMap(paare).reduce((s, [p, q]) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(l / 0.1)); return s + (l / n) * Array.from({ length: n }, (_, i): Punkt => [p[0] + ((q[0] - p[0]) * (i + 0.5)) / n, p[1] + ((q[1] - p[1]) * (i + 0.5)) / n]).filter(m => !da.some(([c, d]) => weit(m, c, d) <= SOLL.neben)).length; }, 0);
}

/** Die Mauern, die im fertigen Gelände stehen müssen, frisch gesucht. */
export function mauernFrisch(p: Bauprojekt, gel: Gel): Stuetzmauer[] {
  const k = p.haeuser[0]?.koerper, rampe = p.garage?.unterirdisch ? p.garage.rampe.ring : null;
  if (!k?.graben?.length || !gel || k.kote == null) return [];
  const zu: Flaeche = [...p.haeuser.map((h): Flaeche[number] => [h.koerper.geschosse[0].umriss]), ...(rampe ? [[rampe]] : [])];
  return stuetzmauern(k, k.graben.map(({ mauern: _, ...g }) => ({ ...g })), gel, zu);
}

/** Wo die Linie o + t · u eine Mauer quert: t und ihre Höhe dort; schleifende Schnitte und die Enden bleiben weg. */
const gequert = (m: Stuetzmauer[], o: Punkt, u: Punkt) => m.flatMap(w => paare(w.punkte.map(q => q.p)).flatMap(([a, b], i) => {
  const quer = (p: Punkt) => (p[0] - o[0]) * -u[1] + (p[1] - o[1]) * u[0], [qa, qb] = [quer(a), quer(b)], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if ((qa > 0) === (qb > 0) || Math.abs(qb - qa) < 0.7 * l) return [];
  const f = qa / (qa - qb), x: Punkt = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], vor = paare(w.punkte.slice(0, i + 1).map(q => q.p)).reduce((s, [c, d]) => s + Math.hypot(d[0] - c[0], d[1] - c[1]), f * l);
  if (vor < 0.4 || w.laenge - vor < 0.4) return [];
  return [{ t: (x[0] - o[0]) * u[0] + (x[1] - o[1]) * u[1], hoch: Math.min(w.punkte[i].o - w.punkte[i].u, w.punkte[i + 1].o - w.punkte[i + 1].u) }];
}));
/** Die Mauern eines Schnitts gegen die der Suche. `frei`: wo im Bild Gelände liegt. */
function imSchnitt(soll: Stuetzmauer[], ist: { t: number; hoch: number }[], o: Punkt, u: Punkt, frei: (t: number) => boolean): string[] {
  const aus: string[] = [], da = gequert(soll, o, u).filter(x => frei(x.t)), linien = soll.map(w => w.punkte.map(q => q.p));
  for (const x of da) if (x.hoch >= SOLL.hoch && !ist.some(m => Math.abs(m.t - x.t) < SOLL.imSchnitt)) aus.push(`fehlt die Stützmauer bei ${x.t.toFixed(1)} m (${x.hoch.toFixed(2)} m hoch)`);
  for (const m of ist) if (m.hoch >= SOLL.hoch && frei(m.t) && !linien.flatMap(paare).some(([a, b]) => weit([o[0] + u[0] * m.t, o[1] + u[1] * m.t], a, b) < SOLL.imSchnitt)) aus.push(`steht bei ${m.t.toFixed(1)} m eine Stützmauer von ${m.hoch.toFixed(2)} m, die im Lageplan fehlt`);
  return aus;
}

/** Alles, was an den gezeichneten Stützmauern nicht zusammenpasst, als Sätze. */
export function mauernPruefen(p: Bauprojekt, v: Variante, gel: Gel, axo: { flaechen: AxoFlaeche[]; blick: Blick }, schnitte: { name: string; h: Bauprojekt['haeuser'][number]; s: SchnittB }[]): string[] {
  const k = p.haeuser[0]?.koerper, aus: string[] = [];
  if (!k || !gel || k.kote == null || !(k.graben?.length || v.koerper[0]?.graben?.length)) return aus;
  const soll = mauernFrisch(p, gel), linien = soll.map(w => w.punkte.map(q => q.p));
  const gegen = (wo: string, l: Punkt[][]) => {
    const fehlt = ohneGegenstueck(linien, l), zuviel = ohneGegenstueck(l, linien);
    if (fehlt > SOLL.fehlt) aus.push(`${wo} ${fehlt === 1 ? 'fehlt' : 'fehlen'} ${fehlt.toFixed(1)} m Stützmauer, die im Gelände nötig sind`);
    if (zuviel > SOLL.fehlt) aus.push(`${wo} stehen ${zuviel.toFixed(1)} m Stützmauer, wo das Gelände keine hat`);
  };
  gegen('in der Mauerliste', mauernVon(k).map(w => w.punkte.map(q => q.p)));
  // Lageplan und Planset malen die Mauern der Variante, die übrigen Zeichnungen die des Projekts.
  gegen('im Lageplan', mauerLinien(v.koerper[0]).map(w => w.linie));
  // ---- Schnitte: B–B je Haus, A–A des Plansets, A–A der Seite.
  for (const { name, h, s } of schnitte) if (s.gelaende) {
    const { ey, inLandesnetz } = achsen(h.koerper), T = h.koerper.tiefe, neu = s.gelaende.neu, von = neu[0][0], bis = neu[neu.length - 1][0];
    for (const x of imSchnitt(soll, s.gelaende.mauern.map(m => ({ t: m.t, hoch: m.o - m.u })), inLandesnetz([s.x, s.blick < 0 ? T : 0]), [ey[0] * s.blick, ey[1] * s.blick], t => t > von + 0.5 && t < bis - 0.5 && (t < s.t0 - 0.3 || t > s.t1 + 0.3))) aus.push(`${h.name}, ${name}: hier ${x}`);
  }
  const a: Achse = achseDurch(v.koerper[0]), pr = profilAmHaus(a, { parzelle: { umriss: v.baufeld.grundstueck } } as unknown as Parameters<typeof profilAmHaus>[1], k, gel, -40, 40);
  if (pr) {
    const im = (t: number) => p.haeuser.some(h => { const { ex, ey } = achsen(h.koerper), x = a.o[0] + a.u[0] * t - h.koerper.mitte[0], y = a.o[1] + a.u[1] * t - h.koerper.mitte[1]; return Math.abs(x * ex[0] + y * ex[1]) < h.koerper.laenge / 2 + 0.3 && Math.abs(x * ey[0] + y * ey[1]) < h.koerper.tiefe / 2 + 0.3; });
    const von = pr.punkte[0].t, bis = pr.punkte[pr.punkte.length - 1].t, r = p.garage?.unterirdisch ? p.garage.rampe.ring : null;
    const inRampe = (t: number) => { if (!r) return false; const q: Punkt = [a.o[0] + a.u[0] * t, a.o[1] + a.u[1] * t]; return paare([...r, r[0]]).some(([c, d]) => weit(q, c, d) < 1.2) || r.every((c, i) => { const d = r[(i + 1) % r.length]; return (d[0] - c[0]) * (q[1] - c[1]) - (d[1] - c[1]) * (q[0] - c[0]) > 0; }) || r.every((c, i) => { const d = r[(i + 1) % r.length]; return (d[0] - c[0]) * (q[1] - c[1]) - (d[1] - c[1]) * (q[0] - c[0]) < 0; }); };
    for (const x of imSchnitt(soll, mauernImSchnitt(pr.punkte.map(q => [q.t, q.z])).map(m => ({ t: m.t, hoch: m.o - m.u })), a.o, a.u, t => t > von + 0.5 && t < bis - 0.5 && !im(t) && !inRampe(t))) aus.push(`Schnitt A–A: hier ${x}`);
  }
  // ---- Axonometrie: über der Mitte jedes Stücks liegt seine Krone, so weit das gemalte Gelände reicht; und jede Krone gehört zu einer Mauer.
  const m0 = k.mitte, C = Math.cos(Math.PI / 6), S = 0.5, b = axo.blick, bild = (q: Punkt, z: number): Punkt => { const e = q[0] - m0[0], n = q[1] - m0[1]; return [(e * -b.n + n * b.e) * C, (e * b.e + n * b.n) * S - (z - k.kote!)]; };
  const kronen = axo.flaechen.filter(f => f.art === 'mauerKrone').map(f => f.punkte), mitteVon = (r: Punkt[]): Punkt => [r.reduce((s, q) => s + q[0], 0) / r.length, r.reduce((s, q) => s + q[1], 0) / r.length];
  const punkteIm = (w: Stuetzmauer) => paare(w.punkte.map(q => q.p)).flatMap(([c, d], i) => { const n = Math.max(1, Math.round(Math.hypot(d[0] - c[0], d[1] - c[1]) / 0.1)); return Array.from({ length: n }, (_, j) => { const f = (j + 0.5) / n; return bild([c[0] + (d[0] - c[0]) * f, c[1] + (d[1] - c[1]) * f], w.punkte[i].o + (w.punkte[i + 1].o - w.punkte[i].o) * f); }); });
  const boden = axo.flaechen.filter(f => f.art === 'gelaende').map(f => f.punkte), drin = (q: Punkt, r: Punkt[]) => { let x = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > q[1]) !== (r[j][1] > q[1]) && q[0] < ((r[j][0] - r[i][0]) * (q[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) x = !x; return x; };
  if (boden.length) {
    const alle = soll.flatMap(punkteIm), innen = alle.filter(q => boden.some(r => drin(q, r) && ([[0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]] as const).every(([x, y]) => drin([q[0] + x, q[1] + y], r))));
    const nahe = (q: Punkt) => kronen.some(r => drin(q, r) || paare([...r, r[0]]).some(([c, d]) => weit(q, c, d) < SOLL.neben)), fehlt = innen.filter(q => !nahe(q)).length * 0.1, fremd = kronen.filter(r => !alle.some(q => Math.hypot(q[0] - mitteVon(r)[0], q[1] - mitteVon(r)[1]) < SOLL.neben + 0.2)).length;
    if (fehlt > SOLL.fehlt) aus.push(`in der Axonometrie fehlen ${fehlt.toFixed(1)} m Stützmauer`);
    if (fremd > 1) aus.push('die Axonometrie zeigt eine Stützmauer, die der Lageplan nicht hat');
  }
  return [...new Set(aus)];
}
