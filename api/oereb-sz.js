// Der ÖREB-Auszug des Kantons Schwyz, für Auitekt (19. Dezember, Julian zur
// Zürcherstrasse 16 in Lachen). Über den Server, weil map.geo.sz.ch den Abruf
// aus fremden Seiten nur für app.luucy.ch erlaubt (CORS, nachgesehen am
// 19. Dezember).
//
//   /api/oereb-sz?egrid=CH667853931522        → Auszug als JSON
//   /api/oereb-sz?en=2706845,1227748          → EGRID am Punkt (Landesnetz)
//
// Nur map.geo.sz.ch und nur eine EGRID oder ein Punkt im Landesnetz: so taugt
// die Funktion nicht als offener Umweg zu anderen Servern.
export const EGRID = /^CH[0-9]{12}$/;
export const PUNKT = /^2[4-8]\d{5}(\.\d{1,3})?,1[0-3]\d{5}(\.\d{1,3})?$/;
const DIENST = 'https://map.geo.sz.ch/oereb';

export function zielAdresse(query) {
  const egrid = String(query?.egrid ?? '').toUpperCase(), en = String(query?.en ?? '');
  if (EGRID.test(egrid)) return `${DIENST}/extract/json/?EGRID=${egrid}`;
  if (PUNKT.test(en)) return `${DIENST}/getegrid/json/?EN=${en}`;
  return null;
}

export default async function handler(req, res) {
  const ziel = zielAdresse(req.query);
  if (!ziel) return res.status(400).json({ fehler: 'Nur eine EGRID (CH und 12 Ziffern) oder ein Punkt E,N' });
  try {
    const r = await fetch(ziel, { headers: { 'User-Agent': 'Mozilla/5.0 (bauraum-lead-finder; Auitekt)', Accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
    if (r.status === 204 || r.status === 404) return res.status(404).json({ fehler: 'Kein Grundstück' });
    if (!r.ok) return res.status(502).json({ fehler: 'ÖREB Schwyz antwortet nicht' });
    const daten = await r.json();
    res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
    return res.status(200).json(daten);
  } catch {
    return res.status(502).json({ fehler: 'ÖREB Schwyz antwortet nicht' });
  }
}
