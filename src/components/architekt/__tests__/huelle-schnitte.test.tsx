/**
 * Ein Haus hat in jeder Zeichnung dasselbe Dach und dasselbe Gelände (vierte Abnahme, 25. Dezember 2026). Je Mangel ein Test;
 * alle waren am Stand davor rot. Gezeichnet wird mit eingeschalteter Weiche (huelle-weiche.ts): auf der Seite bleibt sie aus.
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup as mal } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
vi.mock('@/lib/architekt/huelle-weiche', () => ({ HUELLE_GEPRUEFT: true, STADT_GEPRUEFT: true }));
import { enthaelt, type Punkt } from '@/lib/architekt/geometrie';
import { achsen, bauprojekt, type Bauprojekt } from '@/lib/architekt/projekt';
import { ansichten } from '@/lib/architekt/projekt/ansicht';
import { gelaendeAmHaus } from '@/lib/architekt/projekt/ort';
import { dachmodell } from '@/lib/architekt/projekt/dach';
import { glb } from '@/lib/architekt/projekt/gltf';
import { glbLesen, modellWidersprueche } from '@/lib/architekt/modellpruefung';
import { schnittB, schnittmarken } from '@/lib/architekt/projekt/schnitt-b';
import { zuerich, type Pruefling } from '@/lib/architekt/projekt/__tests__/begehbar-faelle';
import { erdText } from '@/lib/architekt/projekt/gelaende-neu';
import { fall } from '@/lib/architekt/__tests__/faelle';
import type { Hausform } from '@/lib/architekt/projekt/hausform';
import type { Haus, Seite } from '@/lib/architekt/projekt/typen';
import type { Baurecht, BodenArt, Lage, Variante } from '@/lib/architekt/typen';
import { variante } from '@/lib/architekt/volumen';
import { Grundriss } from '../Grundriss';
import { Lageplan } from '../Lageplan';
import { blattMassstab, planset } from '../planset';
import { planfolge } from '@/lib/architekt/projekt/plankopf';
import { SchnittTreppe } from '../SchnittTreppe';
import { AnsichtBild } from '../Varianten';
import { WANDAUFBAUTEN } from '@/lib/architekt/projekt/wand';

const merken = <T,>(f: () => T) => { let x: T | undefined; return () => (x ??= f()); };
const kehlhof = merken(zuerich('maur', 'maur', 'kehlhof', true)), neubrunnen = merken(zuerich('neubrunnen', 'kloten', undefined, true)), hang = merken(zuerich('maurHang', 'maur'));
const doppel = () => kehlhof().find(x => / doppel /.test(x.name))!;

const q = (x0: number, y0: number, x1: number, y1: number): Punkt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
/** Ein erfundenes Rechteck von b × t mit Strasse im Süden und einem Hang. */
function lage(b: number, t: number, z: (p: Punkt) => number, boden: [BodenArt, Punkt[]][] = [], mehr: Partial<Lage> = {}): Lage {
  const nx = 60, ny = 60, x0 = -80, y0 = -80, schritt = 4;
  return { stand: '2026-12-25', umkreis: 40, parzelle: { nummer: '1', egrid: null, bfs: null, flaeche: b * t, umriss: [[q(0, 0, b, t)]] }, nachbarn: [], boden: [['strasse', q(-60, -12, b + 60, 0)] as [BodenArt, Punkt[]], ...boden].map(([art, r]) => ({ art, text: art, egid: null, umriss: [[r]] })),
    unterirdisch: [], baulinien: [], abstandslinien: [], sperrflaechen: [], festlegungen: [], luecken: [], gelaende: [...q(0, 0, b, t), [b / 2, t / 2] as Punkt].map(punkt => ({ punkt, hoehe: z(punkt) })),
    gelaendeRaster: { x0, y0, schritt, nx, ny, z: Array.from({ length: nx * ny }, (_, i) => z([x0 + (i % nx) * schritt, y0 + Math.floor(i / nx) * schritt])) }, ...mehr } as Lage;
}
const HANG_ZUGANG = (a: Punkt) => 450 + 0.34 * a[0];
const sattel: Hausform = { dach: 'sattel', neigung: 35, first: 'laengs', laenge: null, tiefe: null, satz: 'Test', annahme: true, gemessen: true, walmAnteil: 0 };
function rechne(l: Lage, r: Baurecht, form: Hausform | null): { v: Variante; p: Bauprojekt } {
  const v = variante(l, r, 'realistisch');
  if ('grund' in v) throw new Error(v.grund);
  const p = bauprojekt(v, { ...r, hausform: form });
  if ('grund' in p) throw new Error(p.grund);
  return { v, p };
}
/** Der unkomprimierte Inhalt der Seiten eines PDF. */
const seiten = (x: Pick<Pruefling, 'v' | 'p'>) => (planset(x.p, x.v, 'Test').output() as string).split('endstream').filter(s => / re\b| l\b/.test(s));
const texte = (s: string) => [...s.matchAll(/\(((?:[^()\\]|\\.)*)\) Tj/g)].map(m => m[1]);

