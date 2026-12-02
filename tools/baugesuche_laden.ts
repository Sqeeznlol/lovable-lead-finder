// Lädt die Zürcher Baugesuche der letzten Tage und ergänzt EGRID und
// Nachbarn beim Bund. Ausgabe: eine CSV-Datei für \copy in die
// Staging-Tabelle des Ablaufs "Baugesuche". Quelle und Spalten
// nachgesehen am 1. November (Auswerten -> baugesuche).
//
// Aufruf: npx tsx tools/baugesuche_laden.ts <tage> <ausgabe.csv>
// Keine Personendaten: von der Bauherrschaft nur die Rechtsform.
//
// Für ältere Gesuche (Ablauf «Baugesuche» mit «aeltere») über die Umgebung:
//   BIS=JJJJ-MM-TT   nur, was vor diesem Tag publiziert ist (was schon geladen ist, nicht noch einmal);
//   REGISTER=Datei   «strasse|nummer|plz <Tab> EGRID» aus dem Gebäuderegister zum Herunterladen
//                    (tools/baugesuche_register.py): die EGRID kommt von dort;
//   OHNE_BUND=ja     der Bund wird gar nicht gefragt.
// Der Bund nennt für seine Dienste 40 Abfragen je Minute und verlangt für Mengen den Download (Allgemeine
// Nutzungsbedingungen der BGDI, Ziffer 2.3, gelesen am 2. Dezember). Vier Jahre Gesuche wären rund 80'000 Abfragen.
import { parallel } from '../src/lib/parallel';
import { AsyncLocalStorage } from 'node:async_hooks';
import { readFileSync, writeFileSync } from 'node:fs';
import { adresseWaehlen } from '../src/lib/adresswahl';
import { adressSuche } from '../src/lib/adresssuche';
import { strasseUndNummern } from '../src/lib/projekt-gesuch';

const QUELLE = 'https://daten.statistik.zh.ch/ogd/daten/ressourcen/KTZH_00002982_00006183.csv';
const API = 'https://api3.geo.admin.ch/rest/services';
const KENNUNG = { 'User-Agent': 'Mozilla/5.0 (bauraum-lead-finder; Baugesuche)' };
const tage = Number(process.argv[2] ?? 3);
const aus = process.argv[3] ?? '/tmp/baugesuche.csv';

/** CSV mit Anführungszeichen und Zeilenumbrüchen in Feldern lesen. */
export function csvLesen(text: string, trenn = ','): string[][] {
  const zeilen: string[][] = []; let feld = ''; let zeile: string[] = []; let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"' && text[i + 1] === '"') { feld += '"'; i++; } else if (c === '"') inQ = false; else feld += c;
    } else if (c === '"') inQ = true;
    else if (c === trenn) { zeile.push(feld); feld = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      zeile.push(feld); feld = '';
      if (zeile.some(f => f !== '')) zeilen.push(zeile);
      zeile = [];
    } else feld += c;
  }
  if (feld || zeile.length) { zeile.push(feld); zeilen.push(zeile); }
  return zeilen;
}

const csvFeld = (v: string | null) => (v == null ? '' : `"${String(v).replace(/"/g, '""')}"`);

/**
 * Wie oft der Bund gefragt wurde und wie oft er abgelehnt oder nicht geantwortet hat; dazu, wie viele Adressen
 * verortet wurden und bei wie vielen nach einer Absage EGRID oder Nachbarn fehlen. Abfragen allein sagen das nicht:
 * die Adresssuche fragt zwei Quellen, und lehnt eine ab, während die andere trifft, fehlt nichts.
 */
export const bund = { gefragt: 0, abgelehnt: 0, adressen: 0, betroffen: 0 };
/** Die Adresse, für die gerade gefragt wird (sechs laufen zugleich): ob bei ihr eine Absage vorkam. */
const beiAdresse = new AsyncLocalStorage<{ absage: boolean }>();
const absage = (r: Response | null) => !r || r.status === 403 || r.status === 429 || r.status >= 500;
async function json(url: string) {
  bund.gefragt++;
  let r = await fetch(url, { headers: KENNUNG }).catch(() => null);
  // Eine Absage sieht sonst aus wie «keine Parzelle gefunden», und das Gesuch stünde still ohne EGRID da:
  // einmal nach kurzer Pause wiederholen, dann zählen. Am Schluss entscheidet die Zahl.
  if (absage(r)) { await new Promise(f => setTimeout(f, 2000)); r = await fetch(url, { headers: KENNUNG }).catch(() => null); }
  if (absage(r)) { bund.abgelehnt++; const a = beiAdresse.getStore(); if (a) a.absage = true; }
  return r?.ok ? r.json() : null;
}

