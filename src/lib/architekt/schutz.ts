/**
 * Kernzone, Ortsbild und Denkmalschutz (24. Dezember, Julian zur Bergstrasse 12 in Stäfa: «Kernzone aufpassen.
 * ISOS, Heimatschutz: alles klären»). Vorher rechnete die Studie dort einen freien Neubau mit Flachdach und Attika
 * nach der Baumassenziffer, liess den Bestand «abbrechen» und hakte Zone, Höhe und Ziffer ab, obwohl der
 * Kernzonenplan das Haus bezeichnet (nur Umbau oder Ersatzbau im bisherigen Profil, Art. 4 Abs. 1 BZO Stäfa).
 *
 * Hier wird nichts gerechnet, was einen Preis macht: es wird gelesen (ÖREB-Festlegungen, Bauordnung, Bund und
 * Kanton) und gesagt, was gilt und was offen ist. Kein Haken ohne Quelle: ISOS und Inventare bleiben «offen», bis
 * ein Mensch bei Gemeinde oder Denkmalpflege nachgefragt hat.
 */
import { bzoFuer, type BzoKernzone } from '@/lib/bzo';
import { enthaelt, flaecheMass, gemeinsam, type Flaeche, type Punkt } from '@/lib/architekt/geometrie';
import type { Baurecht, Festlegung, Lage } from '@/lib/architekt/typen';

/** Ein Objekt des kantonalen Datensatzes «Denkmalschutzobjekte» (maps.zh.ch, ogd-0368). */
export interface Denkmal {
  strasse: string;
  /** Schutz laut Datensatz («PD» …); was das Kürzel heisst, sagt der Datensatz nicht. */
  schutz: string | null;
  /** «kantonal», «regional», «-». */
  einstufung: string | null;
  baujahr: string | null;
  egid: string | null;
  /** Abstand zur Parzelle in Metern; 0: auf der Parzelle. */
  abstand: number;
}

/** Ein Ortsbild im Bundesinventar ISOS, so wie der Bund es als Punkt führt (ohne Umriss und Erhaltungsziel). */
export interface Ortsbild { nummer: number; titel: string; kategorie: string | null; url: string | null; /** Abstand der Parzelle zum Mittelpunkt, m; null ohne Geometrie. */ abstand: number | null }

/** Was Bund und Kanton zum Schutz sagen; null: der Dienst antwortete nicht (die Studie sagt es). */
export interface SchutzDaten { denkmaeler: Denkmal[] | null; ortsbilder: Ortsbild[] | null }

/** Umkreis, in dem Denkmalschutzobjekte genannt werden: Umgebungsschutz betrifft die Nachbarn eines Hauses. */
export const DENKMAL_UMKREIS = 80;
/** Halbe Seite des Rahmens, in dem ISOS-Ortsbilder gesucht werden: der Bund führt nur ihren Mittelpunkt. */
export const ISOS_RAHMEN = 1500;

const text = (x: unknown): string | null => (typeof x === 'string' && x.trim() ? x.trim() : typeof x === 'number' ? String(x) : null);

function abstandZu(f: Flaeche, p: Punkt): number {
  if (enthaelt(f, p)) return 0;
  let best = Infinity;
  for (const v of f) for (const r of v) for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
    const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
    best = Math.min(best, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy));
  }
  return best;
}

/** Die Antwort des Kantons (GeoJSON-Punkte) als Liste, nach Abstand zur Parzelle. */
export function denkmaelerAus(features: { properties?: Record<string, unknown> | null; geometry?: { type: string; coordinates: unknown } | null }[], parzelle: Flaeche): Denkmal[] {
  const out: Denkmal[] = [];
  for (const f of features) {
    const c = f.geometry?.type === 'Point' ? f.geometry.coordinates as number[] : null;
    const p = f.properties ?? {};
    if (!c || !Number.isFinite(c[0]) || !Number.isFinite(c[1])) continue;
    const strasse = text(p.strasse) ?? text(p.objekt) ?? 'ohne Adresse';
    const abstand = Math.round(abstandZu(parzelle, [c[0], c[1]]));
    if (abstand > DENKMAL_UMKREIS) continue;
    // Derselbe Hausteil steht manchmal zweimal (je Teil ein Punkt): einmal nennen.
    if (out.some(d => d.strasse === strasse && d.abstand === abstand)) continue;
    out.push({ strasse, schutz: text(p.schutz), einstufung: text(p.einstufung), baujahr: text(p.baujahr), egid: text(p.egid), abstand });
  }
  return out.sort((a, b) => a.abstand - b.abstand);
}

