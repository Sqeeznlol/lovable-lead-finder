/**
 * Was um die Häuser liegt, wie ein Architekt es im Lageplan zeichnet:
 * der Hauseingang an der Zugangsseite mit Vorplatz und Weg zur Strasse,
 * die Gärten der Erdgeschosswohnungen mit Sitzplatz zur Wohnseite und die
 * Fläche, die für Spiel und Erholung bleibt.
 *
 *   Vorplatz vor dem Hauseingang 1.40 × 1.70 m eben (HFA-Richtlinie WHA,
 *   architekt-wissen Z. 36); Wege höchstens 6 %, sonst Rampe von Höhe ÷ 0.06,
 *   Hauptweg 1.80 m breit (WHA Kap. 1). Sitzplatz 2.00 m tief wie Balkon und
 *   Loggia (HFA; Programm Unteraffoltern III). EG-Wohnungen mit Garten und
 *   Vorzone (PWG Schürgistrasse, Jury S. 35). Spiel- und Erholungsflächen:
 *   § 248 PBG «in angemessenem Umfang»; Kloten Art. 24 BZO ab acht Wohnungen
 *   20 % der Wohn- und Arbeitsflächen.
 *
 * Der private Garten reicht von der Wohnseite bis zur Tiefe des
 * Grundabstands (Annahme: was dahinter liegt, bleibt gemeinsam), im
 * Grundstück und nicht unter einem anderen Haus.
 */
