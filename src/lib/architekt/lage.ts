/**
 * Die Lage einer Parzelle aus den Antworten des Kantons Zürich zusammensetzen.
 * Diese Datei rechnet nur; geholt wird in lage-daten.ts.
 *
 * Alle Feldnamen sind am 18. Dezember 2026 im Dienst nachgesehen
 * (https://maps.zh.ch/wfs/OGDZHWFS, DescribeFeatureType und echte Antworten
 * zu fünf Parzellen in Kloten, Bülach und Maur), keiner ist geraten. Der
 * Dienst lässt leere Zahlen und Daten im GeoJSON weg und schickt leere
 * Texte als "": darum liest hier alles über `text` und `zahl`.
 *
 * Eigentümer nennt keine der Ebenen; es wird auch kein Feld übernommen, das
 * einen Namen tragen könnte (`gebaeudename`, `bewirtschafter`).
 */
import {
  abstandPunktStrecke, ausGeoJson, enthaelt, flaecheMass, gemeinsam, rahmen, ringOrdnen, schwerpunkt, verschieben,
  type Flaeche, type Punkt,
} from '@/lib/architekt/geometrie';
import type { Abstandslinie, Baufeld, Baulinie, Boden, BodenArt, Festlegung, Hoehenpunkt, Lage, Parzelle, Sperrflaeche } from '@/lib/architekt/typen';

/** Ein Objekt des Dienstes, wie es als GeoJSON kommt. */
export interface Roh {
  properties?: Record<string, unknown> | null;
  geometry?: { type: string; coordinates: unknown } | null;
}

/**
 * Was lage-daten.ts geholt hat. `null` heisst: diese Abfrage ist
 * ausgefallen (nicht: es gibt dort nichts, das wäre die leere Liste).
 */
export interface LageRoh {
  /** JJJJ-MM-TT. */
  stand: string;
  umkreis: number;
  parzelle: Roh;
  liegenschaften: Roh[] | null;
  boden: Roh[] | null;
  einzelobjekte: Roh[] | null;
  baulinien: Roh[] | null;
  /** Baulinien in Revision (Änderung mit Vorwirkung): neue und aufzuhebende. Die Studie nennt sie, rechnet aber mit den geltenden. */
  baulinienProjektiert: Roh[] | null;
  waldgrenzen: Roh[] | null;
  waldabstand: Roh[] | null;
  gewaesserabstand: Roh[] | null;
  gewaesserraum: Roh[] | null;
  ueberlagernd: Roh[] | null;
  /** Überlagernde Festlegungen in Revision (öffentliche Auflage, Vorwirkung). */
  ueberlagerndProjektiert: Roh[] | null;
  quartierplaene: Roh[] | null;
  /** Der Zonenplan in Revision: welche Zone neu gälte. In der Stadt Zürich lagen am 24. Dezember 2026 hunderte Zonenflächen mit Vorwirkung auf. */
  grundnutzungProjektiert: Roh[] | null;
  gelaende: Hoehenpunkt[] | null;
}

const text = (v: unknown): string | null => { const s = v == null ? '' : String(v).trim(); return s || null; };
const zahl = (v: unknown): number | null => { const n = typeof v === 'number' ? v : v == null || v === '' ? NaN : Number(v); return Number.isFinite(n) ? n : null; };
const gerundet = (x: number, stellen: number) => { const f = 10 ** stellen; return Math.round(x * f) / f; };

/** Verschachtelte Koordinaten runden, ohne die Form zu ändern. */
function koordinatenRunden(k: unknown, stellen: number): unknown {
  return Array.isArray(k) ? k.map(x => (typeof x === 'number' ? gerundet(x, stellen) : koordinatenRunden(x, stellen))) : k;
}

/**
 * Eine Fläche des Dienstes, auf Millimeter: so genau führt die Vermessung
 * (der Dienst schickt den vollen Gleitkommawert, 2686754.886100001633167).
 */
export function flaecheAus(g: Roh['geometry'], stellen = 3): Flaeche {
  if (!g || (g.type !== 'Polygon' && g.type !== 'MultiPolygon') || !Array.isArray(g.coordinates)) return [];
  return ausGeoJson({ type: g.type, coordinates: koordinatenRunden(g.coordinates, stellen) });
}

/** Eine Linie des Dienstes in ihre Stücke, Reihenfolge der Punkte wie geliefert. */
export function linienAus(g: Roh['geometry'], stellen = 3): Punkt[][] {
  if (!g || !Array.isArray(g.coordinates)) return [];
  const viele = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
  return (viele as number[][][]).map(l => punkteOhneDoppelte(l.map(q => [gerundet(q[0], stellen), gerundet(q[1], stellen)] as Punkt))).filter(l => l.length >= 2);
}

