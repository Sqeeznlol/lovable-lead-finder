/**
 * Ein Gelände, eine Höhe, eine Erschliessung (Abnahme 24. Dezember): ±0.00 stand an der Dietlikerstrasse 50 im Schnitt
 * A–A auf 475.93 und in den Ansichten auf 475.26, in Maur zeigten drei Zeichnungen drei Gelände. Hier liest jeder
 * Prüffall auf dem gemessenen Gelände (swissALTI3D) Kote und Gelände aus jeder gezeichneten Fassung und vergleicht sie
 * auf einen Zentimeter; dazu Wege, Parkplätze, Keller und Lift.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, render, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AnsichtBild } from '@/components/architekt/Varianten';
import { Fassadenschnitt } from '@/components/architekt/Fassadenschnitt';
import { Lageplan } from '@/components/architekt/Lageplan';
import { blattMassstab, planRand, planset } from '@/components/architekt/planset';
import { Schnitt } from '@/components/architekt/Schnitt';
import { achseDurch, profilAmHaus } from '@/components/architekt/schnitt-daten';
import { SchnittTreppe } from '@/components/architekt/SchnittTreppe';
import { flaecheMass, gemeinsam, ohne, type Punkt } from '../../geometrie';
import { hoeheIm } from '../../gelaende-raster';
import { FAELLE, fall } from '../../__tests__/faelle';
import { AUSSEN } from '../aussen';
import { ansicht, ansichten, bodenBei } from '../ansicht';
import { axonometrie } from '../axonometrie';
import { eingaengeVon, eingangPunkt } from '../eingang';
import { fassadenOptionen, fassadenschnitt } from '../fassadenschnitt';
import { band, PARK } from '../garage';
import { istGast } from '../gast';
import { achsen } from '../index';
import { bodenkote } from '../masse';
import { gelaendeHoehe } from '../ort';
import { planfolge } from '../plankopf';
import { schnittB } from '../schnitt-b';
import { WANDAUFBAUTEN } from '../wand';
import type { Haus } from '../typen';
import { PRUEFFAELLE_GEMESSEN, type Pruefling } from './begehbar-faelle';

const merk = new Map<string, Pruefling[]>();
const holen = (n: string) => { if (!merk.has(n)) merk.set(n, PRUEFFAELLE_GEMESSEN.find(x => x[0] === n)![1]()); return merk.get(n)!; };
const alleVarianten = (n: string) => holen(n).filter(x => /^\S+ (realistisch|maximal|villen|verdichtet|realistisch (versatz|fluegel|trakt|winkelhaus|dreiteilig) putz)$/.test(x.name));
const KURZ: Record<string, keyof typeof FAELLE> = { 'Lindengartenstrasse 6, Kloten': 'lindengarten', 'Neubrunnenstrasse 15, Kloten': 'neubrunnen', 'Dietlikerstrasse 50, Kloten': 'dietliker50', 'Tägernhügel 7, Maur': 'maurHang', 'Kehlhofstrasse 22, Maur': 'maur', 'Alte Winterthurerstrasse 5, Bülach': 'buelach' };
const lageVon = (n: string) => (KURZ[n] ? fall(KURZ[n]).lage : JSON.parse(readFileSync(join(__dirname, '../../__tests__/faelle/lachen-zuercherstrasse-16.json'), 'utf8')).lage);
const recht = fall('maurHang').recht;
/** Die Geschosshöhe des Hauses, wie Seite und Planset sie dem Fassadenschnitt geben: am Hang bis 2.70 m statt 3.00 m (volumen.ts). */
const gh = (h: Haus) => { const g = h.koerper.geschosse.find(x => x.art === 'voll')!; return g.bis - g.von; };
const zahlen = (t: string) => [...t.matchAll(/= ?(\d{3}\.\d{2})/g)].map(m => Number(m[1]));

