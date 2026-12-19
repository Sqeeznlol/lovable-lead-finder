/**
 * Prüffall Kanton Schwyz: Zürcherstrasse 16, Lachen, Parzelle 151 (EGRID CH667853931522), am 19. Dezember 2026 bei
 * geodienste.ch geholt und gekürzt. Abgeglichen mit dem ÖREB-Auszug des Kantons: 6'820 m², Wohnzone 2 5'352 m²
 * (78.5 %), Wohngewerbezone 3 1'199 m² (17.6 %), Uferschutzzone 269 m² (3.9 %).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { auftragRechnen } from '@/components/architekt/plan';
import { baurecht } from '@/lib/architekt/baurecht';
import { lcsfAlsZh, resfAlsZh } from '@/lib/architekt/schwyz-daten';
import { fnzBeiGeschossen, variante as volumenVariante } from '@/lib/architekt/volumen';
import { PBR_LACHEN, regelnAusSz, szKantonalerAbstand, szKuerzel, szQuelle, szText } from '@/lib/architekt/schwyz';
import { fassungStimmt, oerebSzHolen, oerebSzLesen } from '@/lib/architekt/oereb-sz';
import { OerebSzInhalt } from '@/components/architekt/OerebSz';
import { hauptvariante } from '@/lib/architekt/studie';
import { abstandStrecken, enthaelt, flaecheMass } from '@/lib/architekt/geometrie';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { bodenAus, parzelleAus } from '@/lib/architekt/lage';
import type { ZonenRegeln } from '@/lib/machbarkeit';
import type { Lage, Variante } from '@/lib/architekt/typen';
import type { Flaeche } from '@/lib/architekt/geometrie';
import { zielAdresse } from '../../../../api/oereb-sz.js';

const f = JSON.parse(readFileSync(join(__dirname, 'faelle', 'lachen-zuercherstrasse-16.json'), 'utf8')) as {
  kanton: string; gemeinde: string; zonen: { regeln: ZonenRegeln; anteil: number; umriss: Flaeche }[]; lage: Lage;
};
const w2 = f.zonen[0].regeln;
// Studie, Projekte und Szenarien zusammen brauchen einige Sekunden: einmal gerechnet für alle Tests.
let ergebnis: ReturnType<typeof auftragRechnen>;
const rechnen = () => ergebnis;
const rechnenJetzt = () => auftragRechnen({ lage: f.lage, zone: w2, dazu: [], zonen: f.zonen.map(z => ({ name: z.regeln.abkuerzung ?? '', anteil: z.anteil, gerechnet: z.regeln.bezeichnung === w2.bezeichnung, regeln: z.regeln, umriss: z.umriss })), ohneSzenarien: true });

describe('Lachen SZ, Parzelle 151', () => {
  beforeAll(() => { ergebnis = rechnenJetzt(); }, 120000);

  it('Parzelle und Zonen wie im ÖREB-Auszug', () => {
    expect(f.lage.kanton).toBe('SZ');
    expect(f.lage.parzelle.nummer).toBe('151');
    expect(f.lage.parzelle.egrid).toBe('CH667853931522');
    expect(f.lage.parzelle.flaeche).toBe(6820);
    expect(f.zonen.map(z => [z.regeln.bezeichnung, Math.round(z.anteil * 6820)])).toEqual([['Wohnzone 2', 5352], ['Wohngewerbezone 3', 1199], ['Uferschutzzone', 269]]);
    expect(f.zonen.map(z => z.regeln.bauzone)).toEqual([true, true, false]);
    expect(JSON.stringify(f)).not.toMatch(/eigent/i);
  });

  it('Zonenplan: Kürzel, BGZ und FNZ aus dem PBR, Verkehr und Gewässer keine Bauzone', () => {
    expect(szKuerzel('Wohnzone 2')).toBe('W2');
    expect(szKuerzel('Wohngewerbezone 3')).toBe('WG3');
    const wg3 = regelnAusSz({ typ_kommunal_bezeichnung: 'Wohngewerbezone 3', hauptnutzung_code: 13 }, 'Lachen');
    expect([wg3.vollgeschosse, wg3.uez, wg3.az]).toEqual([3, 0.4, 1.2]);
    expect(regelnAusSz({ typ_kommunal_bezeichnung: 'Verkehrsflächen innerhalb Bauzone', hauptnutzung_code: 17 }, 'Lachen').bauzone).toBe(false);
    expect(regelnAusSz({ typ_kommunal_bezeichnung: 'Gewässer', hauptnutzung_code: 19 }, 'Lachen').bauzone).toBe(false);
    // Andere Gemeinde: nicht eingelesen, keine Ziffer.
    expect(regelnAusSz({ typ_kommunal_bezeichnung: 'Wohnzone 2', hauptnutzung_code: 11 }, 'Altendorf').az).toBeNull();
  });

  it('Abstand: mindestens 5 m (Art. 7 PBR), kantonal halbe Gebäudehöhe, mindestens 3 m (§ 60 PBG)', () => {
    expect(szKantonalerAbstand(4)).toBe(3);
    expect(szKantonalerAbstand(9)).toBe(4.5);
    const r = baurecht(w2, 'SZ', 'Lachen');
    expect(r.grundabstand.wert).toBe(5);
    expect(r.grundabstandGross).toBeNull(); // 150 % von 3 m = 4.5 m < 5 m
    expect(r.mehrlaenge).toEqual([expect.objectContaining({ ab: 20, anteil: 0.25, zuschlagHoechstens: 4 })]);
    // Die FNZ selbst, auf die Innengrundfläche (Art. 11 Abs. 1 PBR), nicht FNZ × BGZ auf die Geschossfläche.
    expect(r.ziffer).toMatchObject({ art: 'AZ', wert: 0.3, grundflaeche: true });
    expect(r.ziffer!.herkunft.quelle).toMatch(/Art\. 11 Abs\. 1/);
    expect(r.ueberbauung).toBeNull();
    expect(r.vollgeschosse?.wert).toBe(2);
    expect(r.strasse.herkunft.art).toBe('annahme');
    expect(r.offen.join(' ')).toMatch(/Strassengesetz/);
    const wg3 = baurecht(regelnAusSz({ typ_kommunal_bezeichnung: 'Wohngewerbezone 3', hauptnutzung_code: 13 }, 'Lachen'), 'SZ', 'Lachen');
    expect(wg3.grundabstand.wert).toBe(5);
    expect(wg3.grundabstandGross?.wert).toBe(6.75); // 150 % von 4.5 m bei 9 m Gebäudehöhe
    expect(wg3.grundabstandGross?.herkunft.art).toBe('annahme');
    expect(wg3.mehrlaenge).toEqual([]); // nur in den Wohnzonen
  });

  it('Zürich bleibt Zürich', () => {
    const r = baurecht({ ...w2, abkuerzung: 'W2', quelle: 'kanton' }, 'ZH', 'Kloten');
    expect(r.erlass?.titel ?? '').not.toMatch(/Lachen/);
  });

  it('Baufeld: Uferschutzzone mit 1.50 m gesperrt, kein Zürcher Uferstreifen, Zonengrenze geschnitten', () => {
    const e = rechnen();
    expect(e.fehler).toBeNull();
    const s = e.studie!;
    const titel = s.feld.abzuege.map(a => a.titel);
    expect(titel).toContain('Uferschutzzone mit 1.50 m Zonengrenzabstand');
    expect(titel).toContain('Zonengrenze zur Wohngewerbezone 3 (1.50 m)');
    expect(titel).toContain('Zonengrenze zur Wohnzone 2 (1.50 m)');
    expect(s.feld.abzuege.find(a => a.titel === 'Zonengrenze zur Wohnzone 2 (1.50 m)')?.herkunft.quelle).toMatch(/§ 67a Abs\. 1 PBG Schwyz/);
    expect(titel).not.toContain('Uferstreifen am Gewässer');
    expect(s.feld.m2).toBeGreaterThan(4500);
    expect(s.feld.m2).toBeLessThan(5200);
  });

  it('Zonen im Prüffall mit ihrem Umriss: Flächen wie im ÖREB-Auszug', () => {
    expect(f.zonen.map(z => Math.round(flaecheMass(z.umriss)))).toEqual([5352, 1199, 269].map(x => expect.closeTo(x, -1)));
  });

  it('Baurecht: höchstens 3 Wohneinheiten je Baute in der W2 (Art. 19 Abs. 3), WG3 wie W3, WG2 wie W2 als Lesart', () => {
    const r = baurecht(w2, 'SZ', 'Lachen');
    expect(r.wohneinheitenJeBaute).toMatchObject({ wert: 3, herkunft: { art: 'amtlich' } });
    expect(r.wohneinheitenJeBaute!.herkunft.quelle).toMatch(/Art\. 19 Abs\. 3/);
    const zone = (b: string, c: number) => baurecht(regelnAusSz({ typ_kommunal_bezeichnung: b, hauptnutzung_code: c }, 'Lachen'), 'SZ', 'Lachen');
    expect(zone('Wohngewerbezone 3', 13).wohneinheitenJeBaute).toBeNull();
    expect(zone('Wohngewerbezone 3', 13).hinweise.join(' ')).toMatch(/wie die W3, wo Reiheneinfamilienhäuser und Wohnblöcke die Regel/);
    expect(zone('Wohngewerbezone 2', 13).wohneinheitenJeBaute).toMatchObject({ wert: 3, herkunft: { art: 'annahme' } });
    expect(zone('Wohnzone 1', 11).wohneinheitenJeBaute?.wert).toBe(2);
    expect(zone('Wohnzone 3', 11).wohneinheitenJeBaute).toBeNull();
  });

  it('Je Zone eigene Ziffer und eigenes Baufeld, Summe beider Zonen (Art. 19 Abs. 4, Art. 20 Abs. 3, Art. 11 PBR)', () => {
    const s = rechnen().studie!;
    const vs = s.varianten.filter((v): v is Variante => !('grund' in v));
    expect(vs.map(v => v.art)).toEqual(['realistisch', 'villen', 'verdichtet']);
    for (const v of vs) {
      expect(v.teile!.map(t => t.kuerzel)).toEqual(['W2', 'WG3']);
      const [tw, tg] = v.teile!;
      const plus = v.art === 'verdichtet' ? 0.1 : 0;
      expect(tw.flaeche).toBeCloseTo(5352, 0);
      // Innengrundfläche: W2 0.30 × 5'352 = 1'605.6 m², verdichtet 0.40 × 5'352 = 2'140.8 m² (Art. 11 Abs. 1, Art. 13).
      expect(tw.zulaessig).toBeCloseTo(5352 * (0.3 + plus), 0);
      expect(tg.flaeche).toBeCloseTo(1199, 0);
      // WG3 0.40 × 1'199 = 479.6 m², verdichtet 0.50 × 1'199 = 599.5 m².
      expect(tg.zulaessig).toBeCloseTo(1199 * (0.4 + plus), 0);
      // Je Haus zählt die Innengrundfläche einmal, die Geschossfläche darüber ist frei bis zur BGZ.
      expect(tw.innen).toBeGreaterThan(tw.erreicht * 2 - 1);
      expect(v.ziffer.grundflaeche).toBe(true);
      for (const t of v.teile!) expect(t.erreicht).toBeLessThanOrEqual(t.zulaessig + 0.5);
      expect(v.ziffer.zulaessig).toBeCloseTo(tw.zulaessig + tg.zulaessig, 0);
      expect(v.ziffer.erreicht).toBeCloseTo(tw.erreicht + tg.erreicht, 0);
      expect(v.ziffer.flaeche).toBeCloseTo(5352 + 1199, 0);
      // Jedes Haus steht in seiner Zone, 1.50 m von der Grenze zur anderen (§ 67a Abs. 1 PBG Schwyz).
      for (const k of v.koerper) {
        const andere = f.zonen.find(z => z.regeln.abkuerzung !== k.zone && z.regeln.bauzone)!.umriss;
        const ring = k.geschosse[0].umriss;
        const kantenAndere = andere.flatMap(p => p.flatMap(r => r.map((a, i) => [a, r[(i + 1) % r.length]] as const)));
        const kantenHaus = ring.map((a, i) => [a, ring[(i + 1) % ring.length]] as const);
        const d = Math.min(...kantenHaus.flatMap(([a, b]) => kantenAndere.map(([c, e]) => abstandStrecken(a, b, c, e))));
        expect(d).toBeGreaterThanOrEqual(1.5);
        expect(enthaelt(andere, k.mitte)).toBe(false);
      }
      // Zwischen Häusern verschiedener Zonen auf demselben Grundstück die Summe der Grenzabstände, je mindestens 5 m
      // (§ 63 Abs. 3 PBG Schwyz, Art. 7 Abs. 1 PBR).
      const ringe = (zone: string) => v.koerper.filter(k => k.zone === zone).map(k => k.geschosse[0].umriss);
      for (const a of ringe('W2')) for (const b of ringe('WG3')) {
        const ka = a.map((p, i) => [p, a[(i + 1) % a.length]] as const), kb = b.map((p, i) => [p, b[(i + 1) % b.length]] as const);
        expect(Math.min(...ka.flatMap(([p, q]) => kb.map(([r, t]) => abstandStrecken(p, q, r, t))))).toBeGreaterThanOrEqual(10);
      }
    }
    expect(s.grundlagen[0]).toMatch(/Kantons Schwyz/);
    expect(s.grundlagen.join(' ')).not.toMatch(/Zürich/);
    expect(JSON.stringify(vs.map(v => v.pruefen))).not.toMatch(/§ 271 PBG\)/);
  });

  it('Realistisch: in der W2 nur Häuser mit höchstens 3 Wohnungen, die Empfehlung', () => {
    const s = rechnen().studie!;
    const real = s.varianten.find(v => v.art === 'realistisch') as Variante;
    expect(real.titel).toBe('Mehr kleinere Häuser');
    expect(hauptvariante(s)?.art).toBe('realistisch');
    expect(real.vorbehalt).toBeUndefined();
    const w2h = real.koerper.filter(k => k.zone === 'W2');
    expect(w2h.length).toBeGreaterThanOrEqual(5);
    for (const k of w2h) {
      expect(k.wohnungenHoechstens).toBe(3);
      expect(k.laenge).toBeLessThanOrEqual(15 + 1e-6);
      expect(k.tiefe).toBeLessThanOrEqual(12 + 1e-6);
    }
    const gross = real.annahmen.find(a => a.titel === 'Häuser mit wenigen Wohnungen')!;
    expect(gross.herkunft.art).toBe('annahme');
    expect(gross.herkunft.quelle).toMatch(/verstellbar: das Reglement begrenzt die Wohneinheiten, nicht die Grösse/);
    const p = rechnen().projekte[0];
    if ('grund' in p) throw new Error(p.grund);
    for (const h of p.haeuser.filter(x => x.koerper.zone === 'W2')) {
      expect(new Set(h.grundrisse.flatMap(g => g.wohnungen.map(w => w.nr))).size).toBeLessThanOrEqual(3);
      expect(h.grundrisse[0].kerne.every(c => !c.lift)).toBe(true);
    }
    const we = p.befunde.find(b => b.regel === 'W2: in der Regel höchstens 3 Wohneinheiten je Baute')!;
    expect(we).toMatchObject({ ok: true, hart: true });
    expect(we.quelle.text).toMatch(/Art\. 19 Abs\. 3/);
    expect(p.befunde.find(b => b.regel.startsWith('Gestaltungsplanpflicht'))?.ok).toBe(true);
    expect(p.befunde.some(b => b.regel === 'Abstellplätze 1.5 je Wohnung')).toBe(true);
  });

  it('Wenige grosse Villen: höchstens 3 Wohnungen je Haus, grösser als 15 × 12 m, ohne Vorbehalt', () => {
    const e = rechnen();
    const v = e.studie!.varianten.find(x => x.art === 'villen') as Variante;
    expect(v.titel).toBe('Wenige grosse Villen');
    expect(v.vorbehalt).toBeUndefined();
    const w2h = v.koerper.filter(k => k.zone === 'W2');
    expect(w2h.length).toBeGreaterThanOrEqual(3);
    expect(w2h.length).toBeLessThan((e.studie!.varianten.find(x => x.art === 'realistisch') as Variante).koerper.filter(k => k.zone === 'W2').length);
    for (const k of w2h) { expect(k.wohnungenHoechstens).toBe(3); expect(Math.max(k.laenge, k.tiefe)).toBeLessThanOrEqual(20 + 1e-6); }
    expect(w2h.some(k => k.laenge * k.tiefe > 15 * 12 + 1)).toBe(true);
    // Nie über die FNZ: 0.30 × 5'352 = 1'605.6 m² Innengrundfläche.
    expect(v.teile![0].erreicht).toBeLessThanOrEqual(1605.6 + 0.5);
    const p = e.projekte[1];
    if ('grund' in p) throw new Error(p.grund);
    expect(p.variante).toBe('villen');
    expect(p.befunde.find(b => b.regel === 'W2: in der Regel höchstens 3 Wohneinheiten je Baute')).toMatchObject({ ok: true, hart: true });
  });

  it('Verdichtete Bauweise (Art. 13): FNZ + 0.1, Gebäudegruppen, immer unter Vorbehalt, keine Empfehlung', () => {
    const e = rechnen();
    const v = e.studie!.varianten.find(x => x.art === 'verdichtet') as Variante;
    expect(v.titel).toBe('Verdichtete Bauweise (Art. 13)');
    expect(v.vorbehalt).toMatch(/Einfamilienhauscharakter/);
    expect(v.vorbehalt).toMatch(/mindestens fünf Wohneinheiten mit drei und mehr Zimmern/);
    expect(v.vorbehalt).toMatch(/keine Empfehlung/);
    expect(v.vorbehalt).not.toMatch(/Gestaltungsplan/);
    expect(v.ziffer.bonusText).toMatch(/Art\. 28 Abs\. 1 lit\. c/);
    expect(hauptvariante({ ...e.studie!, varianten: [v] })).toBeNull();
    const p = e.projekte[2];
    if ('grund' in p) throw new Error(p.grund);
    const fuenf = p.befunde.find(b => b.regel.startsWith('Verdichtete Bauweise: mindestens fünf'))!;
    expect(fuenf.quelle.text).toMatch(/Art\. 13 Abs\. 2/);
    expect(fuenf.ok).toBe(p.wohnungen.filter(w => w.zimmer >= 3).length >= 5);
    expect(p.befunde.find(b => b.regel.startsWith('Verdichtete Bauweise: kein Strassenzug'))).toMatchObject({ ok: false, hart: false });
    expect(p.befunde.find(b => b.regel === 'W2: in der Regel höchstens 3 Wohneinheiten je Baute')).toMatchObject({ ok: true, hart: false });
    // Die alte Aussage «Bonus nur mit Gestaltungsplan» steht nirgends mehr.
    const r = baurecht(w2, 'SZ', 'Lachen');
    expect(r.hinweise.join(' ')).toMatch(/Verdichtete Bauweise \(Art\. 13 PBR Lachen\)/);
    expect(r.hinweise.join(' ')).not.toMatch(/nur als Variante mit Gestaltungsplan/);
  });

  it('WG3: Baufeld nur mit belegten Abzügen; die W2-Häuser nehmen ihm das Land an der Zonengrenze nicht', () => {
    const v = rechnen().studie!.varianten.find(x => x.art === 'realistisch') as Variante;
    const tg = v.teile![1];
    // Ohne die Häuser der W2: 749 m² mit 5 m zu Grenzen und Strasse, 682 m² mit 1.50 m (+ 10 cm) zur Zonengrenze.
    // Seit die W2-Häuser in Reihen stehen (19. Dezember, Setzung), reicht die vorderste Reihe an die Zonengrenze: das
    // Baufeld der WG3 verliert 54 m² (628 m²), die W2 gewinnt 99 m² Innengrundfläche, die WG3 verliert 20 m².
    expect(tg.baufeldM2).toBeGreaterThan(600);
    expect(tg.baufeldM2).toBeLessThan(700);
    const titel = v.baufeld.abzuege.map(a => `${a.titel}: ${a.herkunft.art}`);
    expect(titel).toContain('Abstand zu Strassen und Wegen ohne Baulinie: annahme');
    // Die WG3 hat keine Grenze der Wohneinheiten: Art. 20 Abs. 2 sinngemäss gelesen wie W3 (Lesart).
    expect(baurecht(regelnAusSz({ typ_kommunal_bezeichnung: 'Wohngewerbezone 3', hauptnutzung_code: 13 }, 'Lachen'), 'SZ', 'Lachen').wohneinheitenJeBaute).toBeNull();
  });

  it('Julians PDF: Häuser der Studie heissen wie im Bauprojekt, Attika und Lift nach Schwyzer Recht', () => {
    const s = rechnen().studie!;
    for (const [i, v] of s.varianten.entries()) {
      if ('grund' in v) continue;
      const p = rechnen().projekte[i];
      const inSetzung = new Set((v.setzung ?? []).map(x => /^(?:[A-Z0-9]+, )?(Haus [A-Z]|Das Haus):/.exec(x)?.[1]).filter(Boolean));
      if (!('grund' in p) && v.koerper.length > 1) {
        expect(inSetzung.has('Das Haus')).toBe(false);
        for (const n of inSetzung) expect(p.haeuser.map(h => h.name).concat(v.koerper.map((_, k) => `Haus ${'ABCDEFGHIJKLMNOP'[k]}`))).toContain(n);
        expect(inSetzung.size).toBe(v.koerper.length);
      }
      if ('grund' in p) continue;
      expect(p.befunde.find(b => b.regel === 'Treppenhaus im Attika')?.quelle.text ?? '').not.toMatch(/§ 292/);
      expect(p.annahmen.find(a => a.titel === 'Treppenhaus')?.herkunft.quelle).not.toMatch(/§ 239b/);
      // Fast gleiche offene Punkte stehen einmal.
      expect(p.offen.filter(o => /ohne Loggia: das Wohnen wäre sonst weniger als 3\.00 m tief/.test(o)).length).toBeLessThanOrEqual(1);
    }
  });

  it('Bauprojekt in Schwyz: keine Zürcher Paragraphen als Schwyzer Recht', () => {
    for (const p of rechnen().projekte) {
      if ('grund' in p) continue;
      for (const b of p.befunde) {
        if (/PBG ZH|BBV I|BZO Kloten|\bPBG\b(?! Schwyz)/.test(b.quelle.text)) expect(b.quelle.text).toMatch(/Annahme/);
        if (b.quelle.art === 'Gesetz') expect(b.quelle.text).not.toMatch(/^(§ \d+[a-z]?( Abs\. \d+)? PBG ZH|BBV I)/);
      }
      expect(p.befunde.find(b => b.regel === 'Fenster 1/10 der Bodenfläche')?.quelle.text).toMatch(/^Art\. 38 Abs\. 1 PBR Lachen/);
      expect(JSON.stringify(p.annahmen)).not.toMatch(/§ 239b PBG(?! ZH)/);
    }
    expect(szText('Abstand (§ 271 PBG)')).toBe('Abstand (§ 63 Abs. 3 PBG Schwyz: wie mit Grenze)');
    expect(szText('Lift nach § 239b PBG erst ab fünf')).toBe('Lift nach § 239b PBG ZH (Annahme: Zürcher Praxis) erst ab fünf');
    expect(szText('§ 60 Abs. 1 PBG Schwyz')).toBe('§ 60 Abs. 1 PBG Schwyz');
    expect(szQuelle({ art: 'Gesetz', text: '§ 301 PBG ZH: Wohnräume' })).toEqual({ art: 'Annahme', text: 'Annahme (Zürcher Praxis): § 301 PBG ZH: Wohnräume' });
  });

  it('ÖREB Schwyz: betroffene Themen und Fassung des Zonenplans aus dem Auszug', async () => {
    const roh = JSON.parse(readFileSync(join(__dirname, 'oereb', 'lachen-151.json'), 'utf8'));
    const o = oerebSzLesen(roh)!;
    expect(o).toMatchObject({ egrid: 'CH667853931522', nummer: '151', gemeinde: 'Lachen', flaeche: 6820, stand: '2026-12-14' });
    expect(o.betroffen.map(t => [t.legende, t.m2, t.prozent])).toEqual([
      ['Uferschutzzone', 269, 3.9], ['Wohnzone 2', 5352, 78.5], ['Wohngewerbezone 3', 1199, 17.6],
      ['Empfindlichkeitsstufe II', 5621, 82.4], ['Empfindlichkeitsstufe III', 1199, 17.6]]);
    expect(o.vorschriften[0]).toMatchObject({ titel: 'Planungs- und Baureglement; Genehmigung vom 27. Januar 2026', nummer: '59/2026', art: 'Rechtsvorschrift' });
    expect(fassungStimmt(o, PBR_LACHEN)).toBe(true);
    expect(fassungStimmt(o, { titel: PBR_LACHEN.titel, stand: 'Genehmigung vom 3. Februar 1998 (RRB 161/1998)' })).toBe(false);
    const html = renderToStaticMarkup(createElement(OerebSzInhalt, { auszug: o, erlass: PBR_LACHEN }));
    expect(html).toMatch(/Wohngewerbezone 3/);
    expect(html).toMatch(/Das ist die eingelesene Fassung/);
    expect(html).toMatch(/RRB 59\/2026/);
    // Die Seite holt den Auszug über die Funktion bei Vercel, nie direkt beim Kanton.
    const geholt: string[] = [];
    const alt = globalThis.fetch;
    globalThis.fetch = (async (u: string) => { geholt.push(u); return new Response(JSON.stringify(roh), { status: 200 }); }) as typeof fetch;
    try { expect((await oerebSzHolen('CH667853931522'))?.nummer).toBe('151'); } finally { globalThis.fetch = alt; }
    expect(geholt).toEqual(['/api/oereb-sz?egrid=CH667853931522']);
    expect(await oerebSzHolen('CH6678&x=1')).toBeNull();
    expect(readFileSync(join(__dirname, '..', '..', '..', 'components', 'architekt', 'Studie.tsx'), 'utf8')).toMatch(/<OerebSzTafel egrid=/);
  });

  it('Felder von geodienste.ch werden übersetzt', () => {
    const p = parzelleAus(resfAlsZh({ properties: { Nummer: '151', EGRIS_EGRID: 'CH667853931522', BFSNr: 1344, Flaeche: 6820 }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [10, 0], [10, 10], [0, 0]]] } }));
    expect(p).toMatchObject({ nummer: '151', egrid: 'CH667853931522', bfs: 1344, flaeche: 6820 });
    const b = bodenAus(lcsfAlsZh({ properties: { Art: 'Gewaesser_stehendes' }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [10, 0], [10, 10], [0, 0]]] } }));
    expect(b?.art).toBe('gewaesser');
    expect(bodenAus(lcsfAlsZh({ properties: { Art: 'Strasse_Weg' }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [10, 0], [10, 10], [0, 0]]] } }))?.art).toBe('strasse');
  });

  it('ÖREB über Vercel: nur map.geo.sz.ch, nur EGRID oder Punkt', () => {
    expect(zielAdresse({ egrid: 'CH667853931522' })).toBe('https://map.geo.sz.ch/oereb/extract/json/?EGRID=CH667853931522');
    expect(zielAdresse({ en: '2706845,1227748' })).toBe('https://map.geo.sz.ch/oereb/getegrid/json/?EN=2706845,1227748');
    expect(zielAdresse({ egrid: 'CH6678&x=1' })).toBeNull();
    expect(zielAdresse({ en: 'evil.com' })).toBeNull();
  });

  it('Gegenprüfung: Gestaltungsplanpflicht nur für eine Arealüberbauung über 4000 m² (Art. 4 Abs. 2 PBR)', () => {
    const r = baurecht(w2, 'SZ', 'Lachen');
    const h = r.hinweise.find(x => x.includes('Art. 4 Abs. 2'));
    expect(h).toMatch(/Arealüberbauung über insgesamt 4'000 m²/);
    expect(r.hinweise.some(x => /^Über 4'000 m² besteht Gestaltungsplanpflicht/.test(x))).toBe(false);
  });
});

describe('Lachen SZ: Attika nach Art. 9 Abs. 2 PBR (Gegenprüfung)', () => {
  it('das Attika bleibt auch bei tiefen Häusern unter 60 % des Geschosses darunter', () => {
    const r = baurecht(regelnAusSz({ typ_kommunal_bezeichnung: 'Wohnzone 2', hauptnutzung_code: 11 }, 'Lachen'), 'SZ', 'Lachen');
    expect(r.attikaHoechstAnteil?.wert).toBe(0.6);
    expect(r.attikaHoechstAnteil?.herkunft.quelle).toContain('Art. 9 Abs. 2');
    // Ohne Grenze: 16 m tief, 2 × 3 m Rücksprung → 10 m = 62.5 %, also ein drittes Vollgeschoss in der W2.
    expect((16 - 2 * r.attikaRuecksprung.wert * 3) / 16).toBeGreaterThan(0.6);
  });
});

describe('Lachen SZ: Flächennutzungsziffer nach Art. 11 PBR (Vergleich mit einem Entwicklungsdossier)', () => {
  it('mehr Geschosse als die BGZ: die FNZ sinkt im selben Verhältnis (Art. 11 Abs. 1 Satz 2)', () => {
    expect(fnzBeiGeschossen(0.3, 2, 2)).toBe(0.3);
    expect(fnzBeiGeschossen(0.3, 2, 1)).toBe(0.3);
    expect(fnzBeiGeschossen(0.3, 2, 3)).toBeCloseTo(0.2, 10); // 0.3 × 2 ÷ 3
    expect(fnzBeiGeschossen(0.4, 3, 4)).toBeCloseTo(0.3, 10); // 0.4 × 3 ÷ 4
  });

  it('die Grösse der kleinen Häuser ist eine verstellbare Annahme', () => {
    const r = baurecht(w2, 'SZ', 'Lachen');
    const klein = volumenVariante(f.lage, r, 'realistisch', { anteilInZone: f.zonen[0].anteil, annahmen: { kleinhausLaenge: 12, kleinhausTiefe: 10, haeuser: 3 } });
    if ('grund' in klein) throw new Error(klein.grund);
    for (const k of klein.koerper) { expect(k.laenge).toBeLessThanOrEqual(12 + 1e-6); expect(k.tiefe).toBeLessThanOrEqual(10 + 1e-6); }
    expect(klein.annahmen.find(a => a.titel === 'Häuser mit wenigen Wohnungen')!.wert).toMatch(/höchstens 12 × 10 m/);
    // Zulässig ist die Innengrundfläche: 0.30 × 5'352 = 1'605.6 m².
    expect(klein.ziffer.zulaessig).toBeCloseTo(1605.6, 0);
    // Je Haus angerechnet die Innengrundfläche einmal: (l − 0.8) × (t − 0.8).
    const summe = klein.koerper.reduce((s, k) => s + (k.laenge - 0.8) * (k.tiefe - 0.8), 0);
    expect(klein.ziffer.erreicht).toBeCloseTo(summe, 0);
  });
});
