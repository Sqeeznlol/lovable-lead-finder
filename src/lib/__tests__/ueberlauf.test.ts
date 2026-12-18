// @vitest-environment jsdom
/**
 * Paket 0 des roten Fadens: «Reiter prüfen» misst je Element, ob es
 * breiter ist als sein Behälter (Regel 3.1), auch in der offenen
 * Lead-Ansicht und der offenen Kalkulation auf dem iPhone. jsdom kennt
 * keine Breiten; sie werden hier gesetzt, gemessen wird die Regel.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { ueberlauf, ERLAUBT, imBrowser } = require('../../../tools/ueberlauf.cjs');

const breite = (el: Element, scroll: number, client: number) => {
  Object.defineProperty(el, 'scrollWidth', { value: scroll, configurable: true });
  Object.defineProperty(el, 'clientWidth', { value: client, configurable: true });
};

describe('Überlaufen je Element', () => {
  it('meldet nur das innerste zu breite Element, ohne Text', () => {
    document.body.innerHTML = '<main><div class="overflow-x-auto"><table class="min-w-[640px]"><tr><td>Geheimer Name</td></tr></table></div><p>gut</p></main>';
    const kasten = document.querySelector('div')!;
    breite(document.querySelector('main')!, 640, 390);
    breite(kasten, 640, 390);
    breite(document.querySelector('p')!, 390, 390);
    const funde = ueberlauf(document.body, ERLAUBT);
    expect(funde).toEqual(['DIV.overflow-x-auto 250 px']);
    expect(funde.join()).not.toContain('Geheimer');
  });

  it('lässt Karten, Eingaben, «…» und ausdrücklich Erlaubtes stehen', () => {
    document.body.innerHTML = '<div class="leaflet-container"><div id="a"></div></div><div data-ueberlauf="erlaubt"><span id="b"></span></div><span id="c" style="text-overflow: ellipsis"></span><div id="d"></div>';
    for (const id of ['a', 'b', 'c', 'd']) breite(document.getElementById(id)!, 500, 390);
    expect(ueberlauf(document.body, ERLAUBT)).toEqual(['DIV 110 px']);
  });

  it('Text nur für Vorleser (sr-only) ist absichtlich verborgen', () => {
    document.body.innerHTML = '<span id="a" class="sr-only">Schliessen</span><span id="b" style="clip: rect(0px, 0px, 0px, 0px)"></span>';
    breite(document.getElementById('a')!, 60, 1);
    breite(document.getElementById('b')!, 60, 20);
    expect(ueberlauf(document.body, ERLAUBT)).toEqual([]);
  });

  it('ein Pixel Rundung ist kein Befund', () => {
    document.body.innerHTML = '<div></div>';
    breite(document.querySelector('div')!, 391, 390);
    expect(ueberlauf(document.body, ERLAUBT)).toEqual([]);
  });

  it('läuft als Text im Browser', () => {
    new Function(imBrowser.replace('window.', 'globalThis.'))();
    document.body.innerHTML = '<div></div>';
    breite(document.querySelector('div')!, 400, 390);
    expect((globalThis as unknown as { __ueberlauf: (w?: Element) => string[] }).__ueberlauf(document.body)).toEqual(['DIV 10 px']);
  });
});

describe('Reiter prüfen misst Paket 0', () => {
  const skript = readFileSync('tools/reiter-pruefen.cjs', 'utf8');
  it('auf dem iPhone mit offener Lead-Ansicht und offener Kalkulation', () => {
    expect(skript).toContain("require('./ueberlauf.cjs')");
    expect(skript).toMatch(/reiter: 'lead offen'/);
    expect(skript).toMatch(/reiter: 'kalkulation offen'/);
    expect(readFileSync('src/components/Leads.tsx', 'utf8')).toContain('data-pruefung="lead-oeffnen"');
  });
  it('zu breite Elemente und kleine Tippflächen machen den Lauf rot', () => {
    expect(skript).toMatch(/\(z\.klein \|\| \[\]\)\.length[^\n]*\(z\.elemente \|\| \[\]\)\.length/);
    expect(skript).toContain('r.height < 43.5');
  });
});
