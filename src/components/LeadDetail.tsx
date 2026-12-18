import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { KNOPF, KNOPF_HAUPT, Marke } from '@/components/rahmen';
import { luftbildLv95 } from '@/lib/luftbild';
import { FENSTER } from '@/lib/fenster';
import { bodenText, formularAntworten, wohnungText } from '@/lib/lead-auswertung';
import { zusatzAbfragen } from '@/lib/parzelle-zusatz';
import { mailLink, naechsterSchritt, STUFEN } from '@/lib/nachfass';
import { useParzelleZuEgrid } from '@/lib/egrid';
import { useUrlSetzen } from '@/hooks/use-url-wert';
import { BaugesucheParzelle } from '@/components/BaugesucheParzelle';
import { kantonName, registerZurParzelle, vorbereitung } from '@/lib/lead-vorbereitung';

/**
 * Ein Lead ganz: wer, welche Liegenschaft, was er will, woher er kam
 * (Julian, 8. November: "die komplette Liste ... dass ich draufklicken
 * kann"). Die Notiz landet in anfrage.bemerkung.
 */
export type Lead = {
  id: string; name: string; email: string | null; telefon: string | null; adresse: string | null; egrid: string | null;
  angaben: Record<string, unknown>; erstellt_am: string; bearbeitet: boolean; bemerkung: string | null;
  nachfass_stufe?: number | null; nachfass_am?: string | null;
  art?: 'bewertung' | 'potenzial' | 'investor'; nachricht?: string | null;
};

const zeile = (titel: string, wert: unknown) =>
  wert === null || wert === undefined || wert === '' ? null : (
    <div className="flex justify-between gap-4 border-b py-2 text-sm last:border-0">
      <span className="text-muted-foreground">{titel}</span>
      <span className="text-right font-medium">{String(wert)}</span>
    </div>
  );

/**
 * Weitere amtliche Angaben zur Parzelle (Julian, 13. November: "Altlasten?
 * irgendwelche Infos zusätzlich?"). Massgebend bleibt der ÖREB-Auszug.
 */
function ParzelleZusatz({ egrid, lv95 }: { egrid: string; lv95: number[] }) {
  const { data, isLoading } = useQuery({
    queryKey: ['parzelle-zusatz', egrid],
    queryFn: () => zusatzAbfragen(egrid, lv95[0], lv95[1]),
    staleTime: 60 * 60 * 1000,
  });
  return (
    <section>
      {isLoading ? <p className="py-2 text-sm text-muted-foreground">Lädt …</p> : !data ? null : (
        <>
          {data.oereb && (
            <a href={data.oereb.pdf} target={FENSTER.extern}
               className="mb-2 flex min-h-11 items-center justify-between gap-3 rounded-[3px] border px-3 py-2 text-sm hover:bg-secondary">
              <span><span className="font-medium">ÖREB-Auszug (PDF)</span><span className="block text-xs text-muted-foreground">Amtlich und verbindlich{data.oereb.stelle ? ` · ${data.oereb.stelle}` : ''}</span></span>
              <span aria-hidden>↗</span>
            </a>
          )}
          <div className="flex justify-between gap-4 border-b py-2 text-sm">
            <span className="text-muted-foreground">Belastete Standorte</span>
            <span className="text-right font-medium">{data.belastet.length ? <Marke art="heiss">{data.belastet.length === 1 ? 'eingetragen' : `${data.belastet.length} Einträge`}</Marke> : 'kein Eintrag'}</span>
          </div>
          {data.belastet.map(b => (
            <div key={b.nummer ?? b.typ} className="border-b py-2 text-sm">
              <div className="font-medium">{b.typ}{b.nummer ? ` · ${b.nummer}` : ''}</div>
              <div className="text-muted-foreground">{b.status}{b.behoerde ? ` · ${b.behoerde}` : ''}</div>
              {b.link && <a href={b.link} target={FENSTER.extern} className="text-xs underline underline-offset-2">Im Kataster ansehen</a>}
            </div>
          ))}
          {zeile('ÖV-Anbindung', data.oev)}
          {zeile('Radon', data.radon != null ? `${data.radon} % Wahrscheinlichkeit über dem Referenzwert` : null)}
          {zeile('Erdbeben-Baugrundklasse', data.baugrund)}
          {zeile('Solarpotenzial Dach', data.solar ? `${data.solar.kwh.toLocaleString('de-CH')} kWh/Jahr auf ${data.solar.flaeche.toLocaleString('de-CH')} m² (${data.solar.eignung})` : null)}
          <p className="pt-2 text-xs text-muted-foreground">Quellen: ÖREB-Kataster und Kataster der belasteten Standorte der Kantone (geodienste.ch), ARE, BAG, BAFU, BFE. Verbindlich ist der ÖREB-Auszug.</p>
        </>
      )}
    </section>
  );
}

