/**
 * Die Lage einer Parzelle beim Kanton Zürich holen.
 *
 * Alles kommt direkt aus dem Browser vom Dienst des Kantons
 * (https://maps.zh.ch/wfs/OGDZHWFS, «OGD ZH WFS», Abruf aus fremden Seiten
 * erlaubt) und vom Höhendienst des Bundes. Keine Datenbank: die kleine
 * Instanz bedient die Seite, und der Kanton führt den Umriss auf den
 * Millimeter, sie nur auf den Zentimeter.
 *
 * Gemessen am 18. Dezember 2026:
 *   - Eine Abfrage per GET geht bis zu einer Adresse von 8'127 Zeichen
 *     (Umkreis um 308 Punkte), ab 8'151 antwortet der Kanton mit 414.
 *     Die Parzelle 1766 in Kloten (91 Kanten) braucht 2'919 Zeichen, eine
 *     mit 400 Punkten 10'335. Längere Suchen gehen als POST mit dem Filter
 *     als XML (400 Punkte in 0.5 s, 2'000 in 1.2 s). Der Rumpf geht als
 *     text/plain: so fragt der Browser nicht erst mit OPTIONS nach.
 *   - Der Kanton meldet einen Fehler im Filter mit Status 200 und einer
 *     Seite in HTML: was kein JSON ist, gilt als Ausfall.
 *   - Der Höhendienst nimmt per GET höchstens 4'094 Zeichen (die 92
 *     Punkte der Parzelle 1766 sind 3'251), per POST mit JSON 3'000
 *     Punkte in 0.8 s.
 *   - Eine Lage (damals dreizehn Abfragen, zwölf davon nebeneinander) brauchte
 *     0.7 bis 2.7 Sekunden (fünf Prüffälle, je drei Läufe), die allererste
 *     nach einer Pause 4.3.
 */
