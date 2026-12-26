import { useState } from 'react';
import { Varianten } from '@/components/architekt/Varianten';
import type { SzenarienErgebnis } from '@/lib/architekt/projekt/szenarien';

/** Die Tafel mit ihrer Wahl, wie die Seite sie hält (Studie.tsx): zuerst die empfohlene Variante. */
export function VariantenMitWahl({ ergebnis, kanton = 'ZH' }: { ergebnis: SzenarienErgebnis; kanton?: string }) {
  const [[id, wand], setWahl] = useState<[string, string | undefined]>([ergebnis.zuerst, undefined]);
  const s = ergebnis.szenarien.find(x => x.id === id)!, fa = s.fassaden.find(f => f.art === wand) ?? s.fassaden[0];
  return <Varianten ergebnis={ergebnis} szenario={s} fassade={fa} setWahl={(i, w) => setWahl([i, w])} variante={fa.variante} name="Test" gelaende={null} kanton={kanton} />;
}
