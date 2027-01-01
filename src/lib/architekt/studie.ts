/**
 * Die Volumenstudie als Ganzes: Lage holen, Baurecht bestimmen, Varianten
 * rechnen (docs/smart-architekt.md). Die Oberfläche und das PDF lesen nur
 * dieses Ergebnis.
 *
 * Unter jeder Studie steht, was sie ist: eine Volumenstudie, kein
 * Baugesuch, und auf welchen Grundlagen sie steht.
 */
import type { ZonenRegeln } from '@/lib/machbarkeit';
import type { Hausform } from '@/lib/architekt/projekt/hausform';
import { baurecht, baurechtZeilen } from '@/lib/architekt/baurecht';
import { baufeld, seiten } from '@/lib/architekt/baufeld';
import { VARIANTE_TITEL, variante, type VolumenAnnahmen, type VolumenWahl } from '@/lib/architekt/volumen';
import { vereint, zusammenlegen, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import type { Baufeld, Baurecht, Lage, OhneHaus, Parzelle, Sperrflaeche, Variante } from '@/lib/architekt/typen';
import { LUECKE } from '@/lib/architekt/lage';
import { ausgewogenste, bewerten } from '@/lib/architekt/bewertung';
import { neigungGrundstueck, strengeres } from '@/lib/architekt/vorwirkung';
import { szText, VERDICHTET_PLUS, VERDICHTET_VORBEHALT } from '@/lib/architekt/schwyz';

/** Warum ohne Nachbarparzellen nicht gerechnet wird; die Seite bietet dazu «Nochmals laden» an. */
export const OHNE_NACHBARN = 'Die Nachbarparzellen liessen sich beim Kanton nicht laden: ohne sie ist nicht bekannt, zu wem welcher Abstand gilt und wer angebaut hat. Nochmals laden.';
export const RECHNET_NOCH = 'Diese Variante rechnet noch …';
export const HINWEIS = 'Volumenstudie, ersetzt kein Baugesuch.';

export type Ergebnis = Variante | ({ art: Variante['art']; titel: string } & OhneHaus);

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
  /** Ob das Projekt nach den Nachbarn ein Schrägdach bekommt (hausform.ts): sein Kniestock zählt an die Höhe. */
  schraegdach?: boolean;
  /** Dach und Neigung aus den Nachbarn: der Raum unter dem Dach zählt zur Baumasse (baumasse.ts). */
  hausform?: Hausform | null;
  /** Nur diese Variante rechnen; die übrigen stehen als «rechnet noch» da (je Variante ein Programmteil, rechnen.ts). */
  nur?: Variante['art'];
  /** Quartiererhaltungszonen: das so vielte Haus mit einer anderen Form (huelle-q.ts). */
  form?: number;
  /** Auch versetzte Häuser und Flügel suchen (formen.ts, `Variante.formen`): kostet Sekunden, darum nur im eigenen Programmteil (plan.ts). */
  formen?: true;
  /** Alle Zonen der Hauptparzelle mit ihrem Anteil (0 bis 1), wo der Zonenplan über die ganze Parzelle gelesen ist. */
  zonen?: { name: string; anteil: number; gerechnet: boolean; regeln?: ZonenRegeln; umriss?: Flaeche }[];
}

/** Ab diesem Anteil an der Parzelle rechnet die Studie eine weitere Bauzone mit eigenem Baufeld (Schwyz). */
const ZONE_AB = 0.05;
/** Ab dieser Nutzung der Ziffer ohne Bonus rechnet die Studie das Haus mit Familienbonus. */
const FAMILIE_AB = 0.97;
/** Zonengrenzabstand für Hauptbauten (§ 67a Abs. 1 PBG Schwyz); das PBR Lachen weicht nicht ab (§ 68 Abs. 1 PBG). */
export const ZONENGRENZE_SZ = 1.5;
const RESERVE = 0.1;


