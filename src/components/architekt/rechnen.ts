/**
 * Lässt die Studie rechnen, ohne die Seite anzuhalten.
 *
 * Die Rechnung probiert Dutzende Häuser in mehreren Richtungen und schneidet
 * dafür jedes Mal Flächen: an den fünf Prüffällen 0.2 bis 0.5 Sekunden, mit
 * mehreren Nachbarn 5 bis 6 Sekunden; mit einem dazugenommenen Nachbarn von
 * 9'076 m² (Neubrunnenstrasse 15 in Kloten mit Parzelle 2797) stand die
 * Studie im Browser nach 20 Sekunden, das Holen der weiteren Umgebung
 * eingerechnet (gemessen am 18. Dezember 2026; vor dem Ausdünnen der Umrisse
 * und dem Zwischenspeicher in baufeld.ts waren es 72 Sekunden). Auf der
 * Seite selbst gerechnet, stünde der Browser so lange still: kein Rollen,
 * kein «Zurück», und das Kreuz beim Nachbarn liesse sich nicht mehr
 * wegnehmen. Darum rechnet ein eigener Programmteil neben der Seite (Web
 * Worker). Wer vorher abbricht, beendet ihn.
 *
 * Wo es ihn nicht gibt oder er sich nicht laden lässt (alter Browser, oder
 * mitten in einer Auslieferung fehlt sein Programmteil), rechnet die Seite
 * selbst: erst nach dem nächsten Bild, damit «Rechnet …» dasteht.
 *
 * Fällt nur einer aus, rechnet nur nach, was er schuldig blieb: zuerst ein
 * neuer Programmteil, und erst wenn auch der ausfällt, die Seite selbst, wenn
 * alles andere fertig ist. Bis zum 28. Dezember 2026 beendete ein einziger
 * Ausfall alle, die Seite rechnete von vorn und stand rund 100 Sekunden still.
 */
import { auftragRechnen, type Auftrag, type Ergebnis, type FormenMeldung, type Meldung } from '@/components/architekt/plan';
import { massstabVon, mitForm, type FormenErgebnis, type Massstab } from '@/lib/architekt/projekt/formen-wahl';
import { kernzoneLesen, neubauGesperrt } from '@/lib/architekt/schutz';
import { bauweiseZuerich } from '@/lib/architekt/zuerich-q';
import type { Variante } from '@/lib/architekt/typen';

/** Erst zeichnen, dann rechnen. Im verdeckten Fenster kommt kein Bild, darum die Frist. */
function nachDemBild(tun: () => void): () => void {
  let lief = false;
  const einmal = () => { if (!lief) { lief = true; tun(); } };
  const bild = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => setTimeout(einmal, 0)) : 0;
  const frist = setTimeout(einmal, 250);
  return () => { lief = true; clearTimeout(frist); if (bild && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(bild); };
}

type Art = Variante['art'];
const ARTEN: Art[] = ['realistisch', 'maximal', 'zustimmung'];

/** Bricht die Rechnung einer Variante ab, während andere dastehen, ist das kein «kein Haus». */
export const VARIANTE_FEHLER = 'Diese Variante liess sich nicht rechnen';

/** Die Teile je Variante zu einem Ergebnis; solange eines fehlt, vorläufig, mit dem, was fehlt. */
export function zusammenfuehren(teile: Map<Art, Meldung>, arten: Art[]): Ergebnis {
  const da = arten.flatMap(a => teile.get(a)?.ergebnis ?? []), basis = da.find(e => e.studie);
  if (!basis?.studie) return da[0];
  const fertig = arten.every(a => teile.get(a)?.letzte);
  const von = basis.studie.varianten.map((v, i) => {
    const e = teile.get(v.art)?.ergebnis, q = e?.studie ? e : basis;
    if (!e || e.studie) return { variante: q.studie!.varianten[i], projekt: q.projekte[i], szenarien: q.szenarien[i], zeile: q.zeilen[i] };
    const grund = `Beim Rechnen ist ein Fehler aufgetreten. Technische Meldung: ${e.fehler}`;
    return { variante: { art: v.art, titel: v.titel, grund, ausfall: VARIANTE_FEHLER }, projekt: { variante: v.art, grund }, szenarien: null, zeile: null };
  });
  return {
    studie: { ...basis.studie, varianten: von.map(x => x.variante) },
    projekte: von.map(x => x.projekt), szenarien: von.map(x => x.szenarien), zeilen: von.map(x => x.zeile), hausform: basis.hausform!, fehler: null,
    ...(fertig ? {} : { vorlaeufig: true as const, ...(da.some(e => e.fehlt) ? { fehlt: arten.every(a => gewaehlt(teile.get(a))) ? 'waende' as const : 'varianten' as const } : {}) }),
  };
}
/** Ob eine Variante alles gesucht hat, was die Empfehlung braucht: höchstens die anderen Aussenwände fehlen noch. */
const gewaehlt = (m: Meldung | undefined) => !!m && (m.letzte || m.ergebnis.fehlt === 'waende');

