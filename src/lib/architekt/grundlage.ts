/**
 * Was die Form bestimmt, bevor ein Haus gesetzt wird (24. Dezember, Julian nach der Ansicht West von Stäfa: «wie
 * Minecraft, immer dasselbe Rechteck … richtig wäre die Form anpassen an Land, BZO, was machbar ist, welche Form,
 * welche Nachbarn, was für Gestaltungsplan gilt, wie sehen Nachbarn aus»).
 *
 * Vier Schritte in dieser Reihenfolge, je mit Zahl und Quelle: 1 Land, 2 Recht, 3 Gestaltungsplan, 4 Nachbarn.
 * Daraus (Schritt 5, noch nicht gebaut) die machbaren Formen. Diese Datei rechnet keine Form: sie sammelt, was
 * gemessen oder gelesen ist, und sagt «nicht eingelesen» oder «nicht gemessen», wo nichts vorliegt.
 */
import { bzoFuer, type BzoGestaltung } from '@/lib/bzo';
import { flaecheMass, gemeinsam } from './geometrie';
import { himmelsrichtung, type Ort } from './projekt/ort';
import type { Kernzone } from './schutz';
import type { Baurecht, Festlegung, Lage } from './typen';
import { median, type Umgebung } from './umgebung';
import type { OerebSz } from './oereb-sz';

export interface Schritt {
  nr: 1 | 2 | 3 | 4;
  titel: string;
  satz: string;
  quelle: string;
}

export interface Entwurfsgrundlage {
  land: {
    flaeche: number;
    /** Gefälle in Prozent und Richtung bergab; null: Gelände nicht geladen. */
    gefaelle: number | null;
    falllinie: string | null;
    /** Höhenunterschied der geladenen Punkte, m. */
    spanne: number | null;
    zugang: string | null;
    laerm: string | null;
    sonneMittag: string | null;
    /** Bodenbedeckung auf der Parzelle laut Vermessung, m². Einzelbäume führt die Vermessung nicht. */
    boden: { gebaeude: number; frei: number; wald: number };
    quelle: string;
  };
  recht: {
    zone: string;
    kuerzel: string;
    grundmasse: string[];
    /** Dach- und Gestaltungsvorschriften im Wortlaut; leer und `eingelesen` false: nicht eingelesen. */
    gestaltung: { titel: string; fundstelle: string; wortlaut: string }[];
    gestaltungStufe: BzoGestaltung['stufe'] | 'nicht eingelesen';
    kernzonenplan: string[];
    vorwirkung: string[];
    quelle: string;
  };
  plan: {
    /** true: ein Sondernutzungsplan oder eine Pflicht ist auf der Parzelle in Kraft; false: keiner laut Quelle; null: unbekannt. */
    gilt: boolean | null;
    /** Pläne im Verfahren (öffentliche Auflage, festgesetzt, in Genehmigung): sie stehen in `eintraege`, gelten aber nicht. */
    verfahren: { text: string; status: string }[];
    eintraege: { text: string; inKraft: boolean; rechtsstatus: string | null; dokument: string | null }[];
    quelle: string;
  };
  nachbarn: {
    gemessen: 'swissBUILDINGS3D' | 'Vermessung und Register' | 'nicht gemessen';
    anzahl: number;
    dachformen: Partial<Record<string, number>>;
    firstParallelHang: { parallel: number; anzahl: number } | null;
    /** Mittlere Hälfte (25. bis 75. Perzentil), m über Gelände. */
    traufe: [number, number] | null;
    first: [number, number] | null;
    geschosse: number | null;
    abstand: number | null;
    koernung: number | null;
    quelle: string;
  };
  schritte: Schritt[];
}

const de = (n: number, s = 0) => n.toLocaleString('de-CH', { maximumFractionDigits: s, minimumFractionDigits: s });
const grad = (g: number) => (g * Math.PI) / 180;

function quantil(x: number[], q: number): number | null {
  if (!x.length) return null;
  const s = [...x].sort((a, b) => a - b), i = (s.length - 1) * q, u = Math.floor(i);
  return s[u] + (s[Math.min(u + 1, s.length - 1)] - s[u]) * (i - u);
}
const band = (x: number[]): [number, number] | null => {
  const a = quantil(x, 0.25), b = quantil(x, 0.75);
  return a === null || b === null ? null : [Math.round(a * 10) / 10, Math.round(b * 10) / 10];
};