type FondsObjekt = { gefaess: string; ort_adresse: string; verkehrswert: number; brutto_rendite: number | null; baujahr: number | null; e: number; n: number };

/**
 * Liegenschaften regulierter Gefässe im Umkreis (Tabelle fonds_liegenschaft,
 * aus den Jahresberichten): wer hier schon hält, kauft hier eher wieder.
 */
/** Der Sprung vom Lead in die Objektansicht: Zone, Reserve, Eigentümer, Gespräche, Nachbarn. */
function ObjektImBestand({ egrid }: { egrid: string | null }) {
  const { data: id, isLoading } = useParzelleZuEgrid(egrid);
  const setzen = useUrlSetzen();
  if (!egrid || isLoading) return null;
  // Im Bestand sind die Parzellen von ZH, TG, LU und ZG (CLAUDE.md, «Parzellen ZH, TG, LU und ZG»).
  if (!id) return <p className="py-2 text-sm text-muted-foreground">Nicht im Bestand von Aurora (Zürich, Thurgau, Luzern und Zug).</p>;
  return (
    // Ein Schritt statt zwei: zwei Adressänderungen im selben Moment
    // überschreiben sich, dann bliebe der Lead offen.
    <button type="button" className={`${KNOPF} my-2`} onClick={() => setzen({ lead: null, parzelle: id })}>
      Objekt in Aurora öffnen
    </button>
  );
}

function BaugesucheLead({ egrid }: { egrid: string }) {
  const { data: id, isLoading } = useParzelleZuEgrid(egrid);
  if (isLoading) return null;
  return <BaugesucheParzelle parzelleId={id ?? null} egrid={egrid} />;
}

function FondsInDerNaehe({ lv95 }: { lv95: number[] }) {
  const R = 2000;
  const { data } = useQuery({
    queryKey: ['fonds-naehe', lv95[0], lv95[1]],
    queryFn: async (): Promise<FondsObjekt[]> => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any).from('fonds_liegenschaft')
        .select('gefaess, ort_adresse, verkehrswert, brutto_rendite, baujahr, e, n')
        .gte('e', lv95[0] - R).lte('e', lv95[0] + R).gte('n', lv95[1] - R).lte('n', lv95[1] + R).limit(200);
      if (error) return [];
      return (data ?? []) as FondsObjekt[];
    },
    staleTime: 10 * 60 * 1000,
  });
  const nah = (data ?? [])
    .map(f => ({ ...f, m: Math.hypot(f.e - lv95[0], f.n - lv95[1]) }))
    .filter(f => f.m <= R).sort((a, b) => a.m - b.m);
  const gefaesse = new Set(nah.map(f => f.gefaess)).size;
  const renditen = nah.map(f => Number(f.brutto_rendite)).filter(x => x > 0).sort((a, b) => a - b);
  return (
    <section>
      {!data ? <p className="py-2 text-sm text-muted-foreground">Lädt …</p>
        : !nah.length ? <p className="py-2 text-sm text-muted-foreground">Kein reguliertes Gefäss hält im Umkreis von 2 km eine Liegenschaft (laut den eingelesenen Jahresberichten).</p>
        : (
          <>
            <p className="py-2 text-sm">Im Umkreis von 2 km {nah.length} Liegenschaften von {gefaesse} {gefaesse === 1 ? 'Gefäss' : 'Gefässen'}
              {renditen.length ? `, Bruttorendite ${renditen[0].toFixed(1)} bis ${renditen[renditen.length - 1].toFixed(1)} %` : ''}.</p>
            {nah.slice(0, 8).map(f => (
              <div key={`${f.gefaess}-${f.ort_adresse}`} className="border-b py-2 text-sm last:border-0">
                <div className="flex justify-between gap-3"><span className="font-medium">{f.ort_adresse}</span><span className="shrink-0 text-muted-foreground">{f.m < 1000 ? `${Math.round(f.m / 10) * 10} m` : `${(f.m / 1000).toFixed(1)} km`}</span></div>
                <div className="text-muted-foreground">{f.gefaess} · CHF {(f.verkehrswert / 1e6).toFixed(1)} Mio.{f.brutto_rendite ? ` · ${Number(f.brutto_rendite).toFixed(1)} %` : ''}{f.baujahr ? ` · ${f.baujahr}` : ''}</div>
              </div>
            ))}
          </>
        )}
    </section>
  );
}

