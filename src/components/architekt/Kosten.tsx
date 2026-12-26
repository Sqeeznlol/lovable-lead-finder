import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { reihenLaden } from '@/lib/preis-herleitung';
import { berichtModell } from '@/lib/bericht';
import { eingabeAusStudie } from '@/lib/bericht/eingabe';
import type { Volumenstudie } from '@/lib/architekt/studie';
import { standVon } from '@/lib/architekt/projekt/stand';
import type { ProjektErgebnis } from '@/lib/architekt/projekt';
import type { SzenarienErgebnis } from '@/lib/architekt/projekt/szenarien';
import type { ZonenRegeln } from '@/lib/machbarkeit';
import type { ZeilenErgebnis } from '@/lib/architekt/projekt/zeile';
import type { TafelZeile } from '@/lib/bericht/kostentafel';

const de = (n: number, s = 0) => n.toLocaleString('de-CH', { minimumFractionDigits: s, maximumFractionDigits: s });
const mio = (n: number) => `${de(n / 1e6, 2)} Mio.`;
const ETIKETT = 'text-[11px] uppercase tracking-wide text-muted-foreground';

/**
 * Die Kostentafel der Studie: dieselbe wie im Aui-Bericht (berichtModell), damit Schirm und PDF eine Zahl zeigen.
 * Sie gilt für die gewählte Variante, ohne Wahl für die empfohlene, mit den Vorgaben von CALC ohne gespeicherte Kalkulation.
 */
export function Kosten({ studie, projekte, szenarien, zeilen, zone, wahl }: { studie: Volumenstudie; projekte: ProjektErgebnis[]; szenarien: (SzenarienErgebnis | null)[]; /** Quartiererhaltungszonen (zeile.ts). */ zeilen?: (ZeilenErgebnis | null)[]; zone: ZonenRegeln; /** Die gewählte Variante (stand.ts). */ wahl?: string | null }) {
  const reihen = useQuery({ queryKey: ['preise-reihen'], queryFn: reihenLaden, staleTime: Infinity });
  const modell = useMemo(() => {
    if (reihen.isLoading) return null;
    const ohne = eingabeAusStudie({ studie, variante: standVon({ studie, projekte, szenarien, zeilen }, wahl)?.variante ?? null, zone, reihen: reihen.data ?? null });
    return berichtModell({ wahl, studie, projekte, szenarien, zeilen, eingabe: ohne.eingabe, luecken: ohne.luecken, kalkulation: null, datum: new Date() });
  }, [studie, projekte, szenarien, zeilen, zone, wahl, reihen.isLoading, reihen.data]);
  if (!modell) return <p className="text-sm text-muted-foreground">Lädt die Preise …</p>;
  const t = modell.kostentafel;
  if (!t) return <p className="text-sm text-muted-foreground">CALC rechnet hier keinen Neubau: keine Kosten.</p>;
  const Zeile = ({ z, fett }: { z: TafelZeile; fett?: boolean }) => (
    <li className={`grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 ${fett ? 'font-medium' : ''}`}>
      <span className="min-w-0">{z.titel}<span className="block text-xs text-muted-foreground">{z.art === 'annahme' ? 'Annahme' : z.art}: {z.quelle}</span></span>
      <span className="tabular-nums">{z.betrag != null ? de(z.betrag) : '–'}</span>
    </li>
  );
  return (
    <div className="space-y-3 text-sm" data-teil="kostentafel">
      <p>{t.stufe} ±{Math.round(t.genauigkeit * 100)} %: CHF {mio(t.band[0])} bis {mio(t.band[1])}, Obergrenze CHF {mio(t.obergrenze)}.
        <span className="text-muted-foreground"> Gewählte Variante, Vorgaben von CALC; wie im PDF.</span></p>
      <ul className="space-y-2">
        {t.stellen.map(z => <Zeile key={z.titel} z={z} />)}
        <Zeile z={{ titel: 'Baukosten wie CALC', betrag: t.summe, art: 'berechnet', quelle: 'CALC YOU LATER, Praxisformel' }} fett />
        <Zeile z={t.reserve} />
        <Zeile z={{ titel: 'Total mit Reserve', betrag: t.total, art: 'berechnet', quelle: 'Baukosten plus Reserve' }} fett />
      </ul>
      <p className={ETIKETT}>Davon</p>
      <ul className="space-y-2">{t.davon.map(z => <Zeile key={z.titel} z={z} />)}</ul>
      {t.zuschlaege.length > 0 && <><p className={`${ETIKETT} text-red-700 dark:text-red-400`}>Risiko, nicht im Total</p><ul className="space-y-2">{t.zuschlaege.map(z => <Zeile key={z.titel} z={z} />)}</ul></>}
      <p className={ETIKETT}>Steuer und Index</p>
      <ul className="space-y-2"><Zeile z={t.mwst} /><Zeile z={t.index} /></ul>
      <p className={ETIKETT}>Nicht enthalten</p>
      <ul className="space-y-2">{t.nichtEnthalten.map(z => <Zeile key={z.titel} z={z} />)}</ul>
    </div>
  );
}
