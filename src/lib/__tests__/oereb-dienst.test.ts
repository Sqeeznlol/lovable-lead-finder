import { describe, expect, it, vi } from 'vitest';
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import { oerebAusDienst, oerebBasis } from '@/lib/oereb-dienst';
import { oerebRecht } from '@/lib/oereb';
import { bewerten, CALC_ANNAHMEN, type CalcEingabe } from '@/lib/calc';
import type { ZonenRegeln } from '@/lib/machbarkeit';

/**
 * Julian, 2. Dezember: «ÖREB kannst du direkt laden». Die Antworten hier sind
 * gekürzte Abzüge dessen, was die Kantone am 2. Dezember 2026 lieferten
 * (Grundstück 2056 in Kloten, 352 in Sempach, 1814 in Frauenfeld): amtliche
 * Angaben zum Grundstück, keine Eigentümer.
 */
const de = (t: string) => [{ Language: 'de', Text: t }];
const vorschrift = (titel: string, url: string, nummer?: string) => ({ Type: { Code: 'LegalProvision' }, Title: de(titel), TextAtWeb: de(url), ...(nummer ? { OfficialNumber: de(nummer) } : {}) });
const gesetz = (titel: string) => ({ Type: { Code: 'Law' }, Title: de(titel), TextAtWeb: de('https://oerebdocs.zh.ch/getDoc?docid=2283') });
const BZO = vorschrift('Bauordnung Stadt Kloten (Stand 02.02.2019)', 'https://oerebdocs.zh.ch/getDoc?docid=5484', '02.02.2019');
const ZH = { GetExtractByIdResponse: { Extract: {
  CreationDate: '2026-12-02T14:17:07',
  RealEstate: { Number: '2056', EGRID: 'CH367708057086', Canton: 'ZH', MunicipalityName: 'Kloten', LandRegistryArea: 739, RestrictionOnLandownership: [
    { Theme: { code: 'ch.Nutzungsplanung', SubCode: 'ch.ZH.NutzungsplanungGrundnutzung', Text: de('Nutzungsplanung (kantonal/kommunal): Grundnutzungen') }, LegendText: de('Wohnzone, 4-geschossig (W4)'), AreaShare: 739, PartInPercent: 100, Lawstatus: { Code: 'inForce' },
      LegalProvisions: [vorschrift('Genehmigung vom 4. Juni 2013', 'https://oerebdocs.zh.ch/getDoc?docid=2664', '75'), BZO, gesetz('Planungs- und Baugesetz (PBG)')] },
    { Theme: { code: 'ch.Nutzungsplanung', SubCode: 'ch.ZH.NutzungsplaninhalteUeberlagernd', Text: de('Nutzungsplanung (kantonal/kommunal): überlagernde Nutzungen') }, LegendText: de('Arealüberbauung zulässig'), AreaShare: 739, PartInPercent: 100, Lawstatus: { Code: 'inForce' }, LegalProvisions: [BZO] },
    { Theme: { code: 'ch.Nutzungsplanung', SubCode: 'ch.ZH.NutzungsplaninhalteUeberlagernd', Text: de('Nutzungsplanung (kantonal/kommunal): überlagernde Nutzungen') }, LegendText: de('Quartierplan'), AreaShare: 739, PartInPercent: 100, Lawstatus: { Code: 'inForce' },
      LegalProvisions: [vorschrift('Quartierplan Im Spitz', 'https://oerebdocs.zh.ch/getDoc?docid=13567', '1856')] },
    { Theme: { Code: 'ch.ZH.Baulinien', Text: de('Baulinien (kantonal/kommunal)') }, LegendText: de('Baulinie.Verkehr, kommunal'), LengthShare: 20, Lawstatus: { Code: 'inForce' }, LegalProvisions: [vorschrift('BLK Klotenerstrasse 1955', 'https://oerebdocs.zh.ch/getDoc?docid=4738')] },
    { Theme: { Code: 'ch.SicherheitszonenplanOeffentlichAufgelegt', Text: de('Sicherheitszonenplan (öffentlich aufgelegt)') }, LegendText: de('Öffentlich aufgelegter Sicherheitszonenperimeter'), AreaShare: 739, PartInPercent: 100, Lawstatus: { Code: 'changeWithPreEffect' }, LegalProvisions: [] },
    { Theme: { Code: 'ch.Laermempfindlichkeitsstufen', Text: de('Lärmempfindlichkeitsstufen (in Nutzungszonen)') }, LegendText: de('Empfindlichkeitsstufe II'), AreaShare: 739, PartInPercent: 100, Lawstatus: { Code: 'inForce' }, LegalProvisions: [BZO] },
  ] },
} } };
// Luzern: ohne Hülle, der Typ in LocalisedText, Flächen als Text und dazu der Umfang, Vorschriften ohne Adresse.
const LU = { Extract: { CreationDate: '2026-12-02T14:17:55.4261341+01:00', RealEstate: { Number: '352', EGRID: 'CH995097103572', MunicipalityName: 'Sempach', LandRegistryArea: 677, RestrictionOnLandownership: [
  { Theme: { Code: 'ch.Nutzungsplanung', Text: de('Nutzungsplanung (kantonal/kommunal)') }, LocalisedText: de('Wohnzone bis 11m'), AreaShare: '677', PartInPercent: 100.0, LengthShare: '105', Lawstatus: { Code: 'inForce' },
    LegalProvisions: [{ Type: { Code: 'LegalProvision' }, Title: de('Bau- und Zonenreglement') }] },
  { Theme: { Code: 'ch.Gefahrenzonen', Text: de('Gefahrenzonen') }, LocalisedText: de('Perimeter Gefahrenzonen'), AreaShare: '677', PartInPercent: 100.0, LengthShare: '105', Lawstatus: { Code: 'inForce' }, LegalProvisions: [] },
] } } };
// Thurgau und Bern: «extract» klein geschrieben.
const TG = { GetExtractByIdResponse: { extract: { CreationDate: '2026-12-02T14:18:02', RealEstate: { Number: '1814', EGRID: 'CH112904807710', MunicipalityName: 'Frauenfeld', LandRegistryArea: 2364, RestrictionOnLandownership: [
  { Theme: { Code: 'ch.Nutzungsplanung', SubCode: 'ch.TG.NutzungsplanungGrundnutzung', Text: de('Nutzungsplanung (kantonal/kommunal)') }, LegendText: de('Strasse im Baugebiet (StrBg)'), AreaShare: 2364, PartInPercent: 100, Lawstatus: { Code: 'inForce' },
    LegalProvisions: [vorschrift('Baureglement', 'https://oereblex.tg.ch/api/attachments/15891', 'DBU 65')] },
] } } } };

