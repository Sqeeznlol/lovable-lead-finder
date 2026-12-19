/**
 * Architektursprache: welcher Haustyp, welches Dach, welches Attika und
 * welcher Aussenraum zu einem Haus passen, und wie die Fassade geordnet
 * ist. Julian, 19. Dezember: «die Häuser sehen immer gleich aus, gleiche
 * Form, gleiches Dings, kann doch nicht sein».
 *
 * Jede Wahl ist eine Regel mit Quelle aus dem Wissen (docs/architekt-
 * wissen*.md, docs/aui-learnings.md) und nennt ihren Grund am Ort. Wo die
 * Bauordnung nicht eingelesen ist (Dach in der Kernzone), steht die Wahl als
 * Annahme da, nie als Recht.
 *
 * Die Fassade folgt den Räumen (regeln.ts setzt die Fenster, alle Zeichnungen
 * lesen dieselben): Wohnen raumhoch mit Geländer, Zimmer mit Brüstung,
 * Bad klein und hoch. Darum sind Fenster in Grundriss, Ansicht, Axonometrie
 * und 3D-Modell dieselben.
 */
import type { Ort } from './ort';
import { winkelZwischen } from './ort';
import type { Haus, Quelle } from './typen';

export type Haustyp = 'villa' | 'stadthaus' | 'zeile';
export type Dachform = 'flach' | 'sattel';
export type AttikaForm = 'gestaffelt' | 'ueberEck' | 'keins';
export type Aussenraumart = 'terrassen' | 'balkone' | 'loggien';

export interface Hausgestalt {
  haus: string;
  typ: Haustyp;
  typName: string;
  dach: Dachform;
  /** Neigung des Satteldachs in Grad (nur bei «sattel»). */
  neigung: number | null;
  attika: AttikaForm;
  aussenraum: Aussenraumart;
  /** Fenster des Wohnens: raumhoch mit Geländer (Villa, Stadthaus) oder Lochfenster mit Brüstung (Kernzone). */
  wohnenRaumhoch: boolean;
  /** Gesims über dem Erdgeschoss und Deckenbänder je Geschoss. */
  gesims: boolean;
  grund: string;
  quellen: Quelle[];
}

export interface Architektursprache {
  haeuser: Hausgestalt[];
  /** Haben mehrere Häuser denselben Typ, steht hier warum; sonst null. */
  ausnahme: string | null;
  offen: string[];
}

/** Fensterhöhen nach Raum (regeln.ts): Wohnen raumhoch, Zimmer mit Brüstung 0.90 m, Bad klein (Brüstung über Wanne). */
export const FENSTER_ORDNUNG = { wohnen: 2.0, zimmer: 1.4, nass: 1.0 } as const;

export const SPRACHE_QUELLEN = {
  raumhoch: { art: 'Praxis', text: 'Bodentiefe Fenster mit Geländer ≥ 1.00 m im Wohnzimmer statt Brüstung (docs/architekt-wissen.md, Fassade und Ansicht 7; BFU 2.003 Kap. 5.1)' },
  bruestung: { art: 'Praxis', text: 'Wohnbau: Brüstung roh ≈ 0.90 m, oder 0.00 raumhoch mit Geländer (docs/architekt-wissen-ablauf.md, Musterplan S. 1)' },
  achsen: { art: 'Praxis', text: 'Fenster auf einem Achsraster, geschossweise übereinander; Achsen aus den Zimmerbreiten (docs/architekt-wissen.md, Fassade und Ansicht 2)' },
  baender: { art: 'Praxis', text: 'Decken- und Brüstungsbänder je Geschoss, Sockel 30–50 cm in anderem Material (docs/architekt-wissen.md, Fassade und Ansicht 3 und 8)' },
  punkthaus: { art: 'Praxis', text: 'Punkthaus: Wohnungen über Eck, drei Fassadenseiten (docs/aui-learnings.md, Regel 116)' },
  balkone: { art: 'Praxis', text: 'Balkone und Erker als vorspringende Teile, Werte nur aus gelesener BZO (docs/architekt-wissen-wohnbau.md)' },
  laubengang: { art: 'Praxis', text: 'Schmal: Laubengang für 3–4 Wohnungen, nie auf die Aussichtsseite (docs/architekt-wissen-wohnbau.md, Jurybericht B S. 21)' },
  attika: { art: 'Praxis', text: 'Attika und Aufbauten zurückversetzt mit Rücksprungmass (docs/architekt-wissen.md, Fassade und Ansicht 4)' },
  kernzone: { art: 'Annahme', text: 'Kernzone: Kernzonenvorschriften der Gemeinde verlangen in der Regel ein Schrägdach; nicht eingelesen, vor dem Entwurf lesen' },
} satisfies Record<string, Quelle>;

