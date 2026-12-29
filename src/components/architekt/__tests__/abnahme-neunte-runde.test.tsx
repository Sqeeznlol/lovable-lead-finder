/**
 * Neunte unabhängige Abnahme (27. Dezember 2026, Stand b06998f: mit offener Weiche Nein, knapp). Je Befund ein Test, der dort rot ist: eine Stützmauer, die an der Ecke
 * eines Parkfelds abbricht (M1), ein Spalt zwischen Stützmauer und Hauswand (M2), ein Bericht, der «alle Befunde eingehalten» schrieb, zwei Himmelsrichtungen für
 * denselben Zugang, verschobene Fussnoten, ein verschwiegener Gestaltungsplan, und Werkstattwörter auf der Seite.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ProjektAnnahmen, ProjektOffen } from '@/components/architekt/Bauprojekt';
import { KernzoneSchutz } from '@/components/architekt/KernzoneSchutz';
import { auftragRechnen, type Ergebnis } from '@/components/architekt/plan';
import { AnsichtBild } from '@/components/architekt/Varianten';
import { Seiten } from '@/components/bericht/Seiten';
import { fall } from '@/lib/architekt/__tests__/faelle';
import { aussenPruefen } from '@/lib/architekt/aussenpruefung';
import type { Punkt } from '@/lib/architekt/geometrie';
import { achsen } from '@/lib/architekt/projekt';
import { ansicht, ansichtenVon, fassadeLage } from '@/lib/architekt/projekt/ansicht';
import { gelaendeGestalten } from '@/lib/architekt/projekt/gelaende-neu';
import { gelaendeAmHaus, type Ort } from '@/lib/architekt/projekt/ort';
import { empfohleneVariante, standVon } from '@/lib/architekt/projekt/stand';
import { mauernVon } from '@/lib/architekt/projekt/stuetzmauer';
import type { Bauprojekt, Befund, Haus } from '@/lib/architekt/projekt/typen';
import { WANDAUFBAUTEN } from '@/lib/architekt/projekt/wand';
import type { Stuetzmauer, Variante } from '@/lib/architekt/typen';
import { berichtModell, type Bericht } from '@/lib/bericht';
import { befundSatz } from '@/lib/bericht/befund-stand';
import { eingabeAusStudie } from '@/lib/bericht/eingabe';
import { regelnAusZh } from '@/lib/machbarkeit-daten';

vi.mock('@/lib/architekt/huelle-weiche', () => ({ HUELLE_GEPRUEFT: true, STADT_GEPRUEFT: true }));

type Name = 'horgen' | 'maur' | 'maurHang' | 'dietliker50';
const gelesen = (n: Name) => { if (n !== 'horgen') return fall(n); const f = JSON.parse(readFileSync(join(__dirname, '../../../lib/architekt/__tests__/faelle/horgen-rainweg-3.json'), 'utf8')); return { ...f, zone: regelnAusZh(f.zone) }; };
const merk = new Map<Name, Ergebnis>();
const rechne = (n: Name): Ergebnis => { if (!merk.has(n)) { const f = gelesen(n); merk.set(n, auftragRechnen({ lage: f.lage, zone: f.zone, dazu: [] }) as Ergebnis); } return merk.get(n)!; };
const varianten = (e: Ergebnis): { p: Bauprojekt; v: Variante; name: string }[] => e.szenarien.flatMap((s, i) => (s?.szenarien ?? []).flatMap(x => x.fassaden.slice(0, 1).map(f => ({ p: f.projekt, v: f.variante, name: `${e.studie!.varianten[i].art} ${x.id}` }))));
const bericht = (n: Name): Bericht => { const f = gelesen(n), r = rechne(n), { eingabe, luecken } = eingabeAusStudie({ studie: r.studie!, variante: null, zone: f.zone, reihen: null }); return berichtModell({ studie: r.studie!, projekte: r.projekte, szenarien: r.szenarien, eingabe, luecken, datum: new Date('2026-12-27'), kalkulation: null }); };
const gedruckt = (b: Bericht, f: 'investoren' | 'verkauf' | 'nachweise') => { const d = document.createElement('div'); d.innerHTML = renderToStaticMarkup(<Seiten b={b} ort="Ort" fassung={f} />); return d; };

const strecke = (q: Punkt, a: Punkt, b: Punkt) => { const l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, t = l < 1e-9 ? 0 : Math.max(0, Math.min(1, ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / l)); return Math.hypot(a[0] + (b[0] - a[0]) * t - q[0], a[1] + (b[1] - a[1]) * t - q[1]); };
/** Ein Haus von 10 × 8 m auf 100.00, daneben ein Parkfeld von 5 × 5 m in einem Hang; mit `glas` ein Fenster vorn, seine Unterkante so hoch über dem Boden. */
function parkfeld([x, y, richtung, hoch, hang, nach]: number[], glas?: number) {
  const z = Array.from({ length: 400 }, (_, n) => 99.7 + hang * ((-38 + 4 * (n % 20)) * Math.cos(nach) + (-38 + 4 * Math.floor(n / 20)) * Math.sin(nach)));
  const raum = { art: 'zimmer', name: 'Zimmer', teile: [{ x0: 1, y0: 4, x1: 9, y1: 8 }], fenster: [{ seite: 'vorn', a: [2, 8], b: [8, 8], flaeche: 6 * (2.5 - (glas ?? 0)) }] };
  const grundrisse = glas == null ? [] : [{ geschoss: { name: 'Erdgeschoss', art: 'voll', von: 0, bis: 3 }, kerne: [], frei: [], wohnungen: [{ nr: 'EG-1', raeume: [raum] }] }];
  const haus = { name: 'Haus', vorn: Math.PI / 2, grundrisse, koerper: { mitte: [0, 0], laenge: 10, tiefe: 8, richtung: 0, kote: 100, geschosse: [{ name: 'Erdgeschoss', art: 'voll', von: 0, bis: 3, umriss: [[-5, -4], [5, -4], [5, 4], [-5, 4]] }] } } as unknown as Haus;
  const gelaende = { neigung: Math.abs(hang), fall: 0, raster: { x0: -38, y0: -38, schritt: 4, nx: 20, ny: 20, z } }, belag = { mitte: [x, y] as Punkt, laenge: 5, tiefe: 5, richtung, za: 99.7 + hoch, zb: 99.7 + hoch };
  gelaendeGestalten({ ort: { gelaende }, baufeld: { grundstueck: [[[[-30, -30], [30, -30], [30, 30], [-30, 30]]]] } } as never, [haus], () => ({ inLandesnetz: (q: Punkt): Punkt => [q[0] - 5, q[1] - 4], ex: [1, 0], ey: [0, 1] }), { eingaenge: [], park: { gelaende: [belag] } } as never);
  return { mauern: mauernVon(haus.koerper), boden: gelaendeAmHaus(haus.koerper, gelaende as never), belag };
}

