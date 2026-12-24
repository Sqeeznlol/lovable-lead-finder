// WFS-Abfragen an geodienste.ch für die Seite (24. Dezember: «Reiter prüfen» rot, weil
// wfs.geodienste.ch die Abfrage aus www.wohntraums.life sperrt, CORS). Über den Server wie
// api/oereb-sz.js. Nur drei feste Dienste, nur GetFeature mit festen Ebenen und eigenen
// Parametern: so taugt die Funktion nicht als offener Umweg zu anderen Servern.
//
//   /api/geodienste?dienst=kbs&TYPENAMES=...&BBOX=...
export const DIENSTE = {
  kbs: { url: 'https://wfs.geodienste.ch/kataster_belasteter_standorte_v1_5_0/deu', ebenen: ['ms:belastete_standorte_flaechen', 'ms:belastete_standorte_punkte'] },
  av: { url: 'https://geodienste.ch/db/av_0/deu', ebenen: ['ms:RESF', 'ms:LCSF'] },
  npl: { url: 'https://geodienste.ch/db/npl_nutzungsplanung_v1_2_0/deu', ebenen: ['ms:grundnutzung'] },
};
const ERLAUBT = ['TYPENAMES', 'BBOX', 'FILTER', 'COUNT', 'OUTPUTFORMAT'];

export function zielAdresse(query) {
  const d = DIENSTE[String(query?.dienst ?? '')];
  if (!d) return null;
  const typen = String(query?.TYPENAMES ?? '').split(',');
  if (!typen[0] || !typen.every(t => d.ebenen.includes(t))) return null;
  if (query.OUTPUTFORMAT && query.OUTPUTFORMAT !== 'geojson') return null;
  if (query.COUNT && !/^\d{1,4}$/.test(String(query.COUNT))) return null;
  const p = new URLSearchParams({ SERVICE: 'WFS', VERSION: '2.0.0', REQUEST: 'GetFeature' });
  for (const k of ERLAUBT) if (query[k] != null) p.set(k, String(query[k]).slice(0, 4000));
  if (!p.has('BBOX') && !p.has('FILTER')) return null;
  return `${d.url}?${p}`;
}

export default async function handler(req, res) {
  const ziel = zielAdresse(req.query);
  if (!ziel) return res.status(400).json({ fehler: 'Nur kbs, av oder npl mit ihren Ebenen und BBOX oder FILTER' });
  try {
    const r = await fetch(ziel, { headers: { 'User-Agent': 'Mozilla/5.0 (bauraum-lead-finder)' }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) return res.status(502).json({ fehler: `geodienste.ch antwortet mit ${r.status}` });
    res.setHeader('Content-Type', r.headers.get('content-type') ?? 'application/xml');
    res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
    return res.status(200).send(await r.text());
  } catch {
    return res.status(502).json({ fehler: 'geodienste.ch antwortet nicht' });
  }
}
