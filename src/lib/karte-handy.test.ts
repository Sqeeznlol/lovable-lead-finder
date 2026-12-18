import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Roter Faden, Paket 10: auf dem Handy rollt keine Leiste verdeckt zur
// Seite, Filter und Werkzeuge liegen in Blättern, Tippflächen ab 44 px,
// Schrift ab 12 px.
const lies = (p: string) => readFileSync(resolve(__dirname, '..', p), 'utf8');
const karte = lies('components/Karte.tsx');
const karte3d = lies('components/karte3d/Karte3D.tsx');
const handy = karte.slice(karte.lastIndexOf('@media (max-width:900px)'));

describe('Karte auf dem Handy', () => {
  it('Filter und Ebenen öffnen je ein Blatt', () => {
    expect(karte).toMatch(/setBlatt\('filter'\)/);
    expect(karte).toMatch(/setBlatt\('ebenen'\)/);
    expect(handy).toMatch(/\.gisk \.werkzeuge,\.gisk \.filterblock\{display:none!important\}/);
  });

  it('die aktiven Filter brechen um statt zu rollen', () => {
    const zeile = handy.match(/\.gisk \.aktiv-zeile\{[^}]*\}/)![0];
    expect(zeile).toContain('flex-wrap:wrap');
    expect(zeile).not.toContain('overflow-x');
  });

  it('Tippflächen in Blatt und Zeile mindestens 44 px', () => {
    for (const regel of [/\.gisk \.chips button\{height:(\d+)px/, /\.gisk \.chips\.klein button\{height:(\d+)px/,
      /\.gisk \.aktiv-zeile button\{[^}]*height:(\d+)px/, /\.gisk \.segment\.voll button\{flex:1;height:(\d+)px/]) {
      expect(Number(karte.match(regel)![1])).toBeGreaterThanOrEqual(44);
    }
  });

  it('keine Schrift unter 12 px in den Blättern', () => {
    expect(karte).not.toMatch(/blatt-titel\{[^}]*font-size:1[01]px/);
  });
});

describe('3D-Karte', () => {
  it('die Chips der Färbung brechen um', () => {
    const zeile = karte3d.match(/<div className="([^"]*)" data-testid="faerbung-chips">/)![1];
    expect(zeile).toContain('flex-wrap');
    expect(zeile).not.toContain('overflow-x-auto');
  });

  it('keine Schrift unter 12 px', () => {
    expect(karte3d).not.toMatch(/text-\[(10|11)px\]/);
  });
});