/** Die Antwort des Bundes (identify) als Liste, jedes Ortsbild einmal. */
export function ortsbilderAus(antwort: unknown, parzelle?: Flaeche): Ortsbild[] {
  const r = (antwort as { results?: { attributes?: Record<string, unknown>; geometry?: { x?: number; y?: number; points?: number[][] } }[] } | null)?.results;
  if (!Array.isArray(r)) throw new Error('Der Dienst des Bundes antwortet ohne Ergebnis.');
  const out: Ortsbild[] = [];
  for (const x of r) {
    const a = x.attributes ?? {};
    const nummer = Number(a.nummer);
    if (!Number.isFinite(nummer) || out.some(o => o.nummer === nummer)) continue;
    const g = x.geometry;
    const p: Punkt | null = g && Number.isFinite(g.x) && Number.isFinite(g.y) ? [g.x!, g.y!] : g?.points?.[0] ? [g.points[0][0], g.points[0][1]] : null;
    out.push({ nummer, titel: text(a.name) ?? text(a.label) ?? `Nr. ${nummer}`, kategorie: text(a.siedlungskategorie), url: text(a.url),
      abstand: p && parzelle ? Math.round(abstandZu(parzelle, p)) : null });
  }
  return out.sort((a, b) => (a.abstand ?? Infinity) - (b.abstand ?? Infinity));
}

export interface Bestand {
  /** Überbaute Fläche auf der Parzelle laut Vermessung, m². */
  m2: number;
  /** Geschosse laut Gebäuderegister; null: nicht geführt. */
  geschosse: number | null;
  /** Baujahr laut Gebäuderegister; null: nicht geführt. */
  baujahr?: number | null;
}

/** Das Haus auf der Parzelle: Fussabdruck aus der Vermessung, Geschosse aus dem Register. */
export function bestandAus(lage: Lage): Bestand | null {
  const m2 = lage.boden.filter(b => b.art === 'gebaeude').reduce((s, b) => s + flaecheMass(gemeinsam(lage.parzelle.umriss, b.umriss)), 0);
  if (m2 < 5) return null;
  const reg = (lage.register ?? []).filter(g => enthaelt(lage.parzelle.umriss, g.punkt) && g.geschosse);
  const haupt = reg.sort((a, b) => (b.geschosse ?? 0) - (a.geschosse ?? 0))[0];
  return { m2, geschosse: haupt ? haupt.geschosse : null, baujahr: haupt?.baujahr ?? null };
}

/** Die Kennzahl oben beim bezeichneten Gebäude: «Bestand 109 m², 3 Geschosse, 1902». */
export function bestandKennzahl(b: Bestand): string {
  return [`${de(b.m2)} m²`, b.geschosse ? `${b.geschosse} Geschosse` : null, b.baujahr ? String(b.baujahr) : null].filter(Boolean).join(', ');
}

/** Umkreis, in dem ein ISOS-Ortsbild genannt wird (Mittelpunkt; der Perimeter liefert der Dienst nicht). Annahme. */
export const ISOS_NAH = 300;

/**
 * Nur Ortsbilder, die die Parzelle betreffen können: das Ortsbild der Gemeinde selbst (sein Perimeter umfasst das
 * Dorf, Annahme; Stäfa Nr. 6210, Mittelpunkt 587 m entfernt) und jedes mit Mittelpunkt unter 300 m. Weiler weiter
 * weg fallen weg (Mutzmalen, 942 m).
 */
export function ortsbilderNah(o: Ortsbild[] | null, gemeinde: string | null | undefined): Ortsbild[] | null {
  if (!o) return o;
  const g = (gemeinde ?? '').trim().toLowerCase();
  return o.filter(x => (x.abstand != null && x.abstand < ISOS_NAH) || (!!g && x.titel.trim().toLowerCase() === g));
}

