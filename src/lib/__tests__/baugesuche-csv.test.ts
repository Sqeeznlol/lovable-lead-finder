import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { csvLesen, egridAusRegister, registerSchluessel } from '../../../tools/baugesuche_laden';

describe('Baugesuche: CSV der Quelle lesen', () => {
  it('liest Anführungszeichen, Kommas und Zeilenumbrüche in Feldern', () => {
    const t = 'id,projectDescription,x\n1,"Umbau, Anbau ""Süd""\nmit Lift",a\r\n2,Neubau,b\n';
    expect(csvLesen(t)).toEqual([['id', 'projectDescription', 'x'], ['1', 'Umbau, Anbau "Süd"\nmit Lift', 'a'], ['2', 'Neubau', 'b']]);
  });
});

/**
 * 2. Dezember: die älteren Zürcher Gesuche (bis Juni 2022 zurück) wären rund 80'000 Abfragen beim Bund gewesen,
 * ohne Pause. Der Bund nennt 40 je Minute und verlangt für Mengen den Download. Die EGRID kommt darum aus dem
 * Gebäuderegister zum Herunterladen; der Dienst wird für diesen Lauf gar nicht gefragt.
 */
describe('Baugesuche: ältere Gesuche ohne den Dienst des Bundes', () => {
  // Die drei Zeilen stehen so im Register vom 2. Dezember (tools/baugesuche_register.py).
  const register = new Map([['dietlikerstrasse|49|8302', 'CH970577700821'], ['dietlikerstrasse|53|8302', 'CH157008770579'], ['alte landstrasse|16a|8302', 'CH000000000001']]);

  it('die EGRID kommt aus dem Register; von mehreren Hausnummern zählt die erste, die es kennt', () => {
    expect(registerSchluessel('Dietlikerstrasse', '49', '8302')).toBe('dietlikerstrasse|49|8302');
    expect(registerSchluessel(' Alte  Landstr. ', '16 A', '8302 ')).toBe('alte landstrasse|16a|8302');
    expect(egridAusRegister(register, 'Dietlikerstrasse', '49', '8302')).toBe('CH970577700821');
    // So steht die Ausschreibung vom 25. Juli 2025 in der Quelle: sie hing schon bisher an der ersten Nummer.
    expect(egridAusRegister(register, 'Dietlikerstrasse', '49/51 und 53/55', '8302')).toBe('CH970577700821');
    expect(egridAusRegister(register, 'Dietlikerstrasse', '51/53', '8302')).toBe('CH157008770579');
    // Andere Postleitzahl, unbekannte Nummer, keine Nummer, kein Register: nichts, statt geraten.
    expect(egridAusRegister(register, 'Dietlikerstrasse', '49', '8303')).toBeNull();
    expect(egridAusRegister(register, 'Dietlikerstrasse', '60', '8302')).toBeNull();
    expect(egridAusRegister(register, 'Dietlikerstrasse', '', '8302')).toBeNull();
    expect(egridAusRegister(new Map(), 'Dietlikerstrasse', '49', '8302')).toBeNull();
  });

  it('der Ablauf lädt Älteres nur aus dem Register, nur vor dem ältesten geladenen Gesuch, und nie zusammen mit «nur_abgleich»', () => {
    const ablauf = readFileSync('.github/workflows/baugesuche.yml', 'utf8');
    expect(ablauf).toMatch(/export REGISTER=\/tmp\/register\.tsv OHNE_BUND=ja BIS/);
    expect(ablauf).toMatch(/select coalesce\(min\(publiziert_am\), current_date\) from public\.baugesuch where quelle = 'zh-statistik'/);
    expect(ablauf).toMatch(/if \[ "\$NUR_ABGLEICH" = ja \] && \[ "\$AELTERE" = ja \]; then\n.*\n\s+exit 1/);
    // Lehnt der Bund im täglichen Lauf Abfragen ab, wird der Lauf rot, nachdem geladen ist.
    expect(ablauf).toMatch(/if: steps\.laden\.outputs\.absage == 'ja'/);
    const lader = readFileSync('tools/baugesuche_laden.ts', 'utf8');
    expect(lader).toMatch(/strasse && !ohneBund \? await verorten\(adresse\)/);
    expect(lader).toMatch(/writeFileSync\(`\$\{aus\}\.absage`/);
  });
});
