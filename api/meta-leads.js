import { createHmac, timingSafeEqual } from 'node:crypto';
import { anfrageAusMeta } from './_lib/meta-lead.js';
import { entschluesseln, PRUEFWORT } from './_lib/meta-geheim.js';

// Empfänger für neue Leads aus dem Sofortformular von Facebook und Instagram
// (18. Dezember, Julian: «wieso sind diese Leads nicht in Aurora?»). Meta
// meldet jeden neuen Lead an diese Adresse (Webhook «leadgen» der Seite);
// die Funktion holt den Lead mit dem Seitenschlüssel und trägt ihn in
// «anfrage» ein, wie die Check-Seiten es tun: mit dem öffentlichen
// Schlüssel, der nur einfügen und nichts lesen darf.
//
// Braucht bei Vercel nur META_APP_SECRET (damit wird geprüft, dass die Meldung von Meta kommt). Den Seitenschlüssel
// holt «Mit Facebook verbinden» (api/meta-verbinden.js) und legt ihn verschlüsselt in meta_zugang ab; ein
// META_PAGE_TOKEN bei Vercel geht vor. Als Prüfwort für Metas Abfrage gilt das feste PRUEFWORT, kein Geheimnis
// (18. Dezember: niemand soll einen Wert kopieren müssen); ein META_VERIFY_TOKEN bei Vercel gilt zusätzlich.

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

/** Die Kennungen der neuen Leads in einer Meldung von Meta; mit «mitSeite» auch die Seite, zu der sie gehören. */
export const leadIds = (meldung, mitSeite = false) => (meldung?.entry ?? []).flatMap(e => (e.changes ?? []).filter(c => c.field === 'leadgen' && c.value?.leadgen_id)
  .map(c => (mitSeite ? { id: String(c.value.leadgen_id), seite: String(c.value.page_id ?? e.id ?? '') } : String(c.value.leadgen_id))));

/**
 * Der Seitenschlüssel: von Vercel (META_PAGE_TOKEN), sonst der neueste Eintrag in meta_zugang, der sich mit dem
 * App-Geheimcode entschlüsseln lässt (abgelegt von «Mit Facebook verbinden»).
 */
export async function seitenSchluessel(seite, { url, anon, geheim, fest, abruf = fetch }) {
  if (fest) return fest;
  const r = await abruf(`${url}/rest/v1/rpc/meta_zugang_neueste`, {
    method: 'POST', headers: { apikey: anon, Authorization: `Bearer ${anon}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_seite: /^\d{5,25}$/.test(seite) ? seite : null }),
  });
  if (!r.ok) return null;
  for (const z of (await r.json()) ?? []) {
    const k = entschluesseln(z.geheim, geheim);
    if (k) return k;
  }
  return null;
}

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
    const wort = q['hub.verify_token'];
    if (q['hub.mode'] === 'subscribe' && (wort === PRUEFWORT || (env.META_VERIFY_TOKEN && wort === env.META_VERIFY_TOKEN))) return res.status(200).send(String(q['hub.challenge'] ?? ''));
    return res.status(403).json({ fehler: 'Falsches Prüfwort' });
  }
  if (req.method !== 'POST') return res.status(405).json({ fehler: 'Nur GET und POST' });
  const fehlt = ['META_APP_SECRET'].filter(k => !env[k]);
  const url = env.SUPABASE_URL ?? env.VITE_SUPABASE_URL, schluessel = env.SUPABASE_ANON_KEY ?? env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !schluessel) fehlt.push('VITE_SUPABASE_URL oder VITE_SUPABASE_PUBLISHABLE_KEY');
  if (fehlt.length) return res.status(503).json({ fehler: `Fehlt bei Vercel: ${fehlt.join(', ')}` });
  const roh = await rohText(req);
  if (!vonMeta(roh, req.headers['x-hub-signature-256'], env.META_APP_SECRET)) return res.status(401).json({ fehler: 'Nicht von Meta unterschrieben' });
  let meldung;
  try { meldung = JSON.parse(roh); } catch { return res.status(400).json({ fehler: 'Kein JSON' }); }
  const ergebnis = [];
  const seitenSchluesselJe = {};
  for (const { id, seite } of leadIds(meldung, true)) {
    if (!/^\d+$/.test(id)) continue;
    seitenSchluesselJe[seite] ??= await seitenSchluessel(seite, { url, anon: schluessel, geheim: env.META_APP_SECRET, fest: env.META_PAGE_TOKEN }).catch(() => null);
    if (!seitenSchluesselJe[seite]) { ergebnis.push('ohne Seitenschlüssel'); continue; }
    const r = await fetch(`${GRAPH}/${id}?fields=id,created_time,field_data,ad_name,adset_name,campaign_name,form_id,platform&access_token=${encodeURIComponent(seitenSchluesselJe[seite])}`, { signal: AbortSignal.timeout(10000) });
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
