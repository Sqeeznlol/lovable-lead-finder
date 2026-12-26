/**
 * Die Messung der Nachbarhäuser aus den 3D-Kacheln von swissBUILDINGS3D 3.0, im Browser (24. Dezember, Auftrag:
 * «Nachbarn mit Höhe und Dachform auf der Seite»). Dieselbe Rechnung wie `tools/umgebung_messen.py` auf dem
 * Runner, Schritt für Schritt übertragen, damit die Seite dieselben Zahlen bekommt wie die Prüffälle
 * (`umgebung-kacheln.test.ts` misst beide an denselben Kacheln von Stäfa).
 *
 * Die Kacheln liegen beim Bund frei und mit CORS (`access-control-allow-origin: *`, nachgesehen am 24. Dezember):
 * darum keine Funktion bei Vercel. Die Dachflächen stehen nur Draco-gepackt darin; entpackt wird mit dem Decoder,
 * den three.js mitbringt.
 *
 * Welche Kacheln: die Blätter des Baums sind Kacheln der Ebene 11, benannt `11/<x>/<y>.b3dm`, x und y gleich
 * breite Streifen von Länge und Breite der Region in `sb3_0/tileset.json`. Nachgesehen an `tileset19.json` und
 * `tileset10.json` der Fassung 20261116: 17'677 und 18'761 Blätter, alle genau so (`kachelnFuer`). So braucht die
 * Seite nicht die Unterbäume (je 8.9 MB), sondern nur die Wurzel (1.7 kB) und die neun Kacheln um die Parzelle
 * (20 bis 60 kB).
 */
import { lv95NachWgs84, wgs84NachLv95Ungerundet } from '../koordinaten';
import type { Punkt } from './geometrie';
import type { Dachflaeche, GemessenesGebaeude } from './umgebung';

/** Ebene der Blätter im Baum von swissBUILDINGS3D 3.0 (Fassung 20261116, nachgesehen). */
export const KACHEL_EBENE = 11;

/**
 * Die Kacheln, die das Quadrat um `mitte` mit `radius` + 30 m schneiden (wie das Werkzeug), als Pfad unter
 * `sb3_0/`. `region`: [West, Süd, Ost, Nord] im Bogenmass, aus der Wurzel von `sb3_0/tileset.json`.
 */
export function kachelnFuer(region: number[], mitte: Punkt, radius: number): string[] {
  const [w0, s0, o0, n0] = region;
  const teile = 2 ** KACHEL_EBENE;
  const dx = (o0 - w0) / teile, dy = (n0 - s0) / teile;
  const r = radius + 30;
  const ecken = [lv95NachWgs84(mitte[0] - r, mitte[1] - r), lv95NachWgs84(mitte[0] + r, mitte[1] + r)].map(p => [(p.lon * Math.PI) / 180, (p.lat * Math.PI) / 180]);
  const x0 = Math.floor((ecken[0][0] - w0) / dx), x1 = Math.floor((ecken[1][0] - w0) / dx);
  const y0 = Math.floor((ecken[0][1] - s0) / dy), y1 = Math.floor((ecken[1][1] - s0) / dy);
  const aus: string[] = [];
  for (let x = Math.max(0, x0); x <= Math.min(teile - 1, x1); x++) for (let y = Math.max(0, y0); y <= Math.min(teile - 1, y1); y++) aus.push(`${KACHEL_EBENE}/${x}/${y}.b3dm`);
  return aus;
}

// ---- Draco: nur die Teile der Schnittstelle, die hier gebraucht werden (wie DRACOLoader von three.js).
interface DracoZeiger { ptr: number }
interface DracoMesh extends DracoZeiger { num_faces(): number; num_points(): number }
interface DracoAttribut { num_components(): number }
interface DracoDecoder {
  DecodeArrayToMesh(a: Int8Array, n: number, m: DracoMesh): { ok(): boolean; error_msg(): string };
  GetAttributeByUniqueId(m: DracoMesh, id: number): DracoAttribut;
  GetAttributeDataArrayForAllPoints(m: DracoMesh, a: DracoAttribut, typ: number, bytes: number, ptr: number): boolean;
  GetTrianglesUInt32Array(m: DracoMesh, bytes: number, ptr: number): boolean;
}
export interface Draco {
  Decoder: new () => DracoDecoder;
  Mesh: new () => DracoMesh;
  DT_FLOAT32: number;
  HEAPF32: Float32Array;
  _malloc(n: number): number;
  _free(p: number): void;
  destroy(x: unknown): void;
}

