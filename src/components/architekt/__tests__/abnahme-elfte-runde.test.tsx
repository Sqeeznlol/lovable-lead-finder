/**
 * Elfte unabhängige Abnahme (28. Dezember 2026: 14 von 213 Empfehlungen unzulässig oder falsch gezeichnet). Je Befund ein Test, der dort rot ist: Firsthöhe,
 * Treppenhaus im Attika, Stützmauern, Tiefgarage über die Baulinie, Mehrhöhe zum Haus nebenan, Preise im Bericht, neue Bauordnung in Stäfa, Mindestwerte vor der
 * Empfehlung und der Grund, warum nicht mehr hineingeht. Die Zahlen sind von Hand gerechnet. Die übrigen Regeln mit Zahl zählt regeln.test.ts.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { legendeLage } from '@/components/architekt/planset';
import { auftragRechnen, type Ergebnis } from '@/components/architekt/plan';
import { Seiten } from '@/components/bericht/Seiten';
import { fall } from '@/lib/architekt/__tests__/faelle';
import { baumasse } from '@/lib/architekt/baumasse';
import { baurecht } from '@/lib/architekt/baurecht';
import { unterMindestwert } from '@/lib/architekt/bewertung';
import { flaecheMass, type Punkt } from '@/lib/architekt/geometrie';
import { mauernPruefen } from '@/lib/architekt/mauerpruefung';
import { achsen } from '@/lib/architekt/projekt';
import { axonometrie } from '@/lib/architekt/projekt/axonometrie';
import { neigungNachRecht } from '@/lib/architekt/projekt/hausform';
import { bauteillisten, schnittB } from '@/lib/architekt/projekt/schnitt-b';
import { empfohleneVariante, standVon } from '@/lib/architekt/projekt/stand';
import { szenarien } from '@/lib/architekt/projekt/szenarien';
import { mauernVon, stuetzmauern } from '@/lib/architekt/projekt/stuetzmauer';
import type { Bauprojekt, Haus } from '@/lib/architekt/projekt/typen';
import { rechtMessen, satzMitGrund, type RechtMass } from '@/lib/architekt/rechtspruefung';
import { attikaAufbau } from '@/lib/architekt/regelpruefung';
import type { BodenArt, Graben, Lage, Variante } from '@/lib/architekt/typen';
import { pruefliste } from '@/lib/architekt/pruefliste';
import { strengeres, vorwirkungMessen, vorwirkungSatz } from '@/lib/architekt/vorwirkung';
import { berichtModell, flaechenBezugRechnen, ohneListeSatz } from '@/lib/bericht';
import { eingabeAusStudie } from '@/lib/bericht/eingabe';
import { hangGrund } from '@/lib/bericht/zusammenfassung';
import { keinGeschossMehr, weiterbauen } from '@/lib/bericht/weiterbauen';
import type { ZonenRegeln } from '@/lib/machbarkeit';

type Name = 'maur' | 'maurHang' | 'dietliker50' | 'neubrunnen';
const gelesen = (n: Name) => fall(n);
const merk = new Map<Name, Ergebnis>();
const rechne = (n: Name): Ergebnis => { if (!merk.has(n)) { const f = gelesen(n); merk.set(n, auftragRechnen({ lage: f.lage, zone: f.zone, dazu: [] })); } return merk.get(n)!; };
const varianten = (e: Ergebnis): { p: Bauprojekt; v: Variante; name: string }[] => e.szenarien.flatMap((s, i) => (s?.szenarien ?? []).flatMap(x => x.fassaden.slice(0, 1).map(f => ({ p: f.projekt, v: f.variante, name: `${e.studie!.varianten[i].art} ${x.id}` }))));
const masse = (ms: RechtMass[] | undefined, r: RechtMass['regel']) => (ms ?? []).filter(m => m.regel === r);
const rechtVon = (n: Name) => { const f = gelesen(n); return { ...baurecht(f.zone, 'ZH', f.zone.gemeinde, f.lage.festlegungen), kanton: 'ZH' }; };

const zone = (o: Partial<ZonenRegeln>): ZonenRegeln => ({
  bezeichnung: 'Wohnzone', abkuerzung: 'W4', gemeinde: 'Kloten', az: 0.95, bmz: null, uez: null, vollgeschosse: 4, dachgeschosse: 1, untergeschosse: 1,
  hoehe: 13.5, hoeheArt: 'Gebäudehöhe', firsthoehe: null, wohnanteilMin: null, rechtsstatus: 'inKraft', dokument: null, bauzone: true, quelle: 'kanton', ...o,
});
const q = (x0: number, y0: number, x1: number, y1: number): Punkt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
/** Ein ebenes Grundstück an einer Strasse im Süden, daneben Nachbarn. */
function lageAus(parzelle: Punkt[], mehr: Partial<Lage> = {}): Lage {
  const xs = parzelle.map(p => p[0]), ys = parzelle.map(p => p[1]), m2 = (r: Punkt[]) => Math.round(flaecheMass([[r]]));
  const neben: [string, Punkt[]][] = [['W', q(-40, 0, 0, Math.max(...ys))], ['O', q(Math.max(...xs), 0, Math.max(...xs) + 40, Math.max(...ys))], ['N', q(-40, Math.max(...ys), Math.max(...xs) + 40, Math.max(...ys) + 40)]];
  return {
    stand: '2026-12-28', umkreis: 40, parzelle: { nummer: '1', egrid: null, bfs: 62, flaeche: m2(parzelle), umriss: [[parzelle]] },
    nachbarn: neben.map(([nummer, r]) => ({ nummer, egrid: null, bfs: null, flaeche: m2(r), umriss: [[r]] })),
    boden: [['strasse', q(-40, -10, 140, 0)] as [BodenArt, Punkt[]]].map(([art, r]) => ({ art, text: art, egid: null, umriss: [[r]] })), unterirdisch: [],
    baulinien: [], abstandslinien: [], sperrflaechen: [], festlegungen: [], gelaende: [], luecken: [], ...mehr,
  };
}

