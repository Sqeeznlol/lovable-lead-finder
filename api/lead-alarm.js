import { alarmText, empfaenger } from './_lib/lead-alarm.js';

// Sofort-Meldung bei neuem Lead (Julian, 17. Dezember 2026: «Ja» zum Alarm
// per SMS). Die Check-Seite ruft diese Funktion nach dem Speichern auf. Sie
// vertraut dem Aufrufer nicht: was gemeldet wird, holt sie selbst aus der
// Datenbank (lead_alarm_holen, Migration im Zweig main), und dort wird jeder
// Lead höchstens einmal herausgegeben. Wer die Adresse kennt, kann also
// keine SMS mit eigenem Text und keine doppelten auslösen.
// Fehlt eine Einstellung bei Vercel, tut sie nichts und nennt nur, was fehlt.
const NOETIG = ['LEAD_ALARM_SCHLUESSEL', 'LEAD_ALARM_AN', 'TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_ABSENDER'];

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.status(405).json({ fehler: 'nur POST' }); return; }
  const env = process.env;
  const url = env.VITE_SUPABASE_URL || 'https://wwoeaysppiusdjntogxi.supabase.co';
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY;
  const fehlt = [...NOETIG.filter(n => !env[n]), ...(key ? [] : ['VITE_SUPABASE_PUBLISHABLE_KEY'])];
  if (fehlt.length) { res.status(200).json({ gesendet: 0, fehlt }); return; }
  const an = empfaenger(env.LEAD_ALARM_AN);
  if (!an.length) { res.status(200).json({ gesendet: 0, fehlt: ['LEAD_ALARM_AN im Format +417…'] }); return; }
  try {
    const r = await fetch(`${url}/rest/v1/rpc/lead_alarm_holen`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_schluessel: env.LEAD_ALARM_SCHLUESSEL }),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) { res.status(502).json({ gesendet: 0, fehler: `Datenbank ${r.status}` }); return; }
    const leads = await r.json();
    const auth = 'Basic ' + Buffer.from(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`).toString('base64');
    let gesendet = 0, fehler = 0;
    for (const l of Array.isArray(leads) ? leads : []) {
      for (const nummer of an) {
        const t = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`, {
          method: 'POST',
          headers: { Authorization: auth, 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ To: nummer, From: env.TWILIO_ABSENDER, Body: alarmText(l) }),
          signal: AbortSignal.timeout(8000),
        }).catch(() => null);
        if (t?.ok) gesendet++; else fehler++;
      }
    }
    // Ein Fehler beim Versand steht im Protokoll von Vercel; der Lead selbst
    // ist gespeichert und erscheint wie immer in Aurora und im Tagesrapport.
    if (fehler) console.error(`lead-alarm: ${fehler} SMS nicht gesendet`);
    res.status(200).json({ gesendet, fehler });
  } catch {
    res.status(502).json({ gesendet: 0, fehler: 'Dienst antwortet nicht' });
  }
}
