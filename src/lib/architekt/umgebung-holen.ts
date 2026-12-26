/**
 * Holt die gemessenen Nachbarhäuser im Browser: Wurzel von swissBUILDINGS3D, die Kacheln um die Parzelle, Draco
 * entpackt, gemessen wie auf dem Runner (umgebung-kacheln.ts). Wird erst geladen, wenn ein Ortsmodell gezeichnet
 * wird (OrtsmodellAmOrt.tsx), damit der Decoder (286 kB) nicht in jeder Seite steckt.
 *
 * Die Fassung steht nicht fest im Code: sie kommt aus `v1/tileset.json` (Verweis auf `<Fassung>/sb3_0/…`). Der
 * Bund hat sie schon einmal umgestellt (20261116), und der Ablauf «3D-Gebäude» stand darauf vom 30. November bis
 * zum 18. Dezember rot (CLAUDE.md).
 */
import type { Punkt } from './geometrie';
import type { GemessenesGebaeude } from './umgebung';
import { b3dmLesen, dracoAus, gebaeudeMessen, kachelnFuer, type Draco, type KachelInhalt } from './umgebung-kacheln';

export const SB3D_WURZEL = 'https://3d.geo.admin.ch/ch.swisstopo.swissbuildings3d.3d/v1/tileset.json';
/** Frist je Abfrage beim Bund, Millisekunden. */
export const FRIST_MS = 15000;

/**
 * Holen mit Frist bis zum gelesenen Rumpf (wie `holen` in lage-daten.ts; AbortSignal.timeout kennt Safari erst ab
 * 16). `fehlt`: Antworten, die «nichts da» heissen, statt Fehler.
 */
async function mitFrist<T>(url: string, lesen: (r: Response) => Promise<T>, fehlt: number[] = []): Promise<T | null> {
  const frist = new AbortController();
  const uhr = setTimeout(() => frist.abort(), FRIST_MS);
  try {
    const r = await fetch(url, { signal: frist.signal });
    if (fehlt.includes(r.status)) return null;
    if (!r.ok) throw new Error(`swissBUILDINGS3D antwortet mit ${r.status}`);
    return await lesen(r);
  } finally {
    clearTimeout(uhr);
  }
}

let dracoLaden: Promise<Draco> | null = null;
function draco(): Promise<Draco> {
  dracoLaden ??= (async () => {
    const [{ default: wrapper }, { default: wasmUrl }] = await Promise.all([
      import('three/examples/jsm/libs/draco/draco_wasm_wrapper.js?raw'),
      import('three/examples/jsm/libs/draco/draco_decoder.wasm?url'),
    ]);
    return dracoAus(wrapper, (await mitFrist(wasmUrl, r => r.arrayBuffer()))!);
  })().catch(e => { dracoLaden = null; throw e; });
  return dracoLaden;
}

/** Vom Tileset des Bundes wird nur das gelesen. */
interface Knoten { content?: { uri?: string }; children?: Knoten[]; boundingVolume?: { region?: number[] } }
const tileset = async (url: string) => ((await mitFrist(url, r => r.json() as Promise<{ root?: Knoten }>)) ?? {}).root ?? {};

export interface UmgebungGeholt { gebaeude: GemessenesGebaeude[]; stand: string; kacheln: number }

/** Gebäude, deren Hülle näher als `radius` an `mitte` liegt (LV95). Wirft, wenn der Bund nicht antwortet. */
export async function umgebungHolen(mitte: Punkt, radius: number): Promise<UmgebungGeholt> {
  const basis = SB3D_WURZEL.replace(/tileset\.json$/, '');
  const verweise: string[] = [];
  const sammeln = (k: Knoten) => { if (k.content?.uri) verweise.push(k.content.uri); for (const c of k.children ?? []) sammeln(c); };
  sammeln(await tileset(SB3D_WURZEL));
  const sb3 = verweise.find(u => /(^|\/)sb3_0\/tileset\.json$/.test(u));
  if (!sb3) throw new Error('swissBUILDINGS3D: kein Verweis auf sb3_0');
  const fassung = sb3.split('/')[0];
  const region = (await tileset(basis + sb3)).boundingVolume?.region;
  if (!region) throw new Error('swissBUILDINGS3D: Wurzel ohne Region');
  const ordner = basis + sb3.replace(/tileset\.json$/, '');
  const pfade = kachelnFuer(region, mitte, radius);
  // Eine Kachel, die es nicht gibt (kein Haus darin), beantwortet S3 mit 403 (nachgesehen am 24. Dezember).
  const [dec, ...roh] = await Promise.all([draco(), ...pfade.map(p => mitFrist(ordner + p, r => r.arrayBuffer(), [403, 404]))]);
  const da = roh.filter((x): x is ArrayBuffer => x !== null);
  // Keine einzige Kachel heisst eher, dass der Baum anders aufgebaut ist, als dass am Ort kein Haus steht.
  if (!da.length) throw new Error('swissBUILDINGS3D: keine Kachel am Ort');
  const kacheln: KachelInhalt[] = da.map(b => b3dmLesen(b, dec as Draco));
  return { gebaeude: gebaeudeMessen(kacheln, mitte, radius), stand: `swissBUILDINGS3D 3.0, Fassung ${fassung}`, kacheln: da.length };
}
