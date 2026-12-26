/**
 * Die Messung im Browser (umgebung-kacheln.ts, umgebung-holen.ts) gegen die Messung auf dem Runner
 * (tools/umgebung_messen.py, Fixture staefa.json): dieselben neun Kacheln von Stäfa, wie sie der Bund am
 * 24. Dezember 2026 auslieferte (swissBUILDINGS3D 3.0, Fassung 20261116), müssen dieselben Gebäude mit denselben
 * Höhen und Dachflächen ergeben.
 */
import { describe, expect, it, vi, afterEach } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { b3dmLesen, dracoAus, ecefNachLv95, gebaeudeMessen, kachelnFuer, KACHEL_EBENE, type Draco } from '../umgebung-kacheln';
import { umgebungHolen } from '../umgebung-holen';
import { dachformSchaetzen, typMessen, type UmgebungRoh } from '../umgebung';
import { lv95NachWgs84 } from '@/lib/koordinaten';

const K = join(__dirname, 'umgebung', 'kacheln');
const DRACO = join(__dirname, '..', '..', '..', '..', 'node_modules', 'three', 'examples', 'jsm', 'libs', 'draco');
const roh: UmgebungRoh = JSON.parse(readFileSync(join(__dirname, 'umgebung', 'staefa.json'), 'utf8'));
const region: number[] = JSON.parse(readFileSync(join(K, 'sb3_0-tileset.json'), 'utf8')).root.boundingVolume.region;
const puffer = (f: string) => { const b = readFileSync(join(K, f)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
let draco: Draco;
const decoder = async () => (draco ??= await dracoAus(readFileSync(join(DRACO, 'draco_wasm_wrapper.js'), 'utf8'), readFileSync(join(DRACO, 'draco_decoder.wasm'))));

describe('Kacheln um die Parzelle', () => {
  it('Stäfa: dieselben neun Kacheln, die das Werkzeug aus dem ganzen Baum las', () => {
    const datei = readdirSync(K).filter(f => f.endsWith('.b3dm')).map(f => f.replace(/_/g, '/')).sort();
    expect(kachelnFuer(region, roh.mitte, roh.radius).sort()).toEqual(datei);
  });

  it('die Namen folgen aus der Region der Wurzel: Stichprobe von 40 Blättern aus zwei Unterbäumen des Bundes', () => {
    const { blaetter } = JSON.parse(readFileSync(join(K, 'blaetter-stichprobe.json'), 'utf8')) as { blaetter: { uri: string; region: number[] }[] };
    expect(blaetter).toHaveLength(40);
    const teile = 2 ** KACHEL_EBENE, dx = (region[2] - region[0]) / teile, dy = (region[3] - region[1]) / teile;
    for (const b of blaetter) {
      const [ebene, x, y] = b.uri.replace('.b3dm', '').split('/').map(Number);
      expect(ebene).toBe(KACHEL_EBENE);
      expect(b.region[0]).toBeCloseTo(region[0] + x * dx, 9);
      expect(b.region[1]).toBeCloseTo(region[1] + y * dy, 9);
      expect(b.region[2] - b.region[0]).toBeCloseTo(dx, 12);
    }
  });

  it('erdzentriert nach LV95: zurück auf denselben Punkt (Näherung des Bundes, unter 1 m)', () => {
    const [e, n] = roh.mitte;
    const { lat, lon } = lv95NachWgs84(e, n);
    const a = 6378137, f = 1 / 298.257223563, e2 = f * (2 - f), h = 470;
    const phi = (lat * Math.PI) / 180, lam = (lon * Math.PI) / 180, N = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2);
    const p = ecefNachLv95((N + h) * Math.cos(phi) * Math.cos(lam), (N + h) * Math.cos(phi) * Math.sin(lam), (N * (1 - e2) + h) * Math.sin(phi));
    expect(Math.hypot(p[0] - e, p[1] - n)).toBeLessThan(1);
    expect(p[2]).toBeCloseTo(h, 3);
  });
});

describe('Messung im Browser = Messung auf dem Runner (Bergstrasse 12, Stäfa)', () => {
  it('jedes Gebäude des Werkzeugs, mit Gelände, Traufe, First, Dachflächen und Dachform', async () => {
    const dec = await decoder();
    const kach = readdirSync(K).filter(f => f.endsWith('.b3dm')).sort().map(f => b3dmLesen(puffer(f), dec));
    const g = gebaeudeMessen(kach, roh.mitte, roh.radius);
    const hier = new Map(g.map(x => [x.egid, x]));
    expect(roh.gebaeude).toHaveLength(40);
    for (const p of roh.gebaeude) {
      const x = hier.get(p.egid)!;
      expect(x, `EGID ${p.egid}`).toBeTruthy();
      expect([x.gelaende, x.traufe, x.first]).toEqual([p.gelaende, p.traufe, p.first]);
      expect(x.abstandZurMitte).toBeCloseTo(p.abstandZurMitte, 0);
      // Die Bündel stimmen Fläche für Fläche (auf 0.2 m²), Neigung und Ausrichtung genau.
      expect(x.dach.map(d => [d.neigung, d.azimut])).toEqual(p.dach.map(d => [d.neigung, d.azimut]));
      x.dach.forEach((d, i) => expect(Math.abs(d.flaeche - p.dach[i].flaeche)).toBeLessThanOrEqual(0.2));
      expect(dachformSchaetzen(x.dach, typMessen(p).richtung).form).toBe(typMessen(p).dach.form);
    }
    // Ein Gebäude mehr als das Werkzeug: es liegt genau auf dem Rand des Umkreises (80.0 m).
    expect(g.filter(x => !roh.gebaeude.some(p => p.egid === x.egid)).map(x => x.abstandZurMitte)).toEqual([80]);
  });

  it('Höhe je Dachfläche auf DACH_MAX bezogen: beim Haus selbst Mitte zwischen Traufe und First', async () => {
    const dec = await decoder();
    const kach = readdirSync(K).filter(f => f.endsWith('.b3dm')).sort().map(f => b3dmLesen(puffer(f), dec));
    const haus = gebaeudeMessen(kach, roh.mitte, 5).find(x => x.egid === 76957)!;
    for (const d of haus.dach) expect(d.hoehe).toBeCloseTo((428.58 + 432.58) / 2, 1);
  });
});

describe('umgebungHolen: was die Seite beim Bund abfragt', () => {
  afterEach(() => vi.unstubAllGlobals());
  const antwort = (status: number, body?: ArrayBuffer | string) => new Response(body ?? null, { status });

  it('Fassung aus der Wurzel, neun Kacheln, Decoder, gemessen wie oben', async () => {
    const geholt: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      geholt.push(url);
      if (url.endsWith('draco_decoder.wasm')) return antwort(200, readFileSync(join(DRACO, 'draco_decoder.wasm')).buffer as ArrayBuffer);
      if (url.endsWith('/v1/tileset.json')) return antwort(200, readFileSync(join(K, 'v1-tileset.json'), 'utf8'));
      if (url.endsWith('/v1/20261116/sb3_0/tileset.json')) return antwort(200, readFileSync(join(K, 'sb3_0-tileset.json'), 'utf8'));
      const m = /sb3_0\/(11\/\d+\/\d+)\.b3dm$/.exec(url);
      if (m) return antwort(200, puffer(m[1].replace(/\//g, '_') + '.b3dm'));
      return antwort(404);
    }));
    const u = await umgebungHolen(roh.mitte, roh.radius);
    expect(u.stand).toBe('swissBUILDINGS3D 3.0, Fassung 20261116');
    expect(u.kacheln).toBe(9);
    expect(u.gebaeude.find(x => x.egid === 76957)).toMatchObject({ gelaende: 421.21, traufe: 428.58, first: 432.58 });
    // Nur der Bund und der Decoder der eigenen Seite, keine anderen Hosts.
    expect(geholt.filter(x => !x.endsWith('draco_decoder.wasm')).every(x => x.startsWith('https://3d.geo.admin.ch/ch.swisstopo.swissbuildings3d.3d/v1/'))).toBe(true);
    expect(geholt.filter(x => x.endsWith('.b3dm'))).toHaveLength(9);
  });

  it('keine Kachel (S3 antwortet 403): Fehler statt leerer Umgebung; Fehler beim Bund: Fehler', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.endsWith('draco_decoder.wasm')) return antwort(200, readFileSync(join(DRACO, 'draco_decoder.wasm')).buffer as ArrayBuffer);
      if (url.endsWith('/v1/tileset.json')) return antwort(200, readFileSync(join(K, 'v1-tileset.json'), 'utf8'));
      if (url.endsWith('sb3_0/tileset.json')) return antwort(200, readFileSync(join(K, 'sb3_0-tileset.json'), 'utf8'));
      return antwort(403);
    }));
    await expect(umgebungHolen(roh.mitte, roh.radius)).rejects.toThrow(/keine Kachel am Ort/);
    vi.stubGlobal('fetch', vi.fn(async () => antwort(503)));
    await expect(umgebungHolen(roh.mitte, roh.radius)).rejects.toThrow(/antwortet mit 503/);
  });
});
