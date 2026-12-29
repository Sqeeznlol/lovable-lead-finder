import { useEffect, useState } from 'react';
import { Box } from 'lucide-react';
import { KNOPF } from '@/components/rahmen';
import { huelleFrei } from '@/lib/architekt/huelle-frei';
import type { ModellAuftrag } from '@/lib/architekt/modellpruefung-lauf';
import type { Bauprojekt } from '@/lib/architekt/projekt/typen';
import type { WandArt } from '@/lib/architekt/projekt/wand';
import type { Variante } from '@/lib/architekt/typen';

/** Baut und misst neben der Seite: bei drei Häusern (Lachen) dauert es rund vier Sekunden, so lange stünde sie sonst still. */
function messen(a: ModellAuftrag, fertig: (d: ArrayBuffer | null) => void): () => void {
  let weg = false;
  const selbst = () => void import('@/lib/architekt/modellpruefung-lauf').then(m => m.modellGemessen(a)).catch(() => null).then(d => { if (!weg) fertig(d); });
  if (typeof Worker === 'undefined') { selbst(); return () => { weg = true; }; }
  const neben = new Worker(new URL('./modell.worker.ts', import.meta.url), { type: 'module' });
  neben.onmessage = (e: MessageEvent<ArrayBuffer | null>) => { neben.terminate(); if (!weg) fertig(e.data); };
  neben.onerror = () => { neben.terminate(); if (!weg) selbst(); };
  // Was sich nicht hinüberreichen lässt, rechnet die Seite selbst.
  try { neben.postMessage(a); } catch { neben.terminate(); selbst(); }
  return () => { weg = true; neben.terminate(); };
}

/**
 * «3D-Modell (.glb)», nur wo das fertige Modell dasselbe Haus zeigt wie die Ansichten (modellpruefung.ts). Gebaut und gemessen wird die
 * Datei, die nachher heruntergeladen wird, und nur für die Variante, die gerade dasteht.
 */
export function ModellKnopf({ projekt: p, variante: v, wandArt, name, folgt = false }: { /** Die Studie rechnet noch: gemessen und angeboten wird das Modell erst danach. */ folgt?: boolean; projekt: Bauprojekt; variante: Variante; wandArt?: WandArt; name: string }) {
  const [modell, setModell] = useState<{ p: Bauprojekt; wandArt?: WandArt; daten: ArrayBuffer | null } | null>(null), frei = huelleFrei(p);
  useEffect(() => {
    if (!frei || folgt) return;
    let ab: (() => void) | null = null;
    const uhr = setTimeout(() => { ab = messen({ p, umfeld: { gel: v.ort?.gelaende ?? null, grundstueck: v.baufeld.grundstueck, wandArt } }, daten => setModell({ p, wandArt, daten })); }, 400);
    return () => { clearTimeout(uhr); ab?.(); };
  }, [frei, folgt, p, v, wandArt]);
  const daten = modell && modell.p === p && modell.wandArt === wandArt ? modell.daten : null;
  if (frei && folgt) return <button type="button" className={KNOPF} disabled><Box className="h-4 w-4" aria-hidden /> 3D-Modell folgt</button>;
  if (!frei || !daten) return null;
  return <button type="button" className={KNOPF} onClick={() => void import('@/lib/architekt/projekt/gltf').then(m => m.glbSpeichern(daten, name))}><Box className="h-4 w-4" aria-hidden /> 3D-Modell (.glb)</button>;
}