/**
 * Der Decoder aus dem Text von `draco_wasm_wrapper.js` (three.js) und der WASM-Datei. `process`, `require` und
 * `__dirname` werden verdeckt: sonst hielte sich der Wrapper unter Node (Prüfung) für Node und läse die Datei
 * selbst von der Platte.
 */
export async function dracoAus(wrapper: string, wasm: ArrayBuffer | Uint8Array): Promise<Draco> {
  const fabrik = new Function('process', 'require', '__dirname', `${wrapper};return DracoDecoderModule;`)(undefined, undefined, '') as (o: { wasmBinary: ArrayBuffer | Uint8Array }) => Promise<Draco>;
  return fabrik({ wasmBinary: wasm });
}

function entpacken(draco: Draco, bytes: Uint8Array, idPos: number, idBatch: number | undefined): { pos: Float32Array; batch: Float32Array | null; index: Uint32Array } {
  const decoder = new draco.Decoder();
  const mesh = new draco.Mesh();
  try {
    const st = decoder.DecodeArrayToMesh(new Int8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength), bytes.byteLength, mesh);
    if (!st.ok() || mesh.ptr === 0) throw new Error(`Draco: ${st.error_msg()}`);
    const attr = (id: number) => {
      const a = decoder.GetAttributeByUniqueId(mesh, id);
      const n = mesh.num_points() * a.num_components(), b = n * 4;
      const p = draco._malloc(b);
      decoder.GetAttributeDataArrayForAllPoints(mesh, a, draco.DT_FLOAT32, b, p);
      const x = new Float32Array(draco.HEAPF32.buffer, p, n).slice();
      draco._free(p);
      return x;
    };
    const nf = mesh.num_faces(), b = nf * 12, p = draco._malloc(b);
    decoder.GetTrianglesUInt32Array(mesh, b, p);
    const index = new Uint32Array(draco.HEAPF32.buffer, p, nf * 3).slice();
    draco._free(p);
    return { pos: attr(idPos), batch: idBatch === undefined ? null : attr(idBatch), index };
  } finally {
    draco.destroy(mesh);
    draco.destroy(decoder);
  }
}

// ---- Erdzentrierte Koordinaten (ECEF, WGS84) in Landeskoordinaten; die Höhe bleibt über dem Ellipsoid.
const A = 6378137, F = 1 / 298.257223563, E2 = F * (2 - F);
export function ecefNachLv95(x: number, y: number, z: number): [number, number, number] {
  const lon = Math.atan2(y, x), p = Math.hypot(x, y);
  let lat = Math.atan2(z, p * (1 - E2)), h = 0;
  for (let i = 0; i < 6; i++) {
    const s = Math.sin(lat), N = A / Math.sqrt(1 - E2 * s * s);
    h = p / Math.cos(lat) - N;
    lat = Math.atan2(z, p * (1 - (E2 * N) / (N + h)));
  }
  const [e, n] = wgs84NachLv95Ungerundet((lat * 180) / Math.PI, (lon * 180) / Math.PI);
  return [e, n, h];
}

type P3 = [number, number, number];
export interface KachelInhalt {
  /** Batch-Tabelle: je Gebäude eine Spalte (UUID, EGID, DACH_MIN, DACH_MAX, GELAENDEPUNKT, …). */
  tabelle: Record<string, unknown[]>;
  anzahl: number;
  /** Dreiecke je Batch, Ecken in LV95 mit Höhe über dem Ellipsoid. */
  dreiecke: Map<number, [P3, P3, P3][]>;
}