function punkteOhneDoppelte(l: Punkt[]): Punkt[] {
  return l.filter((q, i) => i === 0 || q[0] !== l[i - 1][0] || q[1] !== l[i - 1][1]);
}

// ------------------------------------------------------------ Liegenschaft

/**
 * Ebene ogd-0404 (Liegenschaften). `flaechenmass` ist die amtliche Fläche in
 * ganzen m². Im Kanton tragen 349 von 391'776 Liegenschaften den Wert 0
 * (gezählt am 18. Dezember): dort steht die Fläche aus dem Umriss, und
 * `lageBauen` sagt es für die Hauptparzelle als Lücke.
 */
export function parzelleAus(f: Roh | null | undefined): Parzelle | null {
  const p = f?.properties ?? {};
  const umriss = flaecheAus(f?.geometry);
  if (!umriss.length) return null;
  const amtlich = zahl(p.flaechenmass);
  return {
    nummer: text(p.nummer) ?? '',
    egrid: text(p.egris_egrid),
    bfs: zahl(p.bfsnr),
    flaeche: amtlich != null && amtlich > 0 ? Math.round(amtlich) : Math.round(flaecheMass(umriss)),
    umriss,
  };
}

const hatAmtlicheFlaeche = (f: Roh): boolean => (zahl(f.properties?.flaechenmass) ?? 0) > 0;

// --------------------------------------------------------- Bodenbedeckung

/**
 * `artchid` ist die Art des Bundes, `artzhid` die feinere des Kantons.
 * Vollständige Liste des Dienstes, je Code gezählt am 18. Dezember 2026
 * (Summe 932'553 = alle Objekte der Ebene, also fehlt keine Art):
 *
 *    0 Gebäude              0 Verwaltung, 1 Wohnen, 2 Landwirtschaft, 3 Verkehrswesen,
 *                           4 Handel, 5 Industrie, 6 Gastgewerbe, 7 Nebengebäude
 *    1 Strasse, Weg         8 Strasse, Weg · 9 Veloweg, Fussweg · 10 Landwirtschaftsstrasse · 11 Waldstrasse
 *    2 Trottoir            12
 *    3 Verkehrsinsel       13 Verkehrsinsel befestigt
 *    4 Bahngebiet          14
 *    5 Flugplatz           15
 *    6 Wasserbecken        16
 *    7 befestigte Fläche   17 Parkplatz, 18 Hausumschwung befestigt, 19 Sportanlage befestigt, 20 Andere
 *    8 Acker, Wiese, Weide 21
 *    9 Reben               22
 *   10 Intensivkultur      23
 *   11 Gartenanlage        24 Hausumschwung humusiert, 25 Parkanlage, 26 Sportanlage humusiert, 27 Friedhof
 *   12 Hoch-, Flachmoor    28
 *   13 humusierte Fläche   29 Verkehrsinsel humusiert, 31 Andere humusierte Fläche
 *   14 stehendes Gewässer  32 See, Weiher
 *   15 fliessendes Gewässer 33 Fliessgewässer
 *   16 Schilfgürtel        34
 *   17 geschlossener Wald  35 Wald
 *   20 bestockte Fläche    38
 *   21 Fels 39 · 23 Geröll, Sand 41 · 24 Abbau, Deponie 42 Abbau, 43 Deponie
 *
 * Die Codes 18, 19, 22 und 25 des Bundes (und 30, 36, 37, 40 des Kantons)
 * kommen im Kanton nicht vor.
 */
const ART_BUND: Record<number, BodenArt> = {
  0: 'gebaeude', 1: 'strasse', 2: 'trottoir', 3: 'verkehrsinsel', 4: 'bahn', 7: 'befestigt',
  8: 'gruen', 9: 'gruen', 10: 'gruen', 11: 'gruen', 12: 'gruen', 13: 'gruen',
  14: 'gewaesser', 15: 'gewaesser', 16: 'gewaesser', 17: 'wald', 20: 'wald',
};
/**
 * Wo der Kanton feiner unterscheidet, als der Bund es tut. Der Veloweg ist
 * beim Bund eine Strasse, die humusierte Verkehrsinsel eine Grünfläche: an
 * ihr hing, dass Parzelle 2239 in Kloten nur zu zwei Dritteln als Strasse galt.
 */
const ART_KANTON: Record<number, BodenArt> = { 9: 'weg', 29: 'verkehrsinsel' };

/**
 * Was die Studie aus einer Art der Vermessung macht. Flugplatz,
 * Wasserbecken (ein Schwimmbecken ist kein Gewässer mit Abstand), Fels,
 * Geröll, Abbau und alles Unbekannte sind 'anderes'. Landwirtschafts- und
 * Waldstrassen bleiben 'strasse'; `text` nennt sie beim Namen.
 */
