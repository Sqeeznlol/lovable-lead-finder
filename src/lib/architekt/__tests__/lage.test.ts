/**
 * Die Lage einer Parzelle: Übersetzung der Antworten des Kantons, die fünf
 * Prüffälle (abgelegt aus echten Abrufen vom 18. Dezember 2026) und das
 * Holen mit nachgestelltem Dienst.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { enthaelt, flaecheMass, gemeinsam, rahmen, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import {
  abstandslinieAus, baulinieAus, bodenArt, bodenAus, festlegungenAus, gelaendeAus, grenzlaenge, laengeInFlaeche, lageBauen, lageKuerzen, lageRahmen,
  linieDuenner, linieImRahmen, mitte, parzelleAus, sperrflaecheAus, unterirdischAus, type LageRoh, type Roh,
} from '@/lib/architekt/lage';
import { LAGE_EBENEN, LAGE_HOEHE, LAGE_REGISTER, LAGE_WFS, lageLaden, registerAus, umkreisFilter, wfsAnfrage } from '@/lib/architekt/lage-daten';
import { FAELLE as FAELLE_DATEIEN, FAELLE_AUSSER_ZH, FAELLE_GEGENPRUEFT, FAELLE_ABNAHME, FAELLE_ECKE, FAELLE_RECHNUNG, FAELLE_OHNE_ZIFFER, FAELLE_STRASSE } from './faelle';
import type { Lage } from '@/lib/architekt/typen';

// Ein Stück Kloten, um einen Ursprung im Landesnetz: Rechtecke genügen für die Übersetzung.
const E = 2686700, N = 1255500;
const viereck = (x0: number, y0: number, x1: number, y1: number): number[][] => [[E + x0, N + y0], [E + x1, N + y0], [E + x1, N + y1], [E + x0, N + y1], [E + x0, N + y0]];
const flaeche = (x0: number, y0: number, x1: number, y1: number, properties: Record<string, unknown>): Roh => ({ properties, geometry: { type: 'Polygon', coordinates: [viereck(x0, y0, x1, y1)] } });
const linie = (punkte: number[][], properties: Record<string, unknown>): Roh => ({ properties, geometry: { type: 'LineString', coordinates: punkte.map(([x, y]) => [E + x, N + y]) } });

const HAUPT = flaeche(0, 0, 30, 20, { geodb_oid: 1, objectid: 2, objid: '63_1', nbident: 'ZH0200000062', nummer: '2055', egris_egrid: 'CH357008770511', vollstaendigkeit: 'Vollstaendig', flaechenmass: 600, bfsnr: 62, bearbeitungsdatum: '31.12.2006' });
const STRASSE = flaeche(-50, -8, 80, 0, { nummer: '4256', egris_egrid: 'CH000000004256', flaechenmass: 4269, bfsnr: 62 });
const NEBENAN = flaeche(30, 0, 55, 20, { nummer: '2056', egris_egrid: 'CH367708057086', flaechenmass: 500, bfsnr: 62 });
const BAULINIE = { objid: 'z1', typ_code: 0, typ_txt: 'Baulinie.Verkehr', wirksamkeit_code: 0, wirksamkeit: 'links', rechtsstatus_code: 0, rechtsstatus: 'inKraft', zustaendigkeit_code: 0, zustaendigkeit: 'kommunal', festsetzungsdatum: '1955-01-31T00:00:00', niveaulinie: '', dokument: 'https://oerebdocs.zh.ch/documents?docid=2664' };

const roh = (mehr: Partial<LageRoh> = {}): LageRoh => ({
  stand: '2026-12-18', umkreis: 40, parzelle: HAUPT,
  liegenschaften: [NEBENAN, HAUPT, STRASSE], boden: [], einzelobjekte: [], baulinien: [], baulinienProjektiert: [], waldgrenzen: [], waldabstand: [], gewaesserabstand: [], gewaesserraum: [],
  ueberlagernd: [], ueberlagerndProjektiert: [], quartierplaene: [], grundnutzungProjektiert: [], gelaende: [], ...mehr,
});

describe('Übersetzung der Antworten des Kantons', () => {
  it('Liegenschaft: Nummer, EGRID, amtliche Fläche, Umriss auf Millimeter und gegen den Uhrzeigersinn', () => {
    const p = parzelleAus({
      properties: HAUPT.properties,
      // So schickt es der Dienst: im Uhrzeigersinn, mit Schlusspunkt und dem vollen Gleitkommawert.
      geometry: { type: 'Polygon', coordinates: [[[2686754.886100001633167, 1255500.0004], [2686754.8861, 1255520], [2686784.8861, 1255520], [2686784.8861, 1255500], [2686754.886100001633167, 1255500.0004]]] },
    })!;
    expect(p).toMatchObject({ nummer: '2055', egrid: 'CH357008770511', bfs: 62, flaeche: 600 });
    expect(p.umriss).toHaveLength(1);
    expect(p.umriss[0][0]).toEqual([[2686784.886, 1255500], [2686784.886, 1255520], [2686754.886, 1255520], [2686754.886, 1255500]]);
    expect(flaecheMass(p.umriss)).toBeCloseTo(600, 3);
  });

  it('Liegenschaft ohne amtliche Fläche (349 im Kanton tragen 0): die Fläche aus dem Umriss; ohne Umriss keine Parzelle', () => {
    expect(parzelleAus(flaeche(0, 0, 30, 20, { nummer: '7', flaechenmass: 0 }))).toMatchObject({ nummer: '7', egrid: null, bfs: null, flaeche: 600 });
    expect(parzelleAus({ properties: { nummer: '7' }, geometry: null })).toBeNull();
    expect(parzelleAus({ properties: { nummer: '7' }, geometry: { type: 'Point', coordinates: [E, N] } })).toBeNull();
  });

  it('Bodenbedeckung: jede Art des Dienstes fällt in die richtige Gruppe', () => {
    const erwartet: [number, number, string][] = [
      [0, 0, 'gebaeude'], [0, 1, 'gebaeude'], [0, 7, 'gebaeude'],
      [1, 8, 'strasse'], [1, 9, 'weg'], [1, 10, 'strasse'], [1, 11, 'strasse'],
      [2, 12, 'trottoir'], [3, 13, 'verkehrsinsel'], [13, 29, 'verkehrsinsel'], [4, 14, 'bahn'],
      [5, 15, 'anderes'], [6, 16, 'anderes'],
      [7, 17, 'befestigt'], [7, 18, 'befestigt'], [7, 19, 'befestigt'], [7, 20, 'befestigt'],
      [8, 21, 'gruen'], [9, 22, 'gruen'], [10, 23, 'gruen'], [11, 24, 'gruen'], [11, 25, 'gruen'], [11, 26, 'gruen'], [11, 27, 'gruen'], [12, 28, 'gruen'], [13, 31, 'gruen'],
      [14, 32, 'gewaesser'], [15, 33, 'gewaesser'], [16, 34, 'gewaesser'],
      [17, 35, 'wald'], [20, 38, 'wald'],
      [21, 39, 'anderes'], [23, 41, 'anderes'], [24, 42, 'anderes'], [24, 43, 'anderes'],
      // Was der Dienst heute nicht führt, wird nicht geraten.
      [18, 36, 'anderes'], [99, 99, 'anderes'],
    ];
    for (const [ch, zh, art] of erwartet) expect([ch, zh, bodenArt(ch, zh)]).toEqual([ch, zh, art]);
    expect(bodenArt(undefined, undefined)).toBe('anderes');
  });

  it('Bodenbedeckung: Text des Kantons, EGID nur am Gebäude', () => {
    const haus = bodenAus(flaeche(5, 5, 15, 15, { art: 'Gebäude', artchid: 0, artzhid: 1, artzh: 'Gebäude Wohnen', gwr_egid: 21387, gvznummer: '1234', qualitaet: 'AV93' }))!;
    expect(haus).toMatchObject({ art: 'gebaeude', text: 'Gebäude Wohnen', egid: 21387 });
    expect(flaecheMass(haus.umriss)).toBeCloseTo(100, 6);
    // Im Kanton tragen 49 Flächen, die kein Gebäude sind, eine EGID: sie gehört nicht dorthin.
    expect(bodenAus(flaeche(0, -8, 30, 0, { art: 'Strasse, Weg', artchid: 1, artzhid: 8, artzh: 'Strasse, Weg', gwr_egid: 5 }))).toMatchObject({ art: 'strasse', text: 'Strasse, Weg', egid: null });
    expect(bodenAus(flaeche(0, 0, 1, 1, { art: 'Gebäude', artchid: 0, artzhid: 7, artzh: 'Nebengebäude' }))).toMatchObject({ art: 'gebaeude', egid: null });
    expect(bodenAus(flaeche(0, 0, 1, 1, { art: 'humusierte Fläche', artchid: 13, artzhid: 29, artzh: 'Verkehrsinsel humusiert' }))?.art).toBe('verkehrsinsel');
    expect(bodenAus({ properties: { artchid: 0 }, geometry: null })).toBeNull();
  });

  it('Einzelobjekte: nur das unterirdische Gebäude, das steht', () => {
    const tief = { art: 'unterirdisches Gebäude', artchid: 1, artzhid: 2, artzh: 'Unterirdisches Gebäude', gueltigkeit: 'gueltig', bewilligungsstatus: 'erstellt' };
    expect(flaecheMass(unterirdischAus(flaeche(40, 30, 60, 50, tief))!)).toBeCloseTo(400, 6);
    expect(unterirdischAus(flaeche(40, 30, 60, 50, { ...tief, gueltigkeit: 'projektiert' }))).toBeNull();
    expect(unterirdischAus(flaeche(0, 0, 5, 0.3, { art: 'Mauer', artchid: 0, artzhid: 0, artzh: 'Mauer', gueltigkeit: 'gueltig' }))).toBeNull();
  });

  it('Baulinie: Wirkseite, Art, Zuständigkeit, Datum; die Reihenfolge der Punkte bleibt', () => {
    const [b] = baulinieAus(linie([[80, 7], [40, 7.0004], [-50, 7]], BAULINIE));
    expect(b).toEqual({
      linie: [[E + 80, N + 7], [E + 40, N + 7], [E - 50, N + 7]], wirkseite: 'links', typ: 'Baulinie.Verkehr', verkehr: true,
      zustaendigkeit: 'kommunal', datum: '1955-01-31', dokument: 'https://oerebdocs.zh.ch/documents?docid=2664',
    });
    const kantonal = baulinieAus(linie([[0, 0], [10, 0]], { ...BAULINIE, typ_code: 2, typ_txt: 'Baulinie.Gewaesser', wirksamkeit: 'rechts', zustaendigkeit: 'kantonal', festsetzungsdatum: undefined, dokument: '' }));
    expect(kantonal).toMatchObject([{ wirkseite: 'rechts', typ: 'Baulinie.Gewaesser', verkehr: false, zustaendigkeit: 'kantonal', datum: null, dokument: null }]);
  });

  it('Baulinie: nur was in Kraft ist; eine Linie aus zwei Stücken sind zwei', () => {
    expect(baulinieAus(linie([[0, 0], [10, 0]], { ...BAULINIE, rechtsstatus: 'laufendeAenderung' }))).toEqual([]);
    expect(baulinieAus(linie([[0, 0], [10, 0]], { ...BAULINIE, wirksamkeit: '' }))).toEqual([]);
    const zwei = baulinieAus({ properties: BAULINIE, geometry: { type: 'MultiLineString', coordinates: [[[E, N], [E + 10, N]], [[E + 20, N], [E + 30, N], [E + 30, N]]] } });
    expect(zwei.map(b => b.linie.length)).toEqual([2, 2]);
  });

  it('Abstandslinien: Art von der Ebene, Wirkseite darf fehlen (66 Waldgrenzen im Kanton)', () => {
    const wald = { objid: 'z2', typ: 'statisch', art_txt: 'in_Bauzonen', rechtsstatus: 'inKraft', wirksamkeit_code: 1, wirksamkeit: 'rechts', dokument: 'https://oerebdocs.zh.ch/documents?docid=11883' };
    expect(abstandslinieAus(linie([[0, 30], [30, 32]], wald), 'waldgrenze')).toEqual([{ art: 'waldgrenze', linie: [[E, N + 30], [E + 30, N + 32]], wirkseite: 'rechts', dokument: 'https://oerebdocs.zh.ch/documents?docid=11883' }]);
    expect(abstandslinieAus(linie([[0, 30], [30, 32]], { ...wald, wirksamkeit: '', wirksamkeit_code: undefined }), 'waldgrenze')[0].wirkseite).toBeNull();
    expect(abstandslinieAus(linie([[0, 30], [30, 32]], { typ_code: 0, typ_txt: 'Gewaesserabstandslinie', rechtsstatus: 'inKraft', wirksamkeit: 'links' }), 'gewaesserabstand')[0]).toMatchObject({ art: 'gewaesserabstand', wirkseite: 'links', dokument: null });
    expect(abstandslinieAus(linie([[0, 30], [30, 32]], { ...wald, rechtsstatus: '' }), 'waldabstand')).toEqual([]);
  });

  it('Gewässerraum: der festgesetzte sperrt, der Verzicht nicht', () => {
    const raum = { rechtsstatus: 'inKraft', gewaessername: 'Dattenbach', gewaesserraumfestlegung_code: 0, gewaesserraumfestlegung: 'GewaesserraumFestgesetzt', gewaesserraumfestlegung_txt: 'Gewässerraum', dokument: 'https://oerebdocs.zh.ch/documents?docid=16729' };
    expect(sperrflaecheAus(flaeche(28, -20, 40, 40, raum))).toMatchObject({ art: 'gewaesserraum', text: 'Gewässerraum Dattenbach', dokument: 'https://oerebdocs.zh.ch/documents?docid=16729' });
    expect(sperrflaecheAus(flaeche(28, -20, 40, 40, { ...raum, gewaesserraumfestlegung_code: 1, gewaesserraumfestlegung_txt: 'Verzicht Gewässerraum' }))).toBeNull();
    expect(sperrflaecheAus(flaeche(28, -20, 40, 40, { ...raum, rechtsstatus: '' }))).toBeNull();
  });

  it('Festlegungen: Anteil an der Hauptparzelle, Teilflächen zusammen, was daneben liegt, fällt weg', () => {
    const p = parzelleAus(HAUPT)!;
    const areal = { typ_gde_bezeichnung: 'Arealüberbauung zulässig', bezeichnung_gde: '', gestaltungsplanart: '', rechtsstatus: 'inKraft', dokument: 'https://oerebdocs.zh.ch/documents?docid=2664' };
    const f = festlegungenAus(p,
      [flaeche(-100, -100, 100, 100, { typ_gde_bezeichnung: 'Parkplatzbedarfsgebiet', bezeichnung_gde: 'Parkplatzbedarfsgebiet II', rechtsstatus: 'inKraft', dokument: '' }),
        flaeche(0, 0, 10, 20, areal), flaeche(10, 0, 15, 20, areal), flaeche(200, 0, 300, 20, { ...areal, typ_gde_bezeichnung: 'Terrassenhaus Bauvorschrift' })],
      [flaeche(-10, 10, 100, 100, { typ_gde_bezeichnung: 'Quartierplan', bezeichnung_gemeinde: 'QP Im Spitz', rechtsstatus: 'inKraft', dokument: 'https://oerebdocs.zh.ch/documents?docid=13567' })],
      null,
      [flaeche(-100, -100, 100, 100, { typ_gde_bezeichnung: 'Kommunaler Gestaltungsplan', bezeichnung_gde: 'öffentlicher GP Kehlhof', gestaltungsplanart: 'oeffentlich', rechtsstatus: 'laufendeAenderung.oeffentliche_Auflage', dokument: 'https://oerebdocs.zh.ch/documents?docid=13003' })]);
    expect(f).toEqual([
      { text: 'Parkplatzbedarfsgebiet II', anteil: 1, rechtsstatus: 'inKraft', dokument: null },
      { text: 'Arealüberbauung zulässig', anteil: 0.5, rechtsstatus: 'inKraft', dokument: 'https://oerebdocs.zh.ch/documents?docid=2664' },
      { text: 'Quartierplan: QP Im Spitz', anteil: 0.5, rechtsstatus: 'inKraft', dokument: 'https://oerebdocs.zh.ch/documents?docid=13567' },
      { text: 'Kommunaler Gestaltungsplan: öffentlicher GP Kehlhof', anteil: 1, rechtsstatus: 'laufendeAenderung.oeffentliche_Auflage', dokument: 'https://oerebdocs.zh.ch/documents?docid=13003' },
    ]);
  });

  it('eine Zone in Revision steht mit Kürzel und Bezeichnung bei den Festlegungen (Q04: neu QII/4a)', () => {
    const neu = flaeche(-100, -100, 100, 100, { typ_gde_abkuerzung: 'QII/4a', typ_gde_bezeichnung: 'Quartiererhaltungszone II: max. 4 Vollgeschosse', rechtsstatus: 'laufendeAenderung.oeffentliche_Auflage', dokument: 'https://oerebdocs.zh.ch/documents?docid=94' });
    expect(lageBauen(roh({ grundnutzungProjektiert: [neu] }))!.festlegungen).toEqual([
      { text: 'Neue Zone QII/4a: Quartiererhaltungszone II: max. 4 Vollgeschosse', anteil: 1, rechtsstatus: 'laufendeAenderung.oeffentliche_Auflage', dokument: 'https://oerebdocs.zh.ch/documents?docid=94' },
    ]);
  });

  it('Gelände: die verlangten Punkte mit COMB; passt die Antwort nicht, gibt es keines', () => {
    const punkte: Punkt[] = [[E, N], [E + 30, N]];
    const antwort = [{ alts: { COMB: 476.9, DTM2: 476.9, DTM25: 476.9 }, dist: 0, easting: E + 0.002, northing: N }, { alts: { COMB: 475.1 }, dist: 30, easting: E + 30, northing: N }];
    expect(gelaendeAus(antwort, punkte)).toEqual([{ punkt: [E, N], hoehe: 476.9 }, { punkt: [E + 30, N], hoehe: 475.1 }]);
    expect(gelaendeAus(antwort.slice(0, 1), punkte)).toBeNull();
    expect(gelaendeAus([antwort[1], antwort[0]], punkte)).toBeNull();
    expect(gelaendeAus({ error: { code: 400 } }, punkte)).toBeNull();
  });

  it('Schwerpunkt im Landesnetz: auf den Millimeter, nicht einen halben Meter daneben', () => {
    expect(mitte(parzelleAus(HAUPT)!.umriss)).toEqual([E + 15, N + 10]);
  });
});

describe('lageBauen', () => {
  it('setzt die Lage zusammen: Nachbarn ohne die Hauptparzelle, nach Nummer', () => {
    const lage = lageBauen(roh({
      boden: [flaeche(5, 5, 15, 15, { artchid: 0, artzhid: 1, artzh: 'Gebäude Wohnen', gwr_egid: 21387 }), flaeche(-50, -8, 80, 0, { artchid: 1, artzhid: 8, artzh: 'Strasse, Weg' })],
      einzelobjekte: [flaeche(40, 30, 60, 50, { art: 'unterirdisches Gebäude', artchid: 1, gueltigkeit: 'gueltig' }), flaeche(0, 0, 5, 0.3, { art: 'Mauer', artchid: 0, gueltigkeit: 'gueltig' })],
      baulinien: [linie([[80, 7], [-50, 7]], BAULINIE)],
      waldabstand: [linie([[0, 50], [30, 50]], { typ_txt: 'Waldabstandslinie', rechtsstatus: 'inKraft', wirksamkeit: 'links' })],
      gewaesserraum: [
        flaeche(28, -20, 40, 40, { rechtsstatus: 'inKraft', gewaessername: 'Dattenbach', gewaesserraumfestlegung_code: 0, gewaesserraumfestlegung_txt: 'Gewässerraum' }),
        flaeche(0, 15, 30, 40, { rechtsstatus: 'inKraft', gewaessername: 'Dorfbach', gewaesserraumfestlegung_code: 1, gewaesserraumfestlegung_txt: 'Verzicht Gewässerraum' }),
      ],
      ueberlagernd: [flaeche(-100, -100, 100, 100, { typ_gde_bezeichnung: 'Arealüberbauung zulässig', rechtsstatus: 'inKraft' })],
      gelaende: [{ punkt: [E, N], hoehe: 476.9 }],
    }))!;
    expect(lage.stand).toBe('2026-12-18');
    expect(lage.umkreis).toBe(40);
    expect(lage.parzelle.nummer).toBe('2055');
    expect(lage.nachbarn.map(n => n.nummer)).toEqual(['2056', '4256']);
    expect(lage.boden.map(b => b.art)).toEqual(['gebaeude', 'strasse']);
    expect(lage.unterirdisch).toHaveLength(1);
    expect(lage.baulinien).toHaveLength(1);
    expect(lage.abstandslinien.map(a => a.art)).toEqual(['waldabstand']);
    expect(lage.sperrflaechen.map(s => s.text)).toEqual(['Gewässerraum Dattenbach']);
    // Der Verzicht sperrt nichts, steht aber da, mit seinem Anteil an der Parzelle (30 × 5 von 600 m²).
    expect(lage.festlegungen).toEqual([
      { text: 'Arealüberbauung zulässig', anteil: 1, rechtsstatus: 'inKraft', dokument: null },
      { text: 'Verzicht Gewässerraum: Dorfbach', anteil: 0.25, rechtsstatus: 'inKraft', dokument: null },
    ]);
    expect(lage.gelaende).toEqual([{ punkt: [E, N], hoehe: 476.9 }]);
    expect(lage.luecken).toEqual([]);
  });

  it('was ausgefallen ist, steht als Satz da; was es dort nicht gibt, ist keine Lücke', () => {
    const lage = lageBauen(roh({ baulinien: null, gelaende: null, boden: null }))!;
    expect(lage.luecken).toEqual([
      'Die Bodenbedeckung des Kantons (Gebäude, Strassen, Gewässer, Wald) liess sich nicht laden: sie ist nicht eingerechnet.',
      'Baulinien des Kantons liessen sich nicht laden: sie sind nicht eingerechnet.',
      'Die Geländehöhen des Bundes liessen sich nicht laden: das Gelände fehlt.',
    ]);
    expect(lage.baulinien).toEqual([]);
    expect(lage.gelaende).toEqual([]);
    const alles = lageBauen(roh({ liegenschaften: null, boden: null, einzelobjekte: null, baulinien: null, baulinienProjektiert: null, waldgrenzen: null, waldabstand: null, gewaesserabstand: null, gewaesserraum: null, ueberlagernd: null, ueberlagerndProjektiert: null, quartierplaene: null, grundnutzungProjektiert: null, gelaende: null }))!;
    expect(alles.luecken).toHaveLength(14);
    for (const satz of alles.luecken) expect(satz).toMatch(/^[A-ZÄÖÜ].* liess(en)? sich nicht laden: .+\.$/);
    expect(alles.luecken.join(' ')).not.toMatch(/ß/);
  });

  it('eine Baulinie ohne Wirkseite und eine fehlende amtliche Fläche werden gesagt, nicht verschwiegen', () => {
    const lage = lageBauen(roh({
      parzelle: flaeche(0, 0, 30, 20, { nummer: '9', egris_egrid: 'CH000000000009', flaechenmass: 0, bfsnr: 62 }),
      baulinien: [linie([[80, 7], [-50, 7]], { ...BAULINIE, wirksamkeit: '', wirksamkeit_code: undefined })],
    }))!;
    expect(lage.parzelle.flaeche).toBe(600);
    expect(lage.baulinien).toEqual([]);
    expect(lage.luecken).toEqual([
      'Die amtliche Fläche der Parzelle fehlt beim Kanton: es steht die Fläche aus dem Umriss.',
      'Eine Baulinie trägt beim Kanton keine Wirkseite: sie ist nicht eingerechnet.',
    ]);
  });

  it('ohne Umriss keine Lage', () => {
    expect(lageBauen(roh({ parzelle: { properties: HAUPT.properties, geometry: null } }))).toBeNull();
  });
});

describe('messen und kürzen', () => {
  const F = (x0: number, y0: number, x1: number, y1: number): Flaeche => [[[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]];

  it('Grenzlänge: gemeinsame Strecke, auch wo die Punkte nicht dieselben sind; eine Ecke ist keine Grenze', () => {
    expect(grenzlaenge(F(0, 0, 30, 20), F(30, 5, 50, 40))).toBeCloseTo(15, 9);
    expect(grenzlaenge(F(0, 0, 30, 20), F(-50, -8, 80, 0))).toBeCloseTo(30, 9);
    expect(grenzlaenge(F(0, 0, 30, 20), F(30, 20, 50, 40))).toBe(0);
    expect(grenzlaenge(F(0, 0, 30, 20), F(30.5, 0, 50, 20))).toBe(0);
    // Ein Zentimeter Rundung zwischen zwei Lieferungen bleibt eine Grenze.
    expect(grenzlaenge(F(0, 0, 30, 20), F(30.01, 0, 50, 20))).toBeCloseTo(20, 9);
  });

  it('Linie im Rahmen: nur die Stücke darin, in derselben Laufrichtung', () => {
    const r: [number, number, number, number] = [0, 0, 10, 10];
    expect(linieImRahmen([[-5, 5], [15, 5]], r)).toEqual([[[0, 5], [10, 5]]]);
    expect(linieImRahmen([[15, 5], [-5, 5]], r)).toEqual([[[10, 5], [0, 5]]]);
    expect(linieImRahmen([[2, 2], [8, 2], [8, 8]], r)).toEqual([[[2, 2], [8, 2], [8, 8]]]);
    // Hinaus und wieder herein: zwei Stücke.
    expect(linieImRahmen([[5, 5], [5, 15], [8, 15], [8, 5]], r)).toEqual([[[5, 5], [5, 10]], [[8, 10], [8, 5]]]);
    expect(linieImRahmen([[20, 0], [20, 10]], r)).toEqual([]);
  });

  it('Ausdünnen: Punkte auf der Geraden fallen weg, Ecken und Enden bleiben', () => {
    expect(linieDuenner([[0, 0], [1, 0.001], [2, 0], [3, 0.002], [4, 0], [4, 5]], 0.005)).toEqual([[0, 0], [4, 0], [4, 5]]);
    expect(linieDuenner([[0, 0], [1, 0.02], [2, 0]], 0.005)).toEqual([[0, 0], [1, 0.02], [2, 0]]);
  });

  it('gekürzt: Hauptparzelle und Gelände unverändert, Grünflächen weg, Strasse und Linie am Rahmen abgeschnitten, Haus ganz', () => {
    const lage = lageBauen(roh({
      boden: [
        flaeche(35, 5, 45, 15, { artchid: 0, artzhid: 1, artzh: 'Gebäude Wohnen', gwr_egid: 21388 }),
        flaeche(-500, -8, 800, 0, { artchid: 1, artzhid: 8, artzh: 'Strasse, Weg' }),
        flaeche(0, 0, 30, 20, { artchid: 11, artzhid: 24, artzh: 'Hausumschwung humusiert' }),
        flaeche(0, 0, 3, 5, { artchid: 7, artzhid: 18, artzh: 'Hausumschwung befestigt' }),
      ],
      liegenschaften: [NEBENAN, flaeche(-500, -8, 800, 0, { nummer: '4256', egris_egrid: 'CH000000004256', flaechenmass: 10400, bfsnr: 62 })],
      baulinien: [linie([[800, 7.0004], [400, 7.001], [-500, 7]], BAULINIE)],
      gelaende: [{ punkt: [E + 0.123, N + 0.456], hoehe: 476.9 }],
    }))!;
    const kurz = lageKuerzen(lage);
    expect(kurz.parzelle).toEqual(lage.parzelle);
    expect(kurz.gelaende).toEqual(lage.gelaende);
    expect(kurz.boden.map(b => b.text)).toEqual(['Gebäude Wohnen', 'Strasse, Weg']);
    expect(flaecheMass(kurz.boden[0].umriss)).toBeCloseTo(100, 6);
    const r = lageRahmen(lage);
    expect(r).toEqual([E - 40, N - 40, E + 70, N + 60]);
    expect(rahmen(kurz.boden[1].umriss)).toEqual([E - 40, N - 8, E + 70, N]);
    const strasse = kurz.nachbarn.find(n => n.nummer === '4256')!;
    expect(strasse.flaeche).toBe(10400);
    expect(flaecheMass(strasse.umriss)).toBeCloseTo(110 * 8, 6);
    expect(kurz.nachbarn.find(n => n.nummer === '2056')!.umriss).toEqual(lage.nachbarn.find(n => n.nummer === '2056')!.umriss);
    expect(kurz.baulinien).toHaveLength(1);
    expect(kurz.baulinien[0].linie).toEqual([[E + 70, N + 7], [E - 40, N + 7]]);
    expect(kurz.baulinien[0].wirkseite).toBe('links');
    // Was die Studie misst, bleibt: Grenze zur Strasse und zum Nachbarn.
    expect(grenzlaenge(kurz.parzelle.umriss, strasse.umriss)).toBeCloseTo(30, 6);
    expect(kurz.luecken).toEqual(lage.luecken);
  });
});

// ------------------------------------------------------------- Prüffälle

interface Fall { lage: Lage; zone: Record<string, unknown>; adresse: string }
const ORDNER = join('src', 'lib', 'architekt', '__tests__', 'faelle');
const fall = (name: string): Fall => JSON.parse(readFileSync(join(ORDNER, `${name}.json`), 'utf8'));

const STRASSENARTEN = new Set(['strasse', 'weg', 'trottoir', 'verkehrsinsel']);

/**
 * Auf welcher Seite der Laufrichtung einer Linie die Strasse liegt: quer
 * zur Linie nach links und rechts, bis Strasse oder Trottoir kommt (30 m).
 * Gezählt werden die Proben je Seite.
 */
