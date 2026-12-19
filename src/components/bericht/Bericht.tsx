import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Loader2, Printer } from 'lucide-react';
import { KNOPF, KNOPF_HAUPT, Leer } from '@/components/rahmen';
import { studieRechnen } from '@/components/architekt/rechnen';
import type { Ergebnis } from '@/components/architekt/plan';
import { grundlageLaden, zielAus } from '@/lib/architekt/studie-daten';
import { hauptvariante } from '@/lib/architekt/studie';
import { reihenLaden } from '@/lib/preis-herleitung';
import { kalkulationLaden, phase, phaseText } from '@/lib/calc-ablauf';
import { berichtModell, DRUCK_NAME, NAME, type Bericht as Modell } from '@/lib/bericht';
import { eingabeAusStudie } from '@/lib/bericht/eingabe';
import { useUrlWert } from '@/hooks/use-url-wert';
import { drucken } from '@/lib/drucken';
import { Seiten } from '@/components/bericht/Seiten';

/**
 * Der Aui-Bericht zu einer Parzelle (`?bericht=<EGRID oder E,N>`, aus CALC mit
 * `&kalkulation=<id>`): Auitekt und CALC als Entwicklungsdossier. Plan in
 * `docs/aui-bericht.md`.
 *
 * Er holt dieselben Grundlagen wie die Studie und rechnet sie neben der Seite
 * (rechnen.ts). Die Bewertung kommt aus `bewerten()`: mit der gespeicherten
 * Kalkulation deren Eingaben, sonst die Vorgaben von CALC; das steht oben.
 *
 * Gedruckt: A4 quer, je Seite ein Blatt, Kopf «Entwicklungsdossier», Fuss mit
 * dem Hinweis der Studie, immer hell. «Aui-Bericht» steht nur auf dem Schirm.
 */
export const DRUCK = `
@page { size: A4 landscape; margin: 12mm 12mm 14mm; }
@media print {
  .dossier { font-size: 10pt; color-scheme: light;
    --background: 0 0% 100%; --foreground: 0 0% 7%; --card: 0 0% 100%; --card-foreground: 0 0% 7%;
    --muted: 0 0% 96%; --muted-foreground: 220 9% 30%; --border: 0 0% 0% / 0.14; --secondary: 0 0% 95%;
    background: white; color: hsl(0 0% 7%); }
  /* Ein Blatt je Seite, fest: 210 mm minus Ränder. Was nicht passt, wird abgeschnitten statt umzubrechen
     (Jury 19. Dezember: 20 Seiten ergaben 33 Blätter, das Deckblatt brach auf zwei). */
  .dossier .dossier-seite { break-after: page; break-inside: avoid; height: 182mm; overflow: hidden; position: relative;
    border-top: 0 !important; padding-top: 0 !important; padding-bottom: 7mm !important; }
  .dossier .dossier-fuss { position: absolute; left: 0; right: 0; bottom: 0; }
  .dossier .dossier-deckblatt .dossier-bild svg { max-height: 125mm; }
  .dossier .dossier-luftbild img { max-height: 55mm; }
  .dossier .dossier-seite:last-child { break-after: auto; }
  .dossier .dossier-seite > * + * { margin-top: 3mm !important; }
  .dossier .space-y-12 > * + * { margin-top: 0 !important; }
  .dossier figure, .dossier tr, .dossier dl > div, .dossier li { break-inside: avoid; }
  .dossier svg { max-height: 105mm; }
  .dossier img { max-height: 150mm; }
  .dossier-fuss { display: flex !important; }
}
`;

type Stand = { schluessel: string } & Ergebnis;