/**
 * Eine Schwyzer Parzelle in mehreren Bauzonen: jede Zone mit ihrem eigenen Recht, ihrer Ziffer auf ihrem Teil der
 * Fläche (Art. 11 Abs. 2 PBR Lachen) und ihrem Baufeld, geschnitten an der Zonengrenze mit 1.50 m (§ 67a Abs. 1 PBG).
 * Die Häuser der grösseren Zone stehen zuerst; die der nächsten halten zu ihnen die Summe beider Grenzabstände
 * (§ 63 Abs. 1 und 3 PBG). Die Varianten sind die Summe der Zonen.
 */
type SzTeil = { regeln: ZonenRegeln; anteil: number; umriss: Flaeche; recht: Baurecht };

/** Die Grenzen der anderen Zonen als Sperrflächen mit 1.50 m (§ 67a Abs. 1 PBG Schwyz). */
function zonengrenzen(t: SzTeil, teile: SzTeil[]): Sperrflaeche[] {
  return teile.filter(x => x !== t).map(x => ({
    // 10 cm Reserve: die Rechtecksuche lässt eine Ecke bis gut 5 cm über das Baufeld ragen (gemessen an Parzelle 151:
    // 1.44 m statt 1.50 m); das Gesetz verlangt die 1.50 m ganz.
    art: 'zone', text: `Zonengrenze zur ${x.recht.zone || x.recht.kuerzel} (1.50 m)`, umriss: x.umriss, abstand: ZONENGRENZE_SZ + RESERVE, dokument: null,
    quelle: '§ 67a Abs. 1 PBG Schwyz: Zonengrenzabstand für Hauptbauten 1.50 m',
  }));
}

/** Das Baufeld vor den Häusern, je Zone an der Zonengrenze geschnitten, zusammen gezeigt. */
function feldJeZone(lage: Lage, teile: SzTeil[]): Baufeld {
  const felder = teile.map(t => baufeld({ ...lage, sperrflaechen: [...lage.sperrflaechen, ...zonengrenzen(t, teile)] }, t.recht));
  const f = felder[0];
  return { ...f, flaeche: vereint(...felder.map(x => x.flaeche)), m2: felder.reduce((s, x) => s + x.m2, 0),
    abzuege: [...new Map(felder.flatMap(x => x.abzuege).map(x => [x.titel, x])).values()], offen: [...new Set(felder.flatMap(x => x.offen))] };
}

/**
 * Erst die eine, dann die andere Zone: die Häuser der zweiten halten den Gebäudeabstand zu denen der ersten (§ 63 PBG).
 * Darum werden beide Reihenfolgen gerechnet und die mit mehr Fläche innerhalb der Aussenwand genommen (an Parzelle 151
 * nahmen die W2-Häuser der WG3 sonst das Land an der Zonengrenze: Baufeld 382 statt 682 m²).
 */
function jeZoneSz(lage: Lage, teile: SzTeil[], art: Variante['art'], o: StudieWahl): Variante | { grund: string } {
  const a = jeZoneSzReihe(lage, teile, art, o);
  if (teile.length < 2) return a;
  const b = jeZoneSzReihe(lage, [...teile].reverse(), art, o);
  if ('grund' in b) return a;
  if ('grund' in a || b.innen > a.innen + 0.5) {
    // Die Teile stehen in der Reihenfolge der Zonen, wie sie die Seite kennt (grösste zuerst).
    b.teile = [...(b.teile ?? [])].reverse();
    return b;
  }
  return a;
}

