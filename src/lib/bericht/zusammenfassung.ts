/**
 * Zusammenfassung, Kennzahlen und Würdigung des Aui-Berichts (docs/aui-learnings.md, Lücken 2, 3 und 7;
 * Regeln 4 bis 7, 14 bis 17, 33 bis 36, 63 bis 66).
 *
 * Nichts hier rechnet Recht, Volumen oder Preis neu: alles kommt aus Studie, Bauprojekt, Kostentafel und
 * Bauzeit. Neu sind nur Verhältnisse (HNF/GF, Hüllzahl, Kosten je m² und je Wohnung), die Bewohner als Annahme
 * und Sätze nach festen Regeln, jeder mit Herkunft. Vergleichswerte stehen nur als Vergleich da, nie als Ersatz
 * für Julians Formel.
 */
import { flaecheMass, ringMass, ringUmfang } from '@/lib/architekt/geometrie';
import type { Variante } from '@/lib/architekt/typen';
import { gebaeudeText, gebaeudeVon } from '@/lib/architekt/projekt/namen';
import { andereOberflaeche } from '@/lib/architekt/projekt/kleid';
import type { Bauprojekt } from '@/lib/architekt/projekt/typen';
import type { Szenario, SzenarienErgebnis } from '@/lib/architekt/projekt/szenarien';
import type { KostenTafel } from './kostentafel';
import type { Bauzeit } from './bauzeit';
import { befundSatz } from './befund-stand';
import { zugangOrt } from './zugang';

const de = (n: number, s = 0) => n.toLocaleString('de-CH', { maximumFractionDigits: s, minimumFractionDigits: s });
const mio = (n: number) => `${de(n / 1e6, 2)} Mio.`;

/** HNF zu GF oberirdisch: 76 % gängig, 84 % günstig (Regel 36; docs/architekt-wissen.md, BWO/Halter 2012, Tabellen 6 und 10). */
export const HNF_GF = { gaengig: 0.76, guenstig: 0.84, quelle: 'BWO/Halter 2012, «Günstiger Mietwohnungsbau ist möglich», Tabellen 6 und 10: HNF zu GF oberirdisch 76 % gängig, 84 % günstig' };
/** Erstellungskosten BKP 1–9 je m² GF eines günstigen Wohnbaus, Stand 2012 (selbe Quelle). */
export const KOSTEN_GF_GUENSTIG = { wert: 2_090, quelle: 'BWO/Halter 2012, Tabelle 6: 35.01 Mio. auf 16’746 m² GF, rund CHF 2’090 je m² GF, Stand 2012' };
/** Vergleichsprojekt (Regel 65): Holzbau am Hang mit Tiefgarage, Index 2022. Nur Vergleich. */
export const VERGLEICH = { jeM2Hnf: 6_470, jeWohnung: 567_000, bewohner: 2.3, quelle: 'Vergleichsprojekt Ersatzneubau, Broschüre S. 4 und 7: 129 Wohnungen, CHF 6’470 je m² HNF, 567’000 je Wohnung, 2.3 Bewohner je Wohnung (Holzbau am Hang, Tiefgarage, Index 2022)' };

export interface Kennwert {
  titel: string;
  wert: string;
  /** Der Vergleich in einem Satz, oder null. */
  vergleich: string | null;
  quelle: string;
  /** Roter Befund: zu gut um wahr (Regel 36) oder ausserhalb des Erfahrungsbereichs. */
  rot: string | null;
  /** Der Befund ist «zu gut»: zu viel Nutzfläche oder zu tiefe Kosten. Zu hohe Kosten sind es nicht. */
  zuGut?: boolean;
}
/** Die Aussage des Blatts Kennzahlen (zehnte Abnahme: «zu gut um wahr» stand über CHF 24'000 je m²). */
export function kennwertTitel(k: Kennwert[], zahlwort: (n: number) => string): string {
  const rot = k.filter(x => x.rot), gut = rot.filter(x => x.zuGut).length, n = (z: number) => `${zahlwort(z)} Kennzahl${z > 1 ? 'en' : ''}`;
  if (!rot.length) return k.length ? 'Kennzahlen neben der Erfahrung' : 'Kennzahlen';
  return gut === rot.length ? `${n(gut)} zu gut um wahr` : `${n(rot.length)} ausserhalb der Erfahrung`;
}

/**
 * Thermische Hülle über Boden je Haus: Wände aus Umfang mal Geschosshöhe, Dach als jede Fläche, die nach oben frei
 * wird, Boden als Fläche des untersten Geschosses über Boden. AE ist die Geschossfläche dieser Geschosse
 * (Annahme: Energiebezugsfläche gleich GF, SIA 380/1 zählt ohne unbeheizte Teile). Vereinfacht: kein Untergeschoss.
 */
