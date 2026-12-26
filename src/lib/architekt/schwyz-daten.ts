/**
 * Die Lage einer Parzelle im Kanton Schwyz, direkt aus dem Browser (19. Dezember 2026).
 *
 *   geodienste.ch, WFS av_0              Liegenschaften (ms:RESF) und Bodenbedeckung (ms:LCSF) der Amtlichen
 *                                        Vermessung, alle Kantone in einem Dienst; jedes Objekt nennt `Kanton`.
 *   geodienste.ch, WFS npl_nutzungsplanung_v1_2_0
 *                                        Grundnutzung (ms:grundnutzung), Zone in `typ_kommunal_bezeichnung`.
 *   Bund                                 Gelände (profile.json) und Gebäuderegister wie in Zürich.
 *
 * Beide Dienste erlauben den Abruf aus fremden Seiten (CORS *, nachgesehen am 19. Dezember). Ein Rahmen (BBOX)
 * gilt nur mit `urn:ogc:def:crs:EPSG::2056`; der Filter auf `EGRIS_EGRID` geht (Parzelle 151 in Lachen: ein
 * Treffer). Der ÖREB-Kataster des Kantons erlaubt den Abruf nur luucy.ch: er geht über /api/oereb-sz.
 *
 * Die Antworten werden in die Feldnamen des Zürcher Dienstes übersetzt, damit lage.ts sie unverändert rechnet.
 * Eigentümer nennt keine der Ebenen.
 */
import { flaecheMass, gemeinsam, rahmen, enthaelt, vereint, type Flaeche } from '@/lib/architekt/geometrie';
import { flaecheAus, lageBauen, parzelleAus, type LageRoh, type Roh } from '@/lib/architekt/lage';
import { rasterUmParzelle } from '@/lib/architekt/gelaende-raster';
import { gelaendeHolen, LAGE_FRIST_MS, LAGE_UMKREIS, registerHolen, type LageOptionen, type LageZiel } from '@/lib/architekt/lage-daten';
import { regelnAusSz } from '@/lib/architekt/schwyz';
import type { ZonenRegeln } from '@/lib/machbarkeit';
import type { Lage, Sperrflaeche } from '@/lib/architekt/typen';

// Über /api/geodienste: geodienste.ch sperrt den Abruf aus fremden Seiten (CORS, 24. Dezember).
export const AV_WFS = 'av';
export const NPL_WFS = 'npl';
const LV95 = 'urn:ogc:def:crs:EPSG::2056';

/**
 * Die Arten der Bodenbedeckung nach DM.01 (so stehen sie in `Art`) auf die Codes des Bundes, die lage.ts kennt
 * (`artchid`). Was hier fehlt, gilt als «anderes».
 */
const ART_CODE: Record<string, number> = {
  Gebaeude: 0, Strasse_Weg: 1, Trottoir: 2, Verkehrsinsel: 3, Bahn: 4, Flugplatz: 5, Wasserbecken: 6, uebrige_befestigte: 7,
  Acker_Wiese_Weide: 8, Reben: 9, uebrige_Intensivkultur: 10, Gartenanlage: 11, Hoch_Flachmoor: 12, uebrige_humusierte: 13,
  Gewaesser_stehendes: 14, Gewaesser_fliessendes: 15, Schilfguertel: 16, geschlossener_Wald: 17, uebrige_bestockte: 20,
};
const ART_TEXT: Record<string, string> = { Gewaesser_stehendes: 'See, Weiher', Gewaesser_fliessendes: 'Fliessgewässer', Strasse_Weg: 'Strasse, Weg' };

/** Eine Liegenschaft aus av_0 in den Feldern des Zürcher Dienstes. */
export function resfAlsZh(f: Roh): Roh {
  const p = f.properties ?? {};
  return { geometry: f.geometry, properties: { nummer: p.Nummer, egris_egrid: p.EGRIS_EGRID, bfsnr: p.BFSNr, flaechenmass: p.Flaeche, kanton: p.Kanton } };
}
export function lcsfAlsZh(f: Roh): Roh {
  const p = f.properties ?? {};
  const art = String(p.Art ?? '');
  return { geometry: f.geometry, properties: { artchid: ART_CODE[art] ?? null, art: ART_TEXT[art] ?? art.replace(/_/g, ' '), gwr_egid: p.GWR_EGID } };
}