export function bodenArt(artchid: unknown, artzhid: unknown): BodenArt {
  const zh = zahl(artzhid), ch = zahl(artchid);
  return (zh != null ? ART_KANTON[zh] : undefined) ?? (ch != null ? ART_BUND[ch] : undefined) ?? 'anderes';
}

/** Ebene ogd-0401 (Bodenbedeckung). */
export function bodenAus(f: Roh | null | undefined): Boden | null {
  const p = f?.properties ?? {};
  const umriss = flaecheAus(f?.geometry);
  if (!umriss.length) return null;
  const art = bodenArt(p.artchid, p.artzhid);
  const egid = zahl(p.gwr_egid);
  return { art, text: text(p.artzh) ?? text(p.art) ?? '', egid: art === 'gebaeude' && egid != null && egid > 0 ? egid : null, umriss };
}

/**
 * Ebene ogd-0402 (Einzelobjekte, Flächen): das unterirdische Gebäude ist
 * `artchid` 1 (`art` «unterirdisches Gebäude», 71'240 im Kanton). 2'571
 * davon sind erst projektiert (`gueltigkeit`); die Lage führt nur, was steht.
 */
export function unterirdischAus(f: Roh | null | undefined): Flaeche | null {
  const p = f?.properties ?? {};
  if (zahl(p.artchid) !== 1 || text(p.gueltigkeit) !== 'gueltig') return null;
  const umriss = flaecheAus(f?.geometry);
  return umriss.length ? umriss : null;
}

// ------------------------------------------------------------------ Linien

const seite = (v: unknown): 'links' | 'rechts' | null => { const s = text(v); return s === 'links' || s === 'rechts' ? s : null; };
const tag = (v: unknown): string | null => { const s = text(v); return s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null; };

/**
 * Ebene ogd-0158 (Baulinien, kommunale und kantonale in einer Ebene). Eine
 * Linie kann aus mehreren Stücken bestehen (MultiCurve im Schema), darum
 * eine Liste. Nur `rechtsstatus` inKraft; `verkehr` ist `typ_code` 0.
 *
 * Wirkseite, gemessen am 18. Dezember 2026 an den fünf Prüffällen: die
 * Strasse liegt auf der genannten Seite der Laufrichtung. `wirksamkeit`
 * «links» heisst also: links der Linie (in der Reihenfolge ihrer Punkte)
 * liegt der Baulinienbereich mit der Strasse, gebaut wird rechts davon.
 * Gemessen wurde etwa alle 2 m quer zur Linie, auf welcher Seite zuerst
 * Bodenbedeckung «Strasse, Weg», «Trottoir» oder Verkehrsinsel kommt (bis
 * 30 m): bei den 4 Linien, die eine der fünf Parzellen berühren oder
 * schneiden (5 Paare aus Linie und Parzelle), lag die Strasse an jeder von
 * 25 bis 62 Proben auf der genannten Seite (4 von 4 eindeutig, 3 «links»,
 * 1 «rechts»); von allen 19 Linien in den fünf Umkreisen waren 18 messbar
 * und alle 18 ebenso, keine umgekehrt (15 mit jeder Probe, 3 mit 25 von
 * 26, 16 von 19 und 8 von 10 Proben).
 */
export function baulinieAus(f: Roh | null | undefined): Baulinie[] {
  const p = f?.properties ?? {};
  const wirkseite = seite(p.wirksamkeit);
  if (text(p.rechtsstatus) !== 'inKraft' || !wirkseite) return [];
  return linienAus(f?.geometry).map(linie => ({
    linie, wirkseite,
    typ: text(p.typ_txt) ?? '',
    verkehr: zahl(p.typ_code) === 0,
    zustaendigkeit: text(p.zustaendigkeit) === 'kantonal' ? 'kantonal' : 'kommunal',
    datum: tag(p.festsetzungsdatum),
    dokument: text(p.dokument),
  }));
}

/** Eine Baulinie, die in Kraft ist, aber keine Wirkseite trägt: sie fehlt in der Lage und muss genannt werden. */
const baulinieOhneSeite = (f: Roh): boolean => text(f.properties?.rechtsstatus) === 'inKraft' && !seite(f.properties?.wirksamkeit) && linienAus(f.geometry).length > 0;

/**
 * Ebenen ogd-0150 (statische Waldgrenze), ogd-0152 (Waldabstandslinie) und
 * ogd-0153 (Gewässerabstandslinie). Alle drei führen `wirksamkeit`; bei der
 * Waldgrenze fehlt sie an 66 von 5'540 Linien, darum darf sie null sein.
 */
export function abstandslinieAus(f: Roh | null | undefined, art: Abstandslinie['art']): Abstandslinie[] {
  const p = f?.properties ?? {};
  if (text(p.rechtsstatus) !== 'inKraft') return [];
  return linienAus(f?.geometry).map(linie => ({ art, linie, wirkseite: seite(p.wirksamkeit), dokument: text(p.dokument) }));
}