/** Eine b3dm-Kachel lesen: Kopf, Feature- und Batch-Tabelle, glTF mit Draco (wie `b3dm_lesen` im Werkzeug). */
export function b3dmLesen(buf: ArrayBuffer, draco: Draco): KachelInhalt {
  const dv = new DataView(buf), u8 = new Uint8Array(buf);
  const text = (o: number, n: number) => new TextDecoder().decode(u8.subarray(o, o + n));
  const ftj = dv.getUint32(12, true), ftb = dv.getUint32(16, true), btj = dv.getUint32(20, true), btb = dv.getUint32(24, true);
  const ft = JSON.parse(text(28, ftj) || '{}');
  const o = 28 + ftj + ftb;
  const tabelle = (btj ? JSON.parse(text(o, btj)) : {}) as Record<string, unknown[]>;
  const g = o + btj + btb;
  const jl = dv.getUint32(g + 12, true);
  const gl = JSON.parse(text(g + 20, jl));
  const binO = g + 20 + jl;
  const bl = dv.getUint32(binO, true);
  const bin = u8.subarray(binO + 8, binO + 8 + bl);
  const rtc: number[] = ft.RTC_CENTER ?? [0, 0, 0];
  const anzahl = Array.isArray(tabelle.UUID) ? tabelle.UUID.length : Number(ft.BATCH_LENGTH ?? 0);
  const dreiecke = new Map<number, [P3, P3, P3][]>();
  for (const node of gl.nodes ?? []) {
    if (node.mesh === undefined) continue;
    const [qx, qy, qz, qw] = node.rotation ?? [0, 0, 0, 1];
    const R = [
      [1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy - qz * qw), 2 * (qx * qz + qy * qw)],
      [2 * (qx * qy + qz * qw), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz - qx * qw)],
      [2 * (qx * qz - qy * qw), 2 * (qy * qz + qx * qw), 1 - 2 * (qx * qx + qy * qy)],
    ];
    const T: number[] = node.translation ?? [0, 0, 0];
    for (const prim of gl.meshes[node.mesh].primitives) {
      const ext = prim.extensions?.KHR_draco_mesh_compression;
      if (!ext) continue;
      const bv = gl.bufferViews[ext.bufferView];
      const { pos, batch, index } = entpacken(draco, bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength), ext.attributes.POSITION, ext.attributes._BATCHID);
      const n = pos.length / 3;
      const lv: P3[] = new Array(n);
      for (let i = 0; i < n; i++) {
        const px = pos[3 * i], py = pos[3 * i + 1], pz = pos[3 * i + 2];
        const wx = R[0][0] * px + R[0][1] * py + R[0][2] * pz + T[0];
        const wy = R[1][0] * px + R[1][1] * py + R[1][2] * pz + T[1];
        const wz = R[2][0] * px + R[2][1] * py + R[2][2] * pz + T[2];
        // glTF hat y oben, 3D Tiles z oben: (x, y, z) → (x, −z, y).
        lv[i] = ecefNachLv95(wx + rtc[0], -wz + rtc[1], wy + rtc[2]);
      }
      for (let f = 0; f < index.length; f += 3) {
        const b = batch ? Math.round(batch[index[f]]) : 0;
        let l = dreiecke.get(b);
        if (!l) dreiecke.set(b, (l = []));
        l.push([lv[index[f]], lv[index[f + 1]], lv[index[f + 2]]]);
      }
    }
  }
  return { tabelle, anzahl, dreiecke };
}

// ---- Ebene Hilfen
function huelle(ps: Punkt[]): Punkt[] {
  const p = [...ps].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const kreuz = (o: Punkt, a: Punkt, b: Punkt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const unten: Punkt[] = [], oben: Punkt[] = [];
  for (const x of p) { while (unten.length >= 2 && kreuz(unten[unten.length - 2], unten[unten.length - 1], x) <= 0) unten.pop(); unten.push(x); }
  for (const x of [...p].reverse()) { while (oben.length >= 2 && kreuz(oben[oben.length - 2], oben[oben.length - 1], x) <= 0) oben.pop(); oben.push(x); }
  return [...unten.slice(0, -1), ...oben.slice(0, -1)];
}

/** Kleinstes umschreibendes Rechteck einer konvexen Hülle: eine Seite liegt auf einer ihrer Kanten. */
function kleinstesRechteck(h: Punkt[]): Punkt[] {
  let best: { f: number; c: number; s: number; u: [number, number]; v: [number, number] } | null = null;
  for (let i = 0; i < h.length; i++) {
    const a = h[i], b = h[(i + 1) % h.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1e-6) continue;
    const c = (b[0] - a[0]) / L, s = (b[1] - a[1]) / L;
    const us = h.map(p => p[0] * c + p[1] * s), vs = h.map(p => -p[0] * s + p[1] * c);
    const u: [number, number] = [Math.min(...us), Math.max(...us)], v: [number, number] = [Math.min(...vs), Math.max(...vs)];
    const f = (u[1] - u[0]) * (v[1] - v[0]);
    if (!best || f < best.f) best = { f, c, s, u, v };
  }
  if (!best) return h;
  const { c, s, u, v } = best;
  return [[u[0], v[0]], [u[1], v[0]], [u[1], v[1]], [u[0], v[1]]].map(([x, y]) => [x * c - y * s, x * s + y * c] as Punkt);
}

function abstandZuRing(r: Punkt[], p: Punkt): number {
  let innen = false, d = Infinity;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i], b = r[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) innen = !innen;
    const vx = b[0] - a[0], vy = b[1] - a[1], L2 = vx * vx + vy * vy || 1e-12;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / L2));
    d = Math.min(d, Math.hypot(a[0] + t * vx - p[0], a[1] + t * vy - p[1]));
  }
  return innen ? 0 : d;
}

