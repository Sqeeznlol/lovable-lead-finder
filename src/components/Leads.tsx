import { Fragment, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FacebookNachtragen } from '@/components/FacebookNachtragen';
import { supabase } from '@/integrations/supabase/client';
import { Abschnitt, KNOPF, KNOPF_HAUPT, Leer, LISTE, Marke, Reiter, Seite } from '@/components/rahmen';
import { useNavigate } from 'react-router-dom';
import { Calculator, Phone } from 'lucide-react';
import { BILD } from '@/lib/luftbild';
import { LeadDetail, type Lead } from '@/components/LeadDetail';
import { LeadMail } from '@/components/LeadMail';
import { WerbungTafel } from '@/components/WerbungTafel';
import { naechsterSchritt } from '@/lib/nachfass';
import { useUrlWert } from '@/hooks/use-url-wert';
import { bodenText, bodenWert, gesamt, istTest, leerGrund, nachWert, wohnungText, prozent, quellen, SCHRITT_TEXT, SCHRITTE, trichterJeSeite, type TrichterZeile } from '@/lib/lead-auswertung';

/**
 * Alle Leads der Check-Seiten in einer Liste, dazu die Zahlen je Webseite
 * (Julian, 8. November: "20 verschiedene Webseiten ... welche dann in
 * eine Liste schreiben mit den Leads", "Analyse mit den ganzen Stats",
 * und: "es soll da sein", auf wohntraums.life). Die Check-Seiten selbst
 * laufen in der Akquise (Zweig akquise); hier wird nur gelesen. Alle Marken schreiben in dieselbe Tabelle anfrage; die
 * Schritte der Besucher stehen in check_ereignis.
 */
type Zeitraum = '7' | '30' | '90';
export type LeadFilter = 'offen' | 'erledigt' | 'alle';
const LEAD_FILTER: { wert: LeadFilter; titel: string }[] = [{ wert: 'offen', titel: 'Offen' }, { wert: 'erledigt', titel: 'Erledigt' }, { wert: 'alle', titel: 'Alle' }];
/** Das Cockpit führt mit ?filter=offen hierher; ohne Angabe gelten die offenen. */
export const filterAus = (v: string | null): LeadFilter => v === 'alle' || v === 'erledigt' ? v : 'offen';

/**
 * Höchstens ein Zustand je Zeile (roter Faden): erledigt vor heiss vor
 * Kaufangebot vor warm. Webseite, Quelle und Einstieg stehen in der
 * Lead-Ansicht unter «Herkunft».
 */
