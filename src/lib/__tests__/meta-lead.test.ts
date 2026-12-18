import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { createHmac } from 'node:crypto';
import { anfrageAusMeta, dateiText, eingang, leadsAusCsv, nameUndAdresse, nummer } from '../../../api/_lib/meta-lead.js';
import { naechsterSchritt } from '@/lib/nachfass';
import handler, { leadIds, vonMeta } from '../../../api/meta-leads.js';

/**
 * 18. Dezember, Julian mit einem Bild aus dem Leads-Center von Meta: «wieso sind diese Leads nicht in Aurora?». Die
 * Werbung sammelt Leads in einem Formular in Facebook; sie kamen nie in die Datenbank. Alle Daten hier sind erfunden.
 */
// Die Testumgebung (jsdom) kennt AbortSignal.timeout nicht; Vercel (Node) schon.
if (!('timeout' in AbortSignal)) Object.assign(AbortSignal, { timeout: () => new AbortController().signal });

const graph = {
  id: '1234567890123456', created_time: '2026-12-17T19:41:02+0000', ad_name: 'TEST Anzeige', adset_name: 'TEST Gruppe', campaign_name: 'TEST Hauschecker', form_id: '99', platform: 'fb',
  field_data: [
    { name: 'full_name', values: ['TEST Person'] }, { name: 'email', values: ['test@example.ch'] }, { name: 'phone_number', values: ['+41791234567'] },
    { name: 'adresse_ihrer_liegenschaft', values: ['TEST-Weg 1, 8000 Zürich'] }, { name: 'wann_möchten_sie_verkaufen?', values: ['in_12_monaten'] },
  ],
};

