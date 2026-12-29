#!/usr/bin/env python3
"""Prüft eine Bauordnung (src/data/bauordnungen/zh/<BFS>.json) gegen den Text des Erlasses.

Für jede Fundstelle «Art. N … (S. P)» muss «Art. N» auf Seite P stehen; für jede Zone ihr Kürzel und jede ihrer Zahlen
irgendwo im Text (mit Komma oder Punkt, als Prozent oder Ziffer). Was fehlt, steht als Zeile da, und der Lauf endet
mit 1. Das ersetzt den zweiten Leser nicht: es findet, was er nachsehen muss.

    python3 -I tools/bzo-einlesen/pruefen.py <json> <text aus pdftotext -layout>
"""
import json, re, sys


def seiten(text):
    return text.split('\f')


def formen(x):
    """Wie eine Zahl im Erlass stehen kann: 0.6 → 60 %, 0,6; 3.5 → 3,5 und 3.5; 3000 → 3'000, 3 000."""
    out = set()
    if isinstance(x, bool) or not isinstance(x, (int, float)):
        return out
    def zahl(v):
        s = ('%.2f' % v).rstrip('0').rstrip('.')
        out.update({s, s.replace('.', ',')})
        if v >= 1000 and v == int(v):
            i = int(v); t = f'{i:,}'
            out.update({t.replace(',', "'"), t.replace(',', '’'), t.replace(',', ' '), str(i)})
    zahl(x)
    if 0 < x < 5:
        zahl(round(x * 100, 1))
    return out


FUND = re.compile(r'(Art\.\s*\d+[a-z]*).*?\(S\.\s*(\d+)')


def fundstellen(o, weg=''):
    if isinstance(o, dict):
        for k, v in o.items():
            yield from fundstellen(v, f'{weg}.{k}')
    elif isinstance(o, list):
        for i, v in enumerate(o):
            yield from fundstellen(v, f'{weg}[{i}]')
    elif isinstance(o, str):
        for m in FUND.finditer(o):
            yield weg, m.group(1), int(m.group(2))


def pruefe(daten, text):
    s = seiten(text)
    norm = lambda t: re.sub(r'\s+', ' ', t)
    fehler, gefunden = [], 0
    for weg, art, seite in fundstellen(daten):
        if seite < 1 or seite > len(s) or norm(art) not in norm(s[seite - 1]).replace('Art.', 'Art. ').replace('  ', ' '):
            fehler.append(f'{weg}: «{art}» nicht auf S. {seite}')
        else:
            gefunden += 1
    ganz = norm(text)
    for bereich in (daten.get('zonen', {}), (daten.get('huelle') or {}).get('zonen', {}), (daten.get('hoeheNach') or {}).get('zonen', {})):
        for zone, werte in bereich.items():
            # Der Zonenplan schreibt «W2/1.0», der Erlass oft «W2/1,0»; ein Stern markiert nur eine Fläche im Plan.
            kurz = ganz.replace(' ', '')
            if not any(v in ganz or v.replace(' ', '') in kurz
                       for v in {zone, zone.replace('.', ','), zone.rstrip('*'), zone.rstrip('*').replace('.', ',')}):
                fehler.append(f'Zone «{zone}» nicht im Text')
            for feld, wert in werte.items():
                f = formen(wert)
                if not f or wert == 0:
                    continue
                if any(re.search(r'(?<![\d.,])' + re.escape(v) + r'(?![\d])', ganz) for v in f):
                    gefunden += 1
                else:
                    fehler.append(f'{zone}.{feld} = {wert}: nicht im Text')
    return gefunden, fehler


if __name__ == '__main__':
    daten = json.load(open(sys.argv[1], encoding='utf-8'))
    text = open(sys.argv[2], encoding='utf-8', errors='replace').read()
    g, f = pruefe(daten, text)
    for z in f:
        print(z)
    print(f'gefunden {g}, offen {len(f)}')
    sys.exit(1 if f else 0)
