/**
 * Woher CALC YOU LATER seine Zahlen holt (gerechnet wird in calc.ts):
 *
 *   Adresse, Parzelle, Fläche      Suchdienst und Kataster des Bundes
 *   Gebäude (Fläche, Geschosse,    Gebäude- und Wohnungsregister des
 *   Baujahr, Wohnungen)            Bundes, alle Kantone
 *   Zone                           Zonenplan des Kantons Zürich; sonst
 *                                  die eigene Liste oder von Hand
 *   Umriss, bebaubare Fläche       eigener Bestand (ZH, TG)
 *   Preise der Gemeinde            amtliche Statistik (ZH, BL)
 *   Belastete Standorte, ÖV        Bund und geodienste.ch
 *   Baugesuche im Umkreis          eigener Bestand
 *
 * Die Feldnamen des Bundes sind nachgesehen (Dufourstrasse 90, Zürich,
 * 16. November): der Kataster liefert ak, number, egris_egrid; das
 * Register egid, gdekt, ggdenr, ggdename, gstat, gbauj, garea, gastw,
 * ganzwhg; der Suchdienst im Feld detail zuletzt die Nummer der
 * Gemeinde und den Kanton («... 8008 zuerich 261 zuerich ch zh»).
 *
 * Jede Abfrage beim Bund trägt eine Frist: fällt ein Dienst aus, fehlt
 * diese Angabe, und die Rechnung sagt es -- sie wartet nicht.
 */
import { supabase } from '@/integrations/supabase/client';
import { projektAus, type Projekt } from '@/lib/bauprojekt';
import { flaecheLv95 } from '@/lib/ortsabfrage';
import { grundlageLaden, ZONEN_FRIST_MS, zoneAusBestand, zoneZh, type Grundlage } from '@/lib/machbarkeit-daten';
import { gemeindePreise, type GemeindePreise } from '@/lib/preise';
import { zusatzAbfragen } from '@/lib/parzelle-zusatz';
import { istVorhanden } from '@/lib/potential';
import type { Gebaeude, Wohnung, ZonenRegeln } from '@/lib/machbarkeit';
import { CALC_ANNAHMEN, nachbarArt, zuerichKm, type NachbarTeil } from '@/lib/calc';
import { bundParzelle, mitte } from '@/lib/bund-parzelle';
import { hausnummerLesen, nummerFehlt, suchtext } from '@/lib/adresswahl';
import { adressSuche } from '@/lib/adresssuche';

// Die erzeugten Typen kennen Tabelle und Funktion noch nicht.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => supabase as any;

const API = 'https://api3.geo.admin.ch/rest/services';
const FRIST_MS = 8000;
const EGRID = /^CH[0-9A-Z]{12}$/;

async function holen(adresse: string): Promise<unknown> {
  const frist = new AbortController();
  const uhr = setTimeout(() => frist.abort(), FRIST_MS);
  try {
    const r = await fetch(adresse, { signal: frist.signal });
    if (!r.ok) throw new Error(`Der Bund antwortet mit ${r.status}.`);
    return await r.json();
  } finally {
    clearTimeout(uhr);
  }
}

export interface Adresse {
  /** «Dufourstrasse 90 8008 Zürich», wie der Bund sie schreibt. */
  label: string;
  strasse: string; plz: string | null; ort: string | null;
  e: number; n: number;
  kanton: string | null; bfs: string | null;
}

/** Strasse, Postleitzahl und Ort aus der Schreibweise des Bundes; Kanton und Gemeindenummer aus dem Feld detail. */
export function adresseLesen(label: string, detail: string, e: number, n: number): Adresse {
  const sauber = label.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  const m = sauber.match(/^(.*?)\s+(\d{4})\s+(.+)$/);
  const kt = detail.match(/\bch ([a-z]{2})$/);
  const bfs = kt ? detail.match(/\b(\d{1,4})\b\D*\bch [a-z]{2}$/) : null;
  return {
    label: sauber, strasse: m ? m[1] : sauber, plz: m ? m[2] : null, ort: m ? m[3] : null, e, n,
    kanton: kt ? kt[1].toUpperCase() : null, bfs: bfs ? bfs[1] : null,
  };
}

