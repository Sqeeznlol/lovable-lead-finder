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
import { auftragRechnen, type Auftrag, type Ergebnis, type Meldung } from '@/components/architekt/plan';
import { bauweiseZuerich } from '@/lib/architekt/zuerich-q';
import type { Variante } from '@/lib/architekt/typen';

/** Erst zeichnen, dann rechnen. Im verdeckten Fenster kommt kein Bild, darum die Frist. */
function nachDemBild(tun: () => void): () => void {
  let lief = false;
  const einmal = () => { if (!lief) { lief = true; tun(); } };
  const bild = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => setTimeout(einmal, 0)) : 0;
  const frist = setTimeout(einmal, 250);
  return () => { lief = true; clearTimeout(frist); if (bild && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(bild); };
}

type Art = Variante['art'];
const ARTEN: Art[] = ['realistisch', 'maximal', 'zustimmung'];

/** Die Teile je Variante zu einem Ergebnis; solange eines fehlt, vorläufig. */
export function zusammenfuehren(teile: Map<Art, Meldung>, arten: Art[]): Ergebnis {
  const da = [...teile.values()].map(t => t.ergebnis), gut = da.filter(e => e.studie);
  if (!gut.length) return da[0];
  const basis = gut[0], fertig = arten.every(a => teile.get(a)?.letzte);
  const von = basis.studie!.varianten.map((v, i) => { const e = teile.get(v.art)?.ergebnis; return e?.studie ? { e, i } : { e: basis, i }; });
  return {
    studie: { ...basis.studie!, varianten: von.map(({ e, i }) => e.studie!.varianten[i]) },
    projekte: von.map(({ e, i }) => e.projekte[i]), szenarien: von.map(({ e, i }) => e.szenarien[i]), zeilen: von.map(({ e, i }) => e.zeilen[i]), hausform: basis.hausform!, fehler: null,
    ...(fertig ? {} : { vorlaeufig: true as const }),
  };
}

/**
 * Rechnet den Auftrag und meldet das Ergebnis genau einmal. Die Rückgabe bricht ab: danach kommt keine Meldung mehr.
 *
 * Mit `zwischen` meldet sie vorher, was schon da ist. In den Quartiererhaltungszonen der Stadt Zürich rechnet dann je Variante
 * ein eigener Programmteil: an Z054 dauerte die Studie am Stück 126 Sekunden, und bis dahin stand nichts auf der Seite
 * (Gegenprüfung vom 25. Dezember 2026).
 */
export function studieRechnen(a: Auftrag, fertig: (e: Ergebnis) => void, zwischen?: (e: Ergebnis) => void): () => void {
  let abgebrochen = false;
  const melden = (e: Ergebnis) => { if (!abgebrochen) fertig(e); };
  const arten: (Art | null)[] = zwischen && !a.nur && bauweiseZuerich(a.zone.abkuerzung, a.zone.gemeinde) ? ARTEN : [null];
  const teile = new Map<Art, Meldung>();
  const auftrag = (art: Art | null): Auftrag => (art ? { ...a, nur: art } : a);
  const da = (art: Art | null, m: Meldung) => {
    if (abgebrochen) return;
    if (!art) { if (m.letzte) melden(m.ergebnis); else zwischen?.(m.ergebnis); return; }
    teile.set(art, m);
    const e = zusammenfuehren(teile, ARTEN);
    if (ARTEN.every(x => teile.get(x)?.letzte)) melden(e); else if (e.studie) zwischen?.(e);
  };
  // Auf der Seite selbst eine Variante nach der anderen, dazwischen ein Bild.
  let ab: (() => void) | null = null;
  const selbst = (offen: (Art | null)[]) => {
    const [art, ...rest] = offen;
    ab = nachDemBild(() => { da(art, { ergebnis: auftragRechnen(auftrag(art)), letzte: true }); if (rest.length && !abgebrochen) selbst(rest); });
  };
  if (typeof Worker === 'undefined') { selbst(arten); return () => { abgebrochen = true; ab?.(); }; }

  let nebenan: Worker[] = [];
  const ersatz = () => { nebenan.forEach(n => n.terminate()); nebenan = []; if (!abgebrochen && !ab) selbst(arten.filter(x => !x || !teile.get(x)?.letzte)); };
  try {
    for (const art of arten) {
      const neben = new Worker(new URL('./rechnen.worker.ts', import.meta.url), { type: 'module' });
      nebenan.push(neben);
      neben.onmessage = (e: MessageEvent<Meldung>) => { if (e.data.letzte) neben.terminate(); da(art, e.data); };
      neben.onerror = ersatz;
      neben.onmessageerror = ersatz;
      neben.postMessage(auftrag(art));
    }
  } catch {
    ersatz();
  }
  return () => { abgebrochen = true; nebenan.forEach(n => n.terminate()); nebenan = []; ab?.(); };
}
