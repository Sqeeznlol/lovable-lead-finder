/**
 * Entwurfsgrundlage (24. Dezember, Julian: «richtig wäre die Form anpassen an Land, BZO, was machbar ist, welche
 * Form, welche Nachbarn, was für Gestaltungsplan gilt, wie sehen Nachbarn aus»). Drei Prüffälle, Lage aus den
 * Fixtures, Nachbarn aus den Messungen von swissBUILDINGS3D (umgebung/*.json).
 *
 * Gestaltungsplan am 24. Dezember 2026 nachgesehen, nicht aus dem Programm übernommen:
 *  - Stäfa CH240876779234: ÖREB-Auszug ZH (maps.zh.ch/oereb/v2) betroffen nur Grundnutzung, überlagernd
 *    «Bezeichnete Gebäude», «Kernzonenplan» (in Kraft und mit Vorwirkung), Lärm. Kein Gestaltungsplan; «QP Kronen»
 *    und eine projektierte Gestaltungsplanpflicht liegen in 30 m, nicht auf der Parzelle.
 *  - Kloten CH510508087723: überlagernd Arealüberbauung zulässig, Wohnanteil, Parkplatzbedarf; kein Gestaltungsplan.
 *  - Lachen CH667853931522: ÖREB Schwyz, Thema «Sondernutzungsplanung» nicht betroffen.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { regelnAusZh } from '@/lib/machbarkeit-daten';
import { baurecht } from '@/lib/architekt/baurecht';
import { variante } from '@/lib/architekt/volumen';
import { kernzoneLesen } from '@/lib/architekt/schutz';
import { umgebungMessen, type UmgebungRoh } from '@/lib/architekt/umgebung';
import { entwurfsgrundlage } from '@/lib/architekt/grundlage';
import { oerebSzLesen } from '@/lib/architekt/oereb-sz';
import type { Lage, Variante } from '@/lib/architekt/typen';
import type { ZonenRegeln } from '@/lib/machbarkeit';

const lies = <T,>(...p: string[]) => JSON.parse(readFileSync(join(__dirname, ...p), 'utf8')) as T;
const ortVon = (v: ReturnType<typeof variante>) => ('ort' in v ? (v as Variante).ort ?? null : null);

function zh(fall: string, umg: string, ohne: number[] = []) {
  const f = lies<{ zone: Record<string, unknown>; lage: Lage }>('faelle', `${fall}.json`);
  const recht = baurecht(regelnAusZh(f.zone), 'ZH');
  return entwurfsgrundlage({ lage: f.lage, recht, ort: ortVon(variante(f.lage, recht, 'realistisch')), kern: kernzoneLesen(recht, f.lage), umgebung: umgebungMessen(lies<UmgebungRoh>('umgebung', `${umg}.json`), ohne) });
}

describe('Entwurfsgrundlage', () => {
  it('Stäfa, Bergstrasse 12: Hang, Kernzonenplan, Dach nach Art. 8 und 31, kein Gestaltungsplan, Nachbarn mit Steildach', () => {
    const g = zh('staefa-bergstrasse-12', 'staefa', [76957]);
    expect(g.land).toMatchObject({ flaeche: 841, falllinie: 'Süden', sonneMittag: 'Süden' });
    expect(g.land.gefaelle).toBeGreaterThan(5);
    expect(g.land.boden.gebaeude).toBeGreaterThan(107);
    expect(g.land.boden.gebaeude).toBeLessThan(110);
    expect(g.recht.kuerzel).toBe('KA');
    expect(g.recht.gestaltung.map(r => r.fundstelle)).toEqual(['Art. 8 Abs. 2 (S. 13)', 'Art. 8 Abs. 3 (S. 13)', 'Art. 8 Abs. 4 (S. 13)', 'Art. 8 Abs. 5 (S. 14)', 'Art. 8 Abs. 6 (S. 14)', 'Art. 31 Abs. 1 (S. 23)', 'Art. 31 Abs. 2 (S. 23)']);
    expect(g.recht.gestaltungStufe).toBe('eingelesen');
    expect(g.recht.kernzonenplan.join(' ')).toMatch(/Bezeichnete Gebäude/);
    expect(g.recht.vorwirkung).toHaveLength(1);
    expect(g.plan).toMatchObject({ gilt: false, eintraege: [] });
    // Ohne das Haus selbst (EGID 76957): 38 Hauptbauten, geneigte Dächer in der Mehrheit.
    expect(g.nachbarn.gemessen).toBe('swissBUILDINGS3D');
    expect(g.nachbarn.anzahl).toBe(38);
    expect(g.nachbarn.dachformen.Satteldach).toBe(14);
    expect((g.nachbarn.dachformen.Flachdach ?? 0)).toBeLessThan(g.nachbarn.anzahl / 4);
    expect(g.schritte.map(x => x.titel)).toEqual(['Land', 'Recht', 'Gestaltungsplan', 'Nachbarn']);
    expect(g.schritte[1].satz).toMatch(/Art\. 8 Abs\. 2, S\. 13/);
    for (const x of g.schritte) expect(x.quelle.length).toBeGreaterThan(10);
  }, 30_000);

  it('Kloten, Lindengartenstrasse 6: eben, keine Gestaltungsvorschrift eingelesen, kein Gestaltungsplan', () => {
    const g = zh('kloten-lindengartenstrasse-6', 'kloten');
    expect(g.land.flaeche).toBe(866);
    expect(g.land.gefaelle).toBeLessThan(3);
    expect(g.recht).toMatchObject({ kuerzel: 'WG4', gestaltung: [], gestaltungStufe: 'nicht eingelesen' });
    expect(g.schritte[1].satz).toMatch(/nicht eingelesen/);
    expect(g.plan.gilt).toBe(false);
    expect(g.nachbarn.anzahl).toBe(22);
  });

  it('Lachen 151: Sondernutzungsplanung laut ÖREB Schwyz nicht betroffen', () => {
    const f = lies<{ zonen: { regeln: ZonenRegeln }[]; lage: Lage }>('faelle', 'lachen-zuercherstrasse-16.json');
    const recht = baurecht(f.zonen[0].regeln, 'SZ', 'Lachen');
    const g = entwurfsgrundlage({ lage: f.lage, recht, ort: ortVon(variante(f.lage, recht, 'realistisch')), kern: kernzoneLesen(recht, f.lage), umgebung: umgebungMessen(lies<UmgebungRoh>('umgebung', 'lachen.json')), oerebSz: oerebSzLesen(lies('oereb', 'lachen-151.json')) });
    expect(g.land.flaeche).toBe(6820);
    expect(g.plan.gilt).toBe(false);
    expect(g.plan.quelle).toMatch(/Sondernutzungsplanung» nicht betroffen/);
    expect(g.recht.gestaltungStufe).toBe('nicht eingelesen');
    expect(g.nachbarn.anzahl).toBe(15);
    // Ohne Auszug sagt die Grundlage «nachsehen», nie «kein Gestaltungsplan».
    const ohne = entwurfsgrundlage({ lage: f.lage, recht, ort: null, kern: kernzoneLesen(recht, f.lage) });
    expect(ohne.plan.gilt).toBeNull();
    expect(ohne.schritte[2].satz).not.toMatch(/Kein Gestaltungsplan/);
    expect(ohne.nachbarn.gemessen).toBe('nicht gemessen');
  }, 30_000);

  it('ein Gestaltungsplan auf der Parzelle wird genannt, mit Dokument', () => {
    const f = lies<{ zone: Record<string, unknown>; lage: Lage }>('faelle', 'kloten-lindengartenstrasse-6.json');
    const lage: Lage = { ...f.lage, festlegungen: [...f.lage.festlegungen, { text: 'Gestaltungsplanpflicht', anteil: 1, rechtsstatus: 'inKraft', dokument: 'https://oerebdocs.zh.ch/documents?docid=1' }] };
    const recht = baurecht(regelnAusZh(f.zone), 'ZH');
    const g = entwurfsgrundlage({ lage, recht, ort: null, kern: kernzoneLesen(recht, lage) });
    expect(g.plan.gilt).toBe(true);
    expect(g.plan.eintraege[0].dokument).toMatch(/docid=1/);
    expect(g.schritte[2].satz).toMatch(/Gestaltungsplanpflicht/);
  });
});