/**
 * Eine Parzelle aus der Suche des Bundes als Ort zum Rechnen. Label und
 * Detail am 17. November nachgesehen: «<b>Kloten</b> 2061 (CH 4105 7008
 * 7781)» und «2061 kloten 62 ch410570087781». Der Punkt der Suche lag in
 * fünf von fünf Stichproben (Kloten, Zürich, Kilchberg) in der Parzelle.
 */
export function parzelleLesen(label: string, detail: string, e: number, n: number): Adresse | null {
  const ort = label.match(/<b>(.*?)<\/b>/)?.[1]?.trim();
  const nummer = label.replace(/<b>.*?<\/b>/, '').replace(/\(.*\)/, '').trim();
  if (!ort || !nummer) return null;
  const bfs = detail.match(/\s(\d{1,4})\s+ch\d{12}\s*$/)?.[1] ?? null;
  return { label: `Parzelle ${nummer}, ${ort}`, strasse: `Parzelle ${nummer}`, plz: null, ort, e, n, kanton: null, bfs };
}

type Treffer = { attrs?: Record<string, unknown> }[];
const suchen = async (text: string, origins: string, limit: number) =>
  ((await holen(`${API}/ech/SearchServer?type=locations&origins=${origins}&limit=${limit}&sr=2056&lang=de&searchText=${encodeURIComponent(text)}`)) as { results?: Treffer })?.results ?? [];
// Die Adresssuche des Bundes kannte am 18. November nur Liechtenstein; das Register springt ein (lib/adresssuche.ts).
// Mit sr=2056 steht der Ostwert in y, der Nordwert in x.
const adressSucheBund = async (text: string, limit: number): Promise<Adresse[]> =>
  (await adressSuche(text, { limit, sr: '2056', holen }))
    .map(x => ({ a: adresseLesen(String(x.label ?? ''), String(x.detail ?? ''), Number(x.y), Number(x.x)), kt: x.kanton }))
    .map(({ a, kt }) => (a.kanton || typeof kt !== 'string' ? a : { ...a, kanton: kt }))
    .filter(a => a.label && Number.isFinite(a.e) && Number.isFinite(a.n));
const alsParzellen = (t: Treffer) => t
  .map(x => parzelleLesen(String(x.attrs?.label ?? ''), String(x.attrs?.detail ?? ''), Number(x.attrs?.y), Number(x.attrs?.x)))
  .filter((a): a is Adresse => !!a && Number.isFinite(a.e) && Number.isFinite(a.n));

export interface AdressSuche {
  treffer: Adresse[];
  /** Die getippte Hausnummer gibt es an dieser Strasse nicht; die Treffer sind dann ihre Nachbarn. */
  fehlt: { strasse: string; nummer: string } | null;
}

/**
 * Vorschläge des Bundes zu einer Eingabe: Adresse, Parzelle («Kloten
 * 2061», «Parzelle 2061 Kloten») oder EGRID. Gibt es die Hausnummer
 * nicht, kommen die nächsten Nummern derselben Strasse -- und die Seite
 * sagt, dass die gesuchte fehlt, statt still eine andere anzubieten.
 */
