/** Alle Prüffälle mit allen Varianten, wie die Seite sie rechnet (`auftragRechnen` mit den Nachbarn): für begehbar.test.ts. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { auftragRechnen, formenRechnen, type Auftrag } from '@/components/architekt/plan';
import { umgebungAus } from '@/components/architekt/umgebung-am-ort';
import type { Baurecht, Variante } from '@/lib/architekt/typen';
import { fall, FAELLE } from '../../__tests__/faelle';
import { massstabVon } from '../formen-wahl';
import type { Bauprojekt } from '../typen';

const D = join(__dirname, '..', '..', '__tests__');
const json = (...p: string[]) => JSON.parse(readFileSync(join(D, ...p), 'utf8'));
const nachbarn = (ort: string, lage: Auftrag['lage']) => umgebungAus({ gebaeude: json('umgebung', `${ort}.json`).gebaeude, stand: 'Test', kacheln: 9 }, lage);

export interface Pruefling { name: string; v: Variante; p: Bauprojekt; /** Nur bei den Szenarien: das Recht der Studie. */ recht?: Baurecht & { kanton?: string } }

/** `mitForm`: dazu das Haus mit einer Form, wie die Seite es nach dem Vergleich sucht, in allen drei Aussenwänden; findet sie keines, ist das ein Fehler. */
export function rechne(a: Auftrag, name: string, mitForm = false): Pruefling[] {
  const e = auftragRechnen(a);
  if (e.fehler !== null) throw new Error(e.fehler);
  const form = mitForm ? formenRechnen({ ...a, volumen: { studie: e.studie, hausform: e.hausform }, formen: massstabVon(e) }).szenario : null;
  if (mitForm && !form) throw new Error(`${name}: kein Haus mit einer Form gefunden`);
  const aus = e.studie.varianten.flatMap((v, i) => {
    if ('grund' in v) return [];
    const p = e.projekte[i], sz = e.szenarien[i]?.szenarien ?? [];
    return [...('grund' in p ? [] : [{ name: `${name} ${v.art}`, v, p }]), ...sz.flatMap(s => s.fassaden.map(f => ({ name: `${name} ${v.art} ${s.id} ${f.art}`, v: f.variante, p: f.projekt, recht: { ...e.studie.recht, kanton: a.lage.kanton } })))];
  });
  return [...aus, ...(form?.fassaden ?? []).map(f => ({ name: `${name} realistisch ${form!.id} ${f.art}`, v: f.variante, p: f.projekt, recht: { ...e.studie.recht, kanton: a.lage.kanton } }))];
}

/** Das gemessene Gelände (swissALTI3D, Raster 4 m), am 24. Dezember 2026 beim Bund geholt: so rechnet die Seite. */
const gemessen = <L extends object>(datei: string, lage: L): L => ({ gelaendeRaster: json('faelle', 'gelaende', `${datei}.json`), ...lage });

export const zuerich = (n: keyof typeof FAELLE, ort: string | null, name: string = n, raster = false, mitForm = false) => () => { const f = fall(n); if (raster && !f.lage.gelaendeRaster) f.lage = gemessen(FAELLE[n], f.lage); return rechne({ lage: f.lage, zone: f.zone, dazu: [], umgebung: ort ? nachbarn(ort, f.lage) : null }, name, mitForm); };
export const lachenMit = (raster: boolean) => () => {
  const f = json('faelle', 'lachen-zuercherstrasse-16.json'), w2 = f.zonen[0].regeln;
  if (raster) f.lage = gemessen('lachen-zuercherstrasse-16', f.lage);
  return rechne({ lage: f.lage, zone: w2, dazu: [], umgebung: nachbarn('lachen', f.lage), zonen: f.zonen.map((z: { regeln: { abkuerzung?: string; bezeichnung: string }; anteil: number; umriss: never }) => ({ name: z.regeln.abkuerzung ?? '', anteil: z.anteil, gerechnet: z.regeln.bezeichnung === w2.bezeichnung, regeln: z.regeln, umriss: z.umriss })) }, 'lachen');
};

export const lachen = lachenMit(false);

export const PRUEFFAELLE: [string, () => Pruefling[]][] = [
  ['Lindengartenstrasse 6, Kloten', zuerich('lindengarten', 'kloten')],
  ['Neubrunnenstrasse 15, Kloten', zuerich('neubrunnen', null)],
  // Mit den gemessenen Dächern von Kloten (Umgebung der Lindengartenstrasse, für diese Parzelle nachgestellt): Satteldach.
  ['Neubrunnenstrasse 15, Kloten, Schrägdach', zuerich('neubrunnen', 'kloten', 'neubrunnen dach')],
  ['Dietlikerstrasse 50, Kloten', zuerich('dietliker50', null)],
  ['Tägernhügel 7, Maur', zuerich('maurHang', 'maur')],
  ['Tägernhügel 7, Maur, Flachdach', zuerich('maurHang', null, 'maurHang flach')],
  ['Kehlhofstrasse 22, Maur', zuerich('maur', null)],
  ['Alte Winterthurerstrasse 5, Bülach', zuerich('buelach', null)],
  ['Parzelle 151, Lachen', lachen],
];

/** Dieselben Fälle auf dem gemessenen Gelände, wie die Seite sie rechnet (hoehen.test.tsx). Die Lindengartenstrasse trägt dazu ihr Haus mit Flügel, die Kehlhofstrasse ihr versetztes (formen-wahl.ts). */
export const PRUEFFAELLE_GEMESSEN: [string, () => Pruefling[]][] = [
  ['Lindengartenstrasse 6, Kloten', zuerich('lindengarten', 'kloten', undefined, true, true)],
  ['Neubrunnenstrasse 15, Kloten', zuerich('neubrunnen', 'kloten', undefined, true)],
  ['Dietlikerstrasse 50, Kloten', zuerich('dietliker50', null, undefined, true)],
  ['Tägernhügel 7, Maur', zuerich('maurHang', 'maur')],
  ['Kehlhofstrasse 22, Maur', zuerich('maur', null, undefined, true, true)],
  ['Alte Winterthurerstrasse 5, Bülach', zuerich('buelach', null, undefined, true)],
  ['Parzelle 151, Lachen', lachenMit(true)],
];
