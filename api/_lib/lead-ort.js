// Von der Adresse eines Leads zu seiner Parzelle und zum ÖREB-Kataster des
// richtigen Kantons (26. Dezember, Julian: «den ÖREB Link zu seiner Adresse,
// was er ausgefüllt hat, im richtigen GIS, also pro Kanton den richtigen»).
//
// Wo der Kataster liegt, wird nicht geraten: der Bund führt es je Parzelle in
// der Ebene «Stand ÖREB-Kataster», mit der Adresse des amtlichen Auszugs als
// PDF (oereb_extract_pdf) und dem Einstieg ins Portal des Kantons an genau
// dieser Parzelle (oereb_extract_url). Nachgesehen am 26. Dezember 2026 mit
// je einem öffentlichen Gebäude: alle 26 Kantone tragen beides. Zu welcher
// Karte der Einstieg führt, war von hier aus für ZH, AI, AR, FR, GL, NW, OW,
// SG, SH, TI, UR, VD, AG und TG zu sehen (jedes Mal die Parzelle im Portal
// des Kantons); die übrigen lassen Abrufe aus dem Ausland nicht zu.
//
// Ein Lead von der Check-Seite bringt E-GRID und Punkt mit. Aus dem Formular
// in Facebook kommt nur, was die Person getippt hat: dann wird gesucht, und
// nur ein eindeutiger Treffer gilt.

const API = 'https://api3.geo.admin.ch/rest/services/all/MapServer/identify';
export const EGRID = /^CH[0-9A-Z]{12}$/;

const NAMEN = { AG: 'Aargau', AI: 'Appenzell Innerrhoden', AR: 'Appenzell Ausserrhoden', BE: 'Bern', BL: 'Basel-Landschaft', BS: 'Basel-Stadt', FR: 'Freiburg', GE: 'Genf', GL: 'Glarus',
  GR: 'Graubünden', JU: 'Jura', LU: 'Luzern', NE: 'Neuenburg', NW: 'Nidwalden', OW: 'Obwalden', SG: 'St. Gallen', SH: 'Schaffhausen', SO: 'Solothurn', SZ: 'Schwyz', TG: 'Thurgau',
  TI: 'Tessin', UR: 'Uri', VD: 'Waadt', VS: 'Wallis', ZG: 'Zug', ZH: 'Zürich' };
// So schreibt der Bund die Kantone der Romandie und das Tessin.
const EIGEN = { FR: 'Fribourg', GE: 'Genève', JU: 'Jura', NE: 'Neuchâtel', TI: 'Ticino', VD: 'Vaud', VS: 'Valais' };
const glatt = t => String(t ?? '').toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const wort = t => glatt(t).replace(/[^a-z]/g, '');
/** Zum Vergleichen: «Staefa» und «Stäfa», «Zuercherstrasse» und «Zürcherstrasse» sind dasselbe. */
const eben = t => glatt(t).replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u');
export const kantonsName = k => NAMEN[k] ?? null;
/** «Zürich», «zuerich», «ZH», «Kanton Zug», «st._gallen» als Kürzel; null, wenn es keiner der 26 ist. */
export function kantonKuerzel(v) {
  const t = wort(v).replace(/^kanton/, '');
  if (!t) return null;
  return Object.keys(NAMEN).find(k => t === k.toLowerCase() || t === wort(NAMEN[k]) || t === wort(NAMEN[k].replace(/ü/g, 'ue')) || (EIGEN[k] && t === wort(EIGEN[k]))) ?? null;
}

/** Der Kanton, den die Person genannt hat: im Formular oder von der Check-Seite. */
export function kantonAngabe(a = {}) {
  const f = a.formular && typeof a.formular === 'object' ? a.formular : {};
  const feld = Object.entries(f).find(([k]) => /kanton|canton/i.test(k))?.[1];
  return kantonKuerzel(a.kanton) ?? kantonKuerzel(feld);
}