export function huellzahl(v: Variante): { ath: number; ae: number; wert: number } | null {
  let ath = 0, ae = 0;
  for (const k of v.koerper) {
    const gs = k.geschosse.filter(g => g.art !== 'unter').sort((a, b) => a.von - b.von);
    if (!gs.length) continue;
    const fl = gs.map(g => Math.abs(ringMass(g.umriss)));
    gs.forEach((g, i) => {
      ath += ringUmfang(g.umriss) * (g.bis - g.von);
      ath += Math.max(0, fl[i] - (fl[i + 1] ?? 0));
      ae += g.gf;
    });
    ath += fl[0];
  }
  return ae > 0 ? { ath, ae, wert: ath / ae } : null;
}

/** HNF und GF über Boden (ohne Untergeschoss), wie der Vergleich «HNF zu GF oberirdisch» zählt. */
export function ueberBoden(p: Bauprojekt): { hnf: number; gf: number } {
  let hnf = 0, gf = 0;
  for (const h of p.haeuser) for (const g of h.grundrisse) {
    if (g.geschoss.art === 'unter') continue;
    gf += flaecheMass(g.aussen);
    hnf += [...g.wohnungen.flatMap(w => w.raeume), ...g.frei].filter(r => r.flaechenart === 'HNF').reduce((a, r) => a + r.m2, 0);
  }
  return { hnf, gf };
}

export function kennwerte(a: { projekt: Bauprojekt | null; variante: Variante | null; tafel: KostenTafel | null }): Kennwert[] {
  const { projekt: p, variante: v, tafel: t } = a;
  const aus: Kennwert[] = [];
  const ob = p ? ueberBoden(p) : null;
  if (p && ob && ob.gf > 0) {
    const q = ob.hnf / ob.gf;
    aus.push({
      titel: 'HNF zu GF', wert: `${de(q * 100)} %`, vergleich: `Erfahrung ${de(HNF_GF.gaengig * 100)} bis ${de(HNF_GF.guenstig * 100)} %`,
      quelle: `berechnet · Grundrisse nach SIA 416 über Boden, ${de(ob.hnf)} m² HNF auf ${de(ob.gf)} m² GF; Vergleich ${HNF_GF.quelle}`,
      rot: q > HNF_GF.guenstig ? `HNF zu GF ${de(q * 100)} % liegt über dem günstigsten Wert der Erfahrung (${de(HNF_GF.guenstig * 100)} %): unrealistisch, Grundrisse prüfen` : null, zuGut: q > HNF_GF.guenstig,
    });
  }
  const h = v ? huellzahl(v) : null;
  if (h) aus.push({
    titel: 'Hüllzahl', wert: de(h.wert, 2), vergleich: 'kleiner ist sparsamer',
    quelle: `berechnet · Ath/AE nach SIA 380/1, vereinfacht: Hülle ${de(h.ath)} m² über Boden (Wände, Dach, Boden des Erdgeschosses) durch ${de(h.ae)} m² Geschossfläche der Volumenstudie; Annahme AE = GF`,
    rot: null,
  });
  if (p && p.wohnungen.length) aus.push({
    titel: 'Bewohner', wert: `rund ${de(p.wohnungen.length * VERGLEICH.bewohner)}`, vergleich: `${de(VERGLEICH.bewohner, 1)} je Wohnung`,
    quelle: `Annahme: ${de(VERGLEICH.bewohner, 1)} Bewohner je Wohnung; ${VERGLEICH.quelle}`, rot: null,
  });
  if (t && t.summe > 0.5 && p && p.flaechen.HNF > 0) {
    const jeM2 = t.total / p.flaechen.HNF, jeGf = t.total / p.flaechen.GF;
    const zuBillig = jeGf < KOSTEN_GF_GUENSTIG.wert;
    aus.push({
      titel: 'Kosten je m² HNF', wert: `CHF ${de(Math.round(jeM2 / 10) * 10)}`, vergleich: `Vergleichsprojekt CHF ${de(VERGLEICH.jeM2Hnf)}`,
      quelle: `berechnet · Total mit Reserve aus der Kostentafel durch HNF; Vergleich ${VERGLEICH.quelle}`,
      // Auch zu teuer ist ein Befund (Jury 19. Dezember: CHF 15'570 gegen 6'470 stand als «Kein Risiko hoch»).
      rot: zuBillig ? `CHF ${de(Math.round(jeGf))} je m² GF liegt unter dem günstigen Wohnbau von 2012 (CHF ${de(KOSTEN_GF_GUENSTIG.wert)}): zu tief, Baukosten prüfen`
        : jeM2 > 1.5 * VERGLEICH.jeM2Hnf ? `mehr als das Anderthalbfache des Vergleichsprojekts: die Kosten rechnen mit mehr Fläche, als die Grundrisse zeigen, oder das Projekt ist teuer; prüfen` : null, zuGut: zuBillig,
    });
    aus.push({
      titel: 'Kosten je Wohnung', wert: `CHF ${de(Math.round(t.total / p.wohnungen.length / 1000) * 1000)}`, vergleich: `Vergleichsprojekt CHF ${de(VERGLEICH.jeWohnung)}`,
      quelle: `berechnet · Total mit Reserve durch ${p.wohnungen.length} Wohnungen; Vergleich ${VERGLEICH.quelle}`, rot: null,
    });
  }
  return aus;
}

