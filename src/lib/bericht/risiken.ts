/**
 * Risikotafel des Aui-Berichts (docs/aui-learnings.md, Lücke 4; Regeln 86 bis 89 und 107).
 *
 * Je Risiko Umfang und Wahrscheinlichkeit (gering, mittel, hoch), wie im Erläuterungsbericht S. 20–21. Was nicht
 * geladen ist (Baugrund, Radon), bekommt die Wahrscheinlichkeit «offen», nie eine geschätzte Stufe: ohne Sondierung
 * und ohne Radonkarte weiss die Studie es nicht. Gestuft wird nur nach dem, was die Studie misst (Gelände, Zugang,
 * Lärmseite, Abstände, Vorbehalt).
 */
import type { Variante } from '@/lib/architekt/typen';
import type { Volumenstudie } from '@/lib/architekt/studie';
import type { Bauprojekt } from '@/lib/architekt/projekt/typen';
import type { Sondernutzung } from './sondernutzung';
import { zugangGrenze } from './zugang';

export type Stufe = 'gering' | 'mittel' | 'hoch';
export interface Risiko {
  gruppe: 'Bestand' | 'Baurecht' | 'Abstimmung';
  titel: string;
  umfang: Stufe;
  /** «offen»: nicht abschätzbar, weil die Grundlage fehlt. */
  wahrscheinlichkeit: Stufe | 'offen';
  /** Was die Studie misst, in einem Satz. */
  grund: string;
  massnahme: string;
  quelle: string;
}

const de = (n: number, s = 0) => n.toLocaleString('de-CH', { maximumFractionDigits: s, minimumFractionDigits: s });
const WERT: Record<Stufe | 'offen', number> = { gering: 1, mittel: 2, hoch: 3, offen: 2 };
/** Feuerwehrzufahrt mindestens 3.50 m breit (FKS-Richtlinie Feuerwehrzufahrten, docs/architekt-wissen.md). */
export const ZUFAHRT_MIN = 3.5;
/** Hangschnitt über 3 m ist ein eigener Kostenposten (Regel 107, Erläuterungsbericht S. 8–9). */
export const HANGSCHNITT = 3;

