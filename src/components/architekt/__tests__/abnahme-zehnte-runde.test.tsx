/**
 * Zehnte unabhängige Abnahme (28. Dezember 2026). Je Befund ein Test, der dort rot ist: die Höhe hängt am bewohnten Dach- oder Untergeschoss (Stäfa), Abgrabung
 * nach Tiefe und Umfang, die Wohnzonen der Stadt Zürich mit gelesenen Abständen, eine Zahl je Haus, die Traufe im Schnitt längs des Firsts, Mauern auf dem
 * Sitzplatz und als Ring, Dachfenster über dem Grat, und ein Bericht, der einen Preis nennt, den die Fläche nicht trägt. Die Zahlen sind von Hand gerechnet.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { auftragRechnen, type Ergebnis } from '@/components/architekt/plan';
import { umgebungAus } from '@/components/architekt/umgebung-am-ort';
import { Schnitt } from '@/components/architekt/Schnitt';
import { Seiten } from '@/components/bericht/Seiten';
import { fall } from '@/lib/architekt/__tests__/faelle';
import { abgrabungTief, neigungAm } from '@/lib/architekt/abgrabung';
import { aussenPruefen } from '@/lib/architekt/aussenpruefung';
import { baurecht, baurechtZeilen } from '@/lib/architekt/baurecht';
import { flaecheMass, type Punkt } from '@/lib/architekt/geometrie';
import { vomGrat } from '@/lib/architekt/projekt/dachgeschoss';
import { gelaendeGestalten } from '@/lib/architekt/projekt/gelaende-neu';
import { hoeheFuer } from '@/lib/architekt/projekt/hoehe';
import { empfohleneVariante, standVon, vorbehaltOben } from '@/lib/architekt/projekt/stand';
import { abstandVorbehalt, type SzenarienErgebnis } from '@/lib/architekt/projekt/szenarien';
import { istRing, mauernVon } from '@/lib/architekt/projekt/stuetzmauer';
import type { Bauprojekt, Haus } from '@/lib/architekt/projekt/typen';
import { rechtMessen, zifferAmHaus, type RechtMass } from '@/lib/architekt/rechtspruefung';
import type { BodenArt, Graben, Lage, Stuetzmauer, Variante } from '@/lib/architekt/typen';
import { variante } from '@/lib/architekt/volumen';
import { berichtModell, flaechenBezugRechnen, ohnePreisSatz } from '@/lib/bericht';
import { eingabeAusStudie } from '@/lib/bericht/eingabe';
import { hangGrund, kennwertTitel, type Kennwert } from '@/lib/bericht/zusammenfassung';
import { BZO, bzoFuer, bzoStudie } from '@/lib/bzo';
import type { ZonenRegeln } from '@/lib/machbarkeit';
import { regelnAusZh } from '@/lib/machbarkeit-daten';

type Name = 'horgen' | 'staefa32' | 'maurHang' | 'dietliker50';
const DATEI: Partial<Record<Name, string>> = { horgen: 'horgen-rainweg-3', staefa32: 'staefa-stationsstrasse-32' };
const gelesen = (n: Name) => { if (!DATEI[n]) return fall(n as 'maurHang'); const f = JSON.parse(readFileSync(join(__dirname, `../../../lib/architekt/__tests__/faelle/${DATEI[n]}.json`), 'utf8')); return { ...f, zone: regelnAusZh(f.zone) }; };
const merk = new Map<Name, Ergebnis>();
const rechne = (n: Name): Ergebnis => { if (!merk.has(n)) { const f = gelesen(n); merk.set(n, auftragRechnen({ lage: f.lage, zone: f.zone, dazu: [] }) as Ergebnis); } return merk.get(n)!; };
const varianten = (e: Ergebnis): { p: Bauprojekt; v: Variante; name: string }[] => e.szenarien.flatMap((s, i) => (s?.szenarien ?? []).flatMap(x => x.fassaden.slice(0, 1).map(f => ({ p: f.projekt, v: f.variante, name: `${e.studie!.varianten[i].art} ${x.id}` }))));
const masse = (p: Bauprojekt, r: RechtMass['regel']) => (p.recht ?? []).filter(m => m.regel === r);

const zone = (o: Partial<ZonenRegeln>): ZonenRegeln => ({
  bezeichnung: 'Wohnzone', abkuerzung: 'W4', gemeinde: 'Zürich', az: 1.2, bmz: null, uez: null, vollgeschosse: 4, dachgeschosse: 1, untergeschosse: 1,
  hoehe: 12.5, hoeheArt: 'Gebäudehöhe', firsthoehe: 5, wohnanteilMin: null, rechtsstatus: 'inKraft', dokument: null, bauzone: true, quelle: 'kanton', ...o,
});
const q = (x0: number, y0: number, x1: number, y1: number): Punkt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
/** Ein ebenes Grundstück an einer Strasse im Süden, daneben Nachbarn. */
function lageAus(parzelle: Punkt[]): Lage {
  const xs = parzelle.map(p => p[0]), ys = parzelle.map(p => p[1]), m2 = (r: Punkt[]) => Math.round(flaecheMass([[r]]));
  const neben: [string, Punkt[]][] = [['W', q(-40, 0, 0, Math.max(...ys))], ['O', q(Math.max(...xs), 0, Math.max(...xs) + 40, Math.max(...ys))], ['N', q(-40, Math.max(...ys), Math.max(...xs) + 40, Math.max(...ys) + 40)]];
  return {
    stand: '2026-12-28', umkreis: 40, parzelle: { nummer: '1', egrid: null, bfs: 261, flaeche: m2(parzelle), umriss: [[parzelle]] },
    nachbarn: neben.map(([nummer, r]) => ({ nummer, egrid: null, bfs: null, flaeche: m2(r), umriss: [[r]] })),
    boden: [['strasse', q(-40, -10, 140, 0)] as [BodenArt, Punkt[]]].map(([art, r]) => ({ art, text: art, egid: null, umriss: [[r]] })), unterirdisch: [],
    baulinien: [], abstandslinien: [], sperrflaechen: [], festlegungen: [], gelaende: [], luecken: [],
  };
}

