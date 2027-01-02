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
import type { Baurecht } from '../typen';
import { dachFuerHaus, hausformAusUmgebung, neigungNachRecht, type Hausform } from './hausform';
import { fugenVon } from './index';
import { gebaeudeVon } from './namen';
import { istGast, wohnungenIn } from './gast';
import { platzText } from './aussenplatz';

export type Haustyp = 'villa' | 'stadthaus' | 'zeile';
export type Dachform = 'flach' | 'sattel' | 'walm';
export type AttikaForm = 'gestaffelt' | 'ueberEck' | 'keins';
export type Aussenraumart = 'terrassen' | 'balkone' | 'loggien';

export interface Hausgestalt {
  haus: string;
  typ: Haustyp;
  typName: string;
  dach: Dachform;
  /** Neigung des Satteldachs in Grad (nur bei «sattel»). */
  neigung: number | null;
  /** Der First läuft quer zum Haus, von Traufseite zu Traufseite (dach.ts): tiefer als lang und frei stehend, oder der Kopfbau einer Figur (`kopfbau`). */
  firstQuer?: true;
  /** Kniestock, Meter, wo ihn nicht das eigene Dachgeschoss bestimmt: neben einem Kopfbau laufen alle Traufen auf einer Höhe. */
  knie?: number;
  /** Walmdach: welche Stirnseiten (Anfang, Ende) abgewalmt sind; an einer Fuge zum Nachbarhaus keine. */
  walmEnden?: [boolean, boolean];
  attika: AttikaForm;
  aussenraum: Aussenraumart;
  /** Fenster des Wohnens: raumhoch mit Geländer (Villa, Stadthaus) oder Lochfenster mit Brüstung (Kernzone). */
  wohnenRaumhoch: boolean;
  /** Gesims über dem Erdgeschoss und Deckenbänder je Geschoss. */
  gesims: boolean;
  /** Das Kleid dieses Hauses, wo es ein eigenes hat (ein Flügel neben dem Haupthaus); fehlt: die Aussenwand des Projekts. */
  kleid?: import('./kleid').Kleid;
  grund: string;
  quellen: Quelle[];
}

export interface Architektursprache {
  haeuser: Hausgestalt[];
  /** Haben mehrere Häuser denselben Typ, steht hier warum; sonst null. */
  ausnahme: string | null;
  offen: string[];
}

/**
 * Fensterhöhen nach Raum (regeln.ts), Sturz 0.50 m unter der nächsten Decke: Wohnen raumhoch vom Boden (bis zum 24.
 * Dezember 2.00 m, also mit 0.50 m Brüstung, die «raumhoch» hiess), als Lochfenster der Kernzone mit Brüstung 0.90 m,
 * Zimmer 1.40 m, Bad klein (Brüstung über Wanne).
 */
export const FENSTER_ORDNUNG = { wohnen: 2.5, loch: 1.6, zimmer: 1.4, nass: 1.0 } as const;

export const SPRACHE_QUELLEN = {
  raumhoch: { art: 'Praxis', text: 'Bodentiefe Fenster mit Geländer ≥ 1.00 m im Wohnzimmer statt Brüstung (Wissenssammlung Architektur, Fassade und Ansicht 7; BFU 2.003 Kap. 5.1)' },
  bruestung: { art: 'Praxis', text: 'Wohnbau: Brüstung roh ≈ 0.90 m, oder 0.00 raumhoch mit Geländer (Musterplan S. 1)' },
  achsen: { art: 'Praxis', text: 'Fenster auf einem Achsraster, geschossweise übereinander; Achsen aus den Zimmerbreiten (Wissenssammlung Architektur, Fassade und Ansicht 2)' },
  baender: { art: 'Praxis', text: 'Decken- und Brüstungsbänder je Geschoss, Sockel 30–50 cm in anderem Material (Wissenssammlung Architektur, Fassade und Ansicht 3 und 8)' },
  punkthaus: { art: 'Praxis', text: 'Punkthaus: Wohnungen über Eck, drei Fassadenseiten (Auswertung von Wettbewerben, Regel 116)' },
  balkone: { art: 'Praxis', text: 'Balkone und Erker als vorspringende Teile, Werte nur aus gelesener BZO (Wissenssammlung Wohnbau)' },
  laubengang: { art: 'Praxis', text: 'Schmal: Laubengang für 3–4 Wohnungen, nie auf die Aussichtsseite (Jurybericht B S. 21)' },
  attika: { art: 'Praxis', text: 'Attika und Aufbauten zurückversetzt mit Rücksprungmass (Wissenssammlung Architektur, Fassade und Ansicht 4)' },
  kernzone: { art: 'Annahme', text: 'Kernzone: Kernzonenvorschriften der Gemeinde verlangen in der Regel ein Schrägdach; nicht eingelesen, vor dem Entwurf lesen' },
} satisfies Record<string, Quelle>;