describe('Ein Dach je Gebäude, in jeder Ausgabe', () => {
  it('Doppelhaus: Planset, Seite und .glb zeigen denselben First und dieselbe Giebelrichtung', () => {
    const x = doppel(), gel = x.v.ort?.gelaende ?? null, bilder = ansichten(x.p.haeuser[0], x.p.wand ?? 0.4, gel, x.p.haeuser);
    const first = bilder[0].dachform.art === 'sattel' ? bilder[0].dachform.first : NaN;
    expect(first).toBeGreaterThan(6);
    const blaetter = seiten(x).filter(s => texte(s).some(t => /^ANSICHT /.test(t)));
    // Ein Blatt für das Gebäude, nicht je Haushälfte eines mit eigenem Dach.
    expect(blaetter).toHaveLength(1);
    const firste = texte(blaetter[0]).filter(t => t.startsWith('First '));
    expect(firste).toHaveLength(4);
    for (const t of firste) expect(t).toContain(`First +${first.toFixed(2)}`);
    // Das Modell zum Herunterladen: höchster Punkt der Ziegel ist der First; was darin steht, misst modellpruefung.ts an der Datei.
    const datei = glb(x.p, { gel, grundstueck: x.v.baufeld.grundstueck }), ziegel = glbLesen(datei).filter(d => d.stoff === 'Ziegel').flatMap(d => d.p.map(q => q[1]));
    expect(ziegel.reduce((a, b) => Math.max(a, b), -Infinity)).toBeCloseTo(first, 1);
    expect(modellWidersprueche(datei, x.p, gel)).toEqual([]);
  }, 120_000);

  it('keine Linie des Ansichtenblatts läuft über den Blattrand oder durch den Plankopf', () => {
    // Eine Öffnung genau von der Seite war ein Vieleck ohne Breite: mit spitzen Ecken wurde daraus ein Strich über das Blatt.
    const s = seiten(doppel()).find(t => texte(t).some(z => /^ANSICHT /.test(z)))!;
    expect(s).toMatch(/\n1 j\n/);
    const vor = s.slice(s.indexOf('\n1 j\n'));
    let pfad: number[][] = [], flach = 0;
    for (const z of vor.split('\n')) { const m = /^(-?[\d.]+) (-?[\d.]+) [ml]$/.exec(z.trim()); if (m) pfad.push([+m[1], +m[2]]); else if (/^(f|B|S|h)/.test(z.trim())) { if (/^(B|f)/.test(z.trim()) && pfad.length > 2 && Math.max(...pfad.map(p => p[0])) - Math.min(...pfad.map(p => p[0])) < 0.1) flach++; if (z.trim() !== 'h') pfad = []; } }
    expect(flach).toBe(0);
  }, 120_000);

  it('frei stehende Häuser am selben Ort: Plan mit Schräge heisst Dach mit Schräge, auch beim kleinsten Haus', () => {
    // Zwei gestaffelte Häuser mit zwei Vollgeschossen: das kleinere wurde zur Villa mit Flachdach, sein Dachgeschoss hatte Schrägen.
    const r = fall('maur').recht, { v, p } = rechne(lage(36, 70, a => 450 - 0.18 * a[1]), r, sattel);
    expect(p.haeuser.length).toBeGreaterThan(1);
    for (const k of p.haeuser) {
      expect(k.gestalt?.dach).toBe('sattel');
      const a = ansichten(k, p.wand ?? 0.4, v.ort?.gelaende ?? null, p.haeuser);
      expect(a.every(b => b.dachform.art === 'sattel')).toBe(true);
      const s = schnittB(k, v.ort?.gelaende)!;
      expect(s.dach).toBeDefined();
      // Über jedem Geschoss liegt eine Decke; über dem obersten Vollgeschoss trägt sie das Dach.
      const bild = mal(h(SchnittTreppe, { s, titel: '' }));
      expect((bild.match(/data-teil="decke"/g) ?? []).length).toBeGreaterThanOrEqual(s.geschosse.filter(g => !g.dach).length + 1);
      expect(bild).toContain('data-teil="dachflaeche"');
    }
  }, 60_000);

  it('Walmdach: der Schnitt B–B zeigt das Dach, das dort steht, nicht das volle Dreieck bis zum First', () => {
    // Zufallsziehung 25. Dezember, Winterthur: das Treppenhaus lag unter der Walmfläche, der Schnitt zeichnete den First darüber.
    let unterWalm = 0;
    for (const [b, t] of [[24, 26], [30, 30], [40, 30], [44, 34]]) for (const k0 of rechne(lage(b, t, () => 450), fall('maur').recht, { ...sattel, dach: 'walm' }).p.haeuser) for (const x of [0.12, 0.3, 0.5]) {
      // Ein Walmdach mit dem Treppenhaus an jeder Stelle: hier zählt nur, was der Schnitt dort zeichnet.
      const k: Haus = { ...k0, dachraum: undefined, grundrisse: k0.grundrisse.filter(g => !g.dachraum), gestalt: { ...k0.gestalt!, dach: 'walm', walmEnden: [true, true] } };
      const s = schnittB(k, undefined, x * k.koerper.laenge)!, { inLandesnetz } = achsen(k.koerper), m = dachmodell({ haeuser: [k] }, k.grundrisse[0].band.x0);
      const oben = s.dach!.band.slice(0, s.dach!.band.length / 2), bei = (u: number) => { const i = Math.max(1, oben.findIndex(q => q[0] >= u)), [p, q] = [oben[i - 1], oben[i]]; return p[1] + ((q[1] - p[1]) * (u - p[0])) / (q[0] - p[0] || 1); };
      for (let u = 0.1; u < s.tiefe; u += 0.5) expect(Math.abs(bei(u) - m.hoehe(inLandesnetz([s.x, u]))!), `${b} × ${t}, ${u.toFixed(1)}`).toBeLessThan(0.05);
      if (Math.max(...oben.map(q => q[1])) < s.dach!.first - 0.1) { unterWalm++; expect(mal(h(SchnittTreppe, { s, titel: '' }))).toContain('data-teil="dahinter-dach"'); }
    }
    expect(unterWalm).toBeGreaterThan(0);
  }, 120_000);

  it('unter der Walmfläche endet keine Treppe: an der Stirnseite trägt das Haus ein Satteldach, und der Grund steht da', () => {
    let gewechselt = 0;
    for (const [b, t] of [[24, 26], [26, 30], [30, 30], [40, 30]]) {
      const { p } = rechne(lage(b, t, () => 450), fall('maur').recht, { ...sattel, dach: 'walm' });
      for (const k of p.haeuser) {
        const dg = k.grundrisse.find(g => g.dachraum), d = dg?.dachraum;
        if (k.gestalt!.dach === 'sattel') { gewechselt++; expect(p.offen.join()).toMatch(/Satteldach statt Walmdach/); }
        // Von Hand: Kniestock und Steigung bis zur Stirnseite, 0.40 m Dach, 0.30 m vor der Wand.
        if (d) for (const c of dg!.kerne) for (const [walm, ab] of [[d.walmEnden[0], c.rahmen.x0 + 0.3], [d.walmEnden[1], k.koerper.laenge - c.rahmen.x1 + 0.3]] as const) if (walm) expect(d.kniestock + Math.tan((d.neigung * Math.PI) / 180) * ab - 0.4, `${b} × ${t}`).toBeGreaterThanOrEqual(2.1 - 1e-6);
      }
    }
    expect(gewechselt).toBeGreaterThan(0);
  }, 120_000);

  it('der Schnitt A–A läuft in keinem Haus in einer Wand entlang', () => {
    const lang = (k: Haus, x: number) => Math.max(0, ...k.grundrisse.flatMap(g => g.waende).flatMap(v => { const ys: number[] = []; for (const r of v) r.forEach((a, i) => { const b = r[(i + 1) % r.length]; if ((a[0] > x + 1e-4) !== (b[0] > x + 1e-4)) ys.push(a[1] + ((b[1] - a[1]) * (x + 1e-4 - a[0])) / (b[0] - a[0])); }); ys.sort((a, b) => a - b); return ys.flatMap((y, i) => (i % 2 ? [y - ys[i - 1]] : [])); }));
    const alle = [...neubrunnen(), ...kehlhof(), ...hang()];
    for (const { p, name } of alle) expect(lang(p.haeuser[0], schnittmarken(p.haeuser[0], true)[0].x), name).toBeLessThan(1);
  }, 180_000);
});

