import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { belege, nichtMehrOeffentlich, type Gesuch } from '@/lib/baugesuch-belege';
import { FENSTER } from '@/lib/fenster';

// Die erzeugten Typen kennen die Funktion noch nicht.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => supabase as any;
const datum = (s: string) => new Date(s.slice(0, 10) + 'T00:00:00').toLocaleDateString('de-CH', { day: '2-digit', month: '2-digit', year: 'numeric' });

export type GesuchUmkreis = Pick<Gesuch, 'id' | 'publiziert_am' | 'gemeinde' | 'adresse' | 'parzelle_nr' | 'beschreibung' | 'quelle'
  | 'publikation_nr' | 'publikation_id' | 'einsprache_bis' | 'publiziert_bis' | 'quelle_url'> & { meter: number | null };

/**
 * Die Gesuche hinter dem Satz «3 Baugesuche im Umkreis von 300 m» (15. Dezember, Julian zu Parzelle 8087: «perfekt
 * wäre, wenn da noch die Dokumente direkt da wären, also die 3 Baugesuche und um was es geht»). Dieselbe Auswahl
 * wie die Zählung (baugesuche_umkreis_liste), darum dieselbe Zahl.
 */
export function useGesucheUmkreis(punkt: [number, number] | null | undefined, kanton: string | null | undefined, meter = 300) {
  return useQuery({
    queryKey: ['baugesuche', 'umkreis', punkt?.[0], punkt?.[1], kanton ?? null, meter],
    queryFn: async () => {
      const r = await db().rpc('baugesuche_umkreis_liste', { p_e: punkt![0], p_n: punkt![1], p_kanton: kanton, p_meter: meter });
      if (r.error) throw r.error;
      return (r.data ?? []) as GesuchUmkreis[];
    },
    // Der Kanton wählt nichts aus (die Liste nimmt jedes Gesuch im Umkreis); eine Parzelle ohne Adresse kennt ihn nicht.
    enabled: !!punkt, staleTime: 10 * 60 * 1000, retry: 0,
  });
}

/** Was die Funktion /api/amtsblatt aus der Publikation liest (api/_lib/ausschreibung.js). */
export interface Ausschreibung {
  nummer: string | null; datum: string | null; titel: string | null; projekt: string | null; ort: string | null;
  kataster: string | null; zone: string | null; verfasser: string[]; auflage: string | null; ausnahmen: string | null;
  frist: string | null; stelle: string | null;
}

/** Wo das Gesuch im Amtsblatt liegt: Zürcher Gesuche im Amtsblatt des Kantons, die übrigen dort, wohin ihre Quelle zeigt. */
export function amtsblattQuelle(g: Pick<Gesuch, 'publikation_id' | 'quelle' | 'quelle_url' | 'publiziert_bis'>): string | null {
  if (!g.publikation_id || nichtMehrOeffentlich(g)) return null;
  let host = 'amtsblatt.zh.ch';
  if (g.quelle === 'amtsblatt') {
    try { host = new URL(g.quelle_url ?? '').hostname; } catch { return null; }
  }
  return `/api/amtsblatt?id=${encodeURIComponent(g.publikation_id)}&host=${encodeURIComponent(host)}`;
}

/**
 * Der Wortlaut der Ausschreibung und das PDF, in der Seite (15. Dezember, Julian: «füg die direkt ein»). Über die
 * eigene Funktion, weil das Amtsblatt keinen Abruf aus dem Browser und kein Einbetten seines PDF erlaubt.
 */
