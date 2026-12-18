import { verschluesseln, zustand, zustandLesen } from './_lib/meta-geheim.js';

// «Mit Facebook verbinden» (18. Dezember): holt den Seitenschlüssel für die
// Leads selbst, damit ihn niemand kopieren muss. Ablauf:
//   /api/meta-verbinden?app=<App-ID>[&config=<Konfiguration>]  → Anmeldung bei Facebook
//   Facebook schickt zurück mit ?code=…&state=…                  → Schlüssel holen, verlängern,
//     je Seite verschlüsselt in meta_zugang ablegen und die Seite für «leadgen» abonnieren.
// Braucht bei Vercel nur META_APP_SECRET. Die App-ID ist öffentlich.

const GRAPH = 'https://graph.facebook.com/v21.0';
const ADRESSE = 'https://www.wohntraums.life/api/meta-verbinden';
const RECHTE = 'leads_retrieval,pages_show_list,pages_read_engagement,pages_manage_metadata,pages_manage_ads';

const seite = (res, code, titel, text) => res.status(code).setHeader('Content-Type', 'text/html; charset=utf-8')
  .send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${titel}</title><body style="font:17px/1.5 system-ui;max-width:560px;margin:48px auto;padding:0 16px"><h1 style="font-size:24px">${titel}</h1><p>${text}</p></body>`);

async function json(url, opt) {
  const r = await fetch(url, { ...opt, signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error?.message ?? `Meta ${r.status}`);
  return j;
}

export default async function handler(req, res) {
  const env = process.env, q = req.query ?? {};
  const geheim = env.META_APP_SECRET;
  const url = env.SUPABASE_URL ?? env.VITE_SUPABASE_URL, anon = env.SUPABASE_ANON_KEY ?? env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!geheim || !url || !anon) return seite(res, 503, 'Noch nicht bereit', 'Bei Vercel fehlt META_APP_SECRET (oder die Datenbank-Adresse). Dort eintragen und neu ausliefern.');

  if (!q.code) {
    const app = String(q.app ?? '');
    if (!/^\d{5,25}$/.test(app)) return seite(res, 400, 'App-ID fehlt', 'Aufruf mit ?app=<App-ID der Meta-App «Aurora Leads»>.');
    const p = new URLSearchParams({ client_id: app, redirect_uri: ADRESSE, state: zustand(app, geheim), response_type: 'code' });
    // Apps vom Typ «Unternehmen» melden sich mit einer Konfiguration an (Facebook Login for Business), andere mit Rechten.
    if (/^\d{5,25}$/.test(String(q.config ?? ''))) p.set('config_id', String(q.config)); else p.set('scope', RECHTE);
    res.setHeader('Location', `https://www.facebook.com/v21.0/dialog/oauth?${p}`);
    return res.status(302).end();
  }

  const z = zustandLesen(q.state, geheim);
  if (!z) return seite(res, 400, 'Abgelaufen', 'Die Anmeldung ist älter als 30 Minuten oder gehört nicht hierher. Bitte neu starten.');
  try {
    const kurz = await json(`${GRAPH}/oauth/access_token?${new URLSearchParams({ client_id: z.app, client_secret: geheim, redirect_uri: ADRESSE, code: String(q.code) })}`);
    const lang = await json(`${GRAPH}/oauth/access_token?${new URLSearchParams({ grant_type: 'fb_exchange_token', client_id: z.app, client_secret: geheim, fb_exchange_token: kurz.access_token })}`);
    // Ein Seitenschlüssel aus einem verlängerten Nutzerschlüssel läuft nicht ab.
    const seiten = (await json(`${GRAPH}/me/accounts?${new URLSearchParams({ fields: 'id,name,access_token', limit: '100', access_token: lang.access_token })}`)).data ?? [];
    if (!seiten.length) return seite(res, 400, 'Keine Seite freigegeben', 'Bei der Anmeldung wurde keine Facebook-Seite ausgewählt. Bitte neu starten und HausChecker anhaken.');
    const fertig = [];
    for (const s of seiten) {
      const r = await fetch(`${url}/rest/v1/meta_zugang`, {
        method: 'POST', signal: AbortSignal.timeout(10000),
        headers: { apikey: anon, Authorization: `Bearer ${anon}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ seite_id: String(s.id), seite_name: String(s.name ?? '').slice(0, 120), geheim: verschluesseln(s.access_token, geheim) }),
      });
      if (!r.ok) throw new Error(`Datenbank ${r.status}`);
      await json(`${GRAPH}/${s.id}/subscribed_apps`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ subscribed_fields: 'leadgen', access_token: s.access_token }) });
      fertig.push(String(s.name ?? s.id).replace(/[<>&]/g, ''));
    }
    return seite(res, 200, 'Verbunden', `Facebook ist verbunden: ${fertig.join(', ')}. Neue Leads aus dem Formular kommen jetzt von selbst in Aurora unter «Leads».`);
  } catch (e) {
    return seite(res, 502, 'Nicht verbunden', `Meta oder die Datenbank meldete: ${String(e.message).replace(/[<>&]/g, '')}. Bitte neu starten.`);
  }
}