describe('S1: Firsthöhe', () => {
  it('Zürich 7 m über der Traufe (§ 281 PBG alt), Maur 5 m und Winterthur 7 m über der zulässigen Fassadenhöhe; Stäfa nach seiner Tafel', () => {
    const d = (gemeinde: string, abkuerzung: string) => baurecht(zone({ gemeinde, abkuerzung }), 'ZH', gemeinde).dachhoehe;
    expect(d('Zürich', 'W4')).toMatchObject({ wert: 7, name: 'Firsthöhe' });
    expect(d('Zürich', 'W4')!.ueberZulaessig).toBeUndefined();
    expect(d('Zürich', 'W4')!.herkunft.quelle).toMatch(/§ 281 Abs\. 1 lit\. b PBG/);
    expect(d('Maur', 'W2/45')).toMatchObject({ wert: 5, ueberZulaessig: true });
    expect(d('Maur', 'W2/45')!.herkunft.quelle).toMatch(/Art\. 13 und 15/);
    expect(d('Winterthur', 'W3/2.0')).toMatchObject({ wert: 7, ueberZulaessig: true });
    expect(d('Stäfa', 'W2/1.4')).toMatchObject({ wert: 5 });
  });
  it('die Suche legt das Dach flacher: 45° über 15 m gäben 7.50 m; 43° geben 6.99 m, 44° schon 7.24 m', () => {
    const r = baurecht(zone({ gemeinde: 'Zürich' }), 'ZH', 'Zürich');
    expect(neigungNachRecht(45, 15, r)).toBe(43);
    expect(neigungNachRecht(45, 14, r)).toBe(45);
    // Maur, Art. 39 Abs. 3: in W2/35 höchstens 35°.
    expect(neigungNachRecht(45, 8, baurecht(zone({ gemeinde: 'Maur', abkuerzung: 'W2/35' }), 'ZH', 'Maur'))).toBe(35);
  });
  it('am gezeichneten Haus gemessen: dasselbe Haus unter einem steileren Dach ist eine harte Verletzung mit Zahl', () => {
    const f = gelesen('maur'), e = rechne('maur'), recht = rechtVon('maur'), alle = varianten(e).filter(x => x.p.haeuser.every(h => h.gestalt?.dach !== 'flach'));
    for (const { p } of alle) for (const m of masse(p.recht, 'Firsthöhe')) expect(m.ist, m.satz).toBeLessThanOrEqual(m.soll + 0.05);
    const { p, v } = varianten(e).find(x => x.p.haeuser.length === 1)!, h = p.haeuser[0];
    const steil = { ...p, haeuser: [{ ...h, gestalt: { ...h.gestalt!, dach: 'sattel' as const, neigung: 60 } }] } as Bauprojekt, m = masse(rechtMessen(steil, v, recht, f.lage), 'Firsthöhe')[0];
    // WG2: 8.10 m Fassadenhöhe und 5.00 m für das Dach.
    expect(m.soll).toBeCloseTo(13.1, 2);
    expect(m.ok).toBe(false);
    // Von Hand: 60° über die halbe Tiefe hebt den First um 1.732 je Meter.
    expect(m.ist).toBeGreaterThan((h.koerper.tiefe / 2) * Math.tan(Math.PI / 3));
  }, 1_800_000);
});

