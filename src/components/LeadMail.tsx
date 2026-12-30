import { useId, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2, Mail } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { KNOPF, KNOPF_HAUPT, Marke } from '@/components/rahmen';
import type { Lead } from '@/components/LeadDetail';
import { ablaufPersonenLaden } from '@/lib/calc-ablauf';
import { registerZurParzelle, vorbereitung } from '@/lib/lead-vorbereitung';
import { leadOrtHolen, mitOrt, type LeadOrt } from '@/lib/lead-ort';
import { anrufFolge, dateiName, eml, mailAuswahl, mailBetreff, mailText, vorname, type AnrufPaket } from '@/lib/lead-mail';

const MERKEN = 'lead-mail-an';
const gemerkt = () => { try { return localStorage.getItem(MERKEN) ?? ''; } catch { return ''; } };

function laden(name: string, daten: BlobPart, typ: string) {
  const url = URL.createObjectURL(new Blob([daten], { type: typ }));
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

interface Fertig { betreff: string; text: string; dateien: { name: string; daten: Uint8Array }[]; ohne: string[] }

/**
 * Das Mail für den Anruf (30. Dezember, Julian: «Bereite ein Mail für David vor mit allen PDFs und allen Vorbereitungen»):
 * neue Leads sind angekreuzt, ein Tipp erstellt Text und je Lead das PDF, der zweite öffnet den Entwurf im Mailprogramm.
 * Zwei Schritte, weil Safari das Teilen nur unmittelbar nach einem Tipp erlaubt, nicht nach einer Abfrage beim Bund.
 */
export function LeadMail({ leads }: { leads: Lead[] }) {
  const [auf, setAuf] = useState(false);
  const auswahl = useMemo(() => mailAuswahl(leads), [leads]);
  if (!auswahl.length) return null;
  return (
    <>
      <button type="button" className={KNOPF} data-pruefung="lead-mail" onClick={() => setAuf(true)}><Mail className="h-4 w-4" /> Mail für den Anruf</button>
      <Sheet open={auf} onOpenChange={setAuf}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-[560px]">
          {auf && <Inhalt auswahl={auswahl} />}
        </SheetContent>
      </Sheet>
    </>
  );
}

function Inhalt({ auswahl }: { auswahl: { lead: Lead; neu: boolean }[] }) {
  const id = useId();
  const [gewaehlt, setGewaehlt] = useState<Set<string>>(() => new Set(auswahl.filter(x => x.neu).map(x => x.lead.id)));
  const [an, setAn] = useState(gemerkt);
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [fertig, setFertig] = useState<Fertig | null>(null);
  const [kopiert, setKopiert] = useState(false);
  const personen = useQuery({ queryKey: ['angebot-personen'], queryFn: ablaufPersonenLaden, staleTime: 10 * 60 * 1000, retry: 0 });
  const mitMail = (personen.data ?? []).filter(p => p.email?.trim());

  const waehlen = (k: string) => { setFertig(null); setGewaehlt(alt => { const n = new Set(alt); if (!n.delete(k)) n.add(k); return n; }); };
  const setzen = (v: string) => { setAn(v); setFertig(null); };

  const erstellen = async () => {
    setLaeuft(true); setFehler(null); setFertig(null); setKopiert(false);
    try {
      const { vorbereitungPdf } = await import('@/lib/lead-vorbereitung-pdf');
      const pakete: AnrufPaket[] = [];
      const ohne: string[] = [];
      // Einer nach dem anderen: der Bund nennt eine Obergrenze je Minute.
      for (const roh of anrufFolge(auswahl.filter(x => gewaehlt.has(x.lead.id)).map(x => x.lead))) {
        let ort: LeadOrt | null = null;
        try { ort = await leadOrtHolen(roh); } catch { ohne.push(roh.name); }
        const lead = mitOrt(roh, ort);
        pakete.push({ lead, ort, v: vorbereitung(lead, await registerZurParzelle(lead.egrid), new Date(), ort) });
      }
      const dateien = pakete.map((p, i) => ({ name: dateiName(p.lead, i + 1), daten: new Uint8Array(vorbereitungPdf(p.v).output('arraybuffer')) }));
      try { if (an.trim()) localStorage.setItem(MERKEN, an.trim()); } catch { /* Ohne Speicher tippt man die Adresse nochmals. */ }
      setFertig({ betreff: mailBetreff(pakete.length), text: mailText(pakete, vorname(an, mitMail), window.location.origin), dateien, ohne });
    } catch (x) {
      setFehler(`Das Mail liess sich nicht erstellen: ${(x as Error).message}`);
    }
    setLaeuft(false);
  };

  const alsDateien = (f: Fertig) => f.dateien.map(d => new File([d.daten as BlobPart], d.name, { type: 'application/pdf' }));
  // Auf dem Handy öffnet keine App eine .eml-Datei als Entwurf: dort geht es über «Teilen» in die Mail-App, mit denselben PDFs.
  const teilen = !!fertig && typeof navigator.canShare === 'function' && window.matchMedia?.('(pointer: coarse)').matches === true && navigator.canShare({ files: alsDateien(fertig) });
  const oeffnen = async (f: Fertig) => {
    setFehler(null);
    if (!teilen) { laden(`${f.betreff}.eml`, eml(an, f.betreff, f.text, f.dateien), 'message/rfc822'); return; }
    try { await navigator.share({ files: alsDateien(f), title: f.betreff, text: f.text }); }
    catch (x) { if ((x as Error).name !== 'AbortError') setFehler('Teilen ging nicht. Text kopieren und PDFs laden geht auch.'); }
  };
  const kopieren = async (f: Fertig) => {
    try { await navigator.clipboard.writeText(f.text); setKopiert(true); } catch { setFehler('Kopieren ging nicht. Den Text oben von Hand markieren.'); }
  };

  return (
    <div className="space-y-6">
      <SheetHeader className="space-y-2 text-left">
        <SheetTitle className="text-2xl">Mail für den Anruf</SheetTitle>
        <SheetDescription>Text und je Lead die Vorbereitung als PDF. Verschickt wird erst, wenn du im Mailprogramm auf «Senden» drückst.</SheetDescription>
      </SheetHeader>

      <div className="space-y-2">
        <label htmlFor={`${id}-an`} className="text-sm font-medium">An</label>
        <input id={`${id}-an`} type="email" inputMode="email" autoComplete="email" value={an} onChange={e => setzen(e.target.value)} placeholder="E-Mail der Person, die anruft"
               className="h-11 w-full rounded-[3px] border border-input bg-card px-3.5 text-base focus:border-foreground focus:outline-none" />
        {mitMail.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {mitMail.map(p => <button key={p.id} type="button" className={KNOPF} aria-pressed={p.email === an} onClick={() => setzen(p.email!)}>{p.name}</button>)}
          </div>
        )}
      </div>

      <fieldset className="space-y-1">
        <legend className="mb-1 text-sm font-medium">Leads ({gewaehlt.size} von {auswahl.length} offenen)</legend>
        <ul className="divide-y rounded border bg-card">
          {auswahl.map(({ lead: l }) => (
            <li key={l.id}>
              <label className="flex min-h-11 cursor-pointer items-start gap-3 px-3 py-2.5">
                <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-current" checked={gewaehlt.has(l.id)} onChange={() => waehlen(l.id)} />
                <span className="min-w-0 flex-1 text-sm">
                  <span className="flex flex-wrap items-center gap-x-2 font-medium"><span className="break-words">{l.name}</span>{l.angaben?.prioritaet === 'heiss' && <Marke art="heiss">heiss</Marke>}</span>
                  <span className="block break-words text-muted-foreground">{new Date(l.erstellt_am).toLocaleDateString('de-CH')} · {l.adresse ?? 'ohne Adresse'}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">Angekreuzt sind die Leads der letzten sieben Tage ohne Notiz.</p>
      </fieldset>

      {!fertig && <button type="button" className={KNOPF_HAUPT} disabled={laeuft || !gewaehlt.size} onClick={() => void erstellen()}>
        {laeuft ? <><Loader2 className="h-4 w-4 animate-spin" /> Erstellt …</> : `Mail und ${gewaehlt.size} ${gewaehlt.size === 1 ? 'PDF' : 'PDFs'} erstellen`}
      </button>}

      {fertig && (
        <section className="space-y-3" data-pruefung="lead-mail-fertig" aria-live="polite">
          <p className="text-sm font-medium">{fertig.betreff}</p>
          <pre className="max-h-80 overflow-y-auto whitespace-pre-wrap break-words rounded border bg-card p-3 font-sans text-sm">{fertig.text}</pre>
          <ul className="text-sm text-muted-foreground">{fertig.dateien.map(d => <li key={d.name} className="break-words">{d.name}</li>)}</ul>
          {fertig.ohne.length > 0 && <p className="text-sm">Der Bund antwortete nicht für {fertig.ohne.join(', ')}: dort fehlt im PDF der Link zum Kataster.</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={KNOPF_HAUPT} onClick={() => void oeffnen(fertig)}>{teilen ? 'An die Mail-App geben' : 'Mail als Entwurf öffnen'}</button>
            <button type="button" className={KNOPF} onClick={() => void kopieren(fertig)}>{kopiert ? 'Text kopiert' : 'Text kopieren'}</button>
            <button type="button" className={KNOPF} onClick={() => fertig.dateien.forEach(d => laden(d.name, d.daten as BlobPart, 'application/pdf'))}>PDFs laden</button>
          </div>
          {!teilen && <p className="text-xs text-muted-foreground">Es lädt eine Datei mit Text und PDFs: anklicken, dann öffnet sie im Mailprogramm. Geht das nicht, Text kopieren und die PDFs anhängen.</p>}
        </section>
      )}
      {fehler && <p className="text-sm text-destructive" role="alert">{fehler}</p>}
    </div>
  );
}
