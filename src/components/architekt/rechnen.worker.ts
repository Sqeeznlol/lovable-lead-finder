/**
 * Rechnet die Studie neben der Seite (rechnen.ts startet diesen Programmteil
 * und sagt, warum). Er bekommt einen Auftrag, meldet das Volumen, sobald es
 * steht, danach das Ergebnis mit Grundrissen, und wird dann beendet.
 */
import { auftragRechnen, type Auftrag, type Meldung } from '@/components/architekt/plan';

addEventListener('message', (e: MessageEvent<Auftrag>) => {
  // Im Programmteil neben der Seite geht die Antwort an die Seite; die Typen des Browsers kennen hier nur das Fenster.
  const melden = (m: Meldung) => (self as unknown as { postMessage(antwort: unknown): void }).postMessage(m);
  melden({ ergebnis: auftragRechnen(e.data, z => melden({ ergebnis: z, letzte: false })), letzte: true });
});