export interface Kernzone {
  /** Die Parzelle liegt in einer Kernzone (Kürzel K…, oder «Kernzone» im Namen). */
  kernzone: boolean;
  /** Der Kernzonenplan überlagert die Parzelle (ÖREB). */
  kernzonenplan: Festlegung | null;
  /** Ein neuer Kernzonenplan in Revision (Vorwirkung). */
  kernzonenplanNeu: Festlegung | null;
  /** «Bezeichnete Gebäude» des Kernzonenplans auf der Parzelle, in Kraft. */
  bezeichnet: Festlegung | null;
  /** Dasselbe, in Revision (Vorwirkung des neuen Plans). */
  bezeichnetNeu: Festlegung | null;
  /** Die Kernzonen-Regeln der Bauordnung dieser Gemeinde, wo gelesen. */
  regeln: BzoKernzone | null;
  bestand: Bestand | null;
}

export function kernzoneLesen(recht: Baurecht, lage: Lage): Kernzone {
  const kernzone = /^K/i.test(recht.kuerzel) || /kernzone/i.test(recht.zone) || !!recht.kernzone;
  const inKraft = (f: Festlegung) => !f.rechtsstatus || f.rechtsstatus === 'inKraft';
  const bez = lage.festlegungen.filter(f => /bezeichnete Geb(ä|ae)ude/i.test(f.text));
  const plan = lage.festlegungen.find(f => /kernzonenplan/i.test(f.text) && inKraft(f)) ?? null;
  const b = bzoFuer('ZH', recht.gemeinde) as { kernzone?: BzoKernzone } | null;
  const regeln = b?.kernzone && b.kernzone.zonen.some(z => recht.kuerzel.toUpperCase().startsWith(z)) ? b.kernzone : null;
  return {
    kernzone, kernzonenplan: plan, kernzonenplanNeu: lage.festlegungen.find(f => /kernzonenplan/i.test(f.text) && !inKraft(f)) ?? null,
    bezeichnet: bez.find(inKraft) ?? null, bezeichnetNeu: bez.find(f => !inKraft(f)) ?? null,
    regeln, bestand: bestandAus(lage),
  };
}

const de = (n: number, s = 0) => n.toLocaleString('de-CH', { minimumFractionDigits: s, maximumFractionDigits: s });
const regel = (k: Kernzone, art: BzoKernzone['regeln'][number]['art']) => k.regeln?.regeln.find(r => r.art === art) ?? null;
const bzoQuelle = (k: Kernzone, art: BzoKernzone['regeln'][number]['art'], sonst: string) => {
  const r = regel(k, art);
  return r ? `Bauordnung ${r.fundstelle}${k.regeln?.stufe === 'eingelesen' ? ' (eingelesen, nicht gegengeprüft)' : ''}` : sonst;
};

/** Ein neues Haus nach den Grundmassen ist für das bezeichnete Gebäude nicht zugelassen. */
export function neubauGesperrt(k: Kernzone): boolean { return !!k.bezeichnet; }
/** Warum dort keine Zeichnung eines Neubaus steht (freigabe.ts, Bericht). */
export const SCHUTZ_SATZ = 'Auf der Parzelle steht ein im Kernzonenplan bezeichnetes Gebäude: es wird umgebaut oder im bisherigen Profil ersetzt, ein Neubau wird nicht gezeigt.';

/**
 * Der rote Satz oben: steht ein bezeichnetes Gebäude auf der Parzelle, ist kein freier Neubau zugelassen.
 */
export function kernzoneWarnung(k: Kernzone): string | null {
  if (!k.bezeichnet) return null;
  const r = regel(k, 'bezeichnet');
  const m2 = k.bestand ? ` (${de(k.bestand.m2)} m², das bestehende Haus)` : '';
  return `Im Kernzonenplan bezeichnetes Gebäude${m2}: ${r ? `«${r.wortlaut}» (Bauordnung ${r.fundstelle.replace(/ \((S\. \d+)\)/, ', $1')})` : 'nur Umbau oder Ersatzbau im bisherigen Profil, Bauordnung lesen'}. `
    + 'Ein freier Neubau ist nicht zugelassen und wird nicht gezeichnet; massgebend sind Erhalt und Ersatz im Volumen des Bestands.';
}