describe('M1: die Stützmauer läuft um die Ecke des Parkfelds durch', () => {
  /** Zwischen zwei Enden, die 0.3 bis 1.3 m auseinanderliegen: auf wie vielen Metern der Boden über 0.40 m springt, ohne dass dort eine Mauer steht. */
  const luecke = (w: Stuetzmauer[], boden: (q: Punkt) => number) => {
    const enden = w.flatMap(m => [m.punkte[0].p, m.punkte[m.punkte.length - 1].p]), st = w.flatMap(m => m.punkte.slice(1).map((q, i): [Punkt, Punkt] => [m.punkte[i].p, q.p]));
    let best = 0;
    enden.forEach((a, i) => { for (const b of enden.slice(i + 1)) {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      if (l < 0.3 || l > 1.3) continue;
      let breit = 0;
      for (let s = 0; s <= l; s += 0.05) {
        const c: Punkt = [a[0] + u[0] * s, a[1] + u[1] * s];
        if (st.some(([e, f]) => strecke(c, e, f) < 0.125)) continue;
        if ([-0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3].some(q => Math.abs(boden([c[0] - u[1] * q, c[1] + u[0] * q]) - boden([c[0] - u[1] * (q + 0.1), c[1] + u[0] * (q + 0.1)])) > 0.4)) breit += 0.05;
      }
      best = Math.max(best, breit);
    } });
    return best;
  };
  it.each([[[8.69, 11.98, 0.68, 1.48, 0.23, 5.46]], [[3.99, 10.1, 2.04, 1.24, 0.18, 4.14]], [[-3.1, 13.6, 2.08, 0.52, 0.25, 4.65]], [[6.92, 12.65, 1.98, 1.32, -0.08, 1.15]], [[-3.35, 10.61, 2.32, 0.29, -0.29, 1.94]], [[2.52, 12.7, 0.51, 1.16, -0.18, 0.64]]])('Parkfeld %j: kein Loch zwischen zwei Mauerstücken, und keine Mauer steht im Feld', lage => {
    const { mauern, boden, belag } = parkfeld(lage);
    expect(mauern.length).toBeGreaterThan(0);
    expect(luecke(mauern, boden)).toBeLessThan(0.15);
    const c = Math.cos(belag.richtung), s = Math.sin(belag.richtung);
    for (const m of mauern) m.punkte.slice(1).forEach((q, i) => { for (let t = 0; t <= 1; t += 0.05) { const p = [m.punkte[i].p[0] + (q.p[0] - m.punkte[i].p[0]) * t - belag.mitte[0], m.punkte[i].p[1] + (q.p[1] - m.punkte[i].p[1]) * t - belag.mitte[1]]; expect(Math.max(Math.abs(p[0] * c + p[1] * s), Math.abs(p[1] * c - p[0] * s))).toBeGreaterThan(2.53); } });
  });
  it('fehlen in einer Mauer 0.50 m, sperrt die Freigabe', () => {
    // Dietlikerstrasse 50: die Mauer steht am Parkfeld. In Maur steht sie seit dem 27. Dezember neben der Aussentreppe, und dort nimmt `mauerLuecke` die
    // Stufen aus: ein Loch neben einer Treppe sieht die Freigabe nicht (offen, docs/smart-architekt.md).
    const gross = (x: Stuetzmauer) => x.laenge > 2 && x.hoehe > 0.7, { p, v } = varianten(rechne('dietliker50')).find(x => mauernVon(x.p.haeuser[0].koerper).some(gross))!, graben = p.haeuser[0].koerper.graben!, m = mauernVon(p.haeuser[0].koerper).find(gross)!;
    const satz = (mauern: Stuetzmauer[]) => aussenPruefen({ ...p, haeuser: p.haeuser.map(h => ({ ...h, koerper: { ...h.koerper, graben: [{ ...graben[0], mauern }, ...graben.slice(1)] } })) }, v).map(g => g.satz).join(' ');
    expect(satz(graben[0].mauern!)).not.toMatch(/bricht ab/);
    // Die höchste Strecke der Mauer verliert ihre Mitte: davor und dahinter steht sie weiter.
    const i = m.punkte.slice(1).map((q, n) => ({ n, o: Math.min(q.o - q.u, m.punkte[n].o - m.punkte[n].u), l: Math.hypot(q.p[0] - m.punkte[n].p[0], q.p[1] - m.punkte[n].p[1]) })).filter(x => x.l > 0.3).sort((a, b) => b.o - a.o)[0].n;
    expect(satz([...graben[0].mauern!.filter(x => x !== m), { ...m, punkte: m.punkte.slice(0, i + 1) }, { ...m, punkte: m.punkte.slice(i + 1) }].filter(x => x.punkte.length > 1))).toMatch(/Eine Stützmauer bricht ab, der Boden springt daneben auf 0\.\d\d m ohne Mauer um \d\.\d\d m/);
  }, 600_000);
});

