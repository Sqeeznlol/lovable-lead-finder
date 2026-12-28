/**
 * Was Lageplan, Schnitt und die Seite der Studie gemeinsam brauchen und
 * selbst keine Zeichnung ist: der Ausschnitt des Plans, die Tiefe eines
 * Geschosses, und die Lage, mit der die Seite rechnen lässt.
 */
import { rahmen, type Flaeche } from '@/lib/architekt/geometrie';
import { szProjektBefunde, szProjektUmschreiben } from '@/lib/architekt/schwyz';
import { baurecht } from '@/lib/architekt/baurecht';
import { lageKuerzen } from '@/lib/architekt/lage';
import { varianteMitZiffer, volumenstudie, type StudieWahl, type Volumenstudie } from '@/lib/architekt/studie';
import type { Geschoss, Lage, Variante } from '@/lib/architekt/typen';
import type { ZonenRegeln } from '@/lib/machbarkeit';
import { bauprojekt, type Bauprojekt, type ProjektErgebnis } from '@/lib/architekt/projekt';
import { estrichSatz, estrichWege, ganzeHnf, KNAPP_UNTER, SUCHE_HOECHST, zeilenprojekt, type ZeilenErgebnis } from '@/lib/architekt/projekt/zeile';
import { schnittStelleStadt } from '@/components/architekt/schnitt-stadt';
import type { Vorrat } from '@/lib/architekt/projekt/zeile-spaenner';
import { hoeheIm } from '@/lib/architekt/gelaende-raster';
import { gelaendeBei } from '@/lib/architekt/volumen';
import { szenarien, SZENARIEN, type SzenarienErgebnis } from '@/lib/architekt/projekt/szenarien';
import { hausformAusUmgebung, type Hausform } from '@/lib/architekt/projekt/hausform';
import { varianteZu } from '@/lib/architekt/projekt/stand';
import { WANDAUFBAUTEN, wandDicke } from '@/lib/architekt/projekt/wand';
import { dachEintragen } from '@/lib/architekt/projekt/dach-eintragen';
import { freigabe } from '@/lib/architekt/freigabe';
import { rechtBefunde, rechtMessen, zifferAmHaus, type RechtRegel } from '@/lib/architekt/rechtspruefung';
import { kernzoneLesen, neubauGesperrt } from '@/lib/architekt/schutz';
import type { Umgebung } from '@/lib/architekt/umgebung';

/** So viel Umgebung zeigt der Plan rund um das Grundstück, Meter. */
export const LAGEPLAN_RAND = 12;

/** Der Ausschnitt des Plans in Landeskoordinaten: das Grundstück mit Rand. */
export function lageplanAusschnitt(grundstueck: Flaeche, rand = LAGEPLAN_RAND): [number, number, number, number] {
  const [x0, y0, x1, y1] = rahmen(grundstueck);
  return [x0 - rand, y0 - rand, x1 + rand, y1 + rand];
}

/** Tiefe eines Geschosses quer zum Haus: sein Umriss ist ein Rechteck, die zweite Seite ist die Schmalseite. */
export function geschossTiefe(g: Geschoss): number {
  const [, b, c] = g.umriss;
  return b && c ? Math.hypot(c[0] - b[0], c[1] - b[1]) : 0;
}

/**
 * Die Lage, mit der die Seite rechnen lässt: gekürzt wie die Prüffälle der
 * Rechnung (`lageKuerzen`: Bögen des Kantons ohne ihre Zwischenpunkte, der
 * Umkreis am Rahmen abgeschnitten, die Hauptparzelle unverändert).
 *
 * Mit der Lage, wie sie vom Kanton kommt, hielt die Rechnung den Browser
 * bis neun Sekunden an (gemessen am 18. Dezember 2026 an den fünf
 * Prüffällen: 0.7 bis 9.0 s, gekürzt 0.3 bis 2.0 s; das Kürzen selbst
 * 8 bis 32 ms). Hauptnutzfläche und Häuser waren in allen fünf gleich, das
 * Baufeld wich in einem um einen Quadratmeter ab.
 *
 * Ein dazugenommener Nachbar behält seinen ganzen Umriss: er wird Teil des
 * Grundstücks, und am Rahmen abgeschnitten wäre das Grundstück zu klein.
 */
