/**
 * Die Häuser als Quader für die Visualisierung (bilder.ts), aus dem Grundriss: je Geschoss Decke, Pfeiler, Brüstungen und Stürze um die
 * Fenster, Glas, Geländer. Nur dafür: das 3D-Modell zum Herunterladen kommt seit dem 26. Dezember aus der Liste der Bauteile (gltf.ts).
 */
import type { Punkt } from '@/lib/architekt/geometrie';
import { achsen } from '@/lib/architekt/projekt';
import type { Bauprojekt, Fenster, Grundriss, Seite } from '@/lib/architekt/projekt/typen';

/** Höhen in einem Geschoss von 3.00 m (Annahme): Decke 0.30, Sturz ab 2.50, Fensterhöhen nach Raum. */
const DECKE = 0.3, GELAENDER = 1.0;
export interface Quader { a: Punkt; b: Punkt; dicke: number; von: number; bis: number; glas?: boolean }

/** Die Quader einer Fassade von a nach b, mit ihren Fenstern (auf der Linie a–b). */
type Oeffnung = Fenster & { loggia?: boolean };
/** Die Quader einer Fassade; eine offene Loggia ist eine Öffnung über die ganze Geschosshöhe mit Geländer (SIA 358: 1.00 m). */
function fassade(a: Punkt, b: Punkt, fenster: Oeffnung[], von: number, bis: number, dicke: number): Quader[] {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len < 0.01) return [];
  const t = (p: Punkt) => ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / len;
  const auf = (s: number): Punkt => [a[0] + ((b[0] - a[0]) * s) / len, a[1] + ((b[1] - a[1]) * s) / len];
  const stuecke = fenster.map(f => [Math.min(t(f.a), t(f.b)), Math.max(t(f.a), t(f.b)), f.flaeche / Math.max(0.01, Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1])), !!f.loggia, f.unten, f.oben] as const)
    .filter(([s0, s1]) => s1 > 0.01 && s0 < len - 0.01).sort((x, y) => x[0] - y[0]);
  const q: Quader[] = [];
  let s = 0;
  const boden = von + DECKE;
  for (const [s0, s1, h, loggia, fu, fo] of stuecke) {
    if (s0 > s + 0.01) q.push({ a: auf(s), b: auf(s0), dicke, von: boden, bis });
    if (loggia) {
      q.push({ a: auf(s0), b: auf(s1), dicke: 0.05, von: boden, bis: boden + GELAENDER });
      s = Math.max(s, s1);
      continue;
    }
    // Raumhohes Glas beginnt am Boden (hier OK der Platte): es ist so hoch, wie darüber der Sturz lässt.
    const bruestung = fu != null ? von + fu : Math.max(boden, bis - 0.5 - h), oben = fu != null && fo != null ? von + fo : bis - 0.5;
    if (bruestung > boden + 0.01) q.push({ a: auf(s0), b: auf(s1), dicke, von: boden, bis: bruestung });
    q.push({ a: auf(s0), b: auf(s1), dicke, von: oben, bis });
    q.push({ a: auf(s0), b: auf(s1), dicke: 0.04, von: bruestung, bis: oben, glas: true });
    s = Math.max(s, s1);
  }
  if (len > s + 0.01) q.push({ a: auf(s), b: auf(len), dicke, von: boden, bis });
  return q;
}

