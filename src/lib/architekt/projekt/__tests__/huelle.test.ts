/**
 * Hülle wie gebaut (24. Dezember, Julian: «Fassade aus drei Kisten», Zeltdach über kleinem Attika): beim Satteldach
 * Lukarnen auf den Fensterachsen, zusammen höchstens ein Drittel der Fassadenlänge (Annahme), und ein Kamin über dem First.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { baurecht } from '@/lib/architekt/baurecht';
import { variante } from '@/lib/architekt/volumen';
import { bauprojekt } from '@/lib/architekt/projekt';
import { ansichten, LUKARNE_B, LUKARNEN_ANTEIL } from '@/lib/architekt/projekt/ansicht';
import { umgebungMessen } from '@/lib/architekt/umgebung';
import { hausformAusUmgebung } from '@/lib/architekt/projekt/hausform';

const D = join(__dirname, '..', '..', '__tests__');
const f = JSON.parse(readFileSync(join(D, 'faelle', 'staefa-bergstrasse-12.json'), 'utf8'));
const recht = baurecht(regelnAusZh(f.zone), 'ZH');
const form = hausformAusUmgebung(umgebungMessen(JSON.parse(readFileSync(join(D, 'umgebung', 'staefa.json'), 'utf8')), [76957]), true);

describe('Hülle wie gebaut, Stäfa Bergstrasse 12', () => {
  const v = variante(f.lage, recht, 'realistisch', {});
  if ('grund' in v) throw new Error(v.grund);
  const p = bauprojekt(v, { ...recht, hausform: form });
  if ('grund' in p) throw new Error(p.grund);
  const as = ansichten(p.haeuser[0], p.wand ?? 0.4, null);
  it('Satteldach mit Kamin über dem First an jeder Seite', () => {
    for (const a of as) {
      expect(a.dachform.art).toBe('sattel');
      if (a.dachform.art === 'sattel') expect(a.kamin!.z1).toBeCloseTo(a.dachform.first + 0.5, 2);
    }
  });
  it('Lukarnen nur an der Traufseite, höchstens ein Drittel der Länge, unter dem First', () => {
    const trauf = as.filter(a => a.dachform.art === 'sattel' && !a.dachform.giebel);
    expect(trauf.some(a => (a.lukarnen ?? []).length > 0)).toBe(true);
    for (const a of trauf) {
      expect((a.lukarnen ?? []).length * LUKARNE_B).toBeLessThanOrEqual(a.breite * LUKARNEN_ANTEIL + 1e-9);
      for (const l of a.lukarnen ?? []) if (a.dachform.art === 'sattel') expect(l.z1).toBeLessThan(a.dachform.first);
    }
    for (const a of as.filter(a => a.dachform.art === 'sattel' && a.dachform.giebel)) expect(a.lukarnen ?? []).toEqual([]);
  });
});
