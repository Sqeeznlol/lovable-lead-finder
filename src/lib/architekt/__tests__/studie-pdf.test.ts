/**
 * Befunde aus dem gedruckten Auitekt (Lachen, Parzelle 151, 19. Dezember, Julian: «richtig Horror, 0 Struktur»).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { auftragRechnen } from '@/components/architekt/plan';
import { szQuelle } from '@/lib/architekt/schwyz';
import { WAND_QUELLE } from '@/lib/architekt/projekt/wand';

const studie = readFileSync(join(__dirname, '../../../components/architekt/Studie.tsx'), 'utf8');

describe('Auitekt als PDF', () => {
  it('ein Knopf «PDF» führt zum Aui-Bericht, nie zum Ausdruck der Seite', () => {
    expect(studie).not.toMatch(/drucken\(/);
    expect(studie).not.toMatch(/Als PDF/);
    expect(studie).toMatch(/setBericht\(wert\)}>.*PDF<\/button>/);
    // Auch Strg+P und Cmd+P
    expect(studie).toMatch(/e\.key\.toLowerCase\(\) === 'p'/);
  });
  it('§ 255 PBG nur im Kanton Zürich', () => {
    expect(studie).toMatch(/lage\.kanton === 'ZH' && v\.innenFrei/);
  });
  it('WDV ZH ist in Schwyz eine Annahme', () => {
    const q = szQuelle(WAND_QUELLE.uwert);
    expect(q.art).toBe('Annahme');
    expect(q.text).toMatch(/^Annahme \(Zürcher Praxis\)/);
  });
  it('Druckstil: A4 quer ohne Browserkopf', () => {
    const css = readFileSync(join(__dirname, '../../../index.css'), 'utf8');
    expect(css).toMatch(/@page studie \{ size: A4 landscape; margin: 0; \}/);
  });
  it('Sonne am Wohnen, nicht an der Nordseite (vorher «Sonne 1 %»)', () => {
    const f = JSON.parse(readFileSync(join(__dirname, 'faelle', 'lachen-zuercherstrasse-16.json'), 'utf8'));
    const e = auftragRechnen({ lage: f.lage, zone: f.zonen[0].regeln, dazu: [], zonen: f.zonen.map((z: { regeln: { abkuerzung?: string }; anteil: number; umriss: unknown }) => ({ name: z.regeln.abkuerzung ?? '', anteil: z.anteil, gerechnet: true, regeln: z.regeln, umriss: z.umriss })) } as Parameters<typeof auftragRechnen>[0]);
    const alle = e.szenarien.flatMap(s => s?.szenarien ?? []);
    expect(alle.length).toBeGreaterThan(0);
    for (const a of alle) expect(a.sonne ?? 0).toBeGreaterThan(0.3);
    // Alle Szenarien von Lachen: rund vier Minuten Rechenzeit, neben anderen Läufen bis zwölf.
  }, 1_200_000);
});
