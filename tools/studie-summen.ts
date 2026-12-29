/**
 * Prüfsumme je Variante der Studie: rechnet Prüffälle und gespeicherte Parzellen und schreibt je Fall alle Ergebnisse als Summen, damit
 * sich zwei Stände des Programms Bit für Bit vergleichen lassen (28. Dezember 2026: die Rechnung wurde doppelt so schnell, und kein Ergebnis
 * durfte sich ändern).
 *
 *   npx esbuild tools/studie-summen.ts --bundle --platform=node --format=cjs --alias:@=$PWD/src --loader:.wasm=empty '--external:*?url' \
 *     --define:import.meta.env='{"VITE_SUPABASE_URL":"http://127.0.0.1:1","VITE_SUPABASE_PUBLISHABLE_KEY":"x"}' --outfile=$ZIEL/summen.cjs
 *   FAELLE=src/lib/architekt/__tests__/faelle node $ZIEL/summen.cjs $ZIEL/neu neubrunnen maur lachen q07 $ORT/parzelle.json …
 *   node $ZIEL/summen.cjs --vergleich $ZIEL/alt $ZIEL/neu
 *
 * `neubrunnen` … : ein Prüffall aus faelle.ts · `q01` bis `q24`: die Stadt Zürich · `lachen` · sonst eine Datei { lage, zone, zonen, u }
 * mit den Dächern der Nachbarn (`u`). Gespeicherte Parzellen gehören nie ins Repository.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { auftragRechnen, type Auftrag, type Ergebnis } from '@/components/architekt/plan';
import { umgebungAus } from '@/components/architekt/umgebung-am-ort';
import { regelnAusZh } from '@/lib/machbarkeit-daten';

const ORT = process.env.FAELLE ?? 'src/lib/architekt/__tests__/faelle';
const NAME: Record<string, string> = {
  neubrunnen: 'kloten-neubrunnenstrasse-15', dietliker50: 'kloten-dietlikerstrasse-50', dietliker52: 'kloten-dietlikerstrasse-52', lindengarten: 'kloten-lindengartenstrasse-6',
  buelach: 'buelach-alte-winterthurerstrasse-5', maur: 'maur-kehlhofstrasse-22', maurHang: 'maur-taegernhuegel-7', winterthur: 'winterthur-strittackerstrasse-29',
  uster: 'uster-gschwaderstrasse-60', staefa: 'staefa-stationsstrasse-32', horgen: 'horgen-rainweg-3', staefaKernzone: 'staefa-bergstrasse-12', schoenegg: 'zuerich-schoeneggstrasse-18',
};
/* eslint-disable @typescript-eslint/no-explicit-any -- gespeicherte Antworten der Kantone und das ganze Ergebnis, ohne Form */
const lies = (f: string): any => JSON.parse(readFileSync(f, 'utf8'));
function auftrag(n: string): Auftrag {
  if (n === 'lachen') { const g = lies(join(ORT, 'lachen-zuercherstrasse-16.json')); return { lage: g.lage, zone: g.zonen[0].regeln, dazu: [], umgebung: null }; }
  if (!n.endsWith('.json')) { const f = lies(join(ORT, `${NAME[n] ?? `zuerich-${n}`}.json`)); return { lage: f.lage, zone: regelnAusZh(f.zone), dazu: [], umgebung: null }; }
  const g = lies(n), name = (z: any) => z.abkuerzung ?? z.bezeichnung ?? 'ohne';
  return { lage: g.lage, zone: g.zone, dazu: [], umgebung: g.u ? umgebungAus(g.u, g.lage) : null, zonen: g.zonen?.map((z: any) => ({ name: name(z.regeln), anteil: z.anteil, gerechnet: name(z.regeln) === name(g.zone), regeln: z.regeln, umriss: z.umriss })) };
}
/** Alles, was hinausgeht, in fester Reihenfolge der Schlüssel; undefined zählt nicht: die Seite unterscheidet es nicht. */
function text(x: any, aus: string[]): void {
  if (x === null || typeof x !== 'object') { aus.push(typeof x === 'number' ? String(x + 0) : JSON.stringify(x) ?? 'u'); return; }
  const l = x instanceof Map || x instanceof Set || ArrayBuffer.isView(x) ? Array.from(x as Iterable<unknown>) : Array.isArray(x) ? x : null;
  if (l) { aus.push('['); for (const y of l) { text(y, aus); aus.push(','); } aus.push(']'); return; }
  aus.push('{');
  for (const k of Object.keys(x).sort()) if (x[k] !== undefined) { aus.push(k, ':'); text(x[k], aus); aus.push(','); }
  aus.push('}');
}
const summe = (x: unknown) => { const t: string[] = []; text(x, t); return createHash('sha1').update(t.join('')).digest('hex').slice(0, 16); };
/** Je Variante, Szenario und Aussenwand eine Summe über Projekt, Recht, Freigabe und Zeichnungsdaten. */
function summen(e: Ergebnis): Record<string, string> {
  const aus: Record<string, string> = { fehler: String(e.fehler), hausform: summe(e.hausform) };
  if (!e.studie) return aus;
  const { varianten, ...rest } = e.studie;
  aus.studie = summe(rest);
  varianten.forEach((v, i) => {
    Object.assign(aus, { [`${v.art}.variante`]: summe(v), [`${v.art}.projekt`]: summe(e.projekte[i]) });
    if (e.zeilen[i]) aus[`${v.art}.zeile`] = summe(e.zeilen[i]);
    const s = e.szenarien[i];
    if (!s) return;
    const { szenarien, ...wahl } = s;
    aus[`${v.art}.wahl`] = summe(wahl);
    for (const { fassaden, projekt: _, ...q } of szenarien) { aus[`${v.art}.${q.id}`] = summe(q); for (const f of fassaden) aus[`${v.art}.${q.id}.${f.art}`] = summe(f); }
  });
  return aus;
}

const [ziel, ...faelle] = process.argv.slice(2);
if (ziel === '--vergleich') {
  let gleich = 0, anders = 0;
  for (const f of readdirSync(faelle[1]).filter(x => x.endsWith('.json')).sort()) {
    const a = lies(join(faelle[0], f)), b = lies(join(faelle[1], f)), d = [...new Set([...Object.keys(a.summen), ...Object.keys(b.summen)])].filter(k => a.summen[k] !== b.summen[k]);
    anders += d.length; gleich += Object.keys(b.summen).length - d.length;
    console.log(f.slice(0, -5), a.sekunden, b.sekunden, d.length ? `ANDERS ${d.join(' ')}` : 'gleich');
  }
  console.log(`${gleich} Summen gleich, ${anders} anders`);
  if (anders) process.exitCode = 1;
} else {
  mkdirSync(ziel, { recursive: true });
  for (const n of faelle) {
    const a = auftrag(n), t = performance.now(), e = auftragRechnen(a), sekunden = Math.round((performance.now() - t) / 100) / 10;
    writeFileSync(join(ziel, `${basename(n, '.json')}.json`), JSON.stringify({ sekunden, summen: summen(e) }, null, 1));
    console.log(basename(n, '.json'), sekunden, 's', e.fehler ?? '');
  }
}
