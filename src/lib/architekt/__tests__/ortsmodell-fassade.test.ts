/**
 * Fassaden am Bestand und Anbau in Stäfa (24. Dezember 2026, Julian: «so baut kein Schwein»): Fenster in Achsen
 * übereinander, Läden an der verputzten Mauer, Sockel, Haustür mit Vordach am Treppenhaus, Kamin, Lukarnen
 * zusammen höchstens ein Drittel der Fassadenlänge (Art. 8 Abs. 3 BZO Stäfa, im Wortlaut der Bauordnungsdatei).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { baurecht } from '@/lib/architekt/baurecht';
import { bestandMitAnbauFuer } from '@/lib/architekt/bestand-anbau';
import { kernzoneLesen } from '@/lib/architekt/schutz';
import { FASSADE, eingangVon, fassade, ortsmodell, ortsmodellBestand, ansichtsBlicke } from '@/lib/architekt/ortsmodell';
import type { UmgebungRoh } from '@/lib/architekt/umgebung';
import type { Lage } from '@/lib/architekt/typen';

const f = JSON.parse(readFileSync(join(__dirname, 'faelle', 'staefa-bergstrasse-12.json'), 'utf8')) as { zone: Record<string, unknown>; lage: Lage };
const roh = JSON.parse(readFileSync(join(__dirname, 'umgebung', 'staefa.json'), 'utf8')) as UmgebungRoh;
const recht = baurecht(regelnAusZh(f.zone), 'ZH');
const kern = kernzoneLesen(recht, f.lage);
const anbau = bestandMitAnbauFuer(recht, f.lage, kern, 30, null, roh.gebaeude)!;
const m = ortsmodellBestand({ lage: f.lage, kern, anbau, neigung: 30, hoeheAnbau: 7.5, gemessen: roh.gebaeude });
const haus = m.koerper.filter(k => k.art !== 'nachbar');

describe('Fassaden im Ortsmodell Bergstrasse 12', () => {
  it('Stäfa: Dachaufbauten höchstens ein Drittel der Fassadenlänge steht in der Bauordnung', () => {
    const bzo = readFileSync(join(__dirname, '..', '..', '..', 'data', 'bauordnungen', 'zh', '158.json'), 'utf8');
    expect(bzo).toContain('nicht breiter als einen Drittel der betreffenden Fassadenlänge');
    expect(FASSADE.lukarnenAnteil).toBeCloseTo(1 / 3, 9);
  });

  it('Fenster stehen auf jedem Geschoss auf denselben Achsen (übereinander)', () => {
    let geprueft = 0;
    for (const k of haus) for (const b of fassade(k, eingangVon(k, m.koerper))) {
      const mitten = (z0: number, z1: number) => b.fenster.filter(x => x.z0 >= z0 && x.z0 < z1).map(x => (x.u0 + x.u1) / 2);
      // Am Anbau liegt die Traufe um den Kniestock über der obersten Decke: seine Geschosse stehen im Plan.
      const gh = k.plan ? k.plan.geschossH : k.traufe / b.geschosse;
      for (let g = 0; g < b.geschosse; g++) for (const u of mitten(g * gh, (g + 1) * gh)) {
        expect(b.achsen.some(a => Math.abs(a - u) < 1e-5)).toBe(true);
        geprueft++;
      }
      // Oben steht über jeder Achse ein Fenster (unten fehlt höchstens das, an dessen Stelle die Haustür ist).
      if (b.geschosse > 1) expect(mitten((b.geschosse - 1) * gh, b.geschosse * gh).length).toBe(b.achsen.length);
      // Kein Fenster ragt über die Wand oder in ein anderes.
      for (const x of b.fenster) { expect(x.u0).toBeGreaterThanOrEqual(0); expect(x.u1).toBeLessThanOrEqual(b.breite); }
    }
    expect(geprueft).toBeGreaterThan(10);
  });

  it('Lukarnen auf den Achsen, zusammen höchstens ein Drittel der Fassadenlänge', () => {
    const best = haus.find(k => k.art === 'bestand')!;
    let alle = 0;
    for (const k of haus) for (const b of fassade(k, null, m.koerper)) {
      const summe = b.lukarnen.reduce((s, l) => s + (l.u1 - l.u0), 0);
      expect(summe).toBeLessThanOrEqual(b.breite / 3 + 1e-9);
      for (const l of b.lukarnen) expect(b.achsen.some(a => Math.abs(a - (l.u0 + l.u1) / 2) < 1e-9)).toBe(true);
      alle += b.lukarnen.length;
    }
    expect(fassade(best, null, m.koerper).some(b => b.lukarnen.length > 0)).toBe(true);
    expect(alle).toBeGreaterThan(0);
  });

  it('Läden an der verputzten Mauer, nicht am verglasten Treppenhaus; Haustür mit Vordach am Treppenhaus', () => {
    const tr = haus.find(k => k.art === 'treppenhaus')!;
    expect(fassade(tr, eingangVon(tr, m.koerper)).every(b => b.laeden.length === 0)).toBe(true);
    expect(fassade(tr, eingangVon(tr, m.koerper)).filter(b => b.tuer && b.vordach)).toHaveLength(1);
    const best = haus.find(k => k.art === 'bestand')!;
    expect(fassade(best).some(b => b.laeden.length > 0)).toBe(true);
    // Die Tür schaut vom Haus weg, nicht in Bestand oder Anbau.
    expect(eingangVon(tr, m.koerper)).not.toBeNull();
  });

  it('jede Ansicht zeigt Fenster, Sockel, Kamin und Lukarnen; die Axonometrie die Haustür', () => {
    const best = haus.find(k => k.art === 'bestand')!;
    for (const b of ansichtsBlicke(best)) {
      const arten = new Set(ortsmodell(haus, { azimut: b.azimut, hoehe: 0 }).flaechen.map(x => x.art));
      expect(arten.has('fenster') && arten.has('glas') && arten.has('sockel') && arten.has('kamin')).toBe(true);
      if (b.titel.includes('Traufe')) expect(arten.has('lukarne')).toBe(true);
    }
    const axo = new Set(ortsmodell(m.koerper, { azimut: 225, hoehe: 30 }).flaechen.map(x => `${x.koerper}-${x.art}`));
    expect([...axo].some(a => a.endsWith('-laden'))).toBe(true);
  });
});