function strassenseite(l: Punkt[], lage: Lage): { links: number; rechts: number } {
  const strassen = lage.boden.filter(b => STRASSENARTEN.has(b.art)).map(b => ({ f: b.umriss, r: rahmen(b.umriss) }));
  const aufStrasse = (p: Punkt) => strassen.some(s => p[0] >= s.r[0] && p[0] <= s.r[2] && p[1] >= s.r[1] && p[1] <= s.r[3] && enthaelt(s.f, p));
  const z = { links: 0, rechts: 0 };
  for (let i = 0; i + 1 < l.length; i++) {
    const [x0, y0] = l[i], [x1, y1] = l[i + 1], lang = Math.hypot(x1 - x0, y1 - y0);
    if (lang < 0.5) continue;
    const teile = Math.max(1, Math.round(lang / 4));
    for (let k = 0; k < teile; k++) {
      const t = (k + 0.5) / teile, mx = x0 + t * (x1 - x0), my = y0 + t * (y1 - y0);
      // Links der Laufrichtung: die Richtung um einen Viertelkreis gegen den Uhrzeigersinn gedreht.
      const nx = -(y1 - y0) / lang, ny = (x1 - x0) / lang;
      const weg = (s: number) => { for (let a = 0.5; a <= 30; a += 0.5) if (aufStrasse([mx + s * nx * a, my + s * ny * a])) return a; return Infinity; };
      const li = weg(1), re = weg(-1);
      if (li < re) z.links++; else if (re < li) z.rechts++;
    }
  }
  return z;
}

