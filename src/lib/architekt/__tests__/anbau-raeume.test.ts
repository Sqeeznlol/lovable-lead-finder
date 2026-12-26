/**
 * Der Anbau an der Bergstrasse 12, Stäfa, als Grundriss (24. Dezember 2026). Die Abnahme: «Es gibt keinen
 * Wohnungsgrundriss. 7 Wohnungen und 517 m² HNF sind Fläche × 0.77.» Seither kommen Wohnungen und Fläche aus gezeichneten
 * Räumen, und jeder davon ist von der Haustür aus zu Fuss erreichbar: geprüft auf einem Raster von 5 cm mit einem
 * Menschen von 0.60 m Breite, an Möbeln und Treppen vorbei.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { baurecht } from '@/lib/architekt/baurecht';
import { BALKON, INNENTREPPE, raumHinter, WAND, type AnbauPlan, type Rechteck } from '@/lib/architekt/anbau-raeume';
import { bestandMitAnbauFuer, HNF_FAKTOR } from '@/lib/architekt/bestand-anbau';
import { TREPPE } from '@/lib/architekt/fuge-treppe';
import { hoeheIm, type GelaendeRaster } from '@/lib/architekt/gelaende-raster';
import { FASSADE, fassade, ortsmodellBestand } from '@/lib/architekt/ortsmodell';
import { kernzoneLesen } from '@/lib/architekt/schutz';
import type { Lage } from '@/lib/architekt/typen';
import type { UmgebungRoh } from '@/lib/architekt/umgebung';

const lies = <T,>(...p: string[]) => JSON.parse(readFileSync(join(__dirname, ...p), 'utf8')) as T;
const f = lies<{ zone: Record<string, unknown>; lage: Lage }>('faelle', 'staefa-bergstrasse-12.json');
const roh = lies<UmgebungRoh>('umgebung', 'staefa.json');
const gel = lies<GelaendeRaster>('umgebung', 'staefa-gelaende.json');
const recht = baurecht(regelnAusZh(f.zone), 'ZH');
const kern = kernzoneLesen(recht, f.lage);

const drin = (r: Rechteck, x: number, y: number, rand = 0) => x > r.x0 - rand && x < r.x1 + rand && y > r.y0 - rand && y < r.y1 + rand;

/** Alle Punkte (5 cm), die man auf einem Geschoss von `start` aus erreicht: Boden ist Raum oder Türöffnung, 0.30 m Abstand zu allem anderen. */
function erreichbar(p: AnbauPlan, g: number, start: [number, number]): (x: number, y: number) => boolean {
  const s = 0.05, nx = Math.round(p.L / s) + 1, ny = Math.round((p.T + 1) / s) + 1, i0 = Math.round(1 / s);
  const boeden = [...p.raeume.filter(r => r.geschoss === g).flatMap(r => r.teile), ...p.tueren.filter(t => t.geschoss === g).map((t): Rechteck => (t.achse === 'x' ? { x0: t.bei - t.breite / 2, x1: t.bei + t.breite / 2, y0: t.wand[0], y1: t.wand[1] } : { x0: t.wand[0], x1: t.wand[1], y0: t.bei - t.breite / 2, y1: t.bei + t.breite / 2 })),
    // Das Podest des Treppenhauses vor beiden Wohnungstüren, 1 m davon.
    { x0: p.mitte - TREPPE.lauf - TREPPE.auge / 2, x1: p.mitte + TREPPE.lauf + TREPPE.auge / 2, y0: -1, y1: 0 }];
  // Stühle lassen sich verschieben, Tische nicht.
  const zu = p.moebel.filter(m => m.geschoss === g && !['stuhl', 'herd', 'spuele'].includes(m.art)).map(m => m.r);
  const boden = new Uint8Array(nx * ny);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x = i * s, y = (j - i0) * s; if (boeden.some(r => drin(r, x, y, 0.011)) && !zu.some(r => drin(r, x, y, -0.001))) boden[i * ny + j] = 1; }
  // Ein Mensch ist 0.60 m breit: seine Mitte bleibt 0.28 m von allem, was nicht Boden ist (0.02 m Raster).
  const k = Math.round(0.28 / s), frei = new Uint8Array(nx * ny);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    let ok = boden[i * ny + j] === 1;
    for (let a = -k; ok && a <= k; a++) for (let b = -k; b <= k; b++) { if (a * a + b * b > k * k) continue; const u = i + a, v = j + b; if (v < 0) continue; if (u < 0 || u >= nx || v >= ny || !boden[u * ny + v]) { ok = false; break; } }
    if (ok) frei[i * ny + j] = 1;
  }
  const sieht = new Uint8Array(nx * ny), offen = [[Math.round(start[0] / s), Math.round(start[1] / s) + i0]];
  if (!frei[offen[0][0] * ny + offen[0][1]]) return () => false;
  sieht[offen[0][0] * ny + offen[0][1]] = 1;
  while (offen.length) { const [i, j] = offen.pop()!; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b, q = u * ny + v; if (u >= 0 && v >= 0 && u < nx && v < ny && frei[q] && !sieht[q]) { sieht[q] = 1; offen.push([u, v]); } } }
  return (x, y) => sieht[Math.round(x / s) * ny + Math.round(y / s) + i0] === 1;
}