// ---------------------------------------------------------------- Flächen

/**
 * Ebene ogd-0185 (Gewässerraum). `gewaesserraumfestlegung_code` 0 ist der
 * festgesetzte Gewässerraum (1'576 im Kanton), 1 der Verzicht darauf (144):
 * der Verzicht sperrt nichts und steht bei den Festlegungen.
 */
export function sperrflaecheAus(f: Roh | null | undefined): Sperrflaeche | null {
  const p = f?.properties ?? {};
  if (text(p.rechtsstatus) !== 'inKraft' || zahl(p.gewaesserraumfestlegung_code) !== 0) return null;
  const umriss = flaecheAus(f?.geometry);
  if (!umriss.length) return null;
  const name = text(p.gewaessername);
  return { art: 'gewaesserraum', text: `${text(p.gewaesserraumfestlegung_txt) ?? 'Gewässerraum'}${name ? ` ${name}` : ''}`, umriss, dokument: text(p.dokument) };
}

/** «Parkplatzbedarfsgebiet II», «Quartierplan: QP Im Spitz», «Arealüberbauung zulässig». */
function festlegungText(p: Record<string, unknown>): string | null {
  const typ = text(p.typ_gde_bezeichnung) ?? text(p.typ_zh_bezeichnung) ?? text(p.gewaesserraumfestlegung_txt);
  // Die überlagernden Festlegungen nennen ihren Namen in `bezeichnung_gde`, die Quartierpläne in `bezeichnung_gemeinde`.
  const name = text(p.bezeichnung_gde) ?? text(p.bezeichnung_gemeinde) ?? text(p.gewaessername);
  if (!typ) return name;
  if (!name || name === typ) return typ;
  return name.toLowerCase().startsWith(typ.toLowerCase()) ? name : `${typ}: ${name}`;
}

/** Eine Zonenfläche in Revision als Festlegung: «Neue Zone QII/4a: Quartiererhaltungszone II: max. 4 Vollgeschosse». */
function neueZone(f: Roh): Roh {
  const p = f.properties ?? {}, kurz = text(p.typ_gde_abkuerzung), lang = text(p.typ_gde_bezeichnung) ?? text(p.typ_zh_bezeichnung);
  return { ...f, properties: { rechtsstatus: p.rechtsstatus, dokument: p.dokument, bezeichnung_gde: `Neue Zone${kurz ? ` ${kurz}` : ''}${lang ? `: ${lang}` : ''}` } };
}

/**
 * Ebenen ogd-0155 (überlagernde Festlegungen, auch die in Revision) und
 * ogd-0021 (Quartierpläne), dazu der Verzicht auf den Gewässerraum: was
 * davon auf der Hauptparzelle liegt, mit seinem Anteil an ihr. Was nur im
 * Umkreis liegt, betrifft die Parzelle nicht und fällt weg. Teilflächen
 * derselben Festlegung zählen zusammen.
 */
export function festlegungenAus(parzelle: Parzelle, ...gruppen: (Roh[] | null | undefined)[]): Festlegung[] {
  const ganz = flaecheMass(parzelle.umriss);
  const out: Festlegung[] = [];
  for (const f of gruppen.flatMap(g => g ?? [])) {
    const p = f.properties ?? {};
    const bezeichnung = festlegungText(p);
    const umriss = flaecheAus(f.geometry);
    if (!bezeichnung || !umriss.length || ganz <= 0) continue;
    const darauf = flaecheMass(gemeinsam(parzelle.umriss, umriss));
    // Unter einer Handbreit ist es der Rundungsrest an einer gemeinsamen Grenze, keine Festlegung.
    if (darauf < 0.05) continue;
    const rechtsstatus = text(p.rechtsstatus), dokument = text(p.dokument);
    const schon = out.find(x => x.text === bezeichnung && x.rechtsstatus === rechtsstatus && x.dokument === dokument);
    if (schon) schon.anteil = Math.min(1, gerundet((schon.anteil ?? 0) + darauf / ganz, 4));
    else out.push({ text: bezeichnung, anteil: Math.min(1, gerundet(darauf / ganz, 4)), rechtsstatus, dokument });
  }
  return out;
}

// ---------------------------------------------------------------- Gelände

/**
 * Der Schwerpunkt der Parzelle, um einen nahen Ursprung gerechnet und auf
 * Millimeter. `schwerpunkt` aus geometrie.ts verliert mit den
 * siebenstelligen Zahlen des Landesnetzes die Genauigkeit: an den fünf
 * Prüffällen lag er 0.05 bis 0.69 m neben dem von Shapely, so gerechnet
 * unter einem Millimeter (gemessen am 18. Dezember 2026).
 */
