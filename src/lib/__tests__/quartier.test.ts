import { afterEach, describe, expect, it, vi } from 'vitest';
import { quartierLaden } from '@/lib/preis-herleitung';

/**
 * Das Quartier kommt zuerst vom Kanton (15. Dezember: der Dienst der Stadt antwortete nicht mehr, und die Langstrasse 191
 * wäre mit dem Preis der ganzen Stadt gerechnet worden). So antwortete der Kanton an der Langstrasse 191.
 */
describe('Quartier in der Stadt Zürich', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('nimmt Name und Kreis vom Kanton (Nummer 51 ist Kreis 5)', async () => {
    const abrufe: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (u: string) => {
      abrufe.push(u);
      return { ok: true, json: async () => ({ features: [{ properties: { bfs: 261, gemeindename: 'Zürich', quartiername: 'Gewerbeschule', quartiernummer: 51 } }] }) };
    }));
    expect(await quartierLaden(2682359.7, 1248503.9)).toEqual({ qname: 'Gewerbeschule', knr: 5 });
    expect(abrufe).toHaveLength(1);
    expect(abrufe[0]).toContain('maps.zh.ch/wfs/OGDZHWFS');
    expect(abrufe[0]).toContain('ogd-0278_arv_basis_up_stadtquartiere_f');
  });

  it('fragt die Stadt, wenn der Kanton nichts weiss', async () => {
    const abrufe: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (u: string) => {
      abrufe.push(u);
      return u.includes('maps.zh.ch') ? { ok: true, json: async () => ({ features: [] }) }
        : { ok: true, json: async () => ({ features: [{ properties: { qname: 'Wollishofen', knr: '2' } }] }) };
    }));
    expect(await quartierLaden(2682275.75, 1245095.625)).toEqual({ qname: 'Wollishofen', knr: 2 });
    expect(abrufe[1]).toContain('ogd.stadt-zuerich.ch');
  });
});