function AusschreibungDirekt({ quelle }: { quelle: string }) {
  const [pdf, setPdf] = useState(false);
  const a = useQuery({
    queryKey: ['ausschreibung', quelle],
    queryFn: async () => {
      const r = await fetch(quelle);
      if (!r.ok) return null;
      return (await r.json()) as Ausschreibung;
    },
    staleTime: 24 * 60 * 60 * 1000, retry: 0,
  });
  const x = a.data;
  const zeilen: [string, string | null][] = x ? [
    ['Bauvorhaben', x.projekt], ['Ort', x.ort],
    ['Kataster und Zone', [x.kataster && `Kataster ${x.kataster}`, x.zone && `Zone ${x.zone}`].filter(Boolean).join(', ') || null],
    ['Projektverfasser', x.verfasser.join(', ') || null], ['Ausnahmen', x.ausnahmen], ['Pläne liegen auf', x.auflage],
    ['Einsprache bis', x.frist && datum(x.frist)], ['Publiziert von', x.stelle],
  ] : [];
  return (
    <div className="space-y-2">
      {x && (
        <dl className="grid grid-cols-1 gap-x-4 gap-y-1 rounded-[3px] bg-muted/40 p-3 text-sm sm:grid-cols-[10rem_1fr]">
          {zeilen.filter(([, w]) => w).map(([t, w]) => (
            <div key={t} className="contents">
              <dt className="text-muted-foreground">{t}</dt>
              <dd className="whitespace-pre-line">{w}</dd>
            </div>
          ))}
        </dl>
      )}
      <button type="button" className="inline-flex h-11 items-center text-sm text-accent print:hidden" onClick={() => setPdf(v => !v)}>
        {pdf ? 'PDF ausblenden' : 'PDF der Ausschreibung hier zeigen'}
      </button>
      {pdf && <iframe title="Ausschreibung im Amtsblatt" src={`${quelle}&art=pdf`} className="h-[70vh] w-full rounded-[3px] border bg-white" />}
    </div>
  );
}

/** Ein Gesuch: wann, wo, wie weit, worum es geht, und die Publikation zum Öffnen. */
export function GesuchZeile({ g }: { g: GesuchUmkreis }) {
  const vorbei = nichtMehrOeffentlich(g);
  const b = belege(g);
  return (
    <li className="space-y-1.5 px-4 py-3">
      <p className="text-sm text-muted-foreground">
        {datum(g.publiziert_am)}{g.meter != null ? ` · ${g.meter < 10 ? 'auf dem Grundstück' : `${g.meter.toLocaleString('de-CH')} m entfernt`}` : ''}
        {g.einsprache_bis && !vorbei ? ` · Einsprache bis ${datum(g.einsprache_bis)}` : ''}
      </p>
      <p className="font-medium">{[g.adresse || (g.parzelle_nr ? `Parzelle ${g.parzelle_nr}` : null), g.gemeinde].filter(Boolean).join(', ') || 'Ohne Adresse'}</p>
      {g.beschreibung && <p className="text-sm">{g.beschreibung}</p>}
      {amtsblattQuelle(g) && <AusschreibungDirekt quelle={amtsblattQuelle(g)!} />}
      {vorbei && g.publikation_id && <p className="text-sm text-muted-foreground">Im Amtsblatt bis {datum(vorbei)} öffentlich; die Akten liegen bei der Gemeinde.</p>}
      {b.length > 0 && (
        <div className="flex flex-wrap gap-x-4 print:hidden">
          {b.map(x => (
            <a key={x.url} href={x.url} target={FENSTER.portal} className="inline-flex h-11 items-center gap-1 text-sm text-accent">
              <ExternalLink className="h-3.5 w-3.5" /> {x.titel}
            </a>
          ))}
        </div>
      )}
    </li>
  );
}

export function BaugesucheUmkreis({ punkt, kanton, meter = 300 }: { punkt: [number, number] | null | undefined; kanton: string | null | undefined; meter?: number }) {
  const { data } = useGesucheUmkreis(punkt, kanton, meter);
  if (!data?.length) return null;
  return (
    <section id="baugesuche-umkreis" className="scroll-mt-24 space-y-2">
      <p className="text-sm font-medium">
        {data.length === 1 ? 'Das Baugesuch' : `Die ${data.length} Baugesuche`} im Umkreis von {meter.toLocaleString('de-CH')} m, zwölf Monate
      </p>
      <ul className="divide-y rounded-[3px] border bg-card">{data.map(g => <GesuchZeile key={g.id} g={g} />)}</ul>
    </section>
  );
}
