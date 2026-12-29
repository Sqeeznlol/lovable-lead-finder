/**
 * Welches Haus dasteht, während die Studie noch rechnet und danach (28. Dezember 2026).
 *
 * Bis dahin las die Seite bei jedem Zwischenstand neu, was die Wahl in der Adresse bedeutet: mit `&variante=realistisch` sprang sie an der
 * Kehlhofstrasse 22 nach 44 Sekunden ohne ein Wort von 431 auf 433 m², mit `realistisch.doppel.holz` zweimal. Seither merkt sie sich das Haus,
 * nicht nur die Wahl. Nach dem ersten Bild wechselt es nur
 *
 *   durch einen Tipp      die Wahl in der Adresse ist eine andere, und was sie nennt, ist gerechnet;
 *   mit einem Satz        was gewählt ist, rechnete noch (`wartet`): bis es da ist, bleibt das Haus stehen, dann kommt es einmal (`satz`).
 *
 * Ob etwas noch rechnet, nicht geht oder dasteht, sagt nur `wahlStand`: «noch kein Ergebnis» ist nie «geht nicht».
 */
import type { Ergebnis } from '@/components/architekt/plan';
import { FIGUR_NAME, type FigurArt } from '@/lib/architekt/figuren';
import { SZENARIEN } from '@/lib/architekt/projekt/szenarien';
import { gehtNichtAuf, standVon, wahlText, type Stand } from '@/lib/architekt/projekt/stand';
import type { WandArt } from '@/lib/architekt/projekt/wand';

export type Rechnung = Pick<Extract<Ergebnis, { fehler: null }>, 'studie' | 'projekte' | 'szenarien' | 'zeilen' | 'vorlaeufig' | 'fehlt'>;
export const WAND_KURZ: Record<WandArt, string> = { putz: 'Putz', holz: 'Holz', klinker: 'Klinker' };

/** Was die Wahl nennt: gerechnet (auch wenn die Antwort «kein Haus» heisst), noch in Rechnung, oder hier nicht zu haben. */
export function wahlStand(e: Rechnung, wahl: string): 'da' | 'rechnet' | 'nie' {
  const [art, id, wand] = wahl.split('.'), i = e.studie.varianten.findIndex(v => v.art === art), v = e.studie.varianten[i];
  if (!v) return 'nie';
  if ('grund' in v) return v.laeuft ? 'rechnet' : 'da';
  const sz = e.szenarien[i];
  if (!id || !sz) return 'da';
  const s = sz.szenarien.find(x => x.id === id);
  if (!s) return sz.laeuft === 'varianten' ? 'rechnet' : 'nie';
  return !wand || s.fassaden.some(f => f.art === wand) ? 'da' : sz.laeuft ? 'rechnet' : 'nie';
}

/** Ganz ausgeschrieben, was ein Stand zeigt: Variante, Szenario und Aussenwand. */
export const hausText = (s: Stand) => wahlText(s.basis.art, s.szenario?.id, s.fassade?.art);
/** Ob feststeht, was empfohlen ist. In den Quartiererhaltungszonen erst am Schluss: dort entscheidet der Grundriss mit. */
export const empfehlungSteht = (e: Rechnung) => !e.vorlaeufig || e.fehlt === 'waende';

export interface Gezeigt {
  /** Parzelle und Nachbarn, zu denen es gehört: eine andere Frage beginnt von vorn. */
  frage: string;
  /** Die Wahl in der Adresse, wie sie zuletzt gelesen wurde. */
  wahl: string | null;
  /** Das Haus, das dasteht (`hausText`); null, solange noch keines da ist. */
  haus: string | null;
  /** Was die Adresse nennt, rechnet noch. */
  wartet: boolean;
  /** Es stand schon da, bevor eine Empfehlung feststand, und niemand hat genau dieses gewählt. */
  erstes: boolean;
  /** «da»: das Gewählte ist nachgekommen und steht jetzt hier. «nie»: es gibt es hier nicht. */
  satz: 'da' | 'nie' | null;
  /** Quartiererhaltungszonen: die Hauptnutzfläche, mit der dieses Haus zuerst dastand, bevor der Grundriss gezeichnet war. */
  geschaetzt: number | null;
}

/** Die Hauptnutzfläche des Hauses einer Quartiererhaltungszone, solange nur das Volumen gerechnet ist. */
function geschaetzt(e: Rechnung, s: Stand): number | null {
  if (!e.vorlaeufig || !s.variante?.planKoerper) return null;
  const z = e.zeilen[e.studie.varianten.indexOf(s.basis)];
  return z ? null : s.variante.hnf;
}

