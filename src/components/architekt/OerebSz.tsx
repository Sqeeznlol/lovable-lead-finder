import { useQuery } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import { FENSTER } from '@/lib/fenster';
import { fassungStimmt, oerebSzHolen, type OerebSz } from '@/lib/architekt/oereb-sz';

const ETIKETT = 'text-[11px] uppercase tracking-wide text-muted-foreground';
const de = (n: number, s = 0) => n.toLocaleString('de-CH', { maximumFractionDigits: s });
const datum = (t: string) => t.split('-').reverse().join('.');

/** Was der Auszug sagt, ohne Abruf: für die Seite und die Tests. */
export function OerebSzInhalt({ auszug, erlass }: { auszug: OerebSz; erlass: { titel: string; stand: string } | null }) {
  const stimmt = fassungStimmt(auszug, erlass);
  const regel = auszug.vorschriften.filter(v => v.art === 'Rechtsvorschrift');
  return (
    <div className="space-y-2 text-sm" data-teil="oereb-sz">
      <p className={ETIKETT}>ÖREB-Auszug des Kantons Schwyz · Stand {datum(auszug.stand)}</p>
      <ul className="divide-y rounded-[3px] border">
        {auszug.betroffen.map((t, i) => (
          <li key={`${t.legende}${i}`} className="flex flex-wrap items-baseline gap-x-4 px-3 py-2">
            <span className="min-w-0">{t.legende}<span className="text-muted-foreground"> · {t.thema}{t.rechtskraeftig ? '' : ` · ${t.status}`}</span></span>
            {t.m2 != null && <span className="ml-auto tabular-nums text-muted-foreground">{de(t.m2)} m²{t.prozent != null ? ` · ${de(t.prozent, 1)} %` : ''}</span>}
          </li>
        ))}
      </ul>
      {regel.length > 0 && (
        <p>Fassung des Zonenplans: {regel.map((v, i) => (
          <span key={v.titel}>{i ? '; ' : ''}{v.url ? <a className="underline underline-offset-2" href={v.url} target={FENSTER.extern}>{v.titel}<ExternalLink className="ml-1 inline h-3 w-3" aria-hidden /></a> : v.titel}{v.nummer ? ` (RRB ${v.nummer})` : ''}</span>
        ))}.{' '}
          {stimmt === true && <span>Das ist die eingelesene Fassung.</span>}
          {stimmt === false && <span className="text-destructive">Die eingelesene Bauordnung ({erlass!.stand}) ist nicht die, die der Auszug nennt: neu einlesen.</span>}
        </p>
      )}
      {/* Eingeklappt: elf nicht betroffene Themen sind Nachweis, nicht Befund (Lachen, 19. Dezember). Im Druck fehlen sie. */}
      {auszug.nichtBetroffen.length > 0 && (
        <details className="text-xs text-muted-foreground print:hidden">
          <summary className="min-h-[44px] cursor-pointer py-3">Nicht betroffen: {auszug.nichtBetroffen.length} Themen</summary>
          <p>{auszug.nichtBetroffen.join(', ')}.</p>
        </details>
      )}
      {auszug.ohneDaten.length > 0 && <p className="text-xs text-muted-foreground">Ohne Daten im Kataster: {auszug.ohneDaten.join(', ')}.</p>}
    </div>
  );
}

/** Holt den Auszug über /api/oereb-sz; antwortet der Kanton nicht, sagt die Tafel es in einem Satz. */
export function OerebSzTafel({ egrid, erlass }: { egrid: string | null; erlass: { titel: string; stand: string } | null }) {
  const q = useQuery({
    queryKey: ['oereb-sz', egrid],
    queryFn: ({ signal }) => oerebSzHolen(egrid!, signal),
    enabled: !!egrid, staleTime: 60 * 60 * 1000, retry: false,
  });
  if (!egrid) return null;
  if (q.isLoading) return <p className="text-sm text-muted-foreground">ÖREB-Auszug des Kantons Schwyz wird geholt …</p>;
  if (q.isError || !q.data) return <p className="text-sm text-muted-foreground">Der ÖREB-Kataster des Kantons Schwyz antwortet nicht: betroffene Themen und Fassung des Zonenplans sind nicht geprüft.</p>;
  return <OerebSzInhalt auszug={q.data} erlass={erlass} />;
}
