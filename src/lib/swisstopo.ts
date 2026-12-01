/**
 * Kostenlose Geodaten von swisstopo / geo.admin.ch.
 *
 * Beide Dienste sind ohne API-Key und ohne Kontingent nutzbar (Open Government
 * Data des Bundes) — im Gegensatz zur Google Static Maps / Street View API,
 * die pro Bild abgerechnet wird. Damit lässt sich zu jeder Adresse ein
 * aktuelles Luftbild zeigen, ohne dass Kosten entstehen.
 */

import { adressSuche } from './adresssuche';
const SEARCH_URL = 'https://api3.geo.admin.ch/rest/services/api/SearchServer';

export interface GeoCoords {
  /** WGS84 */
  lat: number;
  lon: number;
  label: string;
}

const CACHE_PREFIX = 'swisstopo.geocode.';

function readCache(key: string): GeoCoords | null | undefined {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return undefined;
    return JSON.parse(raw) as GeoCoords | null;
  } catch {
    return undefined;
  }
}

function writeCache(key: string, value: GeoCoords | null) {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(value));
  } catch {
    /* Speicher voll oder gesperrt — Cache ist nur eine Optimierung. */
  }
}

/** Adresse → Koordinaten. Ergebnis wird lokal gecacht, damit jede Adresse nur einmal abgefragt wird. */
export async function geocode(address: string, signal?: AbortSignal): Promise<GeoCoords | null> {
  const key = address.trim().toLowerCase();
  if (!key) return null;

  const cached = readCache(key);
  if (cached !== undefined) return cached;

  // Mit dem Gebäuderegister als zweiter Quelle (lib/adresssuche.ts, 18. November); lat/lon tragen beide.
  const holen = async (u: string) => {
    const res = await fetch(u, { signal });
    if (!res.ok) throw new Error(`geo.admin.ch antwortete mit ${res.status}`);
    return res.json();
  };
  const hit = (await adressSuche(address, { limit: 1, sr: '4326', holen }))[0];
  const result: GeoCoords | null =
    hit && typeof hit.lat === 'number' && typeof hit.lon === 'number'
      ? { lat: hit.lat, lon: hit.lon, label: String(hit.label || '').replace(/<[^>]*>/g, '') }
      : null;

  writeCache(key, result);
  return result;
}

