import { useId, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileText, Loader2 } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { KNOPF, KNOPF_HAUPT, Marke } from '@/components/rahmen';
import type { Lead } from '@/components/LeadDetail';
import { ablaufPersonenLaden } from '@/lib/calc-ablauf';
import { paketHolen, type LeadPaket } from '@/lib/lead-paket';
import { anMich, anrufFolge, eml, mailAuswahl, mailBetreff, mailText, pdfName, vorname } from '@/lib/lead-mail';

const MERKEN = 'lead-mail-an';
const gemerkt = () => { try { return localStorage.getItem(MERKEN) ?? ''; } catch { return ''; } };

function laden(name: string, daten: BlobPart, typ: string) {
  const url = URL.createObjectURL(new Blob([daten], { type: typ }));
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

interface Fertig { betreff: string; text: string; pdf: { name: string; daten: Uint8Array }; ohne: string[]; id: string }

/**
 * Das PDF für den Anruf (30. Dezember, Julian: «mache PDF für David ... alles, jede Info, dass er auch klicken kann»):
 * neue Leads sind angekreuzt, ein Tipp erstellt ein PDF mit allem und den Text fürs Mail, der zweite öffnet oder teilt es.
 * Zwei Schritte, weil Safari Laden und Teilen nur unmittelbar nach einem Tipp erlaubt, nicht nach einer Abfrage beim Bund.
 */
export function LeadMail({ leads }: { leads: Lead[] }) {
  const [auf, setAuf] = useState(false);
  const auswahl = useMemo(() => mailAuswahl(leads), [leads]);
  if (!auswahl.length) return null;
  return (
    <>
      <button type="button" className={KNOPF} data-pruefung="lead-mail" onClick={() => setAuf(true)}><FileText className="h-4 w-4" /> PDF für den Anruf</button>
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
  const [stand, setStand] = useState('');
  const [post, setPost] = useState<'' | 'laeuft' | 'gesendet'>('');
  const [fehler, setFehler] = useState<string | null>(null);
  const [fertig, setFertig] = useState<Fertig | null>(null);
  const [kopiert, setKopiert] = useState(false);
  const personen = useQuery({ queryKey: ['angebot-personen'], queryFn: ablaufPersonenLaden, staleTime: 10 * 60 * 1000, retry: 0 });
  const mitMail = (personen.data ?? []).filter(p => p.email?.trim());

  const waehlen = (k: string) => { setFertig(null); setGewaehlt(alt => { const n = new Set(alt); if (!n.delete(k)) n.add(k); return n; }); };
  const setzen = (v: string) => { setAn(v); setFertig(null); };

  const senden = async (f: Fertig) => {
    setPost('laeuft'); setFehler(null);
    try { await anMich(f); setPost('gesendet'); } catch (x) { setPost(''); setFehler(`Das Mail ging nicht hinaus: ${(x as Error).message}. Das PDF ist erstellt und lässt sich laden.`); }
  };

  const erstellen = async (mailen: boolean) => {
    setLaeuft(true); setFehler(null); setFertig(null); setKopiert(false); setPost('');
    let neu: Fertig | null = null;
    try {
      const { anrufPdf } = await import('@/lib/lead-vorbereitung-pdf');
      const pakete: LeadPaket[] = [];
      const folge = anrufFolge(auswahl.filter(x => gewaehlt.has(x.lead.id)).map(x => x.lead));
      // Einer nach dem anderen: der Bund nennt eine Obergrenze je Minute.
      for (const l of folge) { setStand(`${pakete.length + 1} von ${folge.length}`); pakete.push(await paketHolen(l)); }
      const pdf = { name: pdfName(pakete), daten: new Uint8Array((await anrufPdf(pakete, window.location.origin)).output('arraybuffer')) };
      try { if (an.trim()) localStorage.setItem(MERKEN, an.trim()); } catch { /* Ohne Speicher tippt man die Adresse nochmals. */ }
      neu = { id: pakete[0].lead.id, betreff: mailBetreff(pakete.length), text: mailText(pakete, vorname(an, mitMail), window.location.origin), pdf, ohne: pakete.filter(p => p.fehlt?.length).map(p => `${p.lead.name} (${p.fehlt!.join(', ')})`) };
      setFertig(neu);
    } catch (x) {
      setFehler(`Das PDF liess sich nicht erstellen: ${(x as Error).message}`);
    }
    setLaeuft(false);
    if (neu && mailen) await senden(neu);
  };

  const alsDateien = (f: Fertig) => [new File([f.pdf.daten as BlobPart], f.pdf.name, { type: 'application/pdf' })];
  // Auf dem Handy öffnet keine App eine .eml-Datei als Entwurf: dort geht es über «Teilen» in die Mail-App, mit demselben PDF.
  const teilen = !!fertig && typeof navigator.canShare === 'function' && window.matchMedia?.('(pointer: coarse)').matches === true && navigator.canShare({ files: alsDateien(fertig) });
  const oeffnen = async (f: Fertig) => {
    setFehler(null);
    if (!teilen) { laden(`${f.betreff}.eml`, eml(an, f.betreff, f.text, [f.pdf]), 'message/rfc822'); return; }
    try { await navigator.share({ files: alsDateien(f), title: f.betreff, text: f.text }); }
    catch (x) { if ((x as Error).name !== 'AbortError') setFehler('Teilen ging nicht. PDF laden und Text kopieren geht auch.'); }
  };
  const kopieren = async (f: Fertig) => {
    try { await navigator.clipboard.writeText(f.text); setKopiert(true); } catch { setFehler('Kopieren ging nicht. Den Text oben von Hand markieren.'); }
  };

  return (
    <div className="space-y-6">
      <SheetHeader className="space-y-2 text-left">
        <SheetTitle className="text-2xl">PDF für den Anruf</SheetTitle>
        <SheetDescription>Alle Angaben zu jedem Lead, mit Nummern, Karten und Kataster zum Antippen. «An mich» geht an dein eigenes Postfach, an andere sendest du selbst.</SheetDescription>
      </SheetHeader>

      <div className="space-y-2">
        <label htmlFor={`${id}-an`} className="text-sm font-medium">Empfänger für den Entwurf (freiwillig)</label>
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
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <p className="text-xs text-muted-foreground">Angekreuzt sind die Leads der letzten sieben Tage ohne Notiz.</p>
          {gewaehlt.size < auswahl.length && <button type="button" className="inline-flex min-h-11 items-center text-sm underline underline-offset-2" onClick={() => { setFertig(null); setGewaehlt(new Set(auswahl.map(x => x.lead.id))); }}>Alle offenen ankreuzen</button>}
        </div>
      </fieldset>

      {!fertig && (laeuft
        ? <p className="flex min-h-11 items-center gap-2 text-sm" role="status"><Loader2 className="h-4 w-4 animate-spin" /> Sammelt Lead {stand} …</p>
        : <div className="flex flex-wrap gap-2">
            {/* Senden geht an das eigene Postfach: von dort prüft und leitet ein Mensch weiter. */}
            <button type="button" className={KNOPF_HAUPT} disabled={!gewaehlt.size} onClick={() => void erstellen(true)}>PDF an mich mailen</button>
            <button type="button" className={KNOPF} disabled={!gewaehlt.size} onClick={() => void erstellen(false)}>Nur PDF erstellen</button>
          </div>)}

      {fertig && (
        <section className="space-y-3" data-pruefung="lead-mail-fertig" aria-live="polite">
          <p className="break-words text-sm font-medium">{fertig.pdf.name}</p>
          {post === 'laeuft' && <p className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" /> Mail geht hinaus …</p>}
          {post === 'gesendet' && <p className="text-sm">Gesendet an dein Postfach, mit dem PDF im Anhang.</p>}
          {fertig.ohne.length > 0 && <p className="text-sm">Nicht jede Quelle antwortete: {fertig.ohne.join('; ')}. Nochmals erstellen holt sie nach.</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={KNOPF_HAUPT} onClick={() => laden(fertig.pdf.name, fertig.pdf.daten as BlobPart, 'application/pdf')}>PDF laden</button>
            {post !== 'gesendet' && <button type="button" className={KNOPF} disabled={post === 'laeuft'} onClick={() => void senden(fertig)}>An mich mailen</button>}
            <button type="button" className={KNOPF} onClick={() => void oeffnen(fertig)}>{teilen ? 'An die Mail-App geben' : 'Mail als Entwurf öffnen'}</button>
            <button type="button" className={KNOPF} onClick={() => void kopieren(fertig)}>{kopiert ? 'Text kopiert' : 'Text kopieren'}</button>
          </div>
          <p className="pt-2 text-sm font-medium">Text fürs Mail</p>
          <pre className="max-h-80 overflow-y-auto whitespace-pre-wrap break-words rounded border bg-card p-3 font-sans text-sm">{fertig.text}</pre>
          {!teilen && <p className="text-xs text-muted-foreground">«Mail als Entwurf öffnen» lädt eine Datei mit Text und PDF: anklicken, dann öffnet sie im Mailprogramm.</p>}
        </section>
      )}
      {fehler && <p className="text-sm text-destructive" role="alert">{fehler}</p>}
    </div>
  );
}
