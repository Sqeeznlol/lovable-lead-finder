/**
 * Der abweichende Wohnanteil (Kloten, Fluglärm). Bis zum 26. Dezember 2026 plante die Studie an der Lindengartenstrasse 6 nur Wohnungen,
 * 765 m² anrechenbar; der Zonenplan lässt dort zum Wohnen 77 % der höchstens möglichen Ausnützung zu, das sind 667 m². Eine Regel, die
 * im ÖREB-Kataster steht und die niemand las.
 *
 * Der Kataster führt die Zahl im Text der Festlegung: «Abw Wohnanteil gem.Art.16/18 BZO (min.0%/max.77%)». Worauf sie sich bezieht, sagt
 * die Bauordnung: Art. 18 Abs. 4 BZO Kloten, «Der maximale Wohnanteil bezieht sich auf die maximal mögliche Ausnützung.» Gemessen wird
 * darum an der anrechenbaren Fläche (§ 255 PBG): Wohnen in Attika- und Dachgeschossen, die nicht zur Ausnützung zählen, steht daneben und
 * ist mit dem Bauamt zu klären. Der Rest der Ziffer darf Gewerbe sein; der maximale Gewerbeanteil entfällt dort (Abs. 5).
 */
import { hausName } from './projekt/namen';
import type { Bzo } from '@/lib/bzo';
import type { Baukoerper, Baurecht, Festlegung, Nutzung } from '@/lib/architekt/typen';

const de = (n: number) => Math.round(n).toLocaleString('de-CH');

/** Wohnanteil aus den Festlegungen in Kraft; null, wo keine steht. Von mehreren gilt die engere. */
export function wohnanteilLesen(festlegungen: Pick<Festlegung, 'text' | 'anteil' | 'rechtsstatus' | 'dokument'>[], b: Pick<Bzo, 'gemeinde' | 'url' | 'wohnanteil'> | null): Baurecht['wohnanteil'] {
  let min: number | null = null, max: number | null = null, text = '';
  for (const f of festlegungen) {
    if (!/wohnanteil/i.test(f.text) || (f.rechtsstatus && f.rechtsstatus !== 'inKraft') || (f.anteil != null && f.anteil < 0.05)) continue;
    const zahl = (was: string) => { const m = new RegExp(`${was}\\.?\\s*(\\d+(?:[.,]\\d+)?)\\s*%`, 'i').exec(f.text); return m ? Number(m[1].replace(',', '.')) / 100 : null; };
    const lo = zahl('min'), hi = zahl('max');
    if (lo == null && hi == null) continue;
    if (lo) min = Math.max(min ?? 0, lo);
    if (hi != null && hi < 1) max = Math.min(max ?? 1, hi);
    text = f.text;
  }
  if (min == null && max == null) return null;
  return { min, max, herkunft: { art: 'amtlich', quelle: `ÖREB-Kataster: «${text}»${b?.wohnanteil ? `; Bauordnung ${b.gemeinde}, ${b.wohnanteil.fundstelle}` : '; worauf er sich bezieht, ist nicht gelesen: angenommen die höchstens mögliche Ausnützung'}`, ...(b?.wohnanteil ? { url: b.url } : {}) } };
}

/**
 * Was die Variante davon braucht und wo das Gewerbe steht: im Erdgeschoss, und reicht es nicht, im Geschoss darüber. Null ohne Grenze.
 * `zulaessig`: die höchstens mögliche Ausnützung mit dem Bonus, der gerechnet ist, m².
 */
export function nutzungFuer(recht: Pick<Baurecht, 'wohnanteil' | 'ziffer'>, zulaessig: number, erreicht: number, koerper: Pick<Baukoerper, 'geschosse' | 'erschliessung'>[]): Nutzung | null {
  const w = recht.wohnanteil;
  if (w?.max == null || recht.ziffer?.art !== 'AZ' || recht.ziffer.grundflaeche) return null;
  const wohnenHoechstens = w.max * zulaessig, gewerbe = Math.max(0, erreicht - wohnenHoechstens), jeGeschoss: Nutzung['jeGeschoss'] = [];
  let rest = gewerbe;
  const hoehen = [...new Set(koerper.flatMap(k => k.geschosse.filter(g => g.art === 'voll').map(g => g.von)))].sort((a, b) => a - b);
  for (const von of hoehen) koerper.forEach((k, haus) => {
    const g = k.geschosse.find(x => x.art === 'voll' && x.von === von);
    if (!g || rest <= 0.5) return;
    const m2 = Math.min(rest, g.anrechenbar);
    jeGeschoss.push({ haus, geschoss: g.name, m2, ganz: m2 > g.anrechenbar - 0.5 });
    rest -= m2;
  });
  const wo = jeGeschoss.map(x => `${de(x.m2)} m² im ${x.geschoss}${koerper.length > 1 ? ` von ${hausName(koerper, x.haus)}` : ''}`).join(' und ');
  return {
    wohnenHoechstens, wohnen: erreicht - gewerbe, gewerbe, jeGeschoss, herkunft: w.herkunft,
    satz: `Zum Wohnen höchstens ${de(w.max * 100)} % der möglichen Ausnützung: ${de(wohnenHoechstens)} von ${de(zulaessig)} m².${gewerbe > 0.5 ? ` Der Rest ist Gewerbe oder Büro: mindestens ${wo}.` : ''}`,
  };
}