export async function adressen(text: string): Promise<AdressSuche> {
  const t = suchtext(text);
  if (t.length < 4) return { treffer: [], fehlt: null };
  // Die Parzellensuche kennt «2061 Kloten» und die EGRID ohne Leerschläge, nicht das Wort «Parzelle».
  const parzelle = t.replace(/\b(parzelle|grundstück|kataster(?:nummer)?|kat\.?-?nr\.?)\b/gi, ' ').replace(/\b(CH)\s*(\d{4})\s*(\d{4})\s*(\d{4})\b/i, '$1$2$3$4').replace(/\s+/g, ' ').trim();
  const mitZahl = /\d/.test(t);
  // Eine EGRID ist nie eine Adresse: als Adresse fand «CH410570087781» Weiler im Kanton Schaffhausen.
  const egrid = /^CH\d{12}$/i.test(parzelle);
  const [a, p] = await Promise.all([
    egrid ? Promise.resolve([] as Adresse[]) : adressSucheBund(t, 6),
    mitZahl ? suchen(parzelle, 'parcel', 3).then(alsParzellen).catch(() => [] as Adresse[]) : Promise.resolve([] as Adresse[]),
  ]);
  const fehlt = nummerFehlt(t, a.map(x => x.label));
  if (fehlt) {
    // Die Nachbarn der fehlenden Nummer: «Dietlikerstrasse 5 Kloten» bringt 50 bis 59.
    const h = hausnummerLesen(t)!;
    const vorne = String(Math.floor(Number(h.nummer.match(/^\d+/)![0]) / 10) || '');
    const umgebung = await adressSucheBund(`${h.strasse} ${vorne} ${h.rest}`.replace(/\s+/g, ' ').trim(), 12);
    const noch = nummerFehlt(t, umgebung.map(x => x.label));
    const naechste = noch ? noch.naechste.map(i => umgebung[i]) : fehlt.naechste.map(i => a[i]);
    return { treffer: [...naechste, ...p], fehlt: { strasse: fehlt.strasse, nummer: fehlt.nummer } };
  }
  // Wer eine Parzelle meint, bekommt sie zuerst: «Kloten 2061» findet als
  // Adresse nur Strassen mit der Nummer 1 (am 17. November gesehen).
  const h = hausnummerLesen(t);
  const strasse = h?.strasse.toLowerCase().replace(/str\.$/, 'strasse');
  const strasseDa = !!strasse && a.some(x => x.strasse.toLowerCase().startsWith(`${strasse} `));
  // Ist es eine Parzelle, sind die Adressen daneben Zufall: «Kloten 2061» fand Hausnummer 2061 in Sfazù und Pratteln.
  if (!strasseDa && p.length) return { treffer: p, fehlt: null };
  return { treffer: [...a, ...p], fehlt: null };
}

interface BundParzelle { kanton: string | null; nummer: string | null; egrid: string | null; flaeche: number | null }

async function parzelleBund(e: number, n: number): Promise<BundParzelle | null> {
  const q = new URLSearchParams({ geometryType: 'esriGeometryPoint', geometry: `${e},${n}`, sr: '2056', tolerance: '0',
    returnGeometry: 'true', geometryFormat: 'geojson', layers: 'all:ch.kantone.cadastralwebmap-farbe',
    mapExtent: `${e - 100},${n - 100},${e + 100},${n + 100}`, imageDisplay: '400,400,96', lang: 'de' });
  const j = await holen(`${API}/all/MapServer/identify?${q}`) as { results?: { geometry?: { type: string; coordinates: unknown }; attributes?: Record<string, unknown>; properties?: Record<string, unknown> }[] };
  const p = j?.results?.[0];
  if (!p) return null;
  const a = p.attributes ?? p.properties ?? {};
  const egrid = String(a.egris_egrid ?? '');
  return {
    kanton: typeof a.ak === 'string' && /^[A-Z]{2}$/.test(a.ak) ? a.ak : null,
    nummer: a.number ? String(a.number) : null,
    egrid: EGRID.test(egrid) ? egrid : null,
    flaeche: p.geometry ? Math.round(flaecheLv95(p.geometry)) : null,
  };
}

const zahl = (v: unknown): number | null => { const x = Number(v); return v != null && v !== '' && Number.isFinite(x) && x > 0 ? x : null; };

/** Ein Eintrag des Registers als Gebäude der Rechnung; null, wenn das Gebäude nicht (mehr) steht. */
export function gebaeudeAusRegister(a: Record<string, unknown>): Gebaeude | null {
  // 1004: bestehend. Projektierte, abgebrochene und nicht realisierte zählen nicht zum Bestand.
  if (a.gstat != null && Number(a.gstat) !== 1004) return null;
  const g: Gebaeude = { grundflaeche: zahl(a.garea), geschosse: zahl(a.gastw), baujahr: zahl(a.gbauj), wohnungen: zahl(a.ganzwhg), kategorie: zahl(a.gkat) };
  const liste = wohnungenAusRegister(a);
  if (liste.length) g.wohnungsliste = liste;
  return g;
}