// 30° (gemessene Umgebung) und 40° (so rechnet die Seite ohne Messung).
describe.each([30, 40])('Grundriss des Anbaus bei %i° Dachneigung', neigung => {
  const e = bestandMitAnbauFuer(recht, f.lage, kern, neigung, null, roh.gebaeude, [], gel)!;
  const p = e.anbau.plan!;
  const m = ortsmodellBestand({ lage: f.lage, kern, anbau: e, neigung, hoeheAnbau: 7.5, gemessen: roh.gebaeude, gelaende: gel });
  const anbau = m.koerper.find(k => k.art === 'anbau')!;

  it('vier Wohnungen mit Räumen, und die Fläche ist ihre Summe, nicht Fläche × 0.77', () => {
    expect(p.wohnungen).toHaveLength(4);
    expect(p.wohnungen.map(w => w.zimmer)).toEqual([3.5, 2, 5.5, 2.5]);
    const summe = p.raeume.reduce((s, r) => s + r.teile.reduce((x, t) => x + (t.x1 - t.x0) * (t.y1 - t.y0), 0), 0);
    expect(p.wohnungen.reduce((s, w) => s + w.m2, 0)).toBeCloseTo(summe, 6);
    expect(Math.abs(e.anbau.hnf - summe)).toBeLessThanOrEqual(1);
    expect(e.anbau.hnfVoll).not.toBe(2 * Math.round(e.anbau.m2 * HNF_FAKTOR));
    for (const w of p.wohnungen) for (const art of ['wohnen', 'bad', 'gang']) expect(p.raeume.some(r => r.wohnung === w.nr && r.art === art)).toBe(true);
  });

  it('Räume überdecken sich nicht, liegen in den Mauern und lassen Platz für die Wände', () => {
    for (let g = 0; g < p.boeden.length; g++) {
      const ts = [...p.raeume.filter(r => r.geschoss === g).flatMap(r => r.teile), ...p.treppen.filter(t => t.geschoss === g || t.geschoss === g - 1).map(t => t.r)];
      for (const t of ts) { expect(t.x0).toBeGreaterThanOrEqual(WAND.aussen - 1e-9); expect(t.x1).toBeLessThanOrEqual(p.L - WAND.aussen + 1e-9); expect(t.y0).toBeGreaterThanOrEqual(WAND.aussen - 1e-9); expect(t.y1).toBeLessThanOrEqual(p.T - WAND.aussen + 1e-9); expect(t.x1 - t.x0).toBeGreaterThan(0); expect(t.y1 - t.y0).toBeGreaterThan(0); }
      for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) expect(Math.max(0, Math.min(ts[i].x1, ts[j].x1) - Math.max(ts[i].x0, ts[j].x0) - 1e-6) * Math.max(0, Math.min(ts[i].y1, ts[j].y1) - Math.max(ts[i].y0, ts[j].y0) - 1e-6)).toBe(0);
    }
  });

  it('jedes Zimmer ab 10 m² (§ 303 PBG), Gänge ab 1.20 m, innere Treppe 0.90 m (§ 305), Fenster ab einem Zehntel (§ 302)', () => {
    for (const r of p.raeume.filter(x => x.art === 'zimmer' || x.art === 'wohnen')) { expect(r.m2).toBeGreaterThanOrEqual(10 - 1e-6); expect(r.licht).toBeGreaterThanOrEqual(r.m2 / 10); }
    for (const r of p.raeume.filter(x => x.art === 'gang' && x.geschoss < p.vollgeschosse)) expect(Math.max(...r.teile.map(t => Math.min(t.x1 - t.x0, t.y1 - t.y0)))).toBeGreaterThanOrEqual(1.2 - 1e-9);
    for (const t of p.treppen) expect(t.r.x1 - t.r.x0).toBeCloseTo(INNENTREPPE.breite, 9);
    // Jedes Fenster gehört zu einem Raum, keines führt in eine Wand.
    for (const x of p.fenster) expect(raumHinter(p, x), JSON.stringify(x)).not.toBeNull();
  });

  it('jeder Raum ist von der Haustür aus zu Fuss erreichbar', () => {
    const t = e.treppe!;
    // Haustür vor dem ersten Lauf, dann von Podest zu Podest bis vor die Wohnungstüren.
    expect(t.dach.stufe / 2 + FASSADE.tuerB / 2).toBeLessThan(t.laeufe[0].x0);
    for (let g = 0; g < p.vollgeschosse; g++) expect(t.podeste.some(x => x.an === 'anbau' && x.geschoss === g)).toBe(true);
    t.laeufe.forEach((l, i) => expect([l.von, l.bis]).toEqual([t.podeste[i].z, t.podeste[i + 1].z]));
    let geprueft = 0;
    const alleDa = (g: number, start: [number, number], wohnungen: number[]) => {
      const da = erreichbar(p, g, start);
      for (const r of p.raeume.filter(x => x.geschoss === g && wohnungen.includes(x.wohnung))) {
        let ja = false;
        for (const q of r.teile) for (let x = q.x0 + 0.05; x < q.x1 && !ja; x += 0.05) for (let y = q.y0 + 0.05; y < q.y1; y += 0.05) if (da(x, y)) { ja = true; break; }
        expect(ja, `${r.name} der Wohnung ${r.wohnung + 1} im Geschoss ${g}`).toBe(true);
        geprueft++;
      }
      return da;
    };
    for (let g = 0; g < p.vollgeschosse; g++) {
      const da = alleDa(g, [p.mitte, -0.5], p.wohnungen.filter(w => w.geschosse.includes(g)).map(w => w.nr));
      for (const s of p.treppen.filter(x => x.geschoss === g)) {
        // Der Antritt der inneren Treppe, dann oben der Austritt.
        const xm = (s.r.x0 + s.r.x1) / 2;
        expect(da(xm, s.r.y0 - 0.35), `Antritt Wohnung ${s.wohnung + 1}`).toBe(true);
        alleDa(g + 1, [xm, s.r.y1 + 0.35], [s.wohnung]);
      }
    }
    expect(geprueft).toBe(p.raeume.length);
  });

  it('merkt es, wenn eine Küche die Öffnung ins Wohnen verstellt (Kontrolle der Wegprüfung)', () => {
    const o = p.tueren.find(t => t.geschoss === 0 && t.ohneBlatt && t.wohnung === 0)!;
    const zu: AnbauPlan = { ...p, moebel: [...p.moebel, { art: 'kueche', geschoss: 0, wohnung: 0, r: { x0: o.bei - 0.8, x1: o.bei + 0.8, y0: o.wand[1], y1: o.wand[1] + 0.6 } }] };
    const mitte = p.raeume.find(r => r.wohnung === 0 && r.art === 'wohnen')!.teile[0], punkt = [(mitte.x0 + mitte.x1) / 2, mitte.y1 - 0.4] as const;
    expect(erreichbar(p, 0, [p.mitte, -0.5])(...punkt)).toBe(true);
    expect(erreichbar(zu, 0, [p.mitte, -0.5])(...punkt)).toBe(false);
  });

  it('Türen schlagen nicht in Möbel', () => {
    for (const t of p.tueren.filter(x => !x.ohneBlatt)) {
      const h = t.breite / 2, a = t.auf > 0 ? t.wand[1] : t.wand[0] - t.breite, b = a + t.breite;
      const r: Rechteck = t.achse === 'x' ? { x0: t.bei - h, x1: t.bei + h, y0: a, y1: b } : { x0: a, x1: b, y0: t.bei - h, y1: t.bei + h };
      for (const q of p.moebel.filter(x => x.geschoss === t.geschoss && x.wohnung === t.wohnung)) expect(Math.max(0, Math.min(r.x1, q.r.x1) - Math.max(r.x0, q.r.x0) - 0.03) * Math.max(0, Math.min(r.y1, q.r.y1) - Math.max(r.y0, q.r.y0) - 0.03), `${q.art} vor Tür bei ${t.bei.toFixed(2)}, Geschoss ${t.geschoss}`).toBe(0);
    }
  });

  it('jede Wohnung hat einen Aussenraum am Wohnen, 2 m tief auf höchstens einem Drittel der Fassade (§ 260 Abs. 3 PBG alt)', () => {
    for (const w of p.wohnungen) {
      const x = p.plaetze.find(q => q.wohnung === w.nr)!;
      expect(x.m2).toBeGreaterThanOrEqual(6);
      const t = p.fenster.find(q => q.wohnung === w.nr && q.art === 'fenstertuer')!;
      expect(t.seite).toBe(x.seite);
      expect(raumHinter(p, t)!.art).toBe('wohnen');
      const [a, b] = x.seite === 'garten' ? [x.r.x0, x.r.x1] : [x.r.y0, x.r.y1];
      expect(t.bei - t.b / 2).toBeGreaterThanOrEqual(a); expect(t.bei + t.b / 2).toBeLessThanOrEqual(b);
    }
    for (const seite of ['garten', 'anfang', 'ende'] as const) {
      const eg = p.plaetze.filter(x => x.seite === seite && x.geschoss === 0), lang = eg.reduce((s, x) => s + (seite === 'garten' ? x.r.x1 - x.r.x0 : x.r.y1 - x.r.y0), 0);
      expect(lang).toBeLessThanOrEqual((seite === 'garten' ? p.L : p.T) * BALKON.anteil + 1e-9);
    }
  });

  it('Gebäudehöhe: an jeder Ecke höchstens 7.5 m vom gewachsenen Boden bis zur Traufe (§ 280 Abs. 1 PBG alt), Kniestock höchstens 0.90 m', () => {
    for (const [x, y] of [[0, 0], [p.L, 0], [p.L, p.T], [0, p.T]]) expect(e.anbau.traufe + e.null0! - hoeheIm(gel, p.welt(x, y))).toBeLessThanOrEqual(7.5 + 1e-9);
    const tan = Math.tan((neigung * Math.PI) / 180);
    expect(p.kniestock + 0.4 * tan).toBeLessThanOrEqual(0.9 + 1e-9);
    expect(e.anbau.traufe).toBeCloseTo(0.3 + 2 * 2.75 + p.kniestock, 9);
    // Im Dachgeschoss 2.30 m über der halben Fläche (§ 304 Abs. 3): ohne Kniestock waren es unter 30° zwei Fünftel.
    expect(p.dach!.anteilHoch).toBeGreaterThanOrEqual(0.5);
  });

  it('die Fassaden zeigen genau die Fenster des Grundrisses, übereinander, Läden überdecken nichts', () => {
    const bilder = fassade(anbau, null, m.koerper);
    expect(bilder.flatMap(b => b.fenster)).toHaveLength(p.fenster.filter(x => x.art !== 'lukarne').length);
    expect(bilder.flatMap(b => b.lukarnen)).toHaveLength(p.fenster.filter(x => x.art === 'lukarne').length);
    for (const b of bilder) {
      for (const u of b.achsen) expect(b.fenster.filter(x => x.z0 < e.anbau.dachboden && Math.abs((x.u0 + x.u1) / 2 - u) < 1e-5)).toHaveLength(2);
      const reihe = [...b.fenster, ...b.laeden].filter(x => x.z1 < 3).sort((a, q) => a.u0 - q.u0);
      for (let i = 1; i < reihe.length; i++) expect(reihe[i].u0).toBeGreaterThanOrEqual(reihe[i - 1].u1 - 1e-6);
      expect(b.lukarnen.reduce((s, l) => s + l.u1 - l.u0, 0)).toBeLessThanOrEqual(b.breite / 3 + 1e-9);
      for (const x of b.fenster.filter(q => q.z0 > e.anbau.traufe - 0.3 && b.wand[0] === 'g')) {
        const ecke = Math.max(Math.abs(x.u0 - b.breite / 2), Math.abs(x.u1 - b.breite / 2));
        expect(x.z1).toBeLessThan(anbau.first! - (ecke * (anbau.first! - anbau.traufe)) / (anbau.tiefe / 2) - 0.4);
      }
    }
  });
});

