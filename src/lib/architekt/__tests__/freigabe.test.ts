/**
 * Die Freigabe der Zeichnungen (25. Dezember, freigabe.ts): an jedem Prüffall gerechnet, und je Regel ein erfundener Gegenfall,
 * der sie rot macht. Der Gegenfall ändert eine Kopie des fertigen Projekts, nie die Rechnung.
 */
import { variante } from '../volumen';
import { ohneHauptseite } from './faelle';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { auftragRechnen, type Ergebnis } from '@/components/architekt/plan';
import { achseDurch, daecherImSchnitt } from '@/components/architekt/schnitt-daten';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { dachUnterschied, freigabe, oeffnungen, schnittLuecken, type FreigabeRegel } from '../freigabe';
import { huelleFrei } from '../huelle-frei';
import { bauprojekt } from '../projekt';
import { dachEintragen } from '../projekt/dach-eintragen';
import { ansichtenVon } from '../projekt/ansicht';
import { axoWidersprueche, bildAusTeilen, garageImSchnitt, messstand, planGegenAnsicht, schnittWidersprueche } from '../bildpruefung';
import { axonometrie } from '../projekt/axonometrie';
import { mitGarage } from '../projekt/garage-teile';
import { schnittB, type SchnittB } from '../projekt/schnitt-b';
import { empfohleneVariante, gehtNichtAuf, standVon } from '../projekt/stand';
import type { Bauprojekt } from '../projekt/typen';
import type { Lage, Variante } from '../typen';
import { PRUEFFAELLE_GEMESSEN, zuerich, type Pruefling } from '../projekt/__tests__/begehbar-faelle';

const merk = new Map<string, Pruefling[]>();
const gerechnet = (n: string) => { if (!merk.has(n)) merk.set(n, PRUEFFAELLE_GEMESSEN.find(x => x[0] === n)![1]()); return merk.get(n)!; };
const kopie = (x: Pruefling): { p: Bauprojekt; v: Variante } => structuredClone({ p: x.p, v: x.v });

describe.each(PRUEFFAELLE_GEMESSEN.map(x => x[0]))('%s', name => {
  it('jede Variante ist nachgemessen; die Empfehlung ist frei', () => {
    const alle = gerechnet(name).filter(x => x.recht);
    expect(alle.length).toBeGreaterThan(2);
    for (const { name: n, p } of alle) {
      expect(p.freigabe, n).toBeDefined();
      expect(p.freigabe!.frei, n).toBe(!p.freigabe!.gruende.length);
      // Ein Grund ist ein ganzer deutscher Satz.
      for (const g of p.freigabe!.gruende) expect(g.satz, n).toMatch(/^[A-ZÄÖÜ].*\.$/);
      // Was keine harte Regel verletzt, zeigt auch keine falsche Zeichnung.
      // Namentlich ausgenommen, nie empfohlen: am Tägernhügel steht das «Maximal» seit dem 27. Dezember an der Grenze des Kellers (§ 293 PBG), und die
      // Freigabe sperrt es, weil seine Stützmauern in Weg und Fenster stehen; am Winkel der Kehlhofstrasse streift die Zufahrt die Grenze (bis zum
      // 27. Dezember nur in Putz; seit das Haus wegen der Abgrabung, Maur Art. 36, 0.14 m höher steht, in jeder Aussenwand).
      const nur: Record<string, FreigabeRegel[]> = { 'maurHang maximal ruhig': ['weg', 'boeschung', 'erde'], 'maur realistisch winkel': ['rampe'] };
      const bekannt = Object.entries(nur).some(([k, regeln]) => n.startsWith(k) && p.freigabe!.gruende.every(g => regeln.includes(g.regel)));
      if (!bekannt && !p.befunde.some(b => b.hart && !b.ok)) expect(p.freigabe!.gruende, n).toEqual([]);
      // Die Weiche für alles ist seit dem 29. Dezember offen: gezeigt wird genau, was freigegeben ist.
      expect(huelleFrei(p), n).toBe(p.freigabe!.frei);
    }
    expect(alle.some(x => x.p.freigabe!.frei)).toBe(true);
  }, 900_000);
});