/**
 * Stockwerk laut Merkmalskatalog des BFS (WSTWK, nachgelesen am 20. November
 * auf housing-stat.ch): 3100 Parterre inkl. Hochparterre, 3101 bis 3199 der
 * 1. bis 99. Stock, 3401 bis 3419 das 1. bis 19. Untergeschoss.
 */
export function stockwerk(code: unknown): string | null {
  const c = Number(code);
  if (c === 3100) return 'Parterre';
  if (c >= 3101 && c <= 3199) return `${c - 3100}. Stock`;
  if (c >= 3401 && c <= 3419) return `${c - 3400}. Untergeschoss`;
  return null;
}

/**
 * Die bestehenden Wohnungen eines Gebäudes. Der Bund liefert sie als
 * gleich lange Listen je Merkmal (ewid, whgnr, wstwk, wazim, warea, wstat);
 * 3004 heisst bestehend. Tim, 20. November: «Ich brauche die Anzahl
 * Wohnungen, deren Grösse».
 */
export function wohnungenAusRegister(a: Record<string, unknown>): Wohnung[] {
  const liste = (k: string): unknown[] => (Array.isArray(a[k]) ? a[k] as unknown[] : []);
  const ewid = liste('ewid'), status = liste('wstat');
  return ewid.map((id, i) => ({ i, id }))
    .filter(({ i }) => status[i] == null || Number(status[i]) === 3004)
    .map(({ i, id }) => ({
      id: `${a.egid ?? ''}-${id}`,
      nr: liste('whgnr')[i] != null ? String(liste('whgnr')[i]) : null,
      geschoss: stockwerk(liste('wstwk')[i]),
      zimmer: zahl(liste('wazim')[i]),
      flaeche: zahl(liste('warea')[i]),
    }));
}

interface Register { gebaeude: Gebaeude[]; projekt: Projekt | null; kanton: string | null; bfs: string | null; gemeinde: string | null; plz: string | null }

/**
 * Die Gebäude einer Parzelle frisch aus dem Register: für Entwürfe, die vor
 * dem Mieterspiegel gespeichert wurden (20. November, Schöneggstrasse 18 in
 * Zürich: 458 m² aus dem Fussabdruck, laut Register 13 Studios mit 242 m²).
 */
export async function gebaeudeFrisch(egrid: string): Promise<Gebaeude[]> {
  return (await registerBund(egrid)).gebaeude;
}

async function registerBund(egrid: string): Promise<Register> {
  const q = new URLSearchParams({ layer: 'ch.bfs.gebaeude_wohnungs_register', searchField: 'egrid', searchText: egrid, contains: 'false', returnGeometry: 'false' });
  const j = await holen(`${API}/all/MapServer/find?${q}`) as { results?: { attributes?: Record<string, unknown>; featureId?: string }[] };
  const alle = (j?.results ?? []).map(r => r.attributes ?? {});
  const erster = alle[0] ?? {};
  return {
    gebaeude: alle.map(gebaeudeAusRegister).filter((g): g is Gebaeude => !!g),
    // Was hier geplant, bewilligt oder im Bau ist: dieselbe Antwort, kein zweiter Weg zum Bund.
    projekt: projektAus(j?.results ?? []),
    kanton: typeof erster.gdekt === 'string' ? erster.gdekt : null,
    bfs: erster.ggdenr != null ? String(erster.ggdenr) : null,
    gemeinde: typeof erster.ggdename === 'string' ? erster.ggdename : null,
    // Die Postleitzahl der Gebäude: über die Parzelle gesucht, hat die Adresse keine (Homegate sucht nach ihr).
    plz: (alle.map(x => String(x.dplz4 ?? '')).find(x => /^\d{4}$/.test(x))) ?? null,
  };
}