/** Die zwei Wege, die eine Kernzone mit Bestand offenlässt, je mit Zahl und Herkunft. Kein Preis: den rechnet CALC. */
export function zweiWege(k: Kernzone): { titel: string; satz: string; quelle: string }[] {
  if (!k.kernzone || !k.bestand) return [];
  const b = k.bestand;
  const gf = b.geschosse ? b.m2 * b.geschosse : null;
  const flaeche = gf != null
    ? `${de(b.m2)} m² Grundfläche × ${de(b.geschosse!)} Geschosse, rund ${de(gf)} m² Geschossfläche`
    : `${de(b.m2)} m² Grundfläche; die Geschosse nennt das Gebäuderegister nicht`;
  const herkunft = 'berechnet · Fläche aus der Amtlichen Vermessung, Geschosse aus dem Gebäuderegister';
  const out = [
    { titel: 'Erhalt und Umbau des Bestands', satz: `${flaeche}, ohne Ausnützungsbeschränkung. Aussenrenovationen sind im Kernzonenplan bewilligungspflichtig.`, quelle: `${herkunft}; ${bzoQuelle(k, 'bestand', 'Bauordnung nicht eingelesen')}` },
    { titel: 'Ersatzbau im bisherigen Profil', satz: `Dasselbe Volumen, ${regel(k, 'ersatz') ? 'nur geringfügige Abweichungen (Hygiene, Ortsbild, Verkehrssicherheit)' : 'Abweichungen nach den Kernzonenvorschriften'}; Typologie und Dach wie in der Umgebung. ${regel(k, 'abbruch') ? 'Abgebrochen wird erst, wenn der Ersatzbau gesichert ist' : 'Abbruch nach Kernzonenvorschriften'}.`, quelle: `${herkunft}; Bauordnung ${[regel(k, 'ersatz'), regel(k, 'gestaltung'), regel(k, 'dach'), regel(k, 'abbruch')].filter(Boolean).map(r => r!.fundstelle).join(', ') || 'Bauordnung nicht eingelesen'}` },
  ];
  if (!k.bezeichnet) out.push({ titel: 'Neubau nach den Grundmassen', satz: 'Die Volumenstudie unten; in der Kernzone mit Dach und Typologie wie in der Umgebung, Bewilligung offen.', quelle: 'Volumenstudie' });
  return out;
}

/** Was vor einer Bewertung bei Gemeinde und Denkmalpflege zu klären ist, je ein Satz. */
export function schutzOffen(k: Kernzone, s: SchutzDaten | null | undefined): string[] {
  const out: string[] = [];
  if (k.kernzone) out.push('Kommunales Inventar der Schutzobjekte, Schutzverfügung oder Schutzvertrag: bei der Gemeinde nachfragen (nicht öffentlich, nicht im ÖREB).');
  if (k.bezeichnetNeu || k.kernzonenplanNeu) out.push('Ein neuer Kernzonenplan ist in Revision (Vorwirkung): ob das Haus darin bezeichnet bleibt, im Plan nachsehen oder bei der Gemeinde fragen.');
  if (k.bezeichnet && k.bestand && k.bestand.m2 > 0) out.push('Ob auf dem übrigen Grundstück neben dem bezeichneten Gebäude ein Neubau nach den Grundmassen zulässig ist, regelt die Bauordnung nicht ausdrücklich: mit dem Bauamt klären.');
  if (s?.ortsbilder?.length) out.push(`ISOS: in welchem Gebiet des Aufnahmeplans die Parzelle liegt und welches Erhaltungsziel gilt, steht nur im Aufnahmeplan (${s.ortsbilder.map(o => `Nr. ${o.nummer}`).join(', ')}); bei der kantonalen Denkmalpflege bestätigen lassen.`);
  if (s?.denkmaeler?.some(d => d.schutz === 'PD')) out.push('Was der Schutz «PD» im Datensatz des Kantons bedeutet, sagt der Datensatz nicht: bei der kantonalen Denkmalpflege fragen.');
  return out;
}