describe('S2: Treppenhaus im Attika höchstens ein Drittel der Fassade', () => {
  const haus = (kasten: number, laenge = 12, tiefe = 12): Haus => {
    const ring = (r: Punkt[]) => [[r]], g = (art: 'voll' | 'attika', von: number, aussen: Punkt[]) => ({ geschoss: { name: art === 'voll' ? 'Erdgeschoss' : 'Attika', art, von, bis: von + 3 }, kurz: art, aussen: ring(aussen), wohnungen: [], kerne: [], frei: [] });
    // Das Attika 3 m hinter Vorder- und Rückseite, ein Kasten in der Mitte bis an die Rückseite.
    const a = (laenge - kasten) / 2, attika: Punkt[] = [[0, 3], [laenge, 3], [laenge, tiefe - 3], [a + kasten, tiefe - 3], [a + kasten, tiefe], [a, tiefe], [a, tiefe - 3], [0, tiefe - 3]];
    return { name: 'Haus', koerper: { mitte: [laenge / 2, tiefe / 2], laenge, tiefe, richtung: 0, geschosse: [] }, grundrisse: [g('voll', 0, q(0, 0, laenge, tiefe)), g('attika', 3, attika)] } as unknown as Haus;
  };
  it('5.90 m vor 12 m Fassade sind 49 %, 3.40 m sind 28 %; gemessen am gezeichneten Umriss', () => {
    const breit = attikaAufbau(haus(5.9), 1)!, schmal = attikaAufbau(haus(3.4), 1)!;
    expect(breit.laenge).toBeCloseTo(12, 2); expect(breit.breite).toBeCloseTo(5.9, 1); expect(breit.breite / breit.laenge).toBeGreaterThan(1 / 3);
    expect(schmal.breite / schmal.laenge).toBeCloseTo(0.283, 2);
  });
  it('W4 in Kloten auf 20 × 24 m: jedes gezeichnete Attika hält das Drittel, der Lift endet darunter', () => {
    const e = auftragRechnen({ lage: lageAus(q(0, 0, 20, 24)), zone: zone({}), dazu: [] }), alle = varianten(e).filter(x => x.p.freigabe?.frei);
    expect(alle.length).toBeGreaterThan(0);
    let mitAttika = 0;
    for (const { p, name } of alle) for (const h of p.haeuser) {
      const at = h.grundrisse.find(g => g.geschoss.art === 'attika' && !g.dachraum);
      if (!at) continue;
      mitAttika++;
      // Von Hand: am hintersten und vordersten Rand des Umrisses, wie breit das Attika dort steht.
      const L = h.koerper.laenge, T = h.koerper.tiefe, ring = at.aussen[0][0], breit = (y: number) => { const xs = ring.filter(s => Math.abs(s[1] - y) < 0.05).map(s => s[0]); return xs.length ? Math.max(...xs) - Math.min(...xs) : 0; };
      expect(Math.max(breit(0), breit(T)) / L, `${name} ${h.name}`).toBeLessThanOrEqual(1 / 3 + 0.01);
    }
    expect(mitAttika).toBeGreaterThan(0);
  }, 900_000);
});

