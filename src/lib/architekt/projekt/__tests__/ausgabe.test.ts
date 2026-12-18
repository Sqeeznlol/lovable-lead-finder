import { describe, expect, it } from 'vitest';
import { bauprojekt } from '@/lib/architekt/projekt';
import { glb } from '@/lib/architekt/projekt/gltf';
import { planset } from '@/components/architekt/planset';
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
    expect(json.meshes[0].primitives).toHaveLength(2);
    const binLen = dv.getUint32(20 + jsonLen, true);
    expect(binLen).toBeGreaterThanOrEqual(json.buffers[0].byteLength);
    for (const a of json.accessors) { const bv = json.bufferViews[a.bufferView]; expect(bv.byteOffset + bv.byteLength).toBeLessThanOrEqual(json.buffers[0].byteLength); }
    // Höhe: fünf Geschosse zu 3 m.
    expect(json.accessors[0].max[1]).toBeCloseTo(15, 6);
  });
});

describe('Planset (Schritt 7)', () => {
  it('Übersicht, je Geschoss ein Grundriss, ein Schnitt; heisst «Projektstudie», nie «Auitekt»', () => {
    const doc = planset(p, v, 'Auitekt Parzelle 1 Kloten');
    expect(doc.getNumberOfPages()).toBe(1 + p.haeuser[0].grundrisse.length + 1);
    const text = doc.output();
    expect(text).toContain('Projektstudie');
    expect(text).toContain('Grundriss 1:200');
    expect(text).toContain('Volumenstudie, ersetzt kein Baugesuch.');
    expect(text).not.toContain('Auitekt');
  });
});