export function lageZumRechnen(lage: Lage, dazu: string[] = []): Lage {
  const kurz = lageKuerzen(lage);
  if (!dazu.length) return kurz;
  return { ...kurz, nachbarn: kurz.nachbarn.map(n => (dazu.includes(n.nummer) ? lage.nachbarn.find(x => x.nummer === n.nummer) ?? n : n)) };
}

/** Was gerechnet werden soll: die Lage, wie sie vom Kanton kommt, ihre Zone und die dazugenommenen Nachbarn. */
/** `ohneSzenarien`: nur Studie und Projekte (Tests; die Szenarien rechnen das Projekt je Variante drei- bis viermal). */
export interface Auftrag { lage: Lage; zone: ZonenRegeln; dazu: string[]; zonen?: StudieWahl['zonen']; ohneSzenarien?: boolean;
  /** Nur diese Variante. */
  nur?: StudieWahl['nur'];
  /** Die gemessenen Nachbarn (umgebung-am-ort.ts): daraus die Hausform. Null: nicht gemessen, dann sagt die Hausform es. */
  umgebung?: Umgebung | null }
/** `projekte`: zu jeder rechenbaren Variante das Bauprojekt (Grundrisse, Wohnungen), in derselben Reihenfolge. */
/** `zeilen`: das gezeichnete Haus der Quartiererhaltungszonen (projekt/zeile.ts), sonst null. */
/** `szenarien`: zu jeder Variante drei bis vier ganze Projekte (projekt/szenarien.ts), in derselben Reihenfolge. */
export type Ergebnis = { studie: Volumenstudie; projekte: ProjektErgebnis[]; szenarien: (SzenarienErgebnis | null)[]; zeilen: (ZeilenErgebnis | null)[]; /** Dach und Masse aus den Nachbarn, mit dem Satz, warum. */ hausform: Hausform; fehler: null; /** Zwischenstand: Volumen da, Grundrisse oder weitere Varianten noch nicht. */ vorlaeufig?: true } | { studie: null; projekte: []; szenarien: []; zeilen: []; hausform: null; fehler: string; vorlaeufig?: undefined };

/** Was der Programmteil neben der Seite meldet: zuerst das Volumen, dann das Ergebnis mit Grundrissen. */
export interface Meldung { ergebnis: Ergebnis; letzte: boolean }
export const GRUNDRISSE_FOLGEN = 'Die Studie sucht die Grundrisse noch …';
/** Bis zu welcher Grundfläche (m²) die Studie für die Grundrisse auch andere Formen des Hauses versucht. */
const FORMEN_BIS = 450;
/** Der Grundmix der Szenarien in seiner Aussenwand: womit `nachRecht` das Haus probiert. */
const GRUNDMIX = (({ mix, ohneOrtMuster, zimmerMax, mixGewicht, kernKosten, wand }) => ({ mix, ohneOrtMuster, zimmerMax, mixGewicht, kernKosten, wand: wandDicke(WANDAUFBAUTEN[wand]) }))(SZENARIEN[0]);
/** Masse, die ein kleineres Haus hält. */
const NACH_ZIFFER: RechtRegel[] = ['Ausnützung', 'Baumasse', 'Wohnanteil'];
/** Estrich ist keine Wohnfläche: er geht von der Hauptnutzfläche ab (48 und 47 m² an zwei Prüfparzellen). Wie man hinkommt, sagt der gezeichnete Grundriss: bis zum 26. Dezember 2026 stand hier immer die Klapptreppe, auch neben einer Tür zum Treppenhaus. */
function ohneEstrich(v: Variante, z: ZeilenErgebnis | null): void {
  if (!z || 'grund' in z || z.estrich < 0.5 || v.estrich) return;
  const faktor = v.innen > 0 ? v.hnf / v.innen : 0, m = Math.round(z.estrich).toLocaleString('de-CH');
  v.estrich = z.estrich; v.hnf -= z.estrich * faktor; z.hnfGerechnet = v.hnf;
  v.satz = `${v.satz} Davon sind ${m} m² Estrich, ${estrichSatz(estrichWege(z.geschosse))}: keine Wohnfläche und nicht in der Hauptnutzfläche.`;
}

