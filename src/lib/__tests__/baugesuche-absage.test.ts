import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bund, verorteAdresse, zuVieleAbsagen } from '../../../tools/baugesuche_laden';

const ja = (o: unknown) => new Response(JSON.stringify(o), { status: 200 });
/** Nachgespielter Bund (erfundene Adressen «Testweg n, 8000 Testwil»); `aus` sagt, welche Abfragen er ablehnt. */
const spiel = (aus: (u: URL) => boolean) => async (adresse: string) => {
  const u = new URL(adresse), q = u.searchParams;
  if (aus(u)) return new Response('{}', { status: 503 });
  const [strasse, ort] = (q.get('searchText') ?? ',').split(',').map(s => s.trim());
  if (q.get('type') === 'locations') return ja({ fuzzy: 'false', results: [{ attrs: { origin: 'address', label: `${strasse} <b>${ort}</b>`, y: 2600000 + Number(strasse.match(/\d+/)?.[0] ?? 0), x: 1200000 } }] });
  if (q.get('type') === 'featuresearch') return ja({ results: [{ attrs: { label: `${strasse} ${ort}`, detail: `${strasse} ${ort} _zh_ 1 1`.toLowerCase(), geom_st_box2d: 'BOX(2600000 1200000,2600000 1200000)' } }] });
  if (u.pathname.endsWith('/find')) return ja({ results: [{ geometry: { type: 'Polygon', coordinates: [[[0, 0], [10, 0], [10, 10], [0, 0]]] } }] });
  if (q.get('geometryType') === 'esriGeometryPoint') return ja({ results: [{ attributes: { egris_egrid: 'CH000000000001' } }] });
  return ja({ results: [{ attributes: { egris_egrid: 'CH000000000002' } }] });
};
const laden = async (adressen: string[], aus: (u: URL) => boolean) => {
  vi.stubGlobal('fetch', spiel(aus));
  return Promise.all(adressen.map(verorteAdresse));
};
const acht = Array.from({ length: 8 }, (_, i) => `Testweg ${i + 1}, 8000 Testwil`);

describe('Baugesuche: wann eine Absage des Bundes den Lauf rot macht', () => {
  beforeEach(() => {
    Object.assign(bund, { gefragt: 0, abgelehnt: 0, adressen: 0, betroffen: 0 });
    // Die Pause von zwei Sekunden vor dem zweiten Versuch braucht der Test nicht.
    vi.stubGlobal('setTimeout', (f: () => void) => { f(); return 0; });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('lehnt nur die Registersuche ab und die Adresssuche trifft, fehlt nichts: der Lauf bleibt grün', async () => {
    const r = await laden(acht, u => u.searchParams.get('type') === 'featuresearch');
    expect(r.every(x => x.egrid === 'CH000000000001' && x.nb.length === 1)).toBe(true);
    expect(bund).toEqual({ gefragt: 40, abgelehnt: 8, adressen: 8, betroffen: 0 });
    expect(zuVieleAbsagen()).toBe(false);
  });

  it('lehnt die Adresssuche ab, fehlt die EGRID dort, wo das Register nicht gefragt wird: rot', async () => {
    // Ohne Hausnummer fragt die Adresssuche das Register nicht.
    const r = await laden([...acht, 'Testweg, 8000 Testwil'], u => u.searchParams.get('type') === 'locations');
    expect(r.filter(x => x.egrid).length).toBe(8);
    expect(bund).toMatchObject({ abgelehnt: 9, adressen: 9, betroffen: 1 });
    expect(zuVieleAbsagen()).toBe(true);
  });

  it('ein völliger Ausfall wird rot, auch an einem Tag mit zwei Adressen (vier Abfragen)', async () => {
    const r = await laden(acht.slice(0, 2), () => true);
    expect(r).toEqual([{ egrid: null, nb: [] }, { egrid: null, nb: [] }]);
    expect(bund).toEqual({ gefragt: 4, abgelehnt: 4, adressen: 2, betroffen: 2 });
    expect(zuVieleAbsagen()).toBe(true);
  });

  it('eine einzelne Absage an einem gewöhnlichen Tag bleibt grün; ohne Absage zählt eine fehlende EGRID nicht', async () => {
    // Der Kataster lehnt nur die Abfrage am Punkt der ersten Adresse ab.
    const r = await laden(acht, u => u.searchParams.get('geometry') === '2600001,1200000');
    expect(r.filter(x => x.egrid).length).toBe(7);
    expect(bund).toEqual({ gefragt: 38, abgelehnt: 1, adressen: 8, betroffen: 1 });
    expect(zuVieleAbsagen()).toBe(false);
    expect(zuVieleAbsagen({ gefragt: 10, abgelehnt: 0, adressen: 2, betroffen: 0 })).toBe(false);
  });
});