describe('Leads aus dem Sofortformular von Meta', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('wird eine Zeile für «anfrage», mit Herkunft Facebook und allen Antworten', () => {
    const z = anfrageAusMeta(graph)!;
    expect(z).toMatchObject({ art: 'potenzial', name: 'TEST Person', email: 'test@example.ch', telefon: '+41791234567', adresse: 'TEST-Weg 1, 8000 Zürich', einwilligung: true });
    expect(z.angaben).toMatchObject({ marke: 'hauschecker', domain: 'Facebook-Formular', utm_source: 'facebook', meta_lead: '1234567890123456',
      herkunft: { quelle: 'facebook', kampagne: 'TEST Hauschecker', anzeige: 'TEST Anzeige', gruppe: 'TEST Gruppe' } });
    expect(z.angaben.formular['wann_möchten_sie_verkaufen?']).toBe('in_12_monaten');
    expect(new TextEncoder().encode(JSON.stringify(z.angaben)).length).toBeLessThan(8000);
  });

  it('nimmt Vor- und Nachname, Schweizer Nummern, PLZ und Ort; «E-Mail-Adresse» ist keine Adresse', () => {
    const z = anfrageAusMeta({ id: 'l:5', platform: 'ig', field_data: [
      { name: 'E-Mail-Adresse', values: ['test@example.ch'] }, { name: 'first_name', values: ['TEST'] }, { name: 'last_name', values: ['Nachname'] },
      { name: 'Telefonnummer', values: ['079 123 45 67'] }, { name: 'street_address', values: ['TEST-Gasse 3'] }, { name: 'post_code', values: ['8004'] }, { name: 'city', values: ['Zürich'] }] })!;
    expect(z).toMatchObject({ name: 'TEST Nachname', email: 'test@example.ch', telefon: '+41791234567', adresse: 'TEST-Gasse 3, 8004 Zürich' });
    expect(z.angaben).toMatchObject({ meta_lead: '5', utm_source: 'instagram' });
    expect([nummer('0041 79 123 45 67'), nummer(''), nummer('+49 170 1234567')]).toEqual(['+41791234567', null, '+491701234567']);
  });

  it('ohne E-Mail und Telefon kein Lead; Probeleads von Meta zählen als Test', () => {
    expect(anfrageAusMeta({ id: '1', field_data: [{ name: 'full_name', values: ['TEST'] }] })).toBeNull();
    const probe = anfrageAusMeta({ id: '2', field_data: [{ name: 'full_name', values: ['<test lead: dummy data for full_name>'] }, { name: 'email', values: ['test@fb.com'] }] })!;
    expect(probe.angaben.quelle).toBe('test');
    expect(anfrageAusMeta({ id: '3', field_data: [{ name: 'full_name', values: ['Sample Lead'] }, { name: 'email', values: ['a@b.ch'] }] })!.angaben.quelle).toBe('test');
  });

  it('liest die Datei des Leads-Centers: Komma oder Tabulator, UTF-16, Anführungszeichen', () => {
    const csv = 'id,created_time,ad_name,campaign_name,form_name,platform,is_organic,full_name,email,phone_number,"Adresse, bitte"\n'
      + 'l:111,2026-12-17,TEST Anzeige,TEST Kampagne,TEST Formular,fb,false,TEST Eins,eins@example.ch,+41791111111,"TEST-Weg 1, 8000 Zürich"\n'
      + 'l:222,2026-12-17,TEST Anzeige,TEST Kampagne,TEST Formular,ig,false,"TEST ""Zwei""",,+41792222222,\n';
    const l = leadsAusCsv(csv);
    expect(l).toHaveLength(2);
    expect(anfrageAusMeta(l[0])).toMatchObject({ name: 'TEST Eins', adresse: 'TEST-Weg 1, 8000 Zürich', angaben: { meta_lead: '111', meta_formular: 'TEST Formular', herkunft: { kampagne: 'TEST Kampagne' } } });
    expect(anfrageAusMeta(l[1])).toMatchObject({ name: 'TEST "Zwei"', email: null, telefon: '+41792222222', angaben: { utm_source: 'instagram' } });
    const tab = csv.replace(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/g, '\t');
    const utf16 = new Uint8Array([0xff, 0xfe, ...new Uint8Array(new Uint16Array([...tab].map(c => c.charCodeAt(0))).buffer)]);
    expect(leadsAusCsv(dateiText(utf16)).map(x => anfrageAusMeta(x)?.name)).toEqual(['TEST Eins', 'TEST "Zwei"']);
  });

  it('der Empfänger prüft das Wort von Meta, die Unterschrift, und trägt jeden Lead einmal ein', async () => {
    vi.stubEnv('META_VERIFY_TOKEN', 'TEST-wort'); vi.stubEnv('META_APP_SECRET', 'TEST-geheim'); vi.stubEnv('META_PAGE_TOKEN', 'TEST-seite');
    vi.stubEnv('VITE_SUPABASE_URL', 'https://test.supabase.co'); vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'TEST-oeffentlich');
    const antwort = () => { const r = { code: 0, body: null as unknown, status(c: number) { r.code = c; return r; }, json(b: unknown) { r.body = b; return r; }, send(b: unknown) { r.body = b; return r; } }; return r; };
    let r = antwort();
    await handler({ method: 'GET', query: { 'hub.mode': 'subscribe', 'hub.verify_token': 'TEST-wort', 'hub.challenge': '42' } }, r);
    expect([r.code, r.body]).toEqual([200, '42']);
    r = antwort();
    await handler({ method: 'GET', query: { 'hub.mode': 'subscribe', 'hub.verify_token': 'falsch', 'hub.challenge': '42' } }, r);
    expect(r.code).toBe(403);

    const meldung = JSON.stringify({ object: 'page', entry: [{ changes: [{ field: 'leadgen', value: { leadgen_id: '1234567890123456', form_id: '99' } }] }] });
    expect(leadIds(JSON.parse(meldung))).toEqual(['1234567890123456']);
    const unterschrift = `sha256=${createHmac('sha256', 'TEST-geheim').update(meldung).digest('hex')}`;
    expect(vonMeta(meldung, unterschrift, 'TEST-geheim')).toBe(true);
    expect(vonMeta(meldung, 'sha256=00', 'TEST-geheim')).toBe(false);

    r = antwort();
    await handler({ method: 'POST', headers: { 'x-hub-signature-256': 'sha256=falsch' }, body: meldung }, r);
    expect(r.code).toBe(401);

    const abrufe: { url: string; body?: string }[] = [];
    let status = 201;
    vi.stubGlobal('fetch', vi.fn(async (url: string, o?: { body?: string }) => {
      abrufe.push({ url, body: o?.body });
      if (url.startsWith('https://graph.facebook.com/')) return { ok: true, status: 200, json: async () => graph };
      return { ok: status < 300, status };
    }));
    r = antwort();
    await handler({ method: 'POST', headers: { 'x-hub-signature-256': unterschrift }, body: meldung }, r);
    expect(r.code).toBe(200);
    expect(r.body).toEqual({ ergebnis: ['neu'] });
    expect(abrufe[0].url).toContain('/v21.0/1234567890123456?fields=');
    expect(abrufe[1].url).toBe('https://test.supabase.co/rest/v1/anfrage');
    expect(JSON.parse(abrufe[1].body!)).toMatchObject({ name: 'TEST Person', angaben: { meta_lead: '1234567890123456' } });
    status = 409;
    r = antwort();
    await handler({ method: 'POST', headers: { 'x-hub-signature-256': unterschrift }, body: meldung }, r);
    expect(r.body).toEqual({ ergebnis: ['schon da'] });
    vi.unstubAllEnvs();
  });

  it('die Datei des Leads-Centers: Eingang in Zürcher Zeit, Adresse aus dem Namen, ohne Phase und Zuständige (18. Dezember)', () => {
    // So sah die Datei aus: nur Name, Kanal, Telefon und E-Mail, dazu Spalten, die das Leads-Center selbst führt.
    const csv = 'Erstellt,Name,Kanal,Phase,E-Mail,Eigentümer,Telefonnummer\n12/17/2026 2:37am,TEST Person.  Oberdorfstrasse 20,Telefonnummer,Neu,,Unassigned,+41760000000\n'
      + '12/17/2026 12:18pm,TEST Zwei,E-Mail-Adresse,Neu,test@example.ch,Unassigned,+41780000000\n';
    const [a, b] = leadsAusCsv(csv).map(l => anfrageAusMeta(l)!);
    expect(a).toMatchObject({ name: 'TEST Person', adresse: 'Oberdorfstrasse 20', erstellt_am: '2026-12-17T10:37:00.000Z', angaben: { kanal: 'Telefon', adresse_aus_name: true } });
    expect(a.angaben.formular).toEqual({ Name: 'TEST Person.  Oberdorfstrasse 20', Kanal: 'Telefonnummer', Telefonnummer: '+41760000000' });
    expect(b).toMatchObject({ erstellt_am: '2026-12-17T20:18:00.000Z', angaben: { kanal: 'E-Mail' } });
    // Die Berichtigung in der Datenbank bildet dieselbe Kennung: dieselbe Datei nochmals trägt nichts doppelt ein.
    expect(a.angaben.meta_lead).toBe('datei:2026-12-17T10:37:00.000Z:+41760000000:');
    expect(readFileSync('supabase/migrations/20261218120000_facebook_leads_berichtigen.sql', 'utf8')).toContain(`'datei:' || to_char(alt.eingang at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') || ':' || coalesce(a.telefon, '') || ':' || coalesce(a.email, '')`);
    expect([nameUndAdresse('TEST Anna-Lena Meier').adresse, nameUndAdresse('TEST Name, Hauptstrasse 5a, 8000 Zürich').adresse]).toEqual([null, 'Hauptstrasse 5a, 8000 Zürich']);
    // Sommerzeit an der Pazifikküste: sieben Stunden, im Winter acht.
    expect([eingang('7/1/2026 12:05am'), eingang('2026-12-17T19:41:02+0000'), eingang('')]).toEqual(['2026-07-01T07:05:00.000Z', '2026-12-17T19:41:02.000Z', null]);
  });

  it('ein Lead aus dem Formular ohne Adresse: zuerst anrufen und nach der Liegenschaft fragen, nicht «Bericht senden»', () => {
    const s = naechsterSchritt({ name: 'TEST Person', adresse: null, erstellt_am: '2026-12-17T10:37:00.000Z', bearbeitet: false, angaben: { domain: 'Facebook-Formular' } }, new Date('2026-12-18T08:00:00Z'))!;
    expect(s).toMatchObject({ titel: 'Anrufen, Adresse der Liegenschaft erfragen', kurz: 'Sofort', jetzt: true });
    expect(s.text).toContain('Um welche Liegenschaft geht es');
    expect(naechsterSchritt({ name: 'TEST', adresse: 'TEST-Weg 1', erstellt_am: '2026-12-17T10:37:00.000Z', bearbeitet: false, angaben: { domain: 'hauschecker.ch' } }, new Date('2026-12-18T08:00:00Z'))!.titel).toBe('Bericht senden');
  });

  it('jeder Lead nur einmal: die Datenbank hält die Kennung von Meta eindeutig', () => {
    const m = readFileSync('supabase/migrations/20261218090000_anfrage_meta_lead.sql', 'utf8');
    expect(m).toContain("create unique index if not exists anfrage_meta_lead_einmal");
    expect(m).toContain("on public.anfrage ((angaben->>'meta_lead'))");
  });
});
