import { FENSTER } from '@/lib/fenster';
import type { Kernzone, SchutzDaten } from '@/lib/architekt/schutz';

const ETIKETT = 'text-[11px] uppercase tracking-wide text-muted-foreground';

/**
 * Kernzone und Schutz unter der Prüfliste (24. Dezember, Bergstrasse 12 in Stäfa): die Wege, die die Bauordnung
 * offenlässt, ihr Wortlaut mit Fundstelle, ISOS und Denkmalschutz in der Nähe und was zu klären ist. Ruhige Liste,
 * keine Kästchen um Zahlen (DESIGN.md).
 */
export function KernzoneSchutz({ kern, schutz, wege, offen }: {
  kern: Kernzone; schutz: SchutzDaten | null; wege: { titel: string; satz: string; quelle: string }[]; offen: string[];
}) {
  return (
    <section aria-label="Kernzone und Schutz" data-teil="kernzone-schutz" className="space-y-4 rounded-[3px] border bg-card p-3 text-sm">
      {wege.length > 0 && (
        <div className="space-y-1.5">
          <p className={ETIKETT}>{kern.bezeichnet ? wege.length > 2 ? 'Zwei Wege, die die Bauordnung zulässt, und ein Vorschlag, den das Bauamt bestätigen muss' : 'Zwei Wege, die die Bauordnung zulässt' : 'Wege in der Kernzone'}</p>
          <ol className="space-y-2">
            {wege.map((w, i) => (
              <li key={w.titel} data-weg={i + 1}>
                <span className="font-medium">{String.fromCharCode(97 + i)}) {w.titel}.</span> {w.satz}
                <span className="block text-xs text-muted-foreground [overflow-wrap:anywhere]">{w.quelle}</span>
              </li>
            ))}
          </ol>
          <p className="text-xs text-muted-foreground">Den Preis beider Wege rechnet CALC aus dem Bestand; hier steht keiner.</p>
        </div>
      )}
      {kern.regeln && (
        <details>
          <summary className="min-h-11 cursor-pointer py-2 font-medium">Was die Bauordnung für die Kernzone sagt ({kern.regeln.regeln.length} Sätze)</summary>
          <ul className="space-y-2 pt-1">
            {kern.regeln.regeln.map(r => (
              <li key={r.fundstelle}>
                <span className="font-medium">{r.titel}.</span> «{r.wortlaut}»
                <span className="block text-xs text-muted-foreground">{r.fundstelle}</span>
              </li>
            ))}
          </ul>
          <p className="pt-2 text-xs text-muted-foreground">{kern.regeln.quelle}</p>
        </details>
      )}
      {schutz && (
        <div className="space-y-1.5">
          <p className={ETIKETT}>Ortsbild und Denkmalschutz</p>
          <ul className="space-y-1">
            {schutz.ortsbilder == null ? <li>Das Bundesinventar ISOS antwortete nicht.</li>
              : schutz.ortsbilder.length === 0 ? <li>Kein ISOS-Ortsbild in der Nähe.</li>
                : schutz.ortsbilder.map(o => (
                  <li key={o.nummer}>ISOS Nr. {o.nummer} «{o.titel}»{o.kategorie ? `, ${o.kategorie}` : ''}{o.abstand != null ? `, Mittelpunkt ${o.abstand.toLocaleString('de-CH')} m entfernt` : ''}. Der Bund führt nur den Mittelpunkt: Gebiet und Erhaltungsziel der Parzelle stehen im Aufnahmeplan.
                    {o.url && <a className="flex min-h-[44px] w-fit items-center underline underline-offset-2" href={o.url} target={FENSTER.portal}>Aufnahme ansehen</a>}
                  </li>))}
            {schutz.denkmaeler == null ? <li>Die Denkmalschutzobjekte des Kantons liessen sich nicht laden.</li>
              : schutz.denkmaeler.length === 0 ? <li>Kein Denkmalschutzobjekt des Kantons auf der Parzelle oder in der Nähe.</li>
                : schutz.denkmaeler.map(d => (
                  <li key={`${d.strasse}${d.abstand}`} className="tabular-nums">
                    {d.strasse}{d.baujahr ? `, ${d.baujahr}` : ''} · {d.abstand === 0 ? 'auf der Parzelle' : `${d.abstand} m von der Grenze`}{d.schutz ? ` · Schutz «${d.schutz}»` : ''}{d.einstufung && d.einstufung !== '-' ? ` · ${d.einstufung}` : ''}
                  </li>))}
          </ul>
          <p className="text-xs text-muted-foreground">Quellen: Bundesinventar ISOS (api3.geo.admin.ch); Denkmalschutzobjekte des Kantons Zürich (ogd-0368).</p>
        </div>
      )}
      {offen.length > 0 && (
        <div className="space-y-1.5">
          <p className={ETIKETT}>Vor der Bewertung klären</p>
          <ul className="list-disc space-y-1 pl-5">{offen.map(s => <li key={s}>{s}</li>)}</ul>
        </div>
      )}
    </section>
  );
}
