/**
 * Der Aui-Bericht an den Prüffällen: er übernimmt CALC unverändert, jede neue Zahl ist gekennzeichnet,
 * und gedruckt stehen weder der Name aus Aurora noch ein Angebot da.
 */
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { auftragRechnen } from '@/components/architekt/plan';
import { bewerten } from '@/lib/calc';
import { standVon } from '@/lib/architekt/projekt/stand';
import { fall } from '@/lib/architekt/__tests__/faelle';
import { berichtModell, kernsatz, nachweisJeGeschoss, SEITEN, type Bericht } from '@/lib/bericht';
import { eingabeAusStudie } from '@/lib/bericht/eingabe';
import { geschossFaktor, preisliste } from '@/lib/bericht/preisliste';
import { bkp } from '@/lib/bericht/bkp';
import { bauzeit, bauWochen } from '@/lib/bericht/bauzeit';

// Eine ganze Studie je Fall: neben anderen Läufen dauert sie länger als die fünf Sekunden, die vitest sonst lässt.
vi.setConfig({ testTimeout: 240_000 });

const cache = new Map<string, Bericht>();
function bericht(name: 'lindengarten' | 'neubrunnen'): Bericht {
  if (cache.has(name)) return cache.get(name)!;
  const f = fall(name);
  const r = auftragRechnen({ lage: f.lage, zone: f.zone, dazu: [] });
  if (!r.studie) throw new Error(r.fehler ?? 'keine Studie');
  const { eingabe, luecken } = eingabeAusStudie({ studie: r.studie, variante: null, zone: f.zone, reihen: null });
  // CALC rechnet hier mit der gezeichneten Fläche: mit der doppelten der Formel zeigt der Bericht seit der elften Abnahme keinen Preis (abnahme-elfte-runde.test.tsx).
  const hand = { ...eingabe.hand, projektHnf: standVon(r as never)!.projekt!.flaechen.HNF };
  const b = berichtModell({ studie: r.studie, projekte: r.projekte, szenarien: r.szenarien, eingabe: { ...eingabe, hand }, luecken, kalkulation: null, datum: new Date('2026-12-19') });
  cache.set(name, b);
  return b;
}