const glatt = (s: string) => s.toLowerCase().trim().replace(/str\.(?=\s|$)/g, 'strasse').replace(/\s+/g, ' ');
/** Der Schlüssel einer Adresse im Register: Strasse, Hausnummer ohne Leerzeichen, Postleitzahl. */
export const registerSchluessel = (strasse: string, nummer: string, plz: string) => [glatt(strasse), glatt(nummer).replace(/ /g, ''), plz.trim()].join('|');
/**
 * Die EGRID zur Adresse aus dem Register. Nennt das Gesuch mehrere Hausnummern («49/51 und 53/55»), zählt die
 * erste, die das Register kennt: so verortete auch die Adresssuche (an der ersten Nummer).
 */
export function egridAusRegister(register: Map<string, string>, strasse: string, nummer: string, plz: string): string | null {
  if (!register.size || !strasse || !nummer) return null;
  const genau = register.get(registerSchluessel(strasse, nummer, plz));
  if (genau) return genau;
  for (const n of strasseUndNummern(`${strasse} ${nummer}`)?.nummern ?? []) {
    const e = register.get(registerSchluessel(strasse, n, plz));
    if (e) return e;
  }
  return null;
}

/** Punkt der Adresse in LV95, nur wenn die Adresssuche sie eindeutig trifft. */
export async function ortZurAdresse(adresse: string): Promise<{ e: number; n: number } | null> {
  // Mit dem Gebäuderegister als zweiter Quelle (src/lib/adresssuche.ts): am 18. November kannte die Adresssuche nur Liechtenstein.
  const t = await adressSuche(adresse, { limit: 3, sr: '2056', holen: json }).catch(() => [] as Record<string, unknown>[]);
  const w = adresseWaehlen(adresse, t.map(x => String(x.label ?? '')));
  if (!('index' in w)) return null;
  return { e: Number(t[w.index].y), n: Number(t[w.index].x) };
}

/** EGRID der Parzelle unter dem Punkt (amtliche Vermessung der Kantone). */
export async function egridAmPunkt(e: number, n: number): Promise<string | null> {
  const q = new URLSearchParams({ geometryType: 'esriGeometryPoint', geometry: `${e},${n}`, sr: '2056', tolerance: '0',
    returnGeometry: 'false', layers: 'all:ch.kantone.cadastralwebmap-farbe',
    mapExtent: `${e - 100},${n - 100},${e + 100},${n + 100}`, imageDisplay: '400,400,96', lang: 'de' });
  const g = String((await json(`${API}/all/MapServer/identify?${q}`))?.results?.[0]?.attributes?.egris_egrid ?? '');
  return /^CH[0-9A-Z]{12}$/.test(g) ? g : null;
}

async function egridZurAdresse(adresse: string): Promise<string | null> {
  const p = await ortZurAdresse(adresse);
  return p ? egridAmPunkt(p.e, p.n) : null;
}

/** EGRID und Nachbarn einer Adresse. Betroffen ist sie, wenn der Bund abgelehnt hat und danach etwas fehlt. */
export function verorteAdresse(adresse: string): Promise<{ egrid: string | null; nb: string[] }> {
  return beiAdresse.run({ absage: false }, async () => {
    let r = { egrid: null as string | null, nb: [] as string[] };
    try {
      const egrid = await egridZurAdresse(adresse);
      r = { egrid, nb: egrid ? await nachbarn(egrid) : [] };
    } catch { /* ohne EGRID bleibt die Parzellennummer */ }
    bund.adressen++;
    if (beiAdresse.getStore()!.absage && (!r.egrid || !r.nb.length)) bund.betroffen++;
    return r;
  });
}

/**
 * Rot wird der Lauf, wenn der Bund oft abgelehnt hat und deshalb bei mindestens einer Adresse etwas fehlt, oder wenn
 * es bei jeder Adresse fehlt (ein völliger Ausfall an einem Tag mit zwei Adressen sind nur vier Abfragen).
 */
export const zuVieleAbsagen = (b = bund) => b.betroffen > 0 && (b.abgelehnt > Math.max(5, b.gefragt * 0.02) || b.betroffen === b.adressen);

export async function nachbarn(egrid: string): Promise<string[]> {
  const f = new URLSearchParams({ layer: 'ch.kantone.cadastralwebmap-farbe', searchField: 'egris_egrid', searchText: egrid,
    contains: 'false', returnGeometry: 'true', geometryFormat: 'geojson', sr: '2056' });
  const g = (await json(`${API}/all/MapServer/find?${f}`))?.results?.[0]?.geometry;
  if (!g) return [];
  const ringe = g.type === 'Polygon' ? g.coordinates : g.coordinates.flat();
  const p = ringe.flat(); const xs = p.map((q: number[]) => q[0]), ys = p.map((q: number[]) => q[1]);
  const q = new URLSearchParams({ geometry: JSON.stringify({ rings: ringe }), geometryType: 'esriGeometryPolygon', sr: '2056',
    tolerance: '0', returnGeometry: 'false', layers: 'all:ch.kantone.cadastralwebmap-farbe',
    mapExtent: [Math.min(...xs) - 50, Math.min(...ys) - 50, Math.max(...xs) + 50, Math.max(...ys) + 50].join(','),
    imageDisplay: '600,600,96', lang: 'de' });
  const r = await json(`${API}/all/MapServer/identify?${q}`);
  return [...new Set<string>((r?.results ?? []).map((x: { attributes?: Record<string, unknown> }) => String(x.attributes?.egris_egrid ?? ''))
    .filter((e: string) => /^CH[0-9A-Z]{12}$/.test(e) && e !== egrid))];
}

