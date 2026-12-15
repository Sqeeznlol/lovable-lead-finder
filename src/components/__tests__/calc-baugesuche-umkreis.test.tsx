import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Drei erfundene Gesuche (TEST), wie die Funktion sie liefert.
const gesuche = [
  { id: 'a', publiziert_am: '2026-11-20', gemeinde: 'TEST-Gemeinde', adresse: 'TEST-Strasse 1', parzelle_nr: '1', beschreibung: 'Neubau Mehrfamilienhaus mit Tiefgarage', quelle: 'zh_ogd',
    publikation_nr: 'BP-ZH01-0000001', publikation_id: 'abc-123', einsprache_bis: '2026-12-10', publiziert_bis: '2099-11-20', quelle_url: null, meter: 0 },
  { id: 'b', publiziert_am: '2026-08-01', gemeinde: 'TEST-Gemeinde', adresse: 'TEST-Strasse 5', parzelle_nr: '2', beschreibung: 'Ersatz Ölheizung durch Wärmepumpe', quelle: 'zh_ogd',
    publikation_nr: null, publikation_id: null, einsprache_bis: null, publiziert_bis: null, quelle_url: null, meter: 120 },
  { id: 'c', publiziert_am: '2026-02-01', gemeinde: 'TEST-Gemeinde', adresse: null, parzelle_nr: '3', beschreibung: 'Aufstockung', quelle: 'zh_ogd',
    publikation_nr: 'BP-ZH01-0000002', publikation_id: 'def-456', einsprache_bis: null, publiziert_bis: '2026-02-20', quelle_url: null, meter: 280 },
];
const abrufe: string[] = [];
vi.stubGlobal('fetch', vi.fn(async (url: string) => {
  abrufe.push(url);
  const { ausschreibungAus: lesen } = await import('../../../api/_lib/ausschreibung.js');
  return { ok: true, json: async () => lesen(XML) };
}));
const rpc = vi.fn(async () => ({ data: gesuche, error: null }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...(a as [])) } }));
import { amtsblattQuelle, BaugesucheUmkreis } from '@/components/calc/BaugesucheUmkreis';
import { ausschreibungAus } from '../../../api/_lib/ausschreibung.js';
import handler from '../../../api/amtsblatt.js';

// Eine erfundene Ausschreibung im Aufbau des Zürcher Amtsblatts (BP-ZH01), gekürzt.
const XML = `<?xml version='1.0' encoding='UTF-8'?>
<BP-ZH01:publication xmlns:BP-ZH01="https://shab.ch/kabzh/BP-ZH01-export"><meta><id>abc</id>
<registrationOffice><displayName>Gemeinde TEST</displayName></registrationOffice>
<publicationNumber>BP-ZH01-0000001</publicationNumber><publicationDate>2026-11-20</publicationDate>
<title><de>Bauprojekt: TEST-Strasse 1, TEST</de><en>x</en></title></meta>
<content><buildingContractor><legalEntity><multi><persons><person><name>Privatperson TEST</name></person></persons></multi></legalEntity></buildingContractor>
<projectFramer><multi><companies><company><name>TEST Architekten AG</name><address><street>Weg</street></address></company></companies></multi></projectFramer>
<projectDescription>Neubau Mehrfamilienhaus mit Tiefgarage &amp; Abbruch</projectDescription>
<projectLocation><address><street>TEST-Strasse</street><houseNumber>1</houseNumber><swissZipCode>8000</swissZipCode><town>TEST</town></address></projectLocation>
<districtCadastre><relation><cadastre>8087</cadastre><buildingZone>W2/45</buildingZone></relation></districtCadastre>
<exemptions>&lt;p>§ 357 PBG&lt;br/>Baulinie&lt;/p></exemptions>
<locationCirculationOffice>Online auf eBaugesuche</locationCirculationOffice><entryDeadline>2026-12-10</entryDeadline></content></BP-ZH01:publication>`;

/**
 * Julian, 15. Dezember, zu Parzelle 8087: «da steht, dass 3 Baugesuche eingereicht sind; perfekt wäre, wenn da noch die
 * Dokumente direkt da wären, also die 3 Baugesuche und um was es geht».
 */