describe('M2: kein Spalt zwischen Stützmauer und Hauswand', () => {
  /** Meter Mauer, die licht unter 0.80 m vor der Fassade y = 4 steht, mit mehr als 0.30 m tieferem Boden dazwischen. */
  const spalt = (w: Stuetzmauer[], boden: (q: Punkt) => number) => { let n = 0; for (const m of w) m.punkte.slice(1).forEach((q, i) => { const a = m.punkte[i], l = Math.hypot(q.p[0] - a.p[0], q.p[1] - a.p[1]); for (let s = 0.05; s < l; s += 0.1) { const x = a.p[0] + ((q.p[0] - a.p[0]) * s) / l, d = a.p[1] + ((q.p[1] - a.p[1]) * s) / l - 4, o = a.o + ((q.o - a.o) * s) / l - 100; if (Math.abs(x) < 5 && d > 0.05 && d < 0.92 && Math.abs(q.p[0] - a.p[0]) > 0.7 * l && o - boden([x, 4 + 0.3 * d]) > 0.3) n++; } }); return n / 10; };
  const lagen = [[-1.07, 8.24, 1.43, 1.31, 0.11, 4.71], [2.27, 8.78, 1.81, 1.52, -0.13, 5.69], [-0.15, 9.32, 0.99, 1.55, -0.24, 3.53], [-2.77, 8.15, 3.06, 1.39, 0.06, 2.81], [-2.35, 8.07, 1.58, 1.47, 0.11, 3.64]];
  it.each(lagen.map(l => [l]))('Parkfeld %j vor einer Wand ohne Glas: bis ans Haus aufgefüllt', lage => {
    const { mauern, boden } = parkfeld(lage);
    expect(spalt(mauern, boden)).toBe(0);
  });
  it.each(lagen.flatMap(l => [0, 0.5, 0.9].map((g): [number[], number] => [l, g])))('Parkfeld %j vor einem Fenster mit Unterkante %d m: kein Spalt, und das Glas liegt über dem Boden', (lage, glas) => {
    const { mauern, boden } = parkfeld(lage, glas);
    expect(spalt(mauern, boden)).toBe(0);
    for (let x = -3; x <= 3; x += 0.1) expect(boden([x, 4.02]), `${x.toFixed(1)} m`).toBeLessThan(glas - 0.1);
  });
  it.each(['maur', 'maurHang', 'horgen'] as const)('%s: keine Variante hat einen Spalt, und in keiner Ansicht liegt Glas unter dem Boden davor', name => {
    for (const { p, v, name: n } of varianten(rechne(name))) {
      const k = p.haeuser[0].koerper, gel = v.ort!.gelaende, neu = gelaendeAmHaus(k, gel);
      let lang = 0;
      for (const m of mauernVon(k)) m.punkte.slice(1).forEach((q, i) => {
        const a = m.punkte[i], l = Math.hypot(q.p[0] - a.p[0], q.p[1] - a.p[1]);
        for (let s = 0.05; s < l; s += 0.1) for (const h of p.haeuser) {
          const { inLandesnetz, ex, ey } = achsen(h.koerper), o = inLandesnetz([0, 0]), c: Punkt = [a.p[0] + ((q.p[0] - a.p[0]) * s) / l, a.p[1] + ((q.p[1] - a.p[1]) * s) / l], x = (c[0] - o[0]) * ex[0] + (c[1] - o[1]) * ex[1], y = (c[0] - o[0]) * ey[0] + (c[1] - o[1]) * ey[1], L = h.koerper.laenge, T = h.koerper.tiefe, r: Punkt = [(q.p[0] - a.p[0]) / l, (q.p[1] - a.p[1]) / l];
          const laengs = Math.abs(r[0] * ex[0] + r[1] * ex[1]), f: Punkt | null = x > 0 && x < L && laengs > 0.7 ? (y > T ? [x, T] : y < 0 ? [x, 0] : null) : y > 0 && y < T && laengs < 0.7 ? (x > L ? [L, y] : x < 0 ? [0, y] : null) : null;
          if (!f) continue;
          const d = Math.hypot(x - f[0], y - f[1]);
          if (d > 0.15 && d < 0.92 && a.o + ((q.o - a.o) * s) / l - k.kote! - neu(inLandesnetz([f[0] + (x - f[0]) * 0.3, f[1] + (y - f[1]) * 0.3])) > 0.3) lang += 0.1;
        }
      });
      expect(lang, `${n}: Meter Mauer vor der Wand`).toBeLessThan(0.35);
      if (p.freigabe?.frei) for (const h of p.haeuser) for (const s of ['vorn', 'hinten', 'anfang', 'ende'] as const) {
        const a = ansicht(h, s, p.wand ?? 0.4, gel), l = fassadeLage(h, s), z = gelaendeAmHaus(h.koerper, gel);
        for (const g of [...a.fenster, ...(a.kellerfenster ?? [])]) for (let u = g.u0 + 0.05; u < g.u1; u += 0.1) { const q: Punkt = [l.o[0] + u * l.d[0] + 0.03 * l.n[0], l.o[1] + u * l.d[1] + 0.03 * l.n[1]]; if (p.haeuser.length === 1) expect(z(q), `${n}, ${a.richtung} bei ${u.toFixed(1)} m`).toBeLessThan(g.z0 + 0.03); }
      }
    }
  }, 900_000);
  it('steht eine Mauer 0.40 m vor der Hauswand und der Boden dazwischen tiefer, sperrt die Freigabe; 1.20 m davor nicht', () => {
    const { p, v } = varianten(rechne('horgen'))[0], h = p.haeuser[0], k = h.koerper, { inLandesnetz } = achsen(k), z = 500;
    const mit = (d: number) => {
      const mauern: Stuetzmauer[] = [{ punkte: [[2, -d], [5, -d]].map(q => ({ p: inLandesnetz(q as Punkt), u: z, o: z + 0.9 })), laenge: 3, hoehe: 0.9 }], ort = { ...v.ort!, gelaende: { ...v.ort!.gelaende!, raster: undefined, ebene: { mitte: k.mitte, hoehe: z, steigung: [0, 0] } } } as unknown as Ort;
      return aussenPruefen({ ...p, aussen: { ...p.aussen!, eingaenge: [], park: null }, haeuser: [{ ...h, koerper: { ...k, kote: z, graben: [{ mitte: k.mitte, laenge: 1, tiefe: 1, richtung: 0, boden: z, nurZugang: true, mauern }] } }] }, { ...v, ort }).map(g => g.satz).join(' ');
    };
    expect(mit(0.4)).toMatch(/Zwischen einer Stützmauer und der Hauswand bleibt auf \d\.\d\d m ein Spalt von 0\.2\d m, 0\.90 m tief/);
    expect(mit(1.2)).not.toMatch(/Hauswand bleibt/);
  }, 600_000);
});