function Nachfassen({ lead, onWeiter }: { lead: Lead; onWeiter: (l: Lead) => Promise<void> }) {
  const [laeuft, setLaeuft] = useState(false);
  const s = naechsterSchritt(lead);
  const stufe = Number(lead.nachfass_stufe ?? 0);
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Nachfassen</h3>
      <ol className="space-y-1 text-sm">
        {STUFEN.map((x, i) => (
          <li key={x.kurz} className={`flex justify-between gap-3 border-b py-2 last:border-0 ${i < stufe ? 'text-muted-foreground line-through' : ''}`}>
            <span>{x.kurz}: {x.titel}</span>
            {i === stufe && s && <span className={s.jetzt ? 'font-medium' : 'text-muted-foreground'}>{s.jetzt ? 'fällig' : `ab ${s.faellig.toLocaleDateString('de-CH')}`}</span>}
            {i < stufe && <span>erledigt</span>}
          </li>
        ))}
      </ol>
      {s ? (
        <div className="grid grid-cols-2 gap-2">
          {lead.email ? <a className={s.jetzt ? KNOPF_HAUPT : KNOPF} href={mailLink(lead.email, s)}>Mail öffnen</a> : <span className="text-sm text-muted-foreground">Keine E-Mail, bitte anrufen.</span>}
          <button type="button" className={`${KNOPF} col-span-2`} disabled={laeuft} onClick={async () => { setLaeuft(true); await onWeiter(lead); setLaeuft(false); }}>
            {laeuft ? 'Speichert …' : 'Schritt erledigt'}
          </button>
        </div>
      ) : <p className="text-sm text-muted-foreground">{lead.bearbeitet ? 'Lead ist erledigt.' : 'Alle Schritte erledigt.'}</p>}
    </section>
  );
}

/** Eingeklappt mit Titel als Tippfläche (roter Faden: Nachweise am Schluss eingeklappt). */
function Klappe({ titel, children }: { titel: string; children: ReactNode }) {
  return (
    <details className="group border-t">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 py-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground [&::-webkit-details-marker]:hidden">
        {titel}<span aria-hidden className="transition-transform group-open:rotate-90">›</span>
      </summary>
      <div className="space-y-4 pb-3">{children}</div>
    </details>
  );
}

/**
 * Oben, was vor dem Anruf zählt: dieselbe Kurzfassung wie im PDF
 * (`vorbereitung()`), ohne Name und Liegenschaft, die als Titel darüber
 * stehen. Das Register lädt der Browser beim Bund; ohne Antwort fehlt nur
 * die Art des Objekts aus dem Register.
 */
function Kurzfassung({ lead }: { lead: Lead }) {
  const { data: bauten, isLoading } = useQuery({
    queryKey: ['lead-register', lead.egrid],
    queryFn: () => registerZurParzelle(lead.egrid),
    staleTime: 60 * 60 * 1000,
  });
  const v = vorbereitung(lead, bauten ?? []);
  const kurz = v.kurz.filter(([t]) => t !== 'Name' && t !== 'Liegenschaft');
  return (
    <section data-pruefung="lead-kurzfassung" aria-label="Kurzfassung" className="space-y-2">
      <div>{kurz.map(([t, w]) => <div key={t}>{zeile(t, t === 'Objekt' && isLoading && lead.egrid ? 'lädt …' : w)}</div>)}</div>
      {v.fragen.length > 0 && (
        <div>
          <h3 className="mb-1 text-sm font-semibold uppercase tracking-wider text-muted-foreground">Fragen fürs Gespräch</h3>
          <ul className="list-disc space-y-1 pl-5 text-sm">{v.fragen.map(f => <li key={f}>{f}</li>)}</ul>
        </div>
      )}
    </section>
  );
}

