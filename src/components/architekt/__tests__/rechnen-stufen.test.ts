/**
 * Die Studie kommt in Stufen (28. Dezember 2026: an der Neubrunnenstrasse 15 stand nach 60 Sekunden noch nichts da): zuerst ein
 * nachgemessenes, freigegebenes Haus, dann alle Varianten mit der Empfehlung, zuletzt die anderen Aussenwände. Am Schluss steht dasselbe da
 * wie in einem Zug gerechnet.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { auftragRechnen, nebenanRechnen, type Auftrag, type Ergebnis } from '@/components/architekt/plan';
import { studieRechnen, VARIANTE_FEHLER, type Ausfall } from '@/components/architekt/rechnen';
import { istFormArt } from '@/lib/architekt/figuren';
import { haelt } from '@/lib/architekt/projekt/szenarien';
import { gehtNichtAuf, standVon } from '@/lib/architekt/projekt/stand';
import { fall } from '@/lib/architekt/__tests__/faelle';

vi.setConfig({ testTimeout: 240_000 });
/** Ein Programmteil neben der Seite, im Test auf derselben: was hinein- und hinausgeht, ist eine Kopie wie im Browser. */
const gestartet: (Auftrag['planen'] | 'formen' | undefined)[] = [];
let beendet = 0, rechnet: typeof nebenanRechnen = nebenanRechnen;
/** Ob der Programmteil ausfällt: gleich beim Start, oder nach so vielen Meldungen. */
let faelltAus: (a: Auftrag) => number | null = () => null;
class Nebenan {
  onmessage: ((e: { data: unknown }) => void) | null = null; onerror: (() => void) | null = null; onmessageerror = null; private aus = false;
  postMessage(a: Auftrag) {
    gestartet.push(a.formen ? 'formen' : a.planen);
    const nach = faelltAus(a);
    let schon = 0;
    // Der Browser meldet einen Ausfall unter Umständen zweimal.
    const weg = () => { this.onerror?.(); this.onerror?.(); };
    const b = structuredClone(a), hinaus = (data: unknown) => { if (nach != null && schon++ >= nach) { if (schon === nach + 1) queueMicrotask(weg); return; } const kopie = structuredClone(data); queueMicrotask(() => { if (!this.aus) this.onmessage?.({ data: kopie }); }); };
    setTimeout(() => { if (this.aus) return; if (nach === 0) weg(); else rechnet(b, hinaus); }, 0);
  }
  terminate() { this.aus = true; beendet++; }
}
beforeAll(() => { vi.stubGlobal('Worker', Nebenan); });
afterAll(() => { vi.unstubAllGlobals(); });
/** Was die Suche nach einer Form dazuschreibt, auch wenn keine gewinnt: ihren Grund. Der Rest ist das Ergebnis in einem Zug. */
const ohneFormen = (x: unknown) => { const e = JSON.parse(JSON.stringify(x)); for (const s of e.szenarien) if (s) s.nichtErreicht = s.nichtErreicht.filter((n: { id: string }) => !istFormArt(n.id)); return e; };
const rechnen = (a: Auftrag) => new Promise<{ e: Ergebnis; stufen: Ergebnis[] }>(gut => { const stufen: Ergebnis[] = []; studieRechnen(a, e => gut({ e, stufen }), z => stufen.push(z)); });