function jeZoneSzReihe(lage: Lage, teile: SzTeil[], art: Variante['art'], o: StudieWahl): Variante | { grund: string } {
  const ergebnisse: { t: typeof teile[number]; v: Variante | { grund: string } }[] = [];
  const gesetzt: { ring: Punkt[]; abstand: number }[] = [];
  let richtung: number | null = null;
  for (const t of teile) {
    const andere = zonengrenzen(t, teile);
    const eigen = Math.max(t.recht.grundabstand.wert, t.recht.grundabstandGross?.wert ?? 0);
    const haeuser: Sperrflaeche[] = gesetzt.map(h => ({
      art: 'zone', text: 'Gebäudeabstand zu den Häusern der anderen Zone', umriss: [[h.ring]], abstand: h.abstand + eigen + RESERVE, dokument: null,
      quelle: '§ 63 Abs. 1 und 3 PBG Schwyz: Summe der Grenzabstände, wie wenn eine Grenze dazwischen läge (grosser Abstand angenommen)',
    }));
    const lageT: Lage = { ...lage, sperrflaechen: [...lage.sperrflaechen, ...andere, ...haeuser] };
    const wahl = { dazu: [], annahmen: o.annahmen, schraegdach: o.schraegdach, hausform: o.hausform, anteilInZone: t.anteil, ...(art === 'verdichtet' ? { zifferPlus: VERDICHTET_PLUS } : {}) };
    // Eine Parzelle, eine Ordnung (Jury zu c50fbe6, Befund 3: «die WG3-Zeile steht auf 21°, die W2-Häuser auf 12°»): die
    // Häuser der weiteren Zonen stehen parallel oder rechtwinklig zu denen der ersten. Frei gedreht nur, wenn die Ordnung
    // mehr als 5 % der Ziffer dieser Zone kostet; das steht dann mit dem Verlust als Satz da.
    let v = variante(lageT, t.recht, art, { ...wahl, ...(richtung != null ? { richtung } : {}) });
    if (richtung != null) {
      const frei = variante(lageT, t.recht, art, wahl);
      const bindung = 'grund' in v ? Infinity : v.ziffer.zulaessig - v.ziffer.erreicht;
      if (!('grund' in frei) && frei.ziffer.zulaessig - frei.ziffer.erreicht < bindung - frei.ziffer.zulaessig * 0.05) {
        const verlust = Number.isFinite(bindung) ? Math.round(bindung - (frei.ziffer.zulaessig - frei.ziffer.erreicht)) : null;
        frei.setzung = [...(frei.setzung ?? []), `Die Häuser der ${t.recht.kuerzel} stehen nicht in der Richtung der ganzen Anlage: parallel oder rechtwinklig dazu ${verlust != null ? `brächten sie ${verlust.toLocaleString('de-CH')} m² weniger` : 'hätte kein Haus Platz'} (mehr als 5 % der Ziffer).`];
        v = frei;
      } else if (!('grund' in v)) v.setzung = [...(v.setzung ?? []), `Die Häuser der ${t.recht.kuerzel} stehen parallel oder rechtwinklig zu denen der anderen Zone: eine Richtung für die ganze Parzelle.`];
    }
    if (!('grund' in v) && richtung == null && v.koerper[0]) richtung = v.koerper[0].richtung;
    ergebnisse.push({ t, v });
    if (!('grund' in v)) for (const k of v.koerper) gesetzt.push({ ring: k.geschosse[0]?.umriss ?? [], abstand: eigen });
  }
  const gut = ergebnisse.filter((e): e is { t: typeof teile[number]; v: Variante } => !('grund' in e.v));
  if (!gut.length) return { grund: ergebnisse.map(e => `${e.t.recht.kuerzel}: ${'grund' in e.v ? e.v.grund : ''}`).join(' ') };
  const haupt = gut[0].v;
  const summe = (f: (v: Variante) => number) => gut.reduce((s, e) => s + f(e.v), 0);
  const zulaessig = summe(v => v.ziffer.zulaessig), erreicht = summe(v => v.ziffer.erreicht);
  const de = (n: number) => Math.round(n).toLocaleString('de-CH');
  const vorbehalt = art === 'verdichtet' ? VERDICHTET_VORBEHALT : undefined;
  const satz = ergebnisse.map(e => `${e.t.recht.kuerzel}: ${'grund' in e.v ? e.v.grund : e.v.satz}`).join(' ');
  return {
    ...haupt,
    titel: haupt.titel,
    satz,
    koerper: gut.flatMap(e => e.v.koerper),
    baufeld: { ...haupt.baufeld, flaeche: vereint(...gut.map(e => e.v.baufeld.flaeche)), m2: summe(v => v.baufeld.m2), abzuege: [...new Map(gut.flatMap(e => e.v.baufeld.abzuege).map(x => [x.titel, x])).values()], offen: [...new Set(gut.flatMap(e => e.v.baufeld.offen))] },
    // Die Zahl der Zone mit dem grössten Teil; die andere nennt ihr Teil (`teile`).
    vollgeschosse: haupt.vollgeschosse,
    ziffer: { ...haupt.ziffer, flaeche: summe(v => v.ziffer.flaeche), zulaessig, erreicht, bonus: haupt.ziffer.bonus, bonusText: haupt.ziffer.bonusText },
    begrenzt: gut.every(e => e.v.begrenzt === 'ziffer') ? 'ziffer' : 'baufeld',
    gf: summe(v => v.gf), innen: summe(v => v.innen), innenFrei: summe(v => v.innenFrei), hnf: summe(v => v.hnf), volumen: summe(v => v.volumen), grundflaeche: summe(v => v.grundflaeche),
    annahmen: [...new Map(gut.flatMap(e => e.v.annahmen).map(x => [`${x.titel}|${x.wert}`, x])).values()],
    pruefen: [...new Set([
      `Die Parzelle ist je Bauzone gerechnet: ${ergebnisse.map(e => `${e.t.recht.kuerzel} ${de(e.t.anteil * lage.parzelle.flaeche)} m² (${'grund' in e.v ? 'nichts gesetzt' : `${de(e.v.ziffer.erreicht)} von ${de(e.v.ziffer.zulaessig)} m²`})`).join(', ')}; zusammen ${de(erreicht)} von ${de(zulaessig)} m²${haupt.ziffer.grundflaeche ? ' Innengrundfläche (Art. 11 Abs. 1 PBR)' : ''}. Jede Zone hat ihr Baufeld, an der Zonengrenze 1.50 m (§ 67a Abs. 1 PBG Schwyz).`,
      ...gut.flatMap(e => e.v.pruefen)])],
    // Die Häuser heissen über alle Zonen durchgehend A, B, … wie im Bauprojekt (dort stand «Haus H», in der Studie
    // nur «WG3, Das Haus» und «W2, Haus A» bis «G»: Julians PDF von Lachen); das Kürzel sagt die Zone dazu.
    setzung: [...new Set(gut.flatMap((e, ei) => hausNamenVerschieben(e.v.setzung ?? [], gut.slice(0, ei).reduce((t, x) => t + x.v.koerper.length, 0), gut.reduce((t, x) => t + x.v.koerper.length, 0)).map(x => (/^Haus [A-Z]/.test(x) ? `${e.t.recht.kuerzel}, ${x}` : x))))],
    ...(vorbehalt ? { vorbehalt } : {}),
    teile: ergebnisse.map(e => ({
      zone: e.t.recht.zone, kuerzel: e.t.recht.kuerzel, flaeche: e.t.anteil * lage.parzelle.flaeche,
      zulaessig: 'grund' in e.v ? 0 : e.v.ziffer.zulaessig, erreicht: 'grund' in e.v ? 0 : e.v.ziffer.erreicht, innen: 'grund' in e.v ? 0 : e.v.innen,
      haeuser: 'grund' in e.v ? 0 : e.v.koerper.length, baufeldM2: 'grund' in e.v ? 0 : e.v.baufeld.m2,
      zifferText: e.t.recht.ziffer?.herkunft.quelle ?? '', satz: 'grund' in e.v ? e.v.grund : e.v.satz, ...('grund' in e.v ? { grund: e.v.grund } : {}),
    })),
  };
}