export function mitte(f: Flaeche): Punkt {
  const [x0, y0] = f[0]?.[0]?.[0] ?? [0, 0];
  const [x, y] = schwerpunkt(verschieben(f, -x0, -y0));
  return [gerundet(x + x0, 3), gerundet(y + y0, 3)];
}

/**
 * Die Antwort von profile.json des Bundes (`only_requested_points=true`):
 * je verlangtem Punkt `alts.COMB`, in derselben Reihenfolge. Die Lage
 * führt die verlangten Punkte (der Bund gibt sie bis 2 mm daneben zurück).
 * Null, wenn die Antwort nicht zu den Punkten passt.
 */
export function gelaendeAus(antwort: unknown, punkte: Punkt[]): Hoehenpunkt[] | null {
  if (!Array.isArray(antwort) || antwort.length !== punkte.length) return null;
  const out: Hoehenpunkt[] = [];
  for (let i = 0; i < punkte.length; i++) {
    const a = antwort[i] as { alts?: Record<string, unknown>; easting?: unknown; northing?: unknown } | null;
    const hoehe = zahl(a?.alts?.COMB), e = zahl(a?.easting), n = zahl(a?.northing);
    if (hoehe == null || e == null || n == null || Math.hypot(e - punkte[i][0], n - punkte[i][1]) > 0.05) return null;
    out.push({ punkt: punkte[i], hoehe });
  }
  return out;
}

// ------------------------------------------------------------------- Lage

const selbe = (a: Parzelle, b: Parzelle): boolean => (a.egrid && b.egrid ? a.egrid === b.egrid : a.nummer === b.nummer && a.bfs === b.bfs);

export const LUECKE = {
  liegenschaften: 'Nachbarparzellen des Kantons liessen sich nicht laden: sie sind nicht eingerechnet.',
  boden: 'Die Bodenbedeckung des Kantons (Gebäude, Strassen, Gewässer, Wald) liess sich nicht laden: sie ist nicht eingerechnet.',
  einzelobjekte: 'Unterirdische Gebäude liessen sich nicht laden: sie sind nicht eingerechnet.',
  baulinien: 'Baulinien des Kantons liessen sich nicht laden: sie sind nicht eingerechnet.',
  baulinienProjektiert: 'Baulinien in Revision liessen sich nicht laden: sie sind nicht genannt.',
  waldgrenzen: 'Waldgrenzen des Kantons liessen sich nicht laden: sie sind nicht eingerechnet.',
  waldabstand: 'Waldabstandslinien des Kantons liessen sich nicht laden: sie sind nicht eingerechnet.',
  gewaesserabstand: 'Gewässerabstandslinien des Kantons liessen sich nicht laden: sie sind nicht eingerechnet.',
  gewaesserraum: 'Der Gewässerraum liess sich nicht laden: er ist nicht eingerechnet.',
  ueberlagernd: 'Überlagernde Festlegungen des Kantons (Arealüberbauung, Gestaltungsplan, Parkplatzbedarf) liessen sich nicht laden: sie sind nicht genannt.',
  ueberlagerndProjektiert: 'Festlegungen in Revision liessen sich nicht laden: sie sind nicht genannt.',
  quartierplaene: 'Quartierpläne liessen sich nicht laden: sie sind nicht genannt.',
  grundnutzungProjektiert: 'Der Zonenplan in Revision liess sich nicht laden: ob die Zone in Änderung ist, ist nicht geprüft.',
  gelaende: 'Die Geländehöhen des Bundes liessen sich nicht laden: das Gelände fehlt.',
} as const;

/**
 * Aus den rohen Antworten eine Lage. Null, wenn die Hauptparzelle keinen
 * Umriss hat. Nachbarn sind alle Liegenschaften im Umkreis ausser der
 * Hauptparzelle, nach Nummer geordnet (der Dienst liefert ohne feste
 * Reihenfolge). Das Gelände steht an den Ecken, der Schwerpunkt zuletzt.
 */
