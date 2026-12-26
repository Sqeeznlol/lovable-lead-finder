/**
 * Fällt eine Abfrage beim Kanton aus, gibt es keinen Bericht, sondern den Namen des Ausfalls und einen Knopf zum Neuladen
 * (26. Dezember; sechste Abnahme: antwortete die Vermessung nicht, druckte er «Hier lässt die Studie kein Haus zu», 18 fast leere Blätter
 * und eine Kaufpreisempfehlung). Was ohne die Abfrage falsch würde, wird nicht gedruckt; was nur fehlt, steht als Hinweis da.
 */
import { LUECKE } from '@/lib/architekt/lage';
import type { Volumenstudie } from '@/lib/architekt/studie';

/** Ohne diese Angaben stünde das Haus womöglich am falschen Ort oder wäre zu gross. */
const BESTIMMEN_DAS_HAUS: [keyof typeof LUECKE, string][] = [
  ['boden', 'Die Bodenbedeckung der Vermessung'], ['liegenschaften', 'Die Nachbarparzellen'], ['baulinien', 'Die Baulinien'], ['einzelobjekte', 'Die unterirdischen Gebäude'],
  ['waldgrenzen', 'Die Waldgrenzen'], ['waldabstand', 'Die Waldabstandslinien'], ['gewaesserabstand', 'Die Gewässerabstandslinien'], ['gewaesserraum', 'Der Gewässerraum'],
];
const NUR_HINWEIS: (keyof typeof LUECKE)[] = ['baulinienProjektiert', 'ueberlagernd', 'ueberlagerndProjektiert', 'quartierplaene', 'grundnutzungProjektiert', 'gelaende'];

/** Was beim Kanton ausgefallen ist: der Titel statt eines Berichts; null: alles da, was das Haus bestimmt. */
export function berichtAusfall(s: Pick<Volumenstudie, 'lage' | 'varianten'>): string | null {
  const fehlt = BESTIMMEN_DAS_HAUS.filter(([k]) => s.lage.luecken.includes(LUECKE[k])).map(([, t]) => t);
  if (fehlt.length) return `${fehlt.length > 1 ? `${fehlt.slice(0, -1).join(', ')} und ${fehlt[fehlt.length - 1]}` : fehlt[0]} ${fehlt.length === 1 && /^Der /.test(fehlt[0]) ? 'liess' : fehlt.length === 1 && /bedeckung/.test(fehlt[0]) ? 'liess' : 'liessen'} sich beim Kanton nicht laden`;
  const v = s.varianten.find((x): x is Extract<typeof x, { grund: string }> => 'grund' in x && !!x.ausfall);
  return v?.ausfall && !s.varianten.some(x => !('grund' in x)) ? v.ausfall.replace(/: hier ist nichts gerechnet$/, '') : null;
}
/** Abfragen, die ausfielen, ohne dass sich das Haus ändert: der Bericht nennt sie und bietet das Neuladen an. */
export const berichtLuecken = (s: Pick<Volumenstudie, 'lage'>): string[] => NUR_HINWEIS.map(k => LUECKE[k]).filter(l => s.lage.luecken.includes(l));

/** Warum es kein Haus gibt, wenn alles geladen ist: die Gründe der Varianten, jeder einmal. */
export const ohneHausGruende = (s: Pick<Volumenstudie, 'varianten'>): string[] => [...new Set(s.varianten.flatMap(x => ('grund' in x && !x.ausfall && !x.laeuft ? [x.grund] : [])))];
