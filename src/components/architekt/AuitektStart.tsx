import { useEffect, useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import { Seite } from '@/components/rahmen';
import { useUrlWert } from '@/hooks/use-url-wert';
import { BILD } from '@/lib/luftbild';
import { adressVorschlaege, type Vorschlag } from '@/lib/ortsabfrage';
import { studieWert } from '@/components/architekt/adresse';

/**
 * Der Reiter «Auitekt» (18. Dezember, Julian: «wo finde ich auitekt»): bis
 * dahin führte nur ein Knopf in CALC und in der Objektansicht hinein. Hier
 * genügt eine Adresse oder eine EGRID; der Auitekt öffnet sich wie aus
 * CALC (`?studie=`), «Zurück» führt hierher zurück.
 *
 * Die Adressen kommen vom Bund mit dem Gebäuderegister als zweiter Quelle
 * (lib/adresssuche.ts); geöffnet wird am Punkt der Adresse, der Auitekt
 * holt die Parzelle dort beim Kanton. Die Datenbank wird nicht gefragt.
 */
const EGRID = /^CH[0-9A-Z]{10,14}$/i;

export function AuitektStart() {
  const [, setStudie] = useUrlWert('studie');
  const [wort, setWort] = useState('');
  const [vorschlaege, setVorschlaege] = useState<Vorschlag[]>([]);
  const [stand, setStand] = useState<'still' | 'sucht' | 'nichts' | 'fehler'>('still');

  useEffect(() => {
    const s = wort.trim();
    if (EGRID.test(s) || s.length < 4) { setVorschlaege([]); setStand('still'); return; }
    let aus = false;
    // Erst tippen lassen, dann fragen: sonst eine Abfrage je Zeichen.
    const zeit = setTimeout(() => {
      setStand('sucht');
      adressVorschlaege(s)
        .then(v => { if (!aus) { setVorschlaege(v); setStand(v.length ? 'still' : 'nichts'); } })
        .catch(() => { if (!aus) { setVorschlaege([]); setStand('fehler'); } });
    }, 300);
    return () => { aus = true; clearTimeout(zeit); };
  }, [wort]);

  const oeffnen = (wert: string | null) => { if (wert) setStudie(wert); };
  const egrid = EGRID.test(wort.trim()) ? wort.trim().toUpperCase() : null;

  return (
    <Seite bild={BILD.calc} titel="Auitekt"
      unter="Für jede Parzelle im Kanton Zürich und in Lachen SZ: Baurecht, Baufeld, die Häuser, die Platz haben, Lageplan und Schnitt. Als PDF zu drucken.">
      <form className="max-w-2xl space-y-2" onSubmit={e => { e.preventDefault(); oeffnen(egrid ?? (vorschlaege[0] ? studieWert({ punkt: [vorschlaege[0].e, vorschlaege[0].n] }) : null)); }}>
        <label htmlFor="auitekt-adresse" className="text-sm text-muted-foreground">Adresse oder EGRID</label>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input id="auitekt-adresse" type="search" inputMode="search" autoComplete="off" enterKeyHint="go" value={wort} onChange={e => setWort(e.target.value)}
                 placeholder="Neubrunnenstrasse 15, Kloten"
                 className="h-12 w-full rounded-[3px] border bg-card pl-9 pr-10 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          {stand === 'sucht' && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-label="Sucht" />}
        </div>
        {egrid && (
          <ul className="divide-y rounded-[3px] border bg-card">
            <li><button type="submit" className="flex min-h-11 w-full items-center px-4 py-2 text-left text-[15px]">Parzelle mit EGRID {egrid} öffnen</button></li>
          </ul>
        )}
        {vorschlaege.length > 0 && (
          <ul className="divide-y rounded-[3px] border bg-card">
            {vorschlaege.map(v => (
              <li key={`${v.e},${v.n},${v.label}`}>
                <button type="button" className="flex min-h-11 w-full items-center px-4 py-2 text-left text-[15px]" onClick={() => oeffnen(studieWert({ punkt: [v.e, v.n] }))}>{v.label}</button>
              </li>
            ))}
          </ul>
        )}
        {stand === 'nichts' && <p className="text-sm text-muted-foreground">Keine Adresse gefunden. Mit Hausnummer und Ort geht es am sichersten.</p>}
        {stand === 'fehler' && <p className="text-sm text-muted-foreground">Die Adresssuche des Bundes antwortet nicht. Mit der EGRID geht es auch.</p>}
      </form>
      <p className="max-w-2xl text-sm text-muted-foreground">
        Den Auitekt gibt es auch in CALC unter dem Ergebnis und in der Objektansicht einer Parzelle, jeweils mit dem Knopf «Auitekt».
      </p>
    </Seite>
  );
}
