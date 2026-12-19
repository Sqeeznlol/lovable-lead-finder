/**
 * Das Bauprojekt als 3D-Modell (glTF 2.0, binär als .glb): je Haus die
 * Geschosse mit Decke, Fassaden mit Pfeilern, Brüstungen und Stürzen um die
 * Fenster der Räume, und Glas. Ohne boolesche Operationen: eine Fassade
 * wird entlang ihrer Fenster in Quader geteilt.
 *
 * Koordinaten: Meter, y nach oben (glTF), x und z im Landesnetz um die Mitte
 * des ersten Hauses (Ost = x, Nord = −z). Wer das Modell auf die Karte
 * setzt, verschiebt es dorthin und auf die Kote des Erdgeschosses.
 */
import type { Punkt } from '@/lib/architekt/geometrie';
import { achsen } from './index';
import type { Bauprojekt, Fenster, Grundriss } from './typen';

/** Höhen in einem Geschoss von 3.00 m (Annahme): Decke 0.30, Brüstung bis 0.50 über Boden, Sturz ab 2.50. */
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
  const stuecke = fenster.map(f => [Math.min(t(f.a), t(f.b)), Math.max(t(f.a), t(f.b)), f.flaeche / Math.max(0.01, Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1])), !!f.loggia] as const)
    .filter(([s0, s1]) => s1 > 0.01 && s0 < len - 0.01).sort((x, y) => x[0] - y[0]);
  const q: Quader[] = [];
  let s = 0;
  const boden = von + DECKE;
  for (const [s0, s1, h, loggia] of stuecke) {
    if (s0 > s + 0.01) q.push({ a: auf(s), b: auf(s0), dicke, von: boden, bis });
    if (loggia) {
      q.push({ a: auf(s0), b: auf(s1), dicke: 0.05, von: boden, bis: boden + GELAENDER });
      s = Math.max(s, s1);
      continue;
    }
    const bruestung = Math.max(boden, bis - 0.5 - h);
    if (bruestung > boden + 0.01) q.push({ a: auf(s0), b: auf(s1), dicke, von: boden, bis: bruestung });
    q.push({ a: auf(s0), b: auf(s1), dicke, von: bruestung + h, bis });
    q.push({ a: auf(s0), b: auf(s1), dicke: 0.04, von: bruestung, bis: bruestung + h, glas: true });
    s = Math.max(s, s1);
  }
  if (len > s + 0.01) q.push({ a: auf(s), b: auf(len), dicke, von: boden, bis });
  return q;
}

function geschossQuader(g: Grundriss, WAND: number): Quader[] {
  const out: Quader[] = [];
  const von = g.geschoss.von, bis = g.geschoss.bis;
  const { x0, y0, x1, y1 } = g.band;
  const raeume = [...g.kerne.map(c => c.treppenhaus), ...g.wohnungen.flatMap(w => w.raeume)];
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
  return out;
}

/** Ein Quader als 24 Ecken (je Fläche eigene Normale) und 36 Indizes. */
function quaderNetz(q: Quader, zuWelt: (p: Punkt) => Punkt, pos: number[], nor: number[], idx: number[]) {
  const d: Punkt = [q.b[0] - q.a[0], q.b[1] - q.a[1]];
  const len = Math.hypot(d[0], d[1]) || 1;
  const n: Punkt = [(-d[1] / len) * (q.dicke / 2), (d[0] / len) * (q.dicke / 2)];
  const grund: Punkt[] = [[q.a[0] - n[0], q.a[1] - n[1]], [q.b[0] - n[0], q.b[1] - n[1]], [q.b[0] + n[0], q.b[1] + n[1]], [q.a[0] + n[0], q.a[1] + n[1]]].map(zuWelt);
  // Welt: x = Ost, z = −Nord, y = Höhe.
  const v = (p: Punkt, y: number) => [p[0], y, -p[1]];
  const unten = grund.map(p => v(p, q.von)), oben = grund.map(p => v(p, q.bis));
  const flaechen: number[][][] = [
    [unten[0], unten[1], unten[2], unten[3]].reverse(), [oben[0], oben[1], oben[2], oben[3]],
    [unten[0], unten[1], oben[1], oben[0]], [unten[1], unten[2], oben[2], oben[1]], [unten[2], unten[3], oben[3], oben[2]], [unten[3], unten[0], oben[0], oben[3]],
  ];
  for (const f of flaechen) {
    const [p0, p1, p2] = f;
    const u = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], w = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
    const c = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const l = Math.hypot(c[0], c[1], c[2]) || 1;
    const basis = pos.length / 3;
    for (const p of f) { pos.push(...p); nor.push(c[0] / l, c[1] / l, c[2] / l); }
    idx.push(basis, basis + 1, basis + 2, basis, basis + 2, basis + 3);
  }
}

/**
 * Die Quader aller Häuser im Landesnetz (Meter, Höhe ab Erdgeschoss des
 * Hauses plus dessen Kote gegen das erste Haus), für das .glb und die
 * Visualisierung (visualisierung/). `gelaender`: offene Loggia, 5 cm dick.
 */
