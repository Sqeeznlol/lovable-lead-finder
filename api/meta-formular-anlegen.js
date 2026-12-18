import { createHash, timingSafeEqual } from 'node:crypto';
import { seitenSchluessel } from './meta-leads.js';

// Ein Sofortformular für die Seite HausChecker anlegen (18. Dezember, Julian: «mache v3»: Adresse und Kanton der
// Liegenschaft, Deutsch, Datenschutz-Link). Nur wer den Schlüssel hat, darf: im Repository steht nur sein
// SHA-256-Prüfwert (wie beim Löschen von Leads). Die Funktion legt nur Formulare an (POST /{Seite}/leadgen_forms),
// sonst nichts; Anzeigen ändert sie nicht.

const GRAPH = 'https://graph.facebook.com/v21.0';
const SEITE = '1421103921091578';
const PRUEFWERT = 'f5b05d2b6962b344b74ffa2ece51128d3b795d7d259b1011f9e0df354237b3e1';

function berechtigt(wert) {
  const ist = Buffer.from(createHash('sha256').update(String(wert ?? '')).digest('hex'));
  const soll = Buffer.from(PRUEFWERT);
  return ist.length === soll.length && timingSafeEqual(ist, soll);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ fehler: 'Nur POST' });
  if (!berechtigt(req.headers['x-aurora-schluessel'])) return res.status(401).json({ fehler: 'Nicht berechtigt' });
  const env = process.env;
  const url = env.SUPABASE_URL ?? env.VITE_SUPABASE_URL, anon = env.SUPABASE_ANON_KEY ?? env.VITE_SUPABASE_PUBLISHABLE_KEY;
  const schluessel = await seitenSchluessel(SEITE, { url, anon, geheim: env.META_APP_SECRET, fest: env.META_PAGE_TOKEN }).catch(() => null);
  if (!schluessel) return res.status(503).json({ fehler: 'Facebook ist nicht verbunden' });
  const form = typeof req.body === 'string' ? JSON.parse(req.body) : req.body ?? {};
  if (!form.name || !Array.isArray(form.questions)) return res.status(400).json({ fehler: 'name und questions fehlen' });
  const p = new URLSearchParams({ access_token: schluessel });
  for (const [k, v] of Object.entries(form)) p.set(k, typeof v === 'string' ? v : JSON.stringify(v));
  const r = await fetch(`${GRAPH}/${SEITE}/leadgen_forms`, { method: 'POST', body: p, signal: AbortSignal.timeout(20000) });
  const j = await r.json().catch(() => ({}));
  return res.status(r.ok && !j.error ? 200 : 502).json(j.error ? { fehler: j.error.message, art: j.error.type, code: j.error.code, unter: j.error.error_subcode, nutzer: j.error.error_user_msg ?? null } : j);
}
