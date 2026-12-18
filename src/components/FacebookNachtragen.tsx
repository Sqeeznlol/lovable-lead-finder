import { useRef, useState } from 'react';
import { Loader2, Upload } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { anfrageAusMeta, dateiText, istProbe, leadsAusCsv } from '../../api/_lib/meta-lead.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
const KNOPF = 'inline-flex min-h-11 items-center gap-2 rounded-[3px] border bg-card px-4 text-sm font-medium hover:bg-secondary';

/**
 * Leads aus dem Sofortformular von Facebook nachtragen (18. Dezember, Julian: «wieso sind diese Leads nicht in Aurora?
 * sofort prüfen ... und nachtragen»). Im Leads-Center von Meta «Herunterladen» (CSV), hier hochladen. Gelesen wird im
 * Browser; eingetragen wird jeder Lead einmal (Kennung von Meta, Index anfrage_meta_lead_einmal), Probeleads nicht.
 */
export function FacebookNachtragen({ onFertig }: { onFertig: () => void }) {
  const eingabe = useRef<HTMLInputElement>(null);
  const [laeuft, setLaeuft] = useState(false);
  const [bericht, setBericht] = useState<string | null>(null);

  const lesen = async (datei: File) => {
    setLaeuft(true); setBericht(null);
    try {
      const leads = leadsAusCsv(dateiText(new Uint8Array(await datei.arrayBuffer())));
      let neu = 0, da = 0, ohne = 0, probe = 0, fehler = 0;
      for (const lead of leads) {
        const zeile = anfrageAusMeta(lead);
        if (!zeile) { ohne++; continue; }
        if (zeile.angaben.quelle === 'test' || istProbe([zeile.name])) { probe++; continue; }
        const { error } = await db.from('anfrage').insert(zeile);
        if (!error) neu++;
        else if (error.code === '23505') da++;
        else fehler++;
      }
      setBericht(leads.length
        ? [`${neu} ${neu === 1 ? 'Lead' : 'Leads'} nachgetragen`, da && `${da} schon da`, probe && `${probe} Probelead${probe === 1 ? '' : 's'} von Meta übersprungen`,
          ohne && `${ohne} ohne E-Mail und Telefon`, fehler && `${fehler} nicht gespeichert`].filter(Boolean).join(', ') + '.'
        : 'In dieser Datei steht kein Lead. Im Leads-Center von Meta «Herunterladen» wählen, die CSV-Datei hier hochladen.');
      if (neu) onFertig();
    } catch (x) {
      setBericht(`Die Datei liess sich nicht lesen: ${(x as Error).message}`);
    } finally {
      setLaeuft(false);
      if (eingabe.current) eingabe.current.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <input ref={eingabe} type="file" accept=".csv,.tsv,text/csv,text/tab-separated-values" className="hidden" aria-label="CSV aus dem Leads-Center von Meta"
        onChange={e => { const f = e.target.files?.[0]; if (f) void lesen(f); }} />
      <button type="button" className={KNOPF} disabled={laeuft} onClick={() => eingabe.current?.click()}>
        {laeuft ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Facebook-Leads nachtragen (CSV aus dem Leads-Center)
      </button>
      {bericht && <p className="text-sm">{bericht}</p>}
    </div>
  );
}
