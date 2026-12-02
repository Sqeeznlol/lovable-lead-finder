/**
 * Den ÖREB-Auszug direkt beim Kanton holen, ohne PDF (2. Dezember, Julian:
 * «ÖREB kannst du direkt laden»).
 *
 * Jeder Kanton führt den Kataster selbst und bietet denselben Dienst an
 * (Weisung ÖREB-Webservice des Bundes): …/extract/json/?EGRID=…. Wo er
 * liegt, wird nicht geraten: der Bund führt es je Gemeinde in der Ebene
 * «Stand ÖREB-Kataster» (ch.swisstopo-vd.stand-oerebkataster), dort steht
 * die Adresse des amtlichen PDF, und der Dienst liegt daneben.
 *
 * Nachgesehen am 2. Dezember 2026 mit je einem Grundstück:
 *   Zürich   maps.zh.ch/oereb/v2              Antwort in GetExtractByIdResponse.Extract
 *   Luzern   svc.geo.lu.ch/oereb              Antwort in Extract, Typ in LocalisedText statt LegendText
 *   Thurgau  map.geo.tg.ch/services/oereb     Antwort in GetExtractByIdResponse.extract
 *   Bern     www.oereb2.apps.be.ch            wie Thurgau
 *   Zug      oereb.zg.ch/ors                  sperrt den Abruf («Ihre Anfrage wurde blockiert»)
 * Alle vier erlauben den Abruf aus dem Browser (access-control-allow-origin: *).
 * Luzern brauchte 6.5 Sekunden: darum eine lange Frist, und die Seite
 * wartet nicht darauf.
 *
 * Der Auszug nennt zu jeder Beschränkung die Rechtsvorschriften, also auch,
 * welche Bauordnung für dieses Grundstück gilt. Eigentümer nennt er nicht.
 */
import type { Oereb, OerebEintrag, OerebThema, OerebVorschrift } from '@/lib/oereb';

export const OEREB_FRIST_MS = 30000;
const STAND_EBENE = 'ch.swisstopo-vd.stand-oerebkataster';

type Ding = Record<string, unknown>;
const ding = (v: unknown): Ding | null => (v && typeof v === 'object' && !Array.isArray(v) ? v as Ding : null);
/** Texte stehen als Liste je Sprache: der deutsche, sonst der erste. */
function text(v: unknown): string | null {
  if (typeof v === 'string') return v.trim() || null;
  if (Array.isArray(v)) {
    const de = v.map(ding).find(x => x && x.Language === 'de') ?? ding(v[0]);
    return de ? text(de.Text) : null;
  }
  const d = ding(v);
  return d ? text(d.Text) : null;
}
const zahl = (v: unknown): number | null => { const n = Number(v); return v != null && v !== '' && Number.isFinite(n) && n > 0 ? n : null; };
const STAND: Record<string, string> = { inForce: 'Rechtskräftig', changeWithPreEffect: 'Änderung mit Vorwirkung', changeWithoutPreEffect: 'Änderung ohne Vorwirkung' };

/** Aus der Antwort des Bundes: wo der Dienst des Kantons liegt und wie das amtliche PDF heisst. */
export function oerebBasis(attribute: Ding | null | undefined): string | null {
  const pdf = typeof attribute?.oereb_extract_pdf === 'string' ? attribute.oereb_extract_pdf : null;
  const m = pdf ? /^(https:\/\/[^?]+?)\/extract\/pdf\/?\?/i.exec(pdf) : null;
  return m ? m[1] : null;
}