const r1 = (x: number) => Math.round(x * 10) / 10, r2 = (x: number) => Math.round(x * 100) / 100;
const zahl = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null);

/**
 * Dach eines Gebäudes aus seinen Dreiecken (wie `messen` im Werkzeug): die Kacheln führen jedes Dreieck doppelt
 * und das Dach als Platte; Dach ist nur, was zuoberst liegt. Flächen gebündelt nach Neigung (5°) und
 * Ausrichtung (15°). Dazu je Bündel die mittlere Höhe, auf DACH_MAX bezogen (die Kacheln rechnen über dem
 * Ellipsoid, die Batch-Tabelle über Meer).
 */
function dachMessen(dr: [P3, P3, P3][], dachMax: number | null): { dach: Dachflaeche[]; oben: [P3, P3, P3][] } {
  let zmin = Infinity;
  for (const t of dr) for (const p of t) zmin = Math.min(zmin, p[2]);
  const kand: { t: [P3, P3, P3]; n: P3; a: number }[] = [];
  const gesehen = new Set<string>();
  for (const t of dr) {
    const k = t.flat().map(x => Math.round(x * 10) / 10).sort((a, b) => a - b).join(',');
    if (gesehen.has(k)) continue;
    gesehen.add(k);
    const u: P3 = [t[1][0] - t[0][0], t[1][1] - t[0][1], t[1][2] - t[0][2]], v: P3 = [t[2][0] - t[0][0], t[2][1] - t[0][1], t[2][2] - t[0][2]];
    let n: P3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const a = Math.hypot(...n) / 2;
    if (a < 0.05) continue;
    // Wicklung ist bei den doppelten Dreiecken verkehrt: Normale nach oben drehen.
    if (n[2] < 0) n = [-n[0], -n[1], -n[2]];
    if (n[2] / (2 * a) < 0.17 || Math.max(t[0][2], t[1][2], t[2][2]) < zmin + 0.5) continue; // Wand oder Boden
    kand.push({ t, n, a });
  }
  const oben: { t: [P3, P3, P3]; n: P3; a: number; c: P3 }[] = [];
  for (const k of kand) {
    const c: P3 = [(k.t[0][0] + k.t[1][0] + k.t[2][0]) / 3, (k.t[0][1] + k.t[1][1] + k.t[2][1]) / 3, (k.t[0][2] + k.t[1][2] + k.t[2][2]) / 3];
    let verdeckt = false;
    for (const k2 of kand) {
      if (k2 === k) continue;
      const [[x1, y1, z1], [x2, y2, z2], [x3, y3, z3]] = k2.t;
      const d = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3);
      if (Math.abs(d) < 1e-9) continue;
      const l1 = ((y2 - y3) * (c[0] - x3) + (x3 - x2) * (c[1] - y3)) / d;
      const l2 = ((y3 - y1) * (c[0] - x3) + (x1 - x3) * (c[1] - y3)) / d;
      const l3 = 1 - l1 - l2;
      if (Math.min(l1, l2, l3) < -1e-6) continue;
      if (l1 * z1 + l2 * z2 + l3 * z3 > c[2] + 0.05) { verdeckt = true; break; }
    }
    if (!verdeckt) oben.push({ ...k, c });
  }
  const zTop = oben.reduce((m, k) => Math.max(m, k.t[0][2], k.t[1][2], k.t[2][2]), -Infinity);
  const buendel = new Map<string, { flaeche: number; neigung: number; azimut: number | null; hz: number }>();
  for (const k of oben) {
    const nz = k.n[2] / (2 * k.a);
    const neig = (Math.acos(Math.min(1, nz)) * 180) / Math.PI;
    const azi = neig > 5 ? ((((Math.atan2(k.n[1], k.n[0]) * 180) / Math.PI) % 360) + 360) % 360 : null;
    const ng = Math.round(neig / 5) * 5, az = azi === null ? null : (Math.round(azi / 15) * 15) % 360;
    const key = `${ng}|${az}`;
    const b = buendel.get(key) ?? { flaeche: 0, neigung: ng, azimut: az, hz: 0 };
    b.flaeche += k.a; b.hz += k.a * k.c[2];
    buendel.set(key, b);
  }
  const dach = [...buendel.values()].sort((a, b) => b.flaeche - a.flaeche).filter(b => b.flaeche >= 0.5)
    .map(b => ({ flaeche: r1(b.flaeche), neigung: b.neigung, azimut: b.azimut, ...(dachMax !== null && Number.isFinite(zTop) ? { hoehe: r2(dachMax - (zTop - b.hz / b.flaeche)) } : {}) }));
  return { dach, oben: oben.map(k => k.t) };
}

