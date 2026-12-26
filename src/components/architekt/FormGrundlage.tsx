/**
 * «Was die Form bestimmt» (24. Dezember, Julian: «richtig wäre die Form anpassen an Land, BZO, … welche Nachbarn,
 * was für Gestaltungsplan gilt»): je Schritt ein Satz mit Quelle, ruhig, ohne Kästchen um Zahlen.
 */
import type { Entwurfsgrundlage } from '@/lib/architekt/grundlage';

export function FormGrundlage({ grundlage }: { grundlage: Entwurfsgrundlage }) {
  return (
    <section data-teil="form-grundlage" aria-labelledby="form-grundlage-titel" className="rounded-[3px] border bg-card p-4">
      <h2 id="form-grundlage-titel" className="text-sm font-semibold">Was die Form bestimmt</h2>
      <ol className="mt-3 space-y-3">
        {grundlage.schritte.map(s => (
          <li key={s.nr} className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-2 text-sm">
            <span className="tabular-nums text-muted-foreground">{s.nr}</span>
            <div className="min-w-0 break-words">
              <span className="font-medium">{s.titel}. </span>{s.satz}
              <p className="mt-0.5 text-xs text-muted-foreground">{s.quelle}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