/** Wohnungen eines Hauses (im Regelgeschoss gezählt über alle Geschosse). */
const wohnungenIn = (h: Haus) => h.grundrisse.reduce((s, g) => s + g.wohnungen.length, 0);

/**
 * Die Sprache des Projekts. `zone`: Zonenname und Kürzel (Kernzone erkennt sich am Namen). `ort`: Strasse und
 * Aussicht (Talseite) aus der Ortsanalyse; ohne Ort wird nach Grösse gewählt.
 */
export function architektursprache(haeuser: Haus[], recht?: { zone?: string; kuerzel?: string } | null, ort?: Pick<Ort, 'laerm' | 'aussicht' | 'wasser'> | null): Architektursprache {
  const kern = !!recht && /kern/i.test(`${recht.zone ?? ''} ${recht.kuerzel ?? ''}`);
  const offen: string[] = [];
  const gestalten = haeuser.map(h => gestaltFuer(h, kern, ort ?? null));
  let ausnahme: string | null = null;
  if (gestalten.length > 1 && new Set(gestalten.map(g => g.typ)).size < 2) {
    if (gestalten[0].typ === 'villa') ausnahme = 'Alle Häuser sind klein (höchstens sechs Wohnungen, zwei Vollgeschosse): Villen, wie es die Zone erwartet; sie unterscheiden sich im Attika (gestaffelt oder über Eck).';
    if (ausnahme) gestalten.forEach((g, i) => { g.attika = i % 2 ? 'ueberEck' : 'gestaffelt'; });
    else if (kern) ausnahme = 'Kernzone: eine einheitliche Dachlandschaft mit Satteldächern, darum ein Haustyp (Annahme, Kernzonenvorschriften nicht eingelesen).';
    else {
      // Zwei Häuser, ein Typ: das kleinere wird zur Villa mit Terrassen, das grössere bleibt Stadthaus mit Balkonen
      // (Ensemble statt Wiederholung). Reicht das kleinere nicht für eine Villa (über sechs Wohnungen), wechselt nur
      // die Ausbildung, und der Grund steht da.
      const ord = gestalten.map((g, i) => ({ g, n: wohnungenIn(haeuser[i]) })).sort((a, b) => a.n - b.n);
      const klein = ord[0];
      if (klein.n <= 6 && haeuser.find(x => x.name === klein.g.haus)!.koerper.geschosse.filter(x => x.art === 'voll').length <= 2) Object.assign(klein.g, villa(klein.g.haus, `${klein.g.haus} ist das kleinste Haus (${klein.n} Wohnungen): Villa mit gestaffelten Terrassen neben ${ord.length > 2 ? 'den Stadthäusern' : 'dem Stadthaus'}, damit das Ensemble nicht aus gleichen Körpern besteht.`));
      else ausnahme = `Kein Haus ist klein genug für eine Villa (höchstens sechs Wohnungen und zwei Vollgeschosse): ein Typ, die Häuser unterscheiden sich im Attika (gestaffelt oder über Eck).`;
      if (ausnahme) gestalten.forEach((g, i) => { if (g.attika !== 'keins') g.attika = i % 2 ? 'ueberEck' : 'gestaffelt'; });
    }
  }
  if (gestalten.some(g => g.typ !== 'villa' && g.dach === 'flach')) offen.push('Vorgestellte Balkone (Stadthaus, Zeile) sind Regel, aber noch nicht gezeichnet: Grundriss und Ansicht zeigen die Loggien.');
  if (gestalten.some(g => g.typ === 'villa')) offen.push('Gestaffelte Terrassen der Villa: das Attika springt zurück; umlaufende Terrassen je Geschoss sind noch nicht gezeichnet.');
  if (gestalten.some(g => g.attika === 'ueberEck')) offen.push('Attika über Eck ist gewählt, die Volumenstudie setzt das Attika noch mittig zurück.');
  if (gestalten.some(g => g.typ === 'zeile')) offen.push('Laubengang als Erschliessung ist zulässig, aber im Grundriss noch nicht gezeichnet: die Zeile hat Treppenhäuser.');
  if (gestalten.some(g => !g.wohnenRaumhoch)) offen.push('Lochfenster der Kernzone: das Wohnen hat noch die Fensterhöhe von 2.00 m (ohne Geländer gezeichnet), kleinere Öffnungen folgen mit der gelesenen Kernzonenvorschrift.');
  if (gestalten.some(g => g.dach === 'sattel')) offen.push('Satteldach in Ansicht und Beschrieb; Axonometrie und 3D-Modell zeigen noch das Flachdach.');
  return { haeuser: gestalten, ausnahme, offen };
}