/** Die Antwort eines Kantons in die Form, die CALC schon für den hochgeladenen Auszug kennt. Null: kein Auszug darin. */
export function oerebAusDienst(antwort: unknown, basis: string | null = null, heute = new Date()): Oereb | null {
  const huelle = ding(ding(antwort)?.GetExtractByIdResponse) ?? ding(antwort);
  const auszug = ding(huelle?.Extract) ?? ding(huelle?.extract);
  const g = ding(auszug?.RealEstate);
  if (!auszug || !g) return null;
  const themen: OerebThema[] = [];
  for (const roh of Array.isArray(g.RestrictionOnLandownership) ? g.RestrictionOnLandownership : []) {
    const e = ding(roh);
    if (!e) continue;
    const thema = text(ding(e.Theme)?.Text) ?? 'Thema';
    const stand = STAND[String(ding(e.Lawstatus)?.Code ?? '')] ?? text(ding(e.Lawstatus)?.Text) ?? 'Rechtskräftig';
    const typ = text(e.LegendText) ?? text(e.LocalisedText) ?? text(e.Information) ?? '';
    // Luzern nennt zu einer Fläche auch ihren Umfang: die Fläche zählt.
    const flaeche = zahl(e.AreaShare), laenge = zahl(e.LengthShare);
    if (!typ || (flaeche == null && laenge == null)) continue;
    const k = /\(([^()]+)\)\s*$/.exec(typ)?.[1] ?? null;
    const eintrag: OerebEintrag = {
      typ, kuerzel: k && /^[A-ZÄÖÜ][A-Za-z0-9/.-]{0,9}$/.test(k) ? k : null,
      wert: flaeche ?? laenge!, einheit: flaeche != null ? 'm²' : 'm', anteil: flaeche != null ? zahl(e.PartInPercent) : null,
    };
    // Nur die Rechtsvorschriften des Grundstücks (Bauordnung, Sondernutzungsplan), nicht die Gesetze dahinter.
    const vorschriften: OerebVorschrift[] = (Array.isArray(e.LegalProvisions) ? e.LegalProvisions : []).map(ding)
      .filter((d): d is Ding => !!d && ding(d.Type)?.Code === 'LegalProvision')
      .map(d => ({ titel: (text(d.Title) ?? '').replace(/\s+/g, ' '), url: text(d.TextAtWeb), nummer: text(d.OfficialNumber) }))
      .filter(v => v.titel);
    let t = themen.find(x => x.thema === thema && x.stand === stand);
    if (!t) themen.push(t = { thema, stand, eintraege: [], vorschriften: [], grundnutzung: /Grundnutzung/i.test(String(ding(e.Theme)?.SubCode ?? '')) || undefined });
    // Derselbe Typ mit derselben Fläche steht bei manchen Themen zweimal (zwei Teilflächen desselben Plans): einmal genügt.
    if (!t.eintraege.some(x => x.typ === eintrag.typ && x.wert === eintrag.wert && x.einheit === eintrag.einheit)) t.eintraege.push(eintrag);
    for (const v of vorschriften) if (!t.vorschriften!.some(x => x.titel === v.titel && x.url === v.url)) t.vorschriften!.push(v);
  }
  const egrid = typeof g.EGRID === 'string' ? g.EGRID : null;
  const datum = typeof auszug.CreationDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(auszug.CreationDate) ? auszug.CreationDate.slice(0, 10) : heute.toISOString().slice(0, 10);
  return {
    datei: 'ÖREB-Kataster des Kantons', quelle: 'dienst',
    grundstueckNr: g.Number != null ? String(g.Number) : null, egrid,
    gemeinde: typeof g.MunicipalityName === 'string' ? g.MunicipalityName : null,
    flaeche: zahl(g.LandRegistryArea), datum, themen,
    pdf: basis && egrid ? `${basis}/extract/pdf/?EGRID=${egrid}` : null,
  };
}

/**
 * Der Auszug zur Parzelle. Null, wenn der Kanton keinen Dienst nennt, nicht
 * antwortet oder den Abruf sperrt: dann bleibt das Hochladen des PDF.
 */
export async function oerebLaden(egrid: string, e: number, n: number, signal?: AbortSignal): Promise<Oereb | null> {
  if (!/^CH[0-9A-Z]{12}$/.test(egrid)) return null;
  const frist = new AbortController();
  const uhr = setTimeout(() => frist.abort(), OEREB_FRIST_MS);
  signal?.addEventListener('abort', () => frist.abort());
  try {
    const q = new URLSearchParams({
      geometry: `${e},${n}`, geometryType: 'esriGeometryPoint', layers: `all:${STAND_EBENE}`, tolerance: '0',
      mapExtent: '0,0,1,1', imageDisplay: '1,1,96', sr: '2056', returnGeometry: 'false', lang: 'de',
    });
    const wo = await fetch(`https://api3.geo.admin.ch/rest/services/all/MapServer/identify?${q}`, { signal: frist.signal });
    if (!wo.ok) return null;
    const treffer = ((await wo.json()) as { results?: { attributes?: Ding }[] }).results ?? [];
    const basis = treffer.map(t => oerebBasis(t.attributes)).find(Boolean) ?? null;
    if (!basis) return null;
    const r = await fetch(`${basis}/extract/json/?EGRID=${egrid}`, { signal: frist.signal, headers: { Accept: 'application/json' } });
    if (!r.ok) return null;
    return oerebAusDienst(await r.json(), basis);
  } catch {
    return null;
  } finally {
    clearTimeout(uhr);
  }
}