describe('S3: Stützmauern', () => {
  it('legt die Suche in derselben Liste andere Wege ab, findet sie die Mauern an den neuen, wie auf einer frischen Kopie', () => {
    // Ein Hang nach Süden mit 85 %, darin ein Parkfeld von 8 × 5 m auf 500 m; dann dasselbe Feld 20 m weiter östlich.
    const g = { neigung: 0.85, fall: -Math.PI / 2, ebene: { mitte: [0, 0] as Punkt, hoehe: 500, steigung: [0, 0.85] as Punkt } } as never, k = { mitte: [0, 20] as Punkt, kote: 517, gelaendeUeberEg: 0 };
    const eintrag = (x: number): Graben => ({ mitte: k.mitte, laenge: 1, tiefe: 1, richtung: 0, boden: k.kote, nurZugang: true, wege: [{ mitte: [x, 0], laenge: 8, tiefe: 5, richtung: 0, za: 500, zb: 500 }] });
    const liste: Graben[] = [eintrag(0)], erst = stuetzmauern(k, liste, g, []);
    expect(erst.length).toBeGreaterThan(0);
    liste[0] = eintrag(20);
    const alt = stuetzmauern(k, liste, g, []), frisch = stuetzmauern(k, [...liste], g, []), xs = alt.flatMap(w => w.punkte.map(p => p.p[0]));
    expect(alt).toEqual(frisch);
    expect(Math.min(...xs)).toBeGreaterThan(12);
  });
  it('eine gezeichnete Mauer, die im Gelände fehlt, oder umgekehrt, sperrt die Freigabe, in Mauerliste, Lageplan und Axonometrie', () => {
    const { p, v } = varianten(rechne('maurHang')).find(x => x.p.freigabe?.frei && mauernVon(x.p.haeuser[0].koerper).length > 0)!, gel = v.ort!.gelaende!;
    const pruefe = (haeuser: Haus[], w: Variante) => { const x = { ...p, haeuser }, l = bauteillisten(haeuser, gel), s = schnittB(haeuser[0], gel, undefined, haeuser, l)!; return mauernPruefen(x, w, gel, axonometrie(x, x.wand ?? 0.4, w.baufeld.grundstueck, gel, undefined, l), [{ name: 'Schnitt B–B', h: haeuser[0], s }]); };
    expect(pruefe(p.haeuser, v)).toEqual([]);
    const mauern = mauernVon(p.haeuser[0].koerper), lang = [...mauern].sort((a, b) => b.laenge - a.laenge)[0];
    const ohne = p.haeuser.map(h => ({ ...h, koerper: { ...h.koerper, graben: h.koerper.graben!.map(g => (g.mauern ? { ...g, mauern: g.mauern.filter(m => m !== lang) } : g)) } })), saetze = pruefe(ohne, { ...v, koerper: ohne.map(h => h.koerper) }).join(' | ');
    expect(saetze).toMatch(/Mauerliste fehlen/); expect(saetze).toMatch(/Lageplan fehlen/); expect(saetze).toMatch(/Axonometrie/);
    expect(pruefe(p.haeuser, { ...v, koerper: ohne.map(h => h.koerper) }).join()).toMatch(/im Lageplan/);
  }, 900_000);
});

describe('S4: nichts Unterirdisches über die Verkehrsbaulinie', () => {
  it('Kloten, 60 × 40 m, Baulinie 6 m hinter der Strasse: Tiefgarage und Rampe liegen dahinter', () => {
    const linie = { linie: [[-40, 6], [140, 6]] as Punkt[], verkehr: true, art: 'Verkehrsbaulinie', quelle: 'Test' }, lage = lageAus(q(0, 0, 60, 40), { baulinien: [linie] as never });
    const e = auftragRechnen({ lage, zone: zone({}), dazu: [] }), alle = varianten(e).filter(x => x.p.garage?.unterirdisch);
    expect(alle.length).toBeGreaterThan(0);
    for (const { p, name } of alle) for (const [x, y] of [...p.garage!.umriss, ...(p.garage!.rampe.ring ?? [])]) expect(y, `${name} (${x.toFixed(1)}, ${y.toFixed(1)})`).toBeGreaterThanOrEqual(6 - 0.05);
    // Dieselbe Garage 3 m zur Strasse geschoben ist eine harte Verletzung.
    const { p, v } = alle[0], um = 3 + Math.min(...p.garage!.umriss.map(s => s[1])) - 6, weg = { ...p, garage: { ...p.garage!, umriss: p.garage!.umriss.map(([x, y]): Punkt => [x, y - um]) } };
    const recht = { ...baurecht(zone({}), 'ZH', 'Kloten'), kanton: 'ZH' }, m = masse(rechtMessen(weg, v, recht, lage), 'Unterirdische Bauten').find(x => !x.ok)!;
    expect(m.satz).toMatch(/3\.00 m über die Verkehrsbaulinie/);
  }, 900_000);
  it('ohne Baulinie der unterirdische Abstand der Gemeinde: Zürich 6 m, Stäfa 3.5, Horgen und Bülach 2.5, Maur 2 m; Kloten und Winterthur keiner', () => {
    const u = (gemeinde: string, abkuerzung: string) => baurecht(zone({ gemeinde, abkuerzung }), 'ZH', gemeinde).unterirdisch?.strasse?.wert ?? null;
    expect([u('Zürich', 'W4'), u('Stäfa', 'W2/1.4'), u('Horgen', 'W 1.6'), u('Bülach', 'W 1.6'), u('Maur', 'W2/45'), u('Kloten', 'W4'), u('Winterthur', 'W2/1.2')]).toEqual([6, 3.5, 2.5, 2.5, 2, null, null]);
  });
});

