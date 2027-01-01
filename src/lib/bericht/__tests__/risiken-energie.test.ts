import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { auftragRechnen, type Auftrag } from '@/components/architekt/plan';
import type { Flaeche } from '@/lib/architekt/geometrie';
import type { ZonenRegeln } from '@/lib/machbarkeit';
import { fall } from '@/lib/architekt/__tests__/faelle';
import { berichtModell, type Bericht } from '@/lib/bericht';
import { eingabeAusStudie } from '@/lib/bericht/eingabe';
import { bauzeit } from '@/lib/bericht/bauzeit';
import { BELEGUNG, dachflaechen, EIGENSTROM_W_M2, KWP_JE_M2 } from '@/lib/bericht/energie';

/** Lücken 4, 5 und 9 (docs/aui-learnings.md): Risikotafel, Energie, Terminband mit Bewilligung. */
const cache = new Map<string, Bericht>();
function bericht(name: 'lindengarten' | 'neubrunnen' | 'maurHang' | 'buelach' | 'lachen'): Bericht {
  if (!cache.has(name)) {
    let a: Auftrag;
    if (name === 'lachen') {
      const f = JSON.parse(readFileSync(join(__dirname, '../../architekt/__tests__/faelle/lachen-zuercherstrasse-16.json'), 'utf8'));
      const w2 = f.zonen[0].regeln;
      a = { lage: f.lage, zone: w2, dazu: [], zonen: f.zonen.map((z: { anteil: number; regeln: ZonenRegeln; umriss: Flaeche }) => ({ name: z.regeln.abkuerzung ?? '', anteil: z.anteil, gerechnet: z.regeln.bezeichnung === w2.bezeichnung, regeln: z.regeln, umriss: z.umriss })) };
    } else { const f = fall(name); a = { lage: f.lage, zone: f.zone, dazu: [] }; }
    const r = auftragRechnen(a);
    const { eingabe, luecken } = eingabeAusStudie({ studie: r.studie!, variante: null, zone: a.zone, reihen: null });
    cache.set(name, berichtModell({ studie: r.studie!, projekte: r.projekte, szenarien: r.szenarien, eingabe, luecken, datum: new Date('2026-12-19'), kalkulation: null }));
  }
  return cache.get(name)!;
}

describe('Risiken, Energie und Termine', () => {
  for (const name of ['lindengarten', 'neubrunnen', 'maurHang', 'buelach', 'lachen'] as const) {
    it(`${name}: Baugrund, Radon, Zufahrt, Näherbau und Einsprachen mit Umfang × Wahrscheinlichkeit und Quelle`, () => {
      const r = bericht(name).risiken;
      for (const t of ['Baugrund und Grundwasser', 'Radon', 'Baustellenzufahrt', 'Einsprachen']) expect(r.map(x => x.titel)).toContain(t);
      expect(r.some(x => x.titel === 'Näherbaurecht' || x.titel === 'Nachbarparzellen')).toBe(true);
      for (const x of r.filter(y => y.titel !== 'Fläche der Kalkulation')) { // diese Zeile stammt aus der Jury vom 19. Dezember, nicht aus den Regeln
        expect(x.quelle).toMatch(/Regel \d+/); expect(['gering', 'mittel', 'hoch']).toContain(x.umfang); }
      // Ohne Sondierung und ohne Radonkarte nie eine geschätzte Stufe.
      expect(r.find(x => x.titel === 'Radon')!.wahrscheinlichkeit).toBe('offen');
      // Eine Tiefgarage nennt der Satz nur, wo eine geplant ist (gedruckter Bericht, 1. Januar 2027: «Tiefgarage im Erdreich» bei neun Feldern im Freien).
      expect(/Tiefgarage/.test(r.find(x => x.titel === 'Radon')!.grund)).toBe((bericht(name).projekt?.garage?.unterirdisch ?? 0) > 0);
      expect(r.find(x => x.titel === 'Baugrund und Grundwasser')!.wahrscheinlichkeit).toBe('offen');
      // Lachen rechnet sieben Häuser, rund eine Minute: dieselbe Frist wie in dachplan.test.tsx.
    }, 900_000);
    it(`${name}: Energie mit PV aus der Dachfläche, Recht je Kanton`, () => {
      const b = bericht(name);
      const e = b.energie!;
      const d = dachflaechen(b.variante!);
      expect(e.pvKwp).toBeCloseTo(d.dach * BELEGUNG * KWP_JE_M2, 6);
      expect(e.zeilen.map(z => z.titel)).toEqual(['Wärme', 'Hülle', 'Photovoltaik', 'Sommer', 'Regenwasser']);
      if (b.studie.lage.kanton === 'SZ') {
        expect(e.pflichtKwp).toBeNull();
        expect(e.zeilen.every(z => !/ZH/.test(z.quelle))).toBe(true);
      } else expect(e.pflichtKwp).toBeCloseTo((d.ebf * EIGENSTROM_W_M2) / 1000, 6);
      // Richtwerte ohne Quelle stehen als solche da.
      expect(e.zeilen.find(z => z.titel === 'Photovoltaik')!.quelle).toMatch(/nicht nachgesehen/);
      expect(b.annahmen.some(a => a.titel === 'Energie' && a.wert === 'nicht geprüft')).toBe(false);
    });
  }

  it('Lachen ist Schwyz: keine Zürcher Energiepflicht', () => {
    expect(bericht('lachen').studie.lage.kanton).toBe('SZ');
  });

  it('Terminband: Baugesuch bis Baubeginn 8 Monate, Bewilligung 4 bis 6 Monate ohne Einsprachen', () => {
    const p = bauzeit({ wohnungen: 6, geschosse: 3, untergeschoss: true, sondernutzung: false, verfahrensrisiko: 'mittel' });
    const ein = p.balken.find(x => x.name === 'Baugesuch eingereicht')!;
    const bew = p.balken.find(x => x.art === 'bewilligung')!;
    expect(bew.name).toMatch(/ohne Einsprachen/);
    expect(bew.spanne).toEqual([Math.round(4 * 4.33), Math.round(6 * 4.33)]);
    expect(bew.risiko).toBe('mittel');
    const baubeginn = p.balken.find(x => x.art === 'bau')!.von;
    expect(baubeginn - ein.von).toBe(Math.round(8 * 4.33));
    const gp = bauzeit({ wohnungen: 6, geschosse: 3, untergeschoss: true, sondernutzung: true });
    expect(gp.balken.find(x => x.art === 'bewilligung')!.dauer).toBe(Math.round(9 * 4.33));
  });
});