/** Sondernutzungsplanung im ÖREB: Gestaltungsplan, Gestaltungsplanpflicht, Quartierplan, Sonderbauvorschriften. */
export const SONDERNUTZUNG = /gestaltungsplan|quartierplan|sondernutzung|sonderbauvorschrift|überbauungsplan/i;
const VORWIRKUNG = (f: Pick<Festlegung, 'rechtsstatus'>) => !!f.rechtsstatus && f.rechtsstatus !== 'inKraft';
/**
 * Wie weit eine Festlegung ist, die noch nicht gilt, nach dem Kürzel des Kantons («laufendeAenderung.oeffentliche_Auflage»). Leer, wo sie
 * in Kraft ist; ein Kürzel, das niemand gelesen hat, heisst «in Änderung».
 */
export function statusWort(rechtsstatus: string | null | undefined): string {
  if (!rechtsstatus || rechtsstatus === 'inKraft') return '';
  const s = rechtsstatus.toLowerCase(), weg = /aufhebung/.test(s) ? 'Aufhebung ' : '';
  return `${weg}${/auflage/.test(s) ? 'in öffentlicher Auflage' : /festsetzung/.test(s) ? 'festgesetzt' : /genehmigung/.test(s) ? 'in Genehmigung' : 'in Änderung'}, noch nicht rechtskräftig`;
}

/**
 * Was der Plan auf der Parzelle regelt. Ein Quartierplan legt Land um und erschliesst es (§§ 123, 126 und 128 PBG, im Wortlaut
 * gelesen am 25. Dezember 2026); Baufelder, Höhen und Dach stehen nur in einem Gestaltungsplan oder in Sonderbauvorschriften, die mit
 * ihm festgesetzt sein können (§ 129 Abs. 1 PBG). Vorher stand über jedem Quartierplan, er regle Höhen und Dach.
 */
export function sondernutzungSatz(texte: string[], sz = false): string {
  const quartier = texte.filter(t => /quartierplan/i.test(t) && !/gestaltungsplan|sondernutzung|sonderbauvorschrift|überbauungsplan/i.test(t)), rest = texte.filter(t => !quartier.includes(t));
  const teile = [`Es gilt: ${texte.join(', ')}.`];
  if (rest.length) teile.push(`Baufelder, Höhen und Dach stehen ${quartier.length ? `im Plan «${rest[0]}»` : 'im Plan'}, nicht in der Grundordnung.`);
  if (quartier.length) teile.push(`Ein Quartierplan regelt Landumlegung und Erschliessung${sz ? '' : ' (§§ 123 ff. PBG)'}${rest.length ? '.' : '; für Baufeld, Höhe und Dach gilt die Grundordnung, ausser mit ihm sind Sonderbauvorschriften oder ein Gestaltungsplan festgesetzt' + (sz ? '' : ' (§ 129 PBG)') + ': beim Bauamt nachfragen.'}`);
  return teile.join(' ');
}
/**
 * Pläne im Verfahren: nie «Es gilt». Bis zum 25. Dezember 2026 stand das über einem Gestaltungsplan in öffentlicher Auflage (Maur,
 * Kehlhofstrasse 22). Was er bringt, liest die Studie nicht; ob er dem Projekt entgegensteht, sagt nur das Bauamt.
 */
export function verfahrenSatz(plaene: { text: string; status: string }[]): string {
  if (!plaene.length) return '';
  const einer = plaene.length === 1;
  return `Noch nicht rechtskräftig: ${plaene.map(p => `${p.text} (${p.status.replace(/, noch nicht rechtskräftig$/, '')})`).join(', ')}. Vor dem Projekt beim Bauamt klären, was ${einer ? 'er' : 'sie'} für dieses Grundstück ${einer ? 'vorsieht' : 'vorsehen'} und ob ${einer ? 'er' : 'sie'} das Projekt schon jetzt ${einer ? 'einschränkt' : 'einschränken'}.`;
}