const nurHttps = u => (typeof u === 'string' && /^https?:\/\/[^\s"'<>]+$/.test(u) ? u.replace(/^http:/, 'https:') : null);
/** Die Adresse des Bundes nennt den E-GRID der getroffenen Parzelle; hier gilt immer der gesuchte. */
const mitEgrid = (u, egrid) => { const s = nurHttps(u); return s && /EGRID=CH[0-9A-Z]{12}/i.test(s) ? s.replace(/(EGRID=)CH[0-9A-Z]{12}/i, `$1${egrid}`) : null; };

/** Eine Zeile der Ebene «Stand ÖREB-Kataster» als Fundstelle. */
export function fundstelle(a, egrid = null) {
  const id = EGRID.test(egrid ?? '') ? egrid : EGRID.test(a?.egris_egrid ?? '') ? a.egris_egrid : null;
  if (!a || !id) return null;
  const kanton = kantonKuerzel(a.kanton) ?? kantonKuerzel(a.ak);
  return { egrid: id, parzelle: a.egris_egrid === id && a.number != null ? String(a.number) : null, gemeinde: a.gemeindename ?? null, kanton,
    gis: mitEgrid(a.oereb_extract_url, id), pdf: mitEgrid(a.oereb_extract_pdf, id), stelle: typeof a.firmenname === 'string' ? a.firmenname.trim() : null };
}

/** Die Parzelle an einem Punkt (LV95), wie der Bund sie führt. */
export async function parzelleAn(e, n, egrid = null, holen = fetch) {
  const q = new URLSearchParams({ geometry: `${e},${n}`, geometryType: 'esriGeometryPoint', layers: 'all:ch.swisstopo-vd.stand-oerebkataster', tolerance: '0',
    mapExtent: `${e - 100},${n - 100},${e + 100},${n + 100}`, imageDisplay: '200,200,96', sr: '2056', returnGeometry: 'false', lang: 'de' });
  const r = await holen(`${API}?${q}`);
  if (!r.ok) throw new Error(`Der Bund antwortet mit ${r.status}.`);
  const treffer = ((await r.json())?.results ?? []).map(x => x.attributes ?? {});
  // Auf einem Baurecht liegen zwei Grundstücke übereinander: das gesuchte, sonst die Liegenschaft.
  const a = treffer.find(x => egrid && x.egris_egrid === egrid) ?? treffer.find(x => x.realestate_type === 'Liegenschaft') ?? treffer[0];
  return fundstelle(a, egrid);
}

// Wörter hinter der Adresse, die keinen Ort nennen.
const KEIN_ORT = new Set(['schweiz', 'suisse', 'svizzera', 'switzerland', 'kanton', 'canton', 'bei', 'nahe']);
/** «Bergstr. 12a, 8712 Stäfa» in Strasse, Nummer, Postleitzahl, Ortswörter und Kanton; null ohne Hausnummer. */
export function zerlegt(adresse) {
  const s = String(adresse ?? '').replace(/\s+/g, ' ').trim()
    // Ort zuerst getippt («8712 Stäfa, Bahnhofstrasse 12»): nach hinten stellen.
    .replace(/^(\d{4}\s+[^,;\d]+)[,;]\s*(.+)$/, '$2, $1')
    .replace(/([a-zäöü])str\b\.?/gi, '$1strasse').replace(/\bstr\.\s/gi, 'strasse ').replace(/\b(nr|nummer|no)\.?\s*(?=\d)/gi, '').replace(/\s+/g, ' ').trim();
  const m = /^(.*?[A-Za-zÄÖÜäöüÀ-ÿ.)])[\s,]*(\d{1,3})\s?([a-zA-Z](?![A-Za-zÀ-ÿ]))?(?=$|[\s,.;/–-])(.*)$/.exec(s);
  if (!m) return null;
  const bereich = /^\s?[-/–+]\s?(\d{1,3}[a-zA-Z]?)\b/.exec(m[4]);
  const roh = bereich ? m[4].slice(bereich[0].length) : m[4];
  // «Stäfa, Kanton Zürich»: Zürich ist hier der Kanton, nicht der Ort.
  const kt = /\b(?:kanton|canton)\s+(?:de |du )?((?:st\.?\s?|basel[\s-]|appenzell\s)?[A-Za-zÀ-ÿ]+)/i.exec(roh);
  const imSatz = kt && kantonKuerzel(kt[1]);
  const rest = imSatz ? roh.replace(kt[0], ' ') : roh;
  const kanton = imSatz ?? Object.keys(NAMEN).find(k => new RegExp(`(^|[^A-Za-z])${k}($|[^A-Za-z])`).test(rest)) ?? null;
  return { suche: `${m[1]} ${m[2]}${m[3] ?? ''} ${rest}`.replace(/[,;]/g, ' ').replace(/\s+/g, ' ').trim(), strasse: eben(m[1]).replace(/[^a-z0-9]/g, ''), nummer: `${m[2]}${(m[3] ?? '').toLowerCase()}`,
    bereich: bereich ? `${m[2]}${m[3] ?? ''}-${bereich[1]}` : null, plz: /\b([1-9]\d{3})\b/.exec(rest)?.[1] ?? null, kanton,
    ort: eben(rest).split(/[^a-z]+/).filter(w => w.length >= 3 && !KEIN_ORT.has(w)) };
}

/** Die Treffer der Adresssuche an derselben Strasse mit derselben Nummer, gleich in welchem Ort, jede Adresse einmal. */
function gleicheStrasse(treffer, z) {
  const aus = new Map();
  for (const a of treffer) {
    const m = String(a.label ?? '').replace(/<[^>]+>/g, '').trim().match(/^(.*?)\s+(\d+\s?[a-zA-Z]?)\s+(\d{4})\s+(.+)$/);
    const e = Number(a.y), n = Number(a.x);
    if (!m || !(e > 2e6 && n > 1e6)) continue;
    if (eben(m[1]).replace(/[^a-z0-9]/g, '') !== z.strasse || m[2].replace(/\s/g, '').toLowerCase() !== z.nummer) continue;
    const kt = a.kanton ?? kantonKuerzel(/\sch\s([a-z]{2})$/.exec(String(a.detail ?? ''))?.[1]);
    // Ort und Gemeinde stehen hinter der Postleitzahl; davor steht die Strasse, und die «Avenue de Morges» liegt in Lausanne.
    const gemeinde = String(a.detail ?? '').replace(new RegExp(`^.*?\\s${m[3]}\\s`), ' ');
    const adresse = `${m[1]} ${m[2]}, ${m[3]} ${m[4]}`;
    if (!aus.has(adresse.toLowerCase())) aus.set(adresse.toLowerCase(), { adresse, plz: m[3], kanton: kt ?? null, orte: eben(`${m[4]} ${gemeinde}`).split(/[^a-z]+/), e, n });
  }
  return [...aus.values()];
}

/**
 * Welche Treffer zu dem passen, was die Person genannt hat: Postleitzahl, Ort und Kanton. Passt keiner ganz, kommen die,
 * bei denen genau eine Angabe widerspricht, mit dem Widerspruch als Hinweis («Dorfstrasse 5, 8703 Stäfa»: 8703 ist
 * Erlenbach). Welche Angabe falsch ist, weiss nur die Person.
 */
export function passende(treffer, z, kanton) {
  const alle = gleicheStrasse(treffer, z).map(x => ({ ...x, falsch: [z.plz && x.plz !== z.plz && `die Postleitzahl ${z.plz}`, z.ort.length && !z.ort.some(w => x.orte.includes(w)) && 'der genannte Ort',
    kanton && x.kanton && x.kanton !== kanton && `der genannte Kanton ${NAMEN[kanton]}`].filter(Boolean) }));
  const ganz = alle.filter(x => !x.falsch.length);
  // «Hausen am Albis» teilt ein Wort mit «Affoltern am Albis»: wo jedes Wort passt, zählt nur das.
  const jedes = ganz.filter(x => z.ort.every(w => x.orte.includes(w)));
  if (ganz.length) return jedes.length ? jedes : ganz;
  // Postleitzahl oder Ort muss stimmen; dieselbe Strasse in einer anderen Gemeinde des Kantons ist kein Hinweis wert.
  return alle.filter(x => x.falsch.length === 1 && ((z.plz && x.plz === z.plz) || z.ort.some(w => x.orte.includes(w))));
}

/** Woher die Parzelle stammt, wenn sie nur aus der getippten Adresse gelesen ist; null bei einem Lead der Check-Seite. */
export function gefundenSatz(ort) {
  const s = ort?.stellen?.[0];
  if (!s || (ort.stand !== 'gefunden' && ort.stand !== 'unsicher')) return null;
  return `Gefunden zur Adresse ${s.adresse}.${ort.hinweis ? ` ${ort.hinweis} Bitte klären.` : ''}`;
}

/**
 * Wo die Liegenschaft des Leads liegt. `stand`:
 *   'lead'     E-GRID und Punkt kommen von der Check-Seite
 *   'gefunden' genau eine Adresse, und alles Genannte passt
 *   'unsicher' eine Adresse, aber etwas fehlt oder widerspricht (`hinweis`): gezeigt, nie als Tatsache übernommen
 *   'mehrere'  mehrere Adressen kommen in Frage; bis vier stehen in `stellen`, sonst muss der Ort erfragt werden
 *   'nicht'    keine passende Adresse, 'nummer' ohne Hausnummer, 'ohne' ohne Adresse
 * `suchen(text)` liefert Treffer in der Form der Adresssuche des Bundes (LV95 in y und x).
 */
export async function ortZumLead(l, suchen, holen = fetch) {
  const a = l.angaben ?? {};
  const lv = Array.isArray(a.lv95) && a.lv95.length === 2 && a.lv95.every(x => Number(x) > 1e6) ? a.lv95.map(Number) : null;
  const egrid = EGRID.test(l.egrid ?? '') ? l.egrid : null;
  if (lv) {
    const f = await parzelleAn(lv[0], lv[1], egrid, holen);
    if (f) return { stand: 'lead', kanton: f.kanton ?? kantonAngabe(a), anzahl: 1, hinweis: null, stellen: [{ ...f, adresse: l.adresse ?? null, e: lv[0], n: lv[1] }] };
  }
  const z = zerlegt(l.adresse), kanton = kantonAngabe(a) ?? z?.kanton ?? null;
  const leer = stand => ({ stand, kanton, anzahl: 0, hinweis: null, stellen: [] });
  if (!String(l.adresse ?? '').trim()) return leer('ohne');
  if (!z) return leer('nummer');
  // Ohne Ort fasst die Suche nicht alle gleichnamigen Strassen der Schweiz: mit dem Kürzel sucht sie auch im genannten
  // Kanton, sonst gälte der einzige Treffer unter den ersten fünfzig als eindeutig. Nennt die Person Ort und Postleitzahl,
  // sucht die Strasse mit dem Ort allein weiter, falls die Postleitzahl nicht stimmt.
  const ohneOrt = !z.plz && !z.ort.length;
  const suchtexte = [z.suche, ...(kanton && ohneOrt ? [`${z.suche} ${kanton}`] : []), ...(z.plz && z.ort.length ? [z.suche.replace(z.plz, ' ').replace(/\s+/g, ' ')] : [])];
  const p = passende((await Promise.all(suchtexte.map(suchen))).flat(), z, kanton);
  if (!p.length) return leer('nicht');
  if (p.length > 4) return { ...leer('mehrere'), anzahl: p.length };
  const stellen = (await Promise.all(p.map(async x => { const f = await parzelleAn(x.e, x.n, null, holen); return f && { ...f, adresse: x.adresse, e: x.e, n: x.n }; }))).filter(Boolean);
  if (!stellen.length) return leer('nicht');
  // Zwei Eingänge derselben Parzelle sind eine Liegenschaft.
  if (new Set(stellen.map(s => s.egrid)).size > 1) return { ...leer('mehrere'), anzahl: p.length, stellen };
  const gross = t => `${t[0].toUpperCase()}${t.slice(1)}`;
  const hinweis = [p[0].falsch.length && `${gross(p[0].falsch[0])} passt nicht dazu.`, ohneOrt && 'Der Ort wurde nicht genannt.', z.bereich && `Gesucht ist nur Nummer ${z.nummer} von ${z.bereich}.`].filter(Boolean).join(' ') || null;
  return { stand: hinweis ? 'unsicher' : 'gefunden', kanton: stellen[0].kanton ?? kanton, anzahl: 1, hinweis, stellen: [stellen[0]] };
}

/** Die Fundstelle, zu der ein Link gezeigt werden darf: eine einzige, mit ihrem Hinweis. */
export const eineStelle = ort => (['lead', 'gefunden', 'unsicher'].includes(ort?.stand) ? ort.stellen[0] : null);