describe('Die Studie in Stufen', () => {
  const f = fall('buelach'), auftrag: Auftrag = { lage: f.lage, zone: f.zone, dazu: [], umgebung: null };
  it('zuerst ein geprüftes Haus ohne Empfehlung, dann alle Varianten mit ihr, am Schluss dasselbe wie in einem Zug', async () => {
    const { e, stufen } = await rechnen(auftrag);
    expect(stufen.map(s => s.fehlt)).toEqual(['varianten', 'formen']);
    const [erstes, alle] = stufen, haus = standVon(erstes as never)!;
    expect(haus.szenarien!.szenarien).toHaveLength(1);
    expect(haelt(haus.fassade!)).toBe(true);
    expect(haus.projekt!.recht?.every(m => m.ok)).toBe(true);
    expect(haus.projekt!.freigabe).toEqual({ frei: true, gruende: [] });
    expect(haus.szenarien!.empfohlen).toBeNull();
    // Noch nichts verglichen: weder empfohlen noch verworfen, und die anderen Varianten rechnen noch.
    expect(gehtNichtAuf(erstes as never)).toBeNull();
    expect(erstes.studie!.varianten.filter(v => 'grund' in v && v.laeuft).length).toBeGreaterThan(0);
    // Mit den Varianten steht die Empfehlung, und sie bleibt.
    const wahl = (x: Ergebnis) => { const s = standVon(x as never)!; return [s.basis.art, s.szenario!.id, s.fassade!.art, s.szenarien!.empfohlen]; };
    expect(wahl(alle)).toEqual(wahl(e));
    expect(e.vorlaeufig).toBeUndefined();
    expect(ohneFormen(e)).toEqual(JSON.parse(JSON.stringify(auftragRechnen(structuredClone(auftrag)))));
    // Hier hat keine Form Platz; gesucht ist sie, und warum nicht, steht da.
    expect(e.szenarien[0]!.nichtErreicht.filter(n => istFormArt(n.id)).map(n => n.id).sort()).toEqual(['fluegel', 'trakt', 'versatz', 'winkelhaus']);
    // «Maximal» ist hier dasselbe Haus wie «Realistisch»: ein Programmteil rechnet beide, und er bleibt nicht stehen. Die Formen sucht ein zweiter.
    expect(gestartet).toEqual(['erste', 'formen']);
    expect(beendet).toBe(2);
  });
  it('dieselbe Lage noch einmal (Bericht und zurück) rechnet nicht neu, eine andere Zone schon', async () => {
    const vorher = gestartet.length;
    const { e, stufen } = await rechnen({ ...auftrag });
    expect(stufen).toEqual([]);
    expect(e.studie).not.toBeNull();
    expect(gestartet).toHaveLength(vorher);
    const weg = studieRechnen({ ...auftrag, dazu: ['1'] }, () => undefined);
    expect(gestartet).toHaveLength(vorher + 1);
    weg();
  });
  it('hält das Haus der ersten Variante nicht, rechnet «Maximal» in einem eigenen Programmteil', async () => {
    const vorher = gestartet.length;
    // Die erste Variante sagt «nicht dasselbe»: das Übrige wie sonst.
    rechnet = (a, melden) => {
      if (a.planen !== 'erste') { nebenanRechnen(a.formen ? a : { ...a, ohneSzenarien: true }, melden); return; }
      let volumen: Ergebnis | null = null;
      const ergebnis = auftragRechnen({ ...a, ohneSzenarien: true }, e => { if (!volumen) { volumen = e; melden({ ergebnis: e, letzte: false }); melden({ ergebnis: e, letzte: false, gleich: false }); } });
      melden({ ergebnis, letzte: true });
    };
    try {
      const { e } = await rechnen({ ...auftrag, dazu: ['x'] });
      expect(gestartet.slice(vorher)).toEqual(['erste', 'maximal', 'formen']);
      expect(e.studie!.varianten.every(v => 'grund' in v || v.koerper.length > 0)).toBe(true);
      expect(e.studie!.varianten.some(v => 'grund' in v && v.laeuft)).toBe(false);
    } finally { rechnet = nebenanRechnen; }
  });
  it('auf einem bezeichneten Gebäude wird kein Neubau geplant: das Volumen genügt', async () => {
    const s = fall('staefaKernzone'), vorher = gestartet.length;
    const { e, stufen } = await rechnen({ lage: s.lage, zone: s.zone, dazu: [], umgebung: null });
    expect(stufen).toEqual([]);
    expect(e.vorlaeufig).toBeUndefined();
    expect(e.szenarien.every(x => x === null)).toBe(true);
    expect(gestartet).toHaveLength(vorher + 1);
  });
});

