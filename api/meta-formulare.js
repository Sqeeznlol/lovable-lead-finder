import { seitenSchluessel } from './meta-leads.js';

// Die Sofortformulare der Seite HausChecker, wie Meta sie führt: Name, Stand,
// Fragen mit Antwortmöglichkeiten (18. Dezember, Julian: «warum ist das
// Formular auf Facebook so abgespeckt? kannst du mir das Formular zeigen?»).
// Keine Leads, keine Personendaten: nur der Aufbau der Formulare, den jeder
// sieht, der die Anzeige öffnet. Gelesen mit dem Seitenschlüssel aus
// meta_zugang.

const GRAPH = 'https://graph.facebook.com/v21.0';
const SEITE = '1421103921091578';

export default async function handler(req, res) {
  const env = process.env;
  const url = env.SUPABASE_URL ?? env.VITE_SUPABASE_URL, anon = env.SUPABASE_ANON_KEY ?? env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!env.META_APP_SECRET || !url || !anon) return res.status(503).json({ fehler: 'Nicht eingerichtet' });
  const seite = /^\d{5,25}$/.test(String(req.query?.seite ?? '')) ? String(req.query.seite) : SEITE;
  const schluessel = await seitenSchluessel(seite, { url, anon, geheim: env.META_APP_SECRET, fest: env.META_PAGE_TOKEN }).catch(() => null);
  if (!schluessel) return res.status(503).json({ fehler: 'Facebook ist nicht verbunden' });
  const felder = 'id,name,status,locale,created_time,questions{key,label,type,options},privacy_policy_url,follow_up_action_url,leads_count,'
    + 'context_card{title,content,style,button_text},thank_you_page{title,body,button_text,button_type,website_url},question_page_custom_headline,is_optimized_for_quality';
  const r = await fetch(`${GRAPH}/${seite}/leadgen_forms?${new URLSearchParams({ fields: felder, limit: '50', access_token: schluessel })}`, { signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) return res.status(502).json({ fehler: j.error?.message ?? `Meta ${r.status}` });
  res.setHeader('Cache-Control', 'private, no-store');
  return res.status(200).json({
    formulare: (j.data ?? []).map(f => ({
      id: f.id, name: f.name, stand: f.status, sprache: f.locale, erstellt: f.created_time, leads: f.leads_count ?? null,
      datenschutz: f.privacy_policy_url ?? null, danach: f.follow_up_action_url ?? null,
      // Was man vor und nach den Fragen sieht (18. Dezember, Julian: «zeig mir das originale Formular»).
      einleitung: f.context_card ? { titel: f.context_card.title ?? null, text: f.context_card.content ?? [], stil: f.context_card.style ?? null, knopf: f.context_card.button_text ?? null } : null,
      ueberschrift: f.question_page_custom_headline ?? null,
      dank: f.thank_you_page ? { titel: f.thank_you_page.title ?? null, text: f.thank_you_page.body ?? null, knopf: f.thank_you_page.button_text ?? null, adresse: f.thank_you_page.website_url ?? null } : null,
      hoeheresInteresse: f.is_optimized_for_quality ?? null,
      fragen: (f.questions ?? []).map(q => ({ schluessel: q.key, frage: q.label ?? q.key, art: q.type, antworten: (q.options ?? []).map(o => o.value ?? o.key) })),
    })),
  });
}