/**
 * Die Notiz speichert von selbst, kurz nach dem letzten Tippen und beim
 * Schliessen; ein eigener Knopf dafür war ein Klick zu viel.
 */
function Notiz({ lead, onNotiz }: { lead: Lead; onNotiz: (l: Lead, text: string) => Promise<void> }) {
  const [notiz, setNotiz] = useState(lead.bemerkung ?? '');
  const [stand, setStand] = useState<'' | 'speichert' | 'gespeichert'>('');
  const gespeichert = useRef(lead.bemerkung ?? '');
  const aktuell = useRef(notiz);
  aktuell.current = notiz;
  const speichern = useRef(async () => {
    const t = aktuell.current;
    if (t === gespeichert.current) return;
    gespeichert.current = t;
    setStand('speichert');
    await onNotiz(lead, t);
    setStand('gespeichert');
  });
  useEffect(() => {
    if (notiz === gespeichert.current) return;
    const z = setTimeout(() => void speichern.current(), 800);
    return () => clearTimeout(z);
  }, [notiz]);
  // Beim Schliessen der Ansicht nichts verlieren.
  useEffect(() => () => { void speichern.current(); }, []);
  return (
    <div className="space-y-1">
      <label htmlFor={`notiz-${lead.id}`} className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Notiz</label>
      <textarea id={`notiz-${lead.id}`} value={notiz} onChange={e => setNotiz(e.target.value)} onBlur={() => void speichern.current()} rows={3} maxLength={2000}
                placeholder="Was wurde besprochen, was ist der nächste Schritt?"
                className="w-full rounded-[3px] border border-input bg-card p-3 text-base md:text-[15px] focus:border-foreground focus:outline-none" />
      <p className="min-h-5 text-xs text-muted-foreground" aria-live="polite">{stand === 'speichert' ? 'Speichert …' : stand === 'gespeichert' ? 'Gespeichert' : 'Speichert von selbst'}</p>
    </div>
  );
}

/** Erledigt mit einem Tipp, und gleich daneben der Weg zurück. */
function Erledigt({ lead, onErledigt }: { lead: Lead; onErledigt: (l: Lead) => void }) {
  const [eben, setEben] = useState(false);
  if (eben && lead.bearbeitet) {
    return (
      <div className="flex flex-wrap items-center gap-2" role="status">
        <span className="text-sm">Als erledigt markiert.</span>
        <button type="button" className={KNOPF} onClick={() => { setEben(false); onErledigt(lead); }}>Rückgängig</button>
      </div>
    );
  }
  return (
    <button type="button" className={KNOPF} data-pruefung="lead-erledigt"
            onClick={() => { setEben(!lead.bearbeitet); onErledigt(lead); }}>
      {lead.bearbeitet ? 'Wieder offen' : 'Erledigt'}
    </button>
  );
}