export interface Ziel { titel: string; erfuellt: boolean; satz: string }
export interface Zusammenfassung {
  steckbrief: { titel: string; wert: string }[];
  ziele: Ziel[];
  /** Bezug frühestens, ohne Einsprachen (Quartal und Jahr), oder null ohne Bauzeit. */
  bezug: string | null;
  bezugQuelle: string | null;
  kostenband: string | null;
  /** Der Satz, mit dem die Zusammenfassung endet (Regel 3): Bezug und Kostenband. */
  schluss: string | null;
}

const quartal = (d: Date) => `${Math.floor(d.getMonth() / 3) + 1}. Quartal ${d.getFullYear()}`;

/** Was das Haus am Hang begrenzt, aus dem Satz der Variante (volumen.ts, `woran`): «grösser stünde der Keller talseitig zu weit aus dem Boden»; null, wo es die Abstände sind. */
export const hangGrund = (v: Pick<Variante, 'satz'>): string | null => v.satz.match(/: ((?:grösser|mit allen Vollgeschossen|mit \d+ Vollgeschossen) (?:stünde|läge|fände|ginge?|gingen|bräuchte|kämen)[^,]*),/)?.[1] ?? null;

export function zusammenfassung(a: {
  variante: Variante | null; projekt: Bauprojekt | null; szenario: Szenario | null; szenarien: SzenarienErgebnis | null;
  tafel: KostenTafel | null; bauzeit: Bauzeit | null; datum: Date; leitidee: string | null;
}): Zusammenfassung {
  const { variante: v, projekt: p, szenario: s, szenarien: sz, tafel: t, bauzeit: bz } = a;
  const typen = p?.sprache?.haeuser.map(g => g.typName) ?? [];
  const typText = [...new Set(typen)].join(' und ');
  const steckbrief = [
    { titel: 'Objektart', wert: p ? `Wohnbau, ${p.wohnungen.length} ${p.wohnungen.length === 1 ? 'Wohnung' : 'Wohnungen'} in ${gebaeudeText(p.haeuser.map(h => h.koerper), { dativ: true })}${typText ? ` (${typText})` : ''}` : v ? `Wohnbau, ${gebaeudeText(v.koerper)}, ohne Bauprojekt` : 'kein Haus zulässig' },
    { titel: 'Konstruktion', wert: s ? `${s.wand.name}${andereOberflaeche(s.projekt.haeuser, s.projekt.wand)}, U ${de(s.u, 2)} W/m²K; Tragwerk nicht bemessen` : 'nicht gewählt; Tragwerk nicht bemessen' },
    { titel: 'Standard', wert: 'nicht festgelegt; Baukosten nach den Vorgaben von CALC' },
    { titel: 'Konzept', wert: a.leitidee ?? '–' },
    { titel: 'Stufe', wert: 'Machbarkeitsstudie; danach Vorprojekt, Bauprojekt, Baugesuch' },
  ];
  const ziele: Ziel[] = [];
  if (v && v.ziffer.zulaessig > 0) {
    const q = v.ziffer.erreicht / v.ziffer.zulaessig;
    ziele.push({ titel: 'Ziffer ausschöpfen', erfuellt: q >= 0.97, satz: `${de(q * 100)} % der zulässigen ${v.ziffer.art === 'BMZ' ? 'Baumasse' : 'Ausnützung'}${q < 0.97 && v.begrenzt === 'baufeld' ? `; ${hangGrund(v) ?? `mehr bringt die Studie ${gebaeudeVon(v.koerper).some(g => g.art !== 'haus') ? 'zwischen den Abständen' : 'mit rechteckigen Häusern'} nicht unter`}` : ''}` });
  }
  if (p) {
    ziele.push({ titel: 'Regeln der Studie', erfuellt: p.befunde.every(b => b.ok), satz: befundSatz(p.befunde) });
  }
  if (s) ziele.push({ titel: 'Ruhige Zimmer', erfuellt: s.zimmerStrasse === 0, satz: s.zimmerStrasse ? `${s.zimmerStrasse} Zimmer an der Strasse` : 'kein Zimmer an der Strasse' });
  if (p) {
    const g = p.garage;
    ziele.push({ titel: 'Parkierung nach Vorschrift', erfuellt: !!g && g.plaetze >= g.noetig, satz: g ? `${g.plaetze} von ${g.noetig} nötigen Plätzen` : 'keine Parkierung geplant' });
  }
  for (const x of sz?.nichtErreicht ?? []) ziele.push({ titel: `Variante «${x.name}»`, erfuellt: false, satz: x.grund });
  let bezug: string | null = null, bezugQuelle: string | null = null;
  if (bz) {
    const d = new Date(a.datum.getTime() + bz.gesamtWochen * 7 * 86_400_000);
    bezug = quartal(d);
    bezugQuelle = `Annahme: ab Datum des Berichts ${de(bz.gesamtWochen)} Wochen nach Bauzeitenplan (Vorlauf, Bewilligung, Bau), ohne Einsprachen`;
  }
  const kostenband = t && t.summe > 0.5 ? `CHF ${mio(t.band[0])} bis ${mio(t.band[1])}` : null;
  const schluss = bezug || kostenband
    ? [bezug ? `Bezug frühestens im ${bezug}, ohne Einsprachen` : null, kostenband ? `Baukosten ${kostenband} (${t!.stufe} ±${de(t!.genauigkeit * 100)} %)` : null].filter(Boolean).join('; ') + '.'
    : null;
  return { steckbrief, ziele: ziele.slice(0, 6), bezug, bezugQuelle, kostenband, schluss };
}