function geschossQuader(g: Grundriss, WAND: number): Quader[] {
  const out: Quader[] = [];
  const von = g.geschoss.von, bis = g.geschoss.bis;
  const { x0, y0, x1, y1 } = g.band;
  const raeume = [...g.kerne.map(c => c.treppenhaus), ...g.wohnungen.flatMap(w => w.raeume), ...g.frei];
  const loggien: Oeffnung[] = raeume.filter(r => r.art === 'loggia').flatMap(r => (r.offen ?? []).map(sd => {
    const t = r.teile[0];
    const [a, b]: [Punkt, Punkt] = sd === 'vorn' || sd === 'hinten' ? [[t.x0, 0], [t.x1, 0]] : [[0, t.y0], [0, t.y1]];
    return { a, b, seite: sd, flaeche: 0, loggia: true };
  }));
  const fenster: Oeffnung[] = [...raeume.flatMap(r => r.fenster), ...loggien];
  // Decke über dem ganzen Geschoss (mit Aussenwand).
  const ax0 = x0 - WAND, ax1 = x1 + WAND, ay0 = y0 - WAND, ay1 = y1 + WAND;
  out.push({ a: [ax0, (ay0 + ay1) / 2], b: [ax1, (ay0 + ay1) / 2], dicke: ay1 - ay0, von, bis: von + DECKE });
  // Fassaden in der Mitte der Aussenwand.
  const m = WAND / 2;
  out.push(...fassade([x0 - m, y0 - m], [x1 + m, y0 - m], fenster.filter(f => f.seite === 'hinten').map(f => ({ ...f, a: [f.a[0], y0 - m], b: [f.b[0], y0 - m] })), von, bis, WAND));
  out.push(...fassade([x0 - m, y1 + m], [x1 + m, y1 + m], fenster.filter(f => f.seite === 'vorn').map(f => ({ ...f, a: [f.a[0], y1 + m], b: [f.b[0], y1 + m] })), von, bis, WAND));
  out.push(...fassade([x0 - m, y0 - m], [x0 - m, y1 + m], fenster.filter(f => f.seite === 'anfang').map(f => ({ ...f, a: [x0 - m, f.a[1]], b: [x0 - m, f.b[1]] })), von, bis, WAND));
  out.push(...fassade([x1 + m, y0 - m], [x1 + m, y1 + m], fenster.filter(f => f.seite === 'ende').map(f => ({ ...f, a: [x1 + m, f.a[1]], b: [x1 + m, f.b[1]] })), von, bis, WAND));
  // Balkone (aussenplatz.ts): Platte 0.20 m vor der Fassade, Geländer an den drei freien Seiten.
  for (const p of (g.plaetze ?? []).filter(x => x.art === 'balkon')) {
    const r = p.rechteck, b = von + DECKE;
    out.push({ a: [r.x0, (r.y0 + r.y1) / 2], b: [r.x1, (r.y0 + r.y1) / 2], dicke: r.y1 - r.y0, von: b - 0.2, bis: b });
    const e: [Seite, Punkt, Punkt][] = [['hinten', [r.x0, r.y0], [r.x1, r.y0]], ['ende', [r.x1, r.y0], [r.x1, r.y1]], ['vorn', [r.x0, r.y1], [r.x1, r.y1]], ['anfang', [r.x0, r.y0], [r.x0, r.y1]]];
    const amHaus: Record<Seite, Seite> = { vorn: 'hinten', hinten: 'vorn', anfang: 'ende', ende: 'anfang' };
    for (const [s, a, z] of e) if (s !== amHaus[p.seite]) out.push({ a, b: z, dicke: 0.05, von: b, bis: b + GELAENDER });
  }
  return out;
}

/**
 * Die Quader aller Häuser im Landesnetz (Meter, Höhe ab Erdgeschoss des
 * Hauses plus dessen Kote gegen das erste Haus). `gelaender`: offene Loggia, 5 cm dick.
 */
export function quader(p: Bauprojekt): { haus: number; q: Quader; gelaender: boolean }[] {
  const k0 = p.haeuser[0].koerper.kote ?? 0;
  const out: { haus: number; q: Quader; gelaender: boolean }[] = [];
  p.haeuser.forEach((h, i) => {
    const { inLandesnetz } = achsen(h.koerper);
    const dz = (h.koerper.kote ?? k0) - k0;
    for (const g of h.grundrisse) for (const q of geschossQuader(g, p.wand ?? 0.4)) {
      out.push({ haus: i, q: { ...q, a: inLandesnetz(q.a), b: inLandesnetz(q.b), von: q.von + dz, bis: q.bis + dz }, gelaender: !q.glas && q.dicke === 0.05 });
    }
  });
  return out;
}