/** Alles, was zu einer Adresse gefunden wurde. */
export interface Objekt {
  adresse: Adresse;
  kanton: string | null; bfs: string | null; gemeinde: string | null;
  egrid: string | null; parzelleNr: string | null;
  /** Die Parzelle im eigenen Bestand (ZH, TG); null ausserhalb. */
  parzelleId: string | null;
  flaeche: number | null;
  /** Der Punkt für Umriss und Zone: in der Parzelle, wenn der Bestand ihn kennt. */
  punkt: [number, number];
  grundlage: Grundlage | null;
  zone: ZonenRegeln | null; bauzoneM2: number | null;
  /** Der Zonenplan des Kantons hat nicht geantwortet. */
  zonenplanAus: boolean;
  gebaeude: Gebaeude[]; bestandQuelle: 'register' | 'liste';
  /** Das Register hat geantwortet: «kein Gebäude» heisst dann «unbebaut». */
  registerDa: boolean;
  /** Geplant, bewilligt oder im Bau laut Gebäuderegister; null, wenn nichts eingetragen ist. */
  projekt: Projekt | null;
  denkmal: boolean; isos: boolean;
  eigentuemer: string | null;
  preise: GemeindePreise | null;
  /** Was nicht geholt werden konnte, in Worten. */
  luecken: string[];
}

type Zeile = Record<string, unknown>;

export async function objektLaden(a: Adresse, abstand: number): Promise<Objekt> {
  const luecken: string[] = [];
  const bund = await parzelleBund(a.e, a.n).catch(() => null);
  if (!bund) luecken.push('Der Kataster des Bundes hat nicht geantwortet: Parzelle und Fläche fehlen.');
  const egrid = bund?.egrid ?? null;

  const [register, eigen] = await Promise.all([
    egrid ? registerBund(egrid).catch(() => null) : Promise.resolve(null),
    egrid ? db().from('properties').select('*').eq('egrid', egrid).limit(1).maybeSingle().then((r: { data: Zeile | null }) => r.data ?? null, () => null) as Promise<Zeile | null> : Promise.resolve(null),
  ]);
  if (egrid && !register) luecken.push('Das Gebäuderegister des Bundes hat nicht geantwortet.');

  const kanton = bund?.kanton ?? register?.kanton ?? (eigen?.kanton as string | undefined) ?? a.kanton;
  const bfs = eigen?.bfs_nr != null ? String(eigen.bfs_nr) : register?.bfs ?? a.bfs;
  const parzelleId = (eigen?.id as string | undefined) ?? null;

  const grundlage = parzelleId ? await grundlageLaden(parzelleId, abstand).catch(() => null) : null;
  const punkt: [number, number] = grundlage?.punkt ?? [a.e, a.n];

  // Zone: amtlich für Zürich, sonst was die eigene Liste weiss, sonst von Hand.
  const liste = eigen ? zoneAusBestand(eigen as Parameters<typeof zoneAusBestand>[0]) : null;
  let zone: ZonenRegeln | null = null, zonenplanAus = false;
  if (kanton === 'ZH') {
    // Der Dienst des Kantons hängt manchmal einige Sekunden: am 16. November
    // fiel die Hochweidstrasse 9 in Kilchberg auf die eigene Liste zurück
    // (Wohnzone ohne Ziffer), obwohl der Zonenplan eine Minute später in
    // 0.8 s antwortete. Darum ein zweiter Versuch mit längerer Frist.
    for (const frist of [ZONEN_FRIST_MS, 15000]) {
      try { zone = await zoneZh(punkt[0], punkt[1], undefined, frist); zonenplanAus = false; break; } catch { zonenplanAus = true; }
    }
  }
  const [preise] = await Promise.all([gemeindePreise(bfs).catch(() => null)]);

  // Gebäude: das Register des Bundes; fällt es aus, der eigene Bestand.
  const ausBestand = grundlage?.gebaeude?.length ? grundlage.gebaeude : null;
  const ausListe = eigen && zahl(eigen.gebaeudeflaeche) && zahl(eigen.geschosse)
    ? [{ grundflaeche: zahl(eigen.gebaeudeflaeche), geschosse: zahl(eigen.geschosse), baujahr: zahl(eigen.baujahr), wohnungen: zahl(eigen.wohnungen) }] : null;
  const gebaeude = register?.gebaeude ?? ausBestand ?? ausListe ?? [];

  return {
    adresse: a.plz || !register?.plz ? a : { ...a, plz: register.plz }, kanton: kanton ?? null, bfs: bfs ?? null,
    gemeinde: (eigen?.gemeinde as string | undefined) ?? register?.gemeinde ?? a.ort,
    egrid, parzelleNr: bund?.nummer ?? (eigen?.parzelle as string | undefined) ?? null, parzelleId,
    flaeche: zahl(eigen?.area) ?? grundlage?.flaeche_umriss ?? bund?.flaeche ?? null,
    punkt, grundlage,
    zone: zone ?? liste?.regeln ?? null, bauzoneM2: zone ? null : liste?.bauzoneM2 ?? null, zonenplanAus,
    gebaeude, bestandQuelle: register || ausBestand ? 'register' : 'liste', registerDa: !!register, projekt: register?.projekt ?? null,
    denkmal: istVorhanden(eigen?.denkmalschutz as string | undefined), isos: istVorhanden(eigen?.isos as string | undefined),
    eigentuemer: (eigen?.owner_name as string | undefined) ?? null,
    preise, luecken,
  };
}

