/**
 * Eine Figur ist ein Gebäude auf einer Höhe (Jury 24. Dezember, Maur, Tägernhügel 7): im Winkel lagen Haupthaus und
 * Flügel 2.21 m auseinander (EG 647.55 und 649.76 m ü. M.), und doch zeichneten Ansicht, Axonometrie und das eine Dach
 * beide auf derselben Grundlinie, mit verschiedenen Koten je Ansicht. Ein ±0.00 für die ganze Figur; versetzt steht
 * ein Teil nur um halbe Geschosse, wo er sonst talseitig zu hoch über dem Gelände stünde, und dann in jeder Zeichnung
 * (hang-winkel.test.ts).
 */
import { describe, expect, it } from 'vitest';
import { bodenAmHang, HANG, variante } from '@/lib/architekt/volumen';
import { szenarien } from '@/lib/architekt/projekt/szenarien';
import { gelaendeAmHaus, GRUBE } from '@/lib/architekt/projekt/ort';
import { bauprojekt } from '@/lib/architekt/projekt';
import { WANDAUFBAUTEN, wandDicke } from '@/lib/architekt/projekt/wand';
import { ansichten, bodenBei } from '@/lib/architekt/projekt/ansicht';
import { gruppenVon } from '@/lib/architekt/projekt/sprache';
import { fall, ohneHauptseite } from './faelle';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AnsichtBild } from '@/components/architekt/Varianten';