describe('ÖREB-Auszug direkt vom Kanton', () => {
  it('liest Zürich: Grundstück, Themen mit Anteil, Linien in Metern, Änderungen mit Vorwirkung', () => {
    const o = oerebAusDienst(ZH, 'https://maps.zh.ch/oereb/v2')!;
    expect(o).toMatchObject({ quelle: 'dienst', grundstueckNr: '2056', egrid: 'CH367708057086', gemeinde: 'Kloten', flaeche: 739, datum: '2026-12-02' });
    expect(o.pdf).toBe('https://maps.zh.ch/oereb/v2/extract/pdf/?EGRID=CH367708057086');
    expect(o.themen.map(t => `${t.thema} | ${t.stand} | ${t.eintraege.length}`)).toEqual([
      'Nutzungsplanung (kantonal/kommunal): Grundnutzungen | Rechtskräftig | 1', 'Nutzungsplanung (kantonal/kommunal): überlagernde Nutzungen | Rechtskräftig | 2',
      'Baulinien (kantonal/kommunal) | Rechtskräftig | 1', 'Sicherheitszonenplan (öffentlich aufgelegt) | Änderung mit Vorwirkung | 1', 'Lärmempfindlichkeitsstufen (in Nutzungszonen) | Rechtskräftig | 1',
    ]);
    expect(o.themen[0].eintraege[0]).toEqual({ typ: 'Wohnzone, 4-geschossig (W4)', kuerzel: 'W4', wert: 739, einheit: 'm²', anteil: 100 });
    expect(o.themen[2].eintraege[0]).toMatchObject({ wert: 20, einheit: 'm', anteil: null });
    // Die Rechtsvorschriften des Grundstücks, ohne die Gesetze dahinter.
    expect(o.themen[0].vorschriften!.map(v => v.titel)).toEqual(['Genehmigung vom 4. Juni 2013', 'Bauordnung Stadt Kloten (Stand 02.02.2019)']);
  });

  it('liest Luzern und Thurgau trotz anderer Hülle und anderer Feldnamen', () => {
    const lu = oerebAusDienst(LU, 'https://svc.geo.lu.ch/oereb')!;
    expect(lu).toMatchObject({ grundstueckNr: '352', gemeinde: 'Sempach', flaeche: 677 });
    // Die Fläche zählt, nicht der Umfang, den Luzern dazu nennt.
    expect(lu.themen[0].eintraege[0]).toEqual({ typ: 'Wohnzone bis 11m', kuerzel: null, wert: 677, einheit: 'm²', anteil: 100 });
    expect(lu.themen[0].vorschriften).toEqual([{ titel: 'Bau- und Zonenreglement', url: null, nummer: null }]);
    const tg = oerebAusDienst(TG)!;
    expect(tg.themen[0].eintraege[0].kuerzel).toBe('StrBg');
    expect(tg.pdf).toBeNull();
    expect(oerebAusDienst({ irgendwas: 1 })).toBeNull();
    expect(oerebAusDienst('<!DOCTYPE html>')).toBeNull();
  });

  it('wo der Dienst liegt, sagt der Bund: abgeleitet aus der Adresse des amtlichen PDF', () => {
    expect(oerebBasis({ oereb_extract_pdf: 'https://maps.zh.ch/oereb/v2/extract/pdf/?EGRID=CH950708770553' })).toBe('https://maps.zh.ch/oereb/v2');
    expect(oerebBasis({ oereb_extract_pdf: 'https://oereb.zg.ch/ors/extract/pdf/?EGRID=CH958706746591' })).toBe('https://oereb.zg.ch/ors');
    // Ohne Angabe und ohne https gibt es keinen Dienst.
    expect(oerebBasis({})).toBeNull();
    expect(oerebBasis({ oereb_extract_pdf: 'http://unsicher.example/extract/pdf/?EGRID=CH1' })).toBeNull();
  });

  it('was für die Bauordnung zählt: geltende Vorschriften, was sonst gilt, was im Gang ist', () => {
    const r = oerebRecht(oerebAusDienst(ZH))!;
    expect(r.vorschriften.map(v => v.titel)).toEqual(['Genehmigung vom 4. Juni 2013', 'Bauordnung Stadt Kloten (Stand 02.02.2019)', 'Quartierplan Im Spitz']);
    // Ohne die Zone selbst und ohne die Lärmstufe.
    expect(r.ausserdem).toEqual(['Arealüberbauung zulässig (100 %)', 'Quartierplan (100 %)', 'Baulinie.Verkehr, kommunal (20 m)']);
    expect(r.aenderungen).toEqual(['Änderung mit Vorwirkung: Öffentlich aufgelegter Sicherheitszonenperimeter']);
    // Luzern kennzeichnet die Grundnutzung nicht: der grösste Eintrag der Nutzungsplanung ist die Zone.
    expect(oerebRecht(oerebAusDienst(LU))!.ausserdem).toEqual(['Perimeter Gefahrenzonen (100 %)']);
    expect(oerebRecht(null)).toBeNull();
  });

  it('CALC sagt, ob die eingelesene Bauordnung die ist, die für das Grundstück gilt', () => {
    const w4: ZonenRegeln = { bezeichnung: 'Wohnzone, 4-geschossig', abkuerzung: 'W4', gemeinde: 'Kloten', az: 1, bmz: null, uez: null, vollgeschosse: 4, dachgeschosse: 1, untergeschosse: 1,
      hoehe: null, hoeheArt: null, wohnanteilMin: null, rechtsstatus: 'inKraft', dokument: null, quelle: 'kanton', bauzone: true };
    const e: CalcEingabe = { grundlage: { flaeche: 739, bebaubarM2: null, zone: w4, gebaeude: [], registerVollstaendig: true }, annahmen: CALC_ANNAHMEN, kanton: 'ZH', hand: {}, umfeld: { gemeinde: 'Kloten' }, jahr: 2026 };
    const recht = oerebRecht(oerebAusDienst(ZH))!;
    const gleich = bewerten({ ...e, recht });
    expect(gleich.bauordnung!.fassung).toBe('gleich');
    expect(gleich.bauordnung!.ausserdem).toContain('Quartierplan (100 %)');
    expect(gleich.risiken).toContain('ÖREB-Kataster, Änderung mit Vorwirkung: Öffentlich aufgelegter Sicherheitszonenperimeter. Was heute gilt, kann sich ändern.');
    // Revidiert die Gemeinde, nennt der Kataster ein anderes Dokument: dann steht es als Risiko da.
    const neu = { ...recht, vorschriften: [{ titel: 'Bauordnung Stadt Kloten (Stand 01.07.2027)', url: 'https://oerebdocs.zh.ch/getDoc?docid=99999', nummer: null }] };
    const anders = bewerten({ ...e, recht: neu });
    expect(anders.bauordnung!.fassung).toBe('anders');
    expect(anders.risiken).toContain('Laut ÖREB-Kataster gilt für dieses Grundstück «Bauordnung Stadt Kloten (Stand 01.07.2027)»; eingelesen ist die Fassung vom 2. Februar 2019: die Bauordnung neu einlesen.');
    // Ohne Auszug sagt CALC dazu nichts; in einer Gemeinde ohne eingelesene Bauordnung nennt es die geltenden Vorschriften.
    expect(bewerten(e).bauordnung!.fassung).toBeNull();
    const fremd = bewerten({ ...e, umfeld: { gemeinde: 'Opfikon' }, recht });
    expect(fremd.bauordnung).toMatchObject({ eingelesen: false, fassung: null });
    expect(fremd.bauordnung!.rechtskraft!.length).toBe(3);
  });
});