/**
 * Wie steil das Gelände ist, in Prozent: Höhen des Geländemodells des
 * Bundes (swissALTI3D) je 15 m nördlich, südlich, östlich und westlich
 * des Punktes. Nachgesehen an der Hochweidstrasse 9 in Kilchberg
 * (16. November): 508.2 bis 510.5 m, rund 8 % Steigung.
 */
export function neigungAus(h: { n: number; s: number; o: number; w: number }, abstand = 15): number {
  const gx = (h.o - h.w) / (2 * abstand), gy = (h.n - h.s) / (2 * abstand);
  return Math.round(Math.hypot(gx, gy) * 1000) / 10;
}

export async function neigungLaden(e: number, n: number): Promise<number | null> {
  const hoehe = async (x: number, y: number) => {
    const j = await holen(`${API}/height?easting=${Math.round(x)}&northing=${Math.round(y)}&sr=2056`) as { height?: string };
    const h = Number(j?.height);
    if (!Number.isFinite(h)) throw new Error('keine Höhe');
    return h;
  };
  try {
    const [hn, hs, ho, hw] = await Promise.all([hoehe(e, n + 15), hoehe(e, n - 15), hoehe(e + 15, n), hoehe(e - 15, n)]);
    return neigungAus({ n: hn, s: hs, o: ho, w: hw });
  } catch {
    return null;
  }
}

/**
 * Mit Frist: antwortet ein Dienst nicht, bleibt die Angabe leer wie bei einem Fehler. Solange Lage und Nachbarn
 * laden, lässt sich nicht speichern und nicht einreichen (2. Dezember); ohne Frist hinge das an einem Dienst, der
 * gar nichts in die Rechnung liefert (belastete Standorte, ÖV, Baugesuche im Umkreis).
 */
const oderLeer = <T>(p: PromiseLike<T>, ms = FRIST_MS): Promise<T | null> =>
  Promise.race([Promise.resolve(p).catch(() => null), new Promise<null>(fertig => setTimeout(() => fertig(null), ms))]);