/**
 * Die Sprache des Projekts. `zone`: Zonenname und Kürzel (Kernzone erkennt sich am Namen). `ort`: Strasse und
 * Aussicht (Talseite) aus der Ortsanalyse; ohne Ort wird nach Grösse gewählt. `dachJe`: das Dach jedes Hauses, mit dem
 * sein Grundriss geplant ist (index.ts); jede Zeichnung liest danach nur `gestalt.dach`, und nichts ändert es mehr.
 */
export function architektursprache(haeuser: Haus[], recht?: Parameters<typeof formAmOrt>[0], ort?: Pick<Ort, 'laerm' | 'aussicht' | 'wasser'> | null, form?: Hausform | null, dachJe: ReturnType<typeof dachWahlJeHaus> = dachWahlJeHaus(haeuser.map(h => h.koerper), recht ?? null, form ?? null)): Architektursprache {
  const kern = !!recht && /kern/i.test(`${recht.zone ?? ''} ${recht.kuerzel ?? ''}`);
  const offen: string[] = [];
  const gestalten = haeuser.map(h => gestaltFuer(h, kern, ort ?? null));
  // Dach aus der Umgebung (24. Dezember, Julian: «wie ein Block»): wo die Nachbarn Schrägdächer tragen, schliesst
  // das Haus mit Sattel- oder Walmdach und Dachgeschoss statt Attika ab. Ohne gemessene Umgebung nur in der Kernzone.
  const f = formAmOrt(recht ?? null, form ?? null);
  // Zusammengebaute Häuser (Doppelhaus, Winkel; figuren.ts) sind ein Gebäude: ein Dach, eine Sprache.
  const gruppe = gruppenVon(haeuser);
  if (f && f.dach !== 'flach') gestalten.forEach((g, i) => {
    g.dach = dachJe[i]!.dach;
    g.neigung = dachJe[i]!.neigung;
    if (g.dach === 'walm') { const fu = fugenVon(haeuser[i].koerper, haeuser.filter((_, j) => j !== i).map(h => h.koerper)); g.walmEnden = [!fu.some(x => x.seite === 'anfang'), !fu.some(x => x.seite === 'ende')]; }
    if (dachJe[i]!.quer || (gruppe[i].length === 1 && haeuser[i].koerper.tiefe > haeuser[i].koerper.laenge + 0.01)) g.firstQuer = true;
    // Neben dem Kopfbau liegt jede Traufe gleich hoch: sonst stiesse das Dach des Flügels eine Handbreite tiefer an seine Wand.
    const kopf = gruppe[i].find(j => dachJe[j]?.quer && haeuser[j].dachraum);
    if (kopf != null && !haeuser[i].dachraum && Math.abs(haeuser[kopf].koerper.geschosse.filter(x => x.art === 'voll').reduce((m, x) => Math.max(m, x.bis), 0) - haeuser[i].koerper.geschosse.filter(x => x.art === 'voll').reduce((m, x) => Math.max(m, x.bis), 0)) < 0.01) g.knie = haeuser[kopf].dachraum!.kniestock;
    g.attika = 'keins';
    if (g.typ === 'villa') { g.typ = 'stadthaus'; g.typName = g.dach === 'walm' ? 'Haus mit Walmdach' : 'Haus mit Satteldach'; }
    g.grund = g.grund.replace(/Villa mit raumhoher/, 'Haus mit raumhoher').replace(/: Villa neben/, ': eigenes Haus neben');
    const satz = dachJe[i]!.quer ? f.satz.replace('First längs des Hauses', 'First quer zum Haus, mit dem Giebel nach vorn und hinten') : f.satz, quergiebel = haeuser[i].grundrisse.flatMap(x => x.wohnungen).flatMap(w => w.raeume).filter(r => r.fenster.some(x => x.quergiebel)).length;
    g.grund = `${g.grund} ${satz}${quergiebel ? ` ${quergiebel === 1 ? 'Ein Quergiebel' : `${quergiebel} Quergiebel`} über dem Wohnen, zur Sonne und bündig mit der Fassade: gerechnet im zulässigen Anteil der Dachaufbauten (Annahme, mit dem Bauamt klären).` : ''}${g.neigung < f.neigung! ? ` Hier ${g.neigung}°: ${neigungGrund(recht ?? null, g.neigung)}.` : ''}`;
    g.quellen = [...g.quellen, { art: 'Annahme', text: 'Dachform der Nachbarn aus swissBUILDINGS3D 3.0 (Dachflächen geschätzt, nicht amtlich)' }];
  });
  // Auch das Flachdach steht mit seinem Grund da, wo die Umgebung gemessen ist (Lachen: 7 flache gegen 7 geneigte):
  // sonst sähe es aus, als sei es die stille Vorgabe und nicht aus den Nachbarn gewählt.
  if (f && f.dach === 'flach' && f.gemessen) gestalten.forEach(g => {
    g.grund = `${g.grund} ${f.satz}`;
    g.quellen = [...g.quellen, { art: 'Annahme', text: 'Dachform der Nachbarn aus swissBUILDINGS3D 3.0 (Dachflächen geschätzt, nicht amtlich)' }];
  });
  let ausnahme: string | null = null;
  // Eine Figur aus zusammengebauten Häusern ist kein Ensemble aus verschiedenen Körpern: dort gilt ein Typ für alle.
  const figur = gruppe.some(g => g.length > 1);
  if (figur) {
    for (const g of gruppe) for (const j of g.slice(1)) Object.assign(gestalten[j], { typ: gestalten[g[0]].typ, typName: gestalten[g[0]].typName, dach: gestalten[g[0]].dach, neigung: gestalten[g[0]].neigung, gesims: gestalten[g[0]].gesims, wohnenRaumhoch: gestalten[g[0]].wohnenRaumhoch });
    // Ein gegliedertes Haus hat je Teil ein Dach und darf zwei Oberflächen haben (namen.ts, kleid.ts).
    const art = gebaeudeVon(haeuser.map(h => h.koerper)).find(g => g.art !== 'haus')?.art;
    ausnahme = art === 'fluegel' && gebaeudeVon(haeuser.map(h => h.koerper)).some(g => g.art === 'fluegel' && g.teile.filter(i => !istGast(haeuser[i].koerper)).length > 1) ? 'Die Flügel sind zusammengebaut: ein Gebäude, darum ein Typ; jeder Flügel hat sein eigenes Dach.'
      : art === 'fluegel' ? 'Die Flügel teilen sich ein Treppenhaus: ein Gebäude, darum ein Typ; jeder Flügel hat sein eigenes Dach.'
      : art === 'versatz' ? 'Die Teile sind versetzt zusammengebaut (Brandmauer): ein Gebäude, darum ein Typ; jeder Teil hat sein eigenes Dach.'
        : 'Die Häuser sind zusammengebaut (Brandmauer): ein Gebäude mit einem Dach und einer Fassade, darum ein Typ.';
  } else if (gestalten.length > 1 && new Set(gestalten.map(g => g.typ)).size < 2) {
    // Unter dem Schrägdach gibt es keine Villa mit Flachdach daneben: der Grundriss ist mit der Schräge geplant (Abnahme 25.
    // Dezember, Winterthur: das kleinere Haus wurde hier zur Villa, sein Dachgeschoss hatte im Plan Schrägen und in Ansicht,
    // Schnitt B–B und Axonometrie ein flaches Dach).
    if (!kern && gestalten.some(g => g.dach !== 'flach')) ausnahme = 'Alle Häuser tragen das Schrägdach der Nachbarn: ein Haustyp, eine Dachlandschaft (Annahme).';
    else if (gestalten[0].typ === 'villa') ausnahme = 'Alle Häuser sind klein (höchstens sechs Wohnungen, zwei Vollgeschosse): Villen, wie es die Zone erwartet.';
    if (ausnahme) gestalten.forEach((g, i) => { if (g.attika !== 'keins') g.attika = i % 2 ? 'ueberEck' : 'gestaffelt'; });
    else if (kern) ausnahme = 'Kernzone: eine einheitliche Dachlandschaft mit Satteldächern, darum ein Haustyp (Annahme, Kernzonenvorschriften nicht eingelesen).';
    else {
      // Zwei Häuser, ein Typ: das kleinere wird zur Villa, das grössere bleibt Stadthaus
      // (Ensemble statt Wiederholung). Reicht das kleinere nicht für eine Villa (über sechs Wohnungen), wechselt nur
      // die Ausbildung, und der Grund steht da.
      const ord = gestalten.map((g, i) => ({ g, n: wohnungenIn(haeuser[i]) })).sort((a, b) => a.n - b.n);
      const klein = ord[0];
      if (klein.n <= 6 && haeuser.find(x => x.name === klein.g.haus)!.koerper.geschosse.filter(x => x.art === 'voll').length <= 2) Object.assign(klein.g, villa(haeuser.find(x => x.name === klein.g.haus)!, `${klein.g.haus} ist das kleinste Haus (${klein.n} Wohnungen): Villa neben ${ord.length > 2 ? 'den Stadthäusern' : 'dem Stadthaus'}, damit das Ensemble nicht aus gleichen Körpern besteht.`));
      else ausnahme = `Kein Haus ist klein genug für eine Villa (höchstens sechs Wohnungen und zwei Vollgeschosse): ein Typ für alle.`;
      if (ausnahme) gestalten.forEach((g, i) => { if (g.attika !== 'keins') g.attika = i % 2 ? 'ueberEck' : 'gestaffelt'; });
    }
  }
  if (gestalten.some(g => g.attika === 'ueberEck')) offen.push('Attika über Eck ist gewählt, die Volumenstudie setzt das Attika noch mittig zurück.');
  if (gestalten.some(g => g.typ === 'zeile')) offen.push('Laubengang als Erschliessung ist zulässig, aber im Grundriss noch nicht gezeichnet: die Zeile hat Treppenhäuser.');
  if (gestalten.some(g => !g.wohnenRaumhoch)) offen.push('Lochfenster der Kernzone: im Wohnen 1.60 m hoch mit Brüstung 0.90 m; Grösse und Teilung nach der Kernzonenvorschrift sind nicht gerechnet.');
  if (gestalten.some(g => g.dach !== 'flach')) offen.push('Schrägdach mit Lukarnen und Kamin in Ansicht, Axonometrie, Visualisierung und 3D-Modell: aus einem Dachmodell.');
  return { haeuser: gestalten, ausnahme, offen };
}

