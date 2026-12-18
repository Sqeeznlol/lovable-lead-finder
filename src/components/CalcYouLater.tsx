import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Calculator, Loader2 } from 'lucide-react';
import { Abschnitt, KNOPF, Leer, LISTE, Marke, Seite, Strichbalken } from '@/components/rahmen';
import { Rechnung } from '@/components/calc/Rechnung';
import { Ablauf } from '@/components/calc/Ablauf';
import { nameLesen, useJetzt } from '@/components/calc/name';
import { useUrlSetzen, useUrlWert } from '@/hooks/use-url-wert';
import { BILD, luftbildLv95 } from '@/lib/luftbild';
import { ablaufPersonenLaden, beiMir, betrag, inWahl, kalkulationenLaden, kalkulationLaden, phase, phaseText, PHASEN, startWahl, uhr, UNTERWEGS, type Kalkulation, type KalkulationKurz, type ListenWahl } from '@/lib/calc-ablauf';
import type { AblaufPerson } from '@/lib/angebot';

/**
 * CALC YOU LATER: vom Lead zum Angebot in einem Tag.
 *
 * Die Idee, am 16. November an Julian weitergegeben: Lele gibt einen
 * Lead ein, und es kommt alles heraus (Landwert, Hauptnutzfläche,
 * Kubatur, Baukosten, Erlös, Gewinn, Chancen, Risiken). Dann ein Ablauf,
 * der nicht länger als einen Tag dauern darf, in drei Phasen (seit 22.
 * November): rechnen und einreichen, Preis festlegen, verschicken. Wer
 * entscheidet und verschickt, steht in «Wer was tut» (Reiter Admin).
 *
 * Oben wird gerechnet, darunter steht, was unterwegs ist. Die offene
 * Kalkulation steht in der Adresse (?calc=...): so lässt sie sich
 * weitergeben, und «Zurück» schliesst sie.
 */