import { rasterUmParzelle } from '@/lib/architekt/gelaende-raster';
import { enthaelt, rahmen, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import { gelaendeAus, lageBauen, mitte, parzelleAus, type LageRoh, type Roh } from '@/lib/architekt/lage';
import type { Hoehenpunkt, Lage, RegisterGebaeude } from '@/lib/architekt/typen';
import { DENKMAL_UMKREIS, ISOS_RAHMEN, denkmaelerAus, ortsbilderAus, type SchutzDaten } from '@/lib/architekt/schutz';

export const LAGE_WFS = 'https://maps.zh.ch/wfs/OGDZHWFS';
export const LAGE_HOEHE = 'https://api3.geo.admin.ch/rest/services/profile.json';
export const LAGE_FRIST_MS = 12000;
export const LAGE_UMKREIS = 40;
/** Deutlich unter den gemessenen Grenzen (8'127 und 4'094): die Adresse wächst unterwegs nicht, aber ein Zwischenrechner darf enger sein. */
const GET_HOECHSTENS_KANTON = 6000;
const GET_HOECHSTENS_BUND = 3500;

/** Die Ebenen des Dienstes, Namen aus GetCapabilities. */
export const LAGE_EBENEN = {
  liegenschaften: 'ms:ogd-0404_arv_basis_avzh_liegenschaften_f',
  boden: 'ms:ogd-0401_arv_basis_avzh_bodenbedeckung_f',
  einzelobjekte: 'ms:ogd-0402_arv_basis_avzh_einzelobjekte_f',
  baulinien: 'ms:ogd-0158_arv_basis_abstandslinie_baulinie_l',
  baulinienProjektiert: 'ms:ogd-0158_arv_basis_abstandslinie_baulinie_proj_l',
  waldgrenzen: 'ms:ogd-0150_arv_basis_abstandslinie_waldgrenze_l',
  waldabstand: 'ms:ogd-0152_arv_basis_abstandslinie_wald_l',
  gewaesserabstand: 'ms:ogd-0153_arv_basis_abstandslinie_gewaesser_l',
  gewaesserraum: 'ms:ogd-0185_arv_basis_gewaesserraum_f',
  ueberlagernd: 'ms:ogd-0155_arv_basis_np_ul_flaeche_f',
  ueberlagerndProjektiert: 'ms:ogd-0155_arv_basis_np_ul_flaeche_proj_f',
  quartierplaene: 'ms:ogd-0021_arv_basis_np_ul_qp_f',
  grundnutzungProjektiert: 'ms:ogd-0156_arv_basis_np_gn_zonenflaeche_proj_f',
} as const;
type Ebene = keyof typeof LAGE_EBENEN;

export interface LageZiel { egrid?: string | null; punkt?: [number, number] }
export interface LageOptionen { umkreis?: number; signal?: AbortSignal; fristMs?: number; /** Denkmalschutz und ISOS mitholen (die Studie tut es). */ schutz?: boolean; /** Das Gelände als Raster mitholen (die Studie tut es). */ raster?: boolean }

const LV95 = 'urn:ogc:def:crs:EPSG::2056';
const FES = 'xmlns:fes="http://www.opengis.net/fes/2.0"';
const GML = 'xmlns:gml="http://www.opengis.net/gml/3.2"';

/**
 * Holen mit Frist und ohne zweiten Versuch: hängt ein Dienst, wartet die
 * Studie sonst endlos, statt zu sagen, was fehlt. Die Frist gilt bis zum
 * gelesenen Rumpf (die Bodenbedeckung ist bis 730 kB gross).
 */
async function holen(adresse: string, init: RequestInit | undefined, fristMs: number, signal?: AbortSignal): Promise<unknown> {
  const frist = new AbortController();
  const ab = () => frist.abort();
  if (signal?.aborted) frist.abort();
  signal?.addEventListener('abort', ab);
  const uhr = setTimeout(ab, fristMs);
  try {
    const r = await fetch(adresse, { ...init, signal: frist.signal });
    if (!r.ok) throw new Error(`Der Dienst antwortet mit ${r.status}.`);
    return await r.json();
  } finally {
    clearTimeout(uhr);
    signal?.removeEventListener('abort', ab);
  }
}

function featuresAus(antwort: unknown): Roh[] {
  const f = (antwort as { features?: unknown } | null)?.features;
  if (!Array.isArray(f)) throw new Error('Der Dienst des Kantons antwortet ohne Objekte.');
  return f as Roh[];
}

/** Eine Abfrage an den Kanton: per GET, solange die Adresse kurz genug ist, sonst per POST. */
export function wfsAnfrage(ebene: string, filter: { FILTER: string } | { BBOX: string }): { adresse: string; init?: RequestInit } {
  const q = new URLSearchParams({ SERVICE: 'WFS', VERSION: '2.0.0', REQUEST: 'GetFeature', OUTPUTFORMAT: 'geojson', TYPENAMES: ebene, ...filter });
  const adresse = `${LAGE_WFS}?${q}`;
  if (adresse.length <= GET_HOECHSTENS_KANTON || !('FILTER' in filter)) return { adresse };
  const rumpf = '<?xml version="1.0" encoding="UTF-8"?>'
    + '<wfs:GetFeature service="WFS" version="2.0.0" outputFormat="geojson" xmlns:wfs="http://www.opengis.net/wfs/2.0" xmlns:ms="http://mapserver.gis.umn.edu/mapserver">'
    + `<wfs:Query typeNames="${ebene}">${filter.FILTER}</wfs:Query></wfs:GetFeature>`;
  return { adresse: LAGE_WFS, init: { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: rumpf } };
}

const egridFilter = (egrid: string) =>
  `<fes:Filter ${FES}><fes:PropertyIsEqualTo><fes:ValueReference>egris_egrid</fes:ValueReference><fes:Literal>${egrid}</fes:Literal></fes:PropertyIsEqualTo></fes:Filter>`;

/**
 * Alles, was näher als `meter` am Umriss liegt, in einer Abfrage. Der
 * Dienst rechnet den Abstand zum Umriss selbst (`DWithin`); für Parzelle
 * 2055 in Kloten kamen dieselben 20 Liegenschaften, 53 Flächen und 7
 * Baulinien wie in der Nachrechnung von Hand. Eine Parzelle aus mehreren
 * Stücken geht als MultiSurface (geprüft mit zwei Parzellen in Kloten und
 * Maur: 48 Treffer, 20 und 28). Löcher braucht die Suche nicht.
 */
export function umkreisFilter(umriss: Flaeche, meter: number): string {
  const stueck = (v: Flaeche[number]) => {
    const pos = [...v[0], v[0][0]].map(([x, y]) => `${x.toFixed(3)} ${y.toFixed(3)}`).join(' ');
    return `<gml:Polygon srsName="${LV95}"><gml:exterior><gml:LinearRing><gml:posList>${pos}</gml:posList></gml:LinearRing></gml:exterior></gml:Polygon>`;
  };
  const geometrie = umriss.length === 1 ? stueck(umriss[0])
    : `<gml:MultiSurface srsName="${LV95}">${umriss.map(v => `<gml:surfaceMember>${stueck(v)}</gml:surfaceMember>`).join('')}</gml:MultiSurface>`;
  return `<fes:Filter ${FES} ${GML}><fes:DWithin><fes:ValueReference>geometry</fes:ValueReference>${geometrie}<fes:Distance uom="m">${meter}</fes:Distance></fes:DWithin></fes:Filter>`;
}

/** Mehrere Objekte derselben Liegenschaft zu einem: die Stücke ihrer Umrisse nebeneinander. */
function vereinen(features: Roh[]): Roh {
  if (features.length === 1) return features[0];
  const stuecke = features.flatMap(f => (f.geometry?.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry?.type === 'MultiPolygon' ? f.geometry.coordinates as unknown[] : []));
  return { properties: features[0].properties, geometry: { type: 'MultiPolygon', coordinates: stuecke } };
}

/**
 * Die Hauptparzelle: über die EGRID, sonst über den Punkt. Findet die
 * EGRID nichts (ein Baurecht steht nicht bei den Liegenschaften) und ist
 * ein Punkt da, gilt die Liegenschaft am Punkt. Null: keine gefunden, also
 * auch überall ausserhalb des Kantons Zürich.
 */
async function hauptparzelle(ziel: LageZiel, fristMs: number, signal?: AbortSignal): Promise<Roh | null> {
  const ebene = LAGE_EBENEN.liegenschaften;
  // Die EGRID geht in einen Filter aus XML: nur Buchstaben und Ziffern, alles andere ist keine.
  const egrid = ziel.egrid && /^[A-Za-z0-9]{6,20}$/.test(ziel.egrid.trim()) ? ziel.egrid.trim().toUpperCase() : null;
  if (egrid) {
    const a = wfsAnfrage(ebene, { FILTER: egridFilter(egrid) });
    const f = featuresAus(await holen(a.adresse, a.init, fristMs, signal)).filter(x => parzelleAus(x));
    if (f.length) return vereinen(f);
  }
  const p = ziel.punkt;
  if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) return null;
  const a = wfsAnfrage(ebene, { BBOX: `${p[0] - 0.5},${p[1] - 0.5},${p[0] + 0.5},${p[1] + 0.5},${LV95}` });
  const f = featuresAus(await holen(a.adresse, a.init, fristMs, signal));
  // Der Rahmen von einem Meter kann auf einer Grenze zwei Parzellen treffen: es gilt die, in der der Punkt liegt.
  return f.find(x => { const z = parzelleAus(x); return !!z && enthaelt(z.umriss, p); }) ?? f.find(x => parzelleAus(x)) ?? null;
}