/** Fällt ein Programmteil aus, rechnet nur nach, was er schuldig blieb (Gegenprobe vom 28. Dezember: alles begann von vorn, die Seite stand 100 Sekunden still). */
describe('Ein Programmteil fällt aus', () => {
  const f = fall('buelach');
  // Jeder Test eine eigene Lage: sonst käme das Ergebnis aus dem Zwischenspeicher.
  const auftrag = (): Auftrag => ({ lage: { ...f.lage }, zone: f.zone, dazu: [], umgebung: null });
  const lauf = async (aus: typeof faelltAus, a = auftrag()) => {
    const vorher = gestartet.length, stufen: Ergebnis[] = [], ausfaelle: Ausfall[] = [];
    faelltAus = aus;
    try {
      const e = await new Promise<Ergebnis>(gut => studieRechnen(a, gut, z => stufen.push(z), x => ausfaelle.push(x)));
      return { e, a, stufen, ausfaelle, gestartet: gestartet.slice(vorher) };
    } finally { faelltAus = () => null; }
  };
  const wort = ohneFormen;
  let ganz: unknown;
  beforeAll(() => { ganz = wort(auftragRechnen(auftrag())); });
  /** «Maximal» in einem eigenen Programmteil, wie wenn es nicht dasselbe Haus ist. */
  const getrennt = async <T,>(tun: () => Promise<T>) => {
    rechnet = (a, melden) => {
      if (a.planen !== 'erste') { nebenanRechnen(a, melden); return; }
      let erst = true;
      const ergebnis = auftragRechnen(a, e => { melden({ ergebnis: e, letzte: false }); if (erst) { erst = false; melden({ ergebnis: e, letzte: false, gleich: false }); } });
      melden({ ergebnis, letzte: true });
    };
    try { return await tun(); } finally { rechnet = nebenanRechnen; }
  };

  it('der von «Maximal»: nur «Maximal» rechnet noch einmal, und es kommt dasselbe heraus', async () => {
    let n = 0;
    const x = await getrennt(() => lauf(a => (a.planen === 'maximal' && !n++ ? 0 : null)));
    expect(x.gestartet).toEqual(['erste', 'maximal', 'maximal', 'formen']);
    expect(x.ausfaelle).toEqual([{ arten: ['maximal'], hier: false }]);
    // Das erste Haus steht und bleibt; kein Zwischenstand fällt dahinter zurück.
    expect(x.stufen.map(s => s.fehlt)).toEqual(['varianten', 'formen']);
    expect(wort(x.e)).toEqual(ganz);
  });
  it('auch der zweite: die Seite rechnet «Maximal» selbst, nichts sonst, und erst zuletzt', async () => {
    const x = await getrennt(() => lauf(a => (a.planen === 'maximal' ? 0 : null)));
    expect(x.gestartet).toEqual(['erste', 'maximal', 'maximal', 'formen']);
    expect(x.ausfaelle).toEqual([{ arten: ['maximal'], hier: false }, { arten: ['maximal'], hier: true }]);
    expect(wort(x.e)).toEqual(ganz);
  });
  it('der erste, nachdem sein Haus dasteht: seine Varianten rechnen mit demselben Volumen noch einmal', async () => {
    // Volumen, «gleich», Volumen, das erste Haus: danach ist er weg.
    let n = 0;
    const x = await lauf(a => (a.planen === 'erste' && !n++ ? 4 : null));
    expect(x.stufen[0].fehlt).toBe('varianten');
    expect(x.gestartet[0]).toBe('erste');
    expect([...x.gestartet.slice(1)].sort()).toEqual(['formen', 'maximal', 'realistisch']);
    expect(x.ausfaelle).toEqual([{ arten: ['realistisch', 'maximal'], hier: false }]);
    expect(x.stufen.filter(s => s.fehlt === 'varianten')).toHaveLength(1);
    expect(wort(x.e)).toEqual(ganz);
  });
  it('bevor etwas feststeht: einmal von vorn in einem neuen, dann rechnet die Seite; der Bericht rechnet danach nicht noch einmal', async () => {
    const x = await lauf(() => 0);
    expect(x.gestartet).toEqual(['erste', 'erste']);
    expect(x.ausfaelle).toEqual([{ arten: null, hier: false }, { arten: null, hier: true }]);
    expect(wort(x.e)).toEqual(ganz);
    const y = await lauf(() => 0, { ...x.a });
    expect(y.gestartet).toEqual([]);
    expect(y.e).toBe(x.e);
  });
  it('bricht die Rechnung einer Variante ab, wenn schon ein Haus dasteht, bleibt es, und der Fehler steht bei ihr', async () => {
    const x = await (async () => {
      rechnet = (a, melden) => {
        if (a.formen) { nebenanRechnen(a, melden); return; }
        if (a.planen !== 'erste') { melden({ ergebnis: { studie: null, projekte: [], szenarien: [], zeilen: [], hausform: null, fehler: 'nachgestellt' }, letzte: true }); return; }
        let erst = true;
        const ergebnis = auftragRechnen(a, e => { melden({ ergebnis: e, letzte: false }); if (erst) { erst = false; melden({ ergebnis: e, letzte: false, gleich: false }); } });
        melden({ ergebnis, letzte: true });
      };
      try { return await lauf(() => null); } finally { rechnet = nebenanRechnen; }
    })();
    expect(x.e.fehler).toBeNull();
    const m = x.e.studie!.varianten.find(v => v.art === 'maximal')!;
    expect('grund' in m && [m.ausfall, m.laeuft, m.grund]).toEqual([VARIANTE_FEHLER, undefined, expect.stringContaining('nachgestellt')]);
    expect(standVon(x.e as never)!.projekt).toBeTruthy();
  });
  it('Quartiererhaltungszone: zuerst «Realistisch», auch wenn «Maximal» schneller ist', async () => {
    const zone = { ...f.zone, abkuerzung: 'QI/5c', gemeinde: 'Zürich' }, titel = { realistisch: 'Realistisch', maximal: 'Maximal', zustimmung: 'Mit Zustimmung' };
    rechnet = (a, melden) => {
      const ergebnis = { studie: { varianten: (['realistisch', 'maximal', 'zustimmung'] as const).map(art => (art === a.nur ? { art, titel: titel[art], koerper: [], planKoerper: [] } : { art, titel: titel[art], grund: '…', laeuft: true })) }, projekte: [1, 2, 3], szenarien: [null, null, null], zeilen: [null, null, null], hausform: {}, fehler: null, vorlaeufig: true } as unknown as Ergebnis;
      setTimeout(() => melden({ ergebnis, letzte: false }), a.nur === 'realistisch' ? 60 : 0);
      setTimeout(() => melden({ ergebnis, letzte: true }), a.nur === 'maximal' ? 20 : 90);
    };
    try {
      const x = await lauf(() => null, { ...auftrag(), zone });
      expect(x.stufen.length).toBeGreaterThan(0);
      for (const s of x.stufen) expect('grund' in s.studie!.varianten[0]).toBe(false);
    } finally { rechnet = nebenanRechnen; }
  });
});