type MitStudie = Extract<Ergebnis, { fehler: null }>;
/** Das Ergebnis mit dem Haus, das eine Form hat, in der realistischen Variante: dort ist es gesucht (plan.ts, `formenRechnen`). */
export function formDazu(e: MitStudie, f: FormenErgebnis, m: Massstab): MitStudie {
  const i = e.studie.varianten.findIndex(v => v.art === 'realistisch' && !('grund' in v)), sz = i < 0 ? null : e.szenarien[i];
  return sz ? { ...e, szenarien: e.szenarien.map((x, k) => (k === i ? mitForm(sz, f, m) : x)) } : e;
}

/** So viele Programmteile rechnen zugleich: der Browser zeichnet daneben, und das Handy hat wenig Speicher. */
const ZUGLEICH = 3;
/** So lange rechnet die erste Variante höchstens allein, Millisekunden (Annahme: an den Prüffällen steht ihr Haus nach 2 bis 9 Sekunden). */
const ERSTES_ALLEIN_MS = 8000;
/**
 * Das letzte fertige Ergebnis je Lage: wer von der Studie in den Bericht geht und zurück, wartet nicht noch einmal, und der Bericht druckt das Haus,
 * das dastand. Dieselbe Lage ist dasselbe Objekt aus dem Zwischenspeicher der Abfrage; was sonst in die Rechnung geht, steht im Schlüssel.
 */
const FERTIG = new WeakMap<object, { schluessel: string; e: Ergebnis }>();
const schluesselVon = ({ lage: _, ...a }: Auftrag) => JSON.stringify(a);

/** Ein Programmteil ist ausgefallen: was darum noch einmal rechnet. */
export interface Ausfall { /** Null: alles, es stand noch nichts fest. */ arten: Art[] | null; /** Die Seite rechnet selbst und steht so lange still. */ hier: boolean }

/**
 * Rechnet den Auftrag und meldet das Ergebnis genau einmal. Die Rückgabe bricht ab: danach kommt keine Meldung mehr.
 *
 * Je Variante rechnet ein eigener Programmteil. Mit `zwischen` meldet sie vorher, was schon dasteht:
 *   - Quartiererhaltungszonen der Stadt Zürich: das Volumen, dann die Grundrisse je Variante (an Z054 stand 126 Sekunden lang
 *     nichts auf der Seite; Gegenprüfung vom 25. Dezember 2026).
 *   - sonst nie ein ungeprüftes Haus: zuerst das erste, das nachgemessen und freigegeben ist (`fehlt` «varianten», noch keine Empfehlung), dann
 *     auf einmal alle Varianten mit der Empfehlung («waende»), zuletzt die übrigen Aussenwände. An der Neubrunnenstrasse 15 wartete der Browser
 *     auf alles zusammen über 60 Sekunden (28. Dezember 2026).
 *   - Ist verglichen, sucht ein eigener Programmteil ein Haus mit einer Form (docs/hausformen.md), das die Empfehlung ersetzt («formen»). Kein
 *     Haus von heute wartet darauf; fertig ist das Ergebnis erst mit ihm, damit PDF und Bericht dasselbe Haus drucken. Fällt er aus, bleibt
 *     alles, wie es dasteht.
 */