/** Was das Umfeld sagt: belastete Standorte, ÖV, Baugesuche im Umkreis, Gelände und Lage. Jede Lücke bleibt leer. */
export async function umfeldLaden(o: Pick<Objekt, 'egrid' | 'punkt' | 'kanton'>, meter = 300): Promise<{ belastet: number | null; oev: string | null; baugesuche: number | null; baugesucheMeter: number; neigung: number | null; zuerichKm: number }> {
  const [zusatz, bau, neigung] = await Promise.all([
    o.egrid ? oderLeer(zusatzAbfragen(o.egrid, o.punkt[0], o.punkt[1])) : Promise.resolve(null),
    o.kanton ? oderLeer(db().rpc('baugesuche_umkreis', { p_e: o.punkt[0], p_n: o.punkt[1], p_kanton: o.kanton, p_meter: meter })
      .then((r: { data: { n365?: number } | null; error: unknown }) => (r.error ? null : r.data), () => null) as Promise<{ n365?: number } | null>) : Promise.resolve(null),
    neigungLaden(o.punkt[0], o.punkt[1]),
  ]);
  return { belastet: zusatz ? zusatz.belastet.length : null, oev: zusatz?.oev ?? null, baugesuche: bau?.n365 ?? null, baugesucheMeter: meter,
    neigung, zuerichKm: Math.round(zuerichKm(o.punkt[0], o.punkt[1]) * 10) / 10 };
}

// --------------------------------------------------- Portale von Hand

const klein = (s: string) => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue');

/**
 * Wo man die Mieten der Nachbarschaft nachsieht. Comparis und Homegate
 * verbieten das automatische Auslesen und sperren Programme aus; darum
 * öffnet die Seite nur die Suche, und ein Mensch überträgt, was er sieht.
 *
 * Die Adressen sind nachgesehen (16. November): Homegate führt
 * /rent/apartment/zip-8008/matching-list, Comparis
 * /immobilien/marktplatz/winterthur/wohnung/mieten. Wie Comparis Orte
 * aus mehreren Wörtern schreibt, ist nicht belegt -- dort sucht Google.
 */
export function portalLinks(a: Pick<Adresse, 'strasse' | 'plz' | 'ort'>, art: 'mieten' | 'kaufen' = 'mieten'): { titel: string; adresse: string }[] {
  const aus: { titel: string; adresse: string }[] = [];
  const google = (q: string) => `https://www.google.com/search?q=${encodeURIComponent(q)}`;
  // Nachgesehen: /rent/apartment/zip-8008/... und /buy/apartment/zip-8802/...
  if (a.plz) aus.push({ titel: `Homegate: Wohnungen in ${a.plz}`, adresse: `https://www.homegate.ch/${art === 'kaufen' ? 'buy' : 'rent'}/apartment/zip-${a.plz}/matching-list` });
  const slug = comparisOrt(a.ort);
  if (slug) aus.push({ titel: `Comparis: Wohnungen in ${a.ort}`, adresse: `https://www.comparis.ch/immobilien/marktplatz/${slug}/wohnung/${art}` });
  else if (a.ort) aus.push({ titel: `Comparis: Wohnungen in ${a.ort}`, adresse: google(`site:comparis.ch Wohnung ${art} ${a.plz ?? ''} ${a.ort}`.replace(/\s+/g, ' ')) });
  // Eine Parzelle ohne Adresse hat keine Inserate, nach denen sich suchen liesse.
  if (!/^Parzelle /.test(a.strasse)) aus.push({ titel: 'Inserate an dieser Adresse', adresse: google(`"${a.strasse}" ${a.plz ?? ''} ${a.ort ?? ''} ${art} (site:homegate.ch OR site:comparis.ch OR site:immoscout24.ch)`.replace(/\s+/g, ' ')) });
  return aus;
}

/**
 * Wie Comparis einen Ort in der Adresse schreibt. Belegt sind nur zwei
 * Formen (16. November): ein Wort («winterthur», «zuerich») und ein Wort
 * mit Kanton («kilchberg-zh»). Alles andere geht über die Suche bei Google.
 */
export function comparisOrt(ort: string | null | undefined): string | null {
  const m = ort?.trim().match(/^([A-Za-zÄÖÜäöü]+)(?: ([A-Z]{2}))?$/);
  return m ? [klein(m[1]), m[2]?.toLowerCase()].filter(Boolean).join('-') : null;
}