describe('R1: die Höhe hängt am bewohnten Dach- oder Untergeschoss (Stäfa, Art. 13 Abs. 2 und 3)', () => {
  it('W2: 7.5 m mit Dachgeschoss, 8.5 m mit Untergeschoss und dann höchstens 11 m Gesamthöhe; weder noch: der tiefere Wert', () => {
    const r = baurecht(gelesen('staefa32').zone, 'ZH');
    expect(hoeheFuer(r, { dach: true, unter: false })!.wert).toBe(7.5);
    expect(hoeheFuer(r, { dach: false, unter: true })!.wert).toBe(8.5);
    expect(hoeheFuer(r, { dach: false, unter: false })!.wert).toBe(7.5);
    expect(r.hoeheNach!.gesamt.wert).toBe(11);
    expect(r.hoehe!.herkunft.quelle).toMatch(/Art\. 13 Abs\. 2/);
    // Der Zonenplan führt 8.5 m für dieselbe Zone.
    expect(gelesen('staefa32').zone.hoehe).toBe(8.5);
  });
  it('W2 auf 30 × 40 m: jede gezeichnete Variante misst an der Höhe, die zu ihren Geschossen gehört', () => {
    const w2 = zone({ gemeinde: 'Stäfa', abkuerzung: 'W2/1.4', az: null, bmz: 1.4, vollgeschosse: 2, hoehe: 8.5 }), lage = lageAus(q(0, 0, 30, 40));
    const alle = varianten(auftragRechnen({ lage, zone: w2, dazu: [] } as never) as Ergebnis);
    expect(alle.length).toBeGreaterThan(0);
    for (const { p, v, name } of alle) {
      const dach = p.haeuser.some(h => h.grundrisse.some(g => g.geschoss.art === 'attika')), m = masse(p, 'Höhe über Boden')[0], ug = p.haeuser.some(h => h.grundrisse.some(g => g.geschoss.art === 'unter' && !g.geschoss.nurNebenraeume));
      expect(m.soll, name).toBe(dach || !ug ? 7.5 : 8.5);
      // Von Hand: die Decke des obersten Vollgeschosses über dem ebenen Boden.
      const oben = Math.max(...v.koerper.flatMap(k => k.geschosse.filter(g => g.art === 'voll').map(g => g.bis)));
      if (p.freigabe?.frei) expect(oben, name).toBeLessThanOrEqual(m.soll + 0.05);
      expect(masse(p, 'Dach- oder Untergeschoss'), name).toHaveLength(0);
    }
  }, 900_000);
});