export function bauteile(p: Bauprojekt): { haus: number; q: Quader; gelaender: boolean }[] {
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

/** Das Modell als .glb (ArrayBuffer). */
export function glb(p: Bauprojekt): ArrayBuffer {
  const mitte = p.haeuser[0].koerper.mitte;
  const teile = { wand: { pos: [] as number[], nor: [] as number[], idx: [] as number[] }, glas: { pos: [] as number[], nor: [] as number[], idx: [] as number[] } };
  for (const h of p.haeuser) {
    const { inLandesnetz } = achsen(h.koerper);
    const zuWelt = (q: Punkt): Punkt => { const w = inLandesnetz(q); return [w[0] - mitte[0], w[1] - mitte[1]]; };
    for (const g of h.grundrisse) for (const q of geschossQuader(g, p.wand ?? 0.4)) {
      const t = q.glas ? teile.glas : teile.wand;
      quaderNetz(q, zuWelt, t.pos, t.nor, t.idx);
    }
  }
  // Puffer: je Teil Positionen, Normalen, Indizes (Uint32), auf 4 Bytes ausgerichtet.
  const ansichten: { byteOffset: number; byteLength: number; target: number }[] = [];
  const accessoren: Record<string, unknown>[] = [];
  const stuecke: ArrayBuffer[] = [];
  let offset = 0;
  const anhaengen = (daten: Float32Array | Uint32Array, target: number) => {
    ansichten.push({ byteOffset: offset, byteLength: daten.byteLength, target });
    stuecke.push(daten.buffer.slice(daten.byteOffset, daten.byteOffset + daten.byteLength) as ArrayBuffer);
    offset += daten.byteLength;
    return ansichten.length - 1;
  };
  const primitive: Record<string, unknown>[] = [];
  (['wand', 'glas'] as const).forEach((name, mat) => {
    const t = teile[name];
    if (!t.idx.length) return;
    const pos = new Float32Array(t.pos), nor = new Float32Array(t.nor), idx = new Uint32Array(t.idx);
    const min = [0, 1, 2].map(i => Math.min(...t.pos.filter((_, j) => j % 3 === i))), max = [0, 1, 2].map(i => Math.max(...t.pos.filter((_, j) => j % 3 === i)));
    const vp = anhaengen(pos, 34962), vn = anhaengen(nor, 34962), vi = anhaengen(idx, 34963);
    accessoren.push({ bufferView: vp, componentType: 5126, count: pos.length / 3, type: 'VEC3', min, max });
    accessoren.push({ bufferView: vn, componentType: 5126, count: nor.length / 3, type: 'VEC3' });
    accessoren.push({ bufferView: vi, componentType: 5125, count: idx.length, type: 'SCALAR' });
    primitive.push({ attributes: { POSITION: accessoren.length - 3, NORMAL: accessoren.length - 2 }, indices: accessoren.length - 1, material: mat });
  });
  const json = {
    asset: { version: '2.0', generator: 'Aurora Projektstudie' },
    scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'Projektstudie' }],
    meshes: [{ primitives: primitive }],
    materials: [
      { name: 'Wand', pbrMetallicRoughness: { baseColorFactor: [0.93, 0.92, 0.9, 1], metallicFactor: 0, roughnessFactor: 0.9 } },
      { name: 'Glas', alphaMode: 'BLEND', pbrMetallicRoughness: { baseColorFactor: [0.55, 0.68, 0.78, 0.45], metallicFactor: 0, roughnessFactor: 0.1 } },
    ],
    accessors: accessoren, bufferViews: ansichten.map(a => ({ buffer: 0, ...a })), buffers: [{ byteLength: offset }],
  };
  const text = new TextEncoder().encode(JSON.stringify(json));
  const jsonLen = Math.ceil(text.length / 4) * 4, binLen = Math.ceil(offset / 4) * 4;
  const out = new ArrayBuffer(12 + 8 + jsonLen + 8 + binLen);
  const dv = new DataView(out), u8 = new Uint8Array(out);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, out.byteLength, true);
  dv.setUint32(12, jsonLen, true); dv.setUint32(16, 0x4e4f534a, true);
  u8.set(text, 20); for (let i = text.length; i < jsonLen; i++) u8[20 + i] = 0x20;
  const b0 = 20 + jsonLen;
  dv.setUint32(b0, binLen, true); dv.setUint32(b0 + 4, 0x004e4942, true);
  let o = b0 + 8;
  for (const s of stuecke) { u8.set(new Uint8Array(s), o); o += s.byteLength; }
  return out;
}

export function glbSpeichern(p: Bauprojekt, name: string): void {
  const url = URL.createObjectURL(new Blob([glb(p)], { type: 'model/gltf-binary' }));
  const a = document.createElement('a');
  a.href = url; a.download = `${name.replace(/Auitekt/g, 'Projektstudie')}.glb`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