/** Ein Haus mit einer Form kommt zuletzt und hält kein Haus von heute auf (docs/hausformen.md). */
describe('Die Suche nach einem Haus mit einer Form', () => {
  const f = fall('maur'), auftrag = (): Auftrag => ({ lage: { ...f.lage }, zone: f.zone, dazu: [], umgebung: null });
  const lauf = (a: Auftrag) => { const vorher = gestartet.length; return rechnen(a).then(x => ({ ...x, gestartet: gestartet.slice(vorher) })); };
  it('startet erst nach dem Vergleich, ersetzt die Empfehlung mit mehr Fläche, und der Bericht bekommt dasselbe Haus', async () => {
    const a = auftrag(), x = await lauf(a), i = x.stufen.findIndex(s => s.fehlt === 'formen');
    expect(x.gestartet.filter(g => g === 'formen')).toHaveLength(1);
    expect(x.gestartet.at(-1)).toBe('formen');
    expect(i).toBeGreaterThan(0);
    const vorher = standVon(x.stufen[i] as never)!, nachher = standVon(x.e as never)!;
    expect(x.e.vorlaeufig).toBeUndefined();
    expect(istFormArt(nachher.szenario!.id)).toBe(true);
    expect(nachher.szenarien!.empfohlen).toBe(nachher.szenario!.id);
    expect(nachher.szenario!.hnf).toBeGreaterThanOrEqual(vorher.szenario!.hnf);
    expect(nachher.szenario!.fassaden).toHaveLength(3);
    expect(haelt(nachher.fassade!)).toBe(true);
    // Das heutige Haus steht weiter als Variante da.
    expect(nachher.szenarien!.szenarien.map(s => s.id)).toContain(vorher.szenario!.id);
    expect((await lauf(a)).e).toBe(x.e);
  });
  it('fällt sie aus, steht das heutige Ergebnis da, ohne Satz und ohne zweiten Versuch', async () => {
    const ausfaelle: Ausfall[] = [], a = auftrag(), vorher = gestartet.length;
    faelltAus = x => (x.formen ? 0 : null);
    try {
      const e = await new Promise<Ergebnis>(gut => studieRechnen(a, gut, () => undefined, x => ausfaelle.push(x)));
      expect(JSON.parse(JSON.stringify(e))).toEqual(JSON.parse(JSON.stringify(auftragRechnen(auftrag()))));
      expect(ausfaelle).toEqual([]);
      expect(gestartet.slice(vorher).filter(g => g === 'formen')).toHaveLength(1);
    } finally { faelltAus = () => null; }
  });
});