describe('R2: Abgrabung nach Tiefe und Anteil am Umfang', () => {
  const darf = (gemeinde: string, abkuerzung: string) => baurecht(zone({ gemeinde, abkuerzung }), 'ZH').hang?.darf;
  it('die Tiefe der Gemeinde: Maur 0.50 m, ab 10 % Neigung 1.00 m; Uster 1.00 m; Horgen, Winterthur und Bülach 1.50 m; Stäfa, Kloten und Zürich ohne Zahl: Annahme 1.00 m', () => {
    expect(abgrabungTief(darf('Maur', 'W2/45'), 0.06)).toEqual({ tief: 0.5, annahme: false });
    expect(abgrabungTief(darf('Maur', 'W2/45'), 0.12)).toEqual({ tief: 1, annahme: false });
    expect(abgrabungTief(darf('Uster', 'W2/40'), 0.2)).toEqual({ tief: 1, annahme: false });
    for (const [g, z] of [['Horgen', 'W 1.6'], ['Winterthur', 'W2/1.2'], ['Bülach', 'W 1.6']]) expect(abgrabungTief(darf(g, z), 0.2), g).toEqual({ tief: 1.5, annahme: false });
    for (const [g, z] of [['Stäfa', 'W2/1.4'], ['Kloten', 'W4'], ['Zürich', 'W4']]) expect(abgrabungTief(darf(g, z), 0.2), g).toEqual({ tief: 1, annahme: true });
    expect(neigungAm([[0, 0], [10, 0], [10, 10], [0, 10]], p => 0.12 * p[0])).toBeCloseTo(0.12, 6);
  });
  it('geht ein Haus nicht auf, stellt die Studie es höher: mit 0.50 statt 1.50 m Abgrabung liegt der Boden am Rainweg höher (plan.ts, zweite Stufe)', () => {
    const f = gelesen('horgen'), recht = baurecht(f.zone, 'ZH', 'Horgen', f.lage.festlegungen);
    const kote = (abgrabenHoechstens?: number) => { const v = variante(f.lage, recht, 'realistisch', { hanghaus: [14, 12], abgrabenHoechstens }); if ('grund' in v) throw new Error(v.grund); return v.koerper[0].kote!; };
    expect(kote(0.5)).toBeGreaterThan(kote() + 0.1);
  }, 300_000);
  it.each(['horgen', 'maurHang'] as const)('%s: was die Freigabe durchlässt, hält Tiefe und Umfang; tiefer oder rundum gegraben ist es eine harte Verletzung mit Zahl und Fundstelle', n => {
    const f = gelesen(n), e = rechne(n), recht = { ...baurecht(f.zone, 'ZH', f.zone.gemeinde, f.lage.festlegungen), kanton: 'ZH' }, alle = varianten(e);
    for (const { p, name } of alle) if (p.freigabe?.frei) for (const m of masse(p, 'Abgrabung')) expect(m.ist, `${name}: ${m.satz}`).toBeLessThanOrEqual(m.soll + (m.einheit === '%' ? 1 : 0.05));
    // Derselbe Grundriss, der Boden rundum 2.20 m unter das Gelände gelegt: zu tief und an mehr als der Hälfte des Umfangs.
    const { p, v } = alle.find(x => x.p.haeuser.length === 1) ?? alle[0], tiefer = { ...p, haeuser: p.haeuser.map(h => ({ ...h, koerper: { ...h.koerper, graben: [{ mitte: h.koerper.mitte, laenge: h.koerper.laenge, tiefe: h.koerper.tiefe, richtung: h.koerper.richtung, boden: h.koerper.kote! - 6, tief: 2.2, zugaenge: [] } as Graben] } })), aussen: { ...p.aussen!, eingaenge: [] } } as Bauprojekt;
    const ms = rechtMessen(tiefer, v, recht as never, f.lage).filter(m => m.regel === 'Abgrabung');
    expect(ms.map(m => m.ok)).toEqual([false, false]);
    expect(ms[0]).toMatchObject({ einheit: 'm', soll: n === 'horgen' ? 1.5 : 1 });
    expect(ms[0].ist).toBeCloseTo(2.2, 1);
    expect(ms[1]).toMatchObject({ einheit: '%', soll: 50 });
    for (const m of ms) expect(m.quelle).toMatch(n === 'horgen' ? /Horgen/ : /Maur, Art\. 36/);
  }, 1_800_000);
});