/**
 * Alle Gebäude der Kacheln, deren Hülle näher als `radius` an `mitte` liegt, gemessen wie im Werkzeug. Dasselbe
 * Gebäude steht in mehreren Kacheln: es zählt die erste, die Dreiecke dafür hat (sonst doppelte Dachfläche).
 * Ohne Register-Angaben (gwr: null): die Seite hat das Register schon aus der Lage.
 */
export function gebaeudeMessen(kacheln: KachelInhalt[], mitte: Punkt, radius: number): GemessenesGebaeude[] {
  const geb = new Map<string, { attr: Record<string, unknown>; dr: [P3, P3, P3][] }>();
  for (const k of kacheln) {
    const uuid = k.tabelle.UUID ?? [];
    for (let i = 0; i < k.anzahl; i++) {
      const key = String(uuid[i] ?? `${geb.size}-${i}`);
      if (!geb.has(key)) {
        const attr: Record<string, unknown> = {};
        for (const [name, spalte] of Object.entries(k.tabelle)) if (Array.isArray(spalte) && spalte.length === k.anzahl) attr[name] = spalte[i];
        geb.set(key, { attr, dr: [] });
      }
      const dr = k.dreiecke.get(i);
      const g = geb.get(key)!;
      if (dr && !g.dr.length) g.dr = dr;
    }
  }
  const aus: GemessenesGebaeude[] = [];
  for (const g of geb.values()) {
    if (!g.dr.length) continue;
    const h = huelle(g.dr.flatMap(t => t.map(p => [p[0], p[1]] as Punkt)));
    if (abstandZuRing(h, mitte) > radius) continue;
    const at = g.attr;
    const dachMax = zahl(at.DACH_MAX), dachMin = zahl(at.DACH_MIN);
    const { dach, oben } = dachMessen(g.dr, dachMax);
    // Aufsicht und Schwerpunkt aus den obersten Dreiecken: sie überdecken sich nicht.
    let fl = 0, sx = 0, sy = 0;
    for (const t of oben) {
      const a = Math.abs((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1])) / 2;
      fl += a; sx += (a * (t[0][0] + t[1][0] + t[2][0])) / 3; sy += (a * (t[0][1] + t[1][1] + t[2][1])) / 3;
    }
    const hOben = oben.length ? huelle(oben.flatMap(t => t.map(p => [p[0], p[1]] as Punkt))) : h;
    const m: Punkt = fl > 0 ? [sx / fl, sy / fl] : [h.reduce((s, p) => s + p[0], 0) / h.length, h.reduce((s, p) => s + p[1], 0) / h.length];
    const egid = Number(at.EGID ?? 0);
    aus.push({
      egid: Number.isFinite(egid) && egid > 0 ? egid : null,
      objektart: typeof at.OBJEKTART === 'string' ? at.OBJEKTART : null,
      mitte: [r1(m[0]), r1(m[1])],
      abstandZurMitte: r1(abstandZuRing(hOben, mitte)),
      umriss: kleinstesRechteck(hOben).map(([x, y]) => [r2(x), r2(y)] as Punkt),
      dachaufsicht: r1(fl),
      gelaende: zahl(at.GELAENDEPUNKT),
      traufe: dachMin === null ? null : r2(dachMin),
      first: dachMax === null ? null : r2(dachMax),
      gesamthoehe: zahl(at.GESAMTHOEHE),
      dach,
      gwr: null,
    });
  }
  return aus.sort((a, b) => a.abstandZurMitte - b.abstandZurMitte);
}