export function lageBauen(roh: LageRoh): Lage | null {
  const parzelle = parzelleAus(roh.parzelle);
  if (!parzelle) return null;
  const luecken: string[] = [];
  for (const k of Object.keys(LUECKE) as (keyof typeof LUECKE)[]) if (roh[k] == null) luecken.push(LUECKE[k]);
  if (!hatAmtlicheFlaeche(roh.parzelle)) luecken.push('Die amtliche Fläche der Parzelle fehlt beim Kanton: es steht die Fläche aus dem Umriss.');
  const ohneSeite = (roh.baulinien ?? []).filter(baulinieOhneSeite).length;
  if (ohneSeite) luecken.push(`${ohneSeite === 1 ? 'Eine Baulinie trägt' : `${ohneSeite} Baulinien tragen`} beim Kanton keine Wirkseite: sie ${ohneSeite === 1 ? 'ist' : 'sind'} nicht eingerechnet.`);

  // Der Kanton führt 152 Baulinien in Revision (82 neue, 70 Aufhebungen, gezählt am 18. Dezember 2026). Gerechnet
  // wird mit den geltenden; liegt eine in Revision im Umkreis, steht es da.
  const inRevision = (roh.baulinienProjektiert ?? []).filter(f => linienAus(f.geometry).length > 0);
  if (inRevision.length) {
    const weg = inRevision.filter(f => text(f.properties?.status) === 'Aufhebung').length;
    luecken.push(`Im Umkreis ${inRevision.length === 1 ? 'ist eine Baulinie' : `sind ${inRevision.length} Baulinien`} in Revision (Änderung mit Vorwirkung: ${inRevision.length - weg} neu, ${weg} zur Aufhebung): gerechnet ist mit den geltenden.`);
  }

  const da = <T>(v: T | null): v is T => v != null;
  const gewaesserraum = roh.gewaesserraum ?? [];
  return {
    stand: roh.stand,
    umkreis: roh.umkreis,
    parzelle,
    nachbarn: (roh.liegenschaften ?? []).map(parzelleAus).filter(da).filter(n => !selbe(n, parzelle))
      .sort((a, b) => a.nummer.localeCompare(b.nummer, 'de', { numeric: true }) || (a.egrid ?? '').localeCompare(b.egrid ?? '')),
    boden: (roh.boden ?? []).map(bodenAus).filter(da),
    unterirdisch: (roh.einzelobjekte ?? []).map(unterirdischAus).filter(da),
    baulinien: (roh.baulinien ?? []).flatMap(baulinieAus),
    abstandslinien: [
      ...(roh.waldgrenzen ?? []).flatMap(f => abstandslinieAus(f, 'waldgrenze')),
      ...(roh.waldabstand ?? []).flatMap(f => abstandslinieAus(f, 'waldabstand')),
      ...(roh.gewaesserabstand ?? []).flatMap(f => abstandslinieAus(f, 'gewaesserabstand')),
    ],
    sperrflaechen: gewaesserraum.map(sperrflaecheAus).filter(da),
    festlegungen: festlegungenAus(parzelle, roh.ueberlagernd, roh.quartierplaene, roh.ueberlagerndProjektiert, (roh.grundnutzungProjektiert ?? []).map(neueZone),
      gewaesserraum.filter(f => zahl(f.properties?.gewaesserraumfestlegung_code) === 1)),
    gelaende: roh.gelaende ?? [],
    luecken,
  };
}

// ----------------------------------------------------------------- Messen

/**
 * Wie lang zwei Flächen aneinander grenzen, Meter: die Stücke der Grenze
 * von `a`, die auf der Grenze von `b` liegen. Zwei Parzellen grenzen an,
 * wenn das mehr ist als ein Punkt. Die Vermessung führt gemeinsame Grenzen
 * deckungsgleich; die Toleranz fängt nur die Rundung auf.
 */
export function grenzlaenge(a: Flaeche, b: Flaeche, toleranz = 0.02): number {
  const [ax0, ay0, ax1, ay1] = rahmen(a), [bx0, by0, bx1, by1] = rahmen(b);
  if (!a.length || !b.length || ax0 > bx1 + toleranz || bx0 > ax1 + toleranz || ay0 > by1 + toleranz || by0 > ay1 + toleranz) return 0;
  let summe = 0;
  for (const va of a) for (const ra of va) for (let i = 0; i < ra.length; i++) {
    const p = ra[i], q = ra[(i + 1) % ra.length];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (l < 1e-9) continue;
    const ux = (q[0] - p[0]) / l, uy = (q[1] - p[1]) / l;
    for (const vb of b) for (const rb of vb) for (let j = 0; j < rb.length; j++) {
      const r = rb[j], s = rb[(j + 1) % rb.length];
      // Wo die Kante von b längs der Kante von a liegt: von t0 bis t1, in Metern ab p.
      const tr = (r[0] - p[0]) * ux + (r[1] - p[1]) * uy, ts = (s[0] - p[0]) * ux + (s[1] - p[1]) * uy;
      const t0 = Math.max(0, Math.min(tr, ts)), t1 = Math.min(l, Math.max(tr, ts));
      if (t1 - t0 < 1e-6) continue;
      const auf = (t: number): Punkt => [p[0] + t * ux, p[1] + t * uy];
      if (abstandPunktStrecke(auf(t0), r, s) <= toleranz && abstandPunktStrecke(auf(t1), r, s) <= toleranz) summe += t1 - t0;
    }
  }
  return summe;
}