export function leadZustand(l: Pick<Lead, 'bearbeitet' | 'angaben'>): { art: 'gruen' | 'heiss' | 'violett'; text: string } | null {
  const a = l.angaben ?? {};
  if (l.bearbeitet) return { art: 'gruen', text: 'erledigt' };
  if (a.prioritaet === 'heiss') return { art: 'heiss', text: 'heiss' };
  if (a.kaufangebot === true) return { art: 'violett', text: 'Kaufangebot' };
  if (a.prioritaet === 'warm') return { art: 'violett', text: 'warm' };
  return null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
// Die Marken stehen in der Akquise; hier genügt ihre Kennung.
const MARKEN_NAME = (id: string) => id;

export function Leads() {
  const navigate = useNavigate();
  const [tage, setTage] = useState<Zeitraum>('30');
  // Das Cockpit führt mit ?filter=offen hierher; ?filter=alle zeigt auch Erledigte.
  const [filter, setFilter] = useState<LeadFilter>(() => filterAus(new URLSearchParams(window.location.search).get('filter')));
  // Nach Wert: die grössten Böden zuerst (Boden-Richtwert der Check-Seiten).
  const [nachWertSortiert, setNachWertSortiert] = useState(false);
  const [mitTest, setMitTest] = useState(false);
  // Der offene Lead steht in der Adresse: so führt die Objektansicht
  // direkt zu ihm, und "Zurück" schliesst ihn wieder.
  const [offenId, setOffenId] = useUrlWert('lead');
  // Eine Webseite in der Tabelle aufklappen: darunter ihre Leads.
  const [seiteAuf, setSeiteAuf] = useState<string | null>(null);
  const qc = useQueryClient();
  const von = useMemo(() => new Date(Date.now() - Number(tage) * 864e5).toISOString(), [tage]);

  const leads = useQuery({
    queryKey: ['check-leads', tage],
    queryFn: async (): Promise<Lead[]> => {
      const { data, error } = await db.from('anfrage')
        .select('id, art, name, email, telefon, adresse, egrid, angaben, nachricht, erstellt_am, bearbeitet, bemerkung, nachfass_stufe, nachfass_am')
        .gte('erstellt_am', von).order('erstellt_am', { ascending: false }).limit(500);
      if (error) throw error;
      return data ?? [];
    },
  });
  const trichter = useQuery({
    queryKey: ['check-trichter', tage],
    queryFn: async (): Promise<TrichterZeile[] | null> => {
      const { data, error } = await db.rpc('check_trichter', { von });
      // Ohne Migration gibt es die Funktion noch nicht: dann ohne Zahlen.
      if (error) return null;
      return data ?? [];
    },
  });

  const zeilen = useMemo(() => trichter.data ?? [], [trichter.data]);
  const t = useMemo(() => trichterJeSeite(zeilen), [zeilen]);
  const summe = gesamt(t);
  const q = quellen(zeilen);
  const tests = (leads.data ?? []).filter(istTest).length;
  const alle = (leads.data ?? []).filter(l => mitTest || !istTest(l));
  // Ältere oder erledigte Leads stehen nicht in der Liste; per Link
  // geöffnet, werden sie einzeln geholt.
  const einzeln = useQuery({
    queryKey: ['check-lead', offenId],
    enabled: !!offenId && !!leads.data && !leads.data.some(l => l.id === offenId),
    queryFn: async (): Promise<Lead | null> => {
      const { data } = await db.from('anfrage')
        .select('id, art, name, email, telefon, adresse, egrid, angaben, nachricht, erstellt_am, bearbeitet, bemerkung, nachfass_stufe, nachfass_am')
        .eq('id', offenId).maybeSingle();
      return data ?? null;
    },
  });
  const offen = (leads.data ?? []).find(l => l.id === offenId) ?? einzeln.data ?? null;
  const gefiltert = alle.filter(l => filter === 'alle' || (filter === 'offen') !== l.bearbeitet);
  const liste = nachWertSortiert ? nachWert(gefiltert) : gefiltert;
  const offeneLeads = alle.filter(l => !l.bearbeitet).length;
  const mitWert = alle.filter(l => bodenWert(l.angaben)).length;
  const faellig = alle.filter(l => naechsterSchritt(l)?.jetzt).length;
  const heiss = alle.filter(l => l.angaben?.prioritaet === 'heiss' && !l.bearbeitet).length;
  const leadsVon = (domain: string) => alle.filter(l => String(l.angaben?.domain ?? '').replace(/^www\./, '') === domain);
  // Die Leads einer Webseite, aufgeklappt unter ihrer Zeile: am Computer in
  // der Tabelle, auf dem Handy in der Liste.
  // Zählt die Webseite einen Lead, die Liste aber keinen (24. November, Julian:
  // «welcher Lead»), sagt die leere Zeile warum: als Test ausgeblendet oder gelöscht.
  const testsVon = (domain: string) => (leads.data ?? []).filter(l => istTest(l) && String(l.angaben?.domain ?? '').replace(/^www\./, '') === domain).length;
  const ihreLeads = (domain: string, ihre: Lead[], gezaehlt = 0) => !ihre.length
    ? <p className="p-4 text-sm text-muted-foreground">{leerGrund(domain, gezaehlt, mitTest ? 0 : testsVon(domain))}</p>
    : (
      <ul className="divide-y">
        {ihre.map(l => (
          <li key={l.id}>
            <button type="button" data-pruefung="lead-oeffnen" onClick={() => setOffenId(l.id)}
                    className="flex min-h-11 w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-card">
              <span className="font-medium">{l.name}</span>
              {l.angaben?.prioritaet === 'heiss' && <Marke art="heiss">heiss</Marke>}
              <span className="text-muted-foreground">{l.adresse ?? '–'}</span>
              <span className="text-muted-foreground">{l.telefon}</span>
              <span className="ml-auto text-xs text-muted-foreground">{new Date(l.erstellt_am).toLocaleDateString('de-CH')}{l.bearbeitet ? ' · erledigt' : ''}</span>
            </button>
          </li>
        ))}
      </ul>
    );

  const erledigt = async (l: Lead) => {
    await db.from('anfrage').update({ bearbeitet: !l.bearbeitet }).eq('id', l.id);
    void qc.invalidateQueries({ queryKey: ['check-leads'] });
  };
  const nachfass = async (l: Lead) => {
    await db.from('anfrage').update({ nachfass_stufe: Math.min(3, Number(l.nachfass_stufe ?? 0) + 1), nachfass_am: new Date().toISOString() }).eq('id', l.id);
    await qc.invalidateQueries({ queryKey: ['check-leads'] });
  };
  const notiz = async (l: Lead, text: string) => {
    await db.from('anfrage').update({ bemerkung: text.trim() || null }).eq('id', l.id);
    await qc.invalidateQueries({ queryKey: ['check-leads'] });
  };

  return (
    <Seite bild={BILD.leads} ueber="Check-Seiten" titel={offeneLeads ? `${offeneLeads} ${offeneLeads === 1 ? 'Lead wartet' : 'Leads warten'} auf einen Anruf` : 'Alle Leads sind bearbeitet'}
      unter={<>
        {/* Die Zeitwahl gehört sichtbar unter den Titel: "aktionen" erscheint
            am Computer nur mit einer Seitentafel, die diese Seite nicht hat. */}
        <span className="mt-4 block"><Reiter<Zeitraum> wahl={tage} setWahl={setTage} optionen={[{ wert: '7' as Zeitraum, titel: '7 Tage' }, { wert: '30' as Zeitraum, titel: '30 Tage' }, { wert: '90' as Zeitraum, titel: '90 Tage' }]} /></span>
      </>}
      kennzahlen={[
        // Höchstens drei Kennzahlen (roter Faden, Paket 4); Besucher und
        // Abschluss stehen einmal, in der Zeile der eingeklappten «Auswertung».
        { titel: 'Fällig', wert: String(faellig) },
        { titel: 'Heiss offen', wert: String(heiss) },
        { titel: `Leads ${tage} Tage`, wert: String(alle.length) },
      ]}
    >
      <Abschnitt titel="Leads"
        rechts={<div className="flex flex-wrap gap-2">
          <LeadMail leads={alle} />
          {mitWert > 0 && <button type="button" className={KNOPF} onClick={() => setNachWertSortiert(!nachWertSortiert)}>{nachWertSortiert ? 'Neueste zuerst' : 'Grösste zuerst'}</button>}
          {tests > 0 && <button type="button" className={KNOPF} onClick={() => setMitTest(!mitTest)}>{mitTest ? 'Testdaten ausblenden' : `Testdaten zeigen (${tests})`}</button>}
          {/* Facebook-Leads kommen von selbst über api/meta-leads.js; ältere und verpasste trägt man aus der Datei des
              Leads-Centers nach (18. Dezember). Selten gebraucht: darum unter «Mehr» (roter Faden, Paket 4). */}
          <details className="group" data-pruefung="leads-mehr">
            <summary className={`${KNOPF} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>Mehr <span aria-hidden className="transition-transform group-open:rotate-90">›</span></summary>
            <div className="mt-2"><FacebookNachtragen onFertig={() => void qc.invalidateQueries({ queryKey: ['check-leads'] })} /></div>
          </details>
        </div>}>
        <Reiter<LeadFilter> wahl={filter} setWahl={setFilter} optionen={LEAD_FILTER} />
        {leads.isLoading ? <Leer titel="Lädt …" />
          : leads.error ? <Leer titel="Leads konnten nicht geladen werden." />
          : !liste.length ? (alle.length
            ? <Leer titel={filter === 'erledigt' ? 'Kein erledigter Lead in diesem Zeitraum.' : 'Alle Leads in diesem Zeitraum sind erledigt.'}
                    aktion={{ text: 'Alle zeigen', onClick: () => setFilter('alle') }} />
            : <Leer titel="Noch keine Leads in diesem Zeitraum." aktion={tage !== '90' ? { text: 'Letzte 90 Tage zeigen', onClick: () => setTage('90') } : undefined}>
                Leads kommen von den Check-Seiten und aus der Werbung (Tafel «Google Ads» unter «Auswertung»).
              </Leer>)
          : (
            <ul className={LISTE} data-pruefung="lead-liste">
              {liste.map(l => {
                const a = l.angaben ?? {};
                const z = leadZustand(l);
                const s = naechsterSchritt(l);
                return (
                  // Drei Teile (roter Faden): wer mit höchstens einem Zustand, welches Objekt, was als Nächstes.
                  <li key={l.id} className={`grid cursor-pointer gap-2 p-4 transition-colors hover:bg-secondary/60 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] sm:items-center sm:gap-4 ${l.bearbeitet ? 'opacity-55' : ''}`}
                      onClick={e => { if (!(e.target as HTMLElement).closest('a, button')) setOffenId(l.id); }}>
                    <div className="flex min-w-0 flex-wrap items-center gap-x-2">
                      {/* 44 px hoch: seit echte Leads in der Liste stehen, mass «Reiter prüfen» hier auf dem iPhone zu kleine Tippflächen (2. Dezember). */}
                      <button type="button" data-pruefung="lead-oeffnen" className="inline-flex min-h-11 min-w-0 items-center break-words text-left font-medium underline-offset-4 hover:underline" onClick={() => setOffenId(l.id)}>{l.name}</button>
                      {z && <Marke art={z.art}>{z.text}</Marke>}
                      <span className="w-full text-xs text-muted-foreground">{new Date(l.erstellt_am).toLocaleString('de-CH', { dateStyle: 'short', timeStyle: 'short' })}</span>
                    </div>
                    <div className="min-w-0 break-words text-sm">{l.adresse ?? '–'}{a.flaeche ? ` · ${a.flaeche} m²` : ''}{a.zone ? ` · ${a.zone}` : ''}{wohnungText(a.wohnung) ? ` · Wohnung ${wohnungText(a.wohnung)}` : ''}{bodenText(a) ? <span className="font-medium"> · {bodenText(a)}</span> : null}</div>
                    <div className="flex min-w-0 flex-wrap items-center gap-2 sm:justify-end">
                      {s && <span className={`w-full text-sm sm:text-right ${s.jetzt ? 'font-medium' : 'text-muted-foreground'}`}>{s.kurz}: {s.titel}{s.jetzt ? ' – fällig' : ` ab ${s.faellig.toLocaleDateString('de-CH')}`}</span>}
                      {/* Auf dem Handy nur «Anrufen»; Kalkulieren und Erledigt stehen dort in der Lead-Ansicht. */}
                      {l.telefon
                        ? <a className={KNOPF} href={`tel:${l.telefon.replace(/\s/g, '')}`}><Phone className="h-4 w-4" /> Anrufen</a>
                        : l.email && <a className={KNOPF} href={`mailto:${l.email}`}>E-Mail</a>}
                      {l.adresse && <button type="button" className={`${KNOPF_HAUPT} max-sm:hidden`} onClick={() => navigate(`/calc?anfrage=${l.id}`)}><Calculator className="h-4 w-4" /> Kalkulieren</button>}
                      <button type="button" className={`${KNOPF} max-sm:hidden`} onClick={() => void erledigt(l)}>{l.bearbeitet ? 'Wieder offen' : 'Erledigt'}</button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
      </Abschnitt>

      <LeadDetail lead={offen} onClose={() => setOffenId(null)} onErledigt={l => void erledigt(l)} onNotiz={notiz} onNachfass={nachfass}
                  onGeloescht={() => void qc.invalidateQueries({ queryKey: ['check-leads'] })} />

      {/* Auswertung eingeklappt (roter Faden, Paket 4): Google Ads, Webseiten
          und Quellen an einem Ort; die Arbeit an den Leads steht oben. */}
      <details className="group" data-pruefung="leads-auswertung">
        <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-baseline gap-x-3 gap-y-1 [&::-webkit-details-marker]:hidden">
          <span className="text-xl">Auswertung <span aria-hidden className="inline-block transition-transform group-open:rotate-90">›</span></span>
          {trichter.data && <span className="text-sm text-muted-foreground" data-pruefung="leads-besucher">{summe.aufruf.toLocaleString('de-CH')} Besucher · Abschluss {prozent(summe.aufruf ? summe.lead / summe.aufruf : null)}</span>}
        </summary>
      <div className="mt-6 space-y-6">
      <WerbungTafel tage={Number(tage)} />

      <Abschnitt titel="Webseiten" hinweis="Sitzungen, die den Schritt erreicht haben. Abschluss = Leads je Besucher. Ein Klick auf eine Webseite zeigt ihre Leads.">
        {trichter.data === null ? <Leer titel="Die Zählung ist noch nicht eingerichtet.">In GitHub den Ablauf «Migrationen» mit «einspielen» starten (Repository der Webseite).</Leer>
          : !t.length ? <Leer titel="Noch keine Besucher in diesem Zeitraum." />
          : (
            <>
            {/* Auf dem Handy eine Zeile je Webseite: Abschluss, Besucher und
                Leads; die Schritte dazwischen stehen am Computer (DESIGN.md,
                «Der rote Faden»: Listen statt breiter Tabellen). */}
            <ul className="divide-y rounded border bg-card lg:hidden">
              {t.map(m => {
                const auf = seiteAuf === m.domain;
                const ihre = leadsVon(m.domain);
                return (
                  <li key={m.domain}>
                    <button type="button" onClick={() => setSeiteAuf(auf ? null : m.domain)} aria-expanded={auf}
                            className="flex min-h-11 w-full items-start justify-between gap-4 px-4 py-3 text-left">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{m.domain}</span>
                        <span className="block text-xs text-muted-foreground">{MARKEN_NAME(m.marke)}</span>
                      </span>
                      <span className="shrink-0 text-right tabular-nums">
                        <span className="block font-medium">{prozent(m.quote)}</span>
                        <span className="block text-xs text-muted-foreground">{m.werte.aufruf} Besucher · {m.werte.lead} Leads</span>
                      </span>
                    </button>
                    {auf && <div className="border-t bg-secondary/30">{ihreLeads(m.domain, ihre, m.werte.lead)}</div>}
                  </li>
                );
              })}
            </ul>
            <div className="hidden overflow-x-auto rounded border bg-card lg:block">
              <table className="w-full min-w-[720px] text-sm">
                <thead><tr className="border-b text-left text-muted-foreground">
                  <th className="p-3 font-medium">Webseite</th>
                  {SCHRITTE.map(s => <th key={s} className="p-3 text-right font-medium">{SCHRITT_TEXT[s]}</th>)}
                  <th className="p-3 text-right font-medium">Abschluss</th>
                </tr></thead>
                <tbody>
                  {t.map(m => {
                    const auf = seiteAuf === m.domain;
                    const ihre = leadsVon(m.domain);
                    return (
                      <Fragment key={m.domain}>
                        <tr className={`cursor-pointer border-b last:border-0 hover:bg-secondary/60 ${auf ? 'bg-secondary/60' : ''}`}
                            onClick={() => setSeiteAuf(auf ? null : m.domain)} aria-expanded={auf}>
                          <td className="p-3">
                            <span className="flex items-center gap-2 font-medium"><span aria-hidden className={`inline-block transition-transform ${auf ? 'rotate-90' : ''}`}>›</span>{m.domain}</span>
                            <span className="block pl-4 text-xs text-muted-foreground">{MARKEN_NAME(m.marke)} · {ihre.length} {ihre.length === 1 ? 'Lead' : 'Leads'} in der Liste</span>
                          </td>
                          {SCHRITTE.map(s => <td key={s} className="p-3 text-right tabular-nums">{m.werte[s]}</td>)}
                          <td className="p-3 text-right tabular-nums font-medium">{prozent(m.quote)}</td>
                        </tr>
                        {auf && (
                          <tr className="border-b bg-secondary/30">
                            <td colSpan={SCHRITTE.length + 2} className="p-0">
                              {ihreLeads(m.domain, ihre, m.werte.lead)}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </>
          )}
      </Abschnitt>

      {q.length > 0 && (
        <Abschnitt titel="Quellen" unter="Woher die Besucher kommen">
          <ul className={LISTE}>
            {q.map(x => (
              <li key={x.quelle} className="flex items-center justify-between gap-4 p-3 text-sm">
                <span>{x.quelle}</span>
                <span className="tabular-nums text-muted-foreground">{x.besucher} Besucher · {x.leads} Leads · {prozent(x.besucher ? x.leads / x.besucher : null)}</span>
              </li>
            ))}
          </ul>
        </Abschnitt>
      )}
      </div>
      </details>
    </Seite>
  );
}