type RechtDach = { zone?: string; kuerzel?: string; dachgeschosse?: { wert: number; herkunft: { quelle: string } } | null } & Partial<Pick<Baurecht, 'dachhoehe' | 'dachneigung'>>;
/** Warum das Dach flacher ist als die der Nachbarn. */
const neigungGrund = (r: RechtDach | null, neigung: number) => (r?.dachneigung && neigung >= r.dachneigung.wert ? `steiler lässt die Bauordnung nicht zu (${r.dachneigung.herkunft.quelle})` : `der First bliebe sonst nicht unter ${r!.dachhoehe!.wert.toFixed(1)} m über der ${r!.dachhoehe!.ueberZulaessig ? 'zulässigen Fassadenhöhe' : 'Traufe'} (${r!.dachhoehe!.herkunft.quelle})`);
/** Die Hausform, die hier gilt: aus der Umgebung, in der Kernzone auch ohne Messung; ohne zulässiges Dachgeschoss flach. */
function formAmOrt(recht: RechtDach | null, form: Hausform | null): Hausform | null {
  const kern = !!recht && /kern/i.test(`${recht.zone ?? ''} ${recht.kuerzel ?? ''}`);
  const f = form ?? (kern ? hausformAusUmgebung(null, true) : null);
  // Kloten W2c: ein Attika, aber kein Dachgeschoss (Art. 19 lit. c). Dort gibt es unter dem Schrägdach keine Wohnung.
  if (f && f.dach !== 'flach' && !kern && recht?.dachgeschosse?.wert === 0) return { ...f, dach: 'flach', neigung: null, gemessen: true, satz: `Flachdach mit Attika, obwohl die Nachbarn Schrägdächer tragen: die Zone lässt kein Dachgeschoss zu (${recht.dachgeschosse.herkunft.quelle}).` };
  return f;
}