describe('Der Bericht zählt richtig', () => {
  const b = (regel: string, ok: boolean, hart = false, ist = 'zu wenig'): Befund => ({ regel, ok, hart, ist, soll: '', quelle: { art: 'Annahme', text: '' } });
  it('eingehalten, nicht eingehalten und offen stehen getrennt, die wichtigsten beim Namen', () => {
    expect(befundSatz([b('Lift', true), b('Schrittmass', true)])).toBe('alle 2 Befunde eingehalten');
    expect(befundSatz([b('Lift', true), b('Schrittmass', false), b('Lärmseite', false), b('Parkplätze', false), b('Zufahrt für Feuerwehr und Umzug', false, false, 'offen: 57 m hinter der Strasse')])).toBe('1 von 5 Befunden eingehalten; 3 nicht: Parkplätze, Lärmseite, Schrittmass; 1 offen: Zufahrt für Feuerwehr und Umzug');
    expect(befundSatz([b('Lift', true), b('Zugang zum Haus', false, true)])).toBe('1 von 2 Befunden eingehalten; 1 verletzt: Zugang zum Haus');
  });
  it('Horgen: wo weiche Befunde offen sind, steht nirgends «alle … eingehalten», und die Zahl ist die des Projekts', () => {
    const m = bericht('horgen'), nicht = m.projekt!.befunde.filter(q => !q.ok).length, ziel = m.zusammenfassung.ziele.find(q => /Befunde/.test(q.satz))!;
    expect(nicht).toBeGreaterThan(0);
    expect(ziel.satz).toContain(`${m.projekt!.befunde.length - nicht} von ${m.projekt!.befunde.length} Befunden eingehalten`);
    expect(ziel.erfuellt).toBe(false);
    for (const f of ['investoren', 'nachweise', 'verkauf'] as const) expect(gedruckt(m, f).textContent).not.toMatch(/alle \d+ (Befunde|Regeln) eingehalten/i);
  }, 600_000);
});

