import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import { BAUORDNUNGEN } from '@/lib/bauordnungen-daten';
import { abdeckung, gemeindeStatus, parzellenMitOrdnung, zonenplanReicht } from '@/lib/bauordnungen';
import { BZO, bzoFuer } from '@/lib/bzo';

const ORDNER = 'src/data/bauordnungen/zh';

describe('Bauordnungen als Daten', () => {
  it('jede Datei ist geladen, heisst nach ihrer BFS-Nummer und nennt Dokument und Fassung', () => {
    const dateien = readdirSync(ORDNER).filter((f) => f.endsWith('.json')).sort();
    expect(dateien.map((f) => Number(f.replace('.json', ''))).sort()).toEqual(BAUORDNUNGEN.map((o) => o.bfs).sort());
    for (const f of dateien) {
      const o = JSON.parse(readFileSync(`${ORDNER}/${f}`, 'utf8'));
      expect(`${o.bfs}.json`).toBe(f);
      expect(o.url).toContain(`docid=${o.dokumentId}`);
      expect(['alt', 'neu']).toContain(o.pbgFassung);
      if (o.huelle) expect(o.huelle.fassung).toBe(o.pbgFassung);
    }
  });

  it('Kloten, Bülach, Maur, Stadt Zürich: Prüfstand wie gezählt (194, 162, 77, 118: seit dem 28. Dezember mit den Wohnzonen)', () => {
    expect(gemeindeStatus(62)).toMatchObject({ stufe: 'gegengeprueft', angaben: 194, pbg: 'alt' });
    expect(gemeindeStatus(53)).toMatchObject({ stufe: 'gegengeprueft', angaben: 162, pbg: 'alt' });
    expect(gemeindeStatus(195)).toMatchObject({ stufe: 'gegengeprueft', angaben: 77, pbg: 'neu' });
    expect(gemeindeStatus(261)).toMatchObject({ stufe: 'gegengeprueft', angaben: 118, pbg: 'alt' });
    expect(gemeindeStatus(198)).toMatchObject({ stufe: 'gegengeprueft', angaben: 150, pbg: 'alt' });
    expect(gemeindeStatus(295)).toMatchObject({ stufe: 'gegengeprueft', angaben: 144, pbg: 'alt' });
    expect(gemeindeStatus(230)).toMatchObject({ stufe: 'gegengeprueft', angaben: 131, pbg: 'neu' });
    expect(gemeindeStatus(191).stufe).toBe('nicht eingelesen');
  });

  it('die Tafel BZO kommt unverändert aus den Dateien', () => {
    expect(Object.keys(BZO).sort()).toEqual(['ZH:bülach', 'ZH:horgen', 'ZH:kloten', 'ZH:maur', 'ZH:stäfa', 'ZH:uster', 'ZH:winterthur']);
    expect(bzoFuer('ZH', 'Kloten')?.huelle?.mehrlaenge ?? BZO['ZH:kloten'].huelle?.zonen).toBeTruthy();
    // 1/3 der Mehrlänge übersteht JSON genau.
    const ml = Object.values(BZO['ZH:kloten'].huelle!.zonen).flatMap((z) => z.mehrlaenge ?? []);
    expect(ml.length).toBeGreaterThan(0);
    for (const r of ml) expect(r.anteil).toBe(1 / 3);
    expect(bzoFuer('ZH', 'Zürich')).toBeNull();
  });
});

describe('Abdeckung', () => {
  const zp = { ausnuetzungsziffer_max: 0.6, vollgeschosse_max: 3 };
  it('gegengeprüft nur für Zonen, die die Datei führt', () => {
    expect(abdeckung(62, 'W4')).toBe('gegengeprueft');
    expect(abdeckung(261, 'Q5a')).toBe('gegengeprueft');
    // Die Wohnzonen sind gelesen, aber nur für die Studie (bzo.ts, `nurStudie`); eine Zone ohne Angaben bleibt beim Zonenplan.
    expect(abdeckung(261, 'W4', zp)).toBe('gegengeprueft');
    expect(abdeckung(261, 'Z5', zp)).toBe('zonenplan');
    expect(abdeckung(261, 'K')).toBe('nichts');
  });
  it('ohne Bauordnung rechnet der Zonenplan, wenn er Ziffer und Geschosse oder Höhe nennt', () => {
    expect(zonenplanReicht(zp)).toBe(true);
    expect(zonenplanReicht({ baumassenziffer_max: 2, gebaeudehoehe_max: 11 })).toBe(true);
    expect(zonenplanReicht({ vollgeschosse_max: 3 })).toBe(false);
    expect(abdeckung(198, 'W2', zp)).toBe('zonenplan');
    expect(abdeckung(198, 'W2', {})).toBe('nichts');
  });
  it('Zahl fürs Cockpit', () => {
    expect(parzellenMitOrdnung([
      { bfs: 62, zone: 'W4', anzahl: 10 }, { bfs: 261, zone: 'Q3', anzahl: 5 },
      { bfs: 198, zone: 'W2', anzahl: 7, felder: zp }, { bfs: 198, zone: 'X', anzahl: 3 },
    ])).toEqual({ mit: 15, zonenplan: 7, gesamt: 25 });
  });
});
