/**
 * Feste Körper für die Tests eines Hauses mit Flügel (docs/hausformen.md): Haupthaus mit Treppenhaus, daran ein Flügel ohne. Die Suche, die
 * solche Körper findet, ist eine andere Sache (formen.ts); hier stehen sie auf den Zentimeter fest, damit Plan, Zeichnung und Prüfung ohne sie
 * gemessen werden. Lindengartenstrasse 6 in Kloten: 10.50 × 11.50 m und 7.25 × 8.50 m, 3.00 m versetzt zur Gartenseite.
 */
import { fall } from '@/lib/architekt/__tests__/faelle';
import { rechteckMit, type Punkt, type Rechteck } from '@/lib/architekt/geometrie';
import { bauprojekt } from '@/lib/architekt/projekt';
import { hausformAusUmgebung } from '@/lib/architekt/projekt/hausform';
import { varianteZu } from '@/lib/architekt/projekt/stand';
import { WANDAUFBAUTEN, wandDicke } from '@/lib/architekt/projekt/wand';
import { variante } from '@/lib/architekt/volumen';
import type { Baukoerper, Variante } from '@/lib/architekt/typen';
import type { Bauprojekt } from '../typen';

export interface Teil { mitte: Punkt; laenge: number; tiefe: number; /** Tiefe des obersten Geschosses; ohne: keines. */ oben?: number; /** Steht quer zu den anderen (Winkel). */ quer?: boolean; /** Trakt ohne Wohnungstür: an welchem Teil seine Wohnung liegt. */ traktAn?: number }
/** Ein Körper wie `basis`, nur an anderer Stelle und anders gross. */
export function koerperWie(basis: Baukoerper, t: Teil, richtung: number): Baukoerper {
  const r0: Rechteck = { mitte: t.mitte, laenge: t.laenge, tiefe: t.tiefe, richtung, ring: [] }, r = rechteckMit(r0, t.laenge, t.tiefe), w = 0.8, { schnittA: _a, schnittB: _b, ...rest } = basis;
  const att = t.oben ? rechteckMit(r, t.laenge, t.oben) : null, unter = basis.geschosse.filter(g => g.art !== 'attika'), oberkante = Math.max(...unter.map(g => g.bis)), gh = oberkante / unter.filter(g => g.art === 'voll').length;
  return { ...rest, ...(t.quer && basis.vorn != null ? { vorn: basis.vorn + Math.PI / 2 } : {}), mitte: t.mitte, laenge: t.laenge, tiefe: t.tiefe, richtung, grundriss: 'durchgesteckt', geschosse: [
    ...unter.map(g => ({ ...g, umriss: r.ring, gf: t.laenge * t.tiefe, innen: (t.laenge - w) * (t.tiefe - w), anrechenbar: g.art === 'voll' ? (t.laenge - w) * (t.tiefe - w) : 0 })),
    ...(att ? [{ name: 'Attika', art: 'attika' as const, umriss: att.ring, von: oberkante, bis: oberkante + gh, gf: t.laenge * t.oben!, innen: (t.laenge - w) * (t.oben! - w), anrechenbar: 0 }] : []),
  ] };
}

/** Ab der ersten Ecke der Parzelle, damit hier keine Landeskoordinaten stehen: die Sicherung des Zweigs hält jede für eine fremde Lage. */
const ECKE = fall('lindengarten').lage.parzelle.umriss[0][0][0];
export const LINDENGARTEN: { richtung: number; teile: Teil[] } = { richtung: 2.197616, teile: [
  { mitte: [ECKE[0] + 16.923326, ECKE[1] - 25.180913], laenge: 10.5, tiefe: 11.5, oben: 5.5 }, { mitte: [ECKE[0] + 10.502653, ECKE[1] - 18.872935], laenge: 7.25, tiefe: 8.5 }] };