/** Die Länge einer Linie, soweit sie in der Fläche liegt (Rand zählt): in Schritten von 5 cm gemessen, nicht geschnitten. */
export function laengeInFlaeche(linie: Punkt[], f: Flaeche): number {
  let summe = 0;
  for (let i = 0; i + 1 < linie.length; i++) {
    const [x0, y0] = linie[i], [x1, y1] = linie[i + 1];
    const l = Math.hypot(x1 - x0, y1 - y0), teile = Math.max(1, Math.ceil(l / 0.05));
    for (let k = 0; k < teile; k++) if (enthaelt(f, [x0 + ((k + 0.5) / teile) * (x1 - x0), y0 + ((k + 0.5) / teile) * (y1 - y0)])) summe += l / teile;
  }
  return summe;
}

// ----------------------------------------------------------------- Kürzen

type Rahmen = [number, number, number, number];

/** Der Rahmen, in dem jede Lage vollständig ist: Umrechteck der Parzelle plus Umkreis. Näher als der Umkreis liegt nichts ausserhalb. */
export function lageRahmen(lage: Pick<Lage, 'parzelle' | 'umkreis'>): Rahmen {
  const [x0, y0, x1, y1] = rahmen(lage.parzelle.umriss);
  return [x0 - lage.umkreis, y0 - lage.umkreis, x1 + lage.umkreis, y1 + lage.umkreis];
}

/**
 * Die Abstandslinien, die dem Baufeld etwas wegnehmen, mit ihrem Namen für die Legende: Lageplan und Planset zeichnen genau diese.
 * Ohne festgelegte Waldabstandslinie ist es die Waldgrenze, ab der die Studie 30 m freihält (baufeld.ts).
 */
export function massgebendeLinien(lage: Pick<Lage, 'abstandslinien'>, feld: Pick<Baufeld, 'abzuege'>): NonNullable<Baufeld['abstandslinien']> {
  const NAMEN = [['waldabstand', 'Vor der Waldabstandslinie', 'Waldabstandslinie'], ['gewaesserabstand', 'Vor der Gewässerabstandslinie', 'Gewässerabstandslinie'], ['waldgrenze', '30 m ab der Waldgrenze', 'Waldgrenze, 30 m Abstand (Annahme)']] as const;
  return NAMEN.filter(([, titel]) => feld.abzuege.some(a => a.titel === titel && a.m2 > 0)).map(([art, , name]) => ({ art, name, linien: lage.abstandslinien.filter(l => l.art === art).map(l => l.linie) }));
}

/** Die Stücke einer Linie, die im Rahmen liegen; die Laufrichtung bleibt (an ihr hängt die Wirkseite). */
export function linieImRahmen(linie: Punkt[], [x0, y0, x1, y1]: Rahmen): Punkt[][] {
  const out: Punkt[][] = [];
  let lauf: Punkt[] = [];
  const ende = () => { if (lauf.length >= 2) out.push(lauf); lauf = []; };
  for (let i = 0; i + 1 < linie.length; i++) {
    const a = linie[i], b = linie[i + 1], dx = b[0] - a[0], dy = b[1] - a[1];
    // Liang und Barsky: von welchem bis zu welchem Bruchteil die Strecke im Rechteck liegt.
    let t0 = 0, t1 = 1, drin = true;
    for (const [p, q] of [[-dx, a[0] - x0], [dx, x1 - a[0]], [-dy, a[1] - y0], [dy, y1 - a[1]]]) {
      if (p === 0) { if (q < 0) drin = false; continue; }
      const t = q / p;
      if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    }
    if (!drin || t0 > t1) { ende(); continue; }
    const von: Punkt = t0 === 0 ? a : [a[0] + t0 * dx, a[1] + t0 * dy], bis: Punkt = t1 === 1 ? b : [a[0] + t1 * dx, a[1] + t1 * dy];
    if (t0 > 0) ende();
    if (!lauf.length) lauf.push(von);
    lauf.push(bis);
    if (t1 < 1) ende();
  }
  ende();
  return out;
}

/**
 * Punkte weglassen, die höchstens `toleranz` neben der Verbindung ihrer
 * Nachbarn liegen (Douglas und Peucker); Anfang und Ende bleiben. Der
 * Dienst liefert Kreisbögen als Sehnen von rund einem Meter: an einer
 * Strasse sind das Hunderte Punkte auf fast einer Geraden.
 */
export function linieDuenner(l: Punkt[], toleranz: number): Punkt[] {
  if (l.length <= 2 || toleranz <= 0) return l;
  const bleibt = new Array<boolean>(l.length).fill(false);
  bleibt[0] = bleibt[l.length - 1] = true;
  const offen: [number, number][] = [[0, l.length - 1]];
  while (offen.length) {
    const [von, bis] = offen.pop()!;
    let weit = -1, d = toleranz;
    for (let i = von + 1; i < bis; i++) { const x = abstandPunktStrecke(l[i], l[von], l[bis]); if (x > d) { d = x; weit = i; } }
    if (weit >= 0) { bleibt[weit] = true; offen.push([von, weit], [weit, bis]); }
  }
  return l.filter((_, i) => bleibt[i]);
}