export function entwurfsgrundlage(a: {
  lage: Lage; recht: Baurecht; ort: Ort | null; kern: Kernzone; umgebung?: Umgebung | null; oerebSz?: OerebSz | null;
}): Entwurfsgrundlage {
  const { lage, recht, ort, kern } = a;
  const sz = lage.kanton === 'SZ';
  const p = lage.parzelle;

  // 1 Land
  const auf = (art: string[]) => lage.boden.filter(b => art.includes(b.art)).reduce((s, b) => s + flaecheMass(gemeinsam(p.umriss, b.umriss)), 0);
  const g = ort?.gelaende ?? null;
  const hang = a.umgebung?.hang ?? null;
  const gefaelle = g ? Math.round(g.neigung * 1000) / 10 : hang ? hang.neigungProzent : null;
  const fall = g?.fall ?? (hang ? grad(hang.richtung) : null);
  const land: Entwurfsgrundlage['land'] = {
    flaeche: p.flaeche,
    gefaelle,
    falllinie: fall === null || (gefaelle !== null && gefaelle < 1) ? null : himmelsrichtung(fall),
    spanne: g ? Math.round(g.spanne * 10) / 10 : null,
    zugang: ort?.zugang ? `${ort.zugang.art === 'strasse' ? 'Strasse' : 'Weg'} im ${himmelsrichtung(ort.zugang.richtung)}` : null,
    laerm: ort?.laerm != null ? himmelsrichtung(ort.laerm) : null,
    sonneMittag: ort ? himmelsrichtung(ort.sonne.mittag) : null,
    boden: { gebaeude: Math.round(auf(['gebaeude'])), frei: Math.max(0, Math.round(p.flaeche - auf(['gebaeude']))), wald: Math.round(auf(['wald'])) },
    quelle: `Amtliche Vermessung (Umriss, Bodenbedeckung; Einzelbäume nicht geführt), swissALTI3D (Gelände${g ? `, ${g.punkte} Punkte` : ''}), Sonnenstand berechnet`,
  };

  // 2 Recht
  const bzo = sz ? null : bzoFuer('ZH', recht.gemeinde);
  const gest = bzo?.gestaltung ?? null;
  const k = recht.kuerzel.toUpperCase();
  const regeln = gest ? gest.regeln.filter(r => !r.zonen || r.zonen.some(z => k.startsWith(z))) : [];
  const m = (x: { wert: number } | null | undefined, t: string, e = '') => (x ? `${t} ${de(x.wert, 2).replace(/\.00$/, '')}${e}` : null);
  const grundmasse = [
    recht.ziffer ? (recht.ziffer.art === 'AZ' ? `Ausnützungsziffer ${de(recht.ziffer.wert * 100)} %` : `${recht.ziffer.grundflaeche ? 'Flächennutzungsziffer' : 'Baumassenziffer'} ${de(recht.ziffer.wert, 2)}`) : 'keine Ziffer',
    m(recht.vollgeschosse, 'Vollgeschosse'),
    recht.hoehe ? `${recht.hoehe.name} ${de(recht.hoehe.wert, 1)} m` : null,
    `Grundabstand ${de(recht.grundabstand.wert, 1)} m${recht.abstaendeGelesen ? '' : ' (kantonal, Bauordnung nicht eingelesen)'}`,
  ].filter((x): x is string => !!x);
  const kp = lage.festlegungen.filter(f => /kernzonenplan|bezeichnete geb|baubereich|firstrichtung|gartenbereich/i.test(f.text) && !VORWIRKUNG(f));
  const vorwirkung = lage.festlegungen.filter(VORWIRKUNG).map(f => `${f.text}, ${statusWort(f.rechtsstatus)}`);
  const recht2: Entwurfsgrundlage['recht'] = {
    zone: recht.zone, kuerzel: recht.kuerzel, grundmasse,
    gestaltung: regeln.map(r => ({ titel: r.titel, fundstelle: r.fundstelle, wortlaut: r.wortlaut })),
    gestaltungStufe: gest ? gest.stufe : 'nicht eingelesen',
    kernzonenplan: kp.map(f => f.anteil != null && f.anteil < 1 ? `${f.text} (${de(f.anteil * p.flaeche)} m²)` : f.text),
    vorwirkung,
    quelle: [recht.erlass ? `${recht.erlass.titel}, Stand ${recht.erlass.stand}` : 'Bauordnung nicht eingelesen', gest ? `Gestaltung ${gest.stufe}` : null, sz ? 'ÖREB Kanton Schwyz' : 'ÖREB Kanton Zürich (überlagernde Festlegungen)'].filter(Boolean).join('; '),
  };

  // 3 Gestaltungsplan und Sondernutzung
  let plan: Entwurfsgrundlage['plan'];
  if (sz) {
    const o = a.oerebSz ?? null;
    const betroffen = o ? o.betroffen.filter(t => SONDERNUTZUNG.test(`${t.thema} ${t.legende}`)) : [];
    plan = o
      ? { gilt: betroffen.some(t => t.rechtskraeftig), verfahren: betroffen.filter(t => !t.rechtskraeftig).map(t => ({ text: t.legende, status: t.status || 'in Änderung' })), eintraege: betroffen.map(t => ({ text: t.legende, inKraft: t.rechtskraeftig, rechtsstatus: t.status, dokument: null })),
        quelle: `ÖREB-Auszug Kanton Schwyz vom ${o.stand}: «Sondernutzungsplanung» ${o.nichtBetroffen.some(t => /sondernutzung/i.test(t)) ? 'nicht betroffen' : 'betroffen'}` }
      : { gilt: null, verfahren: [], eintraege: [], quelle: 'ÖREB-Auszug Kanton Schwyz: in der Tafel «ÖREB» unten nachsehen' };
  } else {
    const nicht = lage.luecken.some(l => /überlagernde Festlegungen/i.test(l));
    const sn = lage.festlegungen.filter(f => SONDERNUTZUNG.test(f.text));
    plan = nicht
      ? { gilt: null, verfahren: [], eintraege: [], quelle: 'Überlagernde Festlegungen des Kantons nicht geladen' }
      : { gilt: sn.some(f => !VORWIRKUNG(f)), verfahren: sn.filter(VORWIRKUNG).map(f => ({ text: f.text, status: statusWort(f.rechtsstatus) })), eintraege: sn.map(f => ({ text: f.text, inKraft: !VORWIRKUNG(f), rechtsstatus: f.rechtsstatus, dokument: f.dokument })),
        quelle: 'maps.zh.ch WFS ogd-0155 (überlagernde Festlegungen, in Kraft und projektiert) und ogd-0021 (Quartierpläne), auf der Parzelle' };
  }

  // 4 Nachbarn
  let nachbarn: Entwurfsgrundlage['nachbarn'];
  const u = a.umgebung ?? null;
  if (u) {
    const typen = u.typen;
    nachbarn = {
      gemessen: 'swissBUILDINGS3D', anzahl: u.hauptbauten,
      dachformen: Object.fromEntries(Object.entries(u.dachformen).filter(([, n]) => n > 0)),
      firstParallelHang: u.firstZumHang ? { parallel: u.firstZumHang.parallel, anzahl: u.firstZumHang.anzahl } : null,
      traufe: band(typen.map(t => t.traufhoehe).filter((x): x is number => x !== null)),
      first: band(typen.map(t => t.firsthoehe).filter((x): x is number => x !== null)),
      geschosse: u.geschosse, abstand: u.abstand, koernung: u.koernung,
      quelle: `swissBUILDINGS3D 3.0 (Traufe, First, Dachflächen; Dachform geschätzt, Annahme)${u.geschosse != null ? ', Gebäuderegister' : ''}, ${u.radius} m Umkreis`,
    };
  } else if (ort && ort.nachbarhaeuser.length) {
    const h = ort.nachbarhaeuser;
    nachbarn = {
      gemessen: 'Vermessung und Register', anzahl: h.length, dachformen: {}, firstParallelHang: null,
      traufe: band(h.map(x => x.hoehe)), first: null,
      geschosse: median(h.map(x => x.geschosse).filter(x => x > 0)), abstand: null,
      koernung: Math.round(median(h.map(x => flaecheMass(x.umriss))) ?? 0) || null,
      quelle: 'Amtliche Vermessung (Fussabdruck), Gebäuderegister (Geschosse; Höhe = Geschosse × 3 m, Annahme). Dachformen nicht gemessen',
    };
  } else {
    nachbarn = { gemessen: 'nicht gemessen', anzahl: 0, dachformen: {}, firstParallelHang: null, traufe: null, first: null, geschosse: null, abstand: null, koernung: null, quelle: 'keine Nachbarhäuser geladen' };
  }

  // Die vier Sätze, je einer pro Schritt
  const s1 = [`${de(land.flaeche)} m²`,
    land.gefaelle === null ? 'Gelände nicht geladen' : land.falllinie ? `${de(land.gefaelle, 1)} % Gefälle nach ${land.falllinie}` : 'eben',
    land.zugang ? `${land.zugang} an der Grenze` : null,
    land.sonneMittag ? `Sonne mittags im ${land.sonneMittag}` : null,
    !lage.boden.length ? 'was heute darauf steht, ist nicht geladen' : land.boden.gebaeude > 0 ? `heute ${de(land.boden.gebaeude)} m² überbaut` : 'heute unbebaut',
    land.boden.wald > 0 ? `${de(land.boden.wald)} m² Wald` : null].filter(Boolean).join(', ') + '.';
  const dach = regeln.find(r => r.art === 'dachform');
  const s2 = `${recht.zone}${kern.bezeichnet ? ', Haus im Kernzonenplan bezeichnet' : ''}; ${grundmasse.slice(0, 2).join(', ')}. `
    + (dach ? `Dach: «${dach.wortlaut}» (${dach.fundstelle.replace(/ \((S\. \d+)\)/, ', $1')}).` : gest ? 'Keine Dachvorschrift für diese Zone gelesen.'
      : recht.dachneigung ? `Dach höchstens ${de(recht.dachneigung.wert)}° geneigt (${recht.dachneigung.herkunft.quelle}); weitere Gestaltungsvorschriften nicht eingelesen.` : 'Dach- und Gestaltungsvorschriften nicht eingelesen.')
    + (vorwirkung.length ? ` Im Verfahren: ${vorwirkung.length === 1 ? vorwirkung[0] : `${vorwirkung.length} Festlegungen, noch nicht rechtskräftig`}.` : '');
  const s3 = plan.gilt === null ? 'Ob ein Gestaltungsplan gilt, ist nicht geladen.'
    : [plan.gilt ? sondernutzungSatz(plan.eintraege.filter(e => e.inKraft).map(e => e.text), sz) : plan.verfahren.length ? 'Kein Plan in Kraft.' : 'Kein Gestaltungsplan, kein Quartierplan, keine Gestaltungsplanpflicht auf der Parzelle.', verfahrenSatz(plan.verfahren)].filter(Boolean).join(' ');
  const formen = Object.entries(nachbarn.dachformen).sort((x, y) => y[1] - x[1]);
  const s4 = nachbarn.anzahl === 0 ? 'Keine Nachbarhäuser gemessen.'
    : [`${nachbarn.anzahl} Hauptbauten`,
      formen.length ? `${formen[0][1]} von ${nachbarn.anzahl} ${formen[0][0]}` : null,
      nachbarn.firstParallelHang && nachbarn.firstParallelHang.anzahl ? `First bei ${nachbarn.firstParallelHang.parallel} von ${nachbarn.firstParallelHang.anzahl} parallel zum Hang` : null,
      nachbarn.traufe ? `${nachbarn.gemessen === 'swissBUILDINGS3D' ? 'Traufe' : 'Höhe'} ${de(nachbarn.traufe[0], 1)} bis ${de(nachbarn.traufe[1], 1)} m` : null,
      nachbarn.geschosse ? `meist ${de(nachbarn.geschosse)} Geschosse` : null,
      nachbarn.koernung ? `Körnung ${de(nachbarn.koernung)} m²` : null].filter(Boolean).join(', ') + '.';

  return {
    land, recht: recht2, plan, nachbarn,
    schritte: [
      { nr: 1, titel: 'Land', satz: s1, quelle: land.quelle },
      { nr: 2, titel: 'Recht', satz: s2, quelle: recht2.quelle },
      { nr: 3, titel: 'Gestaltungsplan', satz: s3, quelle: plan.quelle },
      { nr: 4, titel: 'Nachbarn', satz: s4, quelle: nachbarn.quelle },
    ],
  };
}
