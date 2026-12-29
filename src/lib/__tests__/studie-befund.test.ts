import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const { studieBefund } = createRequire(import.meta.url)('../../../tools/studie-befund.cjs') as {
  studieBefund: (x: { text: string; lageplan: boolean; erstes: number | null; alles: number | null }) => { notiz: string; fehler: string[] };
};
const FERTIG = 'Volumenstudie, ersetzt kein Baugesuch. Grundlagen: …';

describe('«Reiter prüfen» am Auitekt (28. Dezember: die Studie stand nach 60 Sekunden nicht da, und der Lauf blieb grün)', () => {
  it('steht das erste Haus rechtzeitig, ist es kein Fehler, und die Notiz nennt beide Zeiten', () => {
    expect(studieBefund({ text: FERTIG, lageplan: true, erstes: 8200, alles: 24000 })).toEqual({ notiz: 'gerechnet · Lageplan ja · erstes Haus nach 8.2 s, alles nach 24.0 s', fehler: [] });
  });
  it('erscheint sie nicht, ist es ein Fehler, auch wenn CALC dahinter dasteht', () => {
    for (const text of ['Calc You Later Kaufpreis', 'Auitekt rechnet Rechnet …', '']) expect(studieBefund({ text, lageplan: false, erstes: null, alles: null }).fehler).toHaveLength(1);
  });
  it('braucht das erste Haus über 30 Sekunden, steht das als eigener Fehler da', () => {
    expect(studieBefund({ text: FERTIG, lageplan: true, erstes: 30000, alles: 40000 }).fehler).toEqual([]);
    expect(studieBefund({ text: FERTIG, lageplan: true, erstes: 54000, alles: 60000 }).fehler).toEqual(['Auitekt zu langsam: erstes Haus nach 54.0 s, höchstens 30.0 s']);
  });
  it('wird sie nie fertig oder fehlt der Lageplan, ist es ein Fehler', () => {
    expect(studieBefund({ text: FERTIG, lageplan: true, erstes: 9000, alles: null }).fehler).toHaveLength(1);
    expect(studieBefund({ text: FERTIG, lageplan: false, erstes: 9000, alles: 9000 }).fehler).toEqual(['Auitekt ohne Lageplan']);
  });
  it('antwortet der Kanton nicht, sagt es die Seite: kein Fehler; bricht die Rechnung ab, schon', () => {
    expect(studieBefund({ text: 'Die Grundlagen fehlen Nochmals versuchen', lageplan: false, erstes: 3000, alles: 3000 }).fehler).toEqual([]);
    expect(studieBefund({ text: 'Die Studie liess sich nicht rechnen Nochmals versuchen', lageplan: false, erstes: 3000, alles: 3000 }).fehler).toHaveLength(1);
  });
  it('der Durchgang fragt diese Regeln und kennt keine Ausnahme mehr', () => {
    const t = readFileSync('tools/reiter-pruefen.cjs', 'utf8');
    expect(t).toContain("require('./studie-befund.cjs')");
    expect(t).toMatch(/concat\(befund\.fehler\)/);
    expect(t).not.toMatch(/kennt die Studie noch nicht/);
  });
});