describe('Ein Gelände vor jeder Öffnung', () => {
  const frei = (p: Bauprojekt, v: Variante) => p.haeuser.flatMap(k => {
    const { inLandesnetz } = achsen(k.koerper), z = gelaendeAmHaus(k.koerper, v.ort?.gelaende), L = k.koerper.laenge, T = k.koerper.tiefe;
    const vor = (s: Seite, a: number, b: number) => Math.max(...[0, 0.25, 0.5, 0.75, 1].map(f => { const m = a + (b - a) * f; return z(inLandesnetz(s === 'vorn' ? [m, T] : s === 'hinten' ? [m, 0] : s === 'ende' ? [L, m] : [0, m])); }));
    return k.grundrisse.filter(g => g.geschoss.name === 'Erdgeschoss').flatMap(g => g.wohnungen).flatMap(w => w.raeume).flatMap(r => [
      ...(r.art === 'loggia' ? (r.offen ?? []).map(s => { const t = r.teile[0]; return s === 'vorn' || s === 'hinten' ? vor(s, t.x0, t.x1) : vor(s, t.y0, t.y1); }) : []),
      ...r.fenster.filter(f => f.seite !== 'loggia').map(f => { const i = f.seite === 'vorn' || f.seite === 'hinten' ? 0 : 1, b = Math.abs(f.b[i] - f.a[i]); return vor(f.seite as Seite, Math.min(f.a[i], f.b[i]), Math.max(f.a[i], f.b[i])) - Math.max(0, k.grundrisse[1].geschoss.bis - k.grundrisse[1].geschoss.von - 0.5 - f.flaeche / b); }),
    ]);
  });
  it('höchstens 0.15 m über jeder Loggia und jedem Glas, und der Befund misst dasselbe', () => {
    const r = fall('maur').recht, je = [0.1, 0.16, 0.22].flatMap(n => [0, Math.PI / 2, Math.PI, -Math.PI / 2].map(w => rechne(lage(34, 40, a => 450 + n * (a[0] * Math.cos(w) + a[1] * Math.sin(w))), r, sattel)));
    expect(Math.max(...je.flatMap(({ p, v }) => frei(p, v)))).toBeLessThanOrEqual(0.155);
    for (const { p } of je) expect(p.befunde.find(x => x.regel === 'Loggien und Fenster über dem Erdreich')).toMatchObject({ ok: true, hart: true });
  }, 180_000);
  it('jede Glastür zur Loggia ist mindestens 1.90 m hoch, in Plan und Ansicht', () => {
    for (const { p, v, name } of neubrunnen()) for (const k of p.haeuser) {
      for (const f of k.grundrisse.flatMap(g => g.wohnungen).flatMap(w => w.raeume).filter(r => r.art === 'zimmer' || r.art === 'wohnen').flatMap(r => r.fenster).filter(f => f.seite === 'loggia')) expect(f.flaeche / Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]), name).toBeGreaterThanOrEqual(1.9);
      for (const l of ansichten(k, p.wand ?? 0.4, v.ort?.gelaende ?? null, p.haeuser).flatMap(a => a.loggien)) if (l.glas) expect(l.glas.z1 - l.glas.z0, name).toBeGreaterThanOrEqual(1.9);
    }
  }, 120_000);
  it('ein Mass über 1.00 m heisst «am Zugang», und der Befund nennt es', () => {
    // Ohne die Regel zum halben Umfang (Maur Art. 36): mit ihr steht das Haus seit dem 28. Dezember so hoch, dass am Zugang nichts mehr tiefer liegt. Geprüft ist die Schrift.
    const m = fall('maur').recht, r = { ...m, hang: { ...m.hang!, darf: { ...m.hang!.darf, umfang: null } } }, { v, p } = rechne(lage(34, 40, HANG_ZUGANG), r, sattel), k = p.haeuser[0];
    // Wo die Bauordnung 1.50 m zulässt (Horgen, Winterthur, Bülach), sind 1.40 m das Haus selbst, kein Zugang.
    expect(erdText({ art: 'Abgrabung', mass: 1.4, wo: 'am Zugang', tief: 1.5 })).toBe('Abgrabung 1.40');
    expect(erdText({ art: 'Abgrabung', mass: 1.6, wo: 'am Zugang', tief: 1.5 })).toBe('Abgrabung am Zugang 1.60');
    const bild = ansichten(k, p.wand ?? 0.4, v.ort?.gelaende ?? null, p.haeuser).map(a => mal(h(AnsichtBild, { a, wand: WANDAUFBAUTEN.putz }))).join('');
    const zahlen = [...bild.replace(/<\/text><text[^>]*>/g, ' ').matchAll(/Abgrabung ([^<\d]*)([\d.]+)/g)].map(m => [m[1], +m[2]] as const), tief = zahlen.filter(z => z[1] > 1.005);
    expect(tief.length).toBeGreaterThan(0);
    for (const [wort] of tief) expect(wort).toContain('am Zugang');
    expect(p.befunde.find(b => b.regel === 'Keller am Hang')!.ist).toMatch(/am Zugang zur Haustür [12]\.\d\d m tief, mit Mauern/);
  }, 60_000);
});