/** Der Lead der Check-Seiten, von dem aus gerechnet wird: Name und Adresse zum Vorbelegen. */
export async function leadLaden(id: string): Promise<{ id: string; name: string | null; adresse: string | null } | null> {
  const r = await db().from('anfrage').select('id, name, adresse').eq('id', id).maybeSingle();
  return r.error ? null : r.data ?? null;
}

// ------------------------------------------------- Nachbarn dazukaufen

/** Eine Nachbarparzelle mit allem, was die gemeinsame Rechnung braucht. */
export interface NachbarDaten extends NachbarTeil {
  kanton: string | null;
}

/** Ein Ort aus dem eigenen Bestand: die Zone, wo kein amtlicher Zonenplan angebunden ist. */
async function zoneAusListe(egrid: string): Promise<ZonenRegeln | null> {
  const r = await db().from('properties').select('zone, ausnuetzung, vollgeschosse_zulaessig, gemeinde').eq('egrid', egrid).limit(1).maybeSingle();
  return r.data ? zoneAusBestand(r.data)?.regeln ?? null : null;
}

async function nachbarLaden(egrid: string): Promise<NachbarDaten | null> {
  const q = new URLSearchParams({ layer: 'ch.kantone.cadastralwebmap-farbe', searchField: 'egris_egrid', searchText: egrid, contains: 'false',
    returnGeometry: 'true', geometryFormat: 'geojson', sr: '2056' });
  const j = await holen(`${API}/all/MapServer/find?${q}`).catch(() => null) as { results?: { geometry?: { type: string; coordinates: number[][][] | number[][][][] }; attributes?: Record<string, unknown>; properties?: Record<string, unknown> }[] } | null;
  const r = j?.results?.[0];
  if (!r?.geometry) return null;
  const g = r.geometry;
  const ringe = (g.type === 'Polygon' ? g.coordinates : (g.coordinates as number[][][][]).flat()) as number[][][];
  const { e, n } = mitte(ringe);
  const flaeche = Math.round(flaecheLv95(g));
  const a = r.attributes ?? r.properties ?? {};
  const kanton = typeof a.ak === 'string' && /^[A-Z]{2}$/.test(a.ak) ? a.ak : null;
  // Die Zone am Schwerpunkt der Parzelle; bei sehr verwinkelten Parzellen kann er daneben liegen.
  const [register, zone] = await Promise.all([
    registerBund(egrid).catch(() => null),
    kanton === 'ZH' ? zoneZh(e, n, undefined, 12000).catch(() => null) : oderLeer(zoneAusListe(egrid)),
  ]);
  return { egrid, nummer: a.number ? String(a.number) : null, flaeche, zone, gebaeude: register?.gebaeude ?? [], projekt: register?.projekt ?? null, kanton };
}

/**
 * Die Nachbarparzellen beim Bund: wer an die Parzelle grenzt (Kataster),
 * mit Fläche, Zone und Gebäuden. Parzellen ohne Bauzone kommen mit, sind
 * aber nicht wählbar (nachbarArt). Zuerst, was eine eigene Ziffer hat,
 * dann die Bauzonen ohne Ziffer. Höchstens zwölf.
 */
export async function nachbarnLaden(egrid: string): Promise<NachbarDaten[]> {
  // Mit Frist: solange die Nachbarn eines Projekts laden, ist das Speichern gesperrt.
  const frist = new AbortController();
  const uhr = setTimeout(() => frist.abort(), FRIST_MS);
  const b = await bundParzelle(egrid, frist.signal).finally(() => clearTimeout(uhr));
  if (!b) throw new Error('Der Kataster des Bundes hat nicht geantwortet.');
  const alle = await Promise.all(b.nachbarn.slice(0, 12).map(nachbarLaden));
  const rang = (x: NachbarDaten) => ({ ziffer: 0, dichte: 1, keine: 2 })[nachbarArt(x.flaeche, x.zone, CALC_ANNAHMEN)];
  return alle.filter((x): x is NachbarDaten => !!x).sort((x, y) => rang(x) - rang(y) || y.flaeche - x.flaeche);
}
