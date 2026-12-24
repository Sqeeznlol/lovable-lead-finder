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
import { DENKMAL_UMKREIS, ISOS_RAHMEN, type Kernzone, type SchutzDaten } from './schutz';

export type PruefStand = 'erfuellt' | 'verletzt' | 'offen';
export interface PruefPunkt {
  titel: 'Zone' | 'Ortsbild und Schutz' | 'Grenzabstand' | 'Höhe' | 'Ziffer' | 'Parkplätze' | 'Lift';
  stand: PruefStand;
  /** Offen, weil nur eine Annahme dahinter steht (grau); sonst offen, weil etwas fehlt. */
  annahme: boolean;
  wert: string;
  quelle: string;
}

const de = (n: number, s = 0) => n.toLocaleString('de-CH', { minimumFractionDigits: s, maximumFractionDigits: s });
const q = (h: Herkunft) => (h.art === 'annahme' && /^Annahme\b/.test(h.quelle) ? h.quelle : h.quelle);

export function pruefliste(a: { recht: Baurecht; variante: Variante | null; befunde: Befund[] | null; kernzone?: Kernzone | null; schutz?: SchutzDaten | null }): PruefPunkt[] {
  const { recht: r, variante: v, befunde, kernzone: k } = a;
  // Ein im Kernzonenplan bezeichnetes Gebäude: Höhe und Ziffer gelten nur für Neubauten, der Neubau ist hier nicht
  // zugelassen (Bergstrasse 12, Stäfa: vorher «erfüllt» an einem Neubau, den die Bauordnung ausschliesst).
  const nurBestand = !!k?.bezeichnet;
  const nurNeubau = (p: PruefPunkt): PruefPunkt => (!nurBestand || p.stand === 'offen' && !p.annahme ? p
    : { ...p, stand: 'offen', annahme: false, wert: `${p.wert}; gilt nur für Neubauten, das bezeichnete Gebäude behält sein Profil` });
  // Ohne eingelesene Bauordnung kein Haken an ihren Massen (CLAUDE.md, Auitekt: «nicht eingelesen»).
  const gelesen = !!r.erlass && r.abstaendeGelesen;
  const ohneBzo = (titel: PruefPunkt['titel'], wert: string, quelle: string): PruefPunkt =>
    ({ titel, stand: 'offen', annahme: true, wert, quelle: `Annahme · Bauordnung nicht eingelesen; ${quelle}` });
  const out: PruefPunkt[] = [];

  const zone = `${r.zone || r.kuerzel}${r.kuerzel && r.zone ? ` (${r.kuerzel})` : ''}`;
  const art4 = k?.regeln?.regeln.find(x => x.art === 'bezeichnet');
  if (k?.bezeichnet) out.push({ titel: 'Zone', stand: v ? 'verletzt' : 'offen', annahme: false,
    wert: `${zone}; das Haus ist im Kernzonenplan bezeichnet: nur Umbau oder Ersatzbau im bisherigen Profil${v ? ', der Neubau der Studie ist so nicht zugelassen' : ''}`,
    quelle: `ÖREB-Kataster: ${k.bezeichnet.text}${art4 ? `; Bauordnung ${art4.fundstelle}` : ''}` });
  else if (k?.kernzone) out.push({ titel: 'Zone', stand: 'offen', annahme: false,
    wert: `${zone}; Kernzone: Typologie, Dach und Einordnung wie in der Umgebung, Bewilligung offen`,
    quelle: `Zonenplan des Kantons${k.kernzonenplan ? `; ÖREB-Kataster: ${k.kernzonenplan.text}` : ''}` });
  else out.push({ titel: 'Zone', stand: 'erfuellt', annahme: false, wert: zone, quelle: 'Zonenplan des Kantons' });
  out.push(ortsbild(k ?? null, a.schutz ?? null));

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
  // Alles ausser Zone und Ortsbild misst den gezeichneten Neubau; beim bezeichneten Gebäude ist er nicht zugelassen,
  // also darf auch kein Grenzabstand oder Lift an ihm einen Haken bekommen (Gegenprüfung 24. Dezember, Stäfa).
  for (let i = 0; i < out.length; i++) if (out[i].titel !== 'Zone' && out[i].titel !== 'Ortsbild und Schutz') out[i] = nurNeubau(out[i]);
  return out;
}

