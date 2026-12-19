/**
 * Das Bauprojekt: aus jedem Haus der gewählten Variante Grundrisse je
 * Geschoss, mit Treppenhaus, Lift und Wohnungen, Wohnungsliste,
 * Flächen nach SIA 416 und Befunden mit Quelle (Stufe 3, docs/smart-architekt.md).
 *
 * Gerechnet wird im Achssystem des Hauses (typen.ts); ins Landesnetz geht
 * es nur über `inLandesnetz`. Die Rechnung läuft im Worker der Studie.
 *
 * Grenzen: die Häuser der Studie sind Rechtecke, die Wohnungen
 * durchgesteckt oder einbündig; Winkelhäuser, Laubengänge und Dreispänner
 * kennt das Projekt noch nicht. Es ersetzt kein Baugesuch.
 */
import { flaecheMass, gemeinsam, ohne, vereint, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import { hauptseiteFuer, VOLUMEN_ANNAHMEN } from '@/lib/architekt/volumen';
import type { Annahme, Baukoerper, Baurecht, Geschoss, Variante } from '@/lib/architekt/typen';
import { belegen } from './belegung';
import { tiefgarage } from './garage';
import { aussenraum } from './aussen';
import { himmelsrichtung, sonnenAnteil, winkelZwischen, zurStrasse } from './ort';
import { KERN_BREITE, KERN_BREITE_OHNE_LIFT, LIFT_AB_WOHNUNGEN, MASSE, MASSE_QUELLE, MIX_QUELLE, Q, WEK_QUELLE } from './katalog';
import { kern, kernRaeume } from './kern';
import { musterFuer, planeWohnung, type Lage } from './raeume';
import { ring, raum, rechteckM2, umrisseSetzen } from './raum';
import { befundeWohnung, FENSTER_QUELLE, fensterSetzen, himmel, nordwaerts } from './regeln';
import type { Bauprojekt, Befund, Flaechen, Grundriss, Haus, Kern, ProjektErgebnis, Quelle, Raum, Rechteck, Seite, Tuer, Wohnung } from './typen';

export type { Bauprojekt, ProjektErgebnis } from './typen';

const de = (n: number, s = 0) => n.toLocaleString('de-CH', { maximumFractionDigits: s });
const BUCHSTABEN = 'ABCDEFGH';
/** Tiefe von der inneren Rückwand bis zur Vorderkante des Treppenhauses: Zimmer 3.94, Wand, Korridor 1.20. */
export const KERN_TIEFE = MASSE.zimmerTiefe + MASSE.wandLeicht + MASSE.korridor;

export const kurzName = (g: Pick<Geschoss, 'art' | 'name'>) =>
  g.art === 'attika' ? 'Attika' : g.art === 'unter' ? 'UG' : g.name === 'Erdgeschoss' ? 'EG' : g.name.replace('. Obergeschoss', '.OG');

/** Das Achssystem eines Hauses: Wohnseite, Richtung entlang x, und der Weg ins Landesnetz. */
export function achsen(k: Pick<Baukoerper, 'mitte' | 'laenge' | 'tiefe' | 'richtung' | 'vorn'>) {
  // Die Wohnseite, wie der Ort sie bestimmt hat (projekt/ort.ts); ohne Ort die Längsseite, die mehr nach Süden schaut.
  const vorn = k.vorn ?? hauptseiteFuer(k.richtung);
  const ex: Punkt = [Math.cos(vorn + Math.PI / 2), Math.sin(vorn + Math.PI / 2)];
  const ey: Punkt = [Math.cos(vorn), Math.sin(vorn)];
  const inLandesnetz = ([x, y]: Punkt): Punkt => [k.mitte[0] + (x - k.laenge / 2) * ex[0] + (y - k.tiefe / 2) * ey[0], k.mitte[1] + (x - k.laenge / 2) * ex[1] + (y - k.tiefe / 2) * ey[1]];
  const winkel = (s: Seite) => (s === 'vorn' ? vorn : s === 'hinten' ? vorn + Math.PI : s === 'ende' ? vorn + Math.PI / 2 : vorn - Math.PI / 2);
  return { vorn, ex, ey, inLandesnetz, winkel };
}

const alsFlaeche = (r: Rechteck): Flaeche => [[ring(r)]];

/** Das Bauprojekt zu einer Variante der Studie. */
export function bauprojekt(v: Variante, recht?: Pick<Baurecht, 'zone' | 'kuerzel'> & Partial<Pick<Baurecht, 'gemeinde' | 'grundabstand'>>): ProjektErgebnis {
  const kernzone = !!recht && /kern|zentrum/i.test(`${recht.zone} ${recht.kuerzel}`);
  const haeuser: Haus[] = [];
  const offen: string[] = [];
  const befundeAlle: Befund[] = [];
  const w = VOLUMEN_ANNAHMEN.wand;

  v.koerper.forEach((k, hi) => {
    const name = v.koerper.length > 1 ? `Haus ${BUCHSTABEN[hi]}` : 'Haus';
    const kurzHaus = BUCHSTABEN[hi];
    // Erst ohne Lift; hat das Haus dann fünf Wohnungen oder mehr, mit Lift (§ 239b PBG ZH).
    const planeHaus = (mitLift: boolean) => {
      const offenH: string[] = [], befundeH: Befund[] = [];
      const kb = mitLift ? KERN_BREITE : KERN_BREITE_OHNE_LIFT;
      const haus = ((): Haus | null => {
      const { vorn, winkel } = achsen(k);
      const L = k.laenge, T = k.tiefe;
      const yKern = w + KERN_TIEFE;
      if (T < 8 || T - 2 * w < KERN_TIEFE + 1.0) { offenH.push(`${name}: mit ${de(T, 1)} m zu wenig tief für Treppenhaus und Wohnungen.`); return null; }
      const regel = k.geschosse.find(g => g.art === 'voll') ?? k.geschosse[0];
      const gh = regel.bis - regel.von;
      const lageRegel: Lage = { ya: w, yb: T - w, vorplatz: [yKern - MASSE.vorplatz, yKern], kernVorn: yKern, muster: musterFuer(T - 2 * w, false) };
      // Liegt die Strasse an der Rückseite (Treppenhaus), kommen Bad, Reduit und Küche dorthin und alle Zimmer an die
      // ruhige Wohnseite (Nebenraumschicht; Jurybericht Felsenrain). Gelingt das nicht, das gewohnte Muster.
      const laermHinten = !!v.ort && zurStrasse(vorn + Math.PI, v.ort) && !zurStrasse(vorn, v.ort);
      const kerneMin = regel.gf > 900 ? 2 : 1;
      const bel = belegen(w, L - w, lageRegel, kerneMin, kb);
      if (!bel) { offenH.push(`${name}: mit ${de(L, 1)} × ${de(T, 1)} m lässt sich neben einem Treppenhaus von ${de(kb, 2)} m keine Wohnung planen, die alle Mindestmasse hält.`); return null; }
      const ueberEingang = k.geschosse.filter(g => g.art !== 'unter').length - 1, unterEingang = k.geschosse.filter(g => g.art === 'unter').length;
      const trage = ueberEingang > 5 || unterEingang > 5;
      const achsenX = [w, ...bel.teile.map(t => t.x0 + t.breite + MASSE.wandTragend / 2).slice(0, -1), L - w];

      const grundrisse: Grundriss[] = k.geschosse.map(g => {
        const attika = g.art === 'attika';
        const ta = attika ? Math.hypot(g.umriss[2][0] - g.umriss[1][0], g.umriss[2][1] - g.umriss[1][1]) : T;
        const r = (T - ta) / 2;
        const band: Rechteck = { x0: w, y0: w + r, x1: L - w, y1: T - w - r };
        const lage: Lage = { ya: band.y0, yb: band.y1, vorplatz: lageRegel.vorplatz, kernVorn: yKern, muster: musterFuer(band.y1 - band.y0, attika) };
        const kurz = kurzName(g);
        const kerne: Kern[] = bel.teile.filter(t => t.art === 'kern').map(t => kern(t.x0, w, yKern, gh, trage, mitLift));
        const raeume: Raum[] = kerne.flatMap(c => kernRaeume(c));
        const tueren: Tuer[] = [];
        const wohnungen: Wohnung[] = [];
        const hinweise: string[] = [];
        const frei: Raum[] = [];
        let n = 0;
        for (const t of bel.teile) {
          if (t.art !== 'wohnung') continue;
          const st = { xE: t.s === 1 ? t.x0 : t.x0 + t.breite, s: t.s, B: t.breite, vorKern: t.vorKern };
          let angenommen: Wohnung | null = null, grund = '';
          // Ein tiefes Attika plant erst wie das Regelgeschoss (Zimmer hinten, Bad über dem Bad), dann einbündig.
          const lagen = attika && musterFuer(band.y1 - band.y0, false) !== 'einbuendig' ? [{ ...lage, muster: musterFuer(band.y1 - band.y0, false) }, lage]
            : laermHinten && !attika ? [{ ...lage, muster: 'laerm' as const }, lage] : [lage];
          // Mit Lärm an der Rückseite werden beide Muster geplant: die Nebenraumschicht gilt, solange sie nicht weniger
          // Zimmer und nicht mehr als 10 % weniger Hauptnutzfläche bringt (sonst bleibt der Lärm ein Befund).
          const beide = lagen[0].muster === 'laerm';
          const kand: { wg: Wohnung; bef: Befund[]; tueren: Tuer[]; hinweise: string[] }[] = [];
          for (let li = 0, zm = 4; li < lagen.length && (beide || !kand.length); zm > 0 ? zm-- : (li++, zm = 4)) {
            if (li >= lagen.length) break;
            if (beide && kand.length > li) { li++; zm = 4; if (li >= lagen.length) break; }
            const p = planeWohnung(st, lagen[li], zm);
            if ('grund' in p) { grund ||= p.grund; continue; }
            const loggien = p.raeume.filter(x => x.art === 'loggia').flatMap(x => x.teile);
            for (const x of p.raeume) fensterSetzen(x, band, loggien, sd => nordwaerts(winkel(sd)));
            const wohnraeume = p.raeume.filter(x => x.art === 'wohnen' || x.art === 'zimmer');
            const ecken = p.raeume.flatMap(x => x.teile.flatMap(ring));
            const nr = `${kurzHaus} ${kurz}-${n + 1}`;
            const wg: Wohnung = {
              nr, haus: name, geschoss: g.name, zimmer: p.zimmer + 1.5, raeume: p.raeume,
              hnf: p.raeume.filter(x => x.flaechenart === 'HNF').reduce((s, x) => s + x.m2, 0),
              nnf: p.raeume.filter(x => x.flaechenart === 'NNF').reduce((s, x) => s + x.m2, 0),
              vf: p.raeume.filter(x => x.flaechenart === 'VF').reduce((s, x) => s + x.m2, 0),
              balkon: p.raeume.filter(x => x.art === 'loggia').reduce((s, x) => s + x.m2, 0),
              ausrichtung: [...new Set(wohnraeume.flatMap(x => x.fassaden.map(s => himmel(winkel(s)))))],
              fluchtweg: Math.max(...ecken.map(e => Math.hypot(e[0] - p.eingang[0], e[1] - p.eingang[1]))),
            };
            const bef = befundeWohnung(wg, winkel, kernzone);
            const hart = bef.find(b => b.hart && !b.ok);
            if (hart) { grund ||= `${hart.regel}: ${hart.ist}`; continue; }
            while (kand.length < li) kand.push(null as never);
            kand[li] = { wg, bef, tueren: p.tueren, hinweise: p.hinweise };
          }
          const [a, b] = [kand[0], kand[1]];
          const wahl = beide ? (a && (!b || (a.wg.zimmer >= b.wg.zimmer && a.wg.hnf >= 0.9 * b.wg.hnf)) ? a : b) : kand.find(Boolean);
          if (wahl) {
            angenommen = wahl.wg;
            befundeH.push(...wahl.bef);
            tueren.push(...wahl.tueren);
            for (const h of wahl.hinweise) hinweise.push(`${wahl.wg.nr}: ${h}.`);
          }
          if (angenommen) { wohnungen.push(angenommen); raeume.push(...angenommen.raeume); n++; continue; }
          // Keine Wohnung, die alle Mindestmasse hält: der Streifen bleibt leer, und es steht da, warum.
          const x0 = t.x0, x1 = t.x0 + t.breite;
          const leer: Rechteck = { x0, y0: band.y0, x1, y1: band.y1 };
          frei.push(raum('frei', 'nicht geplant', [leer], 'AF'));
          raeume.push(frei[frei.length - 1]);
          hinweise.push(`${kurz}, ${de(t.breite, 2)} m breiter Streifen: keine Wohnung, die alle Mindestmasse hält (${grund || 'zu klein'}).`);
        }
        // Der Bereich vor dem Treppenhaus, wo keine Wohnung ihn nimmt: er bleibt als Teil des Treppenhauses frei.
        for (const t of bel.teile.filter(x => x.art === 'kern')) {
          const vk: Rechteck = { x0: t.x0, y0: Math.max(band.y0, yKern + MASSE.wandTragend), x1: t.x0 + kb, y1: band.y1 };
          if (rechteckM2(vk) < 0.5) continue;
          const belegt = raeume.some(x => x.art !== 'treppenhaus' && x.teile.some(q => q.x0 < vk.x1 - 0.01 && q.x1 > vk.x0 + 0.01 && q.y0 < vk.y1 - 0.01 && q.y1 > vk.y0 + 0.01));
          if (!belegt) { frei.push(raum('frei', 'nicht geplant', [vk], 'AF')); raeume.push(frei[frei.length - 1]); }
        }
        for (const c of kerne) fensterSetzen(c.treppenhaus, band, []);
        umrisseSetzen(raeume);

        // Innen und aussen; im Attika mit dem Treppenhaus, wo es über den Rücksprung reicht.
        let innenF = alsFlaeche(band), aussenF = alsFlaeche({ x0: 0, y0: band.y0 - w, x1: L, y1: band.y1 + w });
        const ueber = kerne.filter(c => c.rahmen.y0 < band.y0 - 0.01);
        if (ueber.length) {
          innenF = vereint(innenF, ...ueber.map(c => alsFlaeche({ ...c.rahmen, y1: Math.max(c.rahmen.y1, band.y0) })));
          aussenF = vereint(aussenF, ...ueber.map(c => alsFlaeche({ x0: c.rahmen.x0 - MASSE.wandTragend, y0: 0, x1: c.rahmen.x1 + MASSE.wandTragend, y1: band.y0 })));
          hinweise.push(`${mitLift ? 'Treppenhaus und Lift reichen' : 'Das Treppenhaus reicht'} ${de(band.y0 - w, 2)} m über den Rücksprung des Attikas: als Aufbau mit der Gemeinde klären.`);
        }
        const waende = ohne(innenF, ...raeume.map(x => [[x.umriss]] as Flaeche));
        // Tragend: die Wände auf den Achsen zwischen den Teilen und um jedes Treppenhaus; der Rest ist leichter Ausbau.
        const wt = MASSE.wandTragend;
        const traeger = [
          ...achsenX.slice(1, -1).map(x => alsFlaeche({ x0: x - wt / 2 - 0.01, y0: 0, x1: x + wt / 2 + 0.01, y1: T })),
          ...kerne.map(c => ohne(alsFlaeche({ x0: c.rahmen.x0 - wt - 0.01, y0: 0, x1: c.rahmen.x1 + wt + 0.01, y1: c.rahmen.y1 + wt + 0.01 }), alsFlaeche({ ...c.rahmen, y0: c.rahmen.y0 - 1 }))),
        ];
        const tragend = traeger.length ? gemeinsam(waende, vereint(...traeger)) : [];
        return { geschoss: g, kurz, innen: innenF, aussen: aussenF, band, kerne, wohnungen, frei, waende, tragend, tueren, hinweise };
      });
      const ohneLift = mitLift ? '' : ', ohne Lift (unter fünf Wohnungen, § 239b PBG)';
      const haus: Haus = {
        name, koerper: k, typ: bel.muster, vorn,
        typText: (bel.muster === 'einspaenner' ? 'Einspänner: eine Wohnung je Geschoss neben dem Treppenhaus'
          : `Zweispänner mit ${bel.kerne === 1 ? 'einem Treppenhaus' : `${bel.kerne} Treppenhäusern`}: je Treppenhaus zwei Wohnungen`) + ohneLift,
        achsen: achsenX, grundrisse,
      };
      return haus;
      })();
      return { haus, offenH, befundeH };
    };
    let erg = planeHaus(false);
    const anzahl = (h: Haus | null) => (h ? h.grundrisse.reduce((s, g) => s + g.wohnungen.length, 0) : 0);
    if (!erg.haus || anzahl(erg.haus) >= LIFT_AB_WOHNUNGEN) {
      const mit = planeHaus(true);
      if (mit.haus || !erg.haus) erg = mit;
    }
    offen.push(...erg.offenH);
    befundeAlle.push(...erg.befundeH);
    if (erg.haus) haeuser.push(erg.haus);
  });

  if (!haeuser.length) return { variante: v.art, grund: offen.join(' ') || 'Kein Haus der Variante lässt einen Grundriss zu.' };
  const wohnungen = haeuser.flatMap(h => h.grundrisse.flatMap(g => g.wohnungen));
  const flaechen = flaechenVon(haeuser);
  const mix = [...new Set(wohnungen.map(x => x.zimmer))].sort((a, b) => a - b).map(z => ({ zimmer: z, anzahl: wohnungen.filter(x => x.zimmer === z).length }));
  const garage = tiefgarage(v, haeuser, wohnungen);
  const aussen = aussenraum(v, haeuser, wohnungen, flaechen.HNF, recht);
  const befunde = [...zusammenfassen(befundeAlle, wohnungen.length), ...projektBefunde(haeuser, flaechen, garage), ...aussen.befunde, ...ortBefunde(v, haeuser)];
  for (const h of haeuser) for (const g of h.grundrisse) offen.push(...g.hinweise.map(s => `${h.name}, ${s}`));
  const annahmen: Annahme[] = [
    { titel: 'Wände', wert: 'leicht 0.12 m, tragend 0.25 m, Treppenhaus 0.20 m, aussen 0.40 m', herkunft: { art: 'annahme', quelle: MASSE_QUELLE.text } },
    { titel: 'Treppenhaus', wert: `${de(KERN_BREITE, 2)} × ${de(KERN_TIEFE, 2)} m mit Lift ab ${LIFT_AB_WOHNUNGEN} Wohnungen, sonst ${de(KERN_BREITE_OHNE_LIFT, 2)} m ohne Lift`, herkunft: { art: 'annahme', quelle: 'Annahme: zwei Läufe 1.20 m, Lift 1.60 × 2.10 m im Schacht, Vorplatz 1.60 m; Lift nach § 239b PBG erst ab fünf Wohnungen' } },
    { titel: 'Wohnen/Essen/Küche', wert: '28, 32, 36 m² für 2.5, 3.5, 4.5 Zimmer', herkunft: { art: 'annahme', quelle: WEK_QUELLE.text } },
    { titel: 'Mix', wert: '20 % 2.5, 45 % 3.5, 35 % 4.5 Zimmer', herkunft: { art: 'annahme', quelle: MIX_QUELLE.text } },
    { titel: 'Fenster', wert: '2.00 m hoch', herkunft: { art: 'annahme', quelle: FENSTER_QUELLE.text } },
    { titel: 'Loggia', wert: '2.00 m tief, im Haus', herkunft: { art: 'annahme', quelle: 'Annahme: Balkone als Loggia innerhalb des Hauses, bis die Regeln für vorspringende Bauteile gelesen sind' } },
  ];
  return { variante: v.art, haeuser, wohnungen, flaechen, mix, garage, aussen, befunde, annahmen, offen };
}

/** Flächen nach SIA 416 über alle Geschosse: KF ist, was zwischen den Räumen und in der Aussenwand liegt. */
export function flaechenVon(haeuser: Haus[]): Flaechen {
  const f: Flaechen = { HNF: 0, NNF: 0, VF: 0, FF: 0, KF: 0, AF: 0, GF: 0, innen: 0 };
  for (const h of haeuser) for (const g of h.grundrisse) {
    const gf = flaecheMass(g.aussen), innen = flaecheMass(g.innen);
    const raeume = [...g.kerne.flatMap(c => kernRaeume(c)), ...g.wohnungen.flatMap(x => x.raeume), ...g.frei];
    for (const x of raeume) f[x.flaechenart] += x.m2;
    f.GF += gf; f.innen += innen;
  }
  f.KF = f.GF - f.HNF - f.NNF - f.VF - f.FF - f.AF;
  return f;
}

/** Je Regel ein Befund über alle Wohnungen: der schlechteste Fall steht da. */
function zusammenfassen(b: Befund[], anzahl: number): Befund[] {
  const regeln = [...new Set(b.map(x => x.regel))];
  return regeln.map(r => {
    const alle = b.filter(x => x.regel === r);
    const schlecht = alle.filter(x => !x.ok);
    const erster = schlecht[0] ?? alle[0];
    return {
      ...erster,
      ok: !schlecht.length,
      ist: schlecht.length ? `${schlecht.length} von ${anzahl} Wohnungen, z. B. ${erster.wo}: ${erster.ist}` : `alle ${anzahl} Wohnungen`,
      wo: schlecht.map(x => x.wo).join(', ') || undefined,
    };
  });
}

function projektBefunde(haeuser: Haus[], f: Flaechen, garage: Bauprojekt['garage']): Befund[] {
  const b: Befund[] = [];
  const k = haeuser[0].grundrisse[0].kerne[0];
  b.push({ regel: 'Treppe 1.20 m breit', hart: true, ok: true, ist: `zwei Läufe zu ${de(MASSE.laufBreite, 2)} m`, soll: '≥ 1.20 m', quelle: Q.treppe });
  const st = k.steigung * 100, au = k.auftritt * 100;
  b.push({ regel: 'Steigung und Auftritt', hart: true, ok: st <= 17.5 + 1e-6 && au >= 28 - 1e-6, ist: `${de(st, 1)} / ${de(au, 1)} cm, ${k.steigungen} Steigungen`, soll: '≤ 17.5 / ≥ 28 cm', quelle: Q.stufe });
  b.push({ regel: 'Schrittmass', hart: false, ok: 2 * st + au >= 62 - 1e-6 && 2 * st + au <= 65 + 1e-6, ist: `${de(2 * st + au, 1)} cm`, soll: '62 bis 65 cm', quelle: Q.schritt });
  b.push({ regel: 'Treppenhaus in jedem Geschoss am selben Ort', hart: true, ok: true, ist: 'vom untersten bis zum obersten Geschoss', soll: 'nicht versetzt', quelle: Q.versetzt });
  const gross = Math.max(...haeuser.flatMap(h => h.grundrisse.map(g => g.geschoss.gf)));
  const zuWenig = haeuser.filter(h => h.grundrisse.some(g => g.geschoss.gf > 900) && h.grundrisse[0].kerne.length < 2);
  b.push({ regel: 'Zweites Treppenhaus über 900 m²', hart: true, ok: !zuWenig.length, ist: `grösstes Geschoss ${de(gross)} m²`, soll: '≤ 900 m² je Treppenhaus', quelle: Q.fluchtwegZwei });
  const jeHaus = haeuser.map(h => h.grundrisse.reduce((s, g) => s + g.wohnungen.length, 0));
  const mehrAls8 = jeHaus.some(x => x > 8);
  const ohneLiftZuViele = haeuser.some((h, i) => h.grundrisse[0].kerne.some(c => !c.lift) && jeHaus[i] >= LIFT_AB_WOHNUNGEN);
  const alleMitLift = haeuser.every(h => h.grundrisse[0].kerne.every(c => c.lift));
  b.push({
    regel: 'Lift', hart: true, ok: !ohneLiftZuViele,
    ist: alleMitLift ? 'Lift in jedem Treppenhaus, alle Geschosse' : `ohne Lift: ${haeuser.map((h, i) => (h.grundrisse[0].kerne.some(c => !c.lift) ? `${h.name} mit ${jeHaus[i]} Wohnungen` : '')).filter(Boolean).join(', ')}`,
    soll: mehrAls8 ? 'alle Wohnungen zugänglich (mehr als 8)' : 'ab 5 Wohnungen ein Geschoss zugänglich, darunter kein Lift verlangt', quelle: mehrAls8 ? Q.zugang : Q.zugang5,
  });
  const hoch = haeuser.some(h => h.grundrisse.filter(g => g.geschoss.art !== 'unter').length - 1 > 5);
  b.push({ regel: 'Lift für Krankentrage', hart: true, ok: true, ist: hoch ? 'Kabine 1.10 × 2.10 m' : 'nicht verlangt (höchstens fünf Geschosse über dem Eingang)', soll: 'über fünf Geschosse 2.10 × 1.10 m', quelle: Q.liftGross });
  if (alleMitLift || haeuser.some(h => h.grundrisse[0].kerne.some(c => c.lift))) b.push({ regel: 'Vorplatz vor dem Lift', hart: true, ok: MASSE.vorplatz >= 1.4 && KERN_BREITE - 2 * MASSE.laufBreite - MASSE.auge >= 1.7, ist: `${de(MASSE.vorplatz, 2)} × ${de(KERN_BREITE - 2 * MASSE.laufBreite - MASSE.auge, 2)} m`, soll: '≥ 1.40 × 1.70 m', quelle: Q.vorLift });
  const ueber = haeuser.some(h => h.grundrisse.some(g => g.hinweise.some(s => /Rücksprung/.test(s))));
  if (haeuser.some(h => h.grundrisse.some(g => g.geschoss.art === 'attika'))) {
    b.push({ regel: 'Treppenhaus im Attika', hart: false, ok: !ueber, ist: ueber ? 'reicht über den Rücksprung' : 'im Attika', soll: 'innerhalb des Attikas', quelle: { art: 'Annahme', text: 'Annahme: ein Treppenhausaufbau über dem Rücksprung ist nicht geprüft (Bauordnung und § 292 PBG)' } });
  }
  if (haeuser.some(h => h.grundrisse.some(g => g.geschoss.art === 'unter'))) {
    b.push({ regel: 'Fenster im Untergeschoss über dem Erdreich', hart: false, ok: false, ist: 'nicht geprüft', soll: 'Wohnräume mit Fenstern über dem Erdreich', quelle: Q.fenster });
  }
  // Haustür und Vorplatz stehen seit dem Ort (aussen.ts); Velo- und Kinderwagenraum und Briefkästen sind nicht gezeichnet.
  b.push({ regel: 'Velo- und Kinderwagenraum beim Eingang', hart: false, ok: false, ist: 'nicht gezeichnet, Briefkästen auch nicht', soll: 'neben dem Hauseingang, in Bülach witterungsgeschützt', quelle: { art: 'Gesetz', text: 'BZO Kloten Art. 63, Bülach Ziff. 12.3: Plätze für Kinderwagen und Velos (architekt-wissen)' } });
  const versetzt = nasszellenVersetzt(haeuser);
  b.push({ regel: 'Nasszelle über Nasszelle oder an der Steigzone', hart: false, ok: !versetzt.length, ist: versetzt.length ? `${versetzt.length} versetzt, z. B. ${versetzt.slice(0, 3).join(', ')}` : 'alle über der Nasszelle darunter oder am Treppenhaus', soll: 'Bad und WC über Bad und WC, sonst am Schacht', quelle: Q.steigzone });
  const hnfGf = f.GF ? f.HNF / f.GF : 0, vfGf = f.GF ? f.VF / f.GF : 0;
  b.push({ regel: 'Hauptnutzfläche je Geschossfläche', hart: false, ok: hnfGf >= 0.72 - 1e-6 && hnfGf <= 0.8 + 1e-6, ist: `${de(hnfGf * 100)} %`, soll: '72 bis 80 %', quelle: { art: 'Annahme', text: 'Annahme: Kennzahl guter Wohnbauten (Plan der Projektstudie), nicht gelesen' } });
  b.push({ regel: 'Verkehrsfläche je Geschossfläche', hart: false, ok: vfGf >= 0.08 - 1e-6 && vfGf <= 0.12 + 1e-6, ist: `${de(vfGf * 100)} %`, soll: '8 bis 12 %', quelle: { art: 'Annahme', text: 'Annahme: Kennzahl guter Wohnbauten (Plan der Projektstudie), nicht gelesen' } });
  if (garage) {
    b.push({ regel: 'Abstellräume im Untergeschoss', hart: true, ok: garage.keller.platz >= garage.keller.m2 - 1e-6, ist: `${de(garage.keller.m2)} m² nötig, ${de(garage.keller.platz)} m² Platz`, soll: 'je Wohnung 8 m², bis 2 Zimmer 5 m²', quelle: Q.keller });
    b.push({ regel: 'Parkplätze in der Tiefgarage', hart: false, ok: garage.plaetze >= garage.noetig, ist: `${garage.plaetze} von ${garage.noetig}`, soll: '1 je Wohnung und 10 % Besucher (Annahme)', quelle: { art: 'Annahme', text: 'Annahme: Parkplatzverordnung der Gemeinde nicht eingelesen; Felder nach VSS 40 291' } });
  }
  return b;
}

/**
 * Was der Ort an den Häusern ändert, als Befund: auf welcher Seite die Strasse liegt und was dort liegt. Die
 * Wohnungen sind durchgesteckt (Zimmer hinten, Wohnen vorn): an einer Strasse ist darum immer eine Seite laut.
 */
function ortBefunde(v: Variante, haeuser: Haus[]): Befund[] {
  const ort = v.ort;
  if (!ort) return [];
  const b: Befund[] = [];
  const felsenrain: Quelle = { art: 'Praxis', text: 'Jurybericht Felsenrain 2024: Erschliessung, Nasszellen und Nebenräume zur Lärmseite, Schlafzimmer und Aussenraum abgewandt', url: 'https://espazium.s3.eu-central-1.amazonaws.com/files/2024-03/zuerich-felsenrain-jurybericht.pdf' };
  for (const h of haeuser) {
    if (ort.laerm == null) continue;
    const vornLaut = zurStrasse(h.vorn, ort), hintenLaut = zurStrasse(h.vorn + Math.PI, ort);
    if (!vornLaut && !hintenLaut) {
      b.push({ regel: 'Lärmseite', hart: false, ok: true, ist: `Strasse im ${himmelsrichtung(ort.laerm)} an der Stirnseite: Wohnen und Zimmer schauen nicht zur Strasse`, soll: 'lärmempfindliche Räume abgewandt', quelle: felsenrain, wo: h.name });
      continue;
    }
    // Zimmer, die an der Strassenseite ein Fenster haben.
    const laut = vornLaut ? 'vorn' : 'hinten';
    const zimmer = h.grundrisse.flatMap(g => g.wohnungen.flatMap(w => w.raeume.filter(r => r.art === 'zimmer')));
    const lautZimmer = zimmer.filter(r => r.fassaden.includes(laut)).length;
    b.push({
      regel: 'Lärmseite', hart: false, ok: !vornLaut && lautZimmer === 0,
      ist: vornLaut ? `Wohnen und Loggia schauen nach ${himmelsrichtung(h.vorn)} zur Strasse (die andere Seite schaut nach Norden); Zimmer und Treppenhaus auf der ruhigen Seite`
        : lautZimmer === 0 ? `Nebenraumschicht an der Strasse im ${himmelsrichtung(ort.laerm)}: Treppenhaus, Eingang, Bad, Reduit und Küche; alle Zimmer, Wohnen und Loggia zur ruhigen Seite`
          : `Treppenhaus und Eingang zur Strasse im ${himmelsrichtung(ort.laerm)}; ${lautZimmer} von ${zimmer.length} Zimmern haben trotzdem Fenster zur Strasse`,
      soll: 'Schlafzimmer und Aussenraum abgewandt', quelle: felsenrain, wo: h.name,
    });
    // Wer die Wohnseite von der Sonne weg dreht, verliert Sonne: das ist ein eigener Konflikt, keine Verbesserung.
    const sued = hauptseiteFuer(h.koerper.richtung);
    if (winkelZwischen(sued, h.vorn) > Math.PI / 2) {
      const ist = sonnenAnteil(h.vorn, ort), waere = sonnenAnteil(sued, ort);
      b.push({ regel: 'Sonne auf der Wohnseite', hart: false, ok: ist >= 0.5 - 1e-9, ist: `nach ${himmelsrichtung(h.vorn)} ${de(ist * 100)} % der Sonnenstunden am 20. März (zur Strasse nach ${himmelsrichtung(sued)} wären es ${de(waere * 100)} %)`, soll: 'Wohnseite zur Sonne und weg vom Lärm; geht beides nicht, ist es ein Zielkonflikt', quelle: { art: 'Gesetz', text: 'WBS 2015 (Besonnung der Wohnräume) gegen LSV Art. 31 (lärmempfindliche Räume abgewandt); architekt-wissen' }, wo: h.name });
    }
  }
  return b;
}

const nass = (r: Raum) => r.art === 'bad' || r.art === 'dusche';
const ueberlappt = (a: Rechteck, b: Rechteck, rand = 0) => a.x0 < b.x1 + rand && a.x1 > b.x0 - rand && a.y0 < b.y1 + rand && a.y1 > b.y0 - rand;

/**
 * Nasszellen ohne Steigzone: über dem untersten Geschoss jede Nasszelle, die weder über einer Nasszelle des Geschosses
 * darunter liegt noch an einem Treppenhaus mit Schacht (±0.30 m). Ergebnis: «Wohnung Raum».
 */
export function nasszellenVersetzt(haeuser: Haus[]): string[] {
  const aus: string[] = [];
  for (const h of haeuser) h.grundrisse.forEach((g, i) => {
    if (i === 0) return;
    const unten = h.grundrisse[i - 1].wohnungen.flatMap(w => w.raeume.filter(nass).flatMap(r => r.teile));
    const kerne = g.kerne.map(c => c.rahmen);
    for (const w of g.wohnungen) for (const r of w.raeume.filter(nass)) {
      const ok = r.teile.some(t => unten.some(u => ueberlappt(t, u)) || kerne.some(k => ueberlappt(t, k, 0.3)));
      if (!ok) aus.push(`${w.nr} ${r.name}`);
    }
  });
  return aus;
}