/** Dieselbe Lage, das Haupthaus 0.25 m länger und der Flügel schmaler: mit drei Vollgeschossen ein Kopfbau mit dem Giebel zur Strasse (sprache.ts). */
export const KOPFBAU: Teil[] = [{ mitte: [ECKE[0] + 16.494857, ECKE[1] - 24.589314], laenge: 10.75, tiefe: 11.5, oben: 5.5 }, { mitte: [ECKE[0] + 9.595914, ECKE[1] - 18.473385], laenge: 7.25, tiefe: 7.5 }];
/** Dort gefundenes Haus mit Trakt (formen.ts): 9.25 × 13.00 m, daran 6.75 × 9.50 m mit den Zimmern der Wohnungen. */
export const MIT_TRAKT: Teil[] = [{ mitte: [ECKE[0] + 17.739085, ECKE[1] - 24.744436], laenge: 9.25, tiefe: 13, oben: 7 }, { mitte: [ECKE[0] + 11.629189, ECKE[1] - 19.291761], laenge: 6.75, tiefe: 9.5, traktAn: 0 }];
/** Ein Teil neben dem ersten, `u` Meter längs und `v` Meter quer von dessen Mitte: für Formen, die auf dieser Parzelle keine Bewilligung bekämen. */
export const daneben = (u: number, v: number, t: Omit<Teil, 'mitte'>): Teil => { const c = Math.cos(LINDENGARTEN.richtung), s = Math.sin(LINDENGARTEN.richtung), [x, y] = MIT_TRAKT[0].mitte; return { ...t, mitte: [x + u * c - v * s, y + u * s + v * c] }; };
/** Satteldachquartier wie an der Lindengartenstrasse gemessen, ohne die Umgebung zu laden. */
export const SATTEL = { ...hausformAusUmgebung(null, true), satz: 'Annahme für den Test: Satteldach 30°.', neigung: 30 };

type Regeln = NonNullable<Parameters<typeof bauprojekt>[1]>;
/**
 * Haupthaus und Flügel als Variante, und das Bauprojekt dazu. `flach`: mit Attika unter dem Flachdach. `zwei`: jeder Teil mit eigenem
 * Treppenhaus (versetztes Haus). `regeln`: was die Bauordnung im Test anders sagt.
 */
export function fluegelhaus(o: { flach?: boolean; zwei?: boolean; teile?: Teil[]; richtung?: number; regeln?: Partial<Regeln>; /** Nur so viele Vollgeschosse wie gesagt. */ voll?: number; /** Ohne Quergiebel (dachgeschoss.ts). */ schlicht?: boolean } = {}) {
  const f = fall('lindengarten'), v0 = variante(f.lage, f.recht, 'realistisch', o.flach ? {} : { schraegdach: true });
  if ('grund' in v0) throw new Error(v0.grund);
  const teile = o.teile ?? LINDENGARTEN.teile, ks = teile.map(t => koerperWie(o.voll ? { ...v0.koerper[0], geschosse: v0.koerper[0].geschosse.filter(g => g.art !== 'voll' || v0.koerper[0].geschosse.filter(x => x.art === 'voll' && x.von < g.von).length < o.voll!) } : v0.koerper[0], t, (o.richtung ?? LINDENGARTEN.richtung) + (t.quer ? Math.PI / 2 : 0)));
  const koerper = ks.map((k, i): Baukoerper => ({ ...k, ...(o.schlicht ? { ohneQuergiebel: true as const } : {}), ...(o.zwei ? {} : { erschliessung: teile[i].traktAn != null ? { rolle: 'trakt', wirt: ks[teile[i].traktAn!].mitte } : i ? { rolle: 'gast', wirt: ks[0].mitte } : { rolle: 'wirt' } }) }));
  const v: Variante = { ...v0, koerper }, recht = { ...f.recht, kanton: 'ZH', hausform: o.flach ? null : SATTEL, ...o.regeln };
  const ergebnis = bauprojekt(v, recht, { wand: wandDicke(WANDAUFBAUTEN.putz) });
  return { f, v, recht, ergebnis };
}
export function gebaut(o?: Parameters<typeof fluegelhaus>[0]): { p: Bauprojekt; v: Variante; f: ReturnType<typeof fall> } {
  const { f, v, ergebnis: p } = fluegelhaus(o);
  if ('grund' in p) throw new Error(p.grund);
  return { f, p, v: varianteZu(v, p) };
}
