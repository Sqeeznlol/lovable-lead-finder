import type { vorbereitung } from '@/lib/lead-vorbereitung';
import type { LeadPaket } from '@/lib/lead-paket';
import { eineStelle } from '../../api/_lib/lead-ort.js';
import { istTest } from '@/lib/lead-auswertung';
import { KAMPAGNEN } from '@/lib/werbung';
import { supabase } from '@/integrations/supabase/client';

/**
 * Das Mail an die Person, die die Leads anruft (30. Dezember, Julian: «Bereite
 * ein Mail für David vor mit allen PDFs und allen Vorbereitungen, wo er
 * anrufen muss mit den Leads, die neu reingekommen sind»). Es entsteht ganz im
 * Browser: kein Name und keine Nummer eines Leads geht an einen fremden Dienst.
 *
 * Verschickt wird nichts: die Datei .eml öffnet im Mailprogramm als Entwurf
 * (X-Unsent), mit Text und allen PDFs, und ein Mensch drückt «Senden».
 */
type LeadDaten = Parameters<typeof vorbereitung>[0] & { id: string; bearbeitet?: boolean };

/** Wer in Frage kommt: jeder offene Lead ohne Testdaten, das Neueste zuerst; angekreuzt ist, was in den letzten sieben Tagen kam und noch keine Notiz hat. */
export function mailAuswahl<T extends LeadDaten>(leads: T[], heute = new Date()): { lead: T; neu: boolean }[] {
  const seit = heute.getTime() - 7 * 864e5;
  return leads.filter(l => !l.bearbeitet && !istTest(l))
    .sort((x, y) => y.erstellt_am.localeCompare(x.erstellt_am))
    .map(lead => ({ lead, neu: new Date(lead.erstellt_am).getTime() >= seit && !lead.bemerkung?.trim() }));
}

/** Die Reihenfolge der Anrufe: heiss, dann warm, dann der Rest; darin das Neueste zuerst. */
export function anrufFolge<T extends LeadDaten>(leads: T[]): T[] {
  const rang = (l: T) => (l.angaben?.prioritaet === 'heiss' ? 0 : l.angaben?.prioritaet === 'warm' ? 1 : 2);
  return [...leads].sort((x, y) => rang(x) - rang(y) || y.erstellt_am.localeCompare(x.erstellt_am));
}

/** «david.muster@…» wird «David»; aus «info@…» wird kein Name. */
export function vorname(email: string, personen: { name: string; email: string | null }[] = []): string | null {
  const p = personen.find(x => x.email?.trim().toLowerCase() === email.trim().toLowerCase());
  if (p) return p.name.trim().split(/\s+/)[0] || null;
  const w = /^([\p{L}]{3,})[._-][\p{L}._-]+@/u.exec(email.trim())?.[1];
  return w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : null;
}

/** Ein PDF für alle: beim Teilen auf dem Handy und als Anhang ist eine Datei einfacher als zehn. */
export const pdfName = (pakete: { lead: Pick<LeadDaten, 'name'> }[], heute = new Date()) =>
  `${`${pakete.length === 1 ? `Anruf ${pakete[0].lead.name}` : `${pakete.length} Leads zum Anrufen`} ${heute.toLocaleDateString('sv-SE', { timeZone: 'Europe/Zurich' })}`.replace(/[^\p{L}\p{N} .-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 110)}.pdf`;

export type AnrufPaket = Pick<LeadPaket, 'v' | 'ort'> & { lead: LeadDaten };

/** Was zuerst zu klären ist: ohne eindeutige Adresse die Liegenschaft, sonst die wichtigste Frage aus den Antworten. */
export function zuerst({ lead, v, ort }: AnrufPaket): string {
  if (ort?.hinweis) return `Adresse der Liegenschaft: ${ort.hinweis}`;
  // ohne `ort` hat nur der Bund nicht geantwortet: das sagt nichts über die Adresse.
  if (ort && lead.adresse && !eineStelle(ort) && !lead.egrid) return `Adresse der Liegenschaft genau erfragen, angegeben ist nur «${lead.adresse}».`;
  return v.fragen[0];
}