describe('R3: Wohnzonen der Stadt Zürich aus der Bauordnung', () => {
  it('W4: 5 m Grundabstand, Mehrlänge ab 12 m ein Drittel, höchstens 11 m, Erdgeschossboden höchstens 1 m über dem gewachsenen Boden, alles gelesen', () => {
    const r = baurecht(zone({}), 'ZH');
    expect(r.abstaendeGelesen).toBe(true);
    expect(r.grundabstand.wert).toBe(5);
    expect(r.mehrlaenge[0]).toMatchObject({ ab: 12, hoechstens: 11 });
    expect(r.bodenHoechstens!.wert).toBe(1);
    expect(r.grundabstand.herkunft.quelle).toMatch(/Zürich, Art\. 13/);
    expect(baurecht(zone({ abkuerzung: 'W2bII', az: 0.4, vollgeschosse: 2, hoehe: 9 }), 'ZH')).toMatchObject({ ueberbauung: { wert: 0.22 }, gebaeudelaenge: { wert: 20 } });
    expect(baurechtZeilen(r).map(z => z.titel).join(' ')).toMatch(/Erdgeschossboden/);
  });
  it('CALC rechnet weiter ohne sie, die Quartiererhaltungszonen auch, und die Flächen unter der BZO 91/99 bleiben Annahme', () => {
    expect(bzoFuer('ZH', 'Zürich')).toBeNull();
    expect(Object.values(BZO).some(b => b.gemeinde === 'Zürich')).toBe(false);
    expect(bzoStudie('ZH', 'Zürich', { abkuerzung: 'QI5b', dokument: null }).bzo).toBeNull();
    const alt = zone({ abkuerzung: 'W3', dokument: 'https://oerebdocs.zh.ch/documents?docid=16945' });
    expect(bzoStudie('ZH', 'Zürich', alt).ausgenommen).toMatch(/91\/99/);
    expect(baurecht(alt, 'ZH').abstaendeGelesen).toBe(false);
  });
  it('W4 auf 24 × 40 m: keine Fassade näher als 5 m an der Grenze, je Meter über 12 m Länge ein Drittel mehr', () => {
    const e = auftragRechnen({ lage: lageAus(q(0, 0, 24, 40)), zone: zone({}), dazu: [], ohneSzenarien: true } as never) as Ergebnis;
    let gefragt = 0;
    for (const v of e.studie!.varianten) if (!('grund' in v)) for (const k of v.koerper) {
      const r = k.geschosse.find(g => g.art === 'voll')!.umriss, xs = r.map(p => p[0]), ys = r.map(p => p[1]), L = Math.max(...ys) - Math.min(...ys), frei = Math.min(Math.min(...xs), 24 - Math.max(...xs));
      expect(frei).toBeGreaterThanOrEqual(5 - 0.03);
      if (Math.abs(Math.sin(2 * k.richtung)) < 0.01) expect(frei).toBeGreaterThanOrEqual(Math.min(11, 5 + Math.max(0, L - 12) / 3) - 0.05);
      gefragt++;
    }
    expect(gefragt).toBeGreaterThan(0);
  }, 600_000);
  it('W5 mit 15.5 m: 7 m zur rückwärtigen Grenze (§ 270 Abs. 2 PBG: 3.5 m und die Höhe über 12 m)', () => {
    const e = auftragRechnen({ lage: lageAus(q(0, 0, 40, 24)), zone: zone({ abkuerzung: 'W5', az: 1.65, vollgeschosse: 5, hoehe: 15.5 }), dazu: [], ohneSzenarien: true } as never) as Ergebnis;
    const v = e.studie!.varianten[0] as Variante;
    expect(v.koerper[0].geschosse.filter(g => g.art === 'voll')).toHaveLength(5);
    expect(24 - Math.max(...v.koerper.flatMap(k => k.geschosse[0].umriss.map(p => p[1])))).toBeGreaterThanOrEqual(7 - 0.03);
  }, 600_000);
  it('wo der Grenzabstand nur Annahme ist, heisst nichts «empfohlen», sondern steht unter Vorbehalt', () => {
    expect(abstandVorbehalt(baurecht(zone({ gemeinde: 'Dübendorf', abkuerzung: 'W3' }), 'ZH'))).toMatch(/Vorbehalt: Grenzabstand.*Dübendorf.*nicht gelesen.*3\.5 m/);
    expect(abstandVorbehalt(baurecht(zone({}), 'ZH'))).toBeNull();
    const e = auftragRechnen({ lage: lageAus(q(0, 0, 30, 40)), zone: zone({ gemeinde: 'Dübendorf', abkuerzung: 'W3', az: 0.7, vollgeschosse: 3, hoehe: 10.5 }), dazu: [] } as never) as Ergebnis;
    expect((e.szenarien as (SzenarienErgebnis | null)[]).some(s => s?.unterVorbehalt)).toBe(true);
    for (const s of e.szenarien as (SzenarienErgebnis | null)[]) if (s) { expect(s.empfohlen).toBeNull(); if (s.unterVorbehalt) expect(s.grund).toMatch(/^Keine Empfehlung/); }
    expect(vorbehaltOben(e)).toMatch(/^Vorbehalt/);
    expect(standVon(e, null)).not.toBeNull();
  }, 900_000);
});