describe('Der Bericht sagt überall dasselbe', () => {
  it('Horgen: der Zugang kommt auf jedem Blatt von derselben Seite, von der des gezeichneten Wegs', () => {
    const m = bericht('horgen'), satz = m.variante!.setzung!.find(s => /dort beginnt der gezeichnete Weg/.test(s))!, seite = /im ([A-Z]\p{L}+)/u.exec(satz)![1];
    for (const f of ['investoren', 'verkauf', 'nachweise'] as const) {
      const t = gedruckt(m, f);
      for (const x of t.textContent!.matchAll(/Zugang (?:und Lärm )?von (?:der Strasse im |einem Weg im )?(\p{Lu}\p{L}+)/gu)) expect(x[1], `${f}: ${x[0]}`).toBe(seite);
      for (const k of ['Lage', 'Umgebung']) { const blatt = t.querySelector(`[data-kapitel="${k}"]`); if (blatt) expect(blatt.textContent, `${f} ${k}`).toContain(seite); }
    }
    expect(m.risiken.find(r => r.titel === 'Baustellenzufahrt')!.grund).toMatch(/nur über einen Weg/);
  }, 600_000);
  it('die Fussnoten tragen in «Nachweise» dieselben Nummern wie in «Investoren»', () => {
    const m = bericht('horgen'), noten = (f: 'investoren' | 'nachweise') => {
      const l = new Map<string, string>();
      // Am Fuss der Blätter, und in «Nachweise» das ganze Verzeichnis am Schluss.
      for (const q of gedruckt(m, f).querySelectorAll('li')) { const n = q.querySelector('.aui-fn-nr, :scope > sup.aui-fn')?.textContent; if (n) l.set(n, q.textContent!.slice(n.length).trim()); }
      return l;
    };
    const a = noten('investoren'), z = noten('nachweise'), gemeinsam = [...z].filter(([n]) => a.has(n));
    expect(a.size).toBeGreaterThan(40);
    expect(gemeinsam).toHaveLength(a.size);
    for (const [n, t] of gemeinsam) expect(t, `Fussnote ${n}`).toBe(a.get(n));
  }, 600_000);
  it('Kehlhofstrasse 22: der Gestaltungsplan in Auflage steht auf «Baurecht», bei den Risiken und unter den Punkten für die Weiterbearbeitung', () => {
    const m = bericht('maur'), t = gedruckt(m, 'investoren');
    expect(t.querySelector('[data-kapitel="Baurecht"]')!.textContent).toMatch(/Noch nicht rechtskräftig: Kommunaler Gestaltungsplan.*\(in öffentlicher Auflage\)/);
    // Der Satz braucht Platz unter der Tabelle: gross gesetzt lief er unter den Blattrand.
    expect(t.querySelector('[data-kapitel="Baurecht"] .aui-gross')).toBeNull();
    expect(t.querySelector('[data-kapitel="Risiken"]')!.textContent).toContain('Plan im Verfahren');
    expect(m.weiterbearbeitung.join(' ')).toMatch(/Gestaltungsplan.*Bauamt/);
    expect(gedruckt(bericht('horgen'), 'investoren').querySelector('[data-sondernutzung]')).toBeNull();
  }, 900_000);
});