const wort = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');
/**
 * Wann und woher ein Lead kam (31. Dezember, Julian: «woher die Leads kommen, ... wann, wo, ... von welcher Kampagne»).
 * Fehlt die Kampagne, steht das da: eine leere Stelle sähe aus wie vergessen. Geraten wird sie nie.
 */
export function herkunft(l: Pick<LeadDaten, 'angaben' | 'erstellt_am'>): [string, string][] {
  const a = l.angaben ?? {};
  const h = (a.herkunft && typeof a.herkunft === 'object' ? a.herkunft : {}) as Record<string, unknown>;
  const formular = a.domain === 'Facebook-Formular';
  const quelle = wort(a.utm_source).toLowerCase() || (a.gclid || a.gbraid || a.wbraid ? 'google' : a.fbclid ? 'facebook' : '');
  const name = ({ google: 'Google', facebook: 'Facebook', fb: 'Facebook', ig: 'Instagram', instagram: 'Instagram' } as Record<string, string>)[quelle] ?? quelle;
  const kampagne = wort(h.kampagne) || wort(a.utm_campaign);
  // «verkaeufer» ist das Kürzel der Kampagne «Verkäufer Zürich» bei Google (CLAUDE.md, 25. November).
  const titel = kampagne === 'verkaeufer' ? 'Verkäufer Zürich' : KAMPAGNEN.find(k => k.id === kampagne)?.titel;
  const nummer = /^\d+$/.test(wort(a.meta_formular));
  let verweis = '';
  try { verweis = new URL(wort(a.referrer)).hostname.replace(/^www\./, ''); } catch { /* kein Verweis */ }
  return ([
    ['Eingegangen', new Date(l.erstellt_am).toLocaleString('de-CH', { timeZone: 'Europe/Zurich', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })],
    ['Ausgefüllt', formular ? `Formular direkt in ${name === 'Instagram' ? name : 'Facebook'}${wort(a.meta_formular) && !nummer ? ` («${wort(a.meta_formular)}»)` : ''}` : wort(a.domain) ? `auf ${wort(a.domain)}${a.thema === 'heizung' ? ', Heizungs-Check' : ''}` : 'nicht festgehalten'],
    ['Gekommen über', name ? `${name}${['google', 'facebook', 'fb', 'ig', 'instagram'].includes(quelle) ? ', Werbung' : ''}` : formular ? 'Facebook, Werbung' : verweis || 'nicht festgehalten'],
    ['Kampagne', titel ?? (kampagne || 'nicht mitgegeben')],
    ['Anzeigengruppe', wort(h.gruppe)],
    ['Anzeige', wort(h.anzeige) || wort(a.utm_content)],
    ['Suchbegriff', wort(a.utm_term)],
  ] as [string, string][]).filter(([, w]) => w);
}

export const mailBetreff = (n: number) => (n === 1 ? 'Ein neuer Lead zum Anrufen' : `${n} neue Leads zum Anrufen`);

export function mailText(pakete: AnrufPaket[], name: string | null, seite: string): string {
  const n = pakete.length;
  const teile = pakete.map((p, i) => {
    const { lead: l, v } = p;
    const lage = [l.angaben?.parzelle && `Parzelle ${l.angaben.parzelle}`, l.angaben?.gemeinde].filter(Boolean).join(' ');
    const zeilen: [string, string | null | undefined][] = [
      ['Telefon', l.telefon ?? 'keine Nummer angegeben, bitte per E-Mail'],
      ['E-Mail', l.email],
      ['Liegenschaft', l.adresse ? `${l.adresse}${lage ? ` (${lage})` : ''}` : 'nicht angegeben'],
      ['Objekt', v.objekt],
      ...herkunft(l),
      ...v.antworten.map(([t, w]): [string, string] => [t.replace(/[:?]\s*$/, ''), w]),
      ['Nachricht', l.nachricht?.trim() ? `«${l.nachricht.trim()}»` : null],
      ['Notiz', l.bemerkung?.trim()],
      // Keine Gesprächstipps, nur was an der Adresse unklar ist (31. Dezember).
      ['Unklar', v.fragen.includes(zuerst(p)) ? null : zuerst(p)],
      ['In Aurora', `${seite}/leads?lead=${l.id}`],
    ];
    return `${i + 1}. ${l.name}${l.angaben?.prioritaet === 'heiss' ? ' (dringend)' : ''}\n${zeilen.filter(([, w]) => w).map(([t, w]) => `   ${t}: ${w}`).join('\n')}`;
  });
  return [
    `Hallo${name ? ` ${name}` : ''}`,
    `${n === 1 ? 'Ein neuer Lead wartet' : `${n} neue Leads warten`} auf deinen Anruf${n === 1 ? '' : ', in dieser Reihenfolge'}. Im PDF steht alles dazu: Nummer, E-Mail, Karte und Kataster zum Antippen und alle Angaben der Person.`,
    ...teile,
    'Bitte nach jedem Anruf in Aurora kurz notieren, ob die Person verkaufen will, und den Lead auf «Erledigt» setzen.',
    'Freundliche Grüsse',
  ].join('\n\n');
}

