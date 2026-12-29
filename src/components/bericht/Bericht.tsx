import { useEffect, useMemo, useState } from 'react';
import { AUI_CSS } from './stil';
import { FASSUNGEN, VISUALISIERUNG_IM_BERICHT, type Fassung } from '@/lib/bericht/fassung';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Loader2, Printer } from 'lucide-react';
import { KNOPF, KNOPF_HAUPT, Leer } from '@/components/rahmen';
import { studieRechnen } from '@/components/architekt/rechnen';
import { DAECHER_LAEDT, useUmgebung } from '@/components/architekt/umgebung-am-ort';
import type { Ergebnis } from '@/components/architekt/plan';
import { grundlageLaden, umkreisFuer, zielAus } from '@/lib/architekt/studie-daten';
import { standVon } from '@/lib/architekt/projekt/stand';
import { baurecht } from '@/lib/architekt/baurecht';
import { bauweiseZuerich } from '@/lib/architekt/zuerich-q';
import { kernzoneLesen, kernzoneWarnung, neubauGesperrt } from '@/lib/architekt/schutz';
import { reihenLaden } from '@/lib/preis-herleitung';
import { kalkulationLaden, phase, phaseText } from '@/lib/calc-ablauf';
import { berichtModell, DRUCK_NAME, NAME, type Bericht as Modell } from '@/lib/bericht';
import { berichtAusfall, berichtLuecken, ohneHausGruende } from '@/lib/bericht/ausfall';
import { eingabeAusStudie } from '@/lib/bericht/eingabe';
import { useUrlSetzen, useUrlWert } from '@/hooks/use-url-wert';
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
  const urlSetzen = useUrlSetzen();
  const [kalkulationId] = useUrlWert('kalkulation');
  // Die in der Studie gewählte Variante; ohne sie die empfohlene (stand.ts).
  const [wahl] = useUrlWert('variante');
  // Das gemeinsame Projekt mit Nachbarn wie in der Studie: bis zum 28. Dezember 2026 druckte der Bericht dann die Hauptparzelle allein, ein
  // anderes Haus als das auf dem Schirm.
  const [dazuWert] = useUrlWert('dazu', '');
  const dazu = useMemo(() => (dazuWert ?? '').split(',').map(x => x.trim()).filter(Boolean), [dazuWert]);
  const [fassungWert, setFassung] = useUrlWert('fassung');
  const fassung: Fassung = fassungWert === 'verkauf' || fassungWert === 'nachweise' ? fassungWert : 'investoren';
  // Projektname (Jury 19. Dezember: «Kloten» ist kein Name); ohne Namen Ort und Parzelle.
  const [projektname, setProjektname] = useUrlWert('name');
  const grundlage = useQuery({ queryKey: ['studie-grundlage', wert], queryFn: ({ signal }) => grundlageLaden(ziel!, signal), enabled: !!ziel, staleTime: 10 * 60 * 1000, retry: false });
  const reihen = useQuery({ queryKey: ['preise-reihen'], queryFn: reihenLaden, staleTime: Infinity });
  const kalkulation = useQuery({ queryKey: ['bericht-kalkulation', kalkulationId], queryFn: () => kalkulationLaden(kalkulationId!), enabled: !!kalkulationId, staleTime: 5 * 60 * 1000, retry: 0 });
  const g = grundlage.data ?? null;
  const zone = g?.zone ?? null;

  // Dieselbe Umgebung und dieselben gemessenen Nachbarn wie die Studie (Studie.tsx): derselbe Auftrag, also ihr Ergebnis ohne neue Rechnung.
  const weit = useMemo(() => (g ? umkreisFuer(g.lage, dazu) : null), [g, dazu]);
  const weiter = useQuery({ queryKey: ['studie-grundlage', wert, weit], queryFn: ({ signal }) => grundlageLaden(ziel!, signal, weit!), enabled: !!ziel && !!g && zone?.bauzone !== false && weit != null, staleTime: 10 * 60 * 1000, retry: false });
  const lageFuer = weit == null || weiter.isError ? g?.lage ?? null : weiter.data?.lage ?? null;
  const nachbarn = useUmgebung(g && zone && zone.bauzone !== false ? g.lage : null, dazu);

  // Bezeichnetes Gebäude (Bergstrasse 12 in Stäfa, 25. Dezember): der Bericht zeichnete den Neubau mit Attika, den die
  // Kernzone nicht zulässt. Ein Bericht über ein Haus, das niemand bauen darf, geht nie hinaus und wird nicht gerechnet: die
  // Sperre steht, sobald Zone und Festlegungen da sind, ohne die Dächer der Nachbarn.
  const kern = useMemo(() => (g && zone ? kernzoneLesen(baurecht(zone, g.lage.kanton ?? 'ZH', zone.gemeinde), g.lage) : null), [g, zone]), gesperrt = !!kern && neubauGesperrt(kern);

  const [stand, setStand] = useState<Stand | null>(null);
  const schluessel = `${wert}|${dazu.join(',')}|${weit ?? ''}|${grundlage.dataUpdatedAt}|${nachbarn.stand}`;
  useEffect(() => {
    if (!g || !zone || zone.bauzone === false || !lageFuer || nachbarn.laedt || gesperrt || bauweiseZuerich(zone.abkuerzung, zone.gemeinde)) return;
    const name = (z: NonNullable<typeof zone>) => z.abkuerzung ?? z.bezeichnung ?? 'ohne Namen';
    const zonen = g.zonen?.map(z => ({ name: name(z.regeln), anteil: z.anteil, gerechnet: z.regeln === zone, regeln: z.regeln, umriss: z.umriss }));
    return studieRechnen({ lage: lageFuer, zone, dazu, zonen, umgebung: nachbarn.umgebung }, e => setStand({ schluessel, ...e }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- der Schlüssel fasst Ziel und Stand der Daten zusammen
  }, [schluessel, lageFuer, nachbarn.laedt, gesperrt]);

  const fertig = stand?.schluessel === schluessel ? stand : null;
  const wartetKalk = !!kalkulationId && kalkulation.isLoading;
  // Fehlt eine Abfrage des Kantons, die das Haus bestimmt, oder gibt es keines, entsteht kein Blatt und keine Kaufpreisempfehlung.
  const ausfall = fertig?.studie ? berichtAusfall(fertig.studie) : null, ohneHaus = !!fertig?.studie && !standVon(fertig, wahl)?.variante;
  const modell: Modell | null = useMemo(() => {
    if (!fertig?.studie || !zone || gesperrt || ausfall || ohneHaus || reihen.isLoading || wartetKalk) return null;
    const k = kalkulation.data ?? null;
    const ohne = eingabeAusStudie({ studie: fertig.studie, variante: standVon(fertig, wahl)?.variante ?? null, zone, reihen: reihen.data ?? null });
    return berichtModell({
      wahl,
      studie: fertig.studie, projekte: fertig.projekte, szenarien: fertig.szenarien, zeilen: fertig.zeilen,
      eingabe: k ? k.eingaben.eingabe : ohne.eingabe, luecken: [...(fertig.hausform.gemessen ? [] : [fertig.hausform.satz]), ...(k ? [] : ohne.luecken),
        ...(k && fertig.studie.dazu.length ? [`Gezeichnet ist das gemeinsame Projekt mit ${fertig.studie.dazu.length > 1 ? 'den Parzellen' : 'Parzelle'} ${fertig.studie.dazu.join(', ')}; die Zahlen aus CALC sind die der gespeicherten Kalkulation.`] : [])],
      kalkulation: k ? { id: k.id, phase: phaseText(phase(k, [])), stand: new Date(k.geaendert_am).toLocaleDateString('de-CH'), preisFreigegeben: k.zustand === 'angebot' || k.zustand === 'gesendet' } : null,
      datum: new Date(),
    });
  }, [fertig, zone, reihen.isLoading, reihen.data, kalkulation.data, wartetKalk, wahl, gesperrt, ausfall, ohneHaus]);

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
  // In den Quartiererhaltungszonen der Stadt Zürich zeichnet der Bericht das Haus noch nicht: er bestand aus leeren Blättern neben einer
  // Kaufpreisempfehlung (Abnahme vom 25. Dezember). Wer die Adresse direkt öffnet, liest es hier.
  if (zone && bauweiseZuerich(zone.abkuerzung, zone.gemeinde)) {
    return (
      <div className="mx-auto max-w-[1200px] space-y-6">
        {kopf('Hier gibt es noch keinen Bericht', 'In den Quartiererhaltungszonen der Stadt Zürich zeichnet der Aui-Bericht das Haus noch nicht. Lageplan, Schnitt und Grundrisse stehen im Auitekt.')}
        <button type="button" className={KNOPF} onClick={() => urlSetzen({ bericht: null, studie: wert })}>Auitekt</button>
      </div>
    );
  }
  if (kern && gesperrt) {
    return (
      <div className="mx-auto max-w-[1200px] space-y-6">
        {kopf('Hier ist kein freier Neubau zugelassen', kernzoneWarnung(kern))}
        <Leer titel="Darum gibt es für diese Parzelle noch keinen Bericht." aktion={{ text: 'Zurück', onClick: onZurueck }}>Die zulässigen Wege, Erhalt mit Umbau oder Ersatz im bisherigen Profil, stehen im Auitekt.</Leer>
      </div>
    );
  }
  if (ausfall) {
    return (
      <div className="mx-auto max-w-[1200px] space-y-6" data-teil="bericht-ausfall">
        {kopf(ausfall)}
        <Leer titel="Ohne diese Angaben gibt es keinen Bericht." aktion={{ text: grundlage.isFetching ? 'Lädt …' : 'Nochmals laden', onClick: () => void grundlage.refetch() }}>Der Dienst des Kantons hat nicht geantwortet. Ob und wie gross hier gebaut werden kann, ist damit nicht gerechnet, auch kein Preis.</Leer>
      </div>
    );
  }
  if (ohneHaus && fertig?.studie) {
    return (
      <div className="mx-auto max-w-[1200px] space-y-6" data-teil="bericht-ohne-haus">
        {kopf('Hier lässt die Studie kein Haus zu')}
        <Leer titel="Darum gibt es für diese Parzelle keinen Bericht." aktion={{ text: 'Auitekt', onClick: () => urlSetzen({ bericht: null, studie: wert }) }}>{ohneHausGruende(fertig.studie).join(' ')}</Leer>
      </div>
    );
  }
  if (!modell) {
    return (
      <div className="mx-auto max-w-[1200px] space-y-6">
        {kopf(NAME)}
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden /> {nachbarn.laedt ? DAECHER_LAEDT : g ? 'Rechnet Studie, Bauprojekt und Bewertung …' : 'Holt Vermessung, Zonenplan und Baulinien beim Kanton …'}</p>
      </div>
    );
  }

  const ort = [modell.studie.recht.gemeinde, `Parzelle ${modell.parzellen.join(', ')}`].filter(Boolean).join(' · ');
  const name = `Aui ${DRUCK_NAME} ${FASSUNGEN[fassung]} ${projektname || modell.studie.recht.gemeinde} Parzelle ${modell.parzellen.join(' ')}${modell.kalkulation ? '' : ' Entwurf'}`;
  const emp = modell.ohnePreis ? null : modell.bewertung.empfehlung, luecken = berichtLuecken(modell.studie);
  return (
    <div className="mx-auto max-w-[1200px] space-y-6">
      <style>{AUI_CSS}</style>
      {kopf(ort, `${modell.kennzahlen[0].wert ?? '–'} Wohnungen${emp != null ? `, Kaufpreisempfehlung CHF ${(emp / 1e6).toLocaleString('de-CH', { maximumFractionDigits: 2, minimumFractionDigits: 2 })} Mio.` : '.'} ${modell.kalkulation ? `Mit der gespeicherten Kalkulation (${modell.kalkulation.phase}).` : 'Ohne gespeicherte Kalkulation: Vorgaben von CALC.'}`)}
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
      {nachbarn.ausfall && fertig?.hausform && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground print:hidden" data-teil="ohne-umgebung">
          <p>{nachbarn.ausfall} {fertig.hausform.satz}</p>
          <button type="button" className={KNOPF} onClick={nachbarn.nochmals}>Nochmals messen</button>
        </div>
      )}
      {luecken.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground print:hidden" data-teil="bericht-luecken">
          <p>{luecken.join(' ')}</p>
          <button type="button" className={KNOPF} onClick={() => void grundlage.refetch()} disabled={grundlage.isFetching}>{grundlage.isFetching ? 'Lädt …' : 'Nochmals laden'}</button>
        </div>
      )}
      {!modell.kalkulation && <p className="text-sm text-muted-foreground print:hidden">Ohne gespeicherte Kalkulation ist der Bericht ein Entwurf. Zum Abgeben aus CALC öffnen.</p>}
      <div className="aui bericht-druck">
        <Seiten b={modell} ort={ort} fassung={fassung} bilder={bilder} projektname={projektname} />
      </div>
    </div>
  );
}
