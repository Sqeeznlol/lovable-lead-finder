/** Befunde der Jury vom 19. Dezember (Stand 10ab496), je Befund ein Test. */
import { describe, expect, it } from 'vitest';
import { geschosseText } from '@/lib/bericht/geschosse';
import { freiTitel, rhQuelle } from '@/lib/architekt/projekt/stempel';
import { druckText } from '@/components/bericht/Seiten';

const haus = (zone: string, voll: number, attika = true) => ({ zone, geschosse: [...Array(voll).fill({ art: 'voll' }), ...(attika ? [{ art: 'attika' }] : [])] });

describe('Jury 19. Dezember', () => {
  it('Befund 1: auf einer Schwyzer Parzelle kein Zürcher Paragraph', () => {
    expect(rhQuelle('SZ')).not.toMatch(/PBG ZH|§ 304/);
    expect(rhQuelle('ZH')).toBe('PBG ZH § 304');
    expect(freiTitel('SZ')).toBe('Frei nach Art. 9 PBR');
    expect(freiTitel('ZH')).toMatch(/§ 255/);
  });
  it('Befund 2: Geschosse je Zone, nie das Höchste über alle (Lachen W2 2, WG3 3)', () => {
    const lachen = [haus('WG3', 3), ...Array(6).fill(haus('W2', 2))];
    expect(geschosseText(lachen)).toBe('W2: 2 Vollgeschosse und Attika, WG3: 3 Vollgeschosse und Attika');
    expect(geschosseText([haus('W3', 3), haus('W3', 3)])).toBe('3 Vollgeschosse und Attika');
    expect(geschosseText([haus('W2', 1, false)])).toBe('1 Vollgeschoss');
  });
  it('Befund 13: keine Werkstattsprache und keine Pfade im Druck', () => {
    expect(druckText('Entscheid (Rolle «visum»)')).toBe('Entscheid Preis');
    const t = druckText('Regel 110 (Sporthalle S. 10–11); docs/architekt-wissen-machbarkeit.md Z. 20 bis 22; Jurybericht Felsenrain');
    expect(t).not.toMatch(/docs\/|\.md|Regel \d|Sporthalle|Felsenrain/);
    expect(t).toContain('Wettbewerbsunterlagen S. 10–11');
  });
});

import { flaechenBezugRechnen } from '@/lib/bericht';
describe('Jury 19. Dezember, Befund 4: Wirtschaftlichkeit nennt ihre Fläche', () => {
  it('Lachen: CALC-Fläche gegen gezeichnete HNF, über 15 % rot', () => {
    const f = flaechenBezugRechnen(3180, 2528)!;
    expect(f.rot).toBe(true);
    expect(f.satz).toMatch(/3'180 m² Nutzfläche nach Praxisformel; die Grundrisse zeigen 2'528 m² HNF \(\+26 %\)/);
    expect(flaechenBezugRechnen(1000, 950)!.rot).toBe(false);
    expect(flaechenBezugRechnen(null, 950)).toBeNull();
  });
});
