/**
 * Die Eingabe für CALC, wenn der Bericht ohne gespeicherte Kalkulation geöffnet wird.
 *
 * Der Bericht rechnet nie selbst, was CALC rechnet: er ruft `bewerten()` mit
 * einer Eingabe. Mit `&kalkulation=` ist das die gespeicherte (Hand-Werte,
 * Annahmen, Toplage, Nachbarn). Ohne sie baut diese Datei eine aus dem, was
 * die Studie schon geholt hat, mit den Vorgaben von CALC, und sagt in
 * `luecken`, was dann fehlt (Gebäude, Abbruch, amtliche Landpreise). Der
 * Bericht nennt das oben auf der Seite.
 */
import { CALC_ANNAHMEN, ERLOES_ANNAHME, zuerichKm, type CalcEingabe, type ErloesQuelle } from '@/lib/calc';
import { erloesHerleiten, type PreisReihen } from '@/lib/preis-herleitung';
import { schwerpunkt } from '@/lib/architekt/geometrie';
import type { Variante } from '@/lib/architekt/typen';
import type { Volumenstudie } from '@/lib/architekt/studie';
import type { ZonenRegeln } from '@/lib/machbarkeit';

export interface OhneKalkulation { eingabe: CalcEingabe; luecken: string[] }

export function eingabeAusStudie(a: { studie: Volumenstudie; variante: Variante | null; zone: ZonenRegeln; reihen: PreisReihen | null }): OhneKalkulation {
  const { studie, variante: v, zone } = a;
  const p = studie.lage.parzelle;
  const [e, n] = schwerpunkt(p.umriss);
  const kanton = studie.lage.kanton ?? 'ZH';
  const h = erloesHerleiten(a.reihen, p.bfs != null ? String(p.bfs) : null);
  const erloesQuelle: ErloesQuelle = h ? { art: h.art, text: h.kurz, begruendung: h.saetze, verlauf: h.verlauf, spanne: h.spanne, spalten: h.spalten } : ERLOES_ANNAHME;
  const neigung = v?.ort?.gelaende ? Math.round(v.ort.gelaende.neigung * 1000) / 10 : null;
  const luecken = [
    'Ohne gespeicherte Kalkulation: CALC rechnet mit seinen Vorgaben, ohne Eingaben von Hand.',
    'Die Gebäude auf der Parzelle sind nicht geladen: kein Abbruch und kein Wert des Bestands.',
    ...(h ? [] : [`Für ${studie.recht.gemeinde || 'diese Gemeinde'} gibt es keine amtliche Preisreihe: der Verkaufspreis je m² ist die Annahme von CALC.`]),
  ];
  return {
    eingabe: {
      grundlage: { flaeche: v?.grundstueckM2 ?? p.flaeche, bebaubarM2: (v?.baufeld ?? studie.feld).m2, zone, gebaeude: [], registerVollstaendig: false },
      annahmen: { ...CALC_ANNAHMEN, ...(h ? { erloes: h.m2 } : {}) },
      kanton, hand: {},
      umfeld: { gemeinde: studie.recht.gemeinde || zone.gemeinde, neigung, zuerichKm: Math.round(zuerichKm(e, n) * 10) / 10 },
      erloesQuelle, parzelleNr: p.nummer,
    },
    luecken,
  };
}
