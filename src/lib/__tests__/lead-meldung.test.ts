import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import handler, { herkunft, meldung } from '../../../api/lead-meldung.js';

// Die Testumgebung (jsdom) kennt AbortSignal.timeout nicht; Vercel (Node) schon.
if (!('timeout' in AbortSignal)) Object.assign(AbortSignal, { timeout: () => new AbortController().signal });

/** Mail bei jedem neuen Lead (18. Dezember, Julian: «automatisiertes Mail»). Alle Daten erfunden. */
describe('Mail bei neuem Lead', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it('ein Lead aus dem Facebook-Formular: Name, Kontakt, Liegenschaft, Herkunft und jede Antwort', () => {
    const m = meldung({ name: 'TEST Person', telefon: '+41790000000', email: 'test@example.ch', adresse: 'TEST-Weg 1, 8000 Zürich', erstellt_am: '2026-12-18T09:22:00Z',
      angaben: { domain: 'Facebook-Formular', herkunft: { kampagne: 'TEST Kampagne' }, formular: { full_name: 'TEST Person', email: 'x', kanton: 'Zürich', zeitpunkt: 'innert_6_monaten' } } });
    expect(m.betreff).toBe('[Test] Neuer Lead: TEST Person, TEST-Weg 1, 8000 Zürich');
    expect(m.text).toContain('Herkunft: Facebook-Formular, Kampagne «TEST Kampagne»');
    expect(m.text).toContain('Kanton: Zürich');
    expect(m.text).toContain('Zeitpunkt: Innert 6 monaten');
    expect(m.text).toContain('Eingegangen: 18.12.26, 10:22');
    expect(m.text).not.toContain('Full name');
    expect(m.text).toContain('https://www.wohntraums.life/leads');
  });

  it('ein Lead von der Check-Seite über Google: die Antworten des Fragebogens', () => {
    const a = { domain: 'hauschecker.ch', utm_source: 'google', eigentuemer: 'erbengemeinschaft', absicht: 'wert', zeitraum: '12' };
    expect(herkunft(a)).toBe('hauschecker.ch, über google');
    const m = meldung({ name: 'Anna Beispiel', telefon: '+41790000001', adresse: 'Beispielweg 2, 8636 Wald ZH', angaben: a, erstellt_am: '2026-12-16T02:25:00Z' });
    expect(m.test).toBe(false);
    expect(m.text).toContain('Eigentümer: Ja, als Erbengemeinschaft');
    expect(m.text).toContain('Absicht: Den Wert kennen');
    expect(m.text).toContain('Zeitraum: In den nächsten 12 Monaten');
    expect(meldung({ name: '<b>x</b>', angaben: {} }).inhalt).toContain('&lt;b&gt;x&lt;/b&gt;');
  });

  it('holt den Lead einmal aus der Datenbank und schickt ihn an die Empfänger', async () => {
    vi.stubEnv('RESEND_API_KEY', 'TEST-resend'); vi.stubEnv('MELDUNG_AN', 'test@example.ch');
    vi.stubEnv('VITE_SUPABASE_URL', 'https://test.supabase.co'); vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'TEST-oeffentlich');
    const abrufe: { url: string; body: string }[] = [];
    let lead: unknown[] = [{ id: 'a', name: 'TEST', telefon: '+41790000000', angaben: {}, erstellt_am: '2026-12-18T09:00:00Z' }];
    vi.stubGlobal('fetch', vi.fn(async (url: string, o: { body: string }) => {
      abrufe.push({ url, body: o.body });
      if (url.includes('/rpc/anfrage_meldung')) { const l = lead; lead = []; return { ok: true, json: async () => l }; }
      return { ok: true, status: 200, text: async () => '' };
    }));
    const antwort = () => { const r = { code: 0, body: null as unknown, status(c: number) { r.code = c; return r; }, json(b: unknown) { r.body = b; return r; } }; return r; };
    const id = '00000000-0000-4000-8000-000000000001';
    let r = antwort();
    await handler({ method: 'POST', body: { id } }, r);
    expect(r.body).toEqual({ gemeldet: true });
    const mail = JSON.parse(abrufe.find(a => a.url === 'https://api.resend.com/emails')!.body);
    expect(mail).toMatchObject({ from: 'Aurora Leads <onboarding@resend.dev>', to: ['test@example.ch'] });
    r = antwort();
    await handler({ method: 'POST', body: { id } }, r);
    expect(r.body).toEqual({ gemeldet: false });
    r = antwort();
    await handler({ method: 'POST', body: { id: 'keine' } }, r);
    expect(r.code).toBe(400);
  });

  it('die Datenbank meldet jeden neuen Lead, einmal, nur in den ersten 15 Minuten', () => {
    const m = readFileSync('supabase/migrations/20261218170000_lead_meldung.sql', 'utf8');
    expect(m).toContain('create trigger anfrage_melden after insert on public.anfrage');
    expect(m).toContain("url := 'https://www.wohntraums.life/api/lead-meldung'");
    expect(m).toContain("a.gemeldet_am is null and a.eingetragen_am > now() - interval '15 minutes'");
    expect(m).toContain('exception when others then');
    // Kein Empfänger und kein Schlüssel im Repository.
    expect(readFileSync('api/lead-meldung.js', 'utf8')).not.toMatch(/@gmail|re_[A-Za-z0-9]{10}/);
  });
});