describe('S5: Gebäudeabstand mit der Mehrhöhe über 12 m (§ 270 Abs. 2 PBG)', () => {
  it('ein Haus von 16.0 m hält hinten 3.5 + 4.0 + 3.5 = 11.0 m, eines von 12 m nur Grundabstand und 3.5 m', () => {
    const f = gelesen('neubrunnen'), { p, v } = varianten(rechne('neubrunnen'))[0], recht = { ...rechtVon('neubrunnen'), grundabstand: { ...rechtVon('neubrunnen').grundabstand, wert: 5 }, mehrlaenge: [], anStrasse: null }, h = p.haeuser[0], { inLandesnetz } = achsen(h.koerper);
    // Ein eben gestelltes Grundstück um das Haus, die Strasse weit weg, nebenan ein Haus 10.5 m hinter der Rückseite.
    const T = h.koerper.tiefe, L = h.koerper.laenge, P = (x: number, y: number) => inLandesnetz([x, y]), nachbar = [P(0, -10.5), P(L, -10.5), P(L, -20), P(0, -20)] as Punkt[], grenze = [P(-30, -5.25), P(L + 30, -5.25)] as Punkt[], strasse = [P(-30, T + 40), P(L + 30, T + 40)] as Punkt[];
    const land = [P(-30, -5.25), P(L + 30, -5.25), P(L + 30, T + 40), P(-30, T + 40)] as Punkt[], lage = { ...f.lage, baulinien: [], gelaendeRaster: undefined, gelaende: [], boden: [{ art: 'gebaeude' as const, text: 'Gebäude', egid: null, umriss: [[nachbar]] }] } as unknown as Lage;
    const w = { ...v, ort: { ...v.ort!, gelaende: null }, baufeld: { ...v.baufeld, grundstueck: [[land]], grenze: [{ a: grenze[0], b: grenze[1], laenge: L + 60, art: 'nachbar', nachbar: 'N', abstand: 5 }, { a: strasse[1], b: strasse[0], laenge: L + 60, art: 'strasse', nachbar: null, abstand: 6 }] } } as unknown as Variante;
    const oben = Math.max(...h.grundrisse.filter(g => g.geschoss.art === 'voll').map(g => g.geschoss.bis));
    const hoch = (m: number) => ({ ...p, haeuser: [{ ...h, gestalt: { ...h.gestalt!, dach: 'flach' as const }, koerper: { ...h.koerper, kote: undefined, graben: undefined }, grundrisse: h.grundrisse.filter(g => g.geschoss.art === 'voll').map(g => (Math.abs(g.geschoss.bis - oben) < 1e-6 ? { ...g, geschoss: { ...g.geschoss, bis: m - 0.2 } } : g)) }] }) as unknown as Bauprojekt;
    const m = (hoehe: number) => masse(rechtMessen(hoch(hoehe), w, recht, lage), 'Gebäudeabstand')[0];
    expect(m(16).ist).toBeCloseTo(10.5, 1);
    expect(m(16).soll).toBeCloseTo(11, 1); expect(m(16).ok).toBe(false);
    expect(m(12).soll).toBeCloseTo(8.5, 1); expect(m(12).ok).toBe(true);
  }, 900_000);
});