export function studieRechnen(a: Auftrag, fertig: (e: Ergebnis) => void, zwischen?: (e: Ergebnis) => void, ausfall?: (x: Ausfall) => void): () => void {
  let abgebrochen = false;
  /** Was die Seite selbst rechnet, hält sie an; eine neue Aufgabe erst nach dem nächsten Bild. */
  let ab: (() => void) | null = null;
  let nebenan: Worker[] = [];
  const ende = () => { abgebrochen = true; nebenan.forEach(n => n.terminate()); nebenan = []; ab?.(); };
  const melden = (e: Ergebnis) => {
    if (abgebrochen) return;
    if (e.studie && !e.studie.varianten.some(v => 'grund' in v && v.ausfall === VARIANTE_FEHLER)) FERTIG.set(a.lage, { schluessel: schluesselVon(a), e });
    fertig(e);
  };
  const vorher = FERTIG.get(a.lage);
  if (vorher && vorher.schluessel === schluesselVon(a)) { ab = nachDemBild(() => melden(vorher.e)); return ende; }

  const huelle = !!bauweiseZuerich(a.zone.abkuerzung, a.zone.gemeinde), jeHuelle = !!zwischen && !a.nur && huelle;
  const teile = new Map<Art, Meldung>();
  /** Die Suche nach einer Form: woran sie misst, und was sie fand; `fertig`, sobald nichts mehr kommt. */
  let formen: { massstab: Massstab; fund: FormenErgebnis | null; fertig: boolean } | null = null as { massstab: Massstab; fund: FormenErgebnis | null; fertig: boolean } | null;
  const mitFormen = !huelle && !a.nur && !a.ohneSzenarien && (a.lage.kanton ?? 'ZH') === 'ZH' && typeof Worker !== 'undefined';
  /** Was jetzt dasteht, mit der Form, wenn eine gewann; solange sie gesucht wird, fehlt «formen». */
  const zusammen = (): Ergebnis => {
    const e = zusammenfuehren(teile, arten);
    if (!e.studie) return e;
    const mit = formen?.fund ? formDazu(e as MitStudie, formen.fund, formen.massstab) : e as MitStudie;
    // Ist die Form gefunden, fehlen ihr nur noch die anderen Aussenwände.
    return !formen || formen.fertig ? mit : { ...mit, vorlaeufig: true, fehlt: formen.fund ? 'waende' : 'formen' };
  };
  let arten: Art[] = jeHuelle ? ARTEN : [], gezeigt: 'nichts' | 'erstes' | 'varianten' = 'nichts';
  const da = (art: Art, m: Meldung) => {
    if (abgebrochen) return;
    // Rechnet eine Variante nach einem Ausfall noch einmal, gilt ihr früherer Stand, bis sie weiter ist als er.
    const alt = teile.get(art);
    if (alt && !m.letzte && gewaehlt(alt) && !gewaehlt(m)) return;
    teile.set(art, m);
    // Bricht ausserhalb der Hüllen eine Variante mit einem Fehler ab, bevor ein Haus dasteht, steht er da wie bisher, nicht eine halbe Studie.
    // Steht schon eines da, bleibt es, und der Fehler steht bei seiner Variante.
    const fehler = !huelle && m.letzte && !m.ergebnis.studie && gezeigt === 'nichts';
    if (fehler) { melden(m.ergebnis); ende(); return; }
    const verglichen = arten.every(x => gewaehlt(teile.get(x))), fertigGerechnet = arten.every(x => teile.get(x)?.letzte);
    // Die Formen messen sich an der Empfehlung: gesucht werden sie erst, wenn sie feststeht.
    if (!huelle && verglichen && gezeigt !== 'varianten') {
      gezeigt = 'varianten';
      if (mitFormen && volumen) formenStarten();
      if (!fertigGerechnet || formen) { zwischen?.(zusammen()); naechster(); if (!fertigGerechnet) return; }
    }
    if (fertigGerechnet) { abschliessen(); return; }
    if (!zwischen) return;
    // Zuerst «Realistisch»: stünde «Maximal» vorher da, wechselte das Haus gleich wieder.
    if (huelle) { const e = zusammenfuehren(teile, arten); if (e.studie && teile.has(ARTEN[0])) zwischen(e); return; }
    // Das erste Haus kommt aus der ersten Variante; danach bleibt die Seite stehen, bis alle Varianten verglichen sind.
    if (gezeigt === 'nichts' && art === arten[0] && !m.letzte && m.ergebnis.fehlt === 'varianten') { gezeigt = 'erstes'; zwischen(zusammenfuehren(new Map([[art, m]]), arten)); }
  };
  /** Alles gerechnet: fertig, sobald auch die Suche nach einer Form zu Ende ist. */
  const abschliessen = () => { if (arten.every(x => teile.get(x)?.letzte) && (!formen || formen.fertig)) melden(zusammen()); };
  const formenStarten = () => {
    const e = zusammenfuehren(teile, arten);
    if (!e.studie) return;
    const massstab = massstabVon(e), f: NonNullable<typeof formen> = { massstab, fund: null, fertig: false };
    formen = f;
    warten.push(() => starten<FormenMeldung>({ ...a, volumen, formen: massstab }, m => {
      const erst = !f.fund;
      f.fund = m.formen; f.fertig = m.letzte;
      if (arten.every(x => teile.get(x)?.letzte) && f.fertig) abschliessen(); else if (erst || m.letzte) zwischen?.(zusammen());
    }, () => { f.fertig = true; abschliessen(); }));
  };

  /** Das Volumen aller Varianten, sobald es steht: damit rechnet jede für sich. */
  let volumen: Auftrag['volumen'];
  const auftragFuer = (art: Art): Auftrag => (jeHuelle ? { ...a, nur: art } : { ...a, planen: art, volumen });
  // Auf der Seite selbst eine Variante nach der anderen, dazwischen ein Bild; steht noch kein Volumen, ausserhalb der Hüllen in einem Zug.
  const offen: Art[] = [];
  const selbst = () => {
    if (abgebrochen || ab || !offen.length) return;
    const art = offen.shift()!;
    ab = nachDemBild(() => { da(art, { ergebnis: auftragRechnen(auftragFuer(art)), letzte: true }); ab = null; selbst(); });
  };
  const allesSelbst = () => { if (jeHuelle) { offen.push(...ARTEN); selbst(); } else ab = nachDemBild(() => melden(auftragRechnen(a))); };
  if (typeof Worker === 'undefined') { allesSelbst(); return ende; }

  /** Was noch auf einen freien Programmteil wartet. */
  const warten: (() => void)[] = [];
  const naechster = () => {
    if (abgebrochen) return;
    while (warten.length && nebenan.length < ZUGLEICH) warten.shift()!();
    // Zuletzt, was kein Programmteil rechnen konnte: solange steht die Seite still, das Übrige soll vorher dastehen.
    if (!nebenan.length) selbst();
  };
  /** `ersatz`: der Programmteil ist ausgefallen; genau einmal, auch wenn der Browser den Fehler zweimal meldet. */
  const starten = <M extends { letzte: boolean; weiter?: true } = Meldung>(auftrag: Auftrag, bekommt: (m: M) => void, ausgefallen: () => void) => {
    let neben: Worker;
    // Lässt der Browser keinen Programmteil zu, ist es dasselbe, wie wenn er ausfällt.
    try { neben = new Worker(new URL('./rechnen.worker.ts', import.meta.url), { type: 'module' }); } catch { ausgefallen(); queueMicrotask(naechster); return; }
    nebenan.push(neben);
    const zuEnde = () => { neben.terminate(); nebenan = nebenan.filter(n => n !== neben); };
    const ersatz = () => { if (abgebrochen || !nebenan.includes(neben)) return; zuEnde(); ausgefallen(); naechster(); };
    neben.onmessage = (e: MessageEvent<M>) => {
      if (abgebrochen || !nebenan.includes(neben)) return;
      const schluss = e.data.letzte && !e.data.weiter;
      if (schluss) zuEnde();
      bekommt(e.data);
      if (schluss) naechster();
    };
    neben.onerror = ersatz;
    neben.onmessageerror = ersatz;
    neben.postMessage(auftrag);
  };
  /** Was schon einmal ausgefallen ist: beim zweiten Mal rechnet die Seite selbst. */
  const einmal = new Set<Art>();
  const rechnen = (art: Art) => starten(auftragFuer(art), m => da(art, m), () => nachholen([art]));
  const nachholen = (weg: Art[]) => {
    const fehlen = weg.filter(x => !teile.get(x)?.letzte), hier = fehlen.filter(x => einmal.has(x)), neu = fehlen.filter(x => !einmal.has(x));
    neu.forEach(x => { einmal.add(x); warten.push(() => rechnen(x)); });
    offen.push(...hier);
    if (fehlen.length) ausfall?.({ arten: fehlen, hier: hier.length > 0 });
  };
  /** Der ganze Auftrag in einem Programmteil: was davon ausfällt, ist alles. */
  const ganz = (auftrag: Auftrag, bekommt: (m: Meldung) => void, zumZweiten = false): void => starten(auftrag, bekommt, () => {
    ausfall?.({ arten: null, hier: zumZweiten });
    if (zumZweiten) allesSelbst(); else warten.push(() => ganz(auftrag, bekommt, true));
  });
  /** Die erste Variante: ihr Programmteil rechnet zuerst das Volumen aller, dann sie und vielleicht «Maximal» gleich mit. */
  const ersteStarten = (zumZweiten = false) => {
    let erste: Art | null = null, fraglich: Art | null = null, mit: Art | null = null, frei = false, uebrige: Art[] = [], losschicken = () => {};
    starten({ ...a, planen: 'erste' }, m => {
      const { studie, hausform } = m.ergebnis;
      if (erste) {
        if (m.gleich != null) { if (m.gleich) { mit = 'maximal'; uebrige = uebrige.filter(x => x !== mit); } fraglich = null; }
        else { da(m.art ?? erste, m); frei = true; }
        losschicken();
        return;
      }
      // Ohne Haus oder mit einem Fehler steht das Ergebnis schon da.
      const mitHaus = studie?.varianten.filter(v => !('grund' in v)).map(v => v.art) ?? [];
      if (m.letzte || !studie || !mitHaus.length) { if (m.letzte) melden(m.ergebnis); return; }
      // Auf einem bezeichneten Gebäude zeigt die Seite keinen Neubau (schutz.ts): das Volumen genügt ihr, geplant wird er nicht.
      if (zwischen && neubauGesperrt(kernzoneLesen(studie.recht, a.lage))) { const { vorlaeufig: _, fehlt: __, ...e } = m.ergebnis; melden(e); ende(); return; }
      volumen = { studie, hausform };
      arten = mitHaus; [erste, ...uebrige] = mitHaus;
      // «Maximal» wartet, bis die erste Variante weiss, ob es dasselbe Haus ist: dann rechnet ihr Programmteil es mit (plan.ts, `ersteRechnen`).
      if (erste === 'realistisch') fraglich = 'maximal';
      // Die übrigen Varianten planen nebenan, sobald das erste Haus steht: auf dem Handy nähmen sie ihm sonst die Zeit weg. Lässt es auf sich
      // warten, beginnen sie vorher.
      losschicken = () => {
        if (abgebrochen || !frei) return;
        const jetzt = uebrige.filter(x => x !== fraglich);
        uebrige = uebrige.filter(x => x === fraglich);
        warten.push(...jetzt.map(art => () => rechnen(art)));
        naechster();
      };
      setTimeout(() => { frei = true; losschicken(); }, ERSTES_ALLEIN_MS);
    }, () => {
      // Vor dem Volumen steht noch nichts fest: alles noch einmal. Danach nur, was dieser Programmteil schuldig blieb.
      if (!erste) { ausfall?.({ arten: null, hier: zumZweiten }); if (zumZweiten) allesSelbst(); else warten.push(() => ersteStarten(true)); return; }
      nachholen([erste, ...(mit ? [mit] : [])]);
      fraglich = null; frei = true; losschicken();
    });
  };
  if (jeHuelle) ARTEN.forEach(rechnen);
  else if (huelle || a.nur || a.ohneSzenarien) ganz(a, m => { if (m.letzte) melden(m.ergebnis); else zwischen?.(m.ergebnis); });
  else ersteStarten();
  return ende;
}