const FAELLE = [
  { name: 'kloten-dietlikerstrasse-50', adresse: 'Dietlikerstrasse 50, 8302 Kloten', nummer: '2055', egrid: 'CH357008770511', amtlich: 834, nachbarn: 19, angrenzend: ['2054', '2056', '2057', '4256'], zone: 'W4', baulinie: { m: 29.39, seite: 'links', wer: 'kommunal', datum: '1955-01-31' }, hoehen: [471.8, 476.9], gebaeude: [115.0, 163.2], egid: 21387, unterirdisch: 2 },
  { name: 'kloten-dietlikerstrasse-52', adresse: 'Dietlikerstrasse 52, 8302 Kloten', nummer: '2056', egrid: 'CH367708057086', amtlich: 739, nachbarn: 20, angrenzend: ['2055', '2057', '2058', '2060', '2061', '4256'], zone: 'W4', baulinie: { m: 20.38, seite: 'links', wer: 'kommunal', datum: '1955-01-31' }, hoehen: [474.2, 477.2], gebaeude: [163.7], egid: 21388, unterirdisch: 2 },
  { name: 'kloten-neubrunnenstrasse-15', adresse: 'Neubrunnenstrasse 15, 8302 Kloten', nummer: '1766', egrid: 'CH707705790812', amtlich: 1888, nachbarn: 18, angrenzend: ['1764', '1765', '1767', '2797', '5653'], zone: 'W4', baulinie: { m: 73.99, seite: 'links', wer: 'kommunal', datum: '1950-01-09' }, hoehen: [453.6, 458.8], gebaeude: [26.2, 38.9, 39.9, 168.0, 201.8], egid: 21175, unterirdisch: 1 },
  { name: 'buelach-alte-winterthurerstrasse-5', adresse: 'Alte Winterthurerstrasse 5, 8180 Bülach', nummer: '374', egrid: 'CH819998497739', amtlich: 538, nachbarn: 16, angrenzend: ['375', '2703', '7519', '8476'], zone: 'WG 3.0A', baulinie: { m: 22.24, seite: 'links', wer: 'kommunal', datum: '1910-10-04' }, hoehen: [416.0, 417.0], gebaeude: [11.1, 160.7], egid: 15344, unterirdisch: 4 },
  { name: 'maur-kehlhofstrasse-22', adresse: 'Kehlhofstrasse 22, 8124 Maur', nummer: '5949', egrid: 'CH333077158559', amtlich: 1127, nachbarn: 27, angrenzend: ['37', '39', '8166', '8614', '8615'], zone: 'WG2/45', baulinie: { m: 0, seite: 'rechts', wer: 'kantonal', datum: '2012-10-31' }, hoehen: [451.7, 454.0], gebaeude: [401.2], egid: 97826, unterirdisch: 1 },
] as const;