/** Ein Befund des Bauprojekts als Punkt; steht nur eine Annahme dahinter, bleibt er offen. */
function ausBefund(titel: PruefPunkt['titel'], b: Befund | null, fehlt: string): PruefPunkt {
  if (!b) return { titel, stand: 'offen', annahme: false, wert: fehlt, quelle: 'Bauprojekt' };
  const wert = `${b.ist}; verlangt ${b.soll}`;
  if (b.quelle.art === 'Annahme') return { titel, stand: 'offen', annahme: true, wert, quelle: b.quelle.text };
  return { titel, stand: b.ok ? 'erfuellt' : 'verletzt', annahme: false, wert, quelle: b.quelle.text };
}

/**
 * Ortsbild und Schutz: nie ein Haken. Bund und Kanton führen das ISOS nur als Punkt und die Denkmalschutzobjekte nur
 * als Liste; das kommunale Inventar ist nicht öffentlich. Was gefunden ist, steht da, abgeklärt ist es erst bei
 * Gemeinde und Denkmalpflege.
 */
function ortsbild(k: Kernzone | null, s: SchutzDaten | null): PruefPunkt {
  const teile: string[] = [], quellen: string[] = [];
  if (!s) return { titel: 'Ortsbild und Schutz', stand: 'offen', annahme: true, wert: 'ISOS und Denkmalschutz nicht abgefragt', quelle: 'Annahme · bei Gemeinde und Denkmalpflege nachfragen' };
  if (s.ortsbilder == null) teile.push('ISOS nicht erreichbar');
  else if (s.ortsbilder.length) teile.push(`ISOS ${s.ortsbilder.map(o => `«${o.titel}» (Nr. ${o.nummer}${o.abstand != null ? `, Mittelpunkt ${o.abstand.toLocaleString('de-CH')} m entfernt` : ''})`).join(', ')}; Gebiet und Erhaltungsziel nur im Aufnahmeplan`);
  else teile.push(`kein ISOS-Ortsbild im Umkreis von ${(ISOS_RAHMEN / 1000).toLocaleString('de-CH')} km`);
  if (s.ortsbilder != null) quellen.push('Bundesinventar ISOS (api3.geo.admin.ch)');
  if (s.denkmaeler == null) teile.push('Denkmalschutzobjekte nicht erreichbar');
  else {
    const auf = s.denkmaeler.filter(d => d.abstand === 0);
    const nah = s.denkmaeler.filter(d => d.abstand > 0);
    teile.push(auf.length ? `Denkmalschutzobjekt auf der Parzelle (${auf.map(d => d.strasse).join(', ')})` : 'das Haus steht nicht im Datensatz der Denkmalschutzobjekte');
    // «-» im Feld Schutz: inventarisiert, aber ohne Schutzvermerk (Goethestrasse 8 in Stäfa).
    const geschuetzt = nah.filter(d => d.schutz && d.schutz !== '-').length;
    if (nah.length) teile.push(`${nah.length} Objekte des Datensatzes bis ${DENKMAL_UMKREIS} m, ${geschuetzt} davon mit Schutzvermerk, das nächste ${nah[0].strasse}, ${nah[0].abstand} m von der Grenze`);
    quellen.push('Denkmalschutzobjekte des Kantons (ogd-0368)');
  }
  if (k?.kernzone) teile.push('kommunales Inventar bei der Gemeinde erfragen');
  return { titel: 'Ortsbild und Schutz', stand: 'offen', annahme: false, wert: teile.join('; '), quelle: quellen.join('; ') || 'nicht erreichbar' };
}