describe('Die Seite spricht nicht aus der Werkstatt', () => {
  it('kein Satz der Rechnung und kein Blatt nennt einen Pfad oder eine Datei, und keine Zahl endet mit «Mio..»', () => {
    for (const n of ['horgen', 'maur'] as const) {
      const e = rechne(n), h = empfohleneVariante(e as never)!, s = standVon(e as never, h.art)!, texte: string[] = [];
      const lies = (x: unknown, tief = 0): void => { if (typeof x === 'string') texte.push(x); else if (x && typeof x === 'object' && tief < 9) for (const y of Object.values(x)) lies(y, tief + 1); };
      lies(s.projekt!.befunde); lies(s.projekt!.annahmen); lies(s.projekt!.offen); lies(s.projekt!.sprache); lies(s.variante!.annahmen); lies(e.studie!.zeilen); lies(e.studie!.grundlagen);
      for (const x of texte) expect(x).not.toMatch(/docs\/|\.md\b|[a-z]\.tsx?\b/);
      const m = bericht(n);
      for (const f of ['investoren', 'nachweise', 'verkauf'] as const) { const t = gedruckt(m, f).textContent!; expect(t).not.toMatch(/docs\/|\.md\b|[a-z]\.tsx?\b/); expect(t).not.toMatch(/Mio\.\./); expect(t).not.toMatch(/\b1 weitere Projektvarianten/); }
      expect(`${m.andererWeg ?? ''} ${m.risiken.map(r => r.grund).join(' ')}`).not.toMatch(/\.\./);
    }
  }, 900_000);
  it('doppelte Annahmen und offene Punkte haben eindeutige Schlüssel, ein doppelter Satz steht einmal', () => {
    const p = varianten(rechne('horgen'))[0].p, laut = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const doppelt = { ...p, annahmen: [...p.annahmen, ...p.annahmen], offen: [...p.offen, ...p.offen], befunde: [...p.befunde, ...p.befunde] };
    const { container } = render(<><ProjektAnnahmen projekt={doppelt as never} /><ProjektOffen projekt={doppelt as never} /></>);
    expect(laut.mock.calls.filter(q => /same key/.test(String(q[0])))).toEqual([]);
    laut.mockRestore();
    expect(container.textContent!.split(p.offen[0])).toHaveLength(2);
  }, 600_000);
  it('«Aufnahme ansehen» ist 44 px hoch zu treffen, und der Text zur Rechenzeit verspricht keine halbe Minute', () => {
    const { container } = render(<KernzoneSchutz kern={{ kernzone: true, bezeichnet: null, kernzonenplan: null, regeln: null } as never} schutz={{ ortsbilder: [{ nummer: 1, titel: 'Ort', kategorie: null, abstand: 200, url: 'https://example.org' }], denkmaeler: [] } as never} wege={[]} offen={[]} />);
    const link = [...container.querySelectorAll('a')].find(q => q.textContent === 'Aufnahme ansehen')!;
    expect(link.className).toMatch(/min-h-\[44px\]/);
    expect(readFileSync(join(__dirname, '../Studie.tsx'), 'utf8')).toMatch(/const DAUERT = '[^']*mehrere Minuten[^']*'/);
  });
  it('Massstab und Abgrabung sind in den Ansichten auf 390 px mindestens 10 px hoch', () => {
    let masse = 0, balken = 0;
    for (const { p, v } of varianten(rechne('horgen')).slice(0, 2)) for (const a of ansichtenVon(p, p.haeuser[0], v.ort!.gelaende)) {
      const { container, unmount } = render(<AnsichtBild a={a} wand={WANDAUFBAUTEN.putz} />), svg = container.querySelector('svg[viewBox]')!, breite = Number(svg.getAttribute('viewBox')!.split(' ')[2]), px = (t: Element) => (Number(t.getAttribute('font-size')) / breite) * 340;
      for (const t of svg.querySelectorAll('.sm\\:hidden [data-teil="erdarbeit"] text')) { masse++; expect(px(t), t.textContent!).toBeGreaterThanOrEqual(10); }
      const schmal = [...svg.querySelectorAll('text')].filter(t => t.textContent === '5 m' && !t.closest('.hidden') && t.getAttribute('class') !== 'hidden sm:inline');
      expect(schmal).toHaveLength(1); balken++;
      expect(px(schmal[0])).toBeGreaterThanOrEqual(10);
      unmount();
    }
    expect(masse).toBeGreaterThan(0);
    expect(balken).toBeGreaterThan(3);
  }, 600_000);
});
