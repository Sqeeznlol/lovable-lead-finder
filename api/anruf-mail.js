// Das PDF für den Anruf als Mail an die eigenen Empfänger (31. Dezember,
// Julian: «bereite die Mail vor oder das PDF und schick sie mir als Test»).
// Das PDF entsteht im Browser der angemeldeten Person; hier geht es nur über
// Resend hinaus, wie bei api/lead-meldung.js.
//
// Der Empfänger ist immer MELDUNG_AN und kommt nie aus der Anfrage: sonst
// könnte jede Anmeldung von hier aus Mails an Fremde schicken. Wer senden
// will, muss die Leads selbst sehen dürfen: geprüft wird mit seinem eigenen
// Schlüssel an einem der Leads im PDF, also nach den Regeln der Datenbank.

const KENNUNG = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Vercel nimmt höchstens 4.5 MB je Anfrage an.
const HOECHSTENS = 4_300_000;

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ fehler: 'Nur POST' });
  const env = process.env;
  const an = String(env.MELDUNG_AN ?? '').split(',').map(s => s.trim()).filter(s => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s));
  if (!env.RESEND_API_KEY || !an.length) return res.status(503).json({ fehler: `Fehlt bei Vercel: ${[!env.RESEND_API_KEY && 'RESEND_API_KEY', !an.length && 'MELDUNG_AN'].filter(Boolean).join(', ')}` });
  const schluessel = /^Bearer ([\w.~+/=-]+)$/.exec(String(req.headers?.authorization ?? ''))?.[1];
  if (!schluessel) return res.status(401).json({ fehler: 'Bitte neu anmelden' });
  let body;
  try { body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body ?? {}; } catch { return res.status(400).json({ fehler: 'Nicht lesbar' }); }
  const id = String(body.id ?? ''), pdf = String(body.pdf ?? ''), text = String(body.text ?? '').slice(0, 60_000);
  const betreff = String(body.betreff ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, 180) || 'Leads zum Anrufen';
  const name = `${String(body.name ?? '').replace(/\.pdf$/i, '').replace(/[^\p{L}\p{N} .-]+/gu, ' ').trim().slice(0, 110) || 'Leads'}.pdf`;
  if (!KENNUNG.test(id)) return res.status(400).json({ fehler: 'Keine Kennung' });
  // «JVBERi» ist «%PDF-» in Base64: etwas anderes geht von hier nicht hinaus.
  if (!pdf.startsWith('JVBERi') || !/^[A-Za-z0-9+/]+=*$/.test(pdf)) return res.status(400).json({ fehler: 'Kein PDF' });
  if (pdf.length > HOECHSTENS) return res.status(413).json({ fehler: 'Das PDF ist zu gross, bitte weniger Leads ankreuzen' });

  const url = env.SUPABASE_URL ?? env.VITE_SUPABASE_URL, anon = env.SUPABASE_ANON_KEY ?? env.VITE_SUPABASE_PUBLISHABLE_KEY;
  // Der öffentliche Schlüssel ist keine Anmeldung.
  if (schluessel === anon) return res.status(401).json({ fehler: 'Bitte neu anmelden' });
  const r = await fetch(`${url}/rest/v1/anfrage?id=eq.${id}&select=id`, { signal: AbortSignal.timeout(10000), headers: { apikey: anon, Authorization: `Bearer ${schluessel}` } });
  if (r.status === 401) return res.status(401).json({ fehler: 'Bitte neu anmelden' });
  const da = r.ok ? await r.json() : [];
  if (!Array.isArray(da) || !da.length) return res.status(403).json({ fehler: 'Kein Zugriff auf diese Leads' });

  const s = await fetch('https://api.resend.com/emails', { method: 'POST', signal: AbortSignal.timeout(20000),
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.MELDUNG_VON || 'Aurora Leads <onboarding@resend.dev>', to: an, subject: betreff, text, attachments: [{ filename: name, content: pdf }] }) });
  if (!s.ok) { console.log('anruf-mail: Resend', s.status, (await s.text()).slice(0, 200)); return res.status(502).json({ fehler: `Der Mailversand antwortet mit ${s.status}` }); }
  return res.status(200).json({ gesendet: true });
}