describe('Je Regel ein Gegenfall', () => {
  const gut = () => gerechnet('Lindengartenstrasse 6, Kloten').find(x => x.recht && x.p.freigabe!.frei && x.p.haeuser[0].dachraum)!;
  const regeln = (p: Bauprojekt, v: Variante, o?: Parameters<typeof freigabe>[2]) => freigabe(p, v, o).gruende.map(g => g.regel);
  const erwartet = (r: FreigabeRegel, aendern: (p: Bauprojekt, v: Variante) => void, x = gut()) => {
    const vorher = kopie(x);
    expect(regeln(vorher.p, vorher.v)).toEqual([]);
    const k = kopie(x);
    aendern(k.p, k.v);
    const f = freigabe(k.p, k.v);
    expect(f.frei).toBe(false);
    expect(f.gruende.map(g => g.regel)).toContain(r);
    return f.gruende.filter(g => g.regel === r).map(g => g.satz).join(' ');
  };

  it('Dach: der Grundriss plant Schrägen, die Ansicht zeigt ein Flachdach', () => {
    expect(erwartet('dach', p => { p.haeuser[0].gestalt!.dach = 'flach'; })).toMatch(/in den Ansichten steht ein Flachdach, im Grundriss ein Schrägdach/);
  }, 300_000);
  it('Dach: andere Neigung im Plan als in der Ansicht', () => {
    expect(erwartet('dach', p => { p.haeuser[0].grundrisse.find(g => g.dachraum)!.dachraum!.neigung += 5; })).toMatch(/geneigt/);
  }, 300_000);
  it('Dach: Doppelhaus, eine Hälfte mit eigenem First', () => {
    // Mit den gemessenen Nachbarn von Maur trägt es ein Schrägdach.
    const doppel = zuerich('maur', 'maur', 'kehlhof', true)().find(x => / doppel /.test(x.name) && x.p.freigabe!.frei && x.p.haeuser[1].gestalt!.dach !== 'flach')!;
    expect(erwartet('dach', p => { p.haeuser[1].gestalt!.dach = 'flach'; }, doppel)).toMatch(/zusammengebaut|Flachdach/);
    const a = { bild: 'in den Ansichten', geneigt: true, oben: 10.42, traufe: 6.2, neigung: 30, richtung: 88 };
    expect(dachUnterschied('Haus A', a, { ...a, bild: 'im Schnitt B–B', oben: 9.77 })).toBe('Haus A: der First liegt in den Ansichten auf +10.42, im Schnitt B–B auf +9.77.');
    expect(dachUnterschied('Haus A', a, { ...a, bild: 'in der Axonometrie', richtung: 178 })).toMatch(/läuft .* anders/);
    expect(dachUnterschied('Haus A', a, { ...a, bild: 'im Schnitt A–A', traufe: 5.9 })).toMatch(/Traufe/);
    // Fast gegenüber (1° und 179°) ist dieselbe Richtung.
    expect(dachUnterschied('Haus A', { ...a, richtung: 1 }, { ...a, richtung: 179 })).toBeNull();
  }, 300_000);
  it('Tägernhügel 7, Maur: im Schnitt A–A trägt der tiefere Flügel sein eigenes Dach, nicht das des höheren daneben', () => {
    // Unmittelbar geplant: als Variante steht der Winkel seit der fünften Abnahme nur als Satz da (vor dem Flügel wären 1.9 m aufzuschütten).
    // Seit dem 27. Dezember zudem ohne die Hauptseite der Wohnzone (Art. 29): mit ihr hat dort kein Winkel Platz.
    const f = ohneHauptseite('maurHang'), roh = variante(f.lage, f.recht, 'realistisch', { figuren: true });
    if ('grund' in roh) throw new Error(roh.grund);
    const v = { ...roh, koerper: roh.figuren!.find(q => q.art === 'winkel')!.koerper }, p = bauprojekt(v, { ...f.recht, kanton: 'ZH', hausform: { dach: 'sattel', neigung: 25, satz: '', quelle: '' } as never });
    if ('grund' in p) throw new Error(p.grund);
    dachEintragen(v, p);
    const k0 = v.koerper[0], versatz = (k: { kote?: number | null }) => k.kote! - k0.kote!;
    const d = daecherImSchnitt(achseDurch(k0), v.koerper, p, versatz as never, p.wand ?? 0.4).find(q => q.index === 1)!;
    // Kein Sprung: zwischen zwei Punkten steigt es nie steiler als seine Neigung.
    const t = Math.tan(((p.haeuser[1].gestalt!.neigung! + 1) * Math.PI) / 180);
    d.oben.slice(1).forEach((q, i) => expect(Math.abs(q.z - d.oben[i].z), `${q.t}`).toBeLessThanOrEqual(t * (q.t - d.oben[i].t) + 0.01));
    expect(freigabe(p, v).gruende.filter(g => g.regel === 'dach')).toEqual([]);
  }, 300_000);
  it('Erde: das Haus steht 0.60 m tiefer im Gelände', () => {
    expect(erwartet('erde', p => { for (const h of p.haeuser) h.koerper.kote! -= 0.6; })).toMatch(/liegt das Gelände \d\.\d\d m über der Unterkante/);
  }, 300_000);
  it('Loggiatür: 1.40 m hoch wie ein Zimmerfenster', () => {
    const x = gerechnet('Neubrunnenstrasse 15, Kloten').find(y => y.recht && y.p.freigabe!.frei && ansichtenVon(y.p, y.p.haeuser[0], null).some(a => a.loggien.some(l => l.glas)))!;
    expect(erwartet('loggiatuer', p => { for (const f of p.haeuser.flatMap(h => h.grundrisse).flatMap(g => g.wohnungen).flatMap(w => w.raeume).flatMap(r => r.fenster)) if (f.seite === 'loggia') f.flaeche = 1.4 * Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]); }, x)).toMatch(/1\.40 m hoch/);
    expect(oeffnungen(ansichtenVon(x.p, x.p.haeuser[0], x.v.ort?.gelaende)).tuer).toEqual([]);
  }, 600_000);
  it('Wege: ein Schrank quer durch das Wohnen', () => {
    expect(erwartet('wege', p => { const r = p.haeuser[0].grundrisse.find(g => g.wohnungen.length)!.wohnungen[0].raeume.find(q => q.art === 'wohnen')!, t = r.teile.reduce((a, b) => ((b.x1 - b.x0) * (b.y1 - b.y0) > (a.x1 - a.x0) * (a.y1 - a.y0) ? b : a)), m = (t.x0 + t.x1) / 2; r.moebel = [...(r.moebel ?? []), { art: 'schrank', r: { x0: m - 0.3, x1: m + 0.3, y0: t.y0, y1: t.y1 } }]; })).toMatch(/nicht|zerfällt|erreichbar/);
    expect(erwartet('wege', p => { for (const r of p.haeuser[0].grundrisse.find(g => g.wohnungen.length)!.wohnungen[0].raeume) delete r.kuecheZeilen; })).toMatch(/keine Küche gezeichnet/);
  }, 300_000);
  it('Wohnen: ein Saal in zweieinhalb Zimmern', () => {
    expect(erwartet('wohnen', p => { const w = p.haeuser[0].grundrisse.find(g => g.wohnungen.length)!.wohnungen[0], r = w.raeume.find(q => q.art === 'wohnen')!; r.teile = [...r.teile, { x0: 0, x1: 10, y0: 0, y1: 10 }]; })).toMatch(/m² Wohnen in [\d.]+ Zimmern, höchstens \d+ m²/);
  }, 300_000);
  it('Schnitt: ein Geschoss schwebt, eine Wand steht im Treppenauge, eine endet in der Luft', () => {
    expect(erwartet('schnitt', p => { p.haeuser[0].grundrisse.filter(x => x.geschoss.art === 'voll').sort((a, b) => a.geschoss.von - b.geschoss.von)[1].geschoss.von += 0.5; })).toMatch(/fehlt die Decke/);
    const { p, v } = kopie(gut()), s = () => structuredClone(schnittB(p.haeuser[0], v.ort?.gelaende)!);
    expect(schnittLuecken(s())).toEqual([]);
    const auge = s(), g = auge.geschosse.find(x => x.auge)!;
    g.waende.push({ t0: g.auge![0] + 1, t1: g.auge![0] + 1.2, z0: g.von, za: g.bis - auge.decke, zb: g.bis - auge.decke, tragend: true });
    expect(schnittLuecken(auge).join()).toMatch(/steht eine Wand ohne Auflager/);
    const kurz = s(), w = kurz.geschosse.find(x => !x.dach)!.waende.find(x => x.tragend)!;
    w.za = w.zb = w.z0 + 1.7;
    expect(schnittLuecken(kurz).join()).toMatch(/endet eine Wand \d\.\d\d m unter der Decke/);
    const dach = s();
    for (const q of dach.dach!.band) q[1] += 0.6;
    expect(schnittLuecken(dach).join()).toMatch(/Dach liegt nicht auf der Aussenwand/);
  }, 300_000);
  it('eine Wand unter dem First reicht bis zum Dach: der Schnitt teilt sie dort (Zufallsziehung 25. Dezember, 0.07 bis 0.09 m offen)', () => {
    const { p, v } = kopie(gut()), h = p.haeuser[0], g = h.grundrisse.find(x => x.dachraum)!, x = schnittB(h, v.ort?.gelaende)!.x, m = h.koerper.tiefe / 2;
    g.waende = [[[[x - 0.5, m - 0.25], [x + 0.5, m - 0.25], [x + 0.5, m + 0.25], [x - 0.5, m + 0.25]]]];
    g.tueren = [];
    const s = schnittB(h, v.ort?.gelaende)!;
    expect(s.geschosse.find(y => y.dach)!.waende.length).toBeGreaterThan(0);
    expect(schnittLuecken(s)).toEqual([]);
  }, 300_000);
  it('Schutz: an der Bergstrasse 12 in Stäfa ist kein Neubau frei, und keiner ist empfohlen', () => {
    const f = JSON.parse(readFileSync(join(__dirname, 'faelle', 'staefa-bergstrasse-12.json'), 'utf8')) as { zone: Record<string, unknown>; lage: Lage };
    const e = auftragRechnen({ lage: f.lage, zone: regelnAusZh(f.zone), dazu: [] }) as Extract<Ergebnis, { fehler: null }>;
    expect(e.fehler).toBeNull();
    const alle = e.szenarien.flatMap(s => s?.szenarien ?? []).flatMap(s => s.fassaden);
    expect(alle.length).toBeGreaterThan(0);
    for (const x of alle) expect(x.projekt.freigabe!.gruende.map(g => g.regel)).toContain('schutz');
    for (const s of e.szenarien) if (s) expect(s.empfohlen).toBeNull();
    expect(gehtNichtAuf(e)).toMatch(/im Kernzonenplan bezeichnetes Gebäude/);
  }, 300_000);
  it('Bild: was auf der Schnittlinie fehlt oder zugemauert ist, was die Axonometrie weglässt, was der Plan mehr hat als das Dach', () => {
    const x = gut(), { p, v } = kopie(x), h = p.haeuser[0], gel = v.ort?.gelaende ?? null, m = messstand(p, gel), D = h.koerper.tiefe;
    const mess = (s: SchnittB) => schnittWidersprueche(m, h, s.x, bildAusTeilen(s.bild), y => (s.blick < 0 ? D - y : y)).join(' ');
    // An jeder Stelle des Hauses, an der kein Schnitt einer Wand entlangläuft: der richtige Schnitt ist ohne Widerspruch, und ohne Glas, ohne Geländer
    // oder mit einer durchgehenden Wand ist er es nicht mehr.
    const stellen = Array.from({ length: Math.floor(h.koerper.laenge / 0.5) }, (_, i) => 0.75 + i * 0.5).filter(q => q < h.koerper.laenge - 0.7);
    let glas = 0, gelaender = 0, mauer = 0;
    for (const q of stellen) {
      const s = schnittB(h, gel, q, p.haeuser)!, ohne = (f: (t: SchnittB['bild']['teile'][number]) => boolean) => ({ ...s, bild: { ...s.bild, teile: s.bild.teile.filter(t => !f(t)) } });
      if (s.bild.teile.some(t => t.art === 'aussenwand' && t.t1 - t.t0 > 1)) continue;
      if (mess(s)) continue;
      if (/fehlt das Glas|Lukarne .* fehlt/.test(mess(ohne(t => t.art === 'glas')))) glas++;
      if (/fehlt das Geländer/.test(mess(ohne(t => t.art === 'gelaender')))) gelaender++;
      const zu = { ...s, bild: { ...s.bild, teile: s.bild.teile.map(t => (t.art === 'glas' ? { ...t, art: 'aussenwand' as const, t0: t.t0 - 0.2, t1: t.t1 + 0.2 } : t)) } };
      if (/zugemauert/.test(mess(zu))) mauer++;
    }
    expect(glas).toBeGreaterThan(3); expect(gelaender).toBeGreaterThan(1); expect(mauer).toBeGreaterThan(3);
    const a = axonometrie(p, p.wand, v.baufeld.grundstueck, gel);
    expect(axoWidersprueche(p, gel, a)).toEqual([]);
    expect(axoWidersprueche(p, gel, { ...a, flaechen: a.flaechen.filter(f => f.art !== 'blech' && f.art !== 'blechSchatten') }).join()).toMatch(/fehlt in der Axonometrie/);
    expect(planGegenAnsicht(m)).toEqual([]);
    // Tägernhügel 7: der Grundriss hatte eine Lukarne mehr als das Dach, das alle Zeichnungen malten (26. Dezember).
    const w = h.grundrisse.find(g => g.dachraum)!.wohnungen[0].raeume.find(r => r.fenster.some(f => f.dach === 'lukarne'))!, f = w.fenster.find(q => q.dach === 'lukarne')!;
    const ohneEine = messstand(p, gel);
    w.fenster.push({ ...f });
    expect(planGegenAnsicht(ohneEine).join()).toMatch(/\d Lukarnen im Plan, \d im Dach/);
  }, 300_000);
  it('Weg: neben dem eigenen Land, zu steil, zu tief oder ohne Höhen', () => {
    const x = gerechnet('Lindengartenstrasse 6, Kloten').find(y => y.recht && y.p.freigabe!.frei && y.p.aussen!.eingaenge.some(e => e.laenge > 3 && e.profil))!, e = (p: Bauprojekt) => p.aussen!.eingaenge.find(q => q.laenge > 3 && q.profil)!;
    expect(erwartet('weg', p => { for (const q of p.aussen!.eingaenge) q.weg = q.weg!.map(([a, b]) => [a + 40, b + 40]); }, x)).toMatch(/nicht in seiner ganzen Breite auf dem eigenen Land/);
    expect(erwartet('weg', p => { e(p).breite = 30; }, x)).toMatch(/auf dem eigenen Land/);
    expect(erwartet('weg', p => { e(p).profil = null; }, x)).toMatch(/kein Höhenprofil/);
    expect(erwartet('weg', p => { for (const q of e(p).profil!.punkte) q.z -= 1.4; }, x)).toMatch(/unter dem Gelände, höchstens 1\.00 m/);
    expect(erwartet('weg', p => { const q = e(p).profil!; q.treppen = []; q.punkte.forEach((y, i) => { y.z += i % 2 ? 0.2 : 0; }); }, x)).toMatch(/steigt neben den Treppen bis \d+ %/);
    expect(erwartet('weg', p => { e(p).weg = null; e(p).ohne = 'steil'; }, x)).toMatch(/führt kein Weg/);
  }, 300_000);
  it('Rampe: in einem Haus, zu steil, mit Knick oder Stufe, mit der Garage über dem Boden; und sie fehlt im Bild', () => {
    const x = gerechnet('Parzelle 151, Lachen').find(y => y.recht && y.p.freigabe!.frei && y.p.garage?.unterirdisch)!, r = (p: Bauprojekt) => p.garage!.rampe.koerper!;
    expect(erwartet('rampe', (p, v) => { p.garage!.rampe.ring = v.koerper[0].geschosse[0].umriss; }, x)).toMatch(/läuft durch ein Haus/);
    expect(erwartet('rampe', p => { r(p).punkte.forEach((q, i, l) => { q.z -= (0.1 * i * i) / l.length; }); }, x)).toMatch(/Die Rampe steigt \d+ %, höchstens 15 %/);
    expect(erwartet('rampe', p => { for (const q of p.garage!.zufahrtProfil!.slice(-1)) q.z += 0.3; }, x)).toMatch(/Stufe von 0\.30 m/);
    expect(erwartet('rampe', p => { const z = p.garage!.zufahrtProfil!, k = r(p); z[z.length - 2].p = [k.kopf[0] + (k.fuss[1] - k.kopf[1]) * 0.05, k.kopf[1] - (k.fuss[0] - k.kopf[0]) * 0.05]; }, x)).toMatch(/Knick/);
    // Uster, 26. Dezember: das Gelände fiel über der Garage um 3.5 m, und ihre Decke lag im Freien.
    expect(erwartet('rampe', p => { for (const h of p.haeuser) h.koerper.garage!.sohle += 2; }, x)).toMatch(/Decke der Tiefgarage liegt bis \d\.\d\d m über dem Boden/);
    const { p, v } = kopie(x), gel = v.ort!.gelaende, a = axonometrie(p, p.wand, v.baufeld.grundstueck, gel);
    expect(a.flaechen.some(f => f.art === 'rampe')).toBe(true);
    expect(axoWidersprueche(p, gel, { ...a, flaechen: a.flaechen.filter(f => f.art !== 'rampe') })).toEqual(['die Rampe der Tiefgarage fehlt in der Axonometrie']);
    // Ein Querschnitt an der Rampe: Luft über der Fahrbahn, der Boden dort offen; ohne den Körper fehlt sie.
    const haeuser = p.haeuser.map(h => h.koerper.geschosse[0].umriss), k = p.haeuser[0].koerper, g = p.garage!, q = g.rampe.koerper!, l = Math.hypot(q.fuss[0] - q.kopf[0], q.fuss[1] - q.kopf[1]), n: [number, number] = [(q.fuss[0] - q.kopf[0]) / l, (q.fuss[1] - q.kopf[1]) / l], u: [number, number] = [-n[1], n[0]], o: [number, number] = [q.kopf[0] + n[0] * 0.7 * l, q.kopf[1] + n[1] * 0.7 * l];
    const leer = { teile: [], dahinter: [], innen: [] }, mit = mitGarage(leer, k, gel, haeuser, { o, u, n }, k.kote!);
    expect(mit.offen!.map(([s, t]) => t - s)).toEqual([expect.closeTo(3.5, 2)]);
    expect(garageImSchnitt(p, bildAusTeilen(mit), o, u, k.kote!, -40, 40)).toEqual([]);
    expect(garageImSchnitt(p, bildAusTeilen(leer), o, u, k.kote!, -40, 40)[0]).toMatch(/die Rampe der Tiefgarage fehlt/);
    // Von Hand: die Fahrbahn liegt 0.25 m dick auf dem gerechneten Profil, die Mauern sind 0.25 m breit und reichen bis zum neuen Gelände.
    const platte = mit.teile.find(t => t.art === 'decke' && t.von === 'rampe')!;
    expect(platte.o0 - platte.u0).toBeCloseTo(0.25, 6); expect(platte.t1 - platte.t0).toBeCloseTo(4, 2);
    expect(mit.teile.filter(t => t.art === 'tragwand' && t.von === 'rampe').map(t => t.t1 - t.t0)).toEqual([expect.closeTo(0.25, 2), expect.closeTo(0.25, 2)]);
  }, 900_000);
  it('fällt nur die Freigabe, ist die Variante nicht empfohlen, und die Seite sagt, was fehlt', () => {
    const f = gut(), k = kopie(f), rot = { frei: false, gruende: [{ regel: 'dach' as const, satz: 'Haus: der First liegt in den Ansichten auf +10.42, im Schnitt B–B auf +9.77.' }] };
    const e = { studie: { varianten: [{ ...k.v, art: 'realistisch' as const }] } as never, projekte: [{ ...k.p, befunde: k.p.befunde.map(b => ({ ...b, ok: true })), freigabe: rot }], szenarien: [null] };
    expect(gehtNichtAuf(e)).toBe('Keine Variante geht auf; keine ist empfohlen. Gezeigt ist die mit den wenigsten Verletzungen: Haus: der First liegt in den Ansichten auf +10.42, im Schnitt B–B auf +9.77.');
    expect(empfohleneVariante(e)).toBe((e.studie as { varianten: Variante[] }).varianten[0]);
    expect(standVon(e)!.projekt!.freigabe!.frei).toBe(false);
    e.projekte[0].freigabe = { frei: true, gruende: [] } as never;
    expect(gehtNichtAuf(e)).toBeNull();
  }, 300_000);
});