/**
 * Dach und Neigung je Haus, schon bevor die Grundrisse stehen (unter der Schräge sind die Räume schmaler); null beim
 * Flachdach. Das Dach einer Figur richtet sich nach ihrer ganzen Länge in Richtung des ersten Hauses.
 */
export interface DachWahlHaus { dach: 'sattel' | 'walm'; neigung: number; /** Kopfbau: der First quer zum Haus, der Giebel zur Strasse. */ quer?: true }
/**
 * Welcher Teil einer Figur der Kopfbau ist (Bauplan hausformen.md, Abschnitt 7): sein First steht quer, sein Giebel schaut zur Strasse, und die anderen Teile
 * stossen mit ihrem First an seine Seite. Das ist ein Teil, der tiefer als lang ist; die anderen sind höchstens so tief, wie er lang ist, sonst läge ihr First
 * über seinem. Höchstens einer je Figur: zwischen zwei Giebeln nebeneinander läge eine Rinne im Haus. Null, wo keiner passt.
 */
export function kopfbau(koerper: Haus['koerper'][], gruppe: number[]): number | null {
  if (gruppe.length < 2) return null;
  const richtung = (a: number, b: number) => Math.abs(Math.sin(koerper[a].richtung - koerper[b].richtung)) < 0.01;
  return gruppe.filter(i => koerper[i].tiefe > koerper[i].laenge + 0.01 && gruppe.every(j => j === i || (richtung(i, j) && koerper[j].tiefe <= koerper[i].laenge + 0.01 && fugenVon(koerper[i], [koerper[j]]).some(f => f.seite === 'anfang' || f.seite === 'ende'))))
    .sort((a, b) => koerper[b].tiefe - koerper[a].tiefe)[0] ?? null;
}