describe('Zeichnung und Text nennen dieselbe Erdarbeit', () => {
  it('neben Zufahrt und Feldern am steilen Bord ist nirgends mehr als 1.00 m abgegraben; wäre es mehr, sagte es der Satz zur Parkierung', () => {
    // Bis zum 25. Dezember schnitt die Böschung hier tiefer ein, und der Satz musste es nennen; seither suchen sich Zufahrt und Felder eine Lage, in der
    // auch die Böschung innerhalb von 1.00 m bleibt (garage.ts). Gemessen im Raster von 0.5 m, 5 cm Toleranz.
    for (const [b, t, hang, bis] of [[40, 50, 0.35, 5], [30, 50, 0.45, 5], [40, 50, 0.6, 8]]) {
      const { v, p } = rechne(lage(b, t, a => 450 + hang * Math.min(bis, Math.max(0, a[1]))), fall('maur').recht, sattel), g = v.ort?.gelaende, k = p.haeuser[0].koerper, neu = gelaendeAmHaus(k, g), roh = gelaendeAmHaus(k, g, true);
      const r = v.baufeld.grundstueck[0][0], xs = r.map(q => q[0]), ys = r.map(q => q[1]);
      let tief = 0;
      for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.5) for (let y = Math.min(...ys); y <= Math.max(...ys); y += 0.5) if (enthaelt(v.baufeld.grundstueck, [x, y]) && p.aussen!.eingaenge.every(e => Math.hypot(e.tuer[0] - x, e.tuer[1] - y) > 6)) tief = Math.max(tief, roh([x, y]) - neu([x, y]));
      const m = /In der Böschung daneben bis ([\d.]+) m abgegraben/.exec(p.garage!.satz);
      if (m) expect(Math.abs(+m[1] - tief)).toBeLessThan(0.2); else expect(tief).toBeLessThanOrEqual(1.05);
    }
  }, 120_000);
});