describe('Sätze zum Dach', () => {
  const e = bestandMitAnbauFuer(recht, f.lage, kern, 30, null, roh.gebaeude)!;
  it('behaupten kein Satteldach «wie die Nachbarn», sondern zählen die gemessenen Dächer', () => {
    const m = ortsmodellBestand({ lage: f.lage, kern, anbau: e, neigung: 30, hoeheAnbau: 7.5, gemessen: roh.gebaeude });
    const alle = [...m.annahmen, ...e.annahmen, e.satz].join(' ');
    expect(alle).not.toMatch(/wie die Nachbarn/);
    expect(alle).toMatch(/Satteldach wie am Bestand, Neigung 30° \(Annahme\); die gemessenen Nachbarn im Modell sind gemischt: 5 Satteldach, 5 Walmdach, 2 Pultdach, 5 Flachdach/);
    expect(alle).toMatch(/mit versetzten Podesten/);
    expect(alle).toMatch(/sein Grundriss bleibt ein Schema: Aufnahme vor Ort nötig/);
  });
  it('ohne Messung: Annahme, die Dächer der Nachbarn sind nicht gemessen', () => {
    const o = bestandMitAnbauFuer(recht, f.lage, kern, 30)!;
    const m = ortsmodellBestand({ lage: f.lage, kern, anbau: o, neigung: 30, hoeheAnbau: 7.5 });
    expect(m.annahmen.join(' ')).toMatch(/Satteldach 30° \(Annahme, die Dächer der Nachbarn sind nicht gemessen\)/);
  });
});