describe.each(FAELLE)('Prüffall $adresse', f => {
  const { lage, zone, adresse } = fall(f.name);
  const umriss = lage.parzelle.umriss;

  it('Parzelle: Nummer, EGRID, amtliche Fläche; die Fläche aus dem Umriss ist auf 1 m² dieselbe', () => {
    expect(adresse).toBe(f.adresse);
    expect(lage.parzelle).toMatchObject({ nummer: f.nummer, egrid: f.egrid, flaeche: f.amtlich });
    expect(Math.round(flaecheMass(umriss))).toBe(f.amtlich);
    expect(lage.umkreis).toBe(40);
    expect(lage.stand).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(lage.luecken).toEqual([]);
  });

  it('Nachbarn: alle im Umkreis, angrenzend sind die aus dem Bericht', () => {
    expect(lage.nachbarn).toHaveLength(f.nachbarn);
    expect(lage.nachbarn.some(n => n.egrid === f.egrid)).toBe(false);
    const angrenzend = lage.nachbarn.filter(n => grenzlaenge(umriss, n.umriss) > 0.5).map(n => n.nummer);
    expect(angrenzend).toEqual([...f.angrenzend]);
    // Was nicht angrenzt, berührt auch nicht: dazwischen gibt es nichts.
    expect(lage.nachbarn.filter(n => { const g = grenzlaenge(umriss, n.umriss); return g > 0 && g <= 0.5; })).toEqual([]);
  });

  it('Baulinien: vorhanden, jede mit Wirkseite; die an der Parzelle wie im Bericht', () => {
    expect(lage.baulinien.length).toBeGreaterThan(0);
    for (const b of lage.baulinien) {
      expect(['links', 'rechts']).toContain(b.wirkseite);
      expect(b.linie.length).toBeGreaterThanOrEqual(2);
      expect(b.verkehr).toBe(true);
      expect(b.typ).toBe('Baulinie.Verkehr');
      expect(b.dokument).toMatch(/^https:\/\/oerebdocs\.zh\.ch\//);
    }
    // Die Linie, die der Parzelle am nächsten kommt: auf ihr (Kloten, Bülach) oder an ihrem Rand (Maur).
    const lang = lage.baulinien.map(b => laengeInFlaeche(b.linie, umriss));
    const i = f.baulinie.m > 0 ? lang.indexOf(Math.max(...lang)) : lage.baulinien.findIndex(b => b.zustaendigkeit === 'kantonal' && b.wirkseite === 'rechts');
    expect(lage.baulinien[i]).toMatchObject({ wirkseite: f.baulinie.seite, zustaendigkeit: f.baulinie.wer, datum: f.baulinie.datum });
    expect(Math.abs(lang[i] - f.baulinie.m)).toBeLessThan(0.1);
  });

  it('Wirkseite: die Strasse liegt auf der genannten Seite der Laufrichtung, bei keiner Linie auf der anderen', () => {
    let gemessen = 0;
    const lang = lage.baulinien.map(b => laengeInFlaeche(b.linie, umriss));
    lage.baulinien.forEach((b, i) => {
      const z = strassenseite(b.linie, lage);
      if (z.links + z.rechts === 0) return;
      gemessen++;
      expect([i, z.links > z.rechts ? 'links' : 'rechts']).toEqual([i, b.wirkseite]);
      // Die Linie auf der Parzelle ist eindeutig: keine einzige Probe sieht die Strasse auf der anderen Seite.
      if (lang[i] > 1) expect([i, Math.min(z.links, z.rechts)]).toEqual([i, 0]);
    });
    expect(gemessen).toBeGreaterThanOrEqual(3);
  });

  it('Boden: die Gebäude der Parzelle mit EGID, Strasse davor; Grünflächen sind nicht abgelegt', () => {
    const haeuser = lage.boden.filter(b => b.art === 'gebaeude');
    const darauf = haeuser.map(b => flaecheMass(gemeinsam(umriss, b.umriss))).filter(m => m > 0.5).sort((a, b) => a - b);
    expect(darauf).toHaveLength(f.gebaeude.length);
    // Grundflächen aus dem Bericht; die abgelegten Häuser stehen auf Zentimeter.
    darauf.forEach((m, i) => expect(Math.abs(m - f.gebaeude[i])).toBeLessThan(0.15));
    expect(haeuser.some(b => b.egid === f.egid)).toBe(true);
    expect(lage.boden.some(b => b.art === 'strasse')).toBe(true);
    expect(lage.boden.some(b => b.art === 'trottoir')).toBe(true);
    expect(lage.boden.filter(b => b.art === 'gruen' || b.art === 'befestigt' || b.art === 'anderes')).toEqual([]);
    expect(lage.unterirdisch).toHaveLength(f.unterirdisch);
  });

  it('Gelände: an jeder Ecke und zuletzt am Schwerpunkt', () => {
    const ecken = umriss.flatMap(v => v[0]);
    expect(lage.gelaende).toHaveLength(ecken.length + 1);
    expect(lage.gelaende.slice(0, -1).map(h => h.punkt)).toEqual(ecken);
    expect(lage.gelaende[ecken.length].punkt).toEqual(mitte(umriss));
    const h = lage.gelaende.slice(0, -1).map(x => x.hoehe);
    expect([Math.min(...h), Math.max(...h)]).toEqual([...f.hoehen]);
  });

  it('Zone am Schwerpunkt: alle 75 Felder des Kantons, in Kraft', () => {
    expect(Object.keys(zone)).toHaveLength(75);
    expect(zone).toMatchObject({ typ_gde_abkuerzung: f.zone, rechtsstatus: 'inKraft' });
  });

  it('die Datei bleibt schlank und alles liegt im Rahmen', () => {
    expect(statSync(join(ORDNER, `${f.name}.json`)).size).toBeLessThan(60_000);
    const [x0, y0, x1, y1] = lageRahmen(lage);
    const drin = (p: Punkt) => p[0] >= x0 - 0.01 && p[0] <= x1 + 0.01 && p[1] >= y0 - 0.01 && p[1] <= y1 + 0.01;
    for (const b of lage.baulinien) expect(b.linie.every(drin)).toBe(true);
    for (const b of lage.boden.filter(q => q.art !== 'gebaeude')) expect(b.umriss.every(v => v[0].every(drin))).toBe(true);
  });
});

describe('Prüffälle im Einzelnen', () => {
  it('Maur: ein Gewässerraum, rund 5.3 m² davon auf der Parzelle; der Gestaltungsplan in Auflage steht da', () => {
    const { lage } = fall('maur-kehlhofstrasse-22');
    expect(lage.sperrflaechen).toHaveLength(1);
    expect(lage.sperrflaechen[0]).toMatchObject({ art: 'gewaesserraum', text: 'Gewässerraum Dattenbach' });
    expect(lage.sperrflaechen[0].dokument).toMatch(/docid=16729/);
    const darauf = flaecheMass(gemeinsam(lage.parzelle.umriss, lage.sperrflaechen[0].umriss));
    expect(darauf).toBeGreaterThan(5.1);
    expect(darauf).toBeLessThan(5.5);
    expect(lage.boden.some(b => b.art === 'gewaesser' && b.text === 'Fliessgewässer')).toBe(true);
    expect(lage.festlegungen.map(x => [x.text, x.anteil, x.rechtsstatus])).toEqual([
      ['Arealüberbauung zulässig', 1, 'inKraft'],
      ['Kommunaler Gestaltungsplan: öffentlicher GP Kehlhof', 1, 'laufendeAenderung.oeffentliche_Auflage'],
    ]);
  });

  it('Kloten: Quartierplan, Parkplatzbedarfsgebiet und Arealüberbauung auf der ganzen Parzelle; kein Gewässerraum', () => {
    const d50 = fall('kloten-dietlikerstrasse-50').lage, d52 = fall('kloten-dietlikerstrasse-52').lage, n15 = fall('kloten-neubrunnenstrasse-15').lage;
    for (const l of [d50, d52]) expect(l.festlegungen.map(x => [x.text, x.anteil, x.rechtsstatus])).toEqual([
      ['Parkplatzbedarfsgebiet II', 1, 'inKraft'], ['Arealüberbauung zulässig', 1, 'inKraft'], ['Quartierplan: QP Im Spitz', 1, 'inKraft'],
    ]);
    expect(n15.festlegungen.map(x => x.text)).toEqual(['Parkplatzbedarfsgebiet I', 'Arealüberbauung zulässig']);
    for (const l of [d50, d52, n15]) { expect(l.sperrflaechen).toEqual([]); expect(l.abstandslinien).toEqual([]); }
    // Die beiden Häuser an der Dietlikerstrasse sind Nachbarn mit 35.8 m gemeinsamer Grenze, von beiden Seiten gemessen.
    const von50 = grenzlaenge(d50.parzelle.umriss, d50.nachbarn.find(n => n.nummer === '2056')!.umriss);
    const von52 = grenzlaenge(d52.parzelle.umriss, d52.nachbarn.find(n => n.nummer === '2055')!.umriss);
    expect(von50).toBeCloseTo(35.75, 1);
    expect(von52).toBeCloseTo(35.75, 1);
    // Der Nachbar liegt ganz im Rahmen und ist darum nicht abgeschnitten: sein Umriss ergibt seine amtliche Fläche.
    expect(Math.round(flaecheMass(d50.nachbarn.find(n => n.nummer === '2056')!.umriss))).toBe(739);
    expect(n15.boden.some(b => b.art === 'bahn')).toBe(true);
    expect(n15.boden.some(b => b.art === 'wald' && b.text === 'Bestockte Fläche')).toBe(true);
  });

  it('Bülach: nur «Arealüberbauung zulässig» liegt auf der Parzelle, die Quartierpläne im Umkreis nicht; eine kantonale Baulinie in der Nähe', () => {
    const { lage } = fall('buelach-alte-winterthurerstrasse-5');
    expect(lage.festlegungen.map(x => x.text)).toEqual(['Arealüberbauung zulässig']);
    expect(lage.baulinien.some(b => b.zustaendigkeit === 'kantonal')).toBe(true);
  });

  it('in keiner Datei steht ein Feld oder ein Wort für Eigentümer', () => {
    const dateien = readdirSync(ORDNER).filter(n => n.endsWith('.json'));
    expect(dateien.sort()).toEqual([...new Set(['stadt-daecher', ...Object.values(FAELLE_ABNAHME), ...Object.values(FAELLE_ECKE), ...Object.values(FAELLE_DATEIEN), ...Object.values(FAELLE_AUSSER_ZH), ...Object.values(FAELLE_OHNE_ZIFFER), ...Object.values(FAELLE_STRASSE), ...Object.values(FAELLE_GEGENPRUEFT), ...Object.values(FAELLE_RECHNUNG)])].map(f => `${f}.json`).sort());
    const schluessel = new Set<string>();
    const sammeln = (v: unknown): void => {
      if (Array.isArray(v)) v.forEach(sammeln);
      else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { schluessel.add(k); sammeln(x); }
    };
    for (const d of dateien) {
      const text = readFileSync(join(ORDNER, d), 'utf8');
      sammeln(JSON.parse(text));
      expect([d, /eigent[uü]m|owner|besitzer|bewirtschafter|gebaeudename|vorname|nachname/i.test(text)]).toEqual([d, false]);
    }
    // Der einzige Schlüssel mit «name» ist der Name der Gemeinde in der Zone.
    expect([...schluessel].filter(k => /name|eigent|owner|besitz|bewirt/i.test(k))).toEqual(['typ_gemeindename']);
  });
});

// ------------------------------------------------------------------ Holen

type Antwort = { status?: number; json?: unknown; html?: boolean; haengt?: boolean };
interface Ruf { adresse: string; klar: string; init?: RequestInit; signal?: AbortSignal }

/** Stellt die beiden Dienste nach: `wie` sagt je Abfrage, was zurückkommt. */
function dienst(wie: (klar: string, ruf: Ruf) => Antwort | undefined) {
  const rufe: Ruf[] = [];
  const fetchNach = vi.fn((adresse: string, init?: RequestInit) => {
    const klar = decodeURIComponent(adresse.replace(/\+/g, ' ')) + (typeof init?.body === 'string' ? ` ${init.body}` : '');
    const ruf: Ruf = { adresse, klar, init, signal: init?.signal ?? undefined };
    rufe.push(ruf);
    const a = wie(klar, ruf) ?? { json: { type: 'FeatureCollection', features: [] } };
    if (a.haengt) return new Promise((_, nein) => { init?.signal?.addEventListener('abort', () => nein(new DOMException('Abgebrochen.', 'AbortError'))); });
    const status = a.status ?? 200;
    return Promise.resolve({ ok: status >= 200 && status < 300, status, json: async () => { if (a.html) throw new SyntaxError('Unexpected token <'); return a.json; } });
  });
  vi.stubGlobal('fetch', fetchNach);
  return rufe;
}
const sammlung = (...features: Roh[]) => ({ json: { type: 'FeatureCollection', numberMatched: features.length, features } });
const hoehen = (klar: string): Antwort => {
  const geom = JSON.parse(/\{"type":"LineString".*\}/.exec(klar)![0]) as { coordinates: number[][] };
  return { json: geom.coordinates.map(([e, n], i) => ({ alts: { COMB: 470 + i, DTM2: 470 + i, DTM25: 470 + i }, dist: i, easting: e, northing: n })) };
};
/** Der Dienst, wie er für die Parzelle 2055 antwortet; `anders` überschreibt einzelne Ebenen. */
const ueblich = (anders: (klar: string, ruf: Ruf) => Antwort | undefined = () => undefined) => dienst((klar, ruf) => {
  const eigen = anders(klar, ruf);
  if (eigen) return eigen;
  if (klar.startsWith(LAGE_HOEHE)) return hoehen(klar);
  if (klar.startsWith(LAGE_REGISTER)) return { json: { results: [{ attributes: { egid: 21387, gkode: E + 40, gkodn: N + 10, gastw: 4 } }, { attributes: { egid: 9, gkode: E + 45, gkodn: N + 5, gastw: null } }] } };
  if (klar.includes('egris_egrid')) return sammlung(HAUPT);
  if (klar.includes(LAGE_EBENEN.liegenschaften)) return sammlung(HAUPT, NEBENAN, STRASSE);
  if (klar.includes(LAGE_EBENEN.baulinien)) return sammlung(linie([[80, 7], [-50, 7]], BAULINIE));
  if (klar.includes(LAGE_EBENEN.boden)) return sammlung(flaeche(-50, -8, 80, 0, { artchid: 1, artzhid: 8, artzh: 'Strasse, Weg' }));
  return undefined;
});
const ebeneIn = (klar: string): string | undefined => Object.values(LAGE_EBENEN).find(e => new RegExp(`${e}(?![a-z_])`).test(klar));

describe('lageLaden', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it('holt für die Studie dazu das Gelände als Raster um die Parzelle; bleibt es aus, gilt die Ebene der Ecken', async () => {
    const rufe = ueblich();
    const lage = (await lageLaden({ egrid: 'CH357008770511' }, { raster: true }))!;
    expect(rufe.filter(r => r.adresse.startsWith(LAGE_HOEHE))).toHaveLength(2);
    // Parzelle 30 × 20 m, 40 m Rand: 55 m um die Mitte, auf 4 m gerundet 29 × 29 Punkte.
    expect(lage.gelaendeRaster).toMatchObject({ schritt: 4, nx: 29, ny: 29 });
    expect(lage.gelaende).toHaveLength(5);
    vi.unstubAllGlobals();
    ueblich((klar, ruf) => (klar.startsWith(LAGE_HOEHE) && ruf.init?.method === 'POST' ? { status: 413, json: {} } : undefined));
    const ohne = (await lageLaden({ egrid: 'CH357008770511' }, { raster: true }))!;
    expect(ohne.gelaendeRaster).toBeUndefined();
    expect(ohne.gelaende).toHaveLength(5);
  });
  it('holt zuerst die Parzelle über die EGRID, dann alles im Umkreis nebeneinander: jede Ebene einmal, dazu das Gelände', async () => {
    const rufe = ueblich();
    const lage = (await lageLaden({ egrid: 'CH357008770511' }))!;
    // 1 Parzelle, 13 Ebenen, Gelände und Register.
    expect(rufe).toHaveLength(16);
    expect(rufe[0].klar).toContain(`TYPENAMES=${LAGE_EBENEN.liegenschaften}`);
    expect(rufe[0].klar).toContain('<fes:ValueReference>egris_egrid</fes:ValueReference><fes:Literal>CH357008770511</fes:Literal>');
    const umkreis = rufe.slice(1).filter(r => r.adresse.startsWith(LAGE_WFS));
    expect(umkreis.map(r => ebeneIn(r.klar)).sort()).toEqual(Object.values(LAGE_EBENEN).sort());
    expect(Object.values(LAGE_EBENEN)).toEqual([
      'ms:ogd-0404_arv_basis_avzh_liegenschaften_f', 'ms:ogd-0401_arv_basis_avzh_bodenbedeckung_f', 'ms:ogd-0402_arv_basis_avzh_einzelobjekte_f',
      'ms:ogd-0158_arv_basis_abstandslinie_baulinie_l', 'ms:ogd-0158_arv_basis_abstandslinie_baulinie_proj_l', 'ms:ogd-0150_arv_basis_abstandslinie_waldgrenze_l', 'ms:ogd-0152_arv_basis_abstandslinie_wald_l',
      'ms:ogd-0153_arv_basis_abstandslinie_gewaesser_l', 'ms:ogd-0185_arv_basis_gewaesserraum_f', 'ms:ogd-0155_arv_basis_np_ul_flaeche_f',
      'ms:ogd-0155_arv_basis_np_ul_flaeche_proj_f', 'ms:ogd-0021_arv_basis_np_ul_qp_f', 'ms:ogd-0156_arv_basis_np_gn_zonenflaeche_proj_f',
    ]);
    for (const r of umkreis) {
      expect(r.klar).toContain('SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&OUTPUTFORMAT=geojson');
      expect(r.klar).toContain('<fes:DWithin><fes:ValueReference>geometry</fes:ValueReference><gml:Polygon srsName="urn:ogc:def:crs:EPSG::2056">');
      expect(r.klar).toContain('<fes:Distance uom="m">40</fes:Distance>');
      // Der Umriss der Parzelle, geschlossen.
      expect(r.klar).toContain('<gml:posList>2686700.000 1255500.000 2686730.000 1255500.000 2686730.000 1255520.000 2686700.000 1255520.000 2686700.000 1255500.000</gml:posList>');
      expect(r.init?.method).toBeUndefined();
      expect(r.signal).toBeInstanceOf(AbortSignal);
    }
    const hoehe = rufe.filter(r => r.adresse.startsWith(LAGE_HOEHE));
    expect(hoehe).toHaveLength(1);
    expect(hoehe[0].klar).toContain('sr=2056&only_requested_points=true');
    expect(hoehe[0].klar).toContain('"coordinates":[[2686700,1255500],[2686730,1255500],[2686730,1255520],[2686700,1255520],[2686715,1255510]]');

    expect(lage.parzelle).toMatchObject({ nummer: '2055', egrid: 'CH357008770511', flaeche: 600 });
    expect(lage.nachbarn.map(n => n.nummer)).toEqual(['2056', '4256']);
    expect(lage.baulinien).toHaveLength(1);
    expect(lage.boden.map(b => b.art)).toEqual(['strasse']);
    expect(lage.gelaende.map(h => h.hoehe)).toEqual([470, 471, 472, 473, 474]);
    expect(lage.gelaende[4].punkt).toEqual([E + 15, N + 10]);
    expect(lage.umkreis).toBe(40);
    expect(lage.stand).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(lage.luecken).toEqual([]);
    // Das Register im Rahmen um die Parzelle samt Umkreis, mit der Zahl der Geschosse.
    const reg = rufe.filter(r => r.adresse.startsWith(LAGE_REGISTER));
    expect(reg).toHaveLength(1);
    expect(reg[0].klar).toContain(`geometry=${E - 40},${N - 40},${E + 70},${N + 60}`);
    expect(reg[0].klar).toContain('layers=all:ch.bfs.gebaeude_wohnungs_register');
    expect(lage.register).toEqual([{ egid: 21387, punkt: [E + 40, N + 10], geschosse: 4 }, { egid: 9, punkt: [E + 45, N + 5], geschosse: null }]);
  });

  it('das Register: je EGID einmal, ohne Koordinate fällt ein Gebäude weg; fällt es aus, fehlt nur der Schatten', async () => {
    expect(registerAus([{ attributes: { egid: '5', gkode: 1, gkodn: 2, gastw: 3 } }, { attributes: { egid: '5', gkode: 9, gkodn: 9, gastw: 9 } }, { attributes: { egid: 6, gkode: null, gkodn: 2 } }, { attributes: { egid: 7, gkode: 1, gkodn: 2, gastw: 0 } }]))
      .toEqual([{ egid: 5, punkt: [1, 2], geschosse: 3 }, { egid: 7, punkt: [1, 2], geschosse: null }]);
    ueblich(klar => (klar.startsWith(LAGE_REGISTER) ? { status: 500 } : undefined));
    const lage = (await lageLaden({ egrid: 'CH357008770511' }))!;
    expect(lage.register).toBeUndefined();
    expect(lage.luecken).toEqual(['Das Gebäuderegister antwortete nicht: die Höhen der Nachbarhäuser fehlen, ihr Schatten ist nicht gerechnet.']);
  });

  it('fällt eine Nebenabfrage aus, kommt die Lage trotzdem, mit einem Satz je Lücke', async () => {
    ueblich(klar => {
      if (klar.includes(LAGE_EBENEN.baulinien)) return { status: 500 };
      // So meldet der Kanton einen Fehler im Filter: Status 200 und eine Seite in HTML.
      if (klar.includes(LAGE_EBENEN.gewaesserraum)) return { html: true };
      if (klar.includes(LAGE_EBENEN.quartierplaene)) return { json: { fehler: 'keine Objekte' } };
      if (klar.startsWith(LAGE_HOEHE)) return { status: 400, json: { error: { code: 400, message: 'Invalid LineString' } } };
      return undefined;
    });
    const lage = (await lageLaden({ egrid: 'CH357008770511' }))!;
    expect(lage.luecken).toEqual([
      'Baulinien des Kantons liessen sich nicht laden: sie sind nicht eingerechnet.',
      'Der Gewässerraum liess sich nicht laden: er ist nicht eingerechnet.',
      'Quartierpläne liessen sich nicht laden: sie sind nicht genannt.',
      'Die Geländehöhen des Bundes liessen sich nicht laden: das Gelände fehlt.',
    ]);
    expect(lage.baulinien).toEqual([]);
    expect(lage.gelaende).toEqual([]);
    expect(lage.nachbarn).toHaveLength(2);
    expect(lage.boden).toHaveLength(1);
  });

  it('jede Abfrage hat eine Frist: wer nicht antwortet, wird abgebrochen und ist eine Lücke, ohne zweiten Versuch', async () => {
    const rufe = ueblich(klar => (klar.includes(LAGE_EBENEN.boden) && klar.includes('DWithin') ? { haengt: true } : undefined));
    const t0 = Date.now();
    const lage = (await lageLaden({ egrid: 'CH357008770511' }, { fristMs: 40 }))!;
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(lage.luecken).toEqual(['Die Bodenbedeckung des Kantons (Gebäude, Strassen, Gewässer, Wald) liess sich nicht laden: sie ist nicht eingerechnet.']);
    const boden = rufe.filter(r => r.klar.includes(LAGE_EBENEN.boden));
    expect(boden).toHaveLength(1);
    expect(boden[0].signal?.aborted).toBe(true);
    // Die anderen sind fertig geworden und nicht abgebrochen.
    expect(rufe.filter(r => r.signal?.aborted)).toHaveLength(1);
    expect(rufe).toHaveLength(16);
  });

  it('fällt die Parzelle selbst aus, wirft die Funktion und fragt nicht weiter', async () => {
    for (const kaputt of [{ status: 503 }, { html: true }, { haengt: true }] as Antwort[]) {
      const rufe = ueblich(klar => (klar.includes('egris_egrid') ? kaputt : undefined));
      await expect(lageLaden({ egrid: 'CH357008770511' }, { fristMs: 40 })).rejects.toThrow('Die Parzelle liess sich beim Kanton Zürich nicht laden (Amtliche Vermessung).');
      expect(rufe).toHaveLength(1);
      vi.unstubAllGlobals();
    }
  });

  it('keine Parzelle gefunden: null, auch ausserhalb des Kantons und ohne Ziel', async () => {
    let rufe = dienst(() => undefined);
    expect(await lageLaden({ egrid: 'CH999999999999' })).toBeNull();
    expect(rufe).toHaveLength(1);
    vi.unstubAllGlobals();
    // Bern: der Dienst des Kantons Zürich hat dort keine Liegenschaft.
    rufe = dienst(() => undefined);
    expect(await lageLaden({ punkt: [2600000, 1200000] })).toBeNull();
    expect(rufe).toHaveLength(1);
    expect(rufe[0].klar).toContain(`TYPENAMES=${LAGE_EBENEN.liegenschaften}`);
    expect(rufe[0].klar).toContain('BBOX=2599999.5,1199999.5,2600000.5,1200000.5,urn:ogc:def:crs:EPSG::2056');
    vi.unstubAllGlobals();
    rufe = dienst(() => undefined);
    expect(await lageLaden({})).toBeNull();
    expect(await lageLaden({ egrid: null, punkt: [NaN, 0] })).toBeNull();
    expect(rufe).toHaveLength(0);
  });

  it('über den Punkt: es gilt die Liegenschaft, in der er liegt; findet die EGRID nichts, hilft der Punkt', async () => {
    let rufe = ueblich(klar => (klar.includes('BBOX=') ? sammlung(STRASSE, HAUPT) : undefined));
    expect((await lageLaden({ punkt: [E + 15, N + 0.25] }))!.parzelle.nummer).toBe('2055');
    expect(rufe[0].klar).toContain(`BBOX=${E + 14.5},${N - 0.25},${E + 15.5},${N + 0.75},urn:ogc:def:crs:EPSG::2056`);
    vi.unstubAllGlobals();
    rufe = ueblich(klar => (klar.includes('egris_egrid') ? sammlung() : klar.includes('BBOX=') ? sammlung(HAUPT) : undefined));
    expect((await lageLaden({ egrid: 'CH111111111111', punkt: [E + 15, N + 10] }))!.parzelle.nummer).toBe('2055');
    expect(rufe).toHaveLength(17);
  });

  it('eine EGRID, die keine ist, kommt nicht in den Filter', async () => {
    const rufe = dienst(() => undefined);
    expect(await lageLaden({ egrid: 'CH1</fes:Literal><x>' })).toBeNull();
    expect(rufe).toHaveLength(0);
  });

  it('der Umkreis lässt sich wählen', async () => {
    const rufe = ueblich();
    const lage = (await lageLaden({ egrid: 'CH357008770511' }, { umkreis: 25 }))!;
    expect(lage.umkreis).toBe(25);
    expect(rufe.filter(r => r.klar.includes('<fes:Distance uom="m">25</fes:Distance>'))).toHaveLength(13);
  });

  it('ein sehr langer Umriss geht als POST mit dem Filter als XML (ab 8151 Zeichen antwortet der Kanton auf GET mit 414)', async () => {
    const ring = Array.from({ length: 400 }, (_, i) => [E + 60 * Math.cos((2 * Math.PI * i) / 400), N + 60 * Math.sin((2 * Math.PI * i) / 400)]);
    const gross: Roh = { properties: { ...HAUPT.properties, flaechenmass: 11309 }, geometry: { type: 'Polygon', coordinates: [[...ring, ring[0]]] } };
    const rufe = ueblich(klar => (klar.includes('egris_egrid') ? sammlung(gross) : undefined));
    const lage = (await lageLaden({ egrid: 'CH357008770511' }))!;
    expect(lage.parzelle.umriss[0][0]).toHaveLength(400);
    const umkreis = rufe.slice(1).filter(r => r.adresse.startsWith(LAGE_WFS));
    expect(umkreis).toHaveLength(13);
    for (const r of umkreis) {
      expect(r.adresse).toBe(LAGE_WFS);
      expect(r.init?.method).toBe('POST');
      // text/plain: der Browser fragt dann nicht erst mit OPTIONS nach.
      expect(r.init?.headers).toEqual({ 'Content-Type': 'text/plain' });
      expect(String(r.init?.body)).toMatch(/^<\?xml version="1\.0" encoding="UTF-8"\?><wfs:GetFeature service="WFS" version="2\.0\.0" outputFormat="geojson" [^>]*><wfs:Query typeNames="ms:ogd-[0-9a-z_-]+"><fes:Filter .*<\/fes:Filter><\/wfs:Query><\/wfs:GetFeature>$/);
    }
    expect(umkreis.map(r => ebeneIn(String(r.init?.body))).sort()).toEqual(Object.values(LAGE_EBENEN).sort());
    // Auch der Höhendienst: 401 Punkte passen nicht in seine 4094 Zeichen.
    const hoehe = rufe.find(r => r.adresse.startsWith(LAGE_HOEHE))!;
    expect(hoehe.adresse).toBe(`${LAGE_HOEHE}?sr=2056&only_requested_points=true`);
    expect(hoehe.init).toMatchObject({ method: 'POST', headers: { 'Content-Type': 'application/json' } });
    expect(lage.gelaende).toHaveLength(401);
    expect(lage.luecken).toEqual([]);
  });

  it('die Adressen bleiben unter den gemessenen Grenzen: 91 Kanten gehen als GET, 400 Punkte nicht', () => {
    const kreis = (n: number): Flaeche => [[Array.from({ length: n }, (_, i) => [E + 60 * Math.cos((2 * Math.PI * i) / n), N + 60 * Math.sin((2 * Math.PI * i) / n)] as Punkt)]];
    const kurz = wfsAnfrage(LAGE_EBENEN.boden, { FILTER: umkreisFilter(kreis(91), 40) });
    expect(kurz.init).toBeUndefined();
    expect(kurz.adresse.length).toBeGreaterThan(2500);
    expect(kurz.adresse.length).toBeLessThan(6000);
    const lang = wfsAnfrage(LAGE_EBENEN.boden, { FILTER: umkreisFilter(kreis(400), 40) });
    expect(lang.init?.method).toBe('POST');
    // Was als GET geht, bleibt deutlich unter den 8127 Zeichen, die der Kanton noch annimmt.
    for (const n of [150, 200, 220, 240, 300]) {
      const a = wfsAnfrage(LAGE_EBENEN.liegenschaften, { FILTER: umkreisFilter(kreis(n), 40) });
      if (!a.init) expect(a.adresse.length).toBeLessThanOrEqual(6000);
      else expect(String(a.init.body).length).toBeGreaterThan(5500);
    }
  });

  it('eine Parzelle aus zwei Stücken sucht mit beiden', () => {
    const zwei: Flaeche = [[[[0, 0], [10, 0], [10, 10], [0, 10]]], [[[20, 0], [30, 0], [30, 10], [20, 10]]]];
    const f = umkreisFilter(zwei, 40);
    expect(f.match(/<gml:surfaceMember>/g)).toHaveLength(2);
    expect(f).toContain('<gml:MultiSurface srsName="urn:ogc:def:crs:EPSG::2056">');
    expect(f).toContain('<gml:posList>20.000 0.000 30.000 0.000 30.000 10.000 20.000 10.000 20.000 0.000</gml:posList>');
  });

  it('wer abbricht, bekommt keine Lage voller Lücken', async () => {
    const steuerung = new AbortController();
    const rufe = ueblich(klar => (klar.includes('DWithin') || klar.startsWith(LAGE_HOEHE) || klar.startsWith(LAGE_REGISTER) ? { haengt: true } : undefined));
    const laeuft = lageLaden({ egrid: 'CH357008770511' }, { signal: steuerung.signal, fristMs: 5000 });
    await vi.waitFor(() => expect(rufe).toHaveLength(16));
    steuerung.abort();
    await expect(laeuft).rejects.toMatchObject({ name: 'AbortError' });
    expect(rufe.every(r => r.signal?.aborted)).toBe(false);
    expect(rufe.slice(1).every(r => r.signal?.aborted)).toBe(true);
  });
});
