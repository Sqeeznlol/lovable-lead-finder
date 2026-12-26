/**
 * Holt, was die Volumenstudie braucht: die Lage beim Kanton und die Zone an
 * einem Punkt in der Parzelle (ihrem Schwerpunkt, wo er in ihr liegt). Beides kommt direkt aus den Diensten des Kantons
 * in den Browser; die Datenbank wird dafür nicht gefragt.
 */
import { ZONEN_EBENE } from '@/lib/karte3d';
import { regelnAusZh, zoneZh } from '@/lib/machbarkeit-daten';
import type { ZonenRegeln } from '@/lib/machbarkeit';
import { abstandPunktStrecke, enthaelt, flaecheMass, gemeinsam, groesstesRechteck, kanten, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import { LAGE_UMKREIS, lageLaden, zonenHolen, type LageZiel } from '@/lib/architekt/lage-daten';
import { flaecheAus, mitte, type Roh } from '@/lib/architekt/lage';
import type { Lage } from '@/lib/architekt/typen';
import { liegenschaftAv, lageSzLaden } from '@/lib/architekt/schwyz-daten';

/** Eine Zone und der Teil der Parzelle, der in ihr liegt (0 bis 1). */
/** `umriss`: der Teil der Parzelle in der Zone (nur Schwyz, dort schneidet die Studie das Baufeld je Zone). */
export interface ZonenAnteil { regeln: ZonenRegeln; anteil: number; umriss?: Flaeche }

export interface StudieGrundlage {
  lage: Lage;
  /** Die Zone, mit der gerechnet wird: die Bauzone mit dem grössten Anteil an der Parzelle. */
  zone: ZonenRegeln | null;
  /** Alle Zonen der Parzelle mit ihrem Anteil, die grösste zuerst. Fehlt, wenn die Zone nur an einem Punkt gelesen werden konnte. */
  zonen?: ZonenAnteil[];
  /** Der Kanton, aus dessen Diensten die Lage kommt: ZH oder SZ. */
  kanton?: 'ZH' | 'SZ';
  /** Warum die Zone fehlt: der Dienst antwortete nicht, oder er führt an diesem Punkt keine. Null, wenn sie da ist. */
  ohneZone: 'antwortet-nicht' | 'keine' | null;
}

/** Der Wert in der Adresse (`?studie=`): eine EGRID oder ein Punkt «E,N» im Landesnetz. */
export function zielAus(wert: string): LageZiel | null {
  const w = wert.trim();
  const p = /^(\d{7}(?:\.\d+)?),(\d{7}(?:\.\d+)?)$/.exec(w);
  if (p) return { punkt: [Number(p[1]), Number(p[2])] };
  return /^CH[0-9A-Z]{10,14}$/i.test(w) ? { egrid: w.toUpperCase() } : null;
}
export function zielText(z: { egrid?: string | null; punkt?: [number, number] | null }): string | null {
  if (z.egrid) return z.egrid;
  return z.punkt ? `${Math.round(z.punkt[0])},${Math.round(z.punkt[1])}` : null;
}

/**
 * Ein Punkt, der sicher in der Parzelle liegt: ihr Schwerpunkt, und wo der daneben fällt (Winkel, Ring), die Mitte
 * des grössten Rechtecks in ihr. Am Schwerpunkt einer gewinkelten Parzelle läse die Studie sonst die Zone des Nachbarn.
 */
export function punktInParzelle(lage: Pick<Lage, 'parzelle'>): Punkt {
  const m = mitte(lage.parzelle.umriss);
  if (enthaelt(lage.parzelle.umriss, m)) return m;
  return groesstesRechteck(lage.parzelle.umriss, 0, 1e6, 1e6)?.mitte ?? m;
}

/**
 * Wie weit die Umgebung geholt sein muss, damit sie auch um die dazugenommenen Nachbarn reicht, Meter; null, wenn
 * die geholte genügt. Geholt ist der Umkreis der Hauptparzelle: reicht ein Nachbar darüber hinaus, fehlen an seinem
 * fernen Ende Strassen und Baulinien, und seine Front gälte dort als Nachbargrenze.
 */
export function umkreisFuer(lage: Lage, dazu: string[]): number | null {
  const haupt = lage.parzelle.umriss.flatMap(v => v.flatMap(r => kanten(r)));
  let fern = 0;
  for (const n of lage.nachbarn) {
    if (!dazu.includes(n.nummer)) continue;
    for (const v of n.umriss) for (const r of v) for (const p of r) fern = Math.max(fern, Math.min(Infinity, ...haupt.map(k => abstandPunktStrecke(p, k.a, k.b))));
  }
  const noetig = Math.min(200, Math.ceil((fern + LAGE_UMKREIS) / 20) * 20);
  return noetig > lage.umkreis + 0.5 ? noetig : null;
}

/**
 * Welcher Teil der Parzelle in welcher Zone liegt. Geltende Zonen gehen denen in Revision vor; dieselbe Zone in
 * mehreren Flächen zählt zusammen; Splitter unter einem halben Prozent fallen weg.
 */
export function zonenAnteile(parzelle: Flaeche, flaechen: Roh[]): ZonenAnteil[] {
  const ganz = flaecheMass(parzelle);
  if (ganz <= 0) return [];
  const inKraft = flaechen.filter(f => f.properties?.rechtsstatus === 'inKraft');
  const je = new Map<string, ZonenAnteil>();
  for (const f of inKraft.length ? inKraft : flaechen) {
    const teil = flaecheMass(gemeinsam(parzelle, flaecheAus(f.geometry))) / ganz;
    if (!(teil > 0)) continue;
    const regeln = regelnAusZh(f.properties ?? {});
    const name = `${regeln.abkuerzung ?? ''}|${regeln.bezeichnung ?? ''}`;
    const da = je.get(name);
    if (da) da.anteil += teil; else je.set(name, { regeln, anteil: teil });
  }
  return [...je.values()].filter(z => z.anteil >= 0.005).sort((a, b) => b.anteil - a.anteil);
}

/** Die Zone, mit der gerechnet wird: die Bauzone mit dem grössten Anteil, wenn sie mindestens einen Zehntel der Parzelle deckt; sonst die grösste Zone. */
export function hauptzone(zonen: ZonenAnteil[]): ZonenRegeln | null {
  const bau = zonen.find(z => z.regeln.bauzone !== false && z.anteil >= 0.1);
  return (bau ?? zonen[0])?.regeln ?? null;
}

/**
 * Null: an diesem Ort führen weder der Kanton Zürich noch der Kanton Schwyz eine Parzelle. Welcher Kanton gilt,
 * sagt die Lage: zuerst der Dienst des Kantons Zürich; führt er dort nichts, die Amtliche Vermessung aller Kantone
 * (geodienste.ch), deren Liegenschaft ihren Kanton nennt. Gerechnet wird nur Zürich und Schwyz.
 */
export async function grundlageLaden(ziel: LageZiel, signal?: AbortSignal, umkreis?: number): Promise<StudieGrundlage | null> {
  const lage = await lageLaden(ziel, { signal, umkreis, schutz: true, raster: true });
  if (!lage) {
    const av = await liegenschaftAv(ziel, undefined, signal);
    if (!av || av.properties?.Kanton !== 'SZ') return null;
    const sz = await lageSzLaden(av, { signal, umkreis, raster: true });
    if (!sz) return null;
    if (sz.zonen === null) return { lage: sz.lage, zone: null, ohneZone: 'antwortet-nicht', kanton: 'SZ' };
    if (!sz.zonen.length) return { lage: sz.lage, zone: null, zonen: [], ohneZone: 'keine', kanton: 'SZ' };
    return { lage: sz.lage, zone: hauptzone(sz.zonen), zonen: sz.zonen, ohneZone: null, kanton: 'SZ' };
  }
  // Zuerst über die ganze Parzelle; antwortet der Dienst darauf nicht, an einem Punkt in ihr.
  const zonen = await zonenHolen(lage.parzelle.umriss, ZONEN_EBENE, signal).then(f => zonenAnteile(lage.parzelle.umriss, f)).catch(() => null);
  if (signal?.aborted) throw new DOMException('Abgebrochen.', 'AbortError');
  if (zonen?.length) return { lage, zone: hauptzone(zonen), zonen, ohneZone: null };
  const [e, n] = punktInParzelle(lage);
  // Fällt der Zonenplan aus, lässt sich nichts rechnen: die Studie sagt es, statt eine Zone zu raten. Führt er an
  // diesem Punkt keine Zone, ist das etwas anderes, und die Seite sagt auch das.
  try {
    const zone = await zoneZh(e, n, signal);
    return { lage, zone, ohneZone: zone ? null : 'keine' };
  } catch (x) {
    if (signal?.aborted) throw x;
    return { lage, zone: null, ohneZone: 'antwortet-nicht' };
  }
}
