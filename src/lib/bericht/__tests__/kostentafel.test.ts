import { describe, expect, it } from 'vitest';
import { bkp } from '../bkp';
import { kostentafel, MWST, BAUPREISINDEX, RESERVE } from '../kostentafel';

const zeilen = (hang: number, garage: boolean) =>
  bkp({ baukosten: 8_000_000, hnf: 1000, kosten: { grund: 7000, hang, zuerich: 0, klein: 0, jeM2: 7000 * (1 + hang), vonHand: false } }, garage);

describe('Kostentafel nach Stufe (Lücke 1)', () => {
  it('Kostenstellen ergeben genau die Baukosten aus CALC, die Reserve steht daneben', () => {
    const t = kostentafel(zeilen(0, false), { abbruch: 0, garage: false, hang: 0 })!;
    expect(t.stellen.reduce((s, z) => s + (z.betrag ?? 0), 0)).toBe(8_000_000);
    expect(t.summe).toBe(8_000_000);
    expect(t.reserve.betrag).toBe(8_000_000 * RESERVE);
    expect(t.total).toBe(8_400_000);
    expect(t.stellen.map(z => z.titel)).toEqual(['Gebäude', 'Umgebung', 'Baunebenkosten', 'Honorare']);
  });
  it('Studie ±25 %, Obergrenze = Total × 1.25', () => {
    const t = kostentafel(zeilen(0, false), { abbruch: 0, garage: false, hang: 0 })!;
    expect(t.band).toEqual([6_300_000, 10_500_000]);
    expect(t.obergrenze).toBe(10_500_000);
  });
  it('MWST und Index mit Stand und Quelle; Abbruch unter «nicht enthalten»', () => {
    const t = kostentafel(zeilen(0, false), { abbruch: 120_000, garage: false, hang: 0 })!;
    expect(t.mwst.betrag).toBe(Math.round(8_400_000 * MWST.satz));
    expect(t.mwst.quelle).toContain('ESTV');
    expect(t.index.titel).toContain(String(BAUPREISINDEX.wert));
    expect(t.index.quelle).toContain('BFS');
    expect(t.nichtEnthalten.find(z => z.titel.startsWith('Abbruch'))!.betrag).toBe(120_000);
    expect(t.davon.some(z => z.titel.startsWith('Honorar bis Bauprojekt'))).toBe(true);
  });
  it('Hang mit Tiefgarage: Zuschlag aus CALC in «davon», Projektschärfung nur als Risiko', () => {
    const t = kostentafel(zeilen(0.1, true), { abbruch: 0, garage: true, hang: 0.1 })!;
    expect(t.davon.some(z => z.titel.startsWith('Zuschlag Hang'))).toBe(true);
    expect(t.zuschlaege).toHaveLength(1);
    expect(t.total).toBe(t.summe + t.reserve.betrag!);
    expect(kostentafel(zeilen(0.1, false), { abbruch: 0, garage: false, hang: 0.1 })!.zuschlaege).toHaveLength(0);
  });
  it('jede Zeile hat eine Herkunft', () => {
    const t = kostentafel(zeilen(0.2, true), { abbruch: 0, garage: true, hang: 0.2 })!;
    for (const z of [...t.stellen, ...t.davon, t.reserve, ...t.zuschlaege, ...t.nichtEnthalten, t.mwst, t.index]) expect(z.quelle.length).toBeGreaterThan(5);
  });
  it('ohne Zeilen keine Tafel', () => expect(kostentafel([], { abbruch: 0, garage: false, hang: 0 })).toBeNull());
});
