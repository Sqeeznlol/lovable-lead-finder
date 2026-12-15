import { ausschreibungAus } from './_lib/ausschreibung.js';

// Eine Publikation aus dem Amtsblatt, für CALC (15. Dezember, Julian zu den
// Baugesuchen im Umkreis: «die Dokumente direkt da ... füg die direkt ein»).
// Über den Server, weil das Amtsblatt keinen Abruf aus dem Browser erlaubt
// (kein CORS) und sein PDF nicht eingebettet werden darf (X-Frame-Options
// SAMEORIGIN, Content-Disposition attachment; nachgesehen am 15. Dezember).
//
//   /api/amtsblatt?id=<Kennung>&host=amtsblatt.zh.ch            → die Ausschreibung als JSON
//   /api/amtsblatt?id=<Kennung>&host=amtsblatt.zh.ch&art=pdf    → das PDF, zum Anzeigen in der Seite
//
// Nur die Amtsblätter der Kantone und nur eine Kennung, wie das Amtsblatt sie
// vergibt: so taugt die Funktion nicht als offener Umweg zu anderen Servern.
export const HOSTS = new Set(['amtsblatt.zh.ch', 'amtsblattportal.ch', 'amtsblatt.be.ch', 'epublikation.ch', 'kantonsblatt.ch', 'amtsblatt.bl.ch',
  'amtsblatt.zg.ch', 'amtsblatt.ar.ch', 'foglioufficiale.ti.ch', 'amtsblatt.sz.ch', 'amtsblatt.so.ch', 'amtsblatt.sh.ch', 'amtsblatt.ow.ch',
  'amtsblatt.nw.ch', 'amtsblatt.vs.ch']);
const KENNUNG = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function handler(req, res) {
  const id = String(req.query?.id ?? ''), host = String(req.query?.host ?? 'amtsblatt.zh.ch').replace(/^www\./, ''), art = req.query?.art === 'pdf' ? 'pdf' : 'xml';
  if (!KENNUNG.test(id) || !HOSTS.has(host)) return res.status(400).json({ fehler: 'Unbekannte Publikation' });
  try {
    const r = await fetch(`https://${host}/api/v1/publications/${id}/${art}`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (bauraum-lead-finder; CALC)', Accept: art === 'pdf' ? 'application/pdf' : 'application/xml' },
      signal: AbortSignal.timeout(15000),
    });
    // Nach einem Jahr zeigt das Amtsblatt die Publikation nicht mehr (dann kommt kein PDF und kein XML).
    if (!r.ok) return res.status(r.status === 404 || r.status === 403 ? 404 : 502).json({ fehler: 'Nicht mehr im Amtsblatt' });
    res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
    if (art === 'pdf') {
      const daten = Buffer.from(await r.arrayBuffer());
      if (daten.subarray(0, 4).toString() !== '%PDF') return res.status(502).json({ fehler: 'Kein PDF' });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="${id}.pdf"`);
      return res.status(200).send(daten);
    }
    const a = ausschreibungAus(await r.text());
    return a ? res.status(200).json(a) : res.status(502).json({ fehler: 'Ausschreibung nicht lesbar' });
  } catch {
    return res.status(502).json({ fehler: 'Amtsblatt antwortet nicht' });
  }
}
