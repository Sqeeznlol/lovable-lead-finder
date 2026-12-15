"""Was ganze Liegenschaften in der Stadt Zürich kosten, je m² Grundstück.

Julian, 15. Dezember, zur Langstrasse 191: «viel zu tief, müsste so
zwischen 9 und 13 Mio. sein». CALC rechnete das Haus über Fläche und
Miete (4.82 Mio.). Statistik Stadt Zürich veröffentlicht den Medianpreis
ganzer Liegenschaften je m² Grundstücksfläche nach Quartier, Kreis und
Zone (LIMA, Datensatz od5141): im Quartier Gewerbeschule in der
Quartiererhaltungszone 2023 bis 2025 CHF 50'086, 33'221 und 39'015.

Aufruf: python3 -I tools/liegenschaften_zh.py <od5141.csv> <ziel.json>
Geschrieben wird nur die Reihe «Preis pro m2 Grundstücksfläche» für
«Ganze Liegenschaft», ab 2019 (seit der BZO 2016; davor heissen die
Wohnzonen anders), mit der Zahl der Verkäufe, wie die Stadt sie nennt
(«1–3» für wenige, damit niemand einen Verkauf erkennt).
"""
import csv
import json
import sys
from pathlib import Path

SPALTEN = ['ALLE', 'ZE', 'KE', 'QU', 'W2', 'W23', 'W34', 'W45', 'W56']


def main(quelle, ziel):
    zeilen = list(csv.DictReader(open(quelle, encoding='utf-8-sig')))
    gebiete, stand = {}, 0
    for z in zeilen:
        if z['PreisreiheSort'] != '41' or z['ArtLang'] != 'Ganze Liegenschaft' or int(z['Jahr']) < 2019:
            continue
        jahr = int(z['Jahr'])
        stand = max(stand, jahr)
        g = gebiete.setdefault(z['GebietLang'], {})
        for s in SPALTEN:
            eintrag = g.setdefault(s, {}).setdefault(str(jahr), [None, None])
            if z['Typ'] == 'Preis' and z[s].strip().isdigit():
                eintrag[0] = int(z[s])
            elif z['Typ'] == 'Zahl' and z[s].strip():
                eintrag[1] = z[s].strip()
    # Nur Jahre mit Preis; leere Zonen fallen weg.
    for g in gebiete.values():
        for s in list(g):
            g[s] = {j: e for j, e in g[s].items() if e[0] is not None}
            if not g[s]:
                del g[s]
    if not stand or 'Ganze Stadt' not in gebiete:
        raise SystemExit('od5141: keine Preise ganzer Liegenschaften gefunden')
    aus = {
        'stand': stand,
        'quelle': 'Statistik Stadt Zürich, Liegenschaftenmarkt (LIMA), Medianpreis ganzer Liegenschaften je m² Grundstücksfläche, data.stadt-zuerich.ch (od5141)',
        'gebiete': gebiete,
    }
    Path(ziel).write_text(json.dumps(aus, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'Liegenschaften Stadt Zürich: {len(gebiete)} Gebiete bis {stand}')


if __name__ == '__main__':
    main(*sys.argv[1:3])