async function holen(adresse: string, fristMs: number, signal?: AbortSignal): Promise<Roh[]> {
  const frist = new AbortController();
  const ab = () => frist.abort();
  if (signal?.aborted) frist.abort();
  signal?.addEventListener('abort', ab);
  const uhr = setTimeout(ab, fristMs);
  try {
    const r = await fetch(adresse, { signal: frist.signal });
    if (!r.ok) throw new Error(`Der Dienst antwortet mit ${r.status}.`);
    const f = (await r.json() as { features?: unknown })?.features;
    if (!Array.isArray(f)) throw new Error('Der Dienst antwortet ohne Objekte.');
    return f as Roh[];
  } finally {
    clearTimeout(uhr);
    signal?.removeEventListener('abort', ab);
  }
}

function wfs(dienst: string, ebene: string, filter: { BBOX: string } | { FILTER: string }): string {
  return `/api/geodienste?${new URLSearchParams({ dienst, OUTPUTFORMAT: 'geojson', TYPENAMES: ebene, ...filter })}`;
}
const bbox = ([x0, y0, x1, y1]: [number, number, number, number]) => ({ BBOX: `${x0},${y0},${x1},${y1},${LV95}` });

/** Die Liegenschaft über EGRID oder Punkt, aus dem Dienst aller Kantone. Ihr `Kanton` sagt, welches Recht gilt. */
export async function liegenschaftAv(ziel: LageZiel, fristMs = LAGE_FRIST_MS, signal?: AbortSignal): Promise<Roh | null> {
  const egrid = ziel.egrid && /^CH[0-9]{12}$/i.test(ziel.egrid.trim()) ? ziel.egrid.trim().toUpperCase() : null;
  if (egrid) {
    const filter = `<fes:Filter xmlns:fes="http://www.opengis.net/fes/2.0"><fes:PropertyIsEqualTo><fes:ValueReference>EGRIS_EGRID</fes:ValueReference><fes:Literal>${egrid}</fes:Literal></fes:PropertyIsEqualTo></fes:Filter>`;
    const f = await holen(wfs(AV_WFS, 'ms:RESF', { FILTER: filter }), fristMs, signal);
    if (f.length) return f[0];
  }
  const p = ziel.punkt;
  if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) return null;
  const f = await holen(wfs(AV_WFS, 'ms:RESF', bbox([p[0] - 0.5, p[1] - 0.5, p[0] + 0.5, p[1] + 0.5])), fristMs, signal);
  return f.find(x => { const z = parzelleAus(resfAlsZh(x)); return !!z && enthaelt(z.umriss, p); }) ?? f[0] ?? null;
}