describe('Aui-Bericht', () => {
  it('hat zwanzig Seiten in der Folge des Plans', () => {
    expect(SEITEN).toHaveLength(20);
    expect(SEITEN[0]).toBe('Titel');
    expect(SEITEN[1]).toBe('Kernaussage');
    expect(SEITEN[19]).toBe('Quellen');
  });

  for (const name of ['lindengarten', 'neubrunnen'] as const) {
    describe(name, () => {
      it('übernimmt die Bewertung aus CALC unverändert', () => {
        const b = bericht(name);
        expect(b.bewertung).toEqual(bewerten(b.eingabe));
        expect(b.bewertung.neubau).not.toBeNull();
      });

      it('Preisliste ergibt genau den Erlös aus CALC', () => {
        const b = bericht(name);
        expect(b.preise.length).toBeGreaterThan(0);
        expect(b.preise.reduce((s, z) => s + z.preis, 0)).toBe(Math.round(b.bewertung.neubau!.erloes));
      });

      it('Grobkosten nach BKP ergeben genau die Baukosten des Wegs, der den Preis bestimmt', () => {
        const b = bericht(name);
        const summe = b.kosten.reduce((s, z) => s + z.betrag, 0);
        expect(Math.abs(summe - b.weg!.baukosten)).toBeLessThan(1e-6);
      });

      it('Wirtschaftlichkeit: jede Zahl aus dem Weg, der den Preis bestimmt (Jury 19. Dezember, Lindengarten)', () => {
        const b = bericht(name);
        const w = b.weg!, bw = b.bewertung;
        const quelle = w.art === 'miete' ? bw.neubauMiete! : bw.neubau!;
        expect([w.baukosten, w.gewinn, w.landwert]).toEqual([quelle.baukosten, quelle.gewinn, quelle.landwert]);
        if (bw.massgebend === 'miete' || bw.massgebend === 'neubau') expect(w.art).toBe(bw.massgebend);
        // Die Rechnung geht auf: Wert − Baukosten − Abbruch − Gewinn = Landwert, und der Landwert ist der Wert, aus dem die Empfehlung kommt.
        expect(Math.abs(w.wert - w.baukosten - w.abbruch - w.gewinn - w.landwert)).toBeLessThan(1);
        if (bw.massgebend !== 'bestand') expect(w.landwert).toBe(bw.wert);
        // Landwert und Landwert je m² haben dasselbe Vorzeichen.
        if (b.landJeM2 != null) expect(Math.sign(b.landJeM2)).toBe(Math.sign(w.landwert));
      });

      it('die Mitte der Sensitivität ist der Wert aus CALC', () => {
        const b = bericht(name);
        expect(b.sensitivitaet!.feld[1][1]).toBe(b.bewertung.wert);
        expect(b.sensitivitaet!.baukosten[1]).toBe(b.bewertung.wert);
        // Mehr Preis bringt mehr, höhere Baukosten weniger.
        expect(b.sensitivitaet!.feld[1][2]!).toBeGreaterThanOrEqual(b.sensitivitaet!.feld[1][0]!);
        expect(b.sensitivitaet!.baukosten[2]!).toBeLessThanOrEqual(b.sensitivitaet!.baukosten[0]!);
      });

      it('jede Kennzahl der Kernaussage hat eine Herkunft', () => {
        const b = bericht(name);
        expect(b.kennzahlen.map(k => k.titel)).toEqual(['Wohnungen', 'Hauptnutzfläche', 'Kaufpreisempfehlung', 'Parkplätze']);
        for (const k of b.kennzahlen) {
          expect(['amtlich', 'berechnet', 'annahme']).toContain(k.herkunft.art);
          expect(k.herkunft.quelle.length).toBeGreaterThan(5);
        }
      });

      it('der Nachweis je Geschoss summiert die erreichte Ziffer', () => {
        const b = bericht(name);
        const v = b.variante!;
        if (v.ziffer.art === 'AZ') expect(Math.abs(b.nachweis.reduce((s, z) => s + z.anrechenbar, 0) - v.ziffer.erreicht)).toBeLessThan(1);
        expect(nachweisJeGeschoss(v).length).toBe(v.koerper.reduce((s, k) => s + k.geschosse.length, 0));
      });

      it('Kernsatz verkauft: Wohnungen, Fläche und Empfehlung, keine interne Sprache, gedruckt kein Vorname', () => {
        const b = bericht(name);
        expect(b.kernsatz).toMatch(/Wohnungen mit .* m² Hauptnutzfläche/);
        expect(b.kernsatz).not.toMatch(/Tim|rechteckigen|bringt die Studie|Befund/);
        expect(b.freigabe.find(f => f.titel === 'Preis')!.text).toMatch(/Kaufpreis nach Prüfung festzulegen/);
        expect(JSON.stringify([b.kernsatz, b.freigabe, b.annahmen, b.kennzahlen])).not.toMatch(/Aui-Bericht|Angebot(?!\.)/);
      });
    });
  }

  it('Geschossfaktor: Parterre günstiger, Attika am teuersten', () => {
    expect(geschossFaktor('Erdgeschoss')).toBeCloseTo(0.97);
    expect(geschossFaktor('2. Obergeschoss')).toBeCloseTo(1.02);
    expect(geschossFaktor('Attika')).toBeCloseTo(1.1);
    const w = (geschoss: string) => ({ nr: geschoss, haus: 'A', geschoss, zimmer: 3.5, raeume: [], hnf: 80, nnf: 8, vf: 5, balkon: 10, ausrichtung: [], fluchtweg: 10 });
    const p = preisliste([w('Erdgeschoss'), w('1. Obergeschoss'), w('Attika')], 3_000_001);
    expect(p.reduce((s, z) => s + z.preis, 0)).toBe(3_000_001);
    expect(p[2].preis).toBeGreaterThan(p[1].preis);
    expect(p[1].preis).toBeGreaterThan(p[0].preis);
  });

  it('BKP ohne Zuschläge bei Baukosten von Hand', () => {
    const z = bkp({ baukosten: 5_500_000, hnf: 724, kosten: { grund: 7597, hang: 0, zuerich: 0, klein: 0, jeM2: 7597, vonHand: true } }, false);
    expect(z.every(x => x.bkp !== 'Z')).toBe(true);
    expect(z.reduce((s, x) => s + x.betrag, 0)).toBe(5_500_000);
  });

  it('Bauzeit: ein Haus 52 Wochen, ab 48 Wohnungen 28 Monate, dazwischen wachsend', () => {
    expect(bauWochen(6)).toBe(52);
    expect(bauWochen(60)).toBe(Math.round(28 * 4.33));
    expect(bauWochen(30)).toBeGreaterThan(52);
    const p = bauzeit({ wohnungen: 6, geschosse: 4, untergeschoss: true, sondernutzung: false });
    expect(p.bauWochen).toBe(52);
    expect(p.balken.some(b => b.name === 'Gebäude dicht')).toBe(true);
  });

  it('Kernsatz ohne Variante', () => {
    expect(kernsatz({ variante: null, projekt: null, bewertung: bericht('lindengarten').bewertung })).toMatch(/kein Haus/);
  });

  it('kein Feld für Eigentümer in den Typen des Berichts', () => {
    for (const datei of ['index.ts', 'eingabe.ts', 'preisliste.ts', 'bkp.ts', 'bauzeit.ts', 'sensitivitaet.ts', 'fassung.ts']) {
      const text = readFileSync(join(__dirname, '..', datei), 'utf8');
      expect(text, datei).not.toMatch(/eigentuemer|owner/i);
    }
  });
});
