import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { alarmText, empfaenger } from '../../../api/_lib/lead-alarm.js';

// Sofort-Meldung bei neuem Lead (17. Dezember 2026). In die SMS kommen nie
// Name, Nummer, E-Mail oder Adresse, auch wenn sie im Datensatz stünden.
describe('Sofort-Meldung bei neuem Lead', () => {
  it('nennt Webseite, Ort, Priorität und Quelle', () => {
    const t = alarmText({ art: 'potenzial', domain: 'hauschecker.ch', gemeinde: 'Zug', kanton: 'ZG', prioritaet: 'heiss', quelle: 'Google' });
    expect(t).toBe('Neuer Lead, heiss, hauschecker.ch, Zug ZG, über Google. Leads: https://bauraum-checks.vercel.app');
  });

  it('gibt keine Personendaten weiter', () => {
    const t = alarmText({ art: 'bewertung', name: 'TEST Muster', telefon: '+41 79 000 00 00', email: 'test@example.ch', adresse: 'Teststrasse 1', quelle: 'direkt' } as never);
    expect(t).not.toMatch(/TEST|Muster|\+41|@|Teststrasse/);
    expect(t.startsWith('Neuer Lead, bewertung')).toBe(true);
  });

  it('nimmt nur Nummern im internationalen Format', () => {
    expect(empfaenger('+41790000000, 079 000 00 00,+41780000000')).toEqual(['+41790000000', '+41780000000']);
    expect(empfaenger(undefined)).toEqual([]);
  });

  it('beide Formulare melden nach dem Speichern', () => {
    for (const datei of ['src/pages/Check.tsx', 'src/pages/Anfrage.tsx']) {
      const s = readFileSync(datei, 'utf8');
      expect(s.indexOf('leadMelden()'), datei).toBeGreaterThan(s.indexOf(".from('anfrage').insert"));
    }
  });

  it('die Funktion holt den Inhalt selbst, nie aus der Anfrage', () => {
    const s = readFileSync('api/lead-alarm.js', 'utf8');
    expect(s).toContain('lead_alarm_holen');
    expect(s).not.toMatch(/req\.body/);
  });
});