const heute = (): string => { const d = new Date(), zwei = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`; };

/** Was nur Schwyz hat, roh: die Zonenflächen im Umkreis, für Anteile und Uferschutzzone. */
export interface SzRoh { lage: LageRoh; zonen: Roh[] | null }

/** Die Lage aus den rohen Antworten; die Uferschutzzone sperrt mit 1.50 m Zonengrenzabstand. */
export function lageSzBauen(roh: SzRoh): Lage | null {
  const lage = lageBauen(roh.lage);
  if (!lage) return null;
  lage.kanton = 'SZ';
  // Was der Zürcher Dienst zusätzlich führt, gibt es hier nicht in einem Dienst: die Lage sagt es, statt still zu fehlen.
  lage.luecken = lage.luecken.filter(l => !/Unterirdische|Baulinien|Waldgrenzen|Waldabstands|Gewässerabstands/.test(l));
  lage.luecken.push('Kanton Schwyz: Baulinien, Waldabstands- und Gewässerabstandslinien und unterirdische Bauten sind nicht als offene Daten geladen; sie stehen im ÖREB-Auszug.');
  lage.sperrflaechen.push(...uferschutz(roh.zonen ?? [], lage.parzelle.umriss));
  return lage;
}

/** Uferschutzzone: Bauten und Anlagen untersagt (Art. 27 Abs. 2 PBR Lachen), dazu 1.50 m zur Zonengrenze (§ 67a PBG SZ). */
export function uferschutz(zonen: Roh[], parzelle: Flaeche): Sperrflaeche[] {
  const [x0, y0, x1, y1] = rahmen(parzelle);
  return zonen.filter(f => /^Uferschutzzone/i.test(String(f.properties?.typ_kommunal_bezeichnung ?? '')))
    .map(f => flaecheAus(f.geometry))
    .filter(u => { const [a, b, c, d] = rahmen(u); return a < x1 + 50 && c > x0 - 50 && b < y1 + 50 && d > y0 - 50; })
    .map(umriss => ({ art: 'zone' as const, text: 'Uferschutzzone mit 1.50 m Zonengrenzabstand', umriss, dokument: null, abstand: 1.5,
      quelle: 'Art. 27 Abs. 2 PBR Lachen (Bauverbot); § 67a PBG Schwyz (1.50 m zur Zonengrenze)' }));
}

/** Welcher Teil der Parzelle in welcher Zone liegt, nach Zonenplan Schwyz. Verkehr und Gewässer zählen mit, sind aber keine Bauzone. */
export function zonenAnteileSz(parzelle: Flaeche, flaechen: Roh[], gemeinde: string | null): { regeln: ZonenRegeln; anteil: number; umriss: Flaeche }[] {
  const ganz = flaecheMass(parzelle);
  if (ganz <= 0) return [];
  // Mit dem Teil der Parzelle in der Zone: daran schneidet die Studie das Baufeld jeder Zone (Art. 11 Abs. 2 PBR Lachen, § 67a PBG).
  const je = new Map<string, { regeln: ZonenRegeln; anteil: number; umriss: Flaeche }>();
  for (const f of flaechen) {
    if (f.properties?.rechtsstatus && f.properties.rechtsstatus !== 'inKraft') continue;
    const stueck = gemeinsam(parzelle, flaecheAus(f.geometry));
    const teil = flaecheMass(stueck) / ganz;
    if (!(teil > 0)) continue;
    const regeln = regelnAusSz(f.properties ?? {}, gemeinde);
    const name = regeln.bezeichnung ?? '';
    const da = je.get(name);
    if (da) { da.anteil += teil; da.umriss = vereint(da.umriss, stueck); } else je.set(name, { regeln, anteil: teil, umriss: stueck });
  }
  return [...je.values()].filter(z => z.anteil >= 0.005).sort((a, b) => b.anteil - a.anteil);
}

/** Die Gemeinden mit BFS-Nummer, die Auitekt in Schwyz kennt (für den Namen der Gemeinde in der Studie). */
const GEMEINDE_SZ: Record<number, string> = { 1344: 'Lachen' };

export interface SzGrundlage { lage: Lage; gemeinde: string | null; zonen: { regeln: ZonenRegeln; anteil: number }[] | null }

/** Die Lage einer Schwyzer Parzelle; `haupt` ist die schon geholte Liegenschaft aus av_0. */
export async function lageSzLaden(haupt: Roh, opt: LageOptionen = {}): Promise<SzGrundlage | null> {
  const fristMs = opt.fristMs ?? LAGE_FRIST_MS, signal = opt.signal;
  const umkreis = Math.max(1, Math.min(200, opt.umkreis ?? LAGE_UMKREIS));
  const h = resfAlsZh(haupt);
  const parzelle = parzelleAus(h);
  if (!parzelle) return null;
  const [x0, y0, x1, y1] = rahmen(parzelle.umriss);
  const r = bbox([x0 - umkreis, y0 - umkreis, x1 + umkreis, y1 + umkreis]);
  const rasterAbfrage = opt.raster ? rasterUmParzelle(rahmen(parzelle.umriss), signal).catch(() => null) : Promise.resolve(null);
  const [liegenschaften, boden, zonen, gelaende, register] = await Promise.all([
    holen(wfs(AV_WFS, 'ms:RESF', r), fristMs, signal).then(f => f.map(resfAlsZh)).catch(() => null),
    holen(wfs(AV_WFS, 'ms:LCSF', r), fristMs, signal).then(f => f.map(lcsfAlsZh)).catch(() => null),
    holen(wfs(NPL_WFS, 'ms:grundnutzung', r), fristMs, signal).catch(() => null),
    gelaendeHolen(parzelle.umriss, fristMs, signal).catch(() => null),
    registerHolen(parzelle.umriss, umkreis, fristMs, signal).catch(() => null),
  ]);
  if (signal?.aborted) throw new DOMException('Abgebrochen.', 'AbortError');
  const lage = lageSzBauen({
    lage: {
      stand: heute(), umkreis, parzelle: h, liegenschaften, boden, einzelobjekte: [], baulinien: [], baulinienProjektiert: [], waldgrenzen: [], waldabstand: [],
      gewaesserabstand: [], gewaesserraum: [], ueberlagernd: [], ueberlagerndProjektiert: [], quartierplaene: [], grundnutzungProjektiert: [], gelaende,
    },
    zonen,
  });
  if (!lage) return null;
  if (register) lage.register = register.gebaeude;
  const raster = await rasterAbfrage;
  if (raster) lage.gelaendeRaster = raster;
  const gemeinde = GEMEINDE_SZ[parzelle.bfs ?? -1] ?? null;
  return { lage, gemeinde, zonen: zonen ? zonenAnteileSz(parzelle.umriss, zonen, gemeinde) : null };
}
