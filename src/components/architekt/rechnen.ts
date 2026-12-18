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
 */
import { auftragRechnen, type Auftrag, type Ergebnis } from '@/components/architekt/plan';

/** Erst zeichnen, dann rechnen. Im verdeckten Fenster kommt kein Bild, darum die Frist. */
function nachDemBild(tun: () => void): () => void {
  let lief = false;
  const einmal = () => { if (!lief) { lief = true; tun(); } };
  const bild = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => setTimeout(einmal, 0)) : 0;
  const frist = setTimeout(einmal, 250);
  return () => { lief = true; clearTimeout(frist); if (bild && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(bild); };
}

/** Rechnet den Auftrag und meldet das Ergebnis genau einmal. Die Rückgabe bricht ab: danach kommt keine Meldung mehr. */
export function studieRechnen(a: Auftrag, fertig: (e: Ergebnis) => void): () => void {
  let abgebrochen = false;
  const melden = (e: Ergebnis) => { if (!abgebrochen) fertig(e); };
  const selbst = () => nachDemBild(() => melden(auftragRechnen(a)));
  if (typeof Worker === 'undefined') { const ab = selbst(); return () => { abgebrochen = true; ab(); }; }

  let neben: Worker | null = null, ab: (() => void) | null = null;
  const ersatz = () => { neben?.terminate(); neben = null; if (!abgebrochen && !ab) ab = selbst(); };
  try {
    neben = new Worker(new URL('./rechnen.worker.ts', import.meta.url), { type: 'module' });
    neben.onmessage = (e: MessageEvent<Ergebnis>) => { neben?.terminate(); neben = null; melden(e.data); };
    neben.onerror = ersatz;
    neben.onmessageerror = ersatz;
    neben.postMessage(a);
  } catch {
    ersatz();
  }
  return () => { abgebrochen = true; neben?.terminate(); neben = null; ab?.(); };
}
