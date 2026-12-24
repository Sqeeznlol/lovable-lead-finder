import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { zielAdresse } from '../../../api/geodienste.js';

// 24. Dezember: wfs.geodienste.ch sperrte die Abfrage aus www.wohntraums.life (CORS), «Reiter prüfen» rot.
describe('geodienste.ch nur über /api/geodienste', () => {
  it('kein Code im Browser fragt geodienste.ch direkt', () => {
    const treffer: string[] = [];
    const gehen = (d: string) => readdirSync(d).forEach(n => {
      const p = join(d, n);
      if (statSync(p).isDirectory()) { if (n !== '__tests__') gehen(p); return; }
      if (/\.tsx?$/.test(n) && /['"`]https:\/\/(wfs\.)?geodienste\.ch/.test(readFileSync(p, 'utf8'))) treffer.push(p);
    });
    gehen('src');
    expect(treffer).toEqual([]);
  });
  it('nur feste Dienste und Ebenen', () => {
    expect(zielAdresse({ dienst: 'kbs', TYPENAMES: 'ms:belastete_standorte_punkte', BBOX: '1,2,3,4' }))
      .toMatch(/^https:\/\/wfs\.geodienste\.ch\/kataster_belasteter_standorte_v1_5_0\/deu\?SERVICE=WFS/);
    expect(zielAdresse({ dienst: 'av', TYPENAMES: 'ms:RESF', FILTER: '<x/>', OUTPUTFORMAT: 'geojson' })).toMatch(/^https:\/\/geodienste\.ch\/db\/av_0/);
    expect(zielAdresse({ dienst: 'boese', TYPENAMES: 'ms:RESF', BBOX: '1' })).toBeNull();
    expect(zielAdresse({ dienst: 'npl', TYPENAMES: 'ms:RESF', BBOX: '1' })).toBeNull();
    expect(zielAdresse({ dienst: 'av', TYPENAMES: 'ms:RESF' })).toBeNull();
    expect(zielAdresse({ dienst: 'av', TYPENAMES: 'ms:RESF', BBOX: '1', OUTPUTFORMAT: 'text/html' })).toBeNull();
  });
});