/** Die Studie rechnen. Wirft nie: ein Fehler der Rechnung kommt als Meldung zurück, damit die Seite ihn zeigen kann. */
export function auftragRechnen(a: Auftrag, zwischen?: (e: Ergebnis) => void): Ergebnis {
  try {
    // Der Kanton kommt mit der Lage (ohne Angabe Zürich); der Name der Gemeinde aus dem Zonenplan.
    // Das Dach steht vor dem Volumen fest: der Kniestock zählt an die Höhe der Fassade.
    const r0 = baurecht(a.zone, a.lage.kanton ?? 'ZH', a.zone.gemeinde, a.lage.festlegungen);
    const hausform = hausformAusUmgebung(a.umgebung, /kern/i.test(`${r0.zone} ${r0.kuerzel}`));
    const wahl: StudieWahl = { dazu: a.dazu, zonen: a.zonen, nur: a.nur, schraegdach: hausform.dach !== 'flach', hausform };
    const studie = volumenstudie(lageZumRechnen(a.lage, a.dazu), a.zone, a.lage.kanton ?? 'ZH', a.zone.gemeinde, wahl);
    // Das Volumen steht nach Sekunden, die Grundrisse brauchen in den Quartiererhaltungszonen länger: erst zeigen, dann suchen.
    if (zwischen && studie.varianten.some(v => !('grund' in v) && v.planKoerper)) zwischen({ studie, projekte: studie.varianten.map(v => ({ variante: v.art, grund: 'grund' in v ? v.grund : GRUNDRISSE_FOLGEN })), szenarien: studie.varianten.map(() => null), zeilen: studie.varianten.map(() => null), hausform, fehler: null, vorlaeufig: true });
    // Ohne Messung entscheidet das Projekt selbst (Kernzone Satteldach, sonst flach): die Hausform sagt dasselbe.
    const bezeichnet = neubauGesperrt(kernzoneLesen(studie.recht, a.lage));
    const kanton = a.lage.kanton ?? 'ZH', rechtPruefen = (p: Bauprojekt, v: Variante) => rechtMessen(p, v, { ...studie.recht, kanton }, studie.lage);
    const recht = { ...studie.recht, kanton, hausform, bezeichnet, rechtPruefen };
    // Die Suche schätzt Dach und Untergeschoss; gemessen wird das gezeichnete Haus (rechtspruefung.ts). Ist seine Ziffer oder der Wohnanteil
    // überschritten, sucht die Studie das Haus noch einmal, um dieses Mass kleiner, statt eines zu zeigen, das die Behörde ablehnt. Geht für das
    // zulässige Haus kein Plan auf (kein Weg, ein Geschoss ohne Wohnung), versucht sie es etwas kleiner oder mit einem Geschoss weniger.
    const nachRecht = (v0: Variante): Variante => {
      // Das Haus mit Familienbonus misst sich mit seinem eigenen Wohnungsmix (szenarien.ts), nicht mit dem üblichen.
      if (!studie.recht.ziffer || v0.planKoerper || kanton === 'SZ' || v0.art === 'familien' || bezeichnet) return v0;
      const messen = (v: Variante) => {
        // Mit einer Kopie: das Projekt schreibt Boden und Dach in seine Körper.
        const p = bauprojekt({ ...v, koerper: v.koerper.map(k => ({ ...k })) }, recht, GRUNDMIX);
        if ('grund' in p) return { v, hnf: 0, zuViel: [], auf: false, woran: p.grund };
        const schlecht = rechtPruefen(p, v).filter(x => !x.ok), rot = p.befunde.find(b => b.hart && !b.ok), zu = schlecht.length || rot ? null : freigabe(p, varianteZu(v, p)).gruende[0];
        return { v, hnf: p.flaechen.HNF, zuViel: schlecht.filter(x => NACH_ZIFFER.includes(x.regel)), auf: !schlecht.length && !rot && !zu, woran: rot ? `${rot.regel}: ${rot.ist}` : schlecht[0]?.satz ?? zu?.satz ?? '' };
      };
      const kleiner = (anteil: number, geschosse?: number) => { const w = varianteMitZiffer(studie, v0, wahl, v0.ziffer.erreicht * anteil, geschosse); return w ? messen(w) : null; };
      const roh = messen(v0);
      if (roh.auf) return v0;
      let best: ReturnType<typeof messen> | null = roh.zuViel.length ? null : roh;
      const nimm = (x: ReturnType<typeof messen> | null) => { if (x && !x.zuViel.length && (!best || (x.auf === best.auf ? x.hnf > best.hnf : x.auf))) best = x; };
      if (roh.zuViel.length) {
        // Ein kleines Haus verliert mit wenigen Zentimetern ein ganzes Zimmer: kostet das kleinere über ein Zehntel, gilt von mehreren das mit
        // der meisten Nutzfläche (Zufallsparzelle, 11.9 × 10.6 m: 198 statt 275 m²).
        const anteil = Math.min(...roh.zuViel.map(m => m.soll / m.ist));
        for (const f of [0.99, 0.97, 0.94]) { nimm(kleiner(anteil * f)); if (best?.auf && best.hnf >= 0.9 * roh.hnf) break; }
      }
      if (!best?.auf && v0.art === 'realistisch') {
        const n = v0.vollgeschosse, woran = best?.woran ?? roh.woran;
        for (const [f, g] of [[0.97, undefined], [0.955, undefined], [0.9, undefined], [1.5, n - 1], [0.985, undefined], [0.93, undefined], [0.86, undefined]] as const) if (g == null || g >= 1) { nimm(kleiner(f, g)); if (best?.auf && best.hnf >= 0.9 * roh.hnf) break; }
        const w = best?.auf ? best.v : null;
        if (w) w.annahmen.unshift({ titel: 'Kleiner als möglich', wert: `${w.vollgeschosse < n ? `${w.vollgeschosse} statt ${n} Vollgeschosse` : `${w.koerper.map(k => `${k.laenge.toLocaleString('de-CH', { maximumFractionDigits: 1 })} × ${k.tiefe.toLocaleString('de-CH', { maximumFractionDigits: 1 })} m`).join(' und ')}`}: das grössere zulässige Haus geht im Plan nicht auf (${woran.replace(/\.$/, '')})`, herkunft: { art: 'berechnet', quelle: 'berechnet am gezeichneten Grundriss' } });
      }
      return best?.v ?? v0;
    };
    studie.varianten = studie.varianten.map(v => ('grund' in v ? v : nachRecht(v)));
    // Auch die Szenarien nennen in Schwyz keine Zürcher Paragraphen als Schwyzer Recht, in jeder Aussenwand.
    const kantonal = (v: Variante, p: Bauprojekt) => { if (a.lage.kanton === 'SZ') { szProjektUmschreiben(p); p.befunde.push(...szProjektBefunde(studie.recht, v, p)); } };
    // Die Szenarien rechnen je Variante drei- bis viermal das Projekt: an den Prüffällen 30 bis 420 ms. Zuerst sie:
    // jedes trägt eine Kopie der Variante mit seinen Häusern, bevor das Grundprojekt sein Dach in die Studie einträgt.
    const szenarienJe = studie.varianten.map(v => {
      if ('grund' in v || v.planKoerper || a.ohneSzenarien) return null;
      try {
        return szenarien(v, recht, kantonal);
      } catch { return null; }
    });
    // Das Bauprojekt rechnet im selben Programmteil neben der Seite: je Variante 5 bis 75 ms an den Prüffällen.
    // Realistisch und Maximal sind an 13 von 100 Prüfparzellen dasselbe Haus: derselbe Umriss mit demselben Vorrat gibt denselben Grundriss
    // und wird nur einmal gesucht. Hilft, wo alle Varianten in einem Durchgang rechnen; die Seite gibt jeder einen eigenen Programmteil.
    const gesucht = new Map<string, { z: ZeilenErgebnis; nachher: Vorrat }>();
    const planen = (v: Variante, boden: Parameters<typeof zeilenprojekt>[2], vorrat: Vorrat): ZeilenErgebnis => {
      const schluessel = JSON.stringify([v.koerper, v.baufeld.grenze, v.hnf, v.innen, vorrat]);
      let x = gesucht.get(schluessel);
      if (!x) { const z = zeilenprojekt(v, studie.lage, boden, vorrat); x = { z, nachher: { ...vorrat } }; gesucht.set(schluessel, x); }
      Object.assign(vorrat, x.nachher);
      return { ...x.z, variante: v.art };
    };
    const zeilen = studie.varianten.map((v, i): ZeilenErgebnis | null => {
      if ('grund' in v || !v.planKoerper) return null;
      const raster = v.ort?.gelaende?.raster;
      const boden = (p: [number, number]) => (raster ? hoeheIm(raster, p) : gelaendeBei(studie.lage, p));
      try {
        const erst: Vorrat = { rest: SUCHE_HOECHST }, z = planen(v, boden, erst);
        // Findet sich für die grösste Form kein Grundriss oder einer, der viel Fläche verliert, vielleicht für eine andere mit fast
        // gleich viel Fläche: ein Haus, das man bewohnen kann, ist mehr wert als drei Prozent.
        const gut = (x: ZeilenErgebnis, vx: Variante) => !('grund' in x) && ganzeHnf(x) >= KNAPP_UNTER * vx.hnf;
        // Jede für sich, zuerst und am längsten die einfachere, die eher aufgeht (Q22, Q04). Über 450 m² fand an den 84 Prüfparzellen keine andere Form einen,
        // über der Hälfte davon keine zweite.
        // Die Suche rund um das Treppenhaus hat ihren Vorrat für alle Formen zusammen; steht schon ein Grundriss, ist er mit der ersten verbraucht.
        const ohne = 'grund' in z, vorrat: Vorrat = { rest: SUCHE_HOECHST, ecke: ohne ? erst.ecke : 0 };
        let beste = { v, z }, versucht = 0;
        if (!gut(z, v) && v.grundflaeche <= FORMEN_BIS && v.koerper.length === 1 && !v.koerper[0].hofgebaeude) for (const form of [2, 1]) {
          if (!gut(beste.z, beste.v)) vorrat.rest = form === 2 ? (SUCHE_HOECHST * 4) / 3 : SUCHE_HOECHST;
          if (vorrat.rest <= 0) break;
          const w = volumenstudie(lageZumRechnen(a.lage, a.dazu), a.zone, a.lage.kanton ?? 'ZH', a.zone.gemeinde, { dazu: a.dazu, zonen: a.zonen, nur: v.art, form }).varianten[i];
          if ('grund' in w || versucht && 'grund' in beste.z && v.grundflaeche > FORMEN_BIS / 2) continue;
          versucht++;
          const y = planen(w, boden, vorrat);
          if (!('grund' in y) && ('grund' in beste.z || ganzeHnf(y) > ganzeHnf(beste.z) * 1.02)) beste = { v: w, z: y };
          if (gut(y, w)) break;
        }
        if (beste.v !== v) {
          beste.v.annahmen.push({ titel: 'Form', wert: `gewählt, weil ihr Grundriss mehr Wohnfläche hat; die grösste gefundene Form brächte ${Math.max(0, Math.round(v.innen - beste.v.innen)).toLocaleString('de-CH')} m² mehr innerhalb der Aussenwand`, herkunft: { art: 'annahme', quelle: 'Annahme der Volumenstudie' } });
          studie.varianten[i] = beste.v;
        }
        // Der Schnitt A–A liegt, wo er Fenster und Räume zeigt, nicht im Treppenhaus (Lageplan und Schnitt lesen die Stelle am Haus).
        if (!('grund' in beste.z)) schnittStelleStadt(beste.v.koerper[0], beste.z);
        ohneEstrich(beste.v, beste.z); return beste.z;
      }
      catch (x) { return { variante: v.art, grund: `Die Zeichnungen liessen sich nicht rechnen: ${x instanceof Error ? x.message : String(x)}` }; }
    });
    const projekte = studie.varianten.map((v, i) => {
      if ('grund' in v) return { variante: v.art, grund: v.grund };
      const z = zeilen[i];
      if (z) return { variante: v.art, grund: 'grund' in z ? z.grund : 'Das gerechnete Haus ist in der Studie gezeichnet; dieses Dokument übernimmt die Zeichnungen noch nicht.' };
      try {
        const p = bauprojekt(v, recht);
        // Schwyz prüft am Projekt, was Zürich nicht kennt (Wohneinheiten je Baute, Abstellplätze; schwyz.ts).
        if (!('grund' in p)) { kantonal(v, p); p.recht = rechtPruefen(p, v); p.befunde.push(...rechtBefunde(p.recht)); if (!szenarienJe[i]) zifferAmHaus(v, p.recht); }
        // Lageplan, Schnitt und Sätze der Studie nennen dasselbe Dach wie das Projekt.
        if (!('grund' in p)) dachEintragen(v, p);
        // Gezeigt wird das Grundprojekt nur, wo es keine Szenarien gibt.
        if (!('grund' in p) && !szenarienJe[i]) p.freigabe = freigabe(p, v, { bezeichnet });
        return p;
      } catch (x) { return { variante: v.art, grund: `Das Bauprojekt liess sich nicht rechnen: ${x instanceof Error ? x.message : String(x)}` }; }
    });
    return { studie, projekte, szenarien: szenarienJe, zeilen, hausform, fehler: null };
  } catch (x) {
    return { studie: null, projekte: [], szenarien: [], zeilen: [], hausform: null, fehler: x instanceof Error ? x.message : String(x) };
  }
}
