/**
 * Die Volumenstudie als Ganzes: Lage holen, Baurecht bestimmen, Varianten
 * rechnen (docs/smart-architekt.md). Die Oberfläche und das PDF lesen nur
 * dieses Ergebnis.
 *
 * Unter jeder Studie steht, was sie ist: eine Volumenstudie, kein
 * Baugesuch, und auf welchen Grundlagen sie steht.
 */
import type { ZonenRegeln } from '@/lib/machbarkeit';
import { baurecht, baurechtZeilen } from '@/lib/architekt/baurecht';
import { baufeld, seiten } from '@/lib/architekt/baufeld';
import { variante, type VolumenAnnahmen } from '@/lib/architekt/volumen';
import { zusammenlegen } from '@/lib/architekt/geometrie';
import type { Baufeld, Baurecht, Lage, Parzelle, Variante } from '@/lib/architekt/typen';

export const HINWEIS = 'Volumenstudie, ersetzt kein Baugesuch.';

export type Ergebnis = Variante | { art: Variante['art']; titel: string; grund: string };

export interface Volumenstudie {
  lage: Lage;
  recht: Baurecht;
  zeilen: ReturnType<typeof baurechtZeilen>;
  /** Das Baufeld mit den Grundabständen, bevor ein Haus gewählt ist: die grösste Hülle in der Ebene. */
  feld: Baufeld;
  grenze: ReturnType<typeof seiten>;
  /** Realistisch zuerst, dann maximal. */
  varianten: Ergebnis[];
  /** Nachbarn, die an das Grundstück grenzen und dazugenommen werden können: Nummer, amtliche Fläche, gemeinsame Grenze in Metern. */
  nachbarn: { nummer: string; flaeche: number; grenze: number }[];
  /** Die dazugenommenen Parzellen. */
  dazu: string[];
  /** Worauf die Studie steht, für den Satz am Schluss. */
  grundlagen: string[];
  /** Was nicht eingelesen, nicht geladen oder nicht eingerechnet ist. */
  offen: string[];
}

export interface StudieWahl {
  dazu?: string[];
  annahmen?: Partial<VolumenAnnahmen>;
  /** Alle Zonen der Hauptparzelle mit ihrem Anteil (0 bis 1), wo der Zonenplan über die ganze Parzelle gelesen ist. */
  zonen?: { name: string; anteil: number; gerechnet: boolean }[];
}

