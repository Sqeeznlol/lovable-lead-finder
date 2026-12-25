import { useEffect, useMemo, useState } from 'react';
import { AUI_CSS } from './stil';
import { FASSUNGEN, VISUALISIERUNG_IM_BERICHT, type Fassung } from '@/lib/bericht/fassung';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Loader2, Printer } from 'lucide-react';
import { KNOPF, KNOPF_HAUPT, Leer } from '@/components/rahmen';
import { studieRechnen } from '@/components/architekt/rechnen';
import type { Ergebnis } from '@/components/architekt/plan';
import { grundlageLaden, zielAus } from '@/lib/architekt/studie-daten';
import { hauptvariante } from '@/lib/architekt/studie';
import { kernzoneLesen, kernzoneWarnung, neubauGesperrt } from '@/lib/architekt/schutz';
import { reihenLaden } from '@/lib/preis-herleitung';
import { kalkulationLaden, phase, phaseText } from '@/lib/calc-ablauf';
import { berichtModell, DRUCK_NAME, NAME, type Bericht as Modell } from '@/lib/bericht';
import { eingabeAusStudie } from '@/lib/bericht/eingabe';
import { useUrlWert } from '@/hooks/use-url-wert';
import { drucken } from '@/lib/drucken';
import { Seiten, type BerichtBilder } from '@/components/bericht/Seiten';

/**
 * Der Aui-Bericht zu einer Parzelle (`?bericht=<EGRID oder E,N>`, aus CALC mit
 * `&kalkulation=<id>`, Fassung mit `&fassung=verkauf`): Auitekt und CALC im Aui-Stil
 * (docs/aui-marke.md). Plan in `docs/aui-bericht.md`.
 *
 * Er holt dieselben Grundlagen wie die Studie und rechnet sie neben der Seite
 * (rechnen.ts). Die Bewertung kommt aus `bewerten()`: mit der gespeicherten
 * Kalkulation deren Eingaben, sonst die Vorgaben von CALC; das steht oben.
 *
 * Gedruckt: A4 quer, je Blatt genau eine Seite, Wortzeichen «aui» im Kopf,
 * Fuss «Studie, ersetzt kein Baugesuch», immer hell. «Aui-Bericht» steht nur auf dem Schirm.
 */

type Stand = { schluessel: string } & Ergebnis;