/** Die Leitidee in einem Satz (Regel 15): das Ziel des Szenarios, sonst der Satz der Volumenvariante. */
export function leitidee(s: Szenario | null, v: Variante | null): string | null {
  if (s) return `${s.ziel.charAt(0).toUpperCase()}${s.ziel.slice(1)}.`;
  return v ? v.satz : null;
}

export const WUERDIGUNG_FOLGE = ['Setzung', 'Zugang', 'Nutzungen', 'Fassade', 'Effizienz', 'Tragwerk', 'Gesamturteil'] as const;
export interface Wuerdigung {
  id: string; name: string; leitidee: string; empfohlen: boolean;
  /** In der Folge von WUERDIGUNG_FOLGE (Regel 16). */
  punkte: { titel: typeof WUERDIGUNG_FOLGE[number]; text: string; schwach: boolean }[];
}

/**
 * Würdigung je Projektvariante in fester Folge, mit mindestens einem Schwachpunkt (Regel 17): gibt der Plan
 * keinen her, steht das Ungeprüfte als Schwachpunkt da (Tragwerk und Energie sind im Auitekt nicht bemessen).
 */
/** Der Vorbehalt in wenigen Wörtern, für Blätter mit wenig Platz. */
export const vorbehaltKurz = (satz: string): string => (/neue Bauordnung/.test(satz) ? 'verletzt die neue Bauordnung, die schon vorwirkt' : 'Abstände der Zone nicht gelesen');