import { flaecheMass, gemeinsam, ohne, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import { MINDESTABSTAND } from '@/lib/architekt/baufeld';
import type { Baurecht, Variante } from '@/lib/architekt/typen';
import { himmelsrichtung, sonnenAnteil, WEG_NEIGUNG, zurStrasse } from './ort';
import type { Befund, Haus, Quelle, Rechteck, Seite, Wohnung } from './typen';

const HFA = 'https://hindernisfreie-architektur.ch/wp-content/uploads/2026/01/Richtlinie_WHA_interaktiv.pdf';
const PWG = 'https://www.pwg.ch/fileadmin/user_upload/Sch%C3%BCrgistrasse_60__62_Jurybericht_Ersatzneubau_web.pdf';
const PBG = 'https://www.notes.zh.ch/appl/zhlex_r.nsf/WebView/3B9E9F2232301FF3C1258D2A00290112/$File/700.1_7.9.75_131.pdf';

export const AUSSEN = {
  /** Vorplatz vor dem Hauseingang: tief × breit, Meter. */
  vorplatz: { tiefe: 1.4, breite: 1.7 },
  sitzplatz: 2.0,
  hauptweg: 1.8,
};
export const AUSSEN_QUELLE = {
  vorplatz: { art: 'Norm', text: 'HFA-Richtlinie WHA: vor Lifttüren und Hauseingang ebene Fläche mindestens 1.40 × 1.70 m', url: HFA } as Quelle,
  weg: { art: 'Norm', text: 'WHA Kap. 1 Zugang: Wege höchstens 6 % Neigung, Hauptweg 1.80 m; steiler eine Rampe bis 12 %', url: HFA } as Quelle,
  garten: { art: 'Praxis', text: 'PWG Schürgistrasse, Jurybericht S. 35: EG-Wohnungen mit Garten und Vorzone; Sitzplatz 2.00 m tief wie Balkon (HFA)', url: PWG } as Quelle,
  spiel: { art: 'Gesetz', text: '§ 248 PBG ZH: bei Mehrfamilienhäusern Spiel-, Garten- oder Ruheflächen in angemessenem Umfang', url: PBG } as Quelle,
  kloten: { art: 'Gesetz', text: 'BZO Kloten Art. 24: ab acht Wohnungen Spiel- und Erholungsflächen mindestens 20 % der Wohn- und Arbeitsflächen' } as Quelle,
  lage: { art: 'Annahme', text: 'Annahme: Hauseingang am Treppenhaus auf der Rückseite; Weg in gerader Linie zur Mitte der Strassengrenze' } as Quelle,
  sonne: { art: 'Praxis', text: 'PWG Schürgistrasse, Jurybericht S. 35: im EG keine Nebenräume an der Sonnenseite, EG-Wohnungen mit Garten; Garten vor der sonnigsten Fassade der Wohnung, die nicht an der Strasse liegt (Sonnenstunden am 20. März)', url: PWG } as Quelle,
  hang: { art: 'Gesetz', text: '§ 302 Abs. 2 PBG: Fenster von Wohnräumen über dem Erdreich; am Hang liegt der Sockel nur talseitig frei, dort die Gärten', url: PBG } as Quelle,
};

export interface Eingang {
  haus: string;
  /** Mitte der Haustür und Vorplatz davor, im Landesnetz. */
  tuer: Punkt;
  vorplatz: Flaeche;
  /** Weg vom Vorplatz zur Strasse; null ohne Zugang. */
  weg: Punkt[] | null;
  laenge: number;
  /** Gefälle des Wegs aus dem Gelände, Anteil; null ohne Gelände. */
  gefaelle: number | null;
  /** Länge der Rampe, die es braucht, wenn der Weg steiler als 6 % ist, Meter. */
  rampe: number | null;
  /** Die Strasse liegt vor der Wohnseite: der Weg führt um das Haus. */
  umDasHaus: boolean;
}

export interface Garten {
  nr: string; haus: string; sitzplatz: Flaeche; garten: Flaeche; m2: number; sitzplatzM2: number;
  /** Vor welcher Fassade der Wohnung, und wie viel Sonne sie am 20. März hat (Anteil der Sonnenstunden). */
  seite: Seite; sonne: number | null;
  /** Im Sockel am Hang (talseitig) statt im Erdgeschoss. */
  sockel: boolean;
}

export interface Aussenraum {
  eingaenge: Eingang[];
  gaerten: Garten[];
  /** Was vom Grundstück für Spiel und Erholung bleibt, m², und was die Gemeinde verlangt (null: nicht beziffert). */
  frei: { m2: number; soll: number | null };
  befunde: Befund[];
}

const de = (n: number, s = 0) => n.toLocaleString('de-CH', { minimumFractionDigits: s, maximumFractionDigits: s });

/** Das Achssystem eines Hauses ins Landesnetz (wie `achsen` in index.ts, ohne Abhängigkeit im Kreis). */
function insNetz(h: Haus) {
  const k = h.koerper, vorn = h.vorn;
  const ex: Punkt = [Math.cos(vorn + Math.PI / 2), Math.sin(vorn + Math.PI / 2)], ey: Punkt = [Math.cos(vorn), Math.sin(vorn)];
  return ([x, y]: Punkt): Punkt => [k.mitte[0] + (x - k.laenge / 2) * ex[0] + (y - k.tiefe / 2) * ey[0], k.mitte[1] + (x - k.laenge / 2) * ex[1] + (y - k.tiefe / 2) * ey[1]];
}
const winkelVon = (h: Haus, sd: Seite) => (sd === 'vorn' ? h.vorn : sd === 'hinten' ? h.vorn + Math.PI : sd === 'ende' ? h.vorn + Math.PI / 2 : h.vorn - Math.PI / 2);

/** Ein Streifen vor einer Fassade des Hauses (L × T), `von` bis `bis` entlang der Fassade, `tiefe` nach aussen. */
function vor(sd: Seite, von: number, bis: number, tiefe: number, L: number, T: number): Rechteck {
  if (sd === 'vorn') return { x0: von, y0: T, x1: bis, y1: T + tiefe };
  if (sd === 'hinten') return { x0: von, y0: -tiefe, x1: bis, y1: 0 };
  if (sd === 'ende') return { x0: L, y0: von, x1: L + tiefe, y1: bis };
  return { x0: -tiefe, y0: von, x1: 0, y1: bis };
}
const rechteck = (P: (p: Punkt) => Punkt, x0: number, y0: number, x1: number, y1: number): Flaeche => [[[P([x0, y0]), P([x1, y0]), P([x1, y1]), P([x0, y1])]]];

export function aussenraum(v: Variante, haeuser: Haus[], wohnungen: Wohnung[], hnf: number, recht?: Partial<Pick<Baurecht, 'gemeinde' | 'grundabstand'>>): Aussenraum {
  const grund = v.baufeld.grundstueck;
  const ort = v.ort ?? null;
  const fuss: Flaeche = v.koerper.map(k => [k.geschosse.find(g => g.art !== 'attika')!.umriss]);
  const eingaenge: Eingang[] = [], gaerten: Garten[] = [];
  const tiefeGarten = recht?.grundabstand?.wert ?? MINDESTABSTAND;

  for (const h of haeuser) {
    const P = insNetz(h);
    const T = h.koerper.tiefe;
    const eg = h.grundrisse.find(g => g.geschoss.name === 'Erdgeschoss') ?? h.grundrisse.find(g => g.geschoss.art === 'voll');
    if (!eg) continue;
    // Der Hauseingang liegt am Treppenhaus, auf der Rückseite: dort, wo der Kern an die Fassade stösst. Die Rückseite
    // ist die Zugangsseite, wo eine Strasse an einer Längsseite liegt (ort.ts, grundrissAmOrt). Jedes Treppenhaus hat
    // seinen eigenen Eingang mit dem kürzesten Weg zur Strasse.
    for (const [ki, c] of eg.kerne.entries()) {
      const kern = c.rahmen;
      const xm = (kern.x0 + kern.x1) / 2;
      const tuer = P([xm, 0]);
      const vorplatz = rechteck(P, xm - AUSSEN.vorplatz.breite / 2, -AUSSEN.vorplatz.tiefe, xm + AUSSEN.vorplatz.breite / 2, 0);
      const aussenKante = P([xm, -AUSSEN.vorplatz.tiefe]);
      let weg: Punkt[] | null = null, laenge = 0, gefaelle: number | null = null, rampe: number | null = null, umDasHaus = false;
      if (ort?.zugang) {
        const z = ort.zugang.mitte;
        // Liegt die Strasse vor der Wohnseite, führt der Weg um die Stirnseite, die ihr näher ist.
        const ey: Punkt = [Math.cos(h.vorn), Math.sin(h.vorn)];
        umDasHaus = (z[0] - h.koerper.mitte[0]) * ey[0] + (z[1] - h.koerper.mitte[1]) * ey[1] > T / 2;
        if (umDasHaus) {
          const xa = -1, xb = h.koerper.laenge + 1;
          const naeher = (x: number) => { const q = P([x, T / 2]); return Math.hypot(q[0] - z[0], q[1] - z[1]); };
          const x = naeher(xa) <= naeher(xb) ? xa : xb;
          weg = [aussenKante, P([x, -AUSSEN.vorplatz.tiefe]), P([x, T + 1]), z];
        } else weg = [aussenKante, z];
        for (let i = 1; i < weg.length; i++) laenge += Math.hypot(weg[i][0] - weg[i - 1][0], weg[i][1] - weg[i - 1][1]);
        const g = ort.gelaende;
        if (g && laenge > 0.5) {
          // Höhenunterschied aus der Ebene des Geländes: entlang der Fallrichtung fällt es um die Neigung.
          const dh = g.fall == null ? 0 : g.neigung * ((z[0] - aussenKante[0]) * Math.cos(g.fall) + (z[1] - aussenKante[1]) * Math.sin(g.fall));
          gefaelle = Math.abs(dh) / laenge;
          rampe = gefaelle > WEG_NEIGUNG + 1e-9 ? Math.abs(dh) / WEG_NEIGUNG : null;
        }
      }
      eingaenge.push({ haus: eg.kerne.length > 1 ? `${h.name}, Treppenhaus ${ki + 1}` : h.name, tuer, vorplatz, weg, laenge, gefaelle, rampe, umDasHaus });
    }
    // Gärten: an den Erdgeschosswohnungen, am Hang an den Wohnungen im Sockel (talseitig, nur dort über dem
    // Erdreich). Je Wohnung vor der sonnigsten ihrer Fassaden mit Wohnräumen, die nicht an der Strasse liegt (PWG S. 35);
    // der Sitzplatz vor dem Wohnen/Essen, wo es an dieser Fassade liegt.
    const sockelG = h.koerper.sockel && h.koerper.grundriss === 'hang' ? h.grundrisse.find(g => g.geschoss.art === 'unter' && g.wohnungen.length) : undefined;
    const gg = sockelG ?? eg;
    const L = h.koerper.laenge;
    const vorplaetze = eingaenge.filter(e => e.haus.startsWith(h.name)).map(e => e.vorplatz);
    const liste: NonNullable<typeof gg.garten> = [];
    for (const w of gg.wohnungen) {
      const wohn = w.raeume.filter(r => r.art === 'wohnen' || r.art === 'zimmer');
      // Am Hang liegt die Bergseite (hinten) höher als der Boden: dort kein Garten.
      const seiten = sockelG ? ['vorn' as Seite] : [...new Set(wohn.flatMap(r => r.fassaden))].filter(sd => h.koerper.grundriss !== 'hang' || sd !== 'hinten');
      const wert = (sd: Seite) => (ort ? sonnenAnteil(winkelVon(h, sd), ort) : sd === 'vorn' ? 1 : 0);
      const ruhig = seiten.filter(sd => !zurStrasse(winkelVon(h, sd), ort));
      const wahl = (ruhig.length ? ruhig : seiten).reduce<Seite | null>((a, sd) => (a == null || wert(sd) > wert(a) + 1e-9 ? sd : a), null) ?? 'vorn';
      const quer = wahl === 'vorn' || wahl === 'hinten';
      const an = (r: { teile: Rechteck[] }) => r.teile.filter(t => (wahl === 'vorn' ? Math.abs(t.y1 - gg.band.y1) < 0.01 : wahl === 'hinten' ? Math.abs(t.y0 - gg.band.y0) < 0.01 : wahl === 'ende' ? Math.abs(t.x1 - gg.band.x1) < 0.01 : Math.abs(t.x0 - gg.band.x0) < 0.01));
      const spanne = (ts: Rechteck[]) => (ts.length ? [Math.min(...ts.map(t => (quer ? t.x0 : t.y0))), Math.max(...ts.map(t => (quer ? t.x1 : t.y1)))] : null);
      const ganz = spanne(w.raeume.flatMap(an)) ?? spanne(w.raeume.flatMap(r => r.teile))!;
      // Der Sitzplatz liegt vor Wohnen/Essen und der Loggia, wo sie an dieser Fassade liegen.
      const wohnen = w.raeume.filter(r => r.art === 'wohnen' || r.art === 'loggia');
      const sitz = spanne(wohnen.flatMap(an)) ?? ganz;
      const rein = (f: Flaeche) => ohne(gemeinsam(f, grund), fuss, ...vorplaetze);
      const flaeche = (r: Rechteck) => rechteck(P, r.x0, r.y0, r.x1, r.y1);
      const gR = vor(wahl, ganz[0], ganz[1], tiefeGarten, L, T), sR = vor(wahl, sitz[0], sitz[1], AUSSEN.sitzplatz, L, T);
      const garten = rein(flaeche(gR)), sitzplatz = rein(flaeche(sR));
      gaerten.push({ nr: w.nr, haus: h.name, garten, sitzplatz, m2: flaecheMass(garten), sitzplatzM2: flaecheMass(sitzplatz), seite: wahl, sonne: ort ? wert(wahl) : null, sockel: !!sockelG });
      liste.push({ nr: w.nr, seite: wahl, sitzplatz: sR });
    }
    gg.garten = liste;
  }

  const gartenM2 = gaerten.reduce((s, g) => s + g.m2, 0);
  const wegM2 = eingaenge.reduce((s, e) => s + e.laenge * AUSSEN.hauptweg + AUSSEN.vorplatz.tiefe * AUSSEN.vorplatz.breite, 0);
  const frei = Math.max(0, flaecheMass(ohne(grund, fuss)) - gartenM2 - wegM2);
  const kloten = recht?.gemeinde === 'Kloten';
  const soll = kloten && wohnungen.length >= 8 ? 0.2 * hnf : null;

  const befunde: Befund[] = [];
  for (const e of eingaenge) {
    befunde.push({
      // Ein Eingang, zu dem man um das Haus gehen muss, liegt nicht an der Zugangsseite: ein Konflikt, kein Befund «gut».
      regel: 'Hauseingang mit Vorplatz', hart: false, ok: !e.umDasHaus,
      ist: `am Treppenhaus auf der Rückseite, Vorplatz ${de(AUSSEN.vorplatz.tiefe, 2)} × ${de(AUSSEN.vorplatz.breite, 2)} m${e.weg ? `, Weg ${de(e.laenge)} m zur Strasse${e.umDasHaus ? ' um das Haus (die Strasse liegt vor der Wohnseite)' : ''}` : ', ohne Zugang (keine Strasse gefunden)'}`,
      soll: 'an der Zugangsseite; Haustür 1.00 m, davor 1.40 × 1.70 m eben', quelle: AUSSEN_QUELLE.vorplatz, wo: e.haus,
    });
    if (e.gefaelle != null) befunde.push({
      regel: 'Weg zum Hauseingang', hart: false, ok: e.rampe == null,
      ist: `${de(e.gefaelle * 100, 1)} % Gefälle aus dem Gelände${e.rampe != null ? `: Rampe von ${de(e.rampe)} m nötig` : ''}`,
      soll: 'höchstens 6 %, sonst Rampe Höhe ÷ 0.06', quelle: AUSSEN_QUELLE.weg, wo: e.haus,
    });
  }
  if (gaerten.length) {
    const klein = gaerten.filter(g => g.sitzplatzM2 < 6 - 1e-6);
    befunde.push({
      regel: 'Gärten im Erdgeschoss', hart: false, ok: !klein.length,
      ist: `${gaerten.length} ${gaerten.length === 1 ? 'Wohnung' : 'Wohnungen'}${gaerten.some(g => g.sockel) ? ' im Sockel' : ''} mit Sitzplatz ${de(AUSSEN.sitzplatz, 2)} m tief und Garten bis ${de(tiefeGarten, 1)} m, zusammen ${de(gartenM2)} m²${klein.length ? `; zu klein: ${klein.map(g => g.nr).join(', ')}` : ''}`,
      soll: 'Sitzplatz ≥ 6 m², Garten zur Wohnseite', quelle: AUSSEN_QUELLE.garten,
    });
    const schattig = gaerten.filter(g => g.sonne != null && g.sonne < 0.5 - 1e-9);
    befunde.push({
      regel: gaerten.some(g => g.sockel) ? 'Gartenwohnungen im Sockel talseitig' : 'Gärten auf der Sonnenseite', hart: false, ok: !schattig.length,
      ist: gaerten.map(g => `${g.nr} nach ${himmelsrichtung(winkelVon(haeuser.find(h => h.name === g.haus)!, g.seite))}${g.sonne != null ? ` (${de(g.sonne * 100)} %)` : ''}`).join(', ') + (schattig.length ? `; weniger als die Hälfte der Sonnenstunden: ${schattig.map(g => g.nr).join(', ')}` : ''),
      soll: gaerten.some(g => g.sockel) ? 'Garten vor der Talseite, dort liegt der Sockel frei; mindestens die Hälfte der Sonnenstunden am 20. März' : 'vor der sonnigsten Fassade mit Wohnräumen, nicht an der Strasse; mindestens die Hälfte der Sonnenstunden am 20. März',
      quelle: gaerten.some(g => g.sockel) ? AUSSEN_QUELLE.hang : AUSSEN_QUELLE.sonne,
    });
  }
  befunde.push(soll != null
    ? { regel: 'Spiel- und Erholungsflächen', hart: true, ok: frei >= soll - 1e-6, ist: `${de(frei)} m² frei (ohne Häuser, Gärten, Vorplätze und Wege)`, soll: `≥ ${de(soll)} m² (20 % von ${de(hnf)} m² Wohnfläche)`, quelle: AUSSEN_QUELLE.kloten }
    : { regel: 'Spiel- und Erholungsflächen', hart: false, ok: frei > 0, ist: `${de(frei)} m² frei (ohne Häuser, Gärten, Vorplätze und Wege)`, soll: kloten ? 'in angemessenem Umfang (Art. 24 BZO erst ab acht Wohnungen)' : 'in angemessenem Umfang; die Bauordnung der Gemeinde ist dafür nicht eingelesen', quelle: AUSSEN_QUELLE.spiel });
  if (ort?.zugang && v.koerper.some(k => k.sockel)) {
    const s = v.koerper.find(k => k.sockel)!.sockel!;
    befunde.push({ regel: 'Zufahrt der Tiefgarage am Hang', hart: false, ok: true, ist: `von der Strasse im ${himmelsrichtung(ort.zugang.richtung)}; das Gelände fällt unter dem Haus um ${de(s.unterschied, 1)} m nach ${himmelsrichtung(s.fall)}`, soll: 'Rampe auf der Seite, auf der das Gelände sie kurz macht', quelle: { art: 'Annahme', text: 'Annahme der Studie; Rampe höchstens 15 % (VSS 40 291 Ziff. 20.5)' } });
  }
  return { eingaenge, gaerten, frei: { m2: frei, soll }, befunde };
}
