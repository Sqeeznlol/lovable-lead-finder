import { createHmac, timingSafeEqual } from 'node:crypto';
import { anfrageAusMeta } from './_lib/meta-lead.js';

// Empfänger für neue Leads aus dem Sofortformular von Facebook und Instagram
// (18. Dezember, Julian: «wieso sind diese Leads nicht in Aurora?»). Meta
// meldet jeden neuen Lead an diese Adresse (Webhook «leadgen» der Seite);
// die Funktion holt den Lead mit dem Seitenschlüssel und trägt ihn in
// «anfrage» ein, wie die Check-Seiten es tun: mit dem öffentlichen
// Schlüssel, der nur einfügen und nichts lesen darf.
//
// Braucht bei Vercel (nur dort, nie im Repository):
//   META_VERIFY_TOKEN  frei gewählt, dasselbe Wort wie bei Meta unter «Webhooks»
//   META_APP_SECRET    App-Geheimcode der Meta-App: damit wird geprüft, dass die Meldung von Meta kommt
//   META_PAGE_TOKEN    dauerhafter Seitenschlüssel mit leads_retrieval
// Fehlt einer, nimmt die Funktion nichts an und sagt, welcher fehlt (ohne Wert).

export const config = { api: { bodyParser: false } };
const GRAPH = 'https://graph.facebook.com/v21.0';

// Die Unterschrift gilt für den Text, wie Meta ihn schickt. Bei Vercel liest req.body ihn schon als JSON aus dem
// Strom: darum zuerst den Strom lesen und req.body nicht anfassen (nur Tests übergeben den Text als body).
async function rohText(req) {
  if (typeof req[Symbol.asyncIterator] !== 'function') return typeof req.body === 'string' ? req.body : Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
  const teile = [];
  for await (const t of req) teile.push(Buffer.isBuffer(t) ? t : Buffer.from(t));
  return Buffer.concat(teile).toString('utf8');
}

/** Ob die Meldung mit dem App-Geheimcode unterschrieben ist (Kopfzeile X-Hub-Signature-256). */
export function vonMeta(roh, kopf, geheim) {
  if (!geheim || !kopf?.startsWith('sha256=')) return false;
  const soll = Buffer.from(`sha256=${createHmac('sha256', geheim).update(roh, 'utf8').digest('hex')}`);
  const ist = Buffer.from(kopf);
  return soll.length === ist.length && timingSafeEqual(soll, ist);
}

/** Die Kennungen der neuen Leads in einer Meldung von Meta. */
export const leadIds = meldung => (meldung?.entry ?? []).flatMap(e => (e.changes ?? []).filter(c => c.field === 'leadgen').map(c => c.value?.leadgen_id)).filter(Boolean).map(String);

/** Einen Lead in «anfrage» eintragen. Steht er schon da (eindeutige Kennung meta_lead), gilt das als erledigt. */
export async function eintragen(zeile, { url, schluessel, abruf = fetch }) {
  const r = await abruf(`${url}/rest/v1/anfrage`, {
    method: 'POST',
    headers: { apikey: schluessel, Authorization: `Bearer ${schluessel}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify(zeile),
  });
  if (r.status === 201 || r.status === 204) return 'neu';
  if (r.status === 409) return 'schon da';
  throw new Error(`Datenbank ${r.status}`);
}

export default async function handler(req, res) {
  const env = process.env;
  if (req.method === 'GET') {
    // Meta prüft die Adresse einmal mit hub.challenge, bevor sie Meldungen schickt.
    const q = req.query ?? {};
    if (q['hub.mode'] === 'subscribe' && env.META_VERIFY_TOKEN && q['hub.verify_token'] === env.META_VERIFY_TOKEN) return res.status(200).send(String(q['hub.challenge'] ?? ''));
    return res.status(403).json({ fehler: env.META_VERIFY_TOKEN ? 'Falsches Prüfwort' : 'META_VERIFY_TOKEN fehlt bei Vercel' });
  }
  if (req.method !== 'POST') return res.status(405).json({ fehler: 'Nur GET und POST' });
  const fehlt = ['META_APP_SECRET', 'META_PAGE_TOKEN'].filter(k => !env[k]);
  const url = env.SUPABASE_URL ?? env.VITE_SUPABASE_URL, schluessel = env.SUPABASE_ANON_KEY ?? env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !schluessel) fehlt.push('VITE_SUPABASE_URL oder VITE_SUPABASE_PUBLISHABLE_KEY');
  if (fehlt.length) return res.status(503).json({ fehler: `Fehlt bei Vercel: ${fehlt.join(', ')}` });
  const roh = await rohText(req);
  if (!vonMeta(roh, req.headers['x-hub-signature-256'], env.META_APP_SECRET)) return res.status(401).json({ fehler: 'Nicht von Meta unterschrieben' });
  let meldung;
  try { meldung = JSON.parse(roh); } catch { return res.status(400).json({ fehler: 'Kein JSON' }); }
  const ergebnis = [];
  for (const id of leadIds(meldung)) {
    if (!/^\d+$/.test(id)) continue;
    const r = await fetch(`${GRAPH}/${id}?fields=id,created_time,field_data,ad_name,adset_name,campaign_name,form_id,platform&access_token=${encodeURIComponent(env.META_PAGE_TOKEN)}`, { signal: AbortSignal.timeout(10000) });
    if (!r.ok) { ergebnis.push(`Meta ${r.status}`); continue; }
    const zeile = anfrageAusMeta(await r.json());
    if (!zeile) { ergebnis.push('ohne Kontakt'); continue; }
    ergebnis.push(await eintragen(zeile, { url, schluessel }).catch(e => e.message));
  }
  // Mit 200 antworten, auch wenn ein Lead scheiterte: sonst schickt Meta die Meldung stundenlang neu. Fehler stehen im
  // Protokoll von Vercel, ohne Namen.
  if (ergebnis.some(x => x !== 'neu' && x !== 'schon da')) console.log('meta-leads:', ergebnis.join(', '));
  return res.status(200).json({ ergebnis });
}
