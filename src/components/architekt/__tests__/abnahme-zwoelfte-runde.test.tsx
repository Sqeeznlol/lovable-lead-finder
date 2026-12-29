/** Zwölfte unabhängige Abnahme (29. Dezember 2026): je Befund ein Test, der am Stand 0fb842c rot ist. */
import { jsPDF } from 'jspdf';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Fassadenschnitt } from '@/components/architekt/Fassadenschnitt';
import { weissUnter } from '@/components/architekt/planset';
import { empfohleneVariante } from '@/lib/architekt/projekt/stand';
import { offeneRegeln } from '@/lib/architekt/regeln';
import { WANDAUFBAUTEN } from '@/lib/architekt/projekt/wand';

describe('Planset: die Legende ist auf jeder Zeile lesbar', () => {
  it('jedes Rechteck unter einer Zeile ist weiss, auch ab der zweiten', () => {
    const doc = new jsPDF({ compress: false }); doc.setTextColor(60);
    weissUnter(doc, ['erste Zeile', 'zweite Zeile', 'dritte Zeile'], 20, 20, 4);
    // Die Füllfarbe, die im PDF beim Zeichnen jedes Rechtecks gilt.
    let farbe = ''; const unter: string[] = [];
    for (const z of doc.output().split('\n')) { if (/ (g|rg)$/.test(z)) farbe = z.trim(); if (/ re$/.test(z)) unter.push(farbe); }
    expect(unter).toHaveLength(3); for (const f of unter) expect(f).toMatch(/^1\.? g$|^1\.? 1\.? 1\.? rg$/);
  });
});

describe('Verkaufsfassung: Fassadenschnitt ohne Legende', () => {
  it('nur das Bild, keine Nummern ohne ihre Erklärung', () => {
    const mit = renderToStaticMarkup(<Fassadenschnitt w={WANDAUFBAUTEN.putz} geschosshoehe={3} />), nur = renderToStaticMarkup(<Fassadenschnitt nurBild w={WANDAUFBAUTEN.putz} geschosshoehe={3} />);
    expect(mit).toContain('aria-label="Positionen"'); expect(mit).toContain('data-pos=');
    expect(nur).toContain('data-schicht='); expect(nur).not.toMatch(/Positionen|Legende Baustoffe|data-pos=/);
  });
});

describe('Empfehlung: das Haus für die Parzelle', () => {
  const rechnung = (r: number, m: number, unterMin = { r: false, m: false }) => {
    const v = (art: string, u: boolean) => ({ art, titel: art, koerper: [], annahmen: [], bewertung: { gesamt: 70, werte: { freiraum: 0 }, mindest: { freiraum: 63 }, unter: u ? ['freiraum'] : [], saetze: { freiraum: 's' } } });
    const varianten = [v('realistisch', unterMin.r), v('maximal', unterMin.m)];
    const sz = (hnf: number, x: unknown) => ({ empfohlen: 'ruhig', zuerst: 'ruhig', szenarien: [{ id: 'ruhig', hnf, fassaden: [{ variante: x }] }] });
    return { studie: { varianten }, projekte: [null, null], szenarien: [sz(r, varianten[0]), sz(m, varianten[1])] } as never;
  };
  it('«Maximal» mit dem 2.8-fachen der Nutzfläche ist empfohlen, mit einem Zehntel mehr nicht', () => {
    expect(empfohleneVariante(rechnung(351, 980))?.art).toBe('maximal');
    expect(empfohleneVariante(rechnung(916, 1008))?.art).toBe('realistisch');
  });
  it('nicht, wenn es Mindestwerte der Jury verfehlt, die das andere hält', () => {
    expect(empfohleneVariante(rechnung(351, 980, { r: false, m: true }))?.art).toBe('realistisch');
  });
});

it('Stäfa: Art. 32 der Bauordnung nimmt die Verkehrsbaulinien für die Höhe aus, Kloten nicht', () => {
  const offen = (gemeinde: string) => offeneRegeln({ kuerzel: 'W2', gemeinde, fassung: 'alt', erlass: {} } as never).join(' ');
  expect(offen('Stäfa')).not.toContain('Verkehrsbaulinien'); expect(offen('Kloten')).toContain('Verkehrsbaulinien');
});