/**
 * Benennt die Häuser einer Zone um, die ab `versatz` in der ganzen Anlage stehen: «Haus A» wird «Haus C», «Das Haus»
 * wird «Haus C», sobald die Anlage mehr als ein Haus hat. Nur am Satzanfang, wo `volumen.ts` den Namen setzt.
 */
export function hausNamenVerschieben(saetze: string[], versatz: number, gesamt: number): string[] {
  const B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  if (gesamt <= 1) return saetze;
  // In einem Zug: sonst verschöbe der zweite Schritt den eben gesetzten Namen noch einmal.
  return saetze.map(x => x.replace(/^(?:Das Haus|Haus ([A-Z]))(?=:)/, (_, c?: string) => {
    const i = versatz + (c ? B.indexOf(c) : 0);
    return `Haus ${B[i] ?? i + 1}`;
  }));
}

export function volumenstudie(lage: Lage, zone: ZonenRegeln, kanton: string | null | undefined, gemeinde?: string | null, o: StudieWahl = {}): Volumenstudie {
  const recht = baurecht(zone, kanton, gemeinde, lage.festlegungen);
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
  // Fällt die Abfrage der Nachbarparzellen aus, gelten alle Nachbarn als einer: an Q18 standen dann 711 statt 557 m² im
  // Titel, der Hinweis erst weiter unten. Jede Parzelle hat Nachbarn; ohne sie wird nicht gerechnet.
  const ohneNachbarn = lage.nachbarn.length === 0 ? OHNE_NACHBARN : null;
  // Die Quartiererhaltungszonen bauen auf die Baulinie: ohne sie stünde das Haus womöglich im Baulinienraum (§ 99 PBG).
  const ohneLinien = recht.bauweise && lage.luecken.includes(LUECKE.baulinien) ? 'Die Baulinien liessen sich beim Kanton nicht laden: ohne sie ist nicht bekannt, wo das Haus an der Strasse beginnt. Nochmals laden.' : null;
  // Der Ausfall ist der Titel, nicht «kein Haus» (Z071 mit sieben Geschossen galt als «kein Haus, heute unbebaut»; 25. Dezember 2026).
  const ausfall = ohneBoden ? 'Die Bodenbedeckung der Vermessung antwortet nicht: hier ist nichts gerechnet' : ohneNachbarn ? 'Die Nachbarparzellen fehlen: hier ist nichts gerechnet' : ohneLinien ? 'Die Baulinien des Kantons antworten nicht: hier ist nichts gerechnet' : null;
  // Schwyz: liegt die Parzelle in mehreren rechenbaren Bauzonen, rechnet jede Zone für sich (ohne dazugenommene Nachbarn).
  const szTeile: SzTeil[] = kanton === 'SZ' && !dazu.length ? (o.zonen ?? [])
    .filter((z): z is typeof z & { regeln: ZonenRegeln; umriss: Flaeche } => !!z.regeln && !!z.umriss && z.regeln.bauzone !== false && z.anteil >= ZONE_AB)
    .map(z => ({ regeln: z.regeln, anteil: z.anteil, umriss: z.umriss, recht: z.gerechnet ? recht : baurecht(z.regeln, kanton, gemeinde) }))
    .filter(z => !!z.recht.ziffer)
    .sort((a, b) => Number(b.recht === recht) - Number(a.recht === recht) || b.anteil - a.anteil) : [];
  const jeZone = szTeile.length > 1;
  const feldGezeigt = jeZone ? feldJeZone(lage, szTeile) : feld;
  // Schwyz: wo das Reglement wenige Wohneinheiten je Baute vorsieht, mehr kleinere Häuser oder wenige grosse Villen
  // (die Grösse nennt es nicht); dazu die verdichtete Bauweise (Art. 13 PBR Lachen) statt «Maximal».
  const szRecht = kanton === 'SZ' && !!recht.ziffer?.grundflaeche;
  const mitVillen = szRecht && (jeZone ? szTeile.some(t => t.recht.wohneinheitenJeBaute) : !!recht.wohneinheitenJeBaute);
  const arten: Variante['art'][] = szRecht ? ['realistisch', ...(mitVillen ? ['villen' as const] : []), 'verdichtet'] : ['realistisch', 'maximal', ...(!recht.ziffer && recht.bauweise ? ['zustimmung' as const] : [])];
  const titel = (art: Variante['art']) => (art === 'realistisch' && mitVillen ? 'Mehr kleinere Häuser' : VARIANTE_TITEL[art]);
  const varianten: Ergebnis[] = arten.map(art => {
    if (o.nur && o.nur !== art) return { art, titel: titel(art), grund: RECHNET_NOCH, laeuft: true };
    if (ausfall) return { art, titel: titel(art), grund: (ohneBoden ?? ohneNachbarn ?? ohneLinien)!, ausfall };
    const v: Variante | OhneHaus = jeZone ? jeZoneSz(lage, szTeile, art, o)
      : variante(lage, recht, art, { dazu, annahmen: o.annahmen, schraegdach: o.schraegdach, hausform: o.hausform, anteilInZone, figuren: true, ...(o.form ? { form: o.form } : {}), ...(o.formen ? { formen: true as const } : {}), ...(art === 'verdichtet' ? { zifferPlus: VERDICHTET_PLUS } : {}) });
    if ('grund' in v) return { ...v, art, titel: titel(art) };
    v.titel = titel(art);
    // Die Sätze der Rechnung nennen Zürcher Paragraphen; in Schwyz gilt für Häuser auf demselben Grundstück § 63 Abs. 3 PBG.
    if (kanton === 'SZ') {
      v.pruefen = v.pruefen.map(szText);
      v.annahmen = v.annahmen.map(x => ({ ...x, wert: szText(x.wert) }));
      if (art === 'verdichtet') v.vorbehalt = VERDICHTET_VORBEHALT;
      if (v.vorbehalt) v.satz = `${v.satz} Vorbehalt: ${v.vorbehalt}`;
    }
    v.bewertung = bewerten(v);
    return v;
  });

  // Der Familienbonus lohnt sich nur, wo die Ziffer ohne ihn ausgeschöpft ist: dann steht das grössere Haus als eigene Variante da, und der
  // gezeichnete Wohnungsmix muss den Bonus verdienen (Kloten Art. 23; rechtspruefung.ts).
  if (recht.familieRegel && !ausfall && !jeZone && (!o.nur || o.nur === 'familien')) {
    const best = varianten.flatMap(v => ('grund' in v ? [] : [v.ziffer.erreicht / v.ziffer.zulaessig]));
    if (o.nur === 'familien' || best.some(x => x >= FAMILIE_AB)) {
      const v = variante(lage, recht, 'familien', { dazu, annahmen: o.annahmen, schraegdach: o.schraegdach, hausform: o.hausform, anteilInZone, figuren: true });
      if (!('grund' in v) && v.ziffer.bonus > 0 && v.ziffer.erreicht > 1.02 * Math.max(0, ...varianten.map(x => ('grund' in x || x.art === 'maximal' ? 0 : x.ziffer.erreicht)))) {
        v.bewertung = bewerten(v); varianten.push(v);
      }
    }
  }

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
      : jeZone ? [`Die Parzelle liegt in mehreren Zonen: ${o.zonen.map(z => `${prozent(z.anteil)} ${z.name}`).join(', ')}. Gerechnet ist jede Bauzone mit ihrer Ziffer auf ihrem Teil der Fläche (anrechenbare Landfläche nach Art. 11 Abs. 2 PBR) und ihrem eigenen Baufeld, an der Zonengrenze 1.50 m (§ 67a Abs. 1 PBG Schwyz).`]
      : anteilInZone < 1 ? [`Die Parzelle liegt in mehreren Zonen: ${o.zonen.map(z => `${prozent(z.anteil)} ${z.name}`).join(', ')}. Gerechnet ist «${gerechnet!.name}» mit ihrem Teil der Fläche (${Math.round(lage.parzelle.flaeche * anteilInZone).toLocaleString('de-CH')} m², ${kanton === 'SZ' ? 'anrechenbare Landfläche nach Art. 11 Abs. 2 PBR' : '§ 259 PBG'}); was in den anderen Zonen gebaut werden darf, ist nicht eingerechnet, und das Baufeld ist an der Zonengrenze nicht geschnitten.`]
        : []),
    ...(dazu.length ? [`Die Zone der dazugenommenen ${dazu.length === 1 ? 'Parzelle' : 'Parzellen'} ist nicht geprüft: gerechnet ist die Ziffer der Hauptparzelle auf der ganzen Fläche.`] : []),
  ];
  return { lage, recht, zeilen: baurechtZeilen(recht), feld: feldGezeigt, grenze: seiten(feld.grenze), varianten, nachbarn, dazu, grundlagen, offen: [...new Set([...recht.offen, ...feld.offen, ...zonen])] };
}

