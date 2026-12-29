import { HUELLE_GEPRUEFT } from '@/lib/architekt/huelle-weiche';
import { describe, expect, it } from 'vitest';
import { bauprojekt } from '@/lib/architekt/projekt';
import { glb } from '@/lib/architekt/projekt/gltf';
import { DACHRAND } from '@/lib/architekt/projekt/hoehe';
import { planset } from '@/components/architekt/planset';
import { planfolge } from '@/lib/architekt/projekt/plankopf';
import type { Bauprojekt } from '@/lib/architekt/projekt/typen';
import { testVariante } from './hilfe';

const v = testVariante(30, 14, 4, 3);
const p = bauprojekt(v) as Bauprojekt;

describe('3D-Modell (Schritt 5)', () => {
  it('ist ein gültiges glTF 2.0 (.glb): Kopf, JSON, Puffer passen zusammen; Wände und Glas', () => {
    const b = glb(p);
    const dv = new DataView(b);
    expect(dv.getUint32(0, true)).toBe(0x46546c67);
    expect(dv.getUint32(4, true)).toBe(2);
    expect(dv.getUint32(8, true)).toBe(b.byteLength);
    const jsonLen = dv.getUint32(12, true);
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 20, jsonLen)));
    expect(json.asset.version).toBe('2.0');
    // Je Bauteil ein Knoten mit Namen und Angaben, je Stoff ein Teil.
    expect(json.nodes.length).toBeGreaterThan(20);
    for (const k of json.nodes) expect(k.extras.art).toBeTruthy();
    for (const s of ['Fassade', 'Glas', 'Tür', 'Flachdach']) expect(json.materials.some((m: { name: string }) => m.name === s), s).toBe(true);
    const binLen = dv.getUint32(20 + jsonLen, true);
    expect(binLen).toBeGreaterThanOrEqual(json.buffers[0].byteLength);
    for (const a of json.accessors) { const bv = json.bufferViews[a.bufferView]; expect(bv.byteOffset + bv.byteLength).toBeLessThanOrEqual(json.buffers[0].byteLength); }
    // Höhe: fünf Geschosse zu 3 m und der Dachrand darüber.
    expect(Math.max(...json.accessors.filter((a: { max?: number[] }) => a.max).map((a: { max: number[] }) => a.max[1]))).toBeCloseTo(15 + DACHRAND, 2);
  });
});

describe('Planset (Schritt 7)', () => {
  it('ein Blatt je Eintrag der Planfolge, jedes mit Plannummer; heisst «Projektstudie», nie «Auitekt» (Lücken 3 und 4)', () => {
    // Ohne Freigabe keine Ansichten und keine Dachaufsicht, auch bei offener Weiche.
    expect(planfolge({ ...p, freigabe: undefined }).some(b => b.art === 'ansicht' || b.art === 'dach')).toBe(false);
    const frei: Bauprojekt = { ...p, freigabe: { frei: true, gruende: [] } };
    const doc = planset(frei, v, 'Auitekt Parzelle 1 Kloten');
    const folge = planfolge(frei);
    expect(doc.getNumberOfPages()).toBe(folge.length);
    // Ohne Dachaufsicht und Ansichten, solange die Hülle nicht geprüft ist (huelle-weiche.ts).
    expect(folge.length).toBe(2 + p.haeuser[0].grundrisse.length + 2 + 1 + 1 + 1 + (HUELLE_GEPRUEFT ? 2 : 0));
    if (!HUELLE_GEPRUEFT) expect(folge.some(b => b.art === 'ansicht' || b.art === 'dach')).toBe(false);
    const text = doc.output();
    expect(text).toContain('Projektstudie');
    for (const b of folge) expect(text).toContain(b.nr);
    for (const t of ['Inhaltsverzeichnis', 'Schnitt B-B durch das Treppenhaus', ...(HUELLE_GEPRUEFT ? ['Dachaufsicht', 'ANSICHT'] : []), 'Fassadenschnitt', 'Massstab 1:25', 'Legende', 'Kat.-Nr. 1', 'Bauherrschaft', 'm ü. M.']) expect(text, t).toContain(t);
    expect(text).toContain('Volumenstudie, ersetzt kein Baugesuch.');
    // 24. Dezember: im PDF schwebte noch ein Zeltdach über dem Attika, als es auf der Seite schon weg war.
    if (!HUELLE_GEPRUEFT) expect(text).not.toMatch(/ANSICHT (NORD|OST|SÜD|WEST|S\\334D)/);
    expect(text).not.toContain('Auitekt');
  });
});