describe('CALC: die Baugesuche im Umkreis', () => {
  it('stehen einzeln da, mit Inhalt, Abstand und der Publikation zum Öffnen', async () => {
    render(<QueryClientProvider client={new QueryClient()}><BaugesucheUmkreis punkt={[2692930, 1244206]} kanton="ZH" /></QueryClientProvider>);
    expect(await screen.findByText('Die 3 Baugesuche im Umkreis von 300 m, zwölf Monate')).toBeTruthy();
    expect(rpc).toHaveBeenCalledWith('baugesuche_umkreis_liste', { p_e: 2692930, p_n: 1244206, p_kanton: 'ZH', p_meter: 300 });
    expect(screen.getByText('Neubau Mehrfamilienhaus mit Tiefgarage')).toBeTruthy();
    expect(screen.getByText(/auf dem Grundstück · Einsprache bis 10\.12\.2026/)).toBeTruthy();
    expect(screen.getByText(/120 m entfernt/)).toBeTruthy();
    const pdf = screen.getAllByText('Publikation als PDF').map(a => a.closest('a')!.getAttribute('href'));
    expect(pdf).toEqual(['https://amtsblatt.zh.ch/api/v1/publications/abc-123/pdf']);
    // Abgelaufen: kein toter Link ins Amtsblatt, dafür der Weg zur Gemeinde.
    expect(screen.getByText(/Im Amtsblatt bis 20\.02\.2026 öffentlich; die Akten liegen bei der Gemeinde/)).toBeTruthy();
    expect(screen.getByText('Parzelle 3, TEST-Gemeinde')).toBeTruthy();
    // Der Wortlaut steht in der Zeile, das PDF öffnet sich in der Seite.
    expect(await screen.findByText('Online auf eBaugesuche')).toBeTruthy();
    expect(screen.getByText('Kataster 8087, Zone W2/45')).toBeTruthy();
    expect(screen.getByText('TEST Architekten AG')).toBeTruthy();
    expect(abrufe).toEqual(['/api/amtsblatt?id=abc-123&host=amtsblatt.zh.ch']);
    fireEvent.click(screen.getByText('PDF der Ausschreibung hier zeigen'));
    expect(document.querySelector('iframe')!.getAttribute('src')).toBe('/api/amtsblatt?id=abc-123&host=amtsblatt.zh.ch&art=pdf');
  });

  it('liest aus der Ausschreibung, was zum Bau gehört, und keine Bauherrschaft', () => {
    const a = ausschreibungAus(XML)!;
    expect(a).toMatchObject({ nummer: 'BP-ZH01-0000001', projekt: 'Neubau Mehrfamilienhaus mit Tiefgarage & Abbruch', ort: 'TEST-Strasse 1, 8000 TEST',
      kataster: '8087', zone: 'W2/45', verfasser: ['TEST Architekten AG'], ausnahmen: '§ 357 PBG\nBaulinie', frist: '2026-12-10', stelle: 'Gemeinde TEST' });
    expect(JSON.stringify(a)).not.toContain('Privatperson');
    expect(ausschreibungAus('<html>Fehler</html>')).toBeNull();
  });

  it('die Funktion holt nur Publikationen der Amtsblätter, keine fremden Adressen', async () => {
    const antwort = () => { const r = { code: 0, body: null as unknown, status(c: number) { r.code = c; return r; }, json(b: unknown) { r.body = b; return r; }, setHeader() {}, send() { return r; } }; return r; };
    for (const query of [{ id: 'abc-123', host: 'amtsblatt.zh.ch' }, { id: '1f0af427-8933-4e21-bd6a-a7a24c213188', host: 'boese.example.com' },
      { id: '1f0af427-8933-4e21-bd6a-a7a24c213188', host: 'amtsblatt.zh.ch.boese.example.com' }]) {
      const r = antwort();
      await handler({ query }, r);
      expect(r.code, JSON.stringify(query)).toBe(400);
    }
    expect(amtsblattQuelle({ publikation_id: 'x', quelle: 'amtsblatt', quelle_url: 'https://amtsblatt.be.ch/#!/x', publiziert_bis: null })).toBe('/api/amtsblatt?id=x&host=amtsblatt.be.ch');
    expect(amtsblattQuelle({ publikation_id: 'x', quelle: 'zh_ogd', quelle_url: null, publiziert_bis: '2020-01-01' })).toBeNull();
  });

  it('wählt dieselben Gesuche wie die Zählung im Satz, nur für Angemeldete und ohne Bauherrschaft', () => {
    const zahl = readFileSync('supabase/migrations/20261115150000_baugesuche_umkreis.sql', 'utf8');
    const liste = readFileSync('supabase/migrations/20261215120000_baugesuche_umkreis_liste.sql', 'utf8');
    for (const bedingung of ['st_dwithin(b.geometrie, punkt.g, punkt.r)', 'st_dwithin(p.geometrie, punkt.g, punkt.r)',
      "b.publiziert_am > current_date - 365 and b.quelle <> 'probe'", 'least(greatest(coalesce(p_meter, 300), 50), 1000)']) {
      expect(zahl, bedingung).toContain(bedingung);
      expect(liste, bedingung).toContain(bedingung);
    }
    expect(liste).toContain('security invoker');
    expect(liste).toMatch(/from public, anon;\s*grant execute .* to authenticated;/);
    expect(liste).toContain("set statement_timeout to '5s'");
    expect(liste.split('$$')[1]).not.toContain('bauherrschaft');
  });
});