export function dachWahlJeHaus(koerper: Haus['koerper'][], recht: Parameters<typeof formAmOrt>[0], form: Hausform | null): (DachWahlHaus | null)[] {
  const f = formAmOrt(recht, form), kern = !!recht && /kern/i.test(`${recht.zone ?? ''} ${recht.kuerzel ?? ''}`);
  if (!f || f.dach === 'flach' || f.neigung == null) return koerper.map(() => null);
  const gruppe = gruppenVon(koerper.map(k => ({ koerper: k })));
  return koerper.map((k, i) => {
    const g = gruppe[i], k0 = koerper[g[0]];
    let laenge = k.laenge;
    // Über welche Tiefe das Dach spannt: frei stehend läuft der First längs der längeren Seite, in einer Figur zählt der tiefste Teil (dach.ts).
    const spanne = g.length > 1 ? Math.max(...g.map(j => koerper[j].tiefe)) : Math.min(k.laenge, k.tiefe);
    if (g.length > 1) {
      const ux = Math.cos(k0.richtung), uy = Math.sin(k0.richtung);
      const us = g.flatMap(j => (koerper[j].geschosse.find(x => x.art === 'voll')?.umriss ?? []).map(p => p[0] * ux + p[1] * uy));
      laenge = Math.max(...us) - Math.min(...us);
    }
    const dach = kern ? f.dach : dachFuerHaus(f, laenge, k0.tiefe);
    return dach === 'flach' ? null : { dach, neigung: neigungNachRecht(f.neigung!, spanne, recht), ...(dach === 'sattel' && kopfbau(koerper, g) === i ? { quer: true as const } : {}) };
  });
}

/**
 * Welcher Aussenraum am Haus gezeichnet ist, aus den Wohnungen (aussenplatz.ts), und der Satz dazu. Bis zum 24. Dezember
 * versprach der Text «mit Loggien am Wohnen» und «gestaffelte Terrassen», gezeichnet war nichts davon (Lachen 151).
 */
function amHaus(h: Haus): { aussenraum: Aussenraumart; satz: string } {
  const w = h.grundrisse.flatMap(g => g.wohnungen), n = (a: string) => w.filter(x => x.aussenplatz?.art === a).length;
  const text = platzText(w);
  return { aussenraum: n('terrasse') && n('terrasse') >= n('balkon') && n('terrasse') >= n('loggia') ? 'terrassen' : n('balkon') > n('loggia') ? 'balkone' : 'loggien', satz: text ? ` Aussenraum: ${text}.` : '' };
}
const zahl = (n: number) => `${n} ${n === 1 ? 'Wohnung' : 'Wohnungen'}`;

function villa(h: Haus, satz: string): Hausgestalt {
  const { aussenraum, satz: raum } = amHaus(h), haus = h.name, grund = `${satz}${raum}`;
  return { haus, typ: 'villa', typName: 'Villa', dach: 'flach', neigung: null, attika: 'gestaffelt', aussenraum, wohnenRaumhoch: true, gesims: false, grund, quellen: [SPRACHE_QUELLEN.raumhoch, SPRACHE_QUELLEN.punkthaus, SPRACHE_QUELLEN.attika] };
}