describe('Bericht', () => {
  const bericht = (frei: boolean) => { const f = gelesen('dietliker50'), r = rechne('dietliker50'), { eingabe, luecken } = eingabeAusStudie({ studie: r.studie!, variante: null, zone: f.zone, reihen: null }); return berichtModell({ studie: r.studie!, projekte: r.projekte, szenarien: r.szenarien, eingabe, luecken, datum: new Date('2026-12-28'), kalkulation: frei ? { id: 't', phase: 'Phase 3 von 3', stand: '28.12.2026', preisFreigegeben: true } : null } as never); };
  const blatt = (b: ReturnType<typeof bericht>, f: 'investoren' | 'nachweise' | 'verkauf') => { const d = document.createElement('div'); d.innerHTML = renderToStaticMarkup(<Seiten b={b} ort="Ort" fassung={f} />); return d; };
  it('zeigt die Zusammenfassung keinen Preis, zeigt auch kein Blatt einen: Wirtschaftlichkeit, Preisverteilung, Sensitivität', () => {
    const b = bericht(false);
    expect(b.ohnePreis).toMatch(/Kein Preis/); expect(b.preise).toEqual([]); expect(b.landJeM2).toBeNull(); expect(b.andererWeg).toBeNull(); expect(b.sensitivitaet).toBeNull();
    const w = blatt(b, 'investoren').querySelector('[data-kapitel="Wirtschaftlichkeit"]')!;
    expect(w.textContent).not.toMatch(/Mio\.|CHF/); expect(w.querySelector('[data-schritt]')).toBeNull();
    const nw = [...blatt(b, 'nachweise').querySelectorAll('.aui-anhang')].filter(x => /Preisverteilung|Chancen/.test(x.textContent!));
    expect(nw.length).toBeGreaterThan(0);
    for (const x of nw) expect(x.textContent).not.toMatch(/CHF \d|\d Mio\./);
  }, 900_000);
  it('auch nach der Freigabe keine Preisliste, solange die Kalkulation mit einer anderen Fläche rechnet: 823 gegen 220 m²', () => {
    expect(ohneListeSatz(flaechenBezugRechnen(823, 220))).toMatch(/823 m², gezeichnet sind 220 m²/);
    expect(ohneListeSatz(flaechenBezugRechnen(240, 220))).toBeNull();
    const b = bericht(true), d = blatt(b, 'verkauf');
    expect(Math.abs(b.flaechenBezug!.abstand)).toBeGreaterThan(0.5);
    expect(d.querySelector('[data-kapitel="Preisliste"]')).toBeNull(); expect(d.querySelector('[data-preise-auf-anfrage]')).not.toBeNull(); expect(d.textContent).not.toMatch(/CHF/);
  }, 900_000);
  it('keine «Aufstockung», wo alle Vollgeschosse gebaut sind oder kein Geschoss mehr unter die Höhe passt', () => {
    const v = varianten(rechne('dietliker50'))[0].v, gebaut = Math.min(...v.koerper.map(k => k.geschosse.filter(g => g.art === 'voll').length)), offen = { ...v, ziffer: { ...v.ziffer, zulaessig: v.ziffer.erreicht + 524 } };
    expect(keinGeschossMehr(v, gebaut, 9)).toMatch(new RegExp(`alle ${gebaut} zulässigen Vollgeschosse`));
    expect(keinGeschossMehr(v, null, 2.1)).toMatch(/2\.10 m/); expect(keinGeschossMehr(v, gebaut + 1, 3.2)).toBeNull();
    const satz = (darf: number) => weiterbauen({ variante: offen, gebaeude: [], jahr: 2026, geschosshoehe: 3.2, darf, luft: 9 }).reserve!.satz;
    expect(satz(gebaut)).toMatch(/524 m²: keine Aufstockung/); expect(satz(gebaut + 1)).toMatch(/Aufstockung um 524 m²/);
  }, 900_000);
  it('Baumasse: der Dachaufbau liegt über dem Attika, nicht über der Terrasse daneben', () => {
    // 10 × 10 m, zwei Vollgeschosse zu 3 m, darüber 60 m² Attika und das Treppenhaus bis an eine Fassade (3.20 × 2 m = 6.4 m²): 600 + 66.4 × 3.20 = 812.5 m³.
    const k = { mitte: [0, 0], laenge: 10, tiefe: 10, richtung: 0, geschosse: [{ art: 'voll', von: 0, bis: 3, gf: 100 }, { art: 'voll', von: 3, bis: 6, gf: 100 }, { art: 'attika', von: 6, bis: 9, gf: 60 }] } as never;
    expect(baumasse(k, null, null).m3).toBeCloseTo(812.48, 1);
  });
  it('die Legende unter dem Lageplan endet über der Fusszeile, auch mit neun Zeilen', () => {
    for (const n of [2, 4, 5, 9]) { const l = legendeLage('x', () => Array(n).fill('x')); expect(l.y + (l.zeilen.length - 1) * l.zeile, `${n} Zeilen`).toBeLessThanOrEqual(282.01); expect(l.groesse).toBeGreaterThanOrEqual(6.5); }
    // Vier Zeilen zu 8 pt: 269 + 3 × 3.6 = 279.8 mm.
    expect(legendeLage('x', () => Array(4).fill('x'))).toMatchObject({ groesse: 8, y: 269 });
  });
  it('ging das grössere Haus im Plan nicht auf, nennt der Satz den gemessenen Grund (Rainweg 3: 96 m² Haus auf 356 m² Baufeld, begrenzt vom Weg zur Haustür)', () => {
    const alt = 'Ein Haus: mehr bringt die Studie mit rechteckigen Häusern zwischen den Abständen nicht unter, 42 % der Baumasse sind genutzt.';
    expect(satzMitGrund(alt, 'Zugang zum Haus: offen: weder ein Weg mit 6 % noch Treppen gehen auf dem Gelände auf, kein Weg gezeichnet')).toBe('Ein Haus: grösser fände die Studie auf dem Gelände keinen Weg zur Haustür, 42 % der Baumasse sind genutzt.');
    expect(satzMitGrund(alt, 'Erdarbeit am Zugang: 1.61 m aufgeschüttet')).toBe('Ein Haus: grösser bräuchte der Zugang zu viel Erdarbeit (1.61 m aufgeschüttet), 42 % der Baumasse sind genutzt.');
    expect(hangGrund({ satz: satzMitGrund(alt, 'Erdarbeit am Zugang: 1.61 m aufgeschüttet') })).toBe('grösser bräuchte der Zugang zu viel Erdarbeit (1.61 m aufgeschüttet)');
    for (const e of merk.values()) for (const v of e.studie!.varianten) if (!('grund' in v) && v.annahmen.some(a => a.titel === 'Kleiner als möglich')) expect(v.satz).not.toMatch(/zwischen den Abständen/);
  });
  it('unter dem Satteldach steht nicht «im Walm daneben»', () => {
    expect(readFileSync(join(__dirname, '..', 'Schnitt.tsx'), 'utf8')).toMatch(/art === 'walm' \? 'im Walm daneben' : 'neben dem First'/);
  });
});

