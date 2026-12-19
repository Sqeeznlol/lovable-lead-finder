/**
 * Julians PDF der Volumenstudie Lachen, Parzelle 151 (19. Dezember 2026, 28 Seiten): was die Gegenprüfung darin fand,
 * je Fehler ein Test. Der Fall selbst rechnet in lachen.test.ts; hier stehen die Regeln, die die Fehler verhindern.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ruhigVerdient } from '@/lib/architekt/projekt/szenarien';
import { befundeBuendeln, offenZusammenfassen, spanne } from '@/lib/architekt/projekt';
import { fassadenschnitt } from '@/lib/architekt/projekt/fassadenschnitt';
import { WANDAUFBAUTEN } from '@/lib/architekt/projekt/wand';
import { kantonsRecht } from '@/lib/architekt/projekt/katalog';
import { gezeichneteHnf, hausNamenVerschieben, hnfFuerSeite } from '@/lib/architekt/studie';
import { hauptseiteKlammer } from '@/lib/architekt/volumen';
import type { Befund } from '@/lib/architekt/projekt/typen';

const SUED = -Math.PI / 2, NORD = Math.PI / 2;

describe('Gegenprüfung von Julians PDF, Lachen', () => {
  it('«Ruhig» heisst nur, was ruhig ist: nicht mit 47 Zimmern an der Strasse und ohne Vergleich', () => {
    const r = { zimmerStrasse: 47 };
    expect(ruhigVerdient(r, [r])).toBe(false);
    const null0 = { zimmerStrasse: 0 };
    expect(ruhigVerdient(null0, [null0])).toBe(true);
    const wenig = { zimmerStrasse: 2 };
    expect(ruhigVerdient(wenig, [wenig, { zimmerStrasse: 10 }])).toBe(true);
    expect(ruhigVerdient(wenig, [wenig, { zimmerStrasse: 3 }])).toBe(false);
  });

  it('Schnitt A–A: senkrechte Wörter lesen von rechts (−90°), nie gespiegelt oder auf dem Kopf', () => {
    // Im PDF lasen «essartS» und «ressäweG» nur in der Textausgabe rückwärts: so gibt pdftotext gedrehte Schrift aus.
    // Das Bild (Seite 5) zeigt sie richtig. Gedreht wird nur um −90°, gespiegelt nie.
    const src = readFileSync(join(__dirname, '..', '..', '..', 'components', 'architekt', 'Schnitt.tsx'), 'utf8');
    const drehungen = [...src.matchAll(/rotate\((-?\d+)/g)].map(m => Number(m[1])).filter(w => w !== 45);
    expect(drehungen.length).toBeGreaterThan(0);
    expect(drehungen.every(w => w === -90)).toBe(true);
    expect(src).not.toMatch(/scale\(-|matrix\(-/);
  });

  it('Fassadenschnitt: unter einem Attika ist es der Dachrand vor dem Attika, nicht «OK Dachrand» des Hauses', () => {
    const mit = fassadenschnitt(WANDAUFBAUTEN.putz, 3, { geschosse: 3, kote: 408.01, attika: true });
    expect(mit.koten[0].text).toMatch(/^OK Dachrand vor dem Attika \+9\.31 = 417\.32 m ü\. M\.$/);
    const ohne = fassadenschnitt(WANDAUFBAUTEN.putz, 3, { geschosse: 3 });
    expect(ohne.koten[0].text).toMatch(/^OK Dachrand \+/);
  });

  it('eine Hauptnutzfläche je Seite: gezeichnet vor geschätzt', () => {
    const sz = { szenarien: [{ id: 'ruhig', hnf: 2819 }, { id: 'zimmer', hnf: 2900 }], empfohlen: 'ruhig' };
    expect(gezeichneteHnf(sz, { flaechen: { HNF: 2713 } })).toBe(2819);
    expect(gezeichneteHnf(null, { flaechen: { HNF: 2713 } })).toBe(2713);
    expect(gezeichneteHnf(null, null)).toBeNull();
    expect(hnfFuerSeite({ hnf: 3147 }, 2819)).toMatchObject({ wert: 2819, gezeichnet: true });
    expect(hnfFuerSeite({ hnf: 3147 }, null)).toMatchObject({ wert: 3147, gezeichnet: false });
  });

  it('Häuser heissen über alle Zonen A, B, … wie im Bauprojekt (kein «Haus H», das die Studie nicht kennt)', () => {
    expect(hausNamenVerschieben(['Haus A: x.', 'Haus G: y.', 'Die Häuser stehen.'], 0, 8)).toEqual(['Haus A: x.', 'Haus G: y.', 'Die Häuser stehen.']);
    expect(hausNamenVerschieben(['Das Haus: Grundriss.'], 7, 8)).toEqual(['Haus H: Grundriss.']);
    expect(hausNamenVerschieben(['Haus A: a.', 'Haus B: b.'], 3, 5)).toEqual(['Haus D: a.', 'Haus E: b.']);
    expect(hausNamenVerschieben(['Das Haus: allein.'], 0, 1)).toEqual(['Das Haus: allein.']);
  });

  it('«Was das Projekt offen lässt»: gleiche Sätze einmal, mit Wohnungen oder Häusern dahinter', () => {
    const zeilen = [
      'Haus A, A 1.OG-1: ohne Loggia: das Wohnen wäre sonst weniger als 3.00 m tief.',
      'Haus A, A 1.OG-4: ohne Loggia: das Wohnen wäre sonst weniger als 3.00 m tief.',
      'Haus A, A 1.OG-2: ohne Loggia: das Wohnen ist zu schmal.',
      ...'BCDEFGH'.split('').map(b => `Haus ${b}, ${b} 1.OG-1: ohne Loggia: das Wohnen wäre sonst weniger als 3.00 m tief.`),
      ...'BCDEFGH'.split('').map(b => `Haus ${b}, Das Treppenhaus reicht 3 m über den Rücksprung des Attikas: als Aufbau mit der Gemeinde klären.`),
      'Haus A, Treppenhaus und Lift reichen 3 m über den Rücksprung des Attikas: als Aufbau mit der Gemeinde klären.',
      ...'BCD'.split('').map(b => `Haus ${b}: die Terrasse des Attikas liegt am anderen Ende.`),
    ];
    const z = offenZusammenfassen(zeilen);
    expect(z).toEqual([
      'Ohne Loggia: das Wohnen wäre sonst weniger als 3.00 m tief (9 Wohnungen: A 1.OG-1, A 1.OG-4, B 1.OG-1, C 1.OG-1, D 1.OG-1, E 1.OG-1, F 1.OG-1, G 1.OG-1, H 1.OG-1).',
      'Haus A, A 1.OG-2: ohne Loggia: das Wohnen ist zu schmal.',
      'Haus B bis H: Das Treppenhaus reicht 3 m über den Rücksprung des Attikas: als Aufbau mit der Gemeinde klären.',
      'Haus A, Treppenhaus und Lift reichen 3 m über den Rücksprung des Attikas: als Aufbau mit der Gemeinde klären.',
      'Haus B bis D: die Terrasse des Attikas liegt am anderen Ende.',
    ]);
  });

  it('gleiche Befunde mit derselben Norm stehen einmal, mit den Häusern dahinter', () => {
    const q = { art: 'Norm' as const, text: 'HFA-Richtlinie WHA: vor Lifttüren und Hauseingang ebene Fläche mindestens 1.40 × 1.70 m' };
    const b: Befund[] = ['A', 'B', 'C'].map((h, i) => ({ regel: 'Hauseingang mit Vorplatz', hart: true, ok: true, ist: `Weg ${10 + i} m zur Strasse`, soll: 'an der Zugangsseite', quelle: q, wo: `Haus ${h}` }));
    b.push({ regel: 'Hauseingang mit Vorplatz', hart: true, ok: false, ist: 'kein Vorplatz', soll: 'an der Zugangsseite', quelle: q, wo: 'Haus D' });
    const g = befundeBuendeln(b);
    expect(g).toHaveLength(2);
    expect(g[0]).toMatchObject({ ok: true, ist: 'Weg 10 bis 12 m zur Strasse', soll: 'an der Zugangsseite', wo: 'Haus A, Haus B, Haus C' });
    expect(g[1]).toMatchObject({ ok: false, wo: 'Haus D' });
    expect(spanne(['0.7 % Gefälle', '1.5 % Gefälle', '0.6 % Gefälle'])).toBe('0.6 bis 1.5 % Gefälle');
    expect(spanne(['Haus A mit 3', 'Haus B mit 4'])).toBeNull();
  });

  it('über Eck bleibt die Sonnenseite die Hauptwohnseite: kein «wendet die Wohnseite nach Norden»', () => {
    expect(hauptseiteKlammer(SUED, { vorn: NORD, typ: 'ueberEck' })).toBe(' (Wohnen/Essen über Eck zur Sonne, die Zimmer nach Norden)');
    expect(hauptseiteKlammer(SUED, { vorn: NORD, typ: 'abgewandt' })).toMatch(/mit der Gemeinde klären/);
    expect(hauptseiteKlammer(SUED, { vorn: SUED, typ: 'sonne' })).toBe('');
  });

  it('Lift, Zugänglichkeit und Attika nach dem Recht des Kantons, nicht fest Zürich', () => {
    const zh = kantonsRecht('ZH'), sz = kantonsRecht('SZ');
    expect(zh.lift).toBe('§ 239b PBG ZH');
    expect(zh.attika).toBe('§ 292 PBG ZH');
    expect(zh.zugang5.text).toMatch(/^§ 239b PBG ZH/);
    expect(sz.attika).toBe('§ 60 Abs. 3 lit. c PBG Schwyz');
    expect(sz.zugang5.text).toMatch(/^§ 57 Abs\. 3 PBG Schwyz/);
    expect(`${sz.lift} ${sz.zugang.text} ${sz.zugang5.text}`).not.toMatch(/PBG ZH/);
    expect(kantonsRecht(undefined)).toEqual(zh);
    // Im Code steht kein Zürcher Paragraph mehr fest neben dem Lift oder dem Attika.
    const src = readFileSync(join(__dirname, '..', 'projekt', 'index.ts'), 'utf8');
    expect(src).not.toMatch(/§ 239b PBG|§ 292 PBG/);
  });
});