export function CalcYouLater() {
  const [offenId] = useUrlWert('calc');
  const [neu] = useUrlWert('neu');
  const [anfrage] = useUrlWert('anfrage');
  const setzen = useUrlSetzen();
  const qc = useQueryClient();
  const jetzt = useJetzt();
  // Wer hier arbeitet: derselbe Name wie im Verlauf (das Gerät merkt ihn sich).
  // Neu gelesen, wenn eine Kalkulation zugeht: dort lässt sich der Name eintragen.
  const ich = useMemo(nameLesen, [offenId]); // eslint-disable-line react-hooks/exhaustive-deps
  // Das Cockpit führt mit ?liste= direkt in die passende Liste (Der Weg);
  // sonst steht zuerst, was bei dir liegt (roter Faden, Paket 7).
  const [wahl, setWahl] = useState<ListenWahl>(() => startWahl(new URLSearchParams(window.location.search).get('liste'), ich));
  const [mitTest, setMitTest] = useState(false);

  // Jede Minute neu: wer prüfen oder freigeben soll, sieht ohne Neuladen, was hereinkommt.
  const liste = useQuery({ queryKey: ['kalkulationen'], queryFn: kalkulationenLaden, refetchInterval: 60_000 });
  const offen = useQuery({ queryKey: ['kalkulation', offenId], queryFn: () => kalkulationLaden(offenId!), enabled: !!offenId });
  // Wer entscheidet und verschickt: für «bei wem» in jeder Zeile (Phase).
  const leute = useQuery({ queryKey: ['angebot-personen'], queryFn: ablaufPersonenLaden, staleTime: 5 * 60 * 1000, retry: 0 });
  const personen = leute.data ?? [];

  const uebernehmen = (k: Kalkulation) => {
    qc.setQueryData(['kalkulation', k.id], k);
    void qc.invalidateQueries({ queryKey: ['kalkulationen'] });
  };
  const zurListe = () => { setzen({ calc: null, neu: null, anfrage: null }); void qc.invalidateQueries({ queryKey: ['kalkulationen'] }); };

  const tests = (liste.data ?? []).filter(k => k.test).length;
  const alle = (liste.data ?? []).filter(k => mitTest || !k.test);
  const zahl = (w: ListenWahl) => alle.filter(k => inWahl(k, w, ich, personen)).length;
  const ueberfaellig = alle.filter(k => UNTERWEGS.includes(k.zustand) && uhr(k, jetzt)?.ueberfaellig).length;
  const beiDir = alle.filter(k => beiMir(phase(k, personen), ich)).length;
  const gezeigt = alle.filter(k => inWahl(k, wahl, ich, personen));
  const zeigen = (w: ListenWahl) => { setWahl(w); document.getElementById('calc-liste')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };

  // Eine offene Kalkulation sagt im Titel, in welcher Phase sie ist und
  // bei wem sie liegt (Julian, 22. November: «wo ist sie aktuell?»).
  const ph = offen.data ? phase({ ...offen.data, von: offen.data.eingaben?.name }, personen) : null;
  // Ohne offene Kalkulation sagt der Titel nur, was bei dir liegt; die
  // Phasen zählen die Kennzahlen darunter (eine Zahl steht einmal).
  const titel = offenId ? (ph ? (ph.nr ? `Phase ${ph.nr} von ${PHASEN.length}: ${ph.titel}` : ph.titel) : ' ')
    : ich.trim() ? `Bei dir: ${beiDir}` : 'Vom Lead zum Angebot in einem Tag';
  const unter = offenId ? (ph?.bei ? (ph.nr ? `Liegt bei ${ph.bei}` : `von ${ph.bei}`) : undefined) : <>Adresse eingeben, Kaufpreis erhalten.</>;

  return (
    <Seite bild={BILD.calc} ueber="CALC YOU LATER" titel={titel} unter={unter}
      kennzahlen={offenId ? undefined : [
        { titel: 'Phase 1 · Entwürfe', wert: String(zahl(1)), an: wahl === 1, onClick: () => zeigen(1) },
        { titel: `Phase 2 · ${PHASEN[1]}`, wert: String(zahl(2)), an: wahl === 2, marke: ueberfaellig ? <Marke art="heiss">{ueberfaellig} überfällig</Marke> : undefined, onClick: () => zeigen(2) },
        { titel: `Phase 3 · ${PHASEN[2]}`, wert: String(zahl(3)), an: wahl === 3, onClick: () => zeigen(3) },
      ]}>
      <div className="space-y-4 rounded border bg-card p-4 sm:p-6">
        {offenId ? (
          <>
            <button type="button" className={`${KNOPF} print:hidden`} onClick={zurListe}>‹ Zurück zur Liste</button>
            {offen.isLoading && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Kalkulation wird geladen …</p>}
            {offen.error && <p className="text-sm text-destructive">Die Kalkulation liess sich nicht laden. Bitte später noch einmal.</p>}
            {!offen.isLoading && !offen.error && !offen.data && <Leer titel="Diese Kalkulation gibt es nicht mehr." />}
            {offen.data && (offen.data.zustand === 'entwurf'
              ? <Rechnung key={offen.data.id} entwurf={offen.data} onGespeichert={uebernehmen} onVerworfen={zurListe} />
              : <Ablauf k={offen.data} onGeaendert={uebernehmen} />)}
          </>
        ) : (
          <Rechnung key={`${neu ?? ''}|${anfrage ?? ''}`} start={neu} anfrageId={anfrage}
            onGespeichert={k => { uebernehmen(k); setzen({ calc: k.id, neu: null, anfrage: null }); }} />
        )}
      </div>

      {/* Eine offene Kalkulation steht allein (22. November, Julian: «die
          komplette Seite so unübersichtlich»): Liste und Rollen erst zurück. */}
      {!offenId && <>
      <div id="calc-liste" className="scroll-mt-24 print:hidden">
        <Abschnitt titel={LISTEN_TITEL(wahl)} symbol={Calculator} kachel="schwarz" unter="In einem Tag zum Versand"
          rechts={tests > 0 ? <button type="button" className={KNOPF} onClick={() => setMitTest(!mitTest)}>{mitTest ? 'Testdaten ausblenden' : `Testdaten zeigen (${tests})`}</button> : undefined}>
          {liste.isLoading ? <Leer titel="Lädt …" />
            : liste.error ? <Leer titel="Die Kalkulationen liessen sich nicht laden.">Bitte später noch einmal.</Leer>
            : !gezeigt.length ? <Leer titel={wahl === 'bei-dir' ? 'Bei dir liegt nichts.' : 'Nichts in dieser Liste.'}>{wahl === 1 ? 'Oben eine Adresse eingeben.' : undefined}</Leer>
            : <ul className={LISTE}>{gezeigt.map(k => <Zeile key={k.id} k={k} personen={personen} jetzt={jetzt} an={k.id === offenId} oeffnen={() => { setzen({ calc: k.id, neu: null, anfrage: null }); window.scrollTo({ top: 0 }); }} />)}</ul>}
          {/* Was nicht in einer Phase steht: zurück zu «bei dir», Verschickt, Abgelehnt. */}
          <nav aria-label="Weitere Listen" className="flex flex-wrap gap-2 pt-2">
            {ich.trim() && wahl !== 'bei-dir' && <button type="button" className={KNOPF} onClick={() => setWahl('bei-dir')}>Bei dir</button>}
            <button type="button" className={KNOPF} aria-pressed={wahl === 'gesendet'} onClick={() => setWahl('gesendet')}>Verschickt · {zahl('gesendet')}</button>
            <button type="button" className={KNOPF} aria-pressed={wahl === 'abgelehnt'} onClick={() => setWahl('abgelehnt')}>Abgelehnt · {zahl('abgelehnt')}</button>
          </nav>
        </Abschnitt>
      </div>

      </>}
    </Seite>
  );
}

