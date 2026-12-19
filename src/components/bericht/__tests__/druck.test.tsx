import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { fussnoten, istHerkunft, kuerzen, Seiten, woerter } from '@/components/bericht/Seiten';
import { AUI_CSS } from '@/components/bericht/stil';
import { auftragRechnen } from '@/components/architekt/plan';
import { fall } from '@/lib/architekt/__tests__/faelle';
import { berichtModell, type Bericht } from '@/lib/bericht';
import { eingabeAusStudie } from '@/lib/bericht/eingabe';
import { INVESTOREN, PREISE_AUF_ANFRAGE, VERKAUF, WOERTER, ZEILEN_HAUPT, verkaufBlaetter } from '@/lib/bericht/fassung';

/**
 * Das Druckbild der Aui-Marke (docs/aui-marke.md, von Julian am 19. Dezember bestätigt): je Fassung eine feste
 * Zahl Blätter, jedes genau A4 quer; im Hauptteil höchstens 4 Kennzahlen, 60 Wörter, 8 Tabellenzeilen; nie
 * «CHF 0» ohne Kalkulation; die Preisliste im Verkauf nur mit Tims Freigabe. Ob gedruckt nichts abgeschnitten
 * ist, misst der Druck im Browser (Skript der Prüfung); hier steht, was ohne Browser feststeht.
 */
const cache = new Map<string, Bericht>();
function bericht(name: 'lindengarten' | 'neubrunnen' | 'maurHang', frei = false): Bericht {
  const k = `${name}${frei}`;
  if (!cache.has(k)) {
    const f = fall(name);
    const r = auftragRechnen({ lage: f.lage, zone: f.zone, dazu: [] });
    const { eingabe, luecken } = eingabeAusStudie({ studie: r.studie!, variante: null, zone: f.zone, reihen: null });
    cache.set(k, berichtModell({ studie: r.studie!, projekte: r.projekte, szenarien: r.szenarien, eingabe, luecken, datum: new Date('2026-12-19'),
      kalkulation: frei ? { id: 't', phase: 'Phase 3 von 3', stand: '19.12.2026', preisFreigegeben: true } : null }));
  }
  return cache.get(k)!;
}
const html = (b: Bericht, f: 'investoren' | 'verkauf') => { const d = document.createElement('div'); d.innerHTML = renderToStaticMarkup(<Seiten b={b} ort="Ort" fassung={f} />); return d; };

