import { useEffect, useState } from 'react';
import { Download, ImageIcon } from 'lucide-react';
import { KNOPF } from '@/components/rahmen';
import type { Bauprojekt } from '@/lib/architekt/projekt/typen';
import type { Ort } from '@/lib/architekt/projekt/ort';
import type { WandArt } from '@/lib/architekt/projekt/wand';
import type { Variante } from '@/lib/architekt/typen';
import { UNTERSCHRIFT, VIS_QUELLEN, materialAusWand, type BildArt } from '@/lib/architekt/visualisierung/plan';

/**
 * Die Tafel «Visualisierung» unter dem Bauprojekt: drei Bilder aus dem
 * Projekt (Garten auf Augenhöhe, Vogelschau, Abendlicht), als PNG zum
 * Herunterladen. Erstellt wird erst auf Knopfdruck: Three.js und das
 * Luftbild kommen nur dann (bilder.ts, dynamisch geladen), und auf dem
 * iPhone soll die Studie nicht warten, bis drei Bilder gezeichnet sind.
 */
const ETIKETT = 'text-[11px] uppercase tracking-wide text-muted-foreground';
const TAFEL = 'rounded-[3px] border bg-card';
const WAND: { art: WandArt; titel: string }[] = [
  { art: 'putz', titel: 'Putz hell, Sockel Naturstein' },
  { art: 'holz', titel: 'Holz' },
  { art: 'klinker', titel: 'Klinker' },
];

interface Bild { art: BildArt; titel: string; url: string; sonne: string }

const uhr = (iso: string) => new Date(iso).toLocaleString('de-CH', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Zurich' });

export function Visualisierung({ projekt, variante, name }: { projekt: Bauprojekt; variante: Pick<Variante, 'baufeld'> & { ort?: Ort }; name: string }) {
  const [tag, setTag] = useState('2026-09-15');
  const [uhrzeit, setUhrzeit] = useState('15:00');
  const [material, setMaterial] = useState<WandArt>(materialAusWand(projekt.wand));
  const [bilder, setBilder] = useState<Bild[]>([]);
  const [laeuft, setLaeuft] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);

  // Die Adressen der Bilder freigeben, wenn neue kommen oder die Tafel geht.
  useEffect(() => () => bilder.forEach(b => URL.revokeObjectURL(b.url)), [bilder]);

  const erstellen = async () => {
    setLaeuft('Wird gezeichnet …'); setFehler(null);
    try {
      const { visualisierungBilder } = await import('@/lib/architekt/visualisierung/bilder');
      const aus = await visualisierungBilder({ projekt, variante }, {
        tag, uhrzeit, material,
        breite: window.innerWidth < 1024 ? 1200 : 1600,
        fortschritt: (f, v) => setLaeuft(`Bild ${f} von ${v} fertig …`),
      });
      setBilder(aus.map(b => ({ art: b.art, titel: b.titel, sonne: b.sonne, url: URL.createObjectURL(b.png) })));
    } catch (x) {
      setFehler(`Die Bilder liessen sich auf diesem Gerät nicht zeichnen (${x instanceof Error ? x.message : String(x)}).`);
    } finally { setLaeuft(null); }
  };

  const datei = (b: Bild) => `${name.replace(/Auitekt/g, 'Projektstudie')} ${b.titel}.png`;

  return (
    <div className={`${TAFEL} space-y-3 p-3 sm:p-4`}>
      <p className={ETIKETT}>Visualisierung</p>
      <p className="text-sm text-muted-foreground">Drei Bilder aus dem Projekt: die Häuser aus den Plänen in echtem Mass, die Sonne für diesen Ort, Datum und Uhrzeit, das Luftbild des Bundes darunter.</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 print:hidden">
        <label className="space-y-1 text-sm"><span className={ETIKETT}>Datum</span>
          <input type="date" value={tag} onChange={e => setTag(e.target.value)} className="block min-h-11 w-full rounded-[3px] border bg-background px-3 text-base" /></label>
        <label className="space-y-1 text-sm"><span className={ETIKETT}>Uhrzeit</span>
          <input type="time" value={uhrzeit} onChange={e => setUhrzeit(e.target.value)} className="block min-h-11 w-full rounded-[3px] border bg-background px-3 text-base" /></label>
        <label className="space-y-1 text-sm"><span className={ETIKETT}>Aussenwand</span>
          <select value={material} onChange={e => setMaterial(e.target.value as WandArt)} className="block min-h-11 w-full rounded-[3px] border bg-background px-3 text-base">
            {WAND.map(w => <option key={w.art} value={w.art}>{w.titel}</option>)}
          </select></label>
      </div>
      <div className="print:hidden">
        <button type="button" className={KNOPF} onClick={erstellen} disabled={!!laeuft}><ImageIcon className="h-4 w-4" aria-hidden /> {laeuft ?? (bilder.length ? 'Neu zeichnen' : 'Bilder erstellen')}</button>
      </div>
      {fehler && <p className="text-sm text-destructive">{fehler}</p>}
      {bilder.length > 0 && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {bilder.map((b, i) => (
            <figure key={b.art} className={`min-w-0 space-y-1.5 ${i === 0 ? 'lg:col-span-2' : ''}`}>
              <img src={b.url} alt={`${b.titel}: ${UNTERSCHRIFT}`} className="w-full rounded-[3px] border" />
              <figcaption className="flex flex-wrap items-baseline gap-x-3 text-sm">
                <span className="font-medium">{b.titel}</span>
                <span className="text-muted-foreground">{UNTERSCHRIFT}. Sonne am {uhr(b.sonne)}.</span>
                <a href={b.url} download={datei(b)} className="ml-auto inline-flex min-h-11 items-center gap-1 underline-offset-2 hover:underline print:hidden"><Download className="h-4 w-4" aria-hidden /> PNG</a>
              </figcaption>
            </figure>
          ))}
        </div>
      )}
      <p className="text-xs text-muted-foreground">{VIS_QUELLEN.join(' · ')}.</p>
    </div>
  );
}
