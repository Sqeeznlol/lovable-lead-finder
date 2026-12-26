import { modellWidersprueche } from './modellpruefung';
import { glb, type ModellUmfeld } from './projekt/gltf';
import type { Bauprojekt } from './projekt/typen';

export interface ModellAuftrag { p: Bauprojekt; umfeld: ModellUmfeld }
/** Das 3D-Modell, wenn es dasselbe Haus zeigt wie die Ansichten; sonst null. */
export function modellGemessen({ p, umfeld }: ModellAuftrag): ArrayBuffer | null {
  const datei = glb(p, umfeld);
  return modellWidersprueche(datei, p, umfeld.gel ?? null).length ? null : datei;
}
