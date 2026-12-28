/**
 * Wohnen im Hanggeschoss: ein Untergeschoss, das talseitig frei liegt und bergseitig im Hang steckt (27. Dezember 2026, Abnahme: «am Hang
 * steht das Haus auf einem Keller, talseitig eine 4.6 bis 5.8 m hohe blinde Wand»).
 *
 * Das Gesetz selbst will sie nicht: § 293 Abs. 1 PBG, «Nicht anrechenbare Untergeschosse dürfen höchstens 1,5 m über dem gestalteten Boden in
 * Erscheinung treten» (gelesen in der Fassung mit den 32 alten Paragraphen im Anhang; § 293 steht nicht darunter und gilt für beide).
 * Anrechenbar ist es mit Wohn- oder Arbeitsräumen (§ 276 Abs. 1). Es zählt dann als Geschoss: erlaubt, wo die Zone ein anrechenbares
 * Untergeschoss kennt, wo sie die Geschosse nicht zählt, oder anstelle eines Vollgeschosses (§ 276 Abs. 2 PBG). Was die Bauordnung dazu
 * verlangt, steht in ihrer Datei (`huelle.hang`); ohne sie gilt es als nicht gelesen, und die Studie plant keines.
 */
import type { Baurecht } from '@/lib/architekt/typen';

/** So viel darf ein Keller ohne Wohnräume über dem gestalteten Boden stehen, Meter (§ 293 Abs. 1 PBG). */
export const KELLER_SICHTBAR = 1.5;
export const KELLER_QUELLE = '§ 293 Abs. 1 PBG: nicht anrechenbare Untergeschosse höchstens 1.5 m über dem gestalteten Boden, Haus- und Kellerzugänge ausgenommen (Abs. 2)';

const de = (n: number, s = 0) => n.toLocaleString('de-CH', { maximumFractionDigits: s });

export interface HangUrteil { ok: boolean; /** Höchstens so viel Fläche für Wohnräume, m². */ hoechstens: number; satz: string }

/**
 * Darf im Untergeschoss gewohnt werden? `mittel`: der Erdgeschossboden über dem gewachsenen Boden, im Mittel um das Haus; `hoehe`: Höhe des
 * Untergeschosses; `vollM2`: Fläche des Vollgeschosses darüber.
 */
export function hangUrteil(recht: Partial<Pick<Baurecht, 'hang' | 'untergeschosse' | 'vollgeschosse'>> | null | undefined, o: { vollgeschosse: number; mittel: number; hoehe: number; vollM2: number }): HangUrteil {
  const h = recht?.hang, nein = (satz: string): HangUrteil => ({ ok: false, hoechstens: 0, satz });
  if (!h) return nein('was die Bauordnung zu Wohnungen im Untergeschoss sagt, ist nicht gelesen');
  const q = h.herkunft.quelle, frei = !!h.darf.nutzungFrei, zaehlt = (recht?.untergeschosse?.wert ?? 0) >= 1, ersetzt = !!recht?.vollgeschosse && o.vollgeschosse < recht.vollgeschosse.wert;
  if (!frei && !zaehlt && !ersetzt) return nein(`die Zone kennt kein anrechenbares Untergeschoss, und alle ${recht?.vollgeschosse?.wert ?? ''} Vollgeschosse sind gebraucht (§ 276 Abs. 2 PBG)`.replace('  ', ' '));
  const unter = o.mittel < o.hoehe / 2;
  if (h.darf.lage === 'unter' && !unter) return nein(`es läge mehrheitlich über dem gewachsenen Boden (im Mittel ${de(o.mittel, 1)} von ${de(o.hoehe, 1)} m), dann nur ohne Dachgeschoss (${q})`);
  if (h.darf.lage === 'ueber' && unter) return nein(`es läge mehrheitlich unter dem gewachsenen Boden (im Mittel nur ${de(o.mittel, 1)} von ${de(o.hoehe, 1)} m darüber), dort sind Wohnungen nicht erlaubt (${q})`);
  const hoechstens = h.darf.anteil != null && unter ? h.darf.anteil * o.vollM2 : Infinity;
  return { ok: true, hoechstens, satz: `${frei ? 'die Bauordnung zählt die Geschosse nicht' : zaehlt ? 'die Zone lässt ein anrechenbares Untergeschoss zu' : 'es steht anstelle eines Vollgeschosses (§ 276 Abs. 2 PBG)'}${Number.isFinite(hoechstens) ? `, höchstens ${de(hoechstens)} m² Wohnräume` : ''} (${q})` };
}