/**
 * Dieselbe Variante mit weniger von der Ziffer: für Zonen mit Baumassenziffer, wenn das gezeichnete Haus mehr Baumasse hat als die Schätzung der
 * Suche (Dach, Lukarnen, Treppenhaus im Attika; plan.ts, `nachRecht`), und mit weniger Geschossen, wo mit allen kein Plan aufgeht. Null, wo sich
 * keine rechnen lässt.
 */
export function varianteMitZiffer(s: Volumenstudie, v: Variante, o: StudieWahl, zifferHoechstens: number, mehr: Pick<VolumenWahl, 'hoechstensGeschosse' | 'abstandHoehe' | 'abgrabenHoechstens'> = {}, /** Mit dem Strengeren aus der geltenden und einer neuen Bauordnung, die schon vorwirkt (vorwirkung.ts). */ beideFassungen = false): Variante | null {
  const g = o.zonen?.find(z => z.gerechnet) ?? null;
  const x = variante(s.lage, beideFassungen ? strengeres(s.recht, neigungGrundstueck(s.lage)) : s.recht, v.art, { dazu: s.dazu, annahmen: o.annahmen, schraegdach: o.schraegdach, hausform: o.hausform, anteilInZone: g && g.anteil < 0.995 ? g.anteil : 1, figuren: true, zifferHoechstens, ...mehr, ...(o.form ? { form: o.form } : {}) });
  if ('grund' in x) return null;
  x.titel = v.titel;
  x.bewertung = bewerten(x);
  return x;
}