const LISTEN_TITEL = (w: ListenWahl): string =>
  w === 'bei-dir' ? 'Bei dir' : w === 'gesendet' ? 'Verschickt' : w === 'abgelehnt' ? 'Abgelehnt' : `Phase ${w} · ${PHASEN[w - 1]}`;

/** Eine Kalkulation in der Liste: wo sie steht, bei wem zuletzt, wie viel Zeit bleibt. */
function Zeile({ k, personen, jetzt, an, oeffnen }: { k: KalkulationKurz; personen: AblaufPerson[]; jetzt: number; an: boolean; oeffnen: () => void }) {
  const u = uhr(k, jetzt);
  const ph = phase(k, personen);
  const preis = k.preis_chf ?? k.empfehlung_chf;
  return (
    <li>
      <button type="button" onClick={oeffnen} aria-current={an ? 'true' : undefined}
              className={`flex w-full items-start gap-3 p-4 text-left transition-colors hover:bg-secondary/60 ${an ? 'bg-secondary/60' : ''}`}>
        {/* Das Haus von oben: man erkennt es, bevor man die Adresse gelesen hat. */}
        <span className="relative block h-12 w-16 shrink-0 overflow-hidden rounded-[3px] bg-secondary">
          {k.e && k.n ? <img src={luftbildLv95(k.e, k.n, 100, 320)} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" /> : null}
        </span>
        {/* Auf dem iPhone stehen Preis und Stand unter der Adresse: daneben
            blieben ihr neben dem Bild nur 14 Zeichen, und «Mutschellenstrasse»
            brach mitten im Wort. */}
        <span className="grid min-w-0 flex-1 grid-cols-1 gap-y-1.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-x-4 sm:gap-y-2">
        <span className="min-w-0 space-y-0.5">
          <span className="line-clamp-2 block break-words text-[16px] font-medium leading-snug">{k.adresse}</span>
          <span className="block truncate text-sm text-muted-foreground">
            {[[k.plz, k.gemeinde].filter(Boolean).join(' '), k.kontakt].filter(Boolean).join(' · ')}
          </span>
          {/* Wo sie steht und bei wem: «Phase 2 von 3 · Preis festlegen · bei Tim». */}
          <span className={`block text-sm ${ph.nr && ph.nr > 1 ? 'text-foreground' : 'text-muted-foreground'}`}>
            {phaseText({ ...ph, bei: null })}{ph.bei && <> · <span className="font-medium">{ph.nr ? 'bei' : 'von'} {ph.bei}</span></>}
          </span>
        </span>
        <span className="flex items-center gap-2 sm:flex-col sm:items-end sm:gap-1">
          <span className="whitespace-nowrap tabular-nums text-violett">{preis != null ? betrag(preis) : '–'}</span>
          {k.test && <Marke>Test</Marke>}
        </span>
        {u && u.laeuft && (
          <span className="grid grid-cols-1 items-center gap-x-4 gap-y-1 sm:col-span-2 sm:grid-cols-[minmax(0,260px)_auto] sm:justify-start">
            <Strichbalken anteil={Math.min(1, u.anteil)} farbe={u.ueberfaellig ? 'heiss' : 'akzent'} />
            <span className={`text-sm ${u.ueberfaellig ? 'font-medium text-heiss' : 'text-accent'}`}>{u.text}</span>
          </span>
        )}
        {u && !u.laeuft && <span className="text-sm text-muted-foreground sm:col-span-2">{u.text}</span>}
        </span>
      </button>
    </li>
  );
}
