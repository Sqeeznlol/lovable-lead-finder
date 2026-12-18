import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';

/** Das Anlegen von Formularen ist geschützt; im Repository steht nur der Prüfwert, nie der Schlüssel (18. Dezember). */
describe('Formular anlegen bei Meta', () => {
  it('verlangt den Schlüssel und legt nur Formulare der Seite HausChecker an', async () => {
    const q = readFileSync('api/meta-formular-anlegen.js', 'utf8');
    expect(q).toMatch(/const PRUEFWERT = '[0-9a-f]{64}';/);
    expect(q).toContain('/leadgen_forms');
    expect(q).not.toMatch(/\/ads\b|adcreatives|\/act_/);
    const { default: anlegen } = await import('../../../api/meta-formular-anlegen.js');
    const r = { code: 0, status(c: number) { r.code = c; return r; }, json() { return r; } };
    await anlegen({ method: 'POST', headers: { 'x-aurora-schluessel': 'falsch' }, body: '{}' }, r);
    expect(r.code).toBe(401);
  });
});
