import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import handler from '../../../api/anruf-mail.js';
import { herkunft } from '@/lib/lead-mail';

if (!('timeout' in AbortSignal)) Object.assign(AbortSignal, { timeout: () => new AbortController().signal });

/** 31. Dezember, Julian: «schick sie mir als Test». Alle Daten erfunden. */
const ID = '00000000-0000-4000-8000-000000000001';
const PDF = Buffer.from('%PDF-1.3 TEST').toString('base64');
const antwort = () => { const r = { code: 0, body: null as Record<string, unknown> | null, status(c: number) { r.code = c; return r; }, json(b: Record<string, unknown>) { r.body = b; return r; } }; return r; };

function aufbau(leads: unknown[], status = 200) {
  vi.stubEnv('RESEND_API_KEY', 'TEST-resend'); vi.stubEnv('MELDUNG_AN', 'test@example.ch');
  vi.stubEnv('VITE_SUPABASE_URL', 'https://test.supabase.co'); vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'TEST-oeffentlich');
  const abrufe: { url: string; o: { headers: Record<string, string>; body?: string } }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, o: { headers: Record<string, string>; body?: string }) => { abrufe.push({ url, o }); return url.includes('/anfrage?') ? { ok: status === 200, status, json: async () => leads } : { ok: true, status: 200, text: async () => '' }; }));
  return abrufe;
}
const senden = async (body: Record<string, unknown>, authorization = 'Bearer TEST-person') => { const r = antwort(); await handler({ method: 'POST', headers: { authorization }, body }, r); return r; };

describe('PDF für den Anruf an das eigene Postfach', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it('geht immer an den hinterlegten Empfänger, mit dem PDF im Anhang, nie an eine Adresse aus der Anfrage', async () => {
    const abrufe = aufbau([{ id: ID }]);
    const r = await senden({ id: ID, betreff: '3 neue Leads\r\nBcc: fremd@example.com', text: 'Hallo', name: '3 Leads zum Anrufen 2026-12-31.pdf', pdf: PDF, to: 'fremd@example.com', an: 'fremd@example.com' });
    expect(r).toMatchObject({ code: 200, body: { gesendet: true } });
    // Geprüft wird mit dem Schlüssel der angemeldeten Person, also nach den Regeln der Datenbank.
    expect(abrufe[0].o.headers.Authorization).toBe('Bearer TEST-person');
    const m = JSON.parse(abrufe[1].o.body!);
    expect(m).toMatchObject({ to: ['test@example.ch'], attachments: [{ filename: '3 Leads zum Anrufen 2026-12-31.pdf', content: PDF }] });
    expect(m.subject).not.toMatch(/[\r\n]/);
  });

  it('wer nicht angemeldet ist oder die Leads nicht sehen darf, sendet nichts', async () => {
    for (const [leads, status, kopf, code] of [[[], 200, 'Bearer TEST-person', 403], [[], 401, 'Bearer TEST-alt', 401], [[{ id: ID }], 200, '', 401], [[{ id: ID }], 200, 'Bearer TEST-oeffentlich', 401]] as const) {
      const abrufe = aufbau([...leads], status);
      expect((await senden({ id: ID, pdf: PDF }, kopf)).code).toBe(code);
      expect(abrufe.some(a => a.url.includes('resend'))).toBe(false);
    }
  });

  it('nimmt nur ein PDF, nicht zu gross, mit einer Kennung', async () => {
    const abrufe = aufbau([{ id: ID }]);
    expect((await senden({ id: 'x', pdf: PDF })).code).toBe(400);
    expect((await senden({ id: ID, pdf: Buffer.from('<html>').toString('base64') })).code).toBe(400);
    expect((await senden({ id: ID, pdf: `JVBERi${'A'.repeat(4_400_000)}` })).code).toBe(413);
    expect(abrufe).toHaveLength(0);
    expect(readFileSync('api/anruf-mail.js', 'utf8')).not.toMatch(/@gmail|re_[A-Za-z0-9]{10}/);
  });
});

describe('Wann und woher ein Lead kam', () => {
  const h = (angaben: Record<string, unknown>) => Object.fromEntries(herkunft({ angaben, erstellt_am: '2026-12-29T05:11:00Z' }));
  it('Facebook: Formular, Kampagne und Anzeige', () => {
    expect(h({ domain: 'Facebook-Formular', meta_formular: 'HausChecker v3', herkunft: { kampagne: 'Eigentümer TEST', gruppe: 'G', anzeige: 'Erbe' } })).toEqual({
      Eingegangen: expect.stringMatching(/29\. Dezember 2026.*06:11/), Ausgefüllt: 'Formular direkt in Facebook («HausChecker v3»)', 'Gekommen über': 'Facebook, Werbung', Kampagne: 'Eigentümer TEST', Anzeigengruppe: 'G', Anzeige: 'Erbe' });
  });
  it('Google: Seite, Kampagne beim Namen, Suchbegriff; ohne Kampagne steht es da', () => {
    expect(h({ domain: 'hauschecker.ch', utm_source: 'google', utm_campaign: 'erbe', utm_term: 'haus geerbt' })).toMatchObject({ Ausgefüllt: 'auf hauschecker.ch', 'Gekommen über': 'Google, Werbung', Kampagne: 'Erbe', Suchbegriff: 'haus geerbt' });
    expect(h({ utm_campaign: 'verkaeufer' }).Kampagne).toBe('Verkäufer Zürich');
    expect(h({ domain: 'hauschecker.ch' })).toMatchObject({ 'Gekommen über': 'nicht festgehalten', Kampagne: 'nicht mitgegeben' });
  });
});