describe('eine Zahl je Haus', () => {
  it.each(['horgen', 'dietliker50'] as const)('%s: die Bewertung oben nennt die gemessene Ziffer', n => {
    const e = rechne(n), v = empfohleneVariante(e) ?? (e.studie!.varianten.find(x => !('grund' in x)) as Variante), zahl = (s: string) => +s.replace(/[’']/g, '');
    const satz = (v as Variante).bewertung!.saetze.wirtschaftlichkeit, z = satz.match(/([\d’']+)(?: m[²³])? von ([\d’']+)/) ?? satz.match(/([\d’']+) statt ([\d’']+)/);
    if (z) expect(Math.abs(zahl(z[1]) - (v as Variante).ziffer.erreicht)).toBeLessThanOrEqual(1);
    else expect(satz).toContain(`${Math.round(((v as Variante).ziffer.erreicht / (v as Variante).ziffer.zulaessig) * 100)} %`);
    // Und der Satz darunter nennt, was wirklich begrenzt: am Rainweg ist zwischen den Abständen noch Platz.
    if (n === 'horgen') { expect(hangGrund(v as Variante)).toMatch(/^grösser /); expect((v as Variante).satz).toMatch(/grösser (stünde (der Keller|es) talseitig|gingen Böschungen und Stützmauern)/); expect((v as Variante).satz).not.toMatch(/zwischen den Abständen nicht unter/); }
  }, 1_800_000);
  it('misst das gezeichnete Haus weniger, als die Suche schätzte, folgt die Bewertung der Messung', () => {
    const v = structuredClone(varianten(rechne('horgen'))[0].v), ist = Math.round(v.ziffer.erreicht) - 60, zahl = (s: string) => s.replace(/[’']/g, '');
    zifferAmHaus(v, [{ regel: 'Baumasse', ist, soll: v.ziffer.zulaessig, einheit: 'm³', art: 'hoechstens', ok: true, satz: '', quelle: '' }]);
    expect(v.ziffer.erreicht).toBe(ist);
    expect(zahl(v.bewertung!.saetze.wirtschaftlichkeit)).toContain(`${ist} von`);
  }, 900_000);
});

describe('Zeichnungen', () => {
  it('Schnitt A–A längs des Firsts: die Traufe ist die der Fassade, nicht der First', () => {
    // Tägernhügel 7 unter dem Satteldach der Nachbarn, die Linie einmal quer und einmal längs durch das Haus gelegt.
    const f = gelesen('maurHang'), gebaeude = JSON.parse(readFileSync(join(__dirname, '../../../lib/architekt/__tests__/umgebung/maur.json'), 'utf8')).gebaeude;
    const e = auftragRechnen({ lage: f.lage, zone: f.zone, dazu: [], ohneSzenarien: true, umgebung: umgebungAus({ gebaeude, stand: 'Test', kacheln: 9 }, f.lage) } as never) as Ergebnis, v = e.studie!.varianten[0] as Variante, p = e.projekte![0] as Bauprojekt, k = v.koerper[0];
    expect(k.schraegdach?.art).toBe('sattel');
    const text = (dreh: number) => renderToStaticMarkup(<Schnitt koerper={[{ ...k, schnittLinie: { o: k.mitte, richtung: k.richtung + dreh } }]} projekt={p} lage={f.lage} grundstueck={v.baufeld.grundstueck} recht={baurecht(f.zone, 'ZH')} wand={p.wand ?? 0.4} grenze={v.baufeld.grenze} dazu={[]} gelaende={v.ort?.gelaende} />).replace(/<[^>]+>/g, ' ');
    const kote = (t: string, w: string) => +t.match(new RegExp(`${w} \\+(\\d+\\.\\d\\d)`))![1], quer = text(0), laengs = text(Math.PI / 2);
    expect(kote(quer, 'First') - kote(quer, 'Traufe')).toBeGreaterThan(1);
    expect(kote(laengs, 'Traufe')).toBeCloseTo(kote(quer, 'Traufe'), 2);
    expect(kote(laengs, 'First')).toBeCloseTo(kote(quer, 'First'), 2);
    expect(laengs).toMatch(/längs des Firsts/);
  }, 900_000);

  const strecke = (p: Punkt, a: Punkt, b: Punkt) => { const l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, t = l < 1e-9 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l)); return Math.hypot(a[0] + (b[0] - a[0]) * t - p[0], a[1] + (b[1] - a[1]) * t - p[1]); };
  /** Ein Haus von 10 × 8 m auf 100.00 mit einem Sitzplatz von 6 × 2 m vor der Fassade y = 4, daneben ein Parkfeld, `hoch` über dem gewachsenen Boden. */
  function mitSitzplatz(x: number, y: number, richtung: number, hoch: number, hang: number) {
    const z = Array.from({ length: 400 }, (_, n) => 99.9 + hang * (-38 + 4 * Math.floor(n / 20)));
    const eg = { name: 'Erdgeschoss', art: 'voll', von: 0, bis: 3, umriss: q(-5, -4, 5, 4) }, garten = [{ nr: 'EG-1', seite: 'vorn', sitzplatz: { x0: 2, x1: 8, y0: 8, y1: 10 } }];
    const haus = { name: 'Haus', vorn: Math.PI / 2, grundrisse: [{ geschoss: eg, kerne: [], frei: [], wohnungen: [], garten }], koerper: { mitte: [0, 0], laenge: 10, tiefe: 8, richtung: 0, kote: 100, geschosse: [eg] } } as unknown as Haus;
    const gelaende = { neigung: Math.abs(hang), fall: 0, raster: { x0: -38, y0: -38, schritt: 4, nx: 20, ny: 20, z } }, belag = { mitte: [x, y] as Punkt, laenge: 5, tiefe: 5, richtung, za: 99.9 + hoch, zb: 99.9 + hoch };
    gelaendeGestalten({ ort: { gelaende }, baufeld: { grundstueck: [[q(-30, -30, 30, 30)]] } } as never, [haus], () => ({ inLandesnetz: (p: Punkt): Punkt => [p[0] - 5, p[1] - 4], ex: [1, 0], ey: [0, 1] }), { eingaenge: [], park: { gelaende: [belag] } } as never);
    return mauernVon(haus.koerper);
  }
  it.each([[-0.13, 9.15, 0.54, 1.99, 0.01], [1.01, 9.14, 0.57, 2.16, 0.03], [0, 9.16, 2.67, 1.94, 0.02], [0.78, 9.19, 0.57, 2.15, 0.03]])('Parkfeld bei %d, %d: keine Stützmauer steht auf dem Sitzplatz', (x, y, richtung, hoch, hang) => {
    const drauf = mitSitzplatz(x, y, richtung, hoch, hang).flatMap(w => w.punkte.slice(1).flatMap((b, i) => Array.from({ length: 41 }, (_, k): Punkt => [w.punkte[i].p[0] + ((b.p[0] - w.punkte[i].p[0]) * k) / 40, w.punkte[i].p[1] + ((b.p[1] - w.punkte[i].p[1]) * k) / 40])));
    expect(drauf.filter(p => p[0] > -2.95 && p[0] < 2.95 && p[1] > 4.05 && p[1] < 5.95)).toHaveLength(0);
  });

  /** Dieselbe Variante, ebenes Gelände, eigene Mauern und Wege: was die Freigabe dazu sagt. */
  const mitMauern = (mauern: (z: number) => Stuetzmauer[], mehr: () => { aussen?: object } = () => ({})) => {
    const { p, v } = varianten(rechne('horgen'))[0], h = p.haeuser[0], k = h.koerper, z = 500, m = mehr();
    const ort = { ...v.ort!, gelaende: { ...v.ort!.gelaende!, raster: undefined, ebene: { mitte: k.mitte, hoehe: z, steigung: [0, 0] } } };
    return aussenPruefen({ ...p, aussen: { ...p.aussen!, eingaenge: [], gaerten: [], park: null, ...m.aussen }, haeuser: [{ ...h, koerper: { ...k, kote: z, graben: [{ mitte: k.mitte, laenge: 1, tiefe: 1, richtung: 0, boden: z, nurZugang: true, mauern: mauern(z) } as Graben] } }] } as Bauprojekt, { ...v, ort } as unknown as Variante).map(g => g.satz).join(' ');
  };
  const [ox, oy] = [30, 30], weg = (pk: [number, number][]) => { const m = varianten(rechne('horgen'))[0].p.haeuser[0].koerper.mitte; return pk.map(([x, y]): Punkt => [m[0] + ox + x, m[1] + oy + y]); };
  it('die Freigabe sperrt eine Mauer auf dem Sitzplatz und einen Mauerring', () => {
    const zug = (pk: [number, number][]) => (z: number): Stuetzmauer[] => { const p = weg(pk); return [{ punkte: p.map(x => ({ p: x, u: z, o: z + 0.5 })), laenge: p.slice(1).reduce((s, b, i) => s + Math.hypot(b[0] - p[i][0], b[1] - p[i][1]), 0), hoehe: 0.5 }]; };
    const platz = { gaerten: [{ nr: 'A EG-1', haus: 'Haus', sitzplatz: [[weg([[0, 0], [6, 0], [6, 2], [0, 2]])]], garten: [], m2: 12, sitzplatzM2: 12 }] };
    expect(mitMauern(zug([[1, 1], [3, 1]]), () => ({ aussen: platz }))).toMatch(/A EG-1: auf dem Sitzplatz steht eine Stützmauer/);
    expect(mitMauern(zug([[1, 2.14], [3, 2.14]]), () => ({ aussen: platz }))).not.toMatch(/Sitzplatz/);
    const ring: [number, number][] = [[0, 0], [0.5, 0], [0.5, 0.5], [0, 0.5], [0, 0]];
    expect(istRing(zug(ring)(500)[0])).toBe(true);
    expect(mitMauern(zug(ring))).toMatch(/als Ring von 0\.71 m Weite/);
    expect(mitMauern(zug([[0, 0], [3, 0]]))).not.toMatch(/Ring/);
  }, 900_000);
  it('ein Loch in der Mauer neben einer Aussentreppe sperrt auch', () => {
    // Tägernhügel 7: die Mauer läuft neben der Treppe zur Haustür. Ihr höchstes Stück dort fehlt.
    let gefragt = 0;
    for (const { p, v } of varianten(rechne('maurHang'))) {
      const graben = p.haeuser[0].koerper.graben ?? [], mauern = graben[0]?.mauern ?? [], stufen = (p.aussen?.eingaenge ?? []).flatMap(e => (e.profil?.treppen ?? []).map(t => ({ e, zug: e.profil!.punkte.filter(x => x.s >= t.von && x.s <= t.bis).map(x => x.p) })));
      const stelle = mauern.flatMap(m => m.punkte.slice(1).map((b, i) => { const a = m.punkte[i], mitte: Punkt = [(a.p[0] + b.p[0]) / 2, (a.p[1] + b.p[1]) / 2]; return { m, i, l: Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]), hoch: Math.min(a.o - a.u, b.o - b.u), neben: stufen.some(({ e, zug }) => zug.slice(1).some((c, k) => strecke(mitte, zug[k], c) < e.breite / 2 + 0.25)) }; })).filter(x => x.neben && x.l > 0.3 && x.hoch > 0.55).sort((a, b) => b.hoch - a.hoch)[0];
      if (!stelle) continue;
      const satz = (neu: Stuetzmauer[]) => aussenPruefen({ ...p, haeuser: p.haeuser.map(h => ({ ...h, koerper: { ...h.koerper, graben: [{ ...graben[0], mauern: neu }, ...graben.slice(1)] } })) }, v).map(g => g.satz).join(' ');
      if (/bricht ab/.test(satz(mauern))) continue;
      gefragt++;
      const { m, i } = stelle;
      expect(satz([...mauern.filter(x => x !== m), { ...m, punkte: m.punkte.slice(0, i + 1) }, { ...m, punkte: m.punkte.slice(i + 1) }].filter(x => x.punkte.length > 1))).toMatch(/Eine Stützmauer bricht ab/);
    }
    expect(gefragt).toBeGreaterThan(0);
  }, 900_000);

  it('unter einem Walm steht kein Aufbau über dem Grat: Dachfenster und Lukarne bleiben so weit von der Hausecke, wie ihre Oberkante hinter der Traufe liegt', () => {
    // 30°, Kniestock 0.90 m: das Dachfenster beginnt 1.40 m über dem Boden, (1.40 − 0.90) ÷ 0.577 = 0.87 m, dazu 1.60 m × cos 30° = 1.39 m.
    expect(vomGrat({ neigung: 30, kniestock: 0.9 }, 'dachfenster')).toBeCloseTo(0.866 + 1.386 + 0.01, 2);
    // Die Lukarne endet 0.25 + 1.35 + 0.14 m über der Traufe: 1.74 ÷ 0.577 = 3.01 m, dazu 0.12 m Vorsprung.
    expect(vomGrat({ neigung: 30, kniestock: 0.9 }, 'lukarne')).toBeCloseTo(3.014 + 0.12 + 0.01, 2);
  });
});

