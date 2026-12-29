/**
 * Die Baumasse, wie die Verordnung sie misst (26. Dezember 2026, Abnahme: in Stäfa 986 statt 804 m³, weil das Untergeschoss über Boden und
 * das Dach fehlten).
 *
 *   alte Fassung   § 258 Abs. 1 PBG: «der oberirdische umbaute Raum mit seinen Aussenmassen»; § 12 Abs. 1 ABV (Stand 1. Juli 2009):
 *                  «Als oberirdisch gelten alle über dem gewachsenen Boden liegenden Gebäudeteile.»
 *   neue Fassung   § 258 Abs. 1 und 2 PBG: «das Volumen des Baukörpers in seinen Aussenmassen» über dem massgebenden Terrain, und das ist
 *                  der gewachsene Verlauf (§ 5 ABV).
 *
 * Beides ist dasselbe Mass: über jedem Punkt des Hauses die Höhe vom gewachsenen Boden bis zur Oberkante des Dachs. Was bergseitig im
 * Boden steckt, zählt nicht; was das Untergeschoss talseitig zeigt, zählt. Abgraben ändert nichts. Wände und Dächer über 35 cm wegen der
 * Dämmung zählen nur bis 35 cm (§ 258 Abs. 4 neu, § 12 Abs. 3 ABV alt): nicht abgezogen, das Mass ist die vorsichtige Lesart. Offene
 * Gebäudeteile (§ 258 Abs. 3) sind Loggien; sie zählen hier mit.
 *
 * Diese Datei schätzt für die Suche (volumen.ts), aus Rechteck und Dachneigung. Am gezeichneten Haus misst rechtspruefung.ts.
 */
import type { Punkt } from '@/lib/architekt/geometrie';
import { dachFuerHaus, neigungNachRecht, type Hausform } from '@/lib/architekt/projekt/hausform';
import { kniestockAnFassade } from '@/lib/architekt/projekt/dachgeschoss';
import type { Baukoerper, Baurecht } from '@/lib/architekt/typen';

export interface DachMass { art: 'sattel' | 'walm'; neigung: number; knie: number }

/** Lukarnen zusammen, Anteil am Raum unter dem Dach (Annahme; an den Prüffällen gemessen 1 bis 4 %). */
const AUFBAUTEN = 0.03;

/** Aufbau eines Flachdachs über der obersten Decke, Meter (Annahme, wie rechtspruefung.ts): er gehört zu den Aussenmassen. */
export const FLACHDACH = 0.2;

/** Breite des Treppenhauses, das im Attika an der Fassade steht, Meter (Annahme, an den Grundrissen gemessen 2.9 bis 3.3). */
const TREPPENHAUS = 3.2;

/** Das Dach, das ein Haus dieser Masse trägt (wie sprache.ts, `dachWahlJeHaus`); null: Flachdach. */
export function dachMassFuer(form: Hausform | null | undefined, laenge: number, tiefe: number, gegliedert: boolean, recht?: Pick<Baurecht, 'zone' | 'kuerzel' | 'dachgeschosse' | 'dachhoehe' | 'dachneigung'> | null): DachMass | null {
  if (!form || form.dach === 'flach' || form.neigung == null) return null;
  const kern = !!recht && /kern/i.test(`${recht.zone} ${recht.kuerzel}`);
  if (!kern && recht?.dachgeschosse?.wert === 0) return null;
  const art = kern ? form.dach : dachFuerHaus(form, laenge, tiefe);
  if (art === 'flach') return null;
  const neigung = neigungNachRecht(form.neigung, tiefe, recht);
  return { art: art === 'walm' && gegliedert ? 'sattel' : art, neigung, knie: kniestockAnFassade(neigung, true) };
}

/** Raum zwischen der obersten Decke und der Oberkante des Dachs über einem Rechteck, m³ (First längs der längeren Seite). */
export function dachVolumen(laenge: number, tiefe: number, d: DachMass, firstLaengs = false): number {
  const L = firstLaengs ? laenge : Math.max(laenge, tiefe), T = firstLaengs ? tiefe : Math.min(laenge, tiefe), t = Math.tan((d.neigung * Math.PI) / 180);
  const schraege = d.art === 'walm' ? t * ((T * T * L) / 4 - (T * T * T) / 12) : (t * T * T * L) / 4;
  return L * T * d.knie + schraege * (1 + AUFBAUTEN);
}

/** Höhe des Dachs über der obersten Decke im Mittel, Meter: für die Suche nach der Länge. */
export const dachMittel = (tiefe: number, d: DachMass): number => d.knie + (Math.tan((d.neigung * Math.PI) / 180) * tiefe * (1 + AUFBAUTEN)) / 4;

/**
 * Baumasse eines Hauses der Studie, m³. `gelaende`: gewachsener Boden, m ü. M.; ohne ihn oder ohne Kote steht das Haus eben auf dem Land.
 * `unter`: was davon unter dem Erdgeschossboden liegt.
 */
export function baumasse(k: Baukoerper, dach: DachMass | null, gelaende: ((p: Punkt) => number | null) | null): { m3: number; unter: number; dach: number } {
  const voll = k.geschosse.filter(g => g.art === 'voll'), oben = Math.max(0, ...voll.map(g => g.bis)), teile = k.fluegel?.length ? k.fluegel : [k];
  let m3 = 0, unter = 0, ueber = 0;
  for (const f of teile) {
    const nx = Math.max(4, Math.round(f.laenge)), ny = Math.max(4, Math.round(f.tiefe)), c = Math.cos(f.richtung), s = Math.sin(f.richtung), a = (f.laenge * f.tiefe) / (nx * ny);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const u = ((i + 0.5) / nx - 0.5) * f.laenge, v = ((j + 0.5) / ny - 0.5) * f.tiefe, p: Punkt = [f.mitte[0] + u * c - v * s, f.mitte[1] + u * s + v * c];
      const z = k.kote == null || !gelaende ? 0 : (gelaende(p) ?? k.kote) - k.kote;
      m3 += a * Math.max(0, oben - z); unter += a * Math.max(0, -z);
    }
    if (dach) ueber += dachVolumen(f.laenge, f.tiefe, dach, teile.length > 1);
  }
  // Das Treppenhaus läuft im Attika bis an die Fassade (gezeichnet 77 statt 68 m² Attika auf 12 × 11.6 m): der Vorsprung zählt mit.
  // Der Dachaufbau liegt über dem Attika; die Terrasse daneben liegt auf der Höhe seines Bodens (rechtspruefung.ts, `dachUeber`).
  if (!dach) {
    const attika = k.geschosse.filter(g => g.art === 'attika').map(g => ({ m2: g.gf + (TREPPENHAUS * Math.max(0, k.tiefe - g.gf / k.laenge)) / 2, hoch: g.bis - g.von }));
    ueber = attika.length ? attika.reduce((t, g) => t + g.m2 * (g.hoch + FLACHDACH), 0) : FLACHDACH * teile.reduce((t, f) => t + f.laenge * f.tiefe, 0);
  }
  return { m3: m3 + ueber, unter, dach: ueber };
}