function gestaltFuer(h: Haus, kern: boolean, ort: Pick<Ort, 'laerm' | 'aussicht' | 'wasser'> | null): Hausgestalt {
  const n = wohnungenIn(h), L = h.koerper.laenge, { aussenraum, satz } = amHaus(h);
  if (kern) return {
    haus: h.name, typ: L >= 24 ? 'zeile' : 'stadthaus', typName: 'Haus in der Kernzone', dach: 'sattel', neigung: 40, attika: 'keins', aussenraum, wohnenRaumhoch: false, gesims: true,
    grund: `Kernzone: Satteldach und Lochfenster mit Brüstung, wie die Häuser im Dorf (Annahme bis die Kernzonenvorschriften gelesen sind).${satz}`,
    quellen: [SPRACHE_QUELLEN.kernzone, SPRACHE_QUELLEN.bruestung, SPRACHE_QUELLEN.baender],
  };
  const see = !!ort?.wasser?.length, tal = ort?.aussicht != null;
  // Villa nur mit höchstens zwei Vollgeschossen: ein vier- oder fünfgeschossiges Haus ist ein Stadthaus, auch mit wenigen Wohnungen.
  const voll = h.koerper.geschosse.filter(g => g.art === 'voll').length;
  if (n <= 6 && L < 24 && voll <= 2) return villa(h, `${zahl(n)} auf ${Math.round(L)} m Länge${see ? ', Wasser in der Nähe' : tal ? ', Aussicht ins Tal' : ''}: Villa mit raumhoher Verglasung am Wohnen.`);
  // Lange Häuser: Zeile; Attika über Eck an der ruhigen Stirnseite, wenn die Strasse an einer Längsseite liegt.
  const strasseLaengs = ort?.laerm != null && (winkelZwischen(ort.laerm, h.vorn) < Math.PI / 4 || winkelZwischen(ort.laerm, h.vorn + Math.PI) < Math.PI / 4);
  if (L >= 30) return {
    haus: h.name, typ: 'zeile', typName: 'Zeile', dach: 'flach', neigung: null, attika: strasseLaengs ? 'ueberEck' : 'gestaffelt', aussenraum, wohnenRaumhoch: true, gesims: true,
    grund: `${Math.round(L)} m lang: Zeile mit Fenstern auf gemeinsamen Achsen und raumhohem Glas am Wohnen.${satz}`,
    quellen: [SPRACHE_QUELLEN.laubengang, SPRACHE_QUELLEN.balkone, SPRACHE_QUELLEN.baender, SPRACHE_QUELLEN.attika],
  };
  return {
    haus: h.name, typ: 'stadthaus', typName: 'Stadthaus', dach: 'flach', neigung: null, attika: strasseLaengs ? 'ueberEck' : 'gestaffelt', aussenraum, wohnenRaumhoch: true, gesims: true,
    grund: `${zahl(n)}: Stadthaus mit Fenstern auf gemeinsamen Achsen.${satz}`,
    quellen: [SPRACHE_QUELLEN.balkone, SPRACHE_QUELLEN.achsen, SPRACHE_QUELLEN.baender, SPRACHE_QUELLEN.attika],
  };
}

/**
 * Höhe des Erdgeschossbodens je Haus über dem des ersten Hauses seiner Figur (±0.00), Meter: 0 ausser bei versetzten
 * Geschossen am Hang (volumen.ts, `versatzAmHang`).
 */
export function versatzVon(haeuser: Pick<Haus, 'koerper'>[]): number[] {
  return gruppenVon(haeuser).map((g, i) => { const k = haeuser[i].koerper.kote, k0 = haeuser[g[0]].koerper.kote; return k == null || k0 == null ? 0 : k - k0; });
}
/** Je Haus die Häuser seiner Figur (zusammengebaut über Fugen, fugenVon), das erste zuerst; ein freistehendes allein. */
export function gruppenVon(haeuser: Pick<Haus, 'koerper'>[]): number[][] {
  const n = haeuser.length, nachbar = haeuser.map(() => new Set<number>());
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j && fugenVon(haeuser[i].koerper, [haeuser[j].koerper]).length) { nachbar[i].add(j); nachbar[j].add(i); }
  const aus: number[][] = haeuser.map(() => []);
  const gesehen = new Set<number>();
  for (let i = 0; i < n; i++) {
    if (gesehen.has(i)) continue;
    const g: number[] = [], stapel = [i];
    while (stapel.length) { const x = stapel.pop()!; if (gesehen.has(x)) continue; gesehen.add(x); g.push(x); stapel.push(...nachbar[x]); }
    g.sort((a, b) => a - b);
    for (const x of g) aus[x] = g;
  }
  return aus;
}