describe('Bericht', () => {
  it('«zu gut um wahr» nur, was zu gut ist: zu hohe Kosten liegen ausserhalb der Erfahrung', () => {
    const k = (rot: string | null, zuGut?: boolean): Kennwert => ({ titel: 'K', wert: '1', vergleich: null, quelle: '', rot, zuGut }), wort = (n: number) => ['', 'Eine', 'Zwei'][n];
    expect(kennwertTitel([k('zu teuer', false), k(null)], wort)).toBe('Eine Kennzahl ausserhalb der Erfahrung');
    expect(kennwertTitel([k('zu billig', true)], wort)).toBe('Eine Kennzahl zu gut um wahr');
    expect(kennwertTitel([k('a', true), k('b', false)], wort)).toBe('Zwei Kennzahlen ausserhalb der Erfahrung');
    expect(kennwertTitel([k(null)], wort)).toBe('Kennzahlen neben der Erfahrung');
  });
  it('823 gegen 220 m²: ohne gespeicherte Kalkulation kein Preis, sondern der Grund; mit einer steht beides beisammen', () => {
    const f = flaechenBezugRechnen(823, 220)!;
    expect(f).toMatchObject({ rot: true, kurz: 'CALC rechnet mit 823 m², gezeichnet sind 220 m²' });
    expect(ohnePreisSatz(f, false)).toMatch(/^Kein Preis: CALC rechnet mit 823 m², gezeichnet sind 220 m²/);
    expect(ohnePreisSatz(f, true)).toBeNull();
    expect(ohnePreisSatz(flaechenBezugRechnen(300, 220)!, false)).toBeNull();
    expect(flaechenBezugRechnen(300, 220)!.satz).toMatch(/wäre er tiefer/);
    expect(flaechenBezugRechnen(150, 220)!.satz).toMatch(/wäre er höher/);
  });
  it('Dietlikerstrasse 50: auf der Zusammenfassung steht die Abweichung bei der Kaufpreisempfehlung, ohne Kalkulation steht nirgends ein Preis', () => {
    const f = gelesen('dietliker50'), r = rechne('dietliker50'), { eingabe, luecken } = eingabeAusStudie({ studie: r.studie!, variante: null, zone: f.zone, reihen: null });
    const modell = (kalkulation: Parameters<typeof berichtModell>[0]['kalkulation']) => berichtModell({ studie: r.studie!, projekte: r.projekte, szenarien: r.szenarien, eingabe, luecken, datum: new Date('2026-12-28'), kalkulation });
    const blatt = (b: ReturnType<typeof modell>) => { const d = document.createElement('div'); d.innerHTML = renderToStaticMarkup(<Seiten b={b} ort="Ort" fassung="investoren" />); return d; };
    const ohne = modell(null), mit = modell({ id: 'x', phase: null, stand: '2026-12-28' });
    expect(Math.abs(ohne.flaechenBezug!.abstand)).toBeGreaterThan(0.5);
    expect(ohne.ohnePreis).toMatch(/^Kein Preis/);
    expect(ohne.kennzahlen.find(k => k.titel === 'Kaufpreisempfehlung')).toMatchObject({ wert: null, ohne: 'kein Preis' });
    const text = blatt(ohne).textContent!;
    expect(text).toContain('kein Preis');
    expect(text).not.toMatch(/Kaufpreisempfehlung CHF|Empfehlung CHF/);
    const zahl = [...blatt(mit).querySelectorAll('[data-kennzahl]')].find(x => /Kaufpreisempfehlung/.test(x.textContent!))!;
    expect(zahl.textContent).toMatch(/CALC rechnet mit [\d’'\u2019]+ m², gezeichnet sind [\d’'\u2019]+ m²/);
    expect(zahl.querySelector('[data-rot]')).not.toBeNull();
  }, 1_800_000);
});
