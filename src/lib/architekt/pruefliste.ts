/**
 * Die Prüfliste oben in der Studie (19. Dezember, Julian nach cubarc.at): sechs
 * Punkte, je erfüllt, nicht erfüllt oder offen, mit Wert und Fundstelle.
 *
 * Sie rechnet nichts Neues: sie liest, was Studie und Bauprojekt schon wissen
 * (Baurecht, Variante, Befunde). Wo die Bauordnung nicht eingelesen ist, steht
 * ein Punkt der Bauordnung als «offen, Annahme» da, nie als erfüllt: der Wert
 * kommt dann aus dem kantonalen Mindestmass oder dem Zonenplan, und ob er für
 * diese Gemeinde gilt, hat niemand gelesen.
 */
import type { Baurecht, Herkunft, Variante } from './typen';
import type { Befund } from './projekt/typen';

export type PruefStand = 'erfuellt' | 'verletzt' | 'offen';
export interface PruefPunkt {
  titel: 'Zone' | 'Grenzabstand' | 'Höhe' | 'Ziffer' | 'Parkplätze' | 'Lift';
  stand: PruefStand;
  /** Offen, weil nur eine Annahme dahinter steht (grau); sonst offen, weil etwas fehlt. */
  annahme: boolean;
  wert: string;
  quelle: string;
}

const de = (n: number, s = 0) => n.toLocaleString('de-CH', { minimumFractionDigits: s, maximumFractionDigits: s });
const q = (h: Herkunft) => (h.art === 'annahme' && /^Annahme\b/.test(h.quelle) ? h.quelle : h.quelle);

export function pruefliste(a: { recht: Baurecht; variante: Variante | null; befunde: Befund[] | null }): PruefPunkt[] {
  const { recht: r, variante: v, befunde } = a;
  // Ohne eingelesene Bauordnung kein Haken an ihren Massen (CLAUDE.md, Auitekt: «nicht eingelesen»).
  const gelesen = !!r.erlass && r.abstaendeGelesen;
  const ohneBzo = (titel: PruefPunkt['titel'], wert: string, quelle: string): PruefPunkt =>
    ({ titel, stand: 'offen', annahme: true, wert, quelle: `Annahme · Bauordnung nicht eingelesen; ${quelle}` });
  const out: PruefPunkt[] = [];

  out.push({ titel: 'Zone', stand: 'erfuellt', annahme: false, wert: `${r.zone || r.kuerzel}${r.kuerzel && r.zone ? ` (${r.kuerzel})` : ''}`, quelle: 'Zonenplan des Kantons' });

  const ga = `${de(r.grundabstand.wert, 1)} m${r.grundabstandGross ? `, gross ${de(r.grundabstandGross.wert, 1)} m` : ''}`;
  if (!gelesen) out.push(ohneBzo('Grenzabstand', ga, q(r.grundabstand.herkunft)));
  else out.push({ titel: 'Grenzabstand', stand: v ? 'erfuellt' : 'offen', annahme: false, wert: v ? `Häuser im Baufeld, ${ga}` : ga, quelle: q(r.grundabstand.herkunft) });

  const hoch = v && v.koerper.length ? Math.max(...v.koerper.map(k => k.hoehe)) : null;
  if (!r.hoehe) out.push({ titel: 'Höhe', stand: 'offen', annahme: !gelesen, wert: hoch != null ? `${de(hoch, 1)} m, kein Höchstmass gelesen` : 'kein Höchstmass gelesen', quelle: 'Bauordnung' });
  else {
    const wert = hoch != null ? `${de(hoch, 1)} von ${de(r.hoehe.wert, 1)} m ${r.hoehe.name}` : `höchstens ${de(r.hoehe.wert, 1)} m ${r.hoehe.name}`;
    if (!gelesen || r.hoehe.herkunft.art === 'annahme') out.push(ohneBzo('Höhe', wert, q(r.hoehe.herkunft)));
    else out.push({ titel: 'Höhe', stand: hoch == null ? 'offen' : hoch <= r.hoehe.wert + 1e-6 ? 'erfuellt' : 'verletzt', annahme: false, wert, quelle: q(r.hoehe.herkunft) });
  }

  if (!r.ziffer || !v || v.ziffer.huelle) {
    out.push({ titel: 'Ziffer', stand: 'offen', annahme: !gelesen, wert: !r.ziffer ? 'die Zone hat keine Ziffer' : 'keine Variante gerechnet', quelle: r.ziffer ? q(r.ziffer.herkunft) : 'Zonenplan des Kantons' });
  } else {
    const e = v.ziffer.art === 'AZ' ? 'm²' : 'm³';
    const wert = `${de(v.ziffer.erreicht)} von ${de(v.ziffer.zulaessig)} ${e}`;
    if (!gelesen) out.push(ohneBzo('Ziffer', wert, q(r.ziffer.herkunft)));
    else out.push({ titel: 'Ziffer', stand: v.ziffer.erreicht <= v.ziffer.zulaessig + 0.5 ? 'erfuellt' : 'verletzt', annahme: false, wert, quelle: q(r.ziffer.herkunft) });
  }

  out.push(ausBefund('Parkplätze', befunde?.find(b => /^Parkplätze/.test(b.regel)) ?? null, 'kein Projekt mit Tiefgarage gezeichnet'));
  out.push(ausBefund('Lift', befunde?.find(b => b.regel === 'Lift') ?? null, 'kein Projekt gezeichnet'));
  return out;
}

/** Ein Befund des Bauprojekts als Punkt; steht nur eine Annahme dahinter, bleibt er offen. */
function ausBefund(titel: PruefPunkt['titel'], b: Befund | null, fehlt: string): PruefPunkt {
  if (!b) return { titel, stand: 'offen', annahme: false, wert: fehlt, quelle: 'Bauprojekt' };
  const wert = `${b.ist}; verlangt ${b.soll}`;
  if (b.quelle.art === 'Annahme') return { titel, stand: 'offen', annahme: true, wert, quelle: b.quelle.text };
  return { titel, stand: b.ok ? 'erfuellt' : 'verletzt', annahme: false, wert, quelle: b.quelle.text };
}