describe('Stäfa: die neue Bauordnung wirkt vor (§ 234 PBG)', () => {
  const r = () => baurecht(zone({ gemeinde: 'Stäfa', abkuerzung: 'W2/1.4', az: null, bmz: 1.4, vollgeschosse: 2, hoehe: 8.5 }), 'ZH', 'Stäfa');
  it('mit Untergeschoss 7.5 statt 8.5 m, über 10 % Hangneigung 8.1 m; höchstens der halbe Umfang abgegraben', () => {
    expect(r().hoeheNach!.unter.wert).toBe(8.5);
    expect(strengeres(r(), 0.05).hoeheNach!.unter.wert).toBe(7.5); expect(strengeres(r(), 0.12).hoeheNach!.unter.wert).toBe(8.1); expect(strengeres(r(), 0.12).hoehe!.wert).toBe(7.5);
    expect(strengeres(r(), 0.12).hang!.darf).toMatchObject({ abgraben: 1, umfang: 0.5 });
    expect(baurecht(zone({ gemeinde: 'Kloten' }), 'ZH', 'Kloten').vorwirkung).toBeNull();
  });
  it('rundum 0.80 m abgegraben: nach der geltenden Bauordnung zulässig, nach der neuen nur unter Vorbehalt, mit dem Grund', () => {
    // Ein ebenes Grundstück auf 400 m ü. M.
    const ecken: Punkt[] = [...q(0, 0, 30, 40), [15, 20]], lage = lageAus(q(0, 0, 30, 40), { gelaende: ecken.map(punkt => ({ punkt, hoehe: 400 })) }), w2 = zone({ gemeinde: 'Stäfa', abkuerzung: 'W2/1.4', az: null, bmz: 1.4, vollgeschosse: 2, hoehe: 8.5 });
    const { p, v } = varianten(auftragRechnen({ lage, zone: w2, dazu: [] }))[0], recht = { ...r(), kanton: 'ZH' };
    const h = { ...p, haeuser: p.haeuser.map(x => ({ ...x, koerper: { ...x.koerper, graben: [{ mitte: x.koerper.mitte, laenge: x.koerper.laenge, tiefe: x.koerper.tiefe, richtung: x.koerper.richtung, boden: x.koerper.kote! - 6, tief: 0.8, zugaenge: [] } as Graben] } })), aussen: undefined } as Bauprojekt;
    expect(masse(rechtMessen(h, v, recht, lage), 'Abgrabung').every(m => m.ok)).toBe(true);
    const satz = vorwirkungSatz(vorwirkungMessen(rechtMessen, h, v, recht, lage), recht)!;
    expect(satz).toMatch(/genehmigt und wirkt vor \(§ 234 PBG\)/); expect(satz).toMatch(/1?\d\d % des Umfangs.*zulässig 50 %/);
    // Die Prüfliste sagt, was nach der neuen Fassung gemessen ist, statt «nicht eingelesen und nicht gerechnet» (so stand es bis zum 29. Dezember in Stäfa).
    const wert = (vorbehalt: string | null) => pruefliste({ recht: { ...recht }, variante: v, projekt: { ...h, vorbehalt } }).find(x => x.titel === 'Zone')!.wert;
    expect(wert(satz)).toContain('zulässig 50 %'); expect(wert(null)).toContain('hält auch die neue Bauordnung'); expect(wert(null)).not.toContain('nicht gerechnet');
  }, 900_000);
  it('eine Variante, die beide Fassungen hält, geht der vor, die es nicht tut; hält keine, steht sie unter Vorbehalt da statt empfohlen', () => {
    const f = gelesen('maur'), e = rechne('maur'), v = e.studie!.varianten[0] as Variante, recht = rechtVon('maur');
    const mit = (vorbehaltPruefen: (p: Bauprojekt) => string | null) => szenarien(v, { ...recht, rechtPruefen: (p, x) => rechtMessen(p, x, recht, f.lage), vorbehaltPruefen } as never)!;
    const haeuser = (p: Bauprojekt) => p.haeuser.length;
    const eins = mit(p => (haeuser(p) === 1 ? 'Vorbehalt: Die neue Bauordnung' : null)), alle = mit(() => 'Vorbehalt: Die neue Bauordnung');
    expect(haeuser(eins.szenarien.find(s => s.id === eins.zuerst)!.projekt)).toBe(2); expect(eins.empfohlen).toBe(eins.zuerst);
    expect(alle.empfohlen).toBeNull(); expect(alle.unterVorbehalt).toMatchObject({ id: alle.zuerst }); expect(alle.grund).toMatch(/^Keine Empfehlung/);
  }, 1_800_000);
  it('das erste gezeigte Haus trägt den Vorbehalt schon', () => {
    const erste: Ergebnis[] = [];
    auftragRechnen({ lage: lageAus(q(0, 0, 30, 40)), zone: zone({ gemeinde: 'Nirgends', az: 0.5, vollgeschosse: 2, hoehe: 8 }), dazu: [], planen: 'erste' }, e => erste.push(e));
    const da = erste.map(e => standVon(e as never)?.szenarien).find(s => s)!;
    expect(da.empfohlen).toBeNull(); expect(da.unterVorbehalt?.id).toBe(da.zuerst); expect(da.grund).toMatch(/Vorbehalt/);
    const p = da.szenarien[0].projekt; expect(p.freigabe?.frei).toBe(true); expect(p.recht!.length).toBeGreaterThan(0); expect(p.recht!.every(m => m.ok)).toBe(true);
  }, 900_000);
});

describe('Empfehlung: Mindestwerte der Jury vor Zimmern an der Strasse', () => {
  it('Kehlhofstrasse 22: das Einzelhaus hält alle und geht dem Doppelhaus mit Freiraum 0 vor', () => {
    const e = rechne('maur'), h = empfohleneVariante(e as never)!, s = e.szenarien[e.studie!.varianten.indexOf(h)]!, da = s.szenarien.find(x => x.id === s.empfohlen)!, doppel = s.szenarien.find(x => x.id === 'doppel');
    expect(unterMindestwert(da.fassaden[0].variante)).toBeNull(); expect(da.projekt.haeuser).toHaveLength(1);
    if (doppel) { expect(doppel.fassaden[0].variante.bewertung!.werte.freiraum).toBe(0); expect(doppel.zimmerStrasse).toBeLessThan(da.zimmerStrasse); }
  }, 900_000);
});