export function volumenstudie(lage: Lage, zone: ZonenRegeln, kanton: string | null | undefined, gemeinde?: string | null, o: StudieWahl = {}): Volumenstudie {
  const recht = baurecht(zone, kanton, gemeinde);
  const allein = baufeld(lage, recht);
  // Dazu kommt nur, was ans Grundstück grenzt (auch über einen schon dazugenommenen Nachbarn), und jede Parzelle
  // einmal: die Nummern stehen in der Adresse der Seite, dort kann jede stehen.
  const dazu: string[] = [];
  let grundstueck = lage.parzelle.umriss;
  const wunsch = [...new Set(o.dazu ?? [])].map(nr => lage.nachbarn.find(n => n.nummer === nr)).filter((n): n is Parzelle => !!n);
  for (let weiter = true; weiter;) {
    weiter = false;
    for (const n of wunsch) {
      if (dazu.includes(n.nummer)) continue;
      const eins = zusammenlegen([grundstueck, n.umriss]);
      if (eins.length !== 1) continue;
      grundstueck = eins; dazu.push(n.nummer); weiter = true;
    }
  }
  const feld = dazu.length ? baufeld(lage, recht, { dazu }) : allein;

  // Wer angrenzt: aus der Grenze der Parzelle allein, damit die Auswahl beim Ankreuzen nicht springt. Strassen zählen nicht.
  const laenge = new Map<string, number>();
  for (const g of allein.grenze) if (g.art === 'nachbar' && g.nachbar) laenge.set(g.nachbar, (laenge.get(g.nachbar) ?? 0) + g.laenge);
  const nachbarn = [...laenge].filter(([, l]) => l >= 3).map(([nummer, l]) => ({ nummer, flaeche: lage.nachbarn.find(n => n.nummer === nummer)?.flaeche ?? 0, grenze: l }))
    .sort((a, b) => b.grenze - a.grenze);

  // Liegt die Parzelle in mehreren Zonen, zählt für die Ziffer nur ihr Teil in der gerechneten Zone (§ 259 PBG).
  const gerechnet = o.zonen?.find(z => z.gerechnet) ?? null;
  const anteilInZone = gerechnet && gerechnet.anteil < 0.995 ? gerechnet.anteil : 1;
  // Ohne Bodenbedeckung ist nicht erkennbar, wo die Strasse liegt: jede Grenze gälte als Nachbargrenze, die Baulinie
  // fiele weg, und das Haus stünde zu nah an der Strasse (Dietlikerstrasse 50: 616 statt 479 m² Geschossfläche). Dann lieber kein Haus.
  const ohneBoden = lage.boden.length === 0 ? 'Die Bodenbedeckung der Amtlichen Vermessung liess sich nicht laden: ohne sie ist nicht erkennbar, wo die Strasse liegt. Nochmals laden.' : null;
  const varianten: Ergebnis[] = (['realistisch', 'maximal'] as const).map(art => {
    if (ohneBoden) return { art, titel: art === 'realistisch' ? 'Realistisch' : 'Maximal', grund: ohneBoden };
    const v = variante(lage, recht, art, { dazu, annahmen: o.annahmen, anteilInZone });
    if ('grund' in v) return { art, titel: art === 'realistisch' ? 'Realistisch' : 'Maximal', grund: v.grund };
    // Die Sätze der Rechnung nennen Zürcher Paragraphen; in Schwyz gilt für Häuser auf demselben Grundstück § 63 Abs. 3 PBG.
    if (kanton === 'SZ') v.pruefen = v.pruefen.map(t => t.replace('(§ 271 PBG)', '(§ 63 Abs. 3 PBG Schwyz: wie mit Grenze)'));
    return v;
  });

  const grundlagen = kanton === 'SZ' ? [
    `Amtliche Vermessung (geodienste.ch) und Zonenplan des Kantons Schwyz, Stand ${lage.stand.split('-').reverse().join('.')}`,
    recht.erlass ? `${recht.erlass.titel}, ${recht.erlass.stand}` : 'Bauordnung der Gemeinde nicht eingelesen',
    'Planungs- und Baugesetz des Kantons Schwyz (SRSZ 400.100)',
    ...(lage.gelaende.length ? ['Gelände: swissALTI3D, © swisstopo'] : []),
  ] : [
    `Amtliche Vermessung und ÖREB-Kataster des Kantons Zürich, Stand ${lage.stand.split('-').reverse().join('.')}`,
    zone.quelle === 'kanton' ? 'Zonenplan des Kantons Zürich' : 'Zone von Hand oder aus eigener Liste, nicht amtlich',
    recht.erlass ? `${recht.erlass.titel}, Stand ${recht.erlass.stand}${recht.abstaendeGelesen ? '' : ' (Abstände dieser Zone nicht eingelesen)'}` : 'Bauordnung der Gemeinde nicht eingelesen',
    `Planungs- und Baugesetz des Kantons Zürich mit Allgemeiner Bauverordnung, geltende Fassung${recht.fassung === 'neu' ? '' : '; für diese Gemeinde die Baubegriffe in der Fassung bis 28. Februar 2017 (Übergangsbestimmung zur Änderung vom 14. September 2015)'}`,
    ...(lage.gelaende.length ? ['Gelände: swissALTI3D, © swisstopo'] : []),
  ];
  // Die Zone ist an einem Punkt der Hauptparzelle gelesen. Was daneben in einer anderen Zone liegt, weiss die Studie
  // nicht: sie sagt es, statt still mit einer Ziffer über alles zu rechnen (§ 259 PBG zählt nur die Fläche in der Bauzone).
  const prozent = (x: number) => `${Math.max(1, Math.round(x * 100))} %`;
  const zonen = [
    ...(!o.zonen ? ['Die Zone ist an einem Punkt der Parzelle gelesen: liegt ein Teil des Grundstücks in einer anderen Zone, zählt er für die Ziffer nicht gleich (§ 259 PBG). Nicht geprüft.']
      : anteilInZone < 1 ? [`Die Parzelle liegt in mehreren Zonen: ${o.zonen.map(z => `${prozent(z.anteil)} ${z.name}`).join(', ')}. Gerechnet ist «${gerechnet!.name}» mit ihrem Teil der Fläche (${Math.round(lage.parzelle.flaeche * anteilInZone).toLocaleString('de-CH')} m², ${kanton === 'SZ' ? 'anrechenbare Landfläche nach Art. 11 Abs. 2 PBR' : '§ 259 PBG'}); was in den anderen Zonen gebaut werden darf, ist nicht eingerechnet, und das Baufeld ist an der Zonengrenze nicht geschnitten.`]
        : []),
    ...(dazu.length ? [`Die Zone der dazugenommenen ${dazu.length === 1 ? 'Parzelle' : 'Parzellen'} ist nicht geprüft: gerechnet ist die Ziffer der Hauptparzelle auf der ganzen Fläche.`] : []),
  ];
  return { lage, recht, zeilen: baurechtZeilen(recht), feld, grenze: seiten(feld.grenze), varianten, nachbarn, dazu, grundlagen, offen: [...new Set([...recht.offen, ...feld.offen, ...zonen])] };
}

/** Die Variante, die zählt: die realistische, wenn sie sich rechnen lässt. */
export function hauptvariante(s: Volumenstudie): Variante | null {
  return (s.varianten.find(v => !('grund' in v)) as Variante | undefined) ?? null;
}
