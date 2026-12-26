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

import { gemacht, geschrieben } from './_lib/lead-zusammenfassung.js';
import { eineStelle, gefundenSatz, kantonsName, ortZumLead } from './_lib/lead-ort.js';

const html = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * Betreff und Inhalt des Mails: was die Person getan, geantwortet und geschrieben hat (dieselbe Zusammenfassung wie in
 * Aurora), und der Weg in den ÖREB-Kataster ihres Kantons, sofern die Adresse eindeutig ist (26. Dezember).
 */
export function meldung(l, ort = null) {
  const a = l.angaben ?? {};
  const test = /\btest\b/i.test(l.name ?? '') || String(a.quelle ?? '').toLowerCase() === 'test' || /test lead|dummy data/i.test(l.name ?? '');
  const zeilen = [['Name', l.name], ['Telefon', l.telefon], ['E-Mail', l.email], ['Liegenschaft', l.adresse], ...geschrieben(l)].filter(([, w]) => w != null && String(w).trim());
  const s = eineStelle(ort), gefunden = gefundenSatz(ort) ?? '';
  const oereb = s ? [[`GIS ${kantonsName(s.kanton) ?? 'des Kantons'}`, s.gis], ['Auszug (PDF)', s.pdf]].filter(([, u]) => u) : [];
  const lage = s ? [s.parzelle && `Parzelle ${s.parzelle}`, s.gemeinde].filter(Boolean).join(', ') : '';
  // Die Datenbank gibt dem Mail die Nachricht nicht mit (anfrage_meldung); nur die Seiten Bewertung, Potenzial und Investor haben ein Feld dafür.
  const ohneNachricht = l.nachricht === undefined && a.quelle !== 'check' && a.domain !== 'Facebook-Formular';
  const link = `https://www.wohntraums.life/leads${l.id ? `?lead=${l.id}` : ''}`;
  const betreff = `${test ? '[Test] ' : ''}Neuer Lead: ${l.name ?? 'ohne Namen'}${l.adresse ? `, ${l.adresse}` : ''}`.slice(0, 180);
  const satz = gemacht(l);
  const text = [satz, '', ...zeilen.map(([k, w]) => `${k}: ${w}`),
    ...(oereb.length ? ['', `ÖREB-Kataster${lage ? `, ${lage}` : ''}`, ...(gefunden ? [gefunden] : []), ...oereb.map(([t, u]) => `${t}: ${u}`)] : []), '', ...(ohneNachricht ? ['Hat die Person eine Nachricht geschrieben, steht sie in Aurora beim Lead.'] : []), `In Aurora: ${link}`].join('\n');
  const schrift = 'font:15px/1.5 system-ui,sans-serif';
  const inhalt = `<p style="${schrift}">${html(satz)}</p>`
    + `<table style="${schrift};border-collapse:collapse">${zeilen.map(([k, w]) => `<tr><td style="color:#666;padding:3px 16px 3px 0;vertical-align:top">${html(k)}</td><td style="padding:3px 0">${html(w).replace(/\n/g, '<br>')}</td></tr>`).join('')}</table>`
    + (oereb.length ? `<p style="${schrift};margin-top:18px">ÖREB-Kataster${lage ? `, ${html(lage)}` : ''}<br>${gefunden ? `<span style="color:#666">${html(gefunden)}</span><br>` : ''}${oereb.map(([t, u]) => `<a href="${html(u)}">${html(t)}</a>`).join(' &nbsp; ')}</p>` : '')
    + (ohneNachricht ? `<p style="${schrift};color:#666">Hat die Person eine Nachricht geschrieben, steht sie in Aurora beim Lead.</p>` : '')
    + `<p style="${schrift};margin-top:18px"><a href="${html(link)}">In Aurora öffnen</a></p>`;
  return { betreff, text, inhalt, test };
}

/** Die Adresssuche des Bundes, ohne das Gebäuderegister als zweite Quelle (src/lib/adresssuche.ts): fällt sie aus, fehlt im Mail nur der Link. */
const mitFrist = u => fetch(u, { signal: AbortSignal.timeout(4000) });
async function suchen(t) {
  const r = await mitFrist(`https://api3.geo.admin.ch/rest/services/ech/SearchServer?${new URLSearchParams({ type: 'locations', origins: 'address', limit: '50', lang: 'de', sr: '2056', searchText: t })}`);
  if (!r.ok) return [];
  return ((await r.json())?.results ?? []).map(x => x.attrs ?? {});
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
  // Der Lead ist hier schon als gemeldet vermerkt: was beim Bund schiefgeht, darf das Mail nie aufhalten.
  const ort = await Promise.race([ortZumLead(lead, suchen, mitFrist).catch(() => null), new Promise(ok => { setTimeout(() => ok(null), 7000); })]);
  const m = meldung(lead, ort);
  const s = await fetch('https://api.resend.com/emails', { method: 'POST', signal: AbortSignal.timeout(10000),
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.MELDUNG_VON || 'Aurora Leads <onboarding@resend.dev>', to: an, subject: m.betreff, text: m.text, html: m.inhalt, ...(lead.email ? { reply_to: lead.email } : {}) }) });
  if (!s.ok) { console.log('lead-meldung: Resend', s.status, (await s.text()).slice(0, 200)); return res.status(502).json({ fehler: `Resend ${s.status}` }); }
  return res.status(200).json({ gemeldet: true });
}