export function LeadDetail({ lead, onClose, onErledigt, onNotiz, onNachfass, onGeloescht }: {
  lead: Lead | null; onClose: () => void; onErledigt: (l: Lead) => void; onNotiz: (l: Lead, text: string) => Promise<void>;
  onNachfass: (l: Lead) => Promise<void>; onGeloescht?: () => void;
}) {
  const navigate = useNavigate();
  const a = lead?.angaben ?? {};
  const lv95 = Array.isArray(a.lv95) && a.lv95.length === 2 ? (a.lv95 as number[]) : null;
  const geoAdmin = lv95 ? `https://map.geo.admin.ch/?lang=de&E=${lv95[0]}&N=${lv95[1]}&zoom=12&bgLayer=ch.swisstopo.swissimage` : null;
  const antworten = formularAntworten(a);

  return (
    <Sheet open={!!lead} onOpenChange={o => { if (!o) onClose(); }}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-[520px]">
        {lead && (
          <div className="space-y-6">
            <SheetHeader className="space-y-2 text-left">
              {/* Höchstens ein Zustand; Webseite und Quelle stehen unter «Herkunft». */}
              {(a.prioritaet === 'heiss' || a.prioritaet === 'warm' || lead.bearbeitet) && (
                <div className="flex flex-wrap gap-2">
                  {lead.bearbeitet ? <Marke art="gruen">erledigt</Marke> : a.prioritaet === 'heiss' ? <Marke art="heiss">heiss</Marke> : <Marke art="violett">warm</Marke>}
                </div>
              )}
              <SheetTitle className="break-words text-2xl">{lead.name}</SheetTitle>
              <SheetDescription className="break-words">{lead.adresse ?? 'Ohne Adresse'}</SheetDescription>
            </SheetHeader>

            <Kurzfassung lead={lead} />

            {(lead.email || typeof a.wohnadresse === 'string' || a.kanal || antworten.length > 0) && (
              <section>
                {lead.email && (
                  <div className="flex justify-between gap-4 border-b py-2 text-sm">
                    <span className="text-muted-foreground">E-Mail</span>
                    <a className="inline-flex min-h-11 min-w-0 items-center break-all text-right font-medium underline underline-offset-2" href={`mailto:${lead.email}`}>{lead.email}</a>
                  </div>
                )}
                {/* Wo die Person wohnt (Check-Seiten seit 19. November); die Liegenschaft steht oben. */}
                {zeile('Wohnadresse', typeof a.wohnadresse === 'string' ? a.wohnadresse : null)}
                {zeile('Kontakt gewünscht per', a.kanal ? `${String(a.kanal)}${a.adresse_aus_name ? ' · Adresse aus dem Namensfeld, ohne Ort' : ''}` : null)}
                {/* Jede Antwort aus dem Formular in Facebook (18. Dezember). */}
                {antworten.map(([frage, antwort]) => <div key={frage}>{zeile(frage, antwort)}</div>)}
              </section>
            )}

            <div className="grid grid-cols-2 gap-2">
              {lead.telefon && <a className={KNOPF_HAUPT} href={`tel:${lead.telefon.replace(/\s/g, '')}`}>Anrufen</a>}
              {/* CALC YOU LATER übernimmt Adresse und Lead-Kennung (?anfrage=), nichts wird neu eingetippt. */}
              {lead.adresse && <button type="button" className={KNOPF} onClick={() => navigate(`/calc?anfrage=${lead.id}`)}>Kalkulieren</button>}
              {/* Für den Anruf (1. Dezember, Julian: «Vorbereitung PDF für David»): Kurzfassung, Fragen, alle Angaben. */}
              <VorbereitungKnopf lead={lead} />
            </div>

            <section className="space-y-3">
              <Notiz key={lead.id} lead={lead} onNotiz={onNotiz} />
              {(a.utm_source === 'google' || !!a.gclid) && <Guete key={lead.id} id={lead.id} />}
              <Erledigt key={lead.id} lead={lead} onErledigt={onErledigt} />
            </section>

            {lead.art === 'investor' && !lead.bearbeitet && <AlsInvestor lead={lead} onFertig={() => onErledigt(lead)} />}

            <Nachfassen lead={lead} onWeiter={onNachfass} />

            <div>
              <Klappe titel="Liegenschaft im Detail">
                {lv95 && (
                  <a href={geoAdmin!} target={FENSTER.karte} className="block overflow-hidden rounded border">
                    <img src={luftbildLv95(lv95[0], lv95[1], 160, 1000)} alt={`Luftbild ${lead.adresse ?? ''}`} loading="lazy" className="aspect-video w-full object-cover" />
                    <span className="block px-3 py-2 text-xs text-muted-foreground">Luftbild © swisstopo · in map.geo.admin.ch öffnen</span>
                  </a>
                )}
                <section>
                  {zeile('Gemeinde', a.gemeinde && a.kanton ? `${a.gemeinde} (${kantonName(a.kanton)})` : a.gemeinde)}
                  {zeile('Parzelle', a.parzelle)}
                  {zeile('EGRID', lead.egrid)}
                  <ObjektImBestand egrid={lead.egrid} />
                  {zeile('Grundstück', a.flaeche ? `${Number(a.flaeche).toLocaleString('de-CH')} m²` : null)}
                  {/* Fläche mal Baulandpreis der Gemeinde (amtliche Statistik ZH, BL); keine Schätzung. */}
                  {zeile('Boden-Richtwert', bodenText(a) ? `${bodenText(a)!.replace('Boden rund ', 'rund ')} (${Number(a.landpreis_m2).toLocaleString('de-CH')} CHF/m²)` : null)}
                  {zeile('Zone', a.zone)}
                  {zeile('Gebäude', a.gebaeude)}
                  {zeile('Wohnungen', a.wohnungen)}
                  {zeile('Gewählte Wohnung', wohnungText(a.wohnung))}
                  {zeile('Heizung', a.heizung)}
                  {zeile('Bauperiode', a.bauperiode)}
                  {zeile('Ältestes Baujahr', a.baujahr)}
                  {zeile('Bauprojekt im Register', a.projekt ? 'ja' : null)}
                </section>
              </Klappe>
              {lv95 && lead.egrid && <Klappe titel="ÖREB und amtliche Angaben"><ParzelleZusatz egrid={lead.egrid} lv95={lv95} /></Klappe>}
              {/* Baut hier jemand, oder nebenan? Derselbe Baustein wie in der Objektansicht. */}
              {lead.egrid && <Klappe titel="Baugesuche"><BaugesucheLead egrid={lead.egrid} /></Klappe>}
              {lv95 && <Klappe titel="Fonds in der Nähe"><FondsInDerNaehe lv95={lv95} /></Klappe>}
              <Klappe titel="Herkunft">
                <section>
                  {zeile('Webseite', a.domain)}
                  {zeile('Quelle', a.utm_source ?? (a.fbclid ? 'facebook' : a.gclid ? 'google' : null))}
                  {zeile('Kampagne', a.utm_campaign)}
                  {zeile('Anzeige', a.utm_content)}
                  {zeile('Suchbegriff', a.utm_term)}
                  {zeile('Verweis', a.referrer)}
                  {zeile('Einstieg', a.thema === 'heizung' ? 'Heizungs-Check' : null)}
                  {zeile('Priorität', a.prioritaet)}
                </section>
              </Klappe>
            </div>

            <Loeschen key={lead.id} id={lead.id} onGeloescht={() => { onClose(); onGeloescht?.(); }} />
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

/**
 * Einen Lead löschen, nur mit Passwort (Julian, 21. November: «Option ...
 * Leads zu löschen, aber mit dem Passwort ... darf aber keiner sehen»). Das
 * Passwort prüft die Datenbank (anfrage_loeschen); hier steht es nirgends.
 * Das Feld zeigt nur Punkte, und der Browser soll es sich nicht merken.
 */
function Loeschen({ id, onGeloescht }: { id: string; onGeloescht: () => void }) {
  const [auf, setAuf] = useState(false);
  const [passwort, setPasswort] = useState('');
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const loeschen = async () => {
    setLaeuft(true); setFehler(null);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase as any).rpc('anfrage_loeschen', { p_id: id, p_passwort: passwort });
    setLaeuft(false); setPasswort('');
    if (error) { setFehler(error.message || 'Nicht gelöscht.'); return; }
    onGeloescht();
  };
  if (!auf) return <button type="button" className="inline-flex min-h-11 items-center text-sm text-muted-foreground underline underline-offset-2" onClick={() => setAuf(true)}>Lead löschen</button>;
  return (
    <section className="space-y-2 rounded-[3px] border border-destructive/40 p-3">
      <p className="text-sm">Der Lead wird ganz gelöscht und lässt sich nicht zurückholen.</p>
      <form className="flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); if (passwort) void loeschen(); }}>
        <input type="password" value={passwort} onChange={e => setPasswort(e.target.value)} placeholder="Passwort" aria-label="Passwort zum Löschen"
               autoComplete="off" name="lead-loeschen-passwort" className="h-11 min-w-0 flex-1 rounded-[3px] border border-input bg-card px-3.5 text-base focus:border-foreground focus:outline-none" />
        <button type="submit" className={`${KNOPF} text-destructive`} disabled={!passwort || laeuft}>{laeuft ? 'Löscht …' : 'Endgültig löschen'}</button>
        <button type="button" className={KNOPF} onClick={() => { setAuf(false); setPasswort(''); setFehler(null); }}>Abbrechen</button>
      </form>
      {fehler && <p className="text-sm text-destructive">{fehler}</p>}
    </section>
  );
}

/**
 * Guter Lead oder nicht: der Werbeplan entscheidet nach Kosten pro *gutem*
 * Lead. Das Urteil lädt eigens, damit die Liste der Leads nicht davon
 * abhängt, ob die Migration 20261122120000 schon eingespielt ist.
 */
function Guete({ id }: { id: string }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['lead-guete', id], retry: 0,
    queryFn: async (): Promise<string | null | undefined> => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any).from('anfrage').select('guete').eq('id', id).maybeSingle();
      if (error) return undefined;
      return data?.guete ?? null;
    },
  });
  if (q.data === undefined) return null;
  const setzen = async (g: 'gut' | 'schlecht') => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase as any).from('anfrage').update({ guete: q.data === g ? null : g }).eq('id', id);
    await Promise.all([qc.invalidateQueries({ queryKey: ['lead-guete', id] }), qc.invalidateQueries({ queryKey: ['werbung-tage'] }), qc.invalidateQueries({ queryKey: ['werbung-begriffe'] })]);
  };
  return (
    <div className="flex flex-wrap items-center gap-2 pt-3" role="radiogroup" aria-label="Guter Lead?">
      <span className="text-sm text-muted-foreground">Für Google Ads:</span>
      {([['gut', 'Guter Lead'], ['schlecht', 'Kein guter Lead']] as const).map(([g, t]) => (
        <button key={g} type="button" role="radio" aria-checked={q.data === g} onClick={() => void setzen(g)}
                className={`min-h-11 rounded-[3px] border px-4 text-sm ${q.data === g ? 'border-foreground bg-foreground text-background' : 'bg-card hover:bg-secondary'}`}>{t}</button>
      ))}
    </div>
  );
}