const istHaupt = process.argv[1]?.endsWith('baugesuche_laden.ts');
if (istHaupt) {
  const roh = await (await fetch(QUELLE, { headers: KENNUNG })).text();
  const [kopf, ...daten] = csvLesen(roh);
  const i = (n: string) => { const k = kopf.indexOf(n); if (k < 0) throw new Error(`Spalte fehlt: ${n}`); return k; };
  const ab = new Date(Date.now() - tage * 864e5).toISOString().slice(0, 10);
  const bis = process.env.BIS || '9999';
  const neu = daten.filter(z => z[i('publicationDate')] >= ab && z[i('publicationDate')] < bis);
  console.log(`Quelle: ${daten.length} Gesuche, davon ${neu.length} seit ${ab}${process.env.BIS ? ` und vor ${bis}` : ''}`);
  const register = new Map<string, string>(process.env.REGISTER
    ? readFileSync(process.env.REGISTER, 'utf8').split('\n').filter(Boolean).map(z => z.split('\t') as [string, string]) : []);
  const ohneBund = process.env.OHNE_BUND === 'ja';
  const zeilen: string[] = [];
  let mitEgrid = 0, mitNachbarn = 0, fertig = 0, ausRegister = 0;
  // Sechs zugleich und je Adresse nur einmal fragen: für ein ganzes
  // Jahr (rund 6000 Gesuche, eines je Parzelle mehrfach) dauerte es
  // nacheinander über eine Stunde.
  const merk = new Map<string, Promise<{ egrid: string | null; nb: string[] }>>();
  const verorten = (adresse: string) => {
    if (!merk.has(adresse)) merk.set(adresse, verorteAdresse(adresse));
    return merk.get(adresse)!;
  };
  await parallel(neu, 6, async z => {
    const strasse = [z[i('projectLocation_address_street')], z[i('projectLocation_address_houseNumber')]].filter(Boolean).join(' ');
    const ort = [z[i('projectLocation_address_swissZipCode')], z[i('projectLocation_address_town')]].filter(Boolean).join(' ');
    const adresse = [strasse, ort].filter(Boolean).join(', ');
    const imRegister = egridAusRegister(register, z[i('projectLocation_address_street')], z[i('projectLocation_address_houseNumber')], z[i('projectLocation_address_swissZipCode')]);
    if (imRegister) ausRegister++;
    const { egrid, nb } = imRegister ? { egrid: imRegister, nb: [] as string[] }
      : strasse && !ohneBund ? await verorten(adresse) : { egrid: null, nb: [] as string[] };
    if (egrid) { mitEgrid++; if (nb.length) mitNachbarn++; }
    zeilen.push([
      z[i('id')], z[i('publicationNumber')], z[i('publicationDate')], z[i('bfs_nr')], z[i('municipality_name')],
      strasse || null, z[i('districtCadastre_relation_cadastre')] || null, egrid,
      z[i('buildingContractor_company_legalForm_de')] || null, z[i('projectDescription')] || null,
      nb.length ? `{${nb.join(',')}}` : null,
      // Zum Nachprüfen: Publikation im Amtsblatt, Fristen, Quelle.
      z[i('publicationNumber')] || null, z[i('id')] || null,
      z[i('entryDeadline')] || null, z[i('expirationDate')] || null, QUELLE,
    ].map(csvFeld).join(','));
    if (++fertig % 500 === 0) console.log(`  ${fertig} von ${neu.length}`);
  });
  writeFileSync(aus, zeilen.join('\n') + (zeilen.length ? '\n' : ''));
  console.log(`Geschrieben: ${zeilen.length}, mit EGRID ${mitEgrid}${register.size ? ` (davon aus dem Register ${ausRegister})` : ''}, mit Nachbarn ${mitNachbarn}`);
  console.log(`Abfragen an den Bund: ${bund.gefragt}, davon abgelehnt oder ohne Antwort: ${bund.abgelehnt}`);
  // Mit Absagen fehlen EGRID, ohne dass ein Fehler käme. Geladen wird trotzdem (der nächste Lauf fragt für dieselben
  // Tage noch einmal); der Ablauf wird am Schluss rot, damit es jemand sieht.
  console.log(`Adressen verortet: ${bund.adressen}, davon nach einer Absage ohne EGRID oder ohne Nachbarn: ${bund.betroffen}`);
  if (zuVieleAbsagen()) {
    const satz = `Der Bund hat ${bund.abgelehnt} von ${bund.gefragt} Abfragen abgelehnt oder nicht beantwortet: bei ${bund.betroffen} von ${bund.adressen} Adressen fehlen danach EGRID oder Nachbarn.`;
    console.log(satz);
    writeFileSync(`${aus}.absage`, satz + '\n');
  }
}
