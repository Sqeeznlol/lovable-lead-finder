import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { notenHoehe, ohneLangeKlammer, druckText, fussnoten, INTERN, istHerkunft, kuerzen, Seiten, woerter } from '@/components/bericht/Seiten';
import { AUI_CSS } from '@/components/bericht/stil';
import { auftragRechnen, formenRechnen } from '@/components/architekt/plan';
import { formDazu } from '@/components/architekt/rechnen';
import { umgebungAus } from '@/components/architekt/umgebung-am-ort';
import { massstabVon } from '@/lib/architekt/projekt/formen-wahl';
import { standVon } from '@/lib/architekt/projekt/stand';
import { fall } from '@/lib/architekt/__tests__/faelle';
import { berichtModell, type Bericht } from '@/lib/bericht';
import { eingabeAusStudie } from '@/lib/bericht/eingabe';
import { investoren, PREISE_AUF_ANFRAGE, VISUALISIERUNG_IM_BERICHT, VERKAUF, WOERTER, ZEILEN_HAUPT, verkaufBlaetter } from '@/lib/bericht/fassung';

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
    // Eine freigegebene Kalkulation rechnet mit der gezeichneten Fläche: mit der doppelten der Formel gibt es seit der elften Abnahme keine Preisliste.
    const st = standVon(r as never, undefined)!, eigene = frei ? { ...eingabe, hand: { ...eingabe.hand, projektHnf: st.projekt!.flaechen.HNF } } : eingabe;
    cache.set(k, berichtModell({ studie: r.studie!, projekte: r.projekte, szenarien: r.szenarien, eingabe: eigene, luecken, datum: new Date('2026-12-19'),
      kalkulation: frei ? { id: 't', phase: 'Phase 3 von 3', stand: '19.12.2026', preisFreigegeben: true } : null }));
  }
  return cache.get(k)!;
}
const html = (b: Bericht, f: 'investoren' | 'verkauf' | 'nachweise') => { const d = document.createElement('div'); d.innerHTML = renderToStaticMarkup(<Seiten b={b} ort="Ort" fassung={f} />); return d; };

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
      expect(haupt.map(b => b.getAttribute('data-kapitel'))).toEqual(investoren(bericht(name)));
      // Die Nachweise sind ein eigenes Dokument (Jury 19. Dezember: 24 bis 28 Seiten waren zu viel).
      expect(inv.querySelectorAll('.aui-anhang').length).toBe(0);
      const nw = html(bericht(name), 'nachweise');
      expect(nw.querySelectorAll('.aui-anhang').length).toBeGreaterThanOrEqual(9);
      expect([...nw.querySelectorAll('.aui-anhang')].map(b => b.getAttribute('data-blatt'))[0]).toBe('A1');
      // Ohne gespeicherte Kalkulation: jedes Blatt ein Entwurf, kein roter Satz.
      expect(inv.querySelectorAll('[data-entwurf]').length).toBe(investoren(bericht(name)).length);
      expect(inv.textContent).not.toMatch(/Ohne gespeicherte Kalkulation: Vorgaben/);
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
      // Verkauf: kein interner Ablauf, keine «0 Parkplätze», kein Aussenraum «–».
      expect(verkauf.textContent).not.toMatch(/Phase \d|Ablauf von CALC|0 Plätze|0 in der Tiefgarage/);
      for (const d of [inv, verkauf, nw]) {
        // Ohne gespeicherte Kalkulation nie «CHF 0», und gedruckt weder der Name aus Aurora noch ein altes Wort.
        expect(d.textContent).not.toMatch(/CHF 0(?![.'\d])/);
        expect(d.textContent).not.toMatch(/Aui-Bericht|Entwicklungsdossier|NaN|undefined/);
        expect(d.innerHTML).not.toMatch(/eigentuemer|owner/i);
      }
    }, 300_000);
  }

  it('mit Tims Freigabe hat der Verkauf eine Preisliste und kein «Preise auf Anfrage»', () => {
    const b = bericht('lindengarten', true);
    const d = html(b, 'verkauf');
    expect(d.querySelectorAll('.aui-blatt').length).toBe(verkaufBlaetter(b));
    expect(verkaufBlaetter(b)).toBe(VERKAUF.length);
    expect(d.querySelector('[data-kapitel="Preisliste"]')).not.toBeNull();
    expect(d.querySelector('[data-preise-auf-anfrage]')).toBeNull();
  }, 300_000);

  it('Wasserfall und Kennzahl des Landwerts tragen dasselbe Vorzeichen; kein «CHF -»', () => {
    for (const name of ['lindengarten', 'neubrunnen', 'maurHang'] as const) {
      const b = bericht(name);
      const d = html(b, 'investoren');
      const w = d.querySelector('[data-kapitel="Wirtschaftlichkeit"]')!;
      expect(w.textContent).not.toMatch(/CHF\s*-|-\d/);
      const land = w.querySelector('[data-schritt="Landwert"]');
      if (b.weg && land) expect(Number(land.getAttribute('data-vorzeichen'))).toBe(Math.sign(b.weg.landwert));
    }
  }, 300_000);

  it('mit Freigabe: Preise je Wohnung auf CHF 10\'000 gerundet, nur der Stand, kein Ablauf', () => {
    const d = html(bericht('lindengarten', true), 'verkauf');
    const p = d.querySelector('[data-kapitel="Preisliste"]')!;
    const preise = [...p.textContent!.matchAll(/CHF ([\d’']+)/g)].map(m => Number(m[1].replace(/[’']/g, '')));
    expect(preise.length).toBeGreaterThan(0);
    for (const x of preise) expect(x % 10000).toBe(0);
    expect(p.textContent).toMatch(/Preise Stand 19\.12\.2026/);
    expect(p.textContent).not.toMatch(/Phase|Ablauf/);
  }, 300_000);

  it('Seite 2 nimmt Wohnungsgrösse und Parkplätze aus der Rechnung', () => {
    const b = bericht('lindengarten');
    const p = b.projekt!;
    expect(b.kennzahlen.map(k => k.titel)).toEqual(['Wohnungen', 'Hauptnutzfläche', 'Kaufpreisempfehlung', 'Parkplätze']);
    expect(b.kennzahlen[1].unter).toBe(`im Mittel ${Math.round(p.flaechen.HNF / p.wohnungen.length)} m² je Wohnung`);
    expect(b.kennzahlen[3].wert).toBe(p.garage && p.garage.plaetze > 0 ? p.garage.plaetze : null);
  }, 300_000);

  it('Freigabepunkte nennen eine Rolle, nie einen Namen, und jede Kostenspanne ihre Herkunft', () => {
    for (const f of bericht('lindengarten').freigabe) {
      expect(f.rolle.length).toBeGreaterThan(3);
      if (f.kosten) expect(f.kostenHerkunft).toMatch(/^Annahme/);
    }
  }, 300_000);

  it('Schnitt A–A im Druck auf eigenem Blatt im Massstab, mit Legende', () => {
    const seiten = readFileSync(join(__dirname, '..', 'Seiten.tsx'), 'utf8');
    expect(seiten).toMatch(/druck=\{\{ breite: SCHNITT_DRUCK, massstaebe: SCHNITT_MASSSTAEBE\.slice\(ab\) \}\}/);
    expect(seiten).toMatch(/data-legende/);
    const d = html(bericht('lindengarten'), 'investoren');
    expect(d.querySelector('[data-kapitel="Schnitt A–A"] svg[data-massstab]')).not.toBeNull();
  }, 300_000);

  it('Kosten und Termine auf eigenen Blättern: jede Fussnote und das Ende des Terminplans stehen da (sechste Abnahme, 26. Dezember)', () => {
    for (const name of ['lindengarten', 'maurHang'] as const) {
      const b = bericht(name), d = html(b, 'investoren'), kosten = d.querySelector('[data-kapitel="Kosten"]')!, termine = d.querySelector('[data-kapitel="Termine"]')!;
      // Die Fussnoten, auf die das Kostenblatt verweist, stehen darauf, und zusammen brauchen sie weniger, als neben der Tafel Platz ist.
      const marken = new Set([...kosten.querySelectorAll('sup.aui-fn')].map(m => m.textContent)), noten = [...kosten.querySelectorAll('.aui-noten li')];
      expect(new Set(noten.map(n => n.querySelector('.aui-fn-nr')!.textContent))).toEqual(marken);
      expect(notenHoehe(noten.map(n => n.lastElementChild!.textContent!))).toBeLessThan(74);
      expect(termine.querySelectorAll('[data-balken]')).toHaveLength(b.bauzeit!.balken.length);
      expect(termine.textContent).toMatch(/Bezug/);
      expect(kosten.querySelector('[data-terminband]')).toBeNull();
    }
  }, 300_000);

  it('brauchen Fussnoten mehr Platz, als das Blatt lässt, stehen sie auf einem Folgeblatt', () => {
    const b = bericht('lindengarten'), lang = { ...b, kennzahlen: b.kennzahlen.map(k => ({ ...k, herkunft: { ...k.herkunft, quelle: `${k.titel} ${'sehr lange Begründung '.repeat(40)}` } })) } as Bericht;
    const d = html(lang, 'investoren'), blaetter = [...d.querySelectorAll('[data-kapitel="Zusammenfassung"]')];
    expect(blaetter.map(x => x.getAttribute('data-blatt'))).toEqual(['2', '2b']);
    expect(blaetter[1].querySelectorAll('.aui-noten li').length).toBeGreaterThanOrEqual(4);
    expect(blaetter[0].textContent).toContain('Fussnoten auf Seite 2b');
  }, 300_000);

  it('Steckbrief ohne lange Klammern, kurze bleiben', () => {
    expect(ohneLangeKlammer('Zwei Häuser (Annahme der Volumenstudie: Zeile 9 bis 11 m tief und mindestens 1.8-mal so lang).')).toBe('Zwei Häuser.');
    expect(ohneLangeKlammer('Honorar (SIA 102)')).toBe('Honorar (SIA 102)');
  });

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

  /** Was gedruckt steht: ohne die Teile nur für den Schirm, mit den Fussnoten im Wortlaut. */
  const gedruckt = (d: Element) => { const c = d.cloneNode(true) as HTMLElement; c.querySelectorAll('.nur-schirm, .nur-schirm-inline').forEach(x => x.remove()); c.querySelectorAll('[title]').forEach(x => x.removeAttribute('title')); return c; };

  it('gedruckt kein Vorname einer internen Person und keine «Julians Formel» (19. Dezember)', () => {
    for (const name of ['lindengarten', 'neubrunnen', 'maurHang'] as const) for (const frei of [false, true]) for (const f of ['investoren', 'verkauf', 'nachweise'] as const) {
      const d = html(bericht(name, frei), f);
      const t = gedruckt(d).textContent!;
      expect(t, `${name} ${f}`).not.toMatch(INTERN);
      expect(t).not.toMatch(/Julians Formel/);
      for (const sup of d.querySelectorAll('sup[title]')) expect(sup.getAttribute('title')).not.toMatch(INTERN);
    }
    // Am Schirm in Aurora steht, wer den Preis festlegt; gedruckt der neutrale Satz.
    const w = html(bericht('lindengarten'), 'investoren').querySelector('[data-kapitel="Wirtschaftlichkeit"]')!;
    expect(w.querySelector('.nur-schirm-inline')!.textContent).toMatch(/Tim legt den Preis fest/);
    expect(gedruckt(w).textContent).toMatch(/Kaufpreis nach Prüfung festzulegen/);
    expect(druckText('CALC, unter CHF 10 Mio. Baukosten (Julian, 18. November)')).toBe('CALC, unter CHF 10 Mio. Baukosten');
    expect(druckText('CALC YOU LATER, Julians Formel')).toBe('CALC YOU LATER, Praxisformel');
    expect(druckText('wirtschaftlich zu begründen, Tim und Julian entscheiden).')).toBe('wirtschaftlich zu begründen, zu entscheiden).');
  }, 120000);

  it('Fussnoten werden nie mit «…» abgeschnitten', () => {
    expect(AUI_CSS).not.toMatch(/aui-noten[^}]*text-overflow: ellipsis/);
    expect(AUI_CSS).not.toMatch(/\.aui-noten \{[^}]*max-height/);
  });

  it('Wirtschaftlichkeit zeigt den Schritt vom Wert zur Empfehlung (Abschlag aus CALC)', () => {
    // Mit gespeicherter Kalkulation: ohne sie nennt der Bericht seit dem 28. Dezember keinen Preis, wo CALC mit doppelt so viel Fläche rechnet (855 gegen 423 m²).
    expect(bericht('lindengarten').zurEmpfehlung).toBeNull();
    const b = bericht('lindengarten', true);
    const z = b.zurEmpfehlung!;
    const a = b.eingabe.annahmen.abschlag;
    expect(z.satz).toMatch(new RegExp(`abzüglich ${Math.round(a * 100)} % Abschlag`));
    expect(Math.floor((b.bewertung.wert! * (1 - a)) / 10000) * 10000).toBe(b.bewertung.empfehlung);
    expect(z.herkunft).toMatch(/^Annahme/);
    const w = html(b, 'investoren').querySelector('[data-kapitel="Wirtschaftlichkeit"] [data-zur-empfehlung]');
    expect(w?.textContent).toContain('Empfehlung');
  }, 300_000);

  it.each([['lindengarten', 'kloten', 'fluegel', /in einem Haus mit zwei Flügeln/, ['Flügel A', 'Flügel B']], ['maur', null, 'versatz', /in einem versetzten Haus/, ['Haus A', 'Haus B']]] as const)('%s: das Haus mit einer Form heisst ein Haus, und das Regelgeschoss zeigt beide Teile in einem Plan', (name, ort, art, satz, teile) => {
    const f = fall(name), gebaeude = ort && JSON.parse(readFileSync(join(process.cwd(), `src/lib/architekt/__tests__/umgebung/${ort}.json`), 'utf8')).gebaeude;
    const a = { lage: f.lage, zone: f.zone, dazu: [], umgebung: gebaeude ? umgebungAus({ gebaeude, stand: 'Test', kacheln: 9 }, f.lage) : null }, r0 = auftragRechnen(a);
    if (!r0.studie) throw new Error(r0.fehler);
    const m = massstabVon(r0 as Parameters<typeof formDazu>[0]), fund = formenRechnen({ ...a, volumen: { studie: r0.studie, hausform: r0.hausform }, formen: m }), r = formDazu(r0 as Parameters<typeof formDazu>[0], fund, m);
    expect(fund.szenario?.id).toBe(art);
    const { eingabe, luecken } = eingabeAusStudie({ studie: r.studie, variante: null, zone: f.zone, reihen: null });
    const b = berichtModell({ studie: r.studie, projekte: r.projekte, szenarien: r.szenarien, eingabe, luecken, datum: new Date('2027-01-01'), kalkulation: null }), d = html(b, 'investoren');
    const blaetter = [...d.querySelectorAll('.aui-blatt:not(.aui-anhang)')];
    expect(blaetter.map(x => x.getAttribute('data-kapitel'))).toEqual(investoren(b));
    expect(blaetter.filter(x => x.getAttribute('data-kapitel') === 'Regelgeschoss').map(x => x.querySelector('.aui-aussage')!.textContent)).toEqual([`${teile[0]} und ${teile[1].slice(-1)}, 1. Obergeschoss`]);
    expect([...d.querySelectorAll('[data-teil="ganzes-geschoss"] [data-haus]')].map(x => x.getAttribute('data-haus'))).toEqual(teile);
    // Die Ansichten nennen beide Oberflächen und zeigen die Seite mit dem Hauseingang.
    const ansichten = d.querySelector('[data-kapitel="Ansichten"]')!;
    expect(ansichten.querySelector('.aui-aussage')!.textContent).toMatch(new RegExp(`, ${teile[1]} mit Holz verkleidet$`)); expect(ansichten.textContent).toMatch(/Hauseingang/);
    expect(blaetter[1].textContent).toMatch(satz);
    expect(d.textContent).not.toMatch(/in 1 Haus|1 Plätze/);
    // Annahmen und offene Punkte meinen dieses Haus, nicht das Rechteck des Grundprojekts.
    const nachweis = html(b, 'nachweise').textContent!, v = b.variante!;
    expect(nachweis).not.toMatch(/keines kleiner als rund/);
    expect(nachweis).toMatch(/zwei Rechtecke Stirn an Stirn, quer versetzt/);
    for (const x of v.pruefen.filter(y => /überbaut sind/.test(y))) expect(x).toContain(`überbaut sind ${Math.round((100 * v.koerper.reduce((t, k) => t + k.laenge * k.tiefe, 0)) / v.grundstueckM2)} %`);
    // Auf jedem Blatt dieselbe Zahl Häuser: eines.
    expect(d.querySelector('[data-kapitel="Setzung"] [data-kennzahl]')?.textContent).toMatch(/Häuser1/);
  }, 300_000);

  it('ohne Weiche kein Bild der Visualisierung: Titel Luftbild, sonst Axonometrie oder Lageplan', () => {
    expect(VISUALISIERUNG_IM_BERICHT).toBe(false);
    const bilder = { garten: 'blob:g', vogel: 'blob:v', abend: 'blob:a' };
    for (const f of ['investoren', 'verkauf'] as const) {
      const d = document.createElement('div');
      d.innerHTML = renderToStaticMarkup(<Seiten b={bericht('lindengarten')} ort="Ort" fassung={f} bilder={bilder} />);
      expect(d.querySelector('.aui-vis, [data-titelbild="visualisierung"]')).toBeNull();
      expect(d.innerHTML).not.toMatch(/blob:/);
      expect(d.querySelector('[data-titelbild="luftbild"]')).not.toBeNull();
    }
    // Mit der Weiche kommt sie wieder.
    const d = document.createElement('div');
    d.innerHTML = renderToStaticMarkup(<Seiten b={bericht('lindengarten')} ort="Ort" fassung="verkauf" bilder={bilder} mitVisualisierung />);
    expect(d.querySelector('[data-titelbild="visualisierung"]')).not.toBeNull();
  }, 300_000);
});
