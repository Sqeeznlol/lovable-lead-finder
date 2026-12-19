import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { fussnoten, istHerkunft } from '@/components/bericht/Seiten';

/**
 * Jury 19. Dezember: 20 Seiten ergaben 33 Blätter, das Deckblatt brach auf
 * zwei, und «Titel 1/20» stand auf dem Deckblatt. Ein Blatt je Seite ist im
 * Druckbild festgeschrieben; die Herkunft steht als Fussnote.
 */
const bericht = readFileSync(join(__dirname, '..', 'Bericht.tsx'), 'utf8');
const seiten = readFileSync(join(__dirname, '..', 'Seiten.tsx'), 'utf8');

describe('Druck des Entwicklungsdossiers', () => {
  it('jede Seite ist genau ein Blatt A4 quer: feste Höhe, abgeschnitten statt umgebrochen', () => {
    expect(bericht).toMatch(/size: A4 landscape/);
    const regel = bericht.match(/\.dossier \.dossier-seite \{[^}]*\}/)![0];
    expect(regel).toMatch(/height: 1[0-9]{2}mm/);
    expect(regel).toMatch(/overflow: hidden/);
    expect(regel).toMatch(/break-inside: avoid/);
    expect(regel).toMatch(/break-after: page/);
  });
  it('kein Kopf über dem Deckblatt, keine Nummer darauf', () => {
    expect(bericht).not.toMatch(/dossier-kopf/);
    expect(seiten).toMatch(/deckblatt \? 'sr-only'/);
    expect(seiten).toMatch(/!deckblatt && <div className="dossier-fuss/);
  });
  it('das Deckblatt zeigt das Projekt in 3D, das Luftbild des Bestands steht beim Standort', () => {
    const deck = seiten.slice(seiten.indexOf('<Blatt ort={ort} nr={1}'), seiten.indexOf('<Blatt ort={ort} nr={2}'));
    expect(deck).toMatch(/<Axonometrie/);
    const standort = seiten.slice(seiten.indexOf('<Blatt ort={ort} nr={3}'), seiten.indexOf('<Blatt ort={ort} nr={4}'));
    expect(standort).toMatch(/\{luftbild\}/);
  });
  it('Herkunft wird Fussnote mit fester Nummer, Inhalt bleibt Text', () => {
    const f = fussnoten();
    expect(f.nr('amtlich · Amtliche Vermessung')).toBe(1);
    expect(f.nr('berechnet · CALC')).toBe(2);
    expect(f.nr('amtlich · Amtliche Vermessung')).toBe(1);
    expect(renderToStaticMarkup(f.marke('berechnet · CALC'))).toMatch(/>2<\/sup>/);
    expect(istHerkunft('Annahme: 25 m² je Platz')).toBe(true);
    expect(istHerkunft('Art. 23 · mindestens 3 Wohnungen')).toBe(false);
  });
  it('Wirtschaftlichkeit zeigt Wasserfall und Tornado', () => {
    expect(seiten).toMatch(/<Wasserfall/);
    expect(seiten).toMatch(/<Tornado/);
  });
});
