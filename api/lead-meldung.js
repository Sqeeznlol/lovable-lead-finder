// Mail bei jedem neuen Lead (18. Dezember, Julian: «wenn ein Lead reinkommt
// über Google oder Meta, soll direkt ein Mail ausgehen»). Die Datenbank ruft
// diese Adresse bei jedem neuen Eintrag in «anfrage» mit dessen Kennung auf
// (Migration 20261218170000_lead_meldung.sql); hier wird der Lead einmal
// gelesen und per Resend an MELDUNG_AN geschickt.
//
// Bei Vercel: RESEND_API_KEY (Geheimnis) und MELDUNG_AN (Empfänger, durch
// Komma getrennt). Ohne eigene Domain sendet Resend nur von
// onboarding@resend.dev an die Adresse des eigenen Kontos (nachgesehen in
// den Unterlagen von Resend am 18. Dezember); MELDUNG_VON setzt einen
// eigenen Absender, sobald eine Domain bei Resend bestätigt ist.

const ANTWORT = {
  eigentuemer: { allein: 'Ja, allein', gemeinsam: 'Ja, gemeinsam mit anderen', erbengemeinschaft: 'Ja, als Erbengemeinschaft', vertretung: 'Nein, vertritt den Eigentümer', nein: 'Nein' },
  absicht: { verkaufen: 'Verkaufen', bauen: 'Bauen, aus- oder umbauen', wert: 'Den Wert kennen', informieren: 'Nur informieren', ersetzen: 'Heizung ersetzen' },
  zeitraum: { 12: 'In den nächsten 12 Monaten', 36: 'In 1 bis 3 Jahren', offen: 'Noch offen' },
};
const TITEL = { eigentuemer: 'Eigentümer', absicht: 'Absicht', zeitraum: 'Zeitraum' };
const schon = /^(full_?name|name|vorname|nachname|first_?name|last_?name|e[-_ ]?mail.*|email|phone.*|telefon.*|kanal|channel)$/i;
const lesbar = s => { const t = String(s).replace(/_/g, ' ').replace(/\s+/g, ' ').trim(); return t ? t[0].toUpperCase() + t.slice(1) : t; };
const html = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Woher der Lead kommt, in einem Wort oder zwei. */
export function herkunft(a = {}) {
  if (a.domain === 'Facebook-Formular') return `Facebook-Formular${a.herkunft?.kampagne ? `, Kampagne «${a.herkunft.kampagne}»` : ''}`;
  const quelle = a.utm_source ?? (a.gclid ? 'google' : a.fbclid ? 'facebook' : null);
  return [a.domain ?? a.marke ?? 'Check-Seite', quelle && `über ${quelle}`, a.herkunft?.kampagne && `Kampagne «${a.herkunft.kampagne}»`].filter(Boolean).join(', ');
}

/** Betreff und Inhalt des Mails: wer, wie erreichbar, welche Liegenschaft, was er geantwortet hat. */
export function meldung(l) {
  const a = l.angaben ?? {};
  const test = /\btest\b/i.test(l.name ?? '') || String(a.quelle ?? '').toLowerCase() === 'test' || /test lead|dummy data/i.test(l.name ?? '');
  const zeilen = [
    ['Name', l.name], ['Telefon', l.telefon], ['E-Mail', l.email], ['Liegenschaft', l.adresse], ['Herkunft', herkunft(a)],
    ...['eigentuemer', 'absicht', 'zeitraum'].filter(k => a[k] != null).map(k => [TITEL[k], ANTWORT[k][String(a[k])] ?? String(a[k])]),
    ...(a.domain === 'Facebook-Formular' && a.formular ? Object.entries(a.formular).filter(([k, v]) => !schon.test(k.trim()) && v != null && String(v).trim()).map(([k, v]) => [lesbar(k), lesbar(v)]) : []),
    ...(a.kanal ? [['Möchte kontaktiert werden per', a.kanal]] : []),
    ['Eingegangen', new Date(l.erstellt_am ?? Date.now()).toLocaleString('de-CH', { timeZone: 'Europe/Zurich', dateStyle: 'short', timeStyle: 'short' })],
  ].filter(([, w]) => w != null && String(w).trim());
  const betreff = `${test ? '[Test] ' : ''}Neuer Lead: ${l.name ?? 'ohne Namen'}${l.adresse ? `, ${l.adresse}` : ''}`.slice(0, 180);
  const text = `${zeilen.map(([k, w]) => `${k}: ${w}`).join('\n')}\n\nIn Aurora: https://www.wohntraums.life/leads`;
  const inhalt = `<table style="font:15px/1.5 system-ui,sans-serif;border-collapse:collapse">${zeilen.map(([k, w]) => `<tr><td style="color:#666;padding:3px 16px 3px 0;vertical-align:top">${html(k)}</td><td style="padding:3px 0">${html(w)}</td></tr>`).join('')}</table>`
    + `<p style="font:15px system-ui,sans-serif;margin-top:18px"><a href="https://www.wohntraums.life/leads">In Aurora öffnen</a></p>`;
  return { betreff, text, inhalt, test };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ fehler: 'Nur POST' });
  const env = process.env;
  const an = String(env.MELDUNG_AN ?? '').split(',').map(s => s.trim()).filter(s => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s));
  if (!env.RESEND_API_KEY || !an.length) return res.status(503).json({ fehler: `Fehlt bei Vercel: ${[!env.RESEND_API_KEY && 'RESEND_API_KEY', !an.length && 'MELDUNG_AN'].filter(Boolean).join(', ')}` });
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body ?? {};
  const id = String(body.id ?? '');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return res.status(400).json({ fehler: 'Keine Kennung' });
  const url = env.SUPABASE_URL ?? env.VITE_SUPABASE_URL, anon = env.SUPABASE_ANON_KEY ?? env.VITE_SUPABASE_PUBLISHABLE_KEY;
  const r = await fetch(`${url}/rest/v1/rpc/anfrage_meldung`, { method: 'POST', signal: AbortSignal.timeout(10000),
    headers: { apikey: anon, Authorization: `Bearer ${anon}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_id: id }) });
  const lead = r.ok ? ((await r.json()) ?? [])[0] : null;
  // Schon gemeldet, zu alt oder unbekannt: nichts zu tun.
  if (!lead) return res.status(200).json({ gemeldet: false });
  const m = meldung(lead);
  const s = await fetch('https://api.resend.com/emails', { method: 'POST', signal: AbortSignal.timeout(10000),
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.MELDUNG_VON || 'Aurora Leads <onboarding@resend.dev>', to: an, subject: m.betreff, text: m.text, html: m.inhalt, ...(lead.email ? { reply_to: lead.email } : {}) }) });
  if (!s.ok) { console.log('lead-meldung: Resend', s.status, (await s.text()).slice(0, 200)); return res.status(502).json({ fehler: `Resend ${s.status}` }); }
  return res.status(200).json({ gemeldet: true });
}
