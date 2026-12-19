import { Check, Minus, X } from 'lucide-react';
import type { PruefPunkt } from '@/lib/architekt/pruefliste';

/**
 * Die Prüfliste oben in der Studie: eine ruhige Liste, je Punkt ein Zeichen, der Wert und die Fundstelle.
 * Kein Ring, keine Abzeichen (DESIGN.md); grau, was nur auf einer Annahme steht.
 */
const STAND = { erfuellt: 'erfüllt', verletzt: 'nicht erfüllt', offen: 'offen' } as const;

export function Pruefliste({ punkte }: { punkte: PruefPunkt[] }) {
  return (
    <section aria-label="Prüfliste" data-teil="pruefliste" className="rounded-[3px] border bg-card">
      <ul className="divide-y" role="list">
        {punkte.map(p => {
          const Zeichen = p.stand === 'erfuellt' ? Check : p.stand === 'verletzt' ? X : Minus;
          const farbe = p.stand === 'verletzt' ? 'text-destructive' : p.stand === 'offen' ? 'text-muted-foreground' : 'text-foreground';
          return (
            <li key={p.titel} data-stand={p.stand} data-annahme={p.annahme ? 'ja' : undefined}
              className="grid min-h-11 grid-cols-[1.25rem_minmax(0,1fr)] gap-x-3 px-3 py-2 text-sm sm:grid-cols-[1.25rem_8rem_minmax(0,1fr)]">
              <Zeichen className={`mt-0.5 h-4 w-4 ${farbe}`} aria-hidden />
              <span className={p.annahme ? 'text-muted-foreground' : 'font-medium'}>
                {p.titel} <span className="sr-only">{STAND[p.stand]}</span>
                <span className={`font-normal ${p.stand === 'verletzt' ? 'text-destructive' : 'text-muted-foreground'} sm:hidden`}> · {p.annahme ? 'offen, Annahme' : STAND[p.stand]}</span>
              </span>
              <span className={`col-start-2 min-w-0 sm:col-start-3 sm:row-start-1 ${p.annahme ? 'text-muted-foreground' : ''}`}>
                <span className="tabular-nums [overflow-wrap:anywhere]">{p.wert}</span>
                <span className="hidden text-muted-foreground sm:inline"> · {p.annahme ? 'offen, Annahme' : STAND[p.stand]}</span>
                <span className="block text-xs text-muted-foreground [overflow-wrap:anywhere]">{p.quelle}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
