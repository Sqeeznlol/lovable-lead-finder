import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { render, screen } from '@testing-library/react';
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
const rpc = vi.fn(async () => ({ data: gesuche, error: null }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...(a as [])) } }));
import { BaugesucheUmkreis } from '@/components/calc/BaugesucheUmkreis';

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