describe('Aui-Bericht im Druckbild der Marke', () => {
  it('jedes Blatt genau A4 quer, abgeschnitten statt umgebrochen, nichts unter 8 pt', () => {
    expect(AUI_CSS).toMatch(/@page \{ size: 297mm 210mm; margin: 0; \}/);
    const regel = AUI_CSS.match(/\.aui \.aui-blatt \{ width: 297mm; height: 210mm;[^}]*\}/)![0];
    expect(regel).toMatch(/overflow: hidden/);
    expect(regel).toMatch(/break-after: page/);
    const druck = AUI_CSS.slice(AUI_CSS.indexOf('@media print'));
    for (const m of druck.matchAll(/font-size: ([\d.]+)pt/g)) expect(Number(m[1])).toBeGreaterThanOrEqual(8);
    expect(AUI_CSS).toMatch(/#173F3F/);
    expect(AUI_CSS).toMatch(/#C8693C/);
  });

  for (const name of ['lindengarten', 'neubrunnen', 'maurHang'] as const) {
    it(`${name}: Seitenzahl wie geplant, Regeln gegen die Textflut`, () => {
      const inv = html(bericht(name), 'investoren');
      const haupt = [...inv.querySelectorAll('.aui-blatt:not(.aui-anhang)')];
      expect(haupt.map(b => b.getAttribute('data-kapitel'))).toEqual([...INVESTOREN]);
      expect(inv.querySelectorAll('.aui-anhang').length).toBeGreaterThanOrEqual(9);
      expect([...inv.querySelectorAll('.aui-anhang')].map(b => b.getAttribute('data-blatt'))[0]).toBe('A1');
      for (const b of haupt) {
        const k = b.getAttribute('data-kapitel');
        expect(b.querySelectorAll('[data-kennzahl]').length, k!).toBeLessThanOrEqual(4);
        expect(woerter([...b.querySelectorAll('.aui-text')].map(t => t.textContent).join(' ')), k!).toBeLessThanOrEqual(WOERTER);
        for (const t of b.querySelectorAll('.aui-tabelle')) expect(t.querySelectorAll('tbody tr').length, k!).toBeLessThanOrEqual(ZEILEN_HAUPT);
      }
      const verkauf = html(bericht(name), 'verkauf');
      expect(verkauf.querySelectorAll('.aui-blatt').length).toBe(8);
      expect(verkauf.querySelector('[data-kapitel="Preisliste"]')).toBeNull();
      expect(verkauf.textContent).toContain(PREISE_AUF_ANFRAGE);
      expect(verkauf.textContent).not.toMatch(/CHF/);
      for (const d of [inv, verkauf]) {
        // Ohne gespeicherte Kalkulation nie «CHF 0», und gedruckt weder der Name aus Aurora noch ein altes Wort.
        expect(d.textContent).not.toMatch(/CHF 0(?![.'\d])/);
        expect(d.textContent).not.toMatch(/Aui-Bericht|Entwicklungsdossier|NaN|undefined/);
        expect(d.innerHTML).not.toMatch(/eigentuemer|owner/i);
      }
    }, 60000);
  }

  it('mit Tims Freigabe hat der Verkauf eine Preisliste und kein «Preise auf Anfrage»', () => {
    const b = bericht('lindengarten', true);
    const d = html(b, 'verkauf');
    expect(d.querySelectorAll('.aui-blatt').length).toBe(verkaufBlaetter(b));
    expect(verkaufBlaetter(b)).toBe(VERKAUF.length);
    expect(d.querySelector('[data-kapitel="Preisliste"]')).not.toBeNull();
    expect(d.querySelector('[data-preise-auf-anfrage]')).toBeNull();
  }, 60000);

  it('Seite 2 nimmt Wohnungsgrösse und Parkplätze aus der Rechnung', () => {
    const b = bericht('lindengarten');
    const p = b.projekt!;
    expect(b.kennzahlen.map(k => k.titel)).toEqual(['Wohnungen', 'Hauptnutzfläche', 'Kaufpreisempfehlung', 'Parkplätze']);
    expect(b.kennzahlen[1].unter).toBe(`im Mittel ${Math.round(p.flaechen.HNF / p.wohnungen.length)} m² je Wohnung`);
    expect(b.kennzahlen[3].wert).toBe(p.garage && p.garage.plaetze > 0 ? p.garage.plaetze : null);
  }, 60000);

  it('Freigabepunkte nennen eine Rolle, nie einen Namen, und jede Kostenspanne ihre Herkunft', () => {
    for (const f of bericht('lindengarten').freigabe) {
      expect(f.rolle.length).toBeGreaterThan(3);
      if (f.kosten) expect(f.kostenHerkunft).toMatch(/^Annahme/);
    }
  }, 60000);

  it('Schnitt A–A im Druck auf eigenem Blatt im Massstab, mit Legende', () => {
    const seiten = readFileSync(join(__dirname, '..', 'Seiten.tsx'), 'utf8');
    expect(seiten).toMatch(/druck=\{\{ breite: SCHNITT_DRUCK, massstaebe: SCHNITT_MASSSTAEBE \}\}/);
    expect(seiten).toMatch(/data-legende/);
    const d = html(bericht('lindengarten'), 'investoren');
    expect(d.querySelector('[data-kapitel="Schnitt A–A"] svg[data-massstab]')).not.toBeNull();
  }, 60000);

  it('Herkunft wird Fussnote mit fester Nummer, Inhalt bleibt Text', () => {
    const f = fussnoten();
    expect(f.nr('amtlich · Amtliche Vermessung')).toBe(1);
    expect(f.nr('berechnet · CALC')).toBe(2);
    expect(f.nr('amtlich · Amtliche Vermessung')).toBe(1);
    expect(renderToStaticMarkup(f.marke('berechnet · CALC'))).toMatch(/>2<\/sup>/);
    expect(istHerkunft('Annahme: 25 m² je Platz')).toBe(true);
    expect(istHerkunft('Art. 23 · mindestens 3 Wohnungen')).toBe(false);
    expect(kuerzen(['eins zwei', 'drei vier fünf'], 3)).toEqual(['eins zwei']);
  });
});