function villa(haus: string, grund: string): Hausgestalt {
  return { haus, typ: 'villa', typName: 'Villa', dach: 'flach', neigung: null, attika: 'gestaffelt', aussenraum: 'terrassen', wohnenRaumhoch: true, gesims: false, grund, quellen: [SPRACHE_QUELLEN.raumhoch, SPRACHE_QUELLEN.punkthaus, SPRACHE_QUELLEN.attika] };
}

function gestaltFuer(h: Haus, kern: boolean, ort: Pick<Ort, 'laerm' | 'aussicht' | 'wasser'> | null): Hausgestalt {
  const n = wohnungenIn(h), L = h.koerper.laenge;
  if (kern) return {
    haus: h.name, typ: L >= 24 ? 'zeile' : 'stadthaus', typName: 'Haus in der Kernzone', dach: 'sattel', neigung: 40, attika: 'keins', aussenraum: 'loggien', wohnenRaumhoch: false, gesims: true,
    grund: 'Kernzone: Satteldach, Lochfenster mit Brüstung und Loggien statt vorgestellter Balkone, wie die Häuser im Dorf (Annahme bis die Kernzonenvorschriften gelesen sind).',
    quellen: [SPRACHE_QUELLEN.kernzone, SPRACHE_QUELLEN.bruestung, SPRACHE_QUELLEN.baender],
  };
  const see = !!ort?.wasser?.length, tal = ort?.aussicht != null;
  // Villa nur mit höchstens zwei Vollgeschossen: ein vier- oder fünfgeschossiges Haus ist ein Stadthaus, auch mit wenigen Wohnungen.
  const voll = h.koerper.geschosse.filter(g => g.art === 'voll').length;
  if (n <= 6 && L < 24 && voll <= 2) return villa(h.name, `${n} Wohnungen auf ${Math.round(L)} m Länge${see ? ', Wasser in der Nähe' : tal ? ', Aussicht ins Tal' : ''}: Villa mit gestaffelten Terrassen und raumhoher Verglasung zur Wohnseite.`);
  // Lange Häuser: Zeile; Attika über Eck an der ruhigen Stirnseite, wenn die Strasse an einer Längsseite liegt.
  const strasseLaengs = ort?.laerm != null && (winkelZwischen(ort.laerm, h.vorn) < Math.PI / 4 || winkelZwischen(ort.laerm, h.vorn + Math.PI) < Math.PI / 4);
  if (L >= 30) return {
    haus: h.name, typ: 'zeile', typName: 'Zeile', dach: 'flach', neigung: null, attika: strasseLaengs ? 'ueberEck' : 'gestaffelt', aussenraum: 'loggien', wohnenRaumhoch: true, gesims: true,
    grund: `${Math.round(L)} m lang: Zeile mit Loggien am Wohnen und Gesims an jedem Vollgeschoss${strasseLaengs ? ', Attika über Eck weg von der Strasse' : ''}; Laubengang zulässig, wo das Haus schmal ist.`,
    quellen: [SPRACHE_QUELLEN.laubengang, SPRACHE_QUELLEN.balkone, SPRACHE_QUELLEN.baender, SPRACHE_QUELLEN.attika],
  };
  return {
    haus: h.name, typ: 'stadthaus', typName: 'Stadthaus', dach: 'flach', neigung: null, attika: strasseLaengs ? 'ueberEck' : 'gestaffelt', aussenraum: 'loggien', wohnenRaumhoch: true, gesims: true,
    grund: `${n} Wohnungen: Stadthaus mit Loggien am Wohnen, Gesims an jedem Vollgeschoss und Fensterachsen aus den Räumen${strasseLaengs ? '; Attika über Eck weg von der Strasse' : ''}.`,
    quellen: [SPRACHE_QUELLEN.balkone, SPRACHE_QUELLEN.achsen, SPRACHE_QUELLEN.baender, SPRACHE_QUELLEN.attika],
  };
}