/** Die Variante, die zählt: die realistische, wenn sie sich rechnen lässt. */
export function hauptvariante(s: Volumenstudie): Variante | null {
  // Eine Variante unter Vorbehalt (Bewilligung offen) ist nie die Empfehlung.
  // Unter den übrigen die ausgewogenste nach den fünf Kriterien der Jury (bewertung.ts).
  return ausgewogenste(s.varianten.filter((v): v is Variante => !('grund' in v) && !v.vorbehalt));
}

/**
 * Welche Hauptnutzfläche die Seite oben und in der Tafel nennt: eine einzige, die der Wohnungen. Laden oder Büro im Erdgeschoss (`laden`) steht
 * daneben, nie darin (29 von 272 Grundrissen, 25. Dezember 2026). Ist ein Projekt gezeichnet, dessen
 * Summe der Wohnungen (SIA 416); sonst die Schätzung der Volumenstudie mit ihrem Anteil an der Fläche innerhalb der
 * Aussenwand. Vorher standen auf derselben Seite 3'147 m² (Schätzung) und 2'819 m² (gezeichnet), Lachen.
 */
export function hnfFuerSeite(v: Pick<Variante, 'hnf' | 'planKoerper'>, gezeichnet: number | null, laden = 0): { wert: number; laden: number; herkunft: string; gezeichnet: boolean } {
  const g = laden > 0.5 ? laden : 0;
  // Zone ohne Ziffer: die Grundrisse zeigen dasselbe Haus, das die Hülle hergibt; steht einer da, gilt seine Zahl, und die Schätzung steht als
  // Vergleich dabei. Bis zum 25. Dezember 2026 nannte der Titel ab 90 % die Schätzung (an 149 von 235 Häusern) und die Tafel darunter die gezeichnete.
  if (v.planKoerper && gezeichnet) return { wert: gezeichnet, laden: g, gezeichnet: true, herkunft: `berechnet · Summe der gezeichneten Wohnungen (SIA 416)${g ? `, mit Laden oder Büro ${Math.round(gezeichnet + g).toLocaleString('de-CH')} m²` : ''}, ${Math.round(((gezeichnet + g) / v.hnf) * 100)} % der Schätzung von ${Math.round(v.hnf).toLocaleString('de-CH')} m² (77 % der Fläche innerhalb der Aussenwand)` };
  if (v.planKoerper) return { wert: v.hnf, laden: 0, gezeichnet: false, herkunft: 'Annahme · 77 % der Fläche innerhalb der Aussenwand über den ganzen Umriss' };
  if (gezeichnet != null && gezeichnet > 0) return { wert: gezeichnet, laden: 0, gezeichnet: true, herkunft: 'berechnet · Summe der Wohnungen der gezeichneten Projektvariante (SIA 416)' };
  return { wert: v.hnf, laden: 0, gezeichnet: false, herkunft: 'Annahme · Schätzung der Volumenstudie, bis das Projekt gezeichnet ist' };
}
