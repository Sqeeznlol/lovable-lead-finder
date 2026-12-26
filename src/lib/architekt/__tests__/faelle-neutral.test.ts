/**
 * Kein Prüffall verrät, wessen Grundstück er ist (26. Dezember 2026): zufällig gezogene Parzellen lagen mit Parzellennummer, EGRID,
 * EGID, Kennungen des Kantons und Landeskoordinaten im Repository, und das Repository ist öffentlich. Wer einen neuen Fall ablegt,
 * nimmt die Nummern heraus und verschiebt die Lage als Ganzes; welche Parzelle es ist, gehört nie hierher.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ORDNER = join(__dirname, 'faelle');
/** Adressen des Auftraggebers und Fälle, die davor schon öffentlich waren: sie behalten ihre Nummern. Hier kommt nur dazu, was der Auftraggeber selbst nennt. */
const MIT_NUMMER = [
  'buelach-alte-winterthurerstrasse-5', 'horgen-rainweg-3', 'kloten-dietlikerstrasse-50', 'kloten-dietlikerstrasse-52', 'kloten-lindengartenstrasse-6',
  'kloten-neubrunnenstrasse-15', 'lachen-zuercherstrasse-16', 'maur-kehlhofstrasse-22', 'maur-taegernhuegel-7', 'staefa-bergstrasse-12',
  'staefa-stationsstrasse-32', 'uster-gschwaderstrasse-60', 'winterthur-strittackerstrasse-29', 'zuerich-schoeneggstrasse-18',
].map(n => `${n}.json`);
const dateien = (readdirSync(ORDNER, { recursive: true }) as string[]).map(n => n.replace(/\\/g, '/')).filter(n => /\.[a-z0-9]+$/i.test(n)).sort();
const text = (n: string) => readFileSync(join(ORDNER, n), 'utf8');
const ohneNummer = dateien.filter(n => !MIT_NUMMER.includes(n));

describe('Prüffälle ohne Kennungen', () => {
  it('jede Datei ohne Ausnahme ist frei von EGRID', () => {
    expect(ohneNummer.length).toBeGreaterThan(24);
    expect(ohneNummer.filter(n => /CH\s?\d{4}\s?\d{4}\s?\d{4}/.test(text(n)))).toEqual([]);
  });
  it('die Ausnahmeliste nennt nur Dateien, die es gibt', () => {
    expect(MIT_NUMMER.filter(n => !dateien.includes(n))).toEqual([]);
  });
  it('die Zufallsparzellen tragen auch keine EGID, keine Parzellennummer der Stadt und keine Kennung des Kantons', () => {
    const zufall = ohneNummer.filter(n => /^(zuerich|stadt)-/.test(n));
    expect(zufall.length).toBe(25);
    for (const n of zufall) {
      const t = text(n);
      expect([n, t.match(/\b(?:AA|AF|AL|AR|AU|EN|FL|HG|HI|HO|IQ|LE|OB|OE|RI|SE|SW|UN|WD|WI|WO|WP)\d{2,5}\b/g)]).toEqual([n, null]);
      expect([n, t.match(/"(?:objid|identifikator|crc|geodb_oid)"/g)]).toEqual([n, null]);
      expect([n, [...t.matchAll(/"egid":"?(\d+)/g)].map(x => +x[1]).filter(x => x > 200)]).toEqual([n, []]);
    }
  });
});