export function Bericht({ wert, onZurueck }: { wert: string; onZurueck: () => void }) {
  const ziel = useMemo(() => zielAus(wert), [wert]);
  const [kalkulationId] = useUrlWert('kalkulation');
  const [fassungWert, setFassung] = useUrlWert('fassung');
  const fassung: Fassung = fassungWert === 'verkauf' || fassungWert === 'nachweise' ? fassungWert : 'investoren';
  // Projektname (Jury 19. Dezember: «Kloten» ist kein Name); ohne Namen Ort und Parzelle.
  const [projektname, setProjektname] = useUrlWert('name');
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
      kalkulation: k ? { id: k.id, phase: phaseText(phase(k, [])), stand: new Date(k.geaendert_am).toLocaleDateString('de-CH'), preisFreigegeben: k.zustand === 'angebot' || k.zustand === 'gesendet' } : null,
      datum: new Date(),
    });
  }, [fertig, zone, reihen.isLoading, reihen.data, kalkulation.data, wartetKalk]);

  // Die Visualisierung des Projekts (src/lib/architekt/visualisierung/), nur mit VISUALISIERUNG_IM_BERICHT;
  // bis sie fertig ist (oder wenn das Gerät kein WebGL hat), stehen Axonometrie und Luftbild da.
  const [bilder, setBilder] = useState<BerichtBilder>({});
  useEffect(() => {
    const p = modell?.projekt, v = modell?.variante;
    if (!VISUALISIERUNG_IM_BERICHT || !p || !v) return;
    let aus = false; const urls: string[] = [];
    void (async () => {
      try {
        const { visualisierungBilder } = await import('@/lib/architekt/visualisierung/bilder');
        const fertig = await visualisierungBilder({ projekt: p, variante: v }, { breite: 2000 });
        if (aus) return;
        const neu: BerichtBilder = {};
        for (const x of fertig) { const u = URL.createObjectURL(x.png); urls.push(u); neu[x.art] = u; }
        setBilder(neu);
      } catch { /* ohne WebGL bleiben Axonometrie und Luftbild */ }
    })();
    return () => { aus = true; urls.forEach(u => URL.revokeObjectURL(u)); setBilder({}); };
  }, [modell?.projekt, modell?.variante]);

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
  // Bezeichnetes Gebäude (Bergstrasse 12 in Stäfa, 25. Dezember): der Bericht zeichnete den Neubau mit Attika, den die
  // Kernzone nicht zulässt. Ein Bericht über ein Haus, das niemand bauen darf, geht nie hinaus.
  const kern = fertig?.studie && g ? kernzoneLesen(fertig.studie.recht, g.lage) : null;
  if (kern && neubauGesperrt(kern)) {
    return (
      <div className="mx-auto max-w-[1200px] space-y-6">
        {kopf('Hier ist kein freier Neubau zugelassen', kernzoneWarnung(kern)?.split(' Der Neubau nach')[0])}
        <Leer titel="Darum gibt es für diese Parzelle noch keinen Bericht." aktion={{ text: 'Zurück', onClick: onZurueck }}>Die zulässigen Wege, Erhalt mit Umbau oder Ersatz im bisherigen Profil, stehen im Auitekt.</Leer>
      </div>
    );
  }
  if (!modell) {
    return (
      <div className="mx-auto max-w-[1200px] space-y-6">
        {kopf(NAME)}
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden /> {g ? 'Rechnet Studie, Bauprojekt und Bewertung …' : 'Holt Vermessung, Zonenplan und Baulinien beim Kanton …'}</p>
      </div>
    );
  }

  const ort = [modell.studie.recht.gemeinde, `Parzelle ${modell.parzellen.join(', ')}`].filter(Boolean).join(' · ');
  const name = `Aui ${DRUCK_NAME} ${FASSUNGEN[fassung]} ${projektname || modell.studie.recht.gemeinde} Parzelle ${modell.parzellen.join(' ')}${modell.kalkulation ? '' : ' Entwurf'}`;
  const emp = modell.bewertung.empfehlung;
  return (
    <div className="mx-auto max-w-[1200px] space-y-6">
      <style>{AUI_CSS}</style>
      {kopf(ort, `${modell.kennzahlen[0].wert ?? '–'} Wohnungen${emp != null ? `, Kaufpreisempfehlung CHF ${(emp / 1e6).toLocaleString('de-CH', { maximumFractionDigits: 2, minimumFractionDigits: 2 })} Mio.` : ''}. ${modell.kalkulation ? `Mit der gespeicherten Kalkulation (${modell.kalkulation.phase}).` : 'Ohne gespeicherte Kalkulation: Vorgaben von CALC.'}`)}
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <div role="group" aria-label="Fassung" className="inline-flex rounded-md border p-0.5">
          {(Object.keys(FASSUNGEN) as Fassung[]).map(f => (
            <button key={f} type="button" aria-pressed={fassung === f} onClick={() => setFassung(f === 'investoren' ? null : f)}
              className={`min-h-[44px] rounded px-4 text-sm ${fassung === f ? 'bg-foreground text-background' : 'text-muted-foreground'}`}>{FASSUNGEN[f]}</button>
          ))}
        </div>
        <label className="flex min-w-0 flex-1 items-center gap-2 text-sm sm:max-w-xs"><span className="shrink-0 text-muted-foreground">Projektname</span>
          <input value={projektname ?? ''} onChange={e => setProjektname(e.target.value || null)} placeholder={modell.studie.recht.gemeinde}
            className="min-h-11 w-full min-w-0 rounded-[3px] border bg-background px-3 text-base" /></label>
        {/* Ohne gespeicherte Kalkulation druckt der Bericht als Entwurf: jedes Blatt trägt das Wort (Jury 19. Dezember). */}
        <button type="button" className={KNOPF_HAUPT} onClick={() => drucken(name)}><Printer className="h-4 w-4" aria-hidden /> {modell.kalkulation ? 'Drucken / PDF' : 'Entwurf drucken'}</button>
      </div>
      {!modell.kalkulation && <p className="text-sm text-muted-foreground print:hidden">Ohne gespeicherte Kalkulation ist der Bericht ein Entwurf. Zum Abgeben aus CALC öffnen.</p>}
      <div className="aui bericht-druck">
        <Seiten b={modell} ort={ort} fassung={fassung} bilder={bilder} projektname={projektname} />
      </div>
    </div>
  );
}
