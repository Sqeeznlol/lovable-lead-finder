import { describe, expect, it } from 'vitest';
import { setzungKurz } from '@/lib/architekt/setzung-kurz';

describe('Ort-Tafel kurz (Lachen, 19. Dezember)', () => {
  const satz = 'Sonne und Strasse liegen beide im Süden: Treppenhaus an die Strasse.';
  const zeilen = [
    'Zugang von der Strasse im Südosten (49 m Grenze).',
    ...'ABCDEFG'.split('').flatMap((h, i) => [`W2, Haus ${h}: ${satz}`, `W2, Haus ${h}: dort am 20. März ${70 + i} % der Sonnenstunden.`]),
  ];
  const k = setzungKurz(zeilen);
  it('gleiche Sätze aller Häuser stehen einmal', () => {
    expect(k.allgemein).toEqual([zeilen[0]]);
    expect(k.gruppen).toHaveLength(2);
    expect(k.gruppen[0]).toMatchObject({ haeuser: 'W2, Haus A bis G', text: satz, zahlen: [] });
  });
  it('verschiedene Zahlen als Tabelle je Haus', () => {
    expect(k.gruppen[1].text).toBe('dort am 20. März … der Sonnenstunden.');
    expect(k.gruppen[1].zahlen.map(z => z.werte[0])).toEqual(['70 %', '71 %', '72 %', '73 %', '74 %', '75 %', '76 %']);
  });
});