/** Dasselbe für einen geschlossenen Umriss: fest bleiben der erste Punkt und der von ihm entfernteste. */
export function ringDuenner(r: Punkt[], toleranz: number): Punkt[] {
  if (r.length <= 4) return r;
  let fern = 0, d = -1;
  r.forEach((q, i) => { const x = Math.hypot(q[0] - r[0][0], q[1] - r[0][1]); if (x > d) { d = x; fern = i; } });
  return [...linieDuenner(r.slice(0, fern + 1), toleranz).slice(0, -1), ...linieDuenner([...r.slice(fern), r[0]], toleranz).slice(0, -1)];
}

/** Was eine abgelegte Lage von der Bodenbedeckung behält: woran Abstände und die Strassenseite hängen. */
const BODEN_BLEIBT: ReadonlySet<BodenArt> = new Set<BodenArt>(['gebaeude', 'strasse', 'weg', 'trottoir', 'verkehrsinsel', 'bahn', 'gewaesser', 'wald']);

/**
 * Eine schlanke Fassung zum Ablegen als Testdatei, ohne dass sich an der
 * Parzelle etwas und in ihrem Umkreis mehr als ein Zentimeter ändert:
 *
 *   - die Hauptparzelle und das Gelände bleiben, wie sie sind (auf den
 *     Millimeter): an ihr hängt die Rechnung;
 *   - alles andere steht auf Zentimeter, und Punkte, die höchstens
 *     `toleranz` (Vorgabe 5 mm) neben der Verbindung ihrer Nachbarn
 *     liegen, fallen weg. Zusammen mit dem Runden (bis 7 mm) bleibt jede
 *     Grenze unter den 2 cm, mit denen `grenzlaenge` misst;
 *   - von der Bodenbedeckung bleiben Gebäude, Strasse, Weg, Trottoir,
 *     Verkehrsinsel, Bahn, Gewässer und Wald;
 *   - was über den Rahmen (Umrechteck der Parzelle plus Umkreis)
 *     hinausreicht, wird dort abgeschnitten: Strassen, Nachbarparzellen,
 *     Gewässerraum, Linien. Im Rahmen liegt alles, was näher als der
 *     Umkreis an der Parzelle ist. Gebäude, unterirdische Gebäude und
 *     Nachbarn, die ganz im Rahmen liegen, bleiben ganz.
 *
 * Die amtliche Fläche eines abgeschnittenen Nachbarn bleibt stehen; sein
 * Umriss ist dann kleiner als sie.
 */
export function lageKuerzen(lage: Lage, toleranz = 0.005): Lage {
  const r = lageRahmen(lage);
  const fenster: Flaeche = [[[[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]]]];
  const cmPunkt = ([x, y]: Punkt): Punkt => [gerundet(x, 2), gerundet(y, 2)];
  const cm = (f: Flaeche): Flaeche => f
    .map(v => v.map((ring, i) => ringOrdnen(ringDuenner(ring, toleranz).map(cmPunkt), i > 0)).filter(ring => ring.length >= 3))
    .filter(v => v.length && v[0].length >= 3);
  const ragtHinaus = (f: Flaeche): boolean => { const [x0, y0, x1, y1] = rahmen(f); return x0 < r[0] || y0 < r[1] || x1 > r[2] || y1 > r[3]; };
  const schneiden = (f: Flaeche): Flaeche => cm(ragtHinaus(f) ? gemeinsam(f, fenster) : f);
  const linie = (l: Punkt[]): Punkt[][] => linieImRahmen(l, r).map(s => punkteOhneDoppelte(linieDuenner(s, toleranz).map(cmPunkt))).filter(s => s.length >= 2);
  return {
    ...lage,
    nachbarn: lage.nachbarn.map(n => ({ ...n, umriss: schneiden(n.umriss) })).filter(n => n.umriss.length),
    boden: lage.boden.filter(b => BODEN_BLEIBT.has(b.art)).map(b => ({ ...b, umriss: b.art === 'gebaeude' ? cm(b.umriss) : schneiden(b.umriss) })).filter(b => b.umriss.length),
    unterirdisch: lage.unterirdisch.map(cm).filter(f => f.length),
    baulinien: lage.baulinien.flatMap(b => linie(b.linie).map(l => ({ ...b, linie: l }))),
    abstandslinien: lage.abstandslinien.flatMap(a => linie(a.linie).map(l => ({ ...a, linie: l }))),
    sperrflaechen: lage.sperrflaechen.map(s => ({ ...s, umriss: schneiden(s.umriss) })).filter(s => s.umriss.length),
  };
}