export function Bericht({ wert, onZurueck }: { wert: string; onZurueck: () => void }) {
  const ziel = useMemo(() => zielAus(wert), [wert]);
  const [kalkulationId] = useUrlWert('kalkulation');
  const grundlage = useQuery({ queryKey: ['studie-grundlage', wert], queryFn: ({ signal }) => grundlageLaden(ziel!, signal), enabled: !!ziel, staleTime: 10 * 60 * 1000, retry: false });
  const reihen = useQuery({ queryKey: ['preise-reihen'], queryFn: reihenLaden, staleTime: Infinity });
  const kalkulation = useQuery({ queryKey: ['bericht-kalkulation', kalkulationId], queryFn: () => kalkulationLaden(kalkulationId!), enabled: !!kalkulationId, staleTime: 5 * 60 * 1000, retry: 0 });
  const g = grundlage.data ?? null;
  const zone = g?.zone ?? null;

  const [stand, setStand] = useState<Stand | null>(null);
  const schluessel = `${wert}|${grundlage.dataUpdatedAt}`;
  useEffect(() => {
    if (!g || !zone || zone.bauzone === false) return;
    const name = (z: NonNullable<typeof zone>) => z.abkuerzung ?? z.bezeichnung ?? 'ohne Namen';
    const zonen = g.zonen?.map(z => ({ name: name(z.regeln), anteil: z.anteil, gerechnet: z.regeln === zone, regeln: z.regeln, umriss: z.umriss }));
    return studieRechnen({ lage: g.lage, zone, dazu: [], zonen }, e => setStand({ schluessel, ...e }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- der Schlüssel fasst Ziel und Stand der Daten zusammen
  }, [schluessel]);

  const fertig = stand?.schluessel === schluessel ? stand : null;
  const wartetKalk = !!kalkulationId && kalkulation.isLoading;
  const modell: Modell | null = useMemo(() => {
    if (!fertig?.studie || !zone || reihen.isLoading || wartetKalk) return null;
    const k = kalkulation.data ?? null;
    const ohne = eingabeAusStudie({ studie: fertig.studie, variante: hauptvariante(fertig.studie), zone, reihen: reihen.data ?? null });
    return berichtModell({
      studie: fertig.studie, projekte: fertig.projekte, szenarien: fertig.szenarien,
      eingabe: k ? k.eingaben.eingabe : ohne.eingabe, luecken: k ? [] : ohne.luecken,
      kalkulation: k ? { id: k.id, phase: phaseText(phase(k, [])), stand: new Date(k.geaendert_am).toLocaleDateString('de-CH') } : null,
      datum: new Date(),
    });
  }, [fertig, zone, reihen.isLoading, reihen.data, kalkulation.data, wartetKalk]);

  const kopf = (titel: string, satz?: string) => (
    <div className="space-y-4 print:hidden">
      <button type="button" className={KNOPF} onClick={onZurueck}><ArrowLeft className="h-4 w-4" aria-hidden /> Zurück</button>
      <div className="space-y-1">
        <p className="text-[11px] uppercase tracking-[0.08em] text-muted-foreground">{NAME}</p>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{titel}</h1>
        {satz && <p className="max-w-[70ch] text-[15px] text-muted-foreground">{satz}</p>}
      </div>
    </div>
  );

  if (!ziel || (grundlage.isSuccess && !g)) return <div className="mx-auto max-w-[1200px] space-y-6">{kopf('Hier gibt es keinen Bericht')}<Leer titel="Keine Parzelle gefunden" aktion={{ text: 'Zurück', onClick: onZurueck }}>Den Bericht gibt es, wo es die Studie gibt: in den Kantonen Zürich und Schwyz.</Leer></div>;
  if (grundlage.isError) return <div className="mx-auto max-w-[1200px] space-y-6">{kopf('Die Grundlagen fehlen')}<Leer titel="Der Kanton hat nicht geantwortet." aktion={{ text: 'Nochmals versuchen', onClick: () => void grundlage.refetch() }} /></div>;
  if (g && (!zone || zone.bauzone === false)) return <div className="mx-auto max-w-[1200px] space-y-6">{kopf('Hier wird nicht gebaut')}<Leer titel="Ohne Bauzone kein Bericht." /></div>;
  if (fertig?.fehler) return <div className="mx-auto max-w-[1200px] space-y-6">{kopf('Der Bericht liess sich nicht rechnen', `Technische Meldung: ${fertig.fehler}`)}</div>;
  if (!modell) {
    return (
      <div className="mx-auto max-w-[1200px] space-y-6">
        {kopf(NAME)}
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden /> {g ? 'Rechnet Studie, Bauprojekt und Bewertung …' : 'Holt Vermessung, Zonenplan und Baulinien beim Kanton …'}</p>
      </div>
    );
  }

  const ort = [modell.studie.recht.gemeinde, `Parzelle ${modell.parzellen.join(', ')}`].filter(Boolean).join(' · ');
  const name = `${DRUCK_NAME} ${modell.studie.recht.gemeinde} Parzelle ${modell.parzellen.join(' ')}`;
  const emp = modell.bewertung.empfehlung;
  return (
    <div className="mx-auto max-w-[1200px] space-y-8">
      <style>{DRUCK}</style>
      {kopf(ort, `${modell.kennzahlen[0].wert ?? '–'} Wohnungen${emp != null ? `, Kaufpreisempfehlung CHF ${(emp / 1e6).toLocaleString('de-CH', { maximumFractionDigits: 2, minimumFractionDigits: 2 })} Mio.` : ''}. ${modell.kalkulation ? `Mit der gespeicherten Kalkulation (${modell.kalkulation.phase}).` : 'Ohne gespeicherte Kalkulation: Vorgaben von CALC.'}`)}
      <div className="print:hidden"><button type="button" className={KNOPF_HAUPT} onClick={() => drucken(name)}><Printer className="h-4 w-4" aria-hidden /> Drucken / PDF</button></div>
      <div className="dossier bericht-druck">
        <Seiten b={modell} ort={ort} />
      </div>
    </div>
  );
}