describe.each(PRUEFFAELLE_GEMESSEN.map(x => x[0]))('%s', name => {
  // Der alte Schnitt fragte den Bund: hier antwortet er aus demselben Raster, das die Studie liest.
  beforeAll(() => {
    const r = holen(name)[0].v.ort!.gelaende!.raster!;
    vi.stubGlobal('fetch', async (url: string) => {
      const q = new URL(url).searchParams, [a, b] = JSON.parse(q.get('geom')!).coordinates as Punkt[], n = Number(q.get('nb_points')), l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return { ok: true, json: async () => Array.from({ length: n }, (_, i) => ({ dist: (l * i) / (n - 1), alts: { COMB: hoeheIm(r, [a[0] + ((b[0] - a[0]) * i) / (n - 1), a[1] + ((b[1] - a[1]) * i) / (n - 1)]) } })) };
    });
  }, 900000);
  afterAll(() => { vi.unstubAllGlobals(); cleanup(); });

  it('±0.00 in m ü. M. ist in jeder Zeichnung dieselbe Zahl', async () => {
    const { v, p } = alleVarianten(name)[0], g = v.ort!.gelaende, wand = p.wand ?? 0.4;
    const a = render(<Schnitt koerper={v.koerper} projekt={p} lage={lageVon(name)} grundstueck={v.baufeld.grundstueck} recht={recht} wand={0.4} {...{ gelaende: g }} />);
    const A = v.koerper[0].kote!;
    await waitFor(() => expect(a.container.textContent).toContain('swissALTI3D'));
    expect(zahlen(a.container.querySelector('[data-teil="meereshoehe"]')!.textContent!)[0], 'Schnitt A–A').toBeCloseTo(A, 1.99);
    const lp = render(<Lageplan lage={lageVon(name)} feld={v.baufeld} koerper={v.koerper} aussen={p.aussen} titel="" situation={{ strassen: [] }} />);
    p.haeuser.forEach((h, i) => {
      const k = h.koerper.kote!, gleich = (z: number, was: string) => expect(Math.abs(z - k), `${h.name} ${was}`).toBeLessThan(0.0051);
      gleich(v.koerper[i].kote!, 'Volumen');
      gleich(Number(lp.container.querySelectorAll('[data-teil="kote-eg"]')[i].textContent!.replace('EG ', '')), 'Lageplan');
      gleich(zahlen(render(<SchnittTreppe s={schnittB(h, g)!} titel="" />).container.textContent!)[0], 'Schnitt B–B');
      gleich(parseFloat(bodenkote(h.grundrisse.find(x => x.kurz === 'EG')!, h).absolut!), 'Grundriss');
      gleich(zahlen(fassadenschnitt(WANDAUFBAUTEN.putz, gh(h), fassadenOptionen(h, g)).koten.find(q => q.text.startsWith('FB EG'))!.text)[0], 'Fassadenschnitt');
      const traufe = fassadenschnitt(WANDAUFBAUTEN.putz, gh(h), fassadenOptionen(h, g)).koten.find(q => q.text.startsWith('Traufe'));
      if (traufe) expect(zahlen(traufe.text)[0], `${h.name} Traufe`).toBeCloseTo(zahlen(ansichten(h, wand, g, [h])[0].koten.find(q => q.text.startsWith('Traufe'))!.text)[0], 1);
      for (const x of ansichten(h, wand, g, [h])) gleich(zahlen(x.koten.find(q => q.text.startsWith('±0.00'))!.text)[0], `Ansicht ${x.richtung}`);
    });
  }, 900000);

  it('das Gelände an jeder Fassade: Schnitte, Ansichten, Axonometrie und Fassadenschnitt auf 1 cm gleich', () => {
    for (const { name: n, v, p } of alleVarianten(name)) {
      const g = v.ort!.gelaende, wand = p.wand ?? 0.4, axo = axonometrie(p, wand, undefined, g), m = p.haeuser[0].koerper.mitte, kote0 = p.haeuser[0].koerper.kote!;
      p.haeuser.forEach((h, i) => {
        const { laenge: L, tiefe: T, kote } = h.koerper, { inLandesnetz } = achsen(h.koerper), mitteB = schnittB(h, g, L / 2)!;
        const bei = (l: [number, number][], t: number) => l.find(q => Math.abs(q[0] - t) < 1e-9)![1];
        for (const [seite, t] of [['hinten', 0], ['vorn', T]] as const) {
          const an = bodenBei(ansicht(h, seite, wand, g), L / 2);
          expect(Math.abs(bei(mitteB.gelaende!.neu, t) - an), `${n} ${h.name} ${seite}: Schnitt gegen Ansicht`).toBeLessThan(0.01);
          if (seite === 'vorn') expect(Math.abs(fassadenOptionen(h, g).gelaende! - an), `${n} ${h.name} Fassadenschnitt`).toBeLessThan(0.01);
          const achse = achseDurch(v.koerper[i]), pr = profilAmHaus(achse, lageVon(name), h.koerper, g, -T, T, [-T / 2, T / 2])!, ziel = inLandesnetz([L / 2, t]);
          const s = (ziel[0] - achse.o[0]) * achse.u[0] + (ziel[1] - achse.o[1]) * achse.u[1], q = pr.punkte.reduce((x, y) => (Math.abs(y.t - s) < Math.abs(x.t - s) ? y : x));
          expect(Math.abs(q.z - kote! - an), `${n} ${h.name} ${seite}: Schnitt A–A gegen Ansicht`).toBeLessThan(0.01);
        }
        // Jede Hausecke hat in den zwei Ansichten, die sie zeigen, dieselbe Höhe, und die sichtbare Wand der Axonometrie steht dort.
        const C = Math.cos(Math.PI / 6), S = 0.5, b = axo.blick;
        for (const [ecke, s1, u1, s2, u2] of [[[0, 0], 'hinten', L, 'anfang', 0], [[L, 0], 'hinten', 0, 'ende', T], [[L, T], 'vorn', L, 'ende', 0], [[0, T], 'vorn', 0, 'anfang', T]] as const) {
          const z1 = bodenBei(ansicht(h, s1, wand, g), u1), z2 = bodenBei(ansicht(h, s2, wand, g), u2);
          expect(Math.abs(z1 - z2), `${n} ${h.name} Ecke ${ecke}`).toBeLessThan(0.01);
          const w = inLandesnetz(ecke as unknown as Punkt), e = w[0] - m[0], no = w[1] - m[1], hinten = [[0, 0], [L, 0], [L, T], [0, T]].every(q => { const x = inLandesnetz(q as Punkt); return (x[0] - w[0]) * b.e + (x[1] - w[1]) * b.n >= -1e-6; });
          if (hinten || v.figuren?.length && p.haeuser.length > 1) continue;
          const bild: Punkt = [(e * -b.n + no * b.e) * C, (e * b.e + no * b.n) * S - (z1 + kote! - kote0)];
          expect(Math.min(...axo.flaechen.filter(f => /wand|sockel/i.test(f.art)).flatMap(f => f.punkte).map(q => Math.hypot(q[0] - bild[0], q[1] - bild[1]))), `${n} ${h.name} Axonometrie ${ecke}`).toBeLessThan(0.01);
        }
      });
    }
  }, 900000);

  it('gezeichnet: neues Gelände ausgezogen, gewachsenes gestrichelt, Abgrabung mit Mass', () => {
    const { v, p } = alleVarianten(name)[0], g = v.ort!.gelaende, h = p.haeuser[0], s = schnittB(h, g)!;
    const { container } = render(<SchnittTreppe s={s} titel="" />);
    expect(container.querySelector('[data-teil="gelaende"]')!.getAttribute('stroke-dasharray')).toBeNull();
    expect(container.querySelector('[data-teil="gewachsen"]')!.getAttribute('stroke-dasharray')).not.toBeNull();
    const ab = Math.max(0, ...s.gelaende!.neu.map((q, i) => (q[0] <= 0 || q[0] >= s.tiefe ? s.gelaende!.gewachsen[i][1] - q[1] : 0)));
    const texte = [...container.querySelectorAll('[data-erde="Abgrabung"]')].map(x => Number(/\d\.\d\d/.exec(x.textContent!)![0]));
    if (ab >= 0.05) expect(Math.max(...texte)).toBeCloseTo(ab, 1.99); else expect(texte).toEqual([]);
    // Neben der Haustür höchstens 1.00 m abgegraben; über dem Boden liegt das Gelände nur, wo mehr abzugraben wäre.
    for (const x of ansichten(h, p.wand ?? 0.4, g, [h])) {
      const bild = render(<AnsichtBild a={x} />).container;
      expect(!!bild.querySelector('[data-teil="gewachsen"]')).toBe(!!x.erdarbeit?.length);
    }
  }, 900000);

  it('Lageplan: zu jeder Haustür ein befestigter Weg von 1.80 m, auf dem eigenen Land, durch kein Haus', () => {
    for (const { name: n, v, p } of alleVarianten(name)) {
      const haeuser = v.koerper.map(k => [k.geschosse.find(x => x.art === 'voll')!.umriss]), park = p.garage!;
      expect(p.aussen!.eingaenge).toHaveLength(p.haeuser.reduce((s, h) => s + eingaengeVon(h).length, 0));
      for (const e of p.aussen!.eingaenge) {
        expect(e.aufLand, `${n} ${e.haus}`).toBe(true);
        const b = band(e.weg!, AUSSEN.hauptweg);
        expect(flaecheMass(gemeinsam(b, haeuser)), `${n} ${e.haus} durch ein Haus`).toBeLessThan(0.05);
        expect(Math.hypot(e.weg![0][0] - e.tuer[0], e.weg![0][1] - e.tuer[1])).toBeLessThan(AUSSEN.vorplatz.tiefe + 0.01);
      }
      // Parkfelder und Zufahrt: auf dem Grundstück, auf keinem Haus, Garten oder Weg, und kein Feld auf einem anderen.
      const wege = p.aussen!.eingaenge.flatMap(e => band(e.weg!, AUSSEN.hauptweg));
      for (const [i, f] of park.felder.entries()) {
        // Quer 5.00 m tief und 2.50 bis 2.80 m breit, längs 2.30 × 6.00 m.
        const [kurz, lang] = [Math.hypot(f[1][0] - f[0][0], f[1][1] - f[0][1]), Math.hypot(f[2][0] - f[1][0], f[2][1] - f[1][1])].sort((x, y) => x - y);
        expect((Math.abs(lang - 5) < 1e-3 && kurz > 2.499 && kurz < 2.801) || (Math.abs(lang - 6) < 1e-3 && Math.abs(kurz - 2.3) < 1e-3), `Feld ${kurz} × ${lang}`).toBe(true);
        const z = f.map(q => gelaendeHoehe(v.ort!.gelaende, q)!);
        // Seit dem 25. Dezember liegt jedes Feld eben, höchstens 1.00 m abgegraben oder aufgeschüttet (garage.ts): am gewachsenen
        // Gelände darf es darum bis 2.00 m ausmachen, und das neue steht in `gelaende`.
        expect(Math.max(...z) - Math.min(...z), `${n} Feld ${i} zu steil`).toBeLessThanOrEqual(2);
        const mf: Punkt = [f.reduce((s, q) => s + q[0], 0) / f.length, f.reduce((s, q) => s + q[1], 0) / f.length];
        const eben = park.gelaende!.find(w => Math.hypot(w.mitte[0] - mf[0], w.mitte[1] - mf[1]) < 0.05)!;
        // Mit der Strasse, längs höchstens 10 %, quer höchstens 5 % (siebte Abnahme, 26. Dezember: ebene Felder nebeneinander ergaben Absätze mit Mauern darin).
        expect(Math.abs(eben.zb - eben.za), `${n} Feld ${i} Gefälle`).toBeLessThanOrEqual((Math.abs(lang - 6) < 1e-3 ? 0.1 : 0.05) * eben.laenge + 1e-6);
        f.forEach(q => { const t = 0.5 + ((q[0] - eben.mitte[0]) * Math.cos(eben.richtung) + (q[1] - eben.mitte[1]) * Math.sin(eben.richtung)) / eben.laenge, soll = eben.za + (eben.zb - eben.za) * t; expect(gelaendeHoehe(v.ort!.gelaende, q)! - soll, `${n} Feld ${i} Erdarbeit`).toBeLessThanOrEqual(1.05); expect(soll - gelaendeHoehe(v.ort!.gelaende, q)!, `${n} Feld ${i} Auftrag`).toBeLessThanOrEqual(1.55); });
        expect(flaecheMass(ohne([[f]], v.baufeld.grundstueck)), `${n} Feld ${i}`).toBeLessThan(0.3);
        expect(flaecheMass(gemeinsam([[f]], haeuser)) + flaecheMass(gemeinsam([[f]], wege)) + flaecheMass(gemeinsam([[f]], p.aussen!.gaerten.flatMap(x => x.garten)))).toBeLessThan(0.3);
        if (v.baufeld.gesperrt) expect(flaecheMass(gemeinsam([[f]], v.baufeld.gesperrt)), `${n} Feld im Gewässerraum`).toBeLessThan(0.3);
        for (const q of park.felder.slice(i + 1)) expect(flaecheMass(gemeinsam([[f]], [[q]]))).toBeLessThan(0.05);
      }
      for (const z of park.zufahrt) { expect(flaecheMass(gemeinsam([[z]], haeuser)), `${n} Zufahrt`).toBeLessThan(0.05); expect(flaecheMass(ohne([[z]], v.baufeld.grundstueck)), `${n} Zufahrt`).toBeLessThan(3.1); }
      if (park.rampe.ring) expect(flaecheMass(gemeinsam([[park.rampe.ring]], wege)), `${n} Rampe unter einem Weg`).toBeLessThan(0.6);
      // Die Zahl stimmt mit dem Gezeichneten; was fehlt, steht als Zahl da.
      expect(park.oberirdisch).toBe(park.felder.length);
      expect(park.plaetze).toBe(park.oberirdisch + park.unterirdisch);
      expect(park.unterirdisch > 0).toBe(park.umriss.length > 0);
      if (park.plaetze < park.noetig) expect(park.satz).toContain(`${park.noetig - park.plaetze} ${park.noetig - park.plaetze === 1 ? 'Platz bleibt' : 'Plätze bleiben'} offen`);
      const { container, unmount } = render(<Lageplan lage={lageVon(name)} feld={v.baufeld} koerper={v.koerper} aussen={p.aussen} titel="" />);
      expect(container.querySelector('[data-teil="weg"]')!.getAttribute('fill')).not.toBe('none');
      expect((container.querySelector('[data-teil="parkfeld"]')?.getAttribute('d')?.match(/M/g) ?? []).length).toBe(park.oberirdisch);
      unmount();
    }
    expect(PARK.zufahrt).toBe(3.5);
  }, 900000);

  it('Abstellräume nur in einem gezeichneten Keller, Wohnräume nur in einem belichteten Untergeschoss', () => {
    for (const { name: n, v, p } of alleVarianten(name)) {
      for (const h of p.haeuser) {
        const ug = h.grundrisse.find(g => g.geschoss.art === 'unter');
        expect(ug, `${n} ${h.name}`).toBeDefined();
        // Der Flügel hat kein Treppenhaus und darum keinen Schnitt B–B; seinen Keller erreicht man über den des Haupthauses.
        if (!istGast(h.koerper)) expect(schnittB(h)!.geschosse.map(x => x.name)).toContain('UG');
        if (!h.koerper.sockel) { expect(ug!.wohnungen).toHaveLength(0); expect(ug!.geschoss.nurNebenraeume).toBe(true); }
      }
      if (!v.koerper.some(k => k.sockel)) expect(v.satz).not.toContain('Untergeschoss mit Wohnräumen');
      expect(p.garage!.keller.gezeichnet).toBe(true);
      expect(p.garage!.keller.platz).toBeGreaterThanOrEqual(p.garage!.keller.m2);
    }
  }, 900000);

  it('Planset: jede Zeichnung in einem runden Massstab, der auf dem Blatt Platz hat und in der nächsten Stufe nicht', () => {
    const { v, p } = alleVarianten(name)[0], stufen = [10, 20, 25, 50, 100, 200, 250, 500, 1000];
    for (const b of planfolge(p)) {
      const m = blattMassstab(b, p, v);
      if (m === 'o. M.') continue;
      expect(stufen, b.inhalt).toContain(Number(m.slice(2)));
      const h = p.haeuser[b.haus ?? 0].koerper;
      // Zum Haus gehören Sitzplätze und Balkone neben ihm: sie brauchen auf dem Blatt auch Platz.
      if (b.art === 'grundriss') { const r = planRand(p.haeuser[b.haus ?? 0]), breit = h.laenge + r.l + r.r; expect((breit * 1000) / Number(m.slice(2))).toBeLessThanOrEqual(376); expect(Number(m.slice(2))).toBeLessThanOrEqual(breit <= 37.6 && h.tiefe + r.o + r.u <= 17.2 ? 100 : 200); }
    }
    expect(planset(p, v, 'Test').getNumberOfPages()).toBe(planfolge(p).length);
  }, 900000);
});