describe('Figur auf einer Höhe', () => {
  // Ohne die Regel zur Hauptwohnseite: mit ihr hat am Tägernhügel kein Winkel mehr Platz (faelle.ts).
  const f = ohneHauptseite('maurHang');
  const v = variante(f.lage, f.recht, 'realistisch', { figuren: true });
  if ('grund' in v) throw new Error(v.grund);
  it('Maur, Winkel: so hoch, wie die Fassadenhöhe es talseitig zulässt, der Flügel ein Geschoss tiefer', () => {
    const w = v.figuren!.find(x => x.art === 'winkel')!;
    expect(w).toBeTruthy();
    const [a, b] = w.koerper;
    const ecken = (k: typeof a) => { const g = gelaendeAmHaus(k, v.ort!.gelaende, true); return k.geschosse[0].umriss.map(p => g(p)); };
    expect(b.versatz).toBeCloseTo(3, 6);
    expect(a.versatz).toBeUndefined();
    expect(a.kote! - b.kote!).toBeCloseTo(3, 6);
    for (const k of w.koerper) {
      const z = ecken(k);
      // § 278 PBG: Vollgeschoss 3.00 m und Kniestock 0.71 m über dem Boden, zulässig 5.40 m ab dem tiefsten Gelände.
      expect(3.71 - Math.min(...z)).toBeLessThanOrEqual(5.4 + 0.005);
      // Bergseitig nie so tief, dass nach 1.00 m Abgrabung ein Fenster im Erdreich läge; ohne die Abgrabung darüber.
      expect(Math.max(...z)).toBeLessThanOrEqual(HANG.abgraben + HANG.bruestung + 1e-6);
      // In der Innenecke bleibt an der Wand des höheren Teils dessen Boden (ort.ts, `hoeher`): dort hält der tiefere Teil mit blinder Wand.
      const hoeher = w.koerper.filter(o => o.kote! > k.kote! + 0.05), frei = k.geschosse[0].umriss.filter(p => !hoeher.some(o => { const c = Math.cos(o.richtung), s = Math.sin(o.richtung), dx = p[0] - o.mitte[0], dy = p[1] - o.mitte[1]; return Math.hypot(Math.max(0, Math.abs(dx * c + dy * s) - o.laenge / 2), Math.max(0, Math.abs(dy * c - dx * s) - o.tiefe / 2)) < GRUBE.ecke; }));
      expect(frei.length).toBeGreaterThanOrEqual(2);
      expect(Math.max(...frei.map(gelaendeAmHaus(k, v.ort!.gelaende)))).toBeLessThanOrEqual(HANG.bruestung + 1e-6);
    }
    // Ein Keller unter jedem Teil, ohne Wohnräume, nie an die Ausnützung.
    for (const x of w.koerper) expect(x.geschosse[0]).toMatchObject({ art: 'unter', nurNebenraeume: true, anrechenbar: 0 });
  });
  it('Maur: kein Kellergeschoss steht talseitig frei, und die Fassadenhöhe von 5.40 m ist gehalten', () => {
    // Bis zum 24. Dezember stand das Haus talseitig 3.30 m über dem Gelände: ein ganzes Geschoss blinde Kellerwand, die
    // Traufe auf 7 m, und nach § 275 Abs. 3 PBG (über 3 m) war der Keller ein zweites Vollgeschoss in der W1.
    const h = v.koerper[0], z = h.geschosse[0].umriss.map(gelaendeAmHaus(h, v.ort!.gelaende, true));
    expect(-Math.min(...z)).toBeLessThan(1.71);
    expect(-z.reduce((s, x) => s + x, 0) / 4).toBeLessThan(HANG.bodenMittel);
    for (const s of szenarien(v, f.recht)!.szenarien) for (const b of s.fassaden[0].projekt.befunde.filter(x => x.regel === 'Fassadenhöhe')) expect(b.ok, `${s.id}: ${b.ist}`).toBe(true);
    expect(szenarien(v, f.recht)!.szenarien[0].fassaden[0].projekt.befunde.some(x => x.regel === 'Fassadenhöhe')).toBe(true);
  });
  it('Boden am Hang: bergseitig 0.30 m im Gelände, sonst so tief, wie Fassadenhöhe und Untergeschoss es verlangen', () => {
    const boden = (teile: number[][], fassade = Infinity) => bodenAmHang(teile.map(ecken => ({ ecken })), 3, fassade).map(x => Math.round(x * 100) / 100);
    expect(boden([[0, -1, -1, 0]])).toEqual([-0.3]);
    // Höchstens 3.00 m über dem tiefsten Gelände (§ 275 Abs. 3 PBG), oder was die Fassadenhöhe lässt.
    expect(boden([[0, -3.6, -3.6, 0]])).toEqual([-0.6]);
    expect(boden([[0, -3.3, -3.3, 0]], 1.68)).toEqual([-1.62]);
    // Zu steil: bergseitig bleibt 1.00 m Abgrabung und 0.90 m Brüstung die Grenze (der Befund sagt es).
    expect(boden([[0, -6, -6, 0]], 1.68)).toEqual([-1.9]);
    // Ein tiefer stehender Teil liegt um halbe Geschosse versetzt.
    const [a, b] = boden([[0, -1, -1, 0], [-3, -5, -5, -3]], 1.68);
    expect((a - b) % 1.5).toBeCloseTo(0, 6);
    expect(b).toBeLessThanOrEqual(-5 + 1.68 + 0.01);
  });
  it('Maur, Winkel: jede Ansicht der Figur nennt dieselbe Kote für ±0.00', () => {
    // Unmittelbar geplant: als Variante steht der Winkel seit der fünften Abnahme nur als Satz da (vor dem Flügel wären 1.9 m aufzuschütten).
    const dicke = wandDicke(WANDAUFBAUTEN.putz), p = bauprojekt({ ...v, koerper: v.figuren!.find(x => x.art === 'winkel')!.koerper }, f.recht, { wand: dicke });
    if ('grund' in p) throw new Error(p.grund);
    const g = gruppenVon(p.haeuser)[0].map(i => p.haeuser[i]);
    expect(g.length).toBeGreaterThan(1);
    const null0 = new Set(g.flatMap(h => ansichten(h, dicke, v.ort?.gelaende ?? null, p.haeuser)).map(a => a.koten.find(x => x.text.startsWith('±0.00'))!.text));
    expect([...null0]).toHaveLength(1);
  });
  it('Maur: am Hang ein Keller; bergseitig liegt das Erdgeschoss über dem Gelände, keine Fenster im Erdreich', () => {
    const e = szenarien(v, f.recht)!;
    const s0 = e.szenarien.find(x => x.figur.art === 'studie')!;
    const p = s0.fassaden[0].projekt;
    const ug = p.haeuser[0].grundrisse.find(g => g.geschoss.art === 'unter')!;
    expect(ug.geschoss.nurNebenraeume).toBe(true);
    // Im Keller keine Wohnung, nur Keller und Technik des Hauses.
    expect(ug.wohnungen).toHaveLength(0);
    const an = ansichten(p.haeuser[0], s0.fassaden[0].dicke, v.ort!.gelaende, p.haeuser);
    // 24 % über 16 m: an den Fassaden quer zum Hang mehrere Meter Unterschied; talseitig ist seit dem 27. Dezember so weit aufgeschüttet, dass
    // höchstens 1.5 m Keller zu sehen sind (§ 293 PBG; vorher 2.6 m Unterschied).
    expect(Math.max(...an.map(a => Math.abs(a.gelaende[1] - a.gelaende[0])))).toBeGreaterThan(2.2);
    // Vorher lag das Gelände bergseitig bis 2.6 m über dem Erdgeschossboden, über den Brüstungen. Jetzt nach der
    // Abgrabung höchstens die Brüstung, und kein Fenster des Erdgeschosses reicht unter das Gelände.
    for (const a of an) {
      expect(Math.max(...a.gelaende)).toBeLessThanOrEqual(HANG.bruestung + 1e-6);
      const g = (u: number) => bodenBei(a, u);
      for (const fe of a.fenster.filter(x => x.z0 >= -0.01 && !x.treppe)) expect(fe.z0, a.richtung).toBeGreaterThan(Math.max(g(fe.u0), g(fe.u1)));
    }
  });
  it('Maur: statt «Hang ohne Untergeschoss» der Befund «Keller am Hang», mit Zahl und Quelle', () => {
    const e = szenarien(v, f.recht)!;
    for (const s of e.szenarien) {
      const bs = s.fassaden[0].projekt.befunde;
      expect(bs.some(x => x.regel === 'Hang ohne Untergeschoss'), s.id).toBe(false);
      const b = bs.find(x => x.regel === 'Keller am Hang');
      expect(b, s.id).toBeTruthy();
      expect(b!.ist).toMatch(/fällt unter dem Haus um \d/);
      expect(b!.ist).toMatch(/bergseitig \d[.,]?\d* m unter dem Gelände, dort \d[.,]?\d* m abgegraben/);
      expect(b!.quelle.text).toContain('swissALTI3D');
    }
  });
  it('Maur: der Keller zählt nicht an die Ausnützung; die Fläche bleibt dieselbe wie ohne ihn', () => {
    const w = variante(f.lage, f.recht, 'realistisch', {});
    if ('grund' in w) throw new Error(w.grund);
    expect(w.koerper[0].geschosse.some(g => g.nurNebenraeume)).toBe(true);
    expect(w.innen).toBeCloseTo(w.koerper.flatMap(k => k.geschosse).filter(g => !g.nurNebenraeume).reduce((t, g) => t + g.innen, 0), 6);
    expect(w.ziffer.erreicht).toBeLessThanOrEqual(w.ziffer.zulaessig + 0.5);
  });
  it('Maur: Aussentreppe vor der Haustür, wo das Gelände tiefer liegt; Kellerfenster nur über dem Gelände; Erdreich deckt den Keller', () => {
    const e = szenarien(v, f.recht)!;
    const s0 = e.szenarien.find(x => x.figur.art === 'studie')!;
    const fa = s0.fassaden[0], p = fa.projekt;
    const an = ansichten(p.haeuser[0], fa.dicke, v.ort!.gelaende, p.haeuser);
    const mitTuer = an.filter(a => a.eingaenge.length);
    expect(mitTuer.length).toBeGreaterThan(0);
    for (const a of mitTuer) for (const t of a.eingaenge) {
      const g = (u: number) => bodenBei(a, u);
      const unter = Math.min(...Array.from({ length: 25 }, (_, i) => g(t.vordach.u0 + (i / 24) * (t.vordach.u1 - t.vordach.u0))));
      // Vorher stand die Tür talseitig in der Luft; jetzt führt eine Treppe zu 17.5 cm hinauf, oder die Schwelle liegt auf dem Gelände.
      if (t.z0 - unter > 0.175) {
        const tr = (a.treppen ?? []).find(x => x.u0 <= t.u0 && x.u1 >= t.u1)!;
        expect(tr, a.richtung).toBeTruthy();
        expect(tr.z1).toBeCloseTo(t.z0, 6);
        expect(tr.z0).toBeCloseTo(unter, 1);
        expect((tr.z1 - tr.z0) / tr.stufen).toBeLessThanOrEqual(0.175 + 1e-9);
        // Kein Podestfenster des Kellers unter der Tür.
        expect(a.fenster.some(x => x.treppe && x.z1 <= 0.01 && x.u0 < tr.u1 && x.u1 > tr.u0)).toBe(false);
      }
    }
    const kf = an.flatMap(a => (a.kellerfenster ?? []).map(k => ({ a, k })));
    expect(kf.length).toBeGreaterThan(0);
    for (const { a, k } of kf) {
      const g = (u: number) => bodenBei(a, u);
      expect(k.z0).toBeGreaterThan(Math.max(g(k.u0), g(k.u1)));
      expect(k.z1).toBeLessThan(0);
    }
    const html = renderToStaticMarkup(createElement(AnsichtBild, { a: mitTuer[0] }));
    expect(html).toContain('data-teil="erdreich"');
    // Die Schwelle liegt bergseitig unter dem Gelände: der Zugang ist bis zu ihr eingeschnitten, die Tür steht frei.
    for (const a of mitTuer) for (const t of a.eingaenge) for (const [u, z] of a.profil!) if (u > t.u0 && u < t.u1) expect(z).toBeLessThanOrEqual(t.z0 + 1e-6);
    // An der Stirnseite liegt der Hang auf einer Seite der Tür über der Schwelle.
    const t0 = mitTuer[0].eingaenge[0];
    expect(Math.max(...mitTuer[0].profil!.map(q => q[1]))).toBeGreaterThan(t0.z0 + 0.1);
    // Das Erdreich liegt über den Fassaden: es kommt im Bild nach ihnen, das Untergeschoss gestrichelt danach.
    expect(html.indexOf('data-teil="erdreich"')).toBeGreaterThan(html.lastIndexOf('data-teil="fassade"'));
  });
  it('Kloten, Lindengarten (flach): kein solcher Befund', () => {
    const g = fall('lindengarten');
    const w = variante(g.lage, g.recht, 'realistisch', {});
    if ('grund' in w) throw new Error(w.grund);
    const e = szenarien(w, g.recht)!;
    for (const s of e.szenarien) expect(s.fassaden[0].projekt.befunde.some(x => x.regel === 'Hang ohne Untergeschoss')).toBe(false);
  });
});