// ------------------------------------------------------------- Die Maildatei

const b64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const umbrochen = (s: string) => s.replace(/.{76}/g, '$&\r\n');
const utf8 = (s: string) => new TextEncoder().encode(s);
/** Kopfzeilen dürfen nur ASCII tragen; Umlaute gehen in Stücken zu höchstens 75 Zeichen (RFC 2047). */
const kopf = (s: string) => {
  if (/^[\x20-\x7e]*$/.test(s)) return s;
  const stuecke: string[] = []; let teil = '';
  for (const z of s) { if (utf8(teil + z).length > 42) { stuecke.push(teil); teil = ''; } teil += z; }
  return [...stuecke, teil].map(x => `=?UTF-8?B?${b64(utf8(x))}?=`).join('\r\n ');
};
const prozent = (s: string) => encodeURIComponent(s).replace(/['()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const einfach = (s: string) => s.normalize('NFKD').replace(/[^\x20-\x7e]/g, '').replace(/["\\]/g, '');

/** Ein Mail als Entwurf mit Anhängen; öffnet in Outlook, Apple Mail und Thunderbird. */
export function eml(an: string, betreff: string, text: string, anhaenge: { name: string; daten: Uint8Array }[]): string {
  // Ein Zeilenumbruch in der Adresse würde eine Kopfzeile einschmuggeln.
  const adresse = an.replace(/[\r\n]/g, '').trim();
  let grenze = '=_Aurora_Leads'; while (text.includes(grenze)) grenze += '_';
  return [
    ...(adresse ? [`To: ${adresse}`] : []),
    `Subject: ${kopf(betreff.replace(/[\r\n]/g, ' '))}`,
    'X-Unsent: 1', 'MIME-Version: 1.0', `Content-Type: multipart/mixed; boundary="${grenze}"`, '',
    `--${grenze}`, 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '', umbrochen(b64(utf8(text.replace(/\r?\n/g, '\r\n')))),
    ...anhaenge.flatMap(a => [`--${grenze}`, `Content-Type: application/pdf; name="${einfach(a.name)}"`, 'Content-Transfer-Encoding: base64',
      `Content-Disposition: attachment; filename="${einfach(a.name)}";\r\n filename*=UTF-8''${prozent(a.name)}`, '', umbrochen(b64(a.daten))]),
    `--${grenze}--`, '',
  ].join('\r\n');
}

/**
 * Schickt das fertige PDF an die eigenen Empfänger (bei Vercel hinterlegt, nie von hier bestimmt). Zum Probieren und zum
 * Weiterleiten: an andere geht weiterhin nur, was ein Mensch in seinem Mailprogramm sendet.
 */
export async function anMich(p: { id: string; betreff: string; text: string; pdf: { name: string; daten: Uint8Array } }): Promise<void> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error('Bitte neu anmelden');
  const r = await fetch('/api/anruf-mail', { method: 'POST', headers: { Authorization: `Bearer ${data.session.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: p.id, betreff: p.betreff, text: p.text, name: p.pdf.name, pdf: b64(p.pdf.daten) }) });
  if (r.ok) return;
  const j = await r.json().catch(() => null) as { fehler?: string } | null;
  throw new Error(j?.fehler ?? (r.status === 413 ? 'Das PDF ist zu gross, bitte weniger Leads ankreuzen' : `Der Server antwortet mit ${r.status}`));
}