describe('Lesbar', () => {
  /** Die Kästen der Texte einer Gruppe, geschätzt aus Zeichenzahl und Schriftgrösse. */
  const kaesten = (svg: string, teil: string) => [...svg.matchAll(new RegExp(`<g[^>]*data-teil="${teil}"[^>]*>(.*?)</g>`, 'gs'))].flatMap(g => [...g[1].matchAll(/<text x="([-\d.]+)" y="([-\d.]+)"([^>]*)>([^<]*)</g)].map(m => { const fs = +(/font-size="([\d.]+)"/.exec(m[3])?.[1] ?? 0), b = m[4].length * fs * 0.5, x = +m[1] - (/text-anchor="end"/.test(m[3]) ? b : 0); return { x0: x, x1: x + b, y0: +m[2] - 0.75 * fs, y1: +m[2], text: m[4] }; }));
  it('Masse des Geländes im Schnitt B–B überdecken sich nicht und liegen unter der Geländelinie', () => {
    for (const { p, v, name } of [...hang(), ...kehlhof()]) for (const k of p.haeuser) {
      const s = schnittB(k, v.ort?.gelaende); if (!s?.gelaende) continue;
      // Die Schrift gibt es zweimal, für das Handy grösser: gezeigt wird immer nur eine.
      const breiten = mal(h(SchnittTreppe, { s, titel: '' })).split('data-breite=').slice(1);
      expect(breiten).toHaveLength(2);
      for (const bild of breiten) {
        const t = kaesten(bild, 'erdarbeit');
        t.forEach((a, i) => t.slice(i + 1).forEach(b => expect(a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1, `${name} ${a.text} auf ${b.text}`).toBe(false)));
        for (const a of t) for (const l of [s.gelaende.neu, s.gelaende.gewachsen]) for (const [u, z] of l) if (u > a.x0 && u < a.x1) expect(-z, `${name} ${a.text}`).toBeLessThanOrEqual(a.y0 + 0.02);
      }
    }
  }, 120_000);
  it('die Fusszeile des obersten Geschosses passt in das Bild', () => {
    // Ein schmales Haus unter flachem Schrägdach: Estrich, die längste Zeile.
    const { p } = rechne(lage(28, 18, () => 450), fall('maur').recht, { ...sattel, neigung: 25 });
    expect(p.haeuser[0].dachraum).toBeUndefined();
    for (const k of p.haeuser) for (const g of k.grundrisse) {
      const s = mal(h(Grundriss, { haus: k, geschoss: g, titel: '', breite: 560, kanton: 'ZH' } as never)), [, , b] = /viewBox="([\d. -]+)"/.exec(s)![1].split(' ').map(Number);
      const zeilen = [.../data-teil="kote"[^>]*>(.*?)<\/text>/s.exec(s)![1].matchAll(/(?:<tspan x="([\d.]+)"[^>]*>)?([^<]+)/g)];
      const x0 = +(/data-teil="kote" x="([\d.]+)"/.exec(s)?.[1] ?? 0);
      for (const z of zeilen) expect((z[1] ? +z[1] : x0) + z[2].trim().length * 11 * 0.5, `${g.kurz}: ${z[2]}`).toBeLessThanOrEqual(b);
    }
  }, 60_000);
  it('eine Waldabstandslinie, die Baufeld wegnimmt, steht in Lageplan und Legende', () => {
    const wald: [BodenArt, Punkt[]] = ['wald', q(-60, 50, 100, 90)], linie = { art: 'waldabstand' as const, linie: [[-60, 26], [100, 26]] as Punkt[], wirkseite: null, dokument: null };
    const l = lage(40, 40, () => 450, [wald], { abstandslinien: [linie] }), { v, p } = rechne(l, fall('maur').recht, null);
    expect(v.baufeld.abzuege.some(a => a.titel === 'Vor der Waldabstandslinie')).toBe(true);
    const s = mal(h(Lageplan, { lage: l, feld: v.baufeld, koerper: v.koerper, aussen: p.aussen, titel: '' }));
    expect(s).toContain('data-teil="waldabstand"');
    expect(s).toContain('Waldabstandslinie');
    // Nimmt sie nichts weg, steht sie nicht da.
    const weit = lage(40, 40, () => 450, [wald], { abstandslinien: [{ ...linie, linie: [[-60, 46], [100, 46]] }] }), o = rechne(weit, fall('maur').recht, null);
    expect(mal(h(Lageplan, { lage: weit, feld: o.v.baufeld, koerper: o.v.koerper, titel: '' }))).not.toContain('Waldabstandslinie');
  }, 60_000);
  it('die Ansichten füllen ihr Blatt: das Doppelhaus steht grösser als 1:200', () => {
    const x = doppel(), bl = planfolge(x.p).find(b => b.art === 'ansicht')!;
    expect(Number(blattMassstab(bl, x.p, x.v).slice(2))).toBeLessThan(200);
  }, 60_000);
});