it('Haustür: vor jeder Schwelle liegt das Gelände nicht höher', () => {
  for (const [n] of PRUEFFAELLE_GEMESSEN) for (const { v, p } of alleVarianten(n)) for (const h of p.haeuser) for (const e of eingaengeVon(h)) {
    const { p: q, n: r } = eingangPunkt(e, h.koerper), a = ansicht(h, e.seite, 0.4, v.ort!.gelaende), u = (a.eingaenge[0].u0 + a.eingaenge[0].u1) / 2;
    expect(q.length + r.length).toBe(4);
    expect(bodenBei(a, u)).toBeLessThan(0.03);
  }
}, 900000);

it('Lachen: der Lift je Haus nach seiner Zahl der Wohnungen, und kein Zürcher Paragraf als Schwyzer Recht', () => {
  for (const { p } of alleVarianten('Parzelle 151, Lachen')) {
    const b = p.befunde.find(x => x.regel === 'Lift')!, je = p.haeuser.map(h => ({ n: h.grundrisse.reduce((s, g) => s + g.wohnungen.length, 0), lift: h.grundrisse[0].kerne.every(c => c.lift) }));
    expect(b.ok).toBe(je.every(x => x.n < 5 || x.lift));
    // «alle Wohnungen zugänglich» gilt nur im Haus mit mehr als acht: sonst widerspricht es den Häusern ohne Lift.
    expect(b.soll).not.toMatch(/^alle Wohnungen zugänglich/);
    if (je.some(x => !x.lift)) { expect(b.ist).toContain('ohne Lift'); expect(b.soll).toContain('darunter kein Lift verlangt'); }
    for (const x of p.befunde) if (x.quelle.art === 'Gesetz') expect(`${x.regel} ${x.ist} ${x.soll} ${x.quelle.text}`.replace(/\([^)]*Zürcher Praxis[^)]*\)?[^)]*\)/g, ''), x.regel).not.toMatch(/PBG ZH|BBV|§ 239|§ 255|BZO/);
  }
}, 900000);
