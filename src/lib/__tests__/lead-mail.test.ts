import { describe, expect, it } from 'vitest';
import { anrufFolge, eml, mailAuswahl, mailText, pdfName, vorname, zuerst } from '@/lib/lead-mail';
import { vorbereitung } from '@/lib/lead-vorbereitung';

/** Erfundene Leads: ihr Name trägt kein TEST, weil Testdaten nie in dieses Mail gehören (letzter Fall). */
const HEUTE = new Date('2026-12-30T16:00:00Z');
const lead = (id: string, tag: string, mehr: Record<string, unknown> = {}) => ({
  id, name: `Muster ${id.toUpperCase()}`, email: 'a@example.com', telefon: '+41 79 000 00 00', adresse: 'Musterweg 1, 6417 Sattel', egrid: null,
  angaben: {} as Record<string, unknown>, erstellt_am: `${tag}T09:00:00Z`, bearbeitet: false, bemerkung: null as string | null, nachricht: null as string | null, ...mehr,
});
const paket = (l: ReturnType<typeof lead>) => ({ lead: l, ort: null, v: vorbereitung(l, null) });

describe('Mail für den Anruf', () => {
  it('wählt die neuen offenen Leads vor; ältere, notierte und Tests nicht', () => {
    const w = mailAuswahl([lead('alt', '2026-12-16'), lead('neu', '2026-12-29'), lead('notiz', '2026-12-28', { bemerkung: 'angerufen' }),
      lead('fertig', '2026-12-29', { bearbeitet: true }), lead('t', '2026-12-29', { name: 'TEST Muster' })], HEUTE);
    expect(w.map(x => [x.lead.id, x.neu])).toEqual([['neu', true], ['notiz', false], ['alt', false]]);
  });

  it('heiss zuerst, darin das Neueste', () => {
    expect(anrufFolge([lead('a', '2026-12-29'), lead('b', '2026-12-26', { angaben: { prioritaet: 'heiss' } }), lead('c', '2026-12-30')]).map(l => l.id)).toEqual(['b', 'c', 'a']);
  });

  it('nennt je Lead Nummer, Liegenschaft und Antworten, ohne Gesprächstipps', () => {
    const t = mailText([paket(lead('a', '2026-12-29', { angaben: { absicht: 'verkaufen', eigentuemer: 'erbengemeinschaft' }, nachricht: 'Bitte abends.' })),
      paket(lead('b', '2026-12-28', { adresse: null, telefon: null }))], 'David', 'https://www.wohntraums.life');
    for (const s of ['Hallo David', '2 neue Leads warten', '1. Muster A', 'Telefon: +41 79 000 00 00', 'Will: Verkaufen', '«Bitte abends.»', '2. Muster B', 'keine Nummer angegeben', 'Liegenschaft: nicht angegeben', 'https://www.wohntraums.life/leads?lead=a']) expect(t).toContain(s);
    expect(t).not.toMatch(/undefined|null|ß/);
    // Keine Gesprächstipps im Mail (31. Dezember).
    expect(t).not.toMatch(/klären|Um welche Liegenschaft geht es|Preisvorstellung/);
    expect(mailText([paket(lead('a', '2026-12-29'))], null, '')).toContain('Hallo\n\nEin neuer Lead wartet auf deinen Anruf. Im PDF steht alles dazu');
  });

  it('ein unsicherer Treffer der Adresse steht als Erstes da', () => {
    const l = lead('a', '2026-12-29');
    expect(zuerst({ ...paket(l), ort: { stand: 'unsicher', hinweis: 'Der Ort wurde nicht genannt.', kanton: null, anzahl: 1, stellen: [] } })).toContain('Der Ort wurde nicht genannt.');
    const b = paket(lead('b', '2026-12-29', { adresse: 'Dorfstrasse' }));
    expect(zuerst({ ...b, ort: { stand: 'nummer', kanton: null, anzahl: 0, stellen: [] } })).toContain('nur «Dorfstrasse»');
    // Antwortete der Bund nicht, gilt die Adresse nicht als ungenau.
    expect(zuerst(b)).not.toContain('Adresse');
  });

  it('der Vorname kommt von der Person oder aus der Adresse, nie aus «info»', () => {
    expect(vorname('x@example.com', [{ name: 'Anna Muster', email: 'X@example.com' }])).toBe('Anna');
    expect(vorname('david.muster@example.com')).toBe('David');
    expect(vorname('info@example.com')).toBeNull();
  });

  it('der Entwurf trägt Empfänger, Umlaute und jedes PDF Byte für Byte', () => {
    const daten = Uint8Array.from({ length: 5000 }, (_, i) => (i * 7) % 256);
    const m = eml('d@example.com\r\nBcc: fremd@example.com', '3 neue Leads für Zürich, Übersicht mit sehr langem Betreff für die Prüfung', 'Grüsse\nZürich', [{ name: '1 Müller.pdf', daten }]);
    const [kopf] = m.split('\r\n\r\n');
    expect(kopf).toContain('X-Unsent: 1');
    // Ein Umbruch in der Adresse macht keine zweite Kopfzeile.
    expect(kopf).not.toMatch(/^Bcc:/m);
    // eslint-disable-next-line no-control-regex
    expect(m).toMatch(/^[\x00-\x7f]*$/);
    for (const z of m.split('\r\n')) expect(z.length).toBeLessThanOrEqual(120);
    const aus = (s: string) => Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0));
    const teile = m.split('--=_Aurora_Leads').slice(1, 3).map(t => t.split('\r\n\r\n').slice(1).join(''));
    expect(new TextDecoder().decode(aus(teile[0]))).toBe('Grüsse\r\nZürich');
    expect([...aus(teile[1])]).toEqual([...daten]);
    expect(m).toContain("filename*=UTF-8''1%20M%C3%BCller.pdf");
  });

  it('der Dateiname verträgt Schrägstriche und bleibt kurz', () => {
    expect(pdfName([{ lead: { name: 'A/B' } }], HEUTE)).toBe('Anruf A B 2026-12-30.pdf');
    expect(pdfName([{ lead: { name: 'A' } }, { lead: { name: 'B' } }], HEUTE)).toBe('2 Leads zum Anrufen 2026-12-30.pdf');
  });
});