export function wuerdigen(s: Szenario, v: Variante, empfohlen: boolean, vorbehalt = false): Wuerdigung {
  const p = s.projekt;
  const typen = [...new Set(p.sprache?.haeuser.map(g => g.typName) ?? [])];
  const ob = ueberBoden(p);
  const q = ob.gf > 0 ? ob.hnf / ob.gf : null;
  const rot = s.rot.length;
  const zugang = zugangOrt(v), zimmer = s.zimmerStrasse ? `${s.zimmerStrasse} Zimmer an der Strasse` : 'alle Zimmer ruhig';
  const punkte: Wuerdigung['punkte'] = [
    { titel: 'Setzung', text: `${gebaeudeText(p.haeuser.map(h => h.koerper))}${typen.length ? `, ${typen.join(' und ')}` : ''}; ${v.begrenzt === 'ziffer' ? 'Ziffer ausgeschöpft' : v.begrenzt === 'wohnanteil' ? 'der Wohnanteil begrenzt' : hangGrund(v) ? 'der Hang begrenzt' : 'das Baufeld begrenzt'}`, schwach: false },
    { titel: 'Zugang', text: `${zugang ? `${zugang}; ` : ''}${zimmer}`, schwach: s.zimmerStrasse > 0 },
    { titel: 'Nutzungen', text: `${s.wohnungen} Wohnungen, ${s.mixText}`, schwach: false },
    { titel: 'Fassade', text: `${s.wand.name}${andereOberflaeche(s.projekt.haeuser, s.projekt.wand)}, U ${de(s.u, 2)}${s.sonne != null ? `; Sonne ${de(s.sonne * 100)} % am 20. März` : ''}`, schwach: s.sonne != null && s.sonne < 0.5 },
    { titel: 'Effizienz', text: q != null ? `HNF zu GF ${de(q * 100)} %${q > HNF_GF.guenstig ? ', zu gut: prüfen' : q < HNF_GF.gaengig ? ', viel Geschossfläche' : ''}` : '–', schwach: q != null && (q > HNF_GF.guenstig || q < HNF_GF.gaengig) },
    { titel: 'Tragwerk', text: 'nicht bemessen; tragende Wände übereinander gezeichnet', schwach: true },
  ];
  const schwach = punkte.filter(x => x.schwach && x.titel !== 'Tragwerk');
  const haupt = rot ? `${rot} verletzte Regel${rot === 1 ? '' : 'n'}` : schwach[0] ? (schwach[0].titel === 'Zugang' ? zimmer : `${schwach[0].titel}, ${schwach[0].text}`) : 'Tragwerk und Energie nicht bemessen';
  punkte.push({ titel: 'Gesamturteil', text: `${empfohlen ? 'Empfohlen' : vorbehalt ? `Nur unter Vorbehalt, ${vorbehaltKurz(s.projekt.vorbehalt ?? '')}` : 'Nicht empfohlen'}; Schwachpunkt: ${haupt}`, schwach: !!rot });
  return { id: s.id, name: s.name, leitidee: leitidee(s, v)!, empfohlen, punkte };
}

/**
 * Genau eine Empfehlung mit 3 bis 5 Punkten «in der Weiterbearbeitung prüfen» (Regel 34): zuerst was der Plan selbst
 * verletzt oder offen lässt, dann was der Auitekt nicht prüft. Die Folge ist fest, damit der Druck nachzählbar ist.
 */
export function weiterbearbeitung(a: { variante: Variante | null; projekt: Bauprojekt | null; szenario: Szenario | null; kennwerte: Kennwert[]; /** Gestaltungs- und Quartierpläne im Verfahren (sondernutzung.ts). */ verfahren?: string[]; /** Die Abstände sind nur angenommen (szenarien.ts, `abstandVorbehalt`). */ abstaende?: string | null }): string[] {
  const { variante: v, projekt: p, szenario: s } = a;
  const aus: string[] = [];
  const rot = p ? [...new Map(p.befunde.filter(b => b.hart && !b.ok).map(b => [b.regel, b])).values()] : [];
  if (rot.length) aus.push(`Verletzte Regel${rot.length > 1 ? 'n' : ''} beheben: ${rot.slice(0, 2).map(b => b.regel).join('; ')}`);
  if (a.abstaende) aus.push(`${a.abstaende} ${/neue Bauordnung/.test(a.abstaende) ? 'Mit dem Bauamt klären' : 'Mit der Bauordnung nachrechnen'}`);
  if (a.verfahren?.length) aus.push(`${a.verfahren.join(', ')}: beim Bauamt klären, ob das Projekt schon jetzt eingeschränkt ist`);
  for (const k of a.kennwerte) if (k.rot) aus.push(k.rot);
  if (p?.garage && p.garage.plaetze < p.garage.noetig) aus.push(`Parkierung: ${p.garage.noetig - p.garage.plaetze === 1 ? '1 Platz fehlt' : `${p.garage.noetig - p.garage.plaetze} Plätze fehlen`}, Ersatzabgabe oder Mobilitätskonzept klären`);
  if (p && !p.garage) aus.push('Parkierung: Pflichtplätze nach Reglement der Gemeinde klären');
  if (s && s.zimmerStrasse > 0) aus.push(`Lärm: ${s.zimmerStrasse} Zimmer an der Strasse, Nachweis nach LSV`);
  if (v?.vorbehalt) aus.push(`Vorbehalt: ${v.vorbehalt}`);
  aus.push('Tragwerk und Baugrund mit Bauingenieur und Geologe');
  aus.push('Energie: Heizung, Photovoltaik und Sommerschutz nachweisen');
  aus.push('Dienstbarkeiten im Grundbuchauszug prüfen');
  return aus.slice(0, 5);
}