export function risiken(a: { studie: Volumenstudie; variante: Variante | null; projekt: Bauprojekt | null; /** Gestaltungs- und Quartierpläne (sondernutzung.ts). */ sondernutzung?: Sondernutzung | null }): Risiko[] {
  const { studie: s, variante: v, projekt: p } = a;
  const ort = v?.ort ?? null;
  const g = ort?.gelaende ?? null;
  const aus: Risiko[] = [];
  const ug = !!p?.garage?.unterirdisch || !!v?.koerper.some(k => k.geschosse.some(x => x.art === 'unter'));
  const sockel = !!v?.koerper.some(k => k.sockel);
  const hangschnitt = !!g && g.spanne > HANGSCHNITT;

  aus.push({
    gruppe: 'Bestand', titel: 'Baugrund und Grundwasser',
    umfang: hangschnitt || sockel ? 'hoch' : ug ? 'mittel' : 'gering', wahrscheinlichkeit: 'offen',
    grund: g ? `Gelände ${de(g.neigung * 100, 1)} % Gefälle, ${de(g.spanne, 1)} m Höhenunterschied auf dem Grundstück${hangschnitt ? ': Hangschnitt über 3 m, Baugrube mit Sicherung (Nagelwand)' : ''}${ug ? '; mit Untergeschoss' : ''}. Keine Sondierung.` : `Gelände nicht geladen${ug ? '; mit Untergeschoss' : ''}. Keine Sondierung.`,
    massnahme: 'Baugrunduntersuchung durch den Geologen: Tragfähigkeit, Grundwasser, Altlasten',
    quelle: 'Regel 107 (Erläuterungsbericht S. 8–9: Baugrube am Hang, Hangschnitt über 3 m als Kostenposten); Baugrund ohne Sondierung nur Annahme (Machbarkeitsstudie S. 7)',
  });
  aus.push({
    gruppe: 'Bestand', titel: 'Radon',
    umfang: 'gering', wahrscheinlichkeit: 'offen',
    grund: `Radonkarte des Bundes nicht geladen; ${p?.garage?.unterirdisch ? 'Untergeschoss und Tiefgarage im Erdreich' : ug ? 'Untergeschoss im Erdreich' : 'erdberührter Boden des Erdgeschosses'}.`,
    massnahme: 'Radonkarte prüfen; Abdichtung der erdberührten Bauteile gegen Wasser und Radon',
    quelle: 'Regel 107 (Erläuterungsbericht S. 8–9: Abdichtung gegen Wasser und Radon); Regel 9 (Radon als «offen»)',
  });

  const z = zugangGrenze(v, p);
  aus.push(!z
    ? { gruppe: 'Abstimmung', titel: 'Baustellenzufahrt', umfang: 'hoch', wahrscheinlichkeit: 'hoch', grund: 'Keine Strasse und kein Weg am Grundstück gefunden: Hinterlieger.', massnahme: 'Zufahrt über fremden Grund nur mit Zustimmung; Wegrecht im Grundbuch prüfen', quelle: 'Regel 89 (Sporthalle S. 14–15: Privatgrund nur mit Zustimmung)' }
    : z.art === 'weg' || z.laenge < ZUFAHRT_MIN
      ? { gruppe: 'Abstimmung', titel: 'Baustellenzufahrt', umfang: 'mittel', wahrscheinlichkeit: 'mittel', grund: `Zugang ${z.art === 'weg' ? 'nur über einen Weg' : 'an der Strasse'}, ${de(z.laenge, 1)} m Grenze${z.laenge < ZUFAHRT_MIN ? `, unter ${de(ZUFAHRT_MIN, 2)} m Feuerwehrzufahrt` : ''}.`, massnahme: 'Zufahrt für Lastwagen und Kran mit der Gemeinde klären; Varianten prüfen', quelle: `Regel 89 (Sporthalle S. 14–15); Feuerwehrzufahrt ${de(ZUFAHRT_MIN, 2)} m (FKS-Richtlinie Feuerwehrzufahrten)` }
      : { gruppe: 'Abstimmung', titel: 'Baustellenzufahrt', umfang: 'gering', wahrscheinlichkeit: 'gering', grund: `An der Strasse, ${de(z.laenge, 1)} m Grenze.`, massnahme: 'Installationsplatz im Baugesuch zeigen', quelle: 'Regel 89 (Sporthalle S. 14–15)' });

  // Die Studie hält jeden Grenzabstand ein; ein Näherbaurecht brauchte erst eine Variante näher an der Grenze.
  aus.push(s.dazu.length
    ? { gruppe: 'Baurecht', titel: 'Nachbarparzellen', umfang: 'hoch', wahrscheinlichkeit: 'offen', grund: `Gerechnet mit ${s.dazu.length === 1 ? 'der Parzelle' : 'den Parzellen'} ${s.dazu.join(', ')} dazu.`, massnahme: 'Erwerb oder Vertrag mit den Eigentümern; ohne Unterschrift gilt die Parzelle allein', quelle: 'Regel 87 (Erläuterungsbericht S. 20: Risiko gering erst nach Unterschrift)' }
    : { gruppe: 'Baurecht', titel: 'Näherbaurecht', umfang: 'gering', wahrscheinlichkeit: 'gering', grund: 'Alle Grenzabstände sind eingehalten; die Studie braucht kein Näherbaurecht.', massnahme: 'Wer näher an die Grenze will: nur mit schriftlicher Vereinbarung', quelle: 'Regel 87 (Erläuterungsbericht S. 20); Näherbaurecht nur als Variante «mit Nachbarn verhandeln»' });

  if (a.sondernutzung?.verfahren.length) aus.push({ gruppe: 'Baurecht', titel: 'Plan im Verfahren', umfang: 'hoch', wahrscheinlichkeit: 'offen', grund: a.sondernutzung.satz, massnahme: 'Beim Bauamt klären, was er vorsieht und ob er das Projekt schon jetzt einschränkt', quelle: a.sondernutzung.quelle });

  const gewaesser = (v?.baufeld ?? s.feld).abzuege.find(x => /gewässer/i.test(x.titel));
  if (gewaesser) aus.push({ gruppe: 'Baurecht', titel: 'Gewässerraum', umfang: 'mittel', wahrscheinlichkeit: 'gering', grund: `${de(gewaesser.m2)} m² des Grundstücks im Gewässerraum, vom Baufeld abgezogen.`, massnahme: 'Eingedolte Gewässer: Offenlegung mit dem Kanton klären', quelle: `Regel 88 (Sporthalle S. 12–13); ${gewaesser.herkunft.quelle}` });

  const einsprache: Stufe = v?.vorbehalt ? 'hoch' : ort?.laerm != null ? 'mittel' : 'gering';
  aus.push({
    gruppe: 'Abstimmung', titel: 'Einsprachen', umfang: 'mittel', wahrscheinlichkeit: einsprache,
    grund: v?.vorbehalt ? 'Die Variante braucht einen Gestaltungsplan oder eine Arealüberbauung: Bewilligung offen.' : ort?.laerm != null ? 'Strasse am Grundstück: Lärm ist der häufigste Einsprachegrund.' : 'Keine Strasse am Grundstück, alle Abstände eingehalten.',
    massnahme: 'Nachbarn vor dem Baugesuch informieren; die Dauer einer Einsprache ist nicht abschätzbar',
    quelle: 'Regel 86 (Erläuterungsbericht (Dok.) S. 20–21: Einsprache bei Lärm); Regel 83 (Termine «ohne Einsprachen»)',
  });
  return aus.sort((x, y) => WERT[y.umfang] * WERT[y.wahrscheinlichkeit] - WERT[x.umfang] * WERT[x.wahrscheinlichkeit]);
}

/** Die Stufe des Verfahrensrisikos für das Terminband: die Wahrscheinlichkeit einer Einsprache. */
export const verfahrensrisiko = (r: Risiko[]): Stufe => {
  const e = r.find(x => x.titel === 'Einsprachen')?.wahrscheinlichkeit;
  return e && e !== 'offen' ? e : 'mittel';
};