/** Der nächste Stand; derselbe Gegenstand, wenn sich nichts ändert. */
export function naechstes(v: Gezeigt | null, ein: { frage: string; wahl: string | null; e: Rechnung | null }): Gezeigt | null {
  const { frage, wahl, e } = ein;
  if (!e) return v;
  const lage = wahl ? wahlStand(e, wahl) : 'da';
  const zeigen = (w: string | null, mehr: Partial<Gezeigt> = {}): Gezeigt => {
    const s = standVon(e, w);
    // Ohne Haus und ohne Antwort («rechnet noch») steht nichts da, das später stehen bleiben müsste.
    const haus = s && !('grund' in s.basis && s.basis.laeuft) && (s.variante || !e.vorlaeufig || w) ? hausText(s) : null;
    // Wer genau dieses Haus nennt, dem sagt kein Satz «das zuerst fertig war»; ein Tipp auf das, was schon dasteht, ändert daran nichts.
    const genannt = !!w && (w.includes('.') || w === haus), wieVorher = !!v && v.frage === frage && !!haus && v.haus === haus;
    return { frage, wahl, haus, wartet: false, erstes: !empfehlungSteht(e) && (wieVorher ? v.erstes : !genannt), satz: null, geschaetzt: s && haus ? geschaetzt(e, s) : null, ...mehr };
  };
  if (!v || v.frage !== frage || !v.haus) return gleich(v, lage === 'da' ? zeigen(wahl) : lage === 'rechnet' ? zeigen(null, { wartet: true }) : zeigen(wahl, { satz: 'nie' }));
  if (v.wahl !== wahl) return lage === 'da' ? zeigen(wahl) : { ...v, wahl, wartet: lage === 'rechnet', satz: lage === 'nie' ? 'nie' : null };
  if (v.wartet && lage !== 'rechnet') return lage === 'nie' ? { ...v, wartet: false, satz: 'nie' } : zeigen(wahl, { satz: 'da', erstes: false });
  // Dieselbe Frage neu gerechnet (Nachbarn neu gemessen), und das Haus gibt es nicht mehr: dann das nächste dazu.
  return wahlStand(e, v.haus) === 'nie' ? zeigen(v.haus, { satz: 'nie' }) : v;
}
const gleich = (a: Gezeigt | null, b: Gezeigt): Gezeigt => (a && (Object.keys(b) as (keyof Gezeigt)[]).every(k => a[k] === b[k]) ? a : b);

/** Die empfohlene Variante, wenn das Haus, das zuerst dastand, eine andere ist; sonst null. */
export function andereEmpfehlung(e: Rechnung, g: Gezeigt): Stand | null {
  if (!g.erstes || !g.haus || !empfehlungSteht(e)) return null;
  const s = standVon(e);
  if (!s?.variante || hausText(s) === g.haus) return null;
  return (s.szenario ? s.szenarien!.empfohlen === s.szenario.id : !gehtNichtAuf(e) && !s.variante.vorbehalt) ? s : null;
}

/** «Mit dem Grundriss sind es …»: die Fläche des Hauses, das schon dastand, hat sich geändert; sonst null. */
export function andereFlaeche(e: Rechnung, g: Gezeigt): { vorher: number; jetzt: number } | null {
  if (g.geschaetzt == null || !g.haus) return null;
  const s = standVon(e, g.haus), z = s ? e.zeilen[e.studie.varianten.indexOf(s.basis)] : null;
  if (!s?.variante || !z) return null;
  const jetzt = 'grund' in z ? s.variante.hnf : z.hnf;
  return Math.round(jetzt) === Math.round(g.geschaetzt) ? null : { vorher: g.geschaetzt, jetzt };
}

/** Wie die Wahl heisst: «Maximal», «Doppelhaus», «Doppelhaus» mit Aussenwand Holz. */
export function wahlName(e: Rechnung, wahl: string): string {
  const [art, id, wand] = wahl.split('.'), i = e.studie.varianten.findIndex(v => v.art === art), variante = e.studie.varianten[i]?.titel ?? art;
  if (!id) return `«${variante}»`;
  const name = e.szenarien[i]?.szenarien.find(s => s.id === id)?.name ?? SZENARIEN.find(s => s.id === id)?.name ?? FIGUR_NAME[id as FigurArt] ?? id;
  return `«${name}»${wand ? ` mit Aussenwand ${WAND_KURZ[wand as WandArt] ?? wand}` : ''}${art === 'realistisch' ? '' : ` in der Variante «${variante}»`}`;
}
/** Warum es die Wahl hier nicht gibt, soweit die Studie es weiss. */
export function warumNie(e: Rechnung, wahl: string): string | null {
  const [art, id] = wahl.split('.'), i = e.studie.varianten.findIndex(v => v.art === art);
  return e.szenarien[i]?.nichtErreicht.find(x => x.id === id)?.grund ?? null;
}

/**
 * Was der Lageplan beim Bestand sagt, wenn kein Neubau gezeichnet ist. «Kein Platz» steht nur da, wo die Rechnung es sagt: bis zum 28. Dezember 2026
 * stand es an der Kehlhofstrasse 22 während des Rechnens 28 Sekunden lang unter dem Plan, danach hatte das Haus 447 m².
 */
export function ohneNeubau(e: Rechnung, basis: Stand['basis'], rechnet: boolean): string {
  if (rechnet || ('grund' in basis && basis.laeuft)) return 'Bestand; ob ein Neubau Platz hat, rechnet die Studie noch';
  if ('grund' in basis && (basis.offen || basis.ausfall)) return 'Bestand; ob ein Neubau Platz hat, ist offen';
  if (e.studie.varianten.some(v => !('grund' in v))) return 'Bestand; in dieser Variante ist kein Neubau gezeichnet';
  return 'Bestand, bleibt: ein Neubau hat hier keinen Platz';
}