/** WGS84 → WebMercator-Kachelindex. */
function tileIndex(lat: number, lon: number, zoom: number) {
  const n = 2 ** zoom;
  const x = Math.floor(((lon + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
  return { x, y };
}

/** Luftbild-Kachel (SWISSIMAGE) für Koordinaten — direkt als <img src> nutzbar. */
export function luftbildTileUrl(lat: number, lon: number, zoom = 19): string {
  const { x, y } = tileIndex(lat, lon, zoom);
  return `https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/${zoom}/${x}/${y}.jpeg`;
}

/** Interaktive swisstopo-Karte an der Adresse — für den «grösser anschauen»-Link. */
export function swisstopoMapUrl(lat: number, lon: number, zoom = 12): string {
  return `https://map.geo.admin.ch/?swisssearch=${lat},${lon}&zoom=${zoom}&bgLayer=ch.swisstopo.swissimage`;
}

/**
 * Bauzonen-Kachel (ch.are.bauzonen) für dieselbe Kachelposition wie das
 * Luftbild — als halbtransparente Ebene darüber gelegt zeigt sie, wo die
 * Zone endet.
 *
 * Das ist die schweizweite Bauzonenkarte des Bundes. Sie ist gröber als der
 * ÖREB-Kataster des Kantons und ersetzt ihn nicht: für die verbindliche
 * Auskunft führt der Link auf maps.zh.ch. Für die Frage "reicht die Bauzone
 * über die ganze Parzelle oder nur über die Hälfte" genügt sie -- und sie ist
 * frei und ohne Schlüssel abrufbar.
 */
import { wgs84NachLv95 } from './koordinaten';

export const ZONEN_ZOOM = 17;

export function bauzonenTileUrl(lat: number, lon: number, zoom = ZONEN_ZOOM): string {
  const { x, y } = tileIndex(lat, lon, zoom);
  return `https://wmts.geo.admin.ch/1.0.0/ch.are.bauzonen/default/current/3857/${zoom}/${x}/${y}.png`;
}

/**
 * ÖREB-Kataster des Kantons Zürich mit ausgewählter Parzelle.
 *
 * `locate=parz` erwartet das Paar aus Gemeindenummer (BFS) und
 * Parzellennummer: `locations=230,VE4739`. Die Gemeindenummer ist nicht
 * optional -- Parzellennummern sind nur innerhalb einer Gemeinde eindeutig,
 * "VE4739" gibt es im Kanton mehrfach. Ohne sie antwortet die Karte mit
 * "parz nicht gefunden", und ein führendes Komma hilft nicht.
 *
 * Fehlt die Gemeindenummer, gibt diese Funktion deshalb nichts zurück; der
 * Aufrufer weicht dann auf die Karte an der Adresse aus, statt einen Link
 * anzubieten, der in einer Fehlermeldung endet.
 */
export function oerebParzelleUrl(
  parzelle?: string | null,
  bfsNr?: string | number | null,
): string | null {
  const nr = String(parzelle ?? '').trim();
  const ort = String(bfsNr ?? '').trim();
  if (!nr || !ort) return null;
  return `https://maps.zh.ch/?locate=parz&locations=${encodeURIComponent(ort)},${encodeURIComponent(nr)}&topic=OerebKatasterZH`;
}

/**
 * ÖREB-Kataster des Kantons Thurgau an einer Stelle.
 *
 * Der Thurgau führt einen eigenen Kataster, und er kennt die Zürcher
 * Parzellennummern nicht: ein Link auf maps.zh.ch zeigte für ein
 * Thurgauer Grundstück irgendeine Zürcher Parzelle mit derselben
 * Nummer -- schlimmer als kein Link, weil er beim Telefonieren
 * glaubwürdig aussieht.
 *
 * Angesteuert wird über Landeskoordinaten statt über die
 * Parzellennummer; das Portal sucht keine Nummern, es zeigt Orte. Die
 * Ebenen sind die des Themas "oereb": Liegenschaften, Bauzonen,
 * Schutzzonen, Landwirtschaft.
 */
export function oerebThurgauUrl(lat: number, lon: number): string {
  const { e, n } = wgs84NachLv95(lat, lon);
  const ebenen = [
    'oereb_liegenschaften-gfi',
    'oereb_ortsplanung_weitere_bauzonen',
    'oereb_ortsplanung_schutz_bauzonen',
    'oereb_ortsplanung_landwirt',
    'oereb_ortsplanung_bauzonen',
    'oereb_ortsplanung_ueberlagernd',
    'oereb_kleinsiedlungen',
  ].join(',');
  // Die Liegenschaften liegen voll deckend zuoberst, die Zonen darunter
  // leicht durchscheinend -- sonst verdeckt die Bauzone die Grenze, um
  // die es geht. Das Fadenkreuz setzt die Marke auf das Grundstueck,
  // damit die Auskunft ohne Suchen aufgeht.
  const deckung = ['1', '0.9', '0.9', '0.9', '0.9', '0.9', '0.9'].join(',');
  return (
    'https://map.geo.tg.ch/apps/mf-geoadmin3/?lang=de&topic=oereb' +
    `&bgLayer=basemap_farbig&E=${e.toFixed(2)}&N=${n.toFixed(2)}` +
    `&zoom=8&layers=${ebenen}&layers_opacity=${deckung}&crosshair=marker`
  );
}

/**
 * Grundbuchvermessung des Kantons Thurgau.
 *
 * Der Zuercher Weg fuehrt ueber das Portal Objektwesen; im Thurgau gibt
 * es das nicht. Dort steht die Vermessung im kantonalen Kartendienst,
 * Thema "grundbuchvermessung" mit den Ebenen "grundbuch" und
 * "av_komplett". Angesteuert wird wie beim Kataster ueber
 * Landeskoordinaten.
 */
export function grundbuchThurgauUrl(lat: number, lon: number): string {
  const { e, n } = wgs84NachLv95(lat, lon);
  return (
    'https://map.geo.tg.ch/apps/mf-geoadmin3/?lang=de&topic=grundbuchvermessung' +
    `&bgLayer=basemap_farbig&E=${e.toFixed(2)}&N=${n.toFixed(2)}` +
    '&zoom=8&layers=grundbuch,av_komplett&crosshair=marker'
  );
}

/**
 * Amtliche Vermessung und Bauzonen beim Bund (map.geo.admin.ch), gültig in
 * jedem Kanton: die Parzellen aller Kantone (ch.kantone.cadastralwebmap-farbe)
 * und die Bauzonen Schweiz, mit Marke auf dem Grundstück.
 */
export function katasterBundUrl(lat: number, lon: number): string {
  const { e, n } = wgs84NachLv95(lat, lon);
  return (
    'https://map.geo.admin.ch/?lang=de&topic=ech&bgLayer=ch.swisstopo.pixelkarte-grau' +
    `&E=${e.toFixed(2)}&N=${n.toFixed(2)}&zoom=12` +
    '&layers=ch.kantone.cadastralwebmap-farbe,ch.are.bauzonen&crosshair=marker'
  );
}

/**
 * Der Kataster des richtigen Kantons.
 *
 * Bis zum 16. November führte jeder Link auf Zürich, dann auch auf den
 * Thurgau; Luzern und Zug landeten weiter im Zürcher GIS (1. Dezember,
 * Julian zu einem Lead aus Sempach: «es kommt einfach Zürich GIS, was
 * komplett falsch ist, der falsche Kataster»). Zürich und Thurgau öffnen
 * ihren eigenen Kataster, jeder andere Kanton den des Bundes; nur ohne
 * Kanton bleibt es beim Zürcher Weg, wie die alten Zürcher Objekte ihn kennen.
 */
export function katasterUrl(
  kanton: string | null | undefined,
  lat: number,
  lon: number,
  parzelle?: string | null,
  bfsNr?: string | number | null,
): string {
  const k = String(kanton ?? '').trim().toUpperCase();
  if (k === 'TG') return oerebThurgauUrl(lat, lon);
  if (k && k !== 'ZH') return katasterBundUrl(lat, lon);
  return oerebParzelleUrl(parzelle, bfsNr) ?? oerebUrl(lat, lon);
}

/** ÖREB-Kataster an einer Stelle, wenn keine Parzellennummer bekannt ist. */
export function oerebUrl(lat: number, lon: number): string {
  return `https://maps.zh.ch/?topic=OerebKatasterZH&x=${lon}&y=${lat}&scale=1120&srid=4326`;
}

/**
 * Strassenansicht bei Google.
 *
 * Als Bild einbetten liesse sich das nur über die Maps Embed API, die einen
 * Schlüssel verlangt (das Einbetten selbst ist kostenlos, der Schlüssel aber
 * zwingend). Ohne Schlüssel bleibt der Link, der die Ansicht im neuen Tab
 * öffnet. Steht VITE_GOOGLE_MAPS_KEY bereit, wird stattdessen eingebettet.
 */
export function streetViewLinkUrl(lat: number, lon: number): string {
  return `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lon}`;
}

export function streetViewEmbedUrl(lat: number, lon: number): string | null {
  const key = import.meta.env.VITE_GOOGLE_MAPS_KEY;
  if (!key) return null;
  return `https://www.google.com/maps/embed/v1/streetview?key=${key}&location=${lat},${lon}&heading=0&pitch=0&fov=90`;
}

/** Dreidimensionale Ansicht bei swisstopo -- Gelände und Gebäude, frei nutzbar. */
export function swisstopo3dUrl(lat: number, lon: number): string {
  return `https://map.geo.admin.ch/#/map?center=${lon},${lat}&z=17&3d=true&bgLayer=ch.swisstopo.swissimage`;
}

/**
 * Gemeindenummer (BFS) zu einem Gemeindenamen.
 *
 * Der Kataster des Kantons findet eine Parzelle nur zusammen mit dieser
 * Nummer: Parzellennummern sind nur innerhalb einer Gemeinde eindeutig,
 * "VE4739" gibt es im Kanton mehrfach. In den importierten Daten fehlt die
 * Nummer durchgehend -- auch die mitgelieferten Kataster-Links tragen
 * deshalb ein leeres Feld ("locations=,VE4739") und enden in "parz nicht
 * gefunden".
 *
 * Die Nummer kommt vom Gemeindeverzeichnis des Bundes über denselben
 * Suchdienst, der schon die Koordinaten liefert -- frei und ohne Schlüssel.
 * Das Ergebnis wird lokal gespeichert, damit jede Gemeinde einmal
 * abgefragt wird und nicht einmal pro Objekt.
 */
const BFS_CACHE = 'swisstopo.bfs.';

export async function gemeindeBfsNr(
  gemeinde: string,
  signal?: AbortSignal,
): Promise<string | null> {
  // "Winterthur (ZH)" und "Küsnacht ZH" sind derselbe Ort wie "Winterthur".
  const name = gemeinde.replace(/\s*\(?\bZH\b\)?\s*$/i, '').trim();
  if (!name) return null;

  try {
    const gespeichert = localStorage.getItem(BFS_CACHE + name.toLowerCase());
    if (gespeichert !== null) return gespeichert || null;
  } catch {
    /* Kein Speicher — dann eben jedes Mal abfragen. */
  }

  const url =
    `${SEARCH_URL}?searchText=${encodeURIComponent(name)}` +
    '&type=locations&origins=gg25&limit=1&sr=4326';
  const res = await fetch(url, { signal });
  if (!res.ok) return null;

  const json = await res.json();
  const treffer = json?.results?.[0];
  // Im Gemeindeverzeichnis ist die featureId die BFS-Nummer.
  const nr = treffer?.attrs?.featureId ?? treffer?.id;
  const wert = nr != null && /^\d+$/.test(String(nr)) ? String(nr) : null;

  try {
    localStorage.setItem(BFS_CACHE + name.toLowerCase(), wert ?? '');
  } catch {
    /* siehe oben */
  }
  return wert;
}
