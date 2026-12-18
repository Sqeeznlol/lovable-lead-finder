import { Seite } from '@/components/rahmen';
import { BILD } from '@/lib/luftbild';
import { Anmeldungen } from '@/components/Anmeldungen';
import { Teams } from '@/components/Teams';
import { AblaufPersonen } from '@/components/calc/AblaufPersonen';
import { AdminSettings } from '@/components/AdminSettings';
import { Protokoll } from '@/components/Protokoll';

/**
 * Der Reiter «Admin» als eine Seite (roter Faden, Paket 11): vorher standen
 * fünf Kästen ohne Kopf untereinander, und nur einer hatte einen Titel.
 * Die Reihenfolge bleibt: wer war von wo da, zuerst.
 */
export function Admin() {
  return (
    <Seite bild={BILD.uebersicht} ueber="Admin" titel="Benutzer, Rollen und System"
           unter="Anmeldungen, Teams, wer in CALC entscheidet, Rollen und Protokoll.">
      <Anmeldungen />
      {/* Wer welchen Kunden sieht -- die Grenze zieht die Datenbank. */}
      <Teams />
      {/* Wer in CALC entscheidet, verschickt und unterschreibt. */}
      <AblaufPersonen />
      <AdminSettings />
      <Protokoll />
    </Seite>
  );
}
