/** Baut das 3D-Modell neben der Seite und misst es (ModellKnopf.tsx): die Datei, oder null, wo sie ein anderes Haus zeigt als die Ansichten. */
import { modellGemessen, type ModellAuftrag } from '@/lib/architekt/modellpruefung-lauf';

addEventListener('message', (e: MessageEvent<ModellAuftrag>) => {
  let daten: ArrayBuffer | null = null;
  try { daten = modellGemessen(e.data); } catch { /* Ohne Modell kein Knopf. */ }
  (self as unknown as { postMessage(antwort: unknown, uebergeben?: unknown[]): void }).postMessage(daten, daten ? [daten] : []);
});