/** "2 Mio.", "850'000" -> Zahl; die öffentliche Seite nimmt Freitext. */
const betragAus = (v: unknown) => {
  const t = String(v ?? '').toLowerCase().replace(/chf|['’\s]/g, '');
  const n = Number(t.replace(/mio\.?$/, '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? Math.round(/mio/.test(t) ? n * 1e6 : n) : null;
};

/**
 * Eine Investor-Anfrage wird mit einem Tipp zum Akteur mit Suchprofil;
 * dann taucht sie im Investoren-Abgleich auf. Stand bis zum 22. November
 * in der Auswertung, in einer zweiten Liste derselben Leads.
 */
function AlsInvestor({ lead, onFertig }: { lead: Lead; onFertig: () => void }) {
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const uebernehmen = async () => {
    setLaeuft(true); setFehler(null);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = supabase as any;
    const a = lead.angaben ?? {};
    const liste = (v: unknown) => String(v ?? '').split(/[,;]/).map(x => x.trim()).filter(Boolean);
    const ak = await db.from('akteur').insert({ name: lead.name, art: 'firma', bemerkung: 'Aus Investor-Anfrage' }).select('id').single();
    if (ak.error) { setFehler('Nicht übernommen.'); setLaeuft(false); return; }
    await db.from('kontakt').insert({ akteur_id: ak.data.id, name: lead.name, email: lead.email, telefon: lead.telefon });
    await db.from('investorprofil').insert({
      akteur_id: ak.data.id, lagen: liste(a.lagen), objekttypen: liste(a.objekttypen),
      budget_min_chf: betragAus(a.budget_von), budget_max_chf: betragAus(a.budget_bis), kriterien: lead.nachricht ?? null, erfasst_von: 'Anfrage',
    });
    setLaeuft(false);
    onFertig();
  };
  return (
    <div className="space-y-1">
      <button type="button" className={KNOPF_HAUPT} disabled={laeuft} onClick={() => void uebernehmen()}>Als Investor übernehmen</button>
      {fehler && <p className="text-sm text-destructive">{fehler}</p>}
    </div>
  );
}

function VorbereitungKnopf({ lead }: { lead: Lead }) {
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState(false);
  const erstellen = async () => {
    setLaeuft(true); setFehler(false);
    try {
      // jsPDF erst beim Tippen laden, nicht mit der Liste der Leads.
      const { vorbereitungHerunterladen } = await import('@/lib/lead-vorbereitung-pdf');
      await vorbereitungHerunterladen(lead);
    } catch { setFehler(true); }
    setLaeuft(false);
  };
  return (
    <>
      <button type="button" className={`${KNOPF} col-span-2`} disabled={laeuft} onClick={() => void erstellen()}>{laeuft ? 'Erstellt …' : 'Vorbereitung für den Anruf (PDF)'}</button>
      {fehler && <p className="col-span-2 text-sm text-destructive">Das PDF liess sich nicht erstellen.</p>}
    </>
  );
}