/**
 * Geländehöhe an jeder Ecke des Umrisses und zuletzt am Schwerpunkt, in
 * einer Abfrage: `only_requested_points=true` gibt genau die verlangten
 * Punkte zurück (für alle fünf Prüffälle geprüft).
 */
export async function gelaendeHolen(umriss: Flaeche, fristMs: number, signal?: AbortSignal): Promise<Hoehenpunkt[]> {
  const punkte: Punkt[] = [...umriss.flatMap(v => v[0]), mitte(umriss)];
  const geom = JSON.stringify({ type: 'LineString', coordinates: punkte });
  const fest = 'sr=2056&only_requested_points=true';
  const kurz = `${LAGE_HOEHE}?${new URLSearchParams({ geom })}&${fest}`;
  const antwort = kurz.length <= GET_HOECHSTENS_BUND
    ? await holen(kurz, undefined, fristMs, signal)
    : await holen(`${LAGE_HOEHE}?${fest}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: geom }, fristMs, signal);
  const hoehen = gelaendeAus(antwort, punkte);
  if (!hoehen) throw new Error('Der Höhendienst des Bundes antwortet nicht mit den verlangten Punkten.');
  return hoehen;
}

/**
 * Die Zonenflächen, die die Parzelle berühren. Der Zonenplan wird mit dem Umriss gefragt, nicht an einem Punkt: an
 * einem Punkt las die Studie bei gewinkelten und geteilten Parzellen die falsche Zone (Maur, Parzelle 2982: ganz
 * in der Kernzone, am Schwerpunkt «Zone für öffentliche Bauten»; gemessen am 18. Dezember 2026).
 */
export async function zonenHolen(umriss: Flaeche, ebene: string, signal?: AbortSignal, fristMs = LAGE_FRIST_MS): Promise<Roh[]> {
  const a = wfsAnfrage(ebene, { FILTER: umkreisFilter(umriss, 0.01) });
  return featuresAus(await holen(a.adresse, a.init, fristMs, signal));
}

export const LAGE_REGISTER = 'https://api3.geo.admin.ch/rest/services/ech/MapServer/identify';

/**
 * Die Gebäude des Registers im Rahmen um die Parzelle samt Umkreis, mit der Zahl ihrer Geschosse (GASTW): daraus die
 * Höhe der Nachbarhäuser für ihren Schatten (projekt/ort.ts). Der Dienst gibt höchstens 200 Treffer; liegen mehr
 * im Rahmen, fehlen welche, und die Lage sagt es.
 */
export async function registerHolen(umriss: Flaeche, umkreis: number, fristMs: number, signal?: AbortSignal): Promise<{ gebaeude: RegisterGebaeude[]; voll: boolean }> {
  const [x0, y0, x1, y1] = rahmen(umriss);
  const q = new URLSearchParams({
    geometryType: 'esriGeometryEnvelope', geometry: [x0 - umkreis, y0 - umkreis, x1 + umkreis, y1 + umkreis].map(Math.round).join(','),
    tolerance: '0', layers: 'all:ch.bfs.gebaeude_wohnungs_register', returnGeometry: 'false', sr: '2056', limit: '200', lang: 'de',
  });
  const antwort = await holen(`${LAGE_REGISTER}?${q}`, undefined, fristMs, signal) as { results?: { attributes?: Record<string, unknown> }[] };
  if (!Array.isArray(antwort?.results)) throw new Error('Das Gebäuderegister antwortet ohne Treffer.');
  return { gebaeude: registerAus(antwort.results), voll: antwort.results.length >= 200 };
}

/** Die Treffer des Registers, je EGID einmal; ohne Koordinate fällt ein Gebäude weg. */
export function registerAus(treffer: { attributes?: Record<string, unknown> }[]): RegisterGebaeude[] {
  const je = new Map<number, RegisterGebaeude>();
  for (const t of treffer) {
    const a = t.attributes ?? {};
    // Number(null) ist 0: ein fehlender Wert darf nicht als Koordinate 0 durchgehen.
    const zahl = (v: unknown) => (v == null || v === '' ? NaN : Number(v));
    const egid = zahl(a.egid), e = zahl(a.gkode), n = zahl(a.gkodn);
    if (!Number.isFinite(egid) || !Number.isFinite(e) || !Number.isFinite(n) || je.has(egid)) continue;
    const g = zahl(a.gastw), j = zahl(a.gbauj);
    je.set(egid, { egid, punkt: [e, n], geschosse: Number.isFinite(g) && g > 0 ? g : null, ...(Number.isFinite(j) && j > 1000 ? { baujahr: j } : {}) });
  }
  return [...je.values()];
}

const heute = (): string => { const d = new Date(), zwei = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`; };

/**
 * Die Lage einer Parzelle im Kanton Zürich. Null: dort liegt keine
 * Liegenschaft des Kantons (auch überall ausserhalb Zürichs). Fällt die
 * Abfrage der Parzelle selbst aus, wirft die Funktion; fällt eine der
 * anderen aus, kommt die Lage trotzdem, und `luecken` sagt, was fehlt.
 */
/** Denkmalschutzobjekte des Kantons (ogd-0368). */
export const LAGE_DENKMAL = 'ms:ogd-0368_giszhpub_arv_kaz_denkmalschutzobjekte_p';

/**
 * Schutz in der Nähe: Denkmalschutzobjekte beim Kanton (WFS, Umkreis um die Parzelle) und ISOS-Ortsbilder beim Bund
 * (identify in einem Rahmen; der Bund führt je Ortsbild nur einen Punkt, keinen Umriss). Beide Dienste erlauben den
 * Abruf aus dem Browser. Fällt einer aus, bleibt seine Liste null, und die Studie sagt es.
 */
export async function schutzHolen(umriss: Flaeche, fristMs: number, signal?: AbortSignal): Promise<SchutzDaten> {
  const a = wfsAnfrage(LAGE_DENKMAL, { FILTER: umkreisFilter(umriss, DENKMAL_UMKREIS) });
  const [x0, y0, x1, y1] = rahmen(umriss);
  const q = new URLSearchParams({
    geometryType: 'esriGeometryEnvelope', geometry: [x0 - ISOS_RAHMEN, y0 - ISOS_RAHMEN, x1 + ISOS_RAHMEN, y1 + ISOS_RAHMEN].map(v => v.toFixed(0)).join(','),
    layers: 'all:ch.bak.bundesinventar-schuetzenswerte-ortsbilder', tolerance: '0', returnGeometry: 'true', geometryFormat: 'esrijson', sr: '2056', lang: 'de',
  });
  const [denkmaeler, ortsbilder] = await Promise.all([
    holen(a.adresse, a.init, fristMs, signal).then(featuresAus).then(f => denkmaelerAus(f, umriss)).catch(() => null),
    holen(`${LAGE_REGISTER}?${q}`, undefined, fristMs, signal).then(x => ortsbilderAus(x, umriss)).catch(() => null),
  ]);
  return { denkmaeler, ortsbilder };
}

export async function lageLaden(ziel: LageZiel, opt: LageOptionen = {}): Promise<Lage | null> {
  const fristMs = opt.fristMs ?? LAGE_FRIST_MS, signal = opt.signal;
  const umkreis = Math.max(1, Math.min(200, opt.umkreis ?? LAGE_UMKREIS));
  let haupt: Roh | null;
  try {
    haupt = await hauptparzelle(ziel, fristMs, signal);
  } catch (e) {
    if (signal?.aborted) throw e;
    const fehler: Error & { cause?: unknown } = new Error('Die Parzelle liess sich beim Kanton Zürich nicht laden (Amtliche Vermessung).');
    fehler.cause = e;
    throw fehler;
  }
  const parzelle = haupt ? parzelleAus(haupt) : null;
  if (!haupt || !parzelle) return null;

  const filter = umkreisFilter(parzelle.umriss, umkreis);
  // Das Register geht neben den Abfragen des Kantons an den Bund; ohne es fehlt nur der Schatten.
  const registerAbfrage = registerHolen(parzelle.umriss, umkreis, fristMs, signal).catch(() => null);
  // Die Höhen an den Ecken der Parzelle allein sagten in Maur an der Hausecke 1.4 m zu viel; ohne Raster gilt ihre Ebene.
  const rasterAbfrage = opt.raster ? rasterUmParzelle(rahmen(parzelle.umriss), signal).catch(() => null) : Promise.resolve(null);
  const schutzAbfrage = opt.schutz ? schutzHolen(parzelle.umriss, fristMs, signal) : Promise.resolve(null);
  const neben = (ebene: Ebene): Promise<Roh[] | null> => {
    const a = wfsAnfrage(LAGE_EBENEN[ebene], { FILTER: filter });
    return holen(a.adresse, a.init, fristMs, signal).then(featuresAus).catch(() => null);
  };
  const [liegenschaften, boden, einzelobjekte, baulinien, baulinienProjektiert, waldgrenzen, waldabstand, gewaesserabstand, gewaesserraum, ueberlagernd, ueberlagerndProjektiert, quartierplaene, grundnutzungProjektiert, gelaende] = await Promise.all([
    neben('liegenschaften'), neben('boden'), neben('einzelobjekte'), neben('baulinien'), neben('baulinienProjektiert'), neben('waldgrenzen'), neben('waldabstand'),
    neben('gewaesserabstand'), neben('gewaesserraum'), neben('ueberlagernd'), neben('ueberlagerndProjektiert'), neben('quartierplaene'), neben('grundnutzungProjektiert'),
    gelaendeHolen(parzelle.umriss, fristMs, signal).catch(() => null),
  ]);
  const register = await registerAbfrage;
  const raster = await rasterAbfrage;
  const schutz = await schutzAbfrage;
  // Wer abbricht, will keine Lage voller Lücken, sondern keine.
  if (signal?.aborted) throw new DOMException('Abgebrochen.', 'AbortError');
  const roh: LageRoh = {
    stand: heute(), umkreis, parzelle: haupt,
    liegenschaften, boden, einzelobjekte, baulinien, baulinienProjektiert, waldgrenzen, waldabstand, gewaesserabstand, gewaesserraum, ueberlagernd, ueberlagerndProjektiert, quartierplaene, grundnutzungProjektiert, gelaende,
  };
  const lage = lageBauen(roh);
  if (raster) lage.gelaendeRaster = raster;
  if (schutz) lage.schutz = schutz;
  if (schutz && !schutz.denkmaeler) lage.luecken.push('Die Denkmalschutzobjekte des Kantons liessen sich nicht laden: geschützte Nachbarn sind nicht genannt.');
  if (schutz && !schutz.ortsbilder) lage.luecken.push('Das Bundesinventar ISOS antwortete nicht: ob ein geschütztes Ortsbild betroffen ist, ist nicht geprüft.');
  if (register) lage.register = register.gebaeude;
  else lage.luecken.push('Das Gebäuderegister antwortete nicht: die Höhen der Nachbarhäuser fehlen, ihr Schatten ist nicht gerechnet.');
  if (register?.voll) lage.luecken.push('Das Gebäuderegister gab nur die ersten 200 Gebäude im Umkreis: nicht jedes Nachbarhaus hat seine Höhe.');
  return lage;
}
