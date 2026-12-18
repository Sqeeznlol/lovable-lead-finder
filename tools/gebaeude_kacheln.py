# Baut ein schlankes Inhaltsverzeichnis der 3D-Gebäude für den Kanton
# Zürich (public/3d/zh/).
#
# Warum: Das Verzeichnis des Bundes (swissBUILDINGS3D, 3D Tiles) ist in
# Dateien von je 4 bis 11 MB geschnitten, unkomprimiert ausgeliefert.
# Die 3D-Karte über Albisrieden lud am 3. November 24 MB Verzeichnis für
# 2,7 MB Häuser -- auf dem Handy der Grund, warum sie so langsam kam.
#
# Wie: Im Baum des Bundes hängt jede Hauskachel als Blatt (Fehlerwert 0)
# unter einem leeren Knoten, dessen Fehlerwert bestimmt, ab welcher
# Entfernung sie geladen wird. Diese Paare bleiben unverändert; sie
# werden nur in Felder von 2 x 2 km sortiert, je Feld ein kleines
# Verzeichnis. Ein Feld trägt den grössten Fehlerwert seiner Paare und
# umschliesst sie -- so wird es nie später geöffnet, als eines seiner
# Paare es verlangt hätte. Die Hauskacheln selbst kommen weiter vom Bund
# (absolute Adressen).
#
# Aufbau beim Bund, nachgesehen am 18. Dezember 2026 (Fassung 20261116,
# Wurzel vom 26. November): die Wurzel verweist nicht mehr auf ein
# einziges Verzeichnis, sondern auf zwei Unterverzeichnisse, je mit
# eigenem Ordner: <Fassung>/sb2_0 (26'899 Hauskacheln; in 65 gelesenen
# keine EGID und keine Höhe) und <Fassung>/sb3_0 (415'513). Jede Adresse
# gilt relativ zu der Datei, in der sie steht; Verweise sind bis zu drei
# Dateien tief verschachtelt. Die Wurzel umschliesst mit "box", alles
# darunter mit "region". Der alte Stand dieses Werkzeugs nahm nur den
# ersten Verweis und setzte die Adressen ohne Unterordner zusammen: 403,
# der Ablauf "3D-Gebäude" war vom 30. November an rot. Im Rahmen des
# Kantons: 66'707 Hauskacheln (vorher 53'715, die Kacheln sind schmaler
# geworden), alle aus sb3_0, alle .b3dm im Ordner 11/, alle in Paaren,
# kein transform, refine ADD nur an den Wurzeln der Dateien und an den
# Verweisen. In 150 zufälligen davon tragen 96 % der Gebäude eine EGID
# und 98 % die Höhe (Fassung 20260520: 32 und 33 %).
#
# Zwei Unterverzeichnisse, kein Haus doppelt: der Bund teilt die Häuser
# auf, sb2_0 führt, was in sb3_0 noch fehlt. Im Kanton Zürich steht
# sb2_0 mit keiner Kachel (die nördlichste zwischen 8.35 und 9.00 Grad
# Ost liegt auf 46.79 Grad Nord), es gilt also sb3_0 allein. Genommen
# wird trotzdem jedes Unterverzeichnis: fehlte eines, fehlten seine
# Häuser. Überdecken sich aber im Kanton die Inhalte zweier Kacheln aus
# verschiedenen Unterverzeichnissen, bricht das Werkzeug ab, statt zu
# raten: am Verzeichnis lässt sich nicht ablesen, ob dort ein Haus
# doppelt steht. Gemessen an der Grenze der beiden in der übrigen
# Schweiz: 145 solche Kachelpaare, in 139 kein gemeinsames Haus, in 6
# dasselbe Haus (gleiche UUID) in beiden, zusammen 7 Häuser. Eine ganze
# Kachel wegzulassen kostete dort bis zu 95 andere Häuser.
#
# Der Ordner mit der Fassung des Bundes (z.B. 20261116) steht in den
# Adressen. Wechselt der Bund die Fassung, muss neu gebaut werden -- der
# Ablauf "3D-Gebäude" prüft das.
#
# Aufruf: python3 -I tools/gebaeude_kacheln.py <zielordner>
import json, math, os, re, shutil, sys, urllib.error, urllib.parse, urllib.request

BUND = 'https://3d.geo.admin.ch/ch.swisstopo.swissbuildings3d.3d/v1/'
# Kanton Zürich mit etwas Rand, in Grad (West, Süd, Ost, Nord).
ZH = (8.35, 47.15, 9.00, 47.70)
FELD_M = 2000
# Der Ablauf committet, was hier herauskommt, und die Karte fällt nur bei
# einem fehlenden Verzeichnis auf das des Bundes zurück, nicht bei einem
# halb leeren. Darum lieber abbrechen als einen Bruchteil ausliefern
# (20260520: 53'715 Hauskacheln, 20261116: 66'707).
MINDESTENS = 40000


def lade(url):
    try:
        with urllib.request.urlopen(url, timeout=120) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        raise SystemExit(f'Unerwartet: {url} antwortet mit {e.code} -- Aufbau des Bundes geändert.')


def rad(x): return math.radians(x)


ZH_RAD = [rad(x) for x in ZH]


def schneidet(r):
    return not (r[2] < ZH_RAD[0] or r[0] > ZH_RAD[2] or r[3] < ZH_RAD[1] or r[1] > ZH_RAD[3])


# Grenzen nach aussen runden: ein Umschluss darf grösser sein, nie kleiner.
def ab(x, s): return math.floor(x * 10 ** s) / 10 ** s
def auf(x, s): return math.ceil(x * 10 ** s) / 10 ** s


def region(r):
    return [ab(r[0], 8), ab(r[1], 8), auf(r[2], 8), auf(r[3], 8), ab(r[4], 1), auf(r[5], 1)]


def vereinige(rs):
    return [min(r[0] for r in rs), min(r[1] for r in rs), max(r[2] for r in rs),
            max(r[3] for r in rs), min(r[4] for r in rs), max(r[5] for r in rs)]


# Überdecken sich zwei Rahmen mit Fläche? Eine gemeinsame Kante zählt nicht.
def ueberdeckt(a, b):
    e = 1e-9
    return a[0] < b[2] - e and b[0] < a[2] - e and a[1] < b[3] - e and b[1] < a[3] - e


def main():
    ziel = sys.argv[1]
    paare = []  # (knoten mit seinen blättern, mitte lon, mitte lat)
    inhalte = []  # (unterverzeichnis, rahmen des inhalts, adresse) je hauskachel
    gelesen = {BUND + 'tileset.json'}

    def anders(was):
        raise SystemExit(f'Unerwartet: {was} -- Aufbau des Bundes geändert.')

    # n steht in der Datei mit der Adresse `datei`; seine Adressen gelten
    # relativ zu ihr, nicht zur Wurzel. `unter` ist das Unterverzeichnis,
    # auf das die Wurzel verweist (z.B. 20261116/sb3_0), auch tiefer unten.
    def gehe(n, datei, unter=None):
        if 'transform' in n:
            anders(f'transform in {datei}')
        c = n.get('content', {}).get('uri')
        kinder = n.get('children', [])
        if c and c.endswith('.json'):
            if kinder:
                anders(f'Verweis {c} mit Kindern in {datei}')
            # Die Wurzel umschliesst mit "box"; ohne "region" lässt sich
            # der Kanton nicht billig prüfen, also hineinsehen.
            r = n.get('boundingVolume', {}).get('region')
            if r is None or schneidet(r):
                url = urllib.parse.urljoin(datei, c)
                if not url.startswith(BUND) or url in gelesen:
                    anders(f'Verweis {c} in {datei} führt hinaus oder im Kreis')
                gelesen.add(url)
                gehe(lade(url)['root'], url, unter or url[len(BUND):].rsplit('/', 1)[0])
            return
        blaetter = [k for k in kinder if k.get('content', {}).get('uri', '').endswith('.b3dm')]
        if blaetter and len(blaetter) == len(kinder) and not c:
            r = n.get('boundingVolume', {}).get('region')
            if r is None:
                anders(f'Blattpaar ohne region in {datei}')
            if schneidet(r):
                for b in blaetter:
                    if b.get('children') or b.get('geometricError') != 0 or 'transform' in b or 'region' not in b.get('boundingVolume', {}):
                        anders(f"Hauskachel {b['content']['uri']} in {datei} ist kein schlichtes Blatt")
                knoten = {
                    'boundingVolume': {'region': region(r)},
                    'geometricError': auf(n['geometricError'], 1),
                    'children': [{
                        'boundingVolume': {'region': region(b['boundingVolume']['region'])},
                        'geometricError': 0,
                        'content': {'uri': urllib.parse.urljoin(datei, b['content']['uri'])},
                    } for b in blaetter],
                }
                paare.append((knoten, (r[0] + r[2]) / 2, (r[1] + r[3]) / 2))
                for b in blaetter:
                    inhalte.append((unter, b['content'].get('boundingVolume', {}).get('region') or b['boundingVolume']['region'],
                                    urllib.parse.urljoin(datei, b['content']['uri'])))
            return
        if c:
            anders(f'Inhalt {c} in {datei} ist keine .b3dm in einem Blattpaar')
        if not kinder:
            anders(f'Knoten ohne Inhalt und ohne Kinder in {datei}')
        for k in kinder:
            gehe(k, datei, unter)

    gehe(lade(BUND + 'tileset.json')['root'], BUND + 'tileset.json')

    adressen = [a for _, _, a in inhalte]
    if len(set(adressen)) != len(adressen):
        anders('dieselbe Hauskachel steht zweimal im Baum')
    # Die Fassung ist der erste Ordner jeder Adresse, acht Ziffern.
    fassungen = sorted({a[len(BUND):].split('/')[0] for a in adressen})
    if not all(a.startswith(BUND) for a in adressen) or not all(re.fullmatch(r'\d{8}', f) for f in fassungen):
        anders(f'Hauskacheln ohne Ordner der Fassung ({fassungen[:3]})')
    fassung = '+'.join(fassungen)
    if len(adressen) < MINDESTENS:
        anders(f'nur {len(adressen)} Hauskacheln im Kanton, erwartet mindestens {MINDESTENS}')

    # Je Unterverzeichnis zählen und prüfen, dass sich keine zwei im Kanton
    # überdecken (siehe oben: dann stünde vielleicht ein Haus doppelt).
    je_unter = {}
    for unter, _, _ in inhalte:
        je_unter[unter] = je_unter.get(unter, 0) + 1
    if len(je_unter) > 1:
        zelle = rad(0.01)
        def zellen(r):
            return [(x, y) for x in range(int(r[0] // zelle), int(r[2] // zelle) + 1)
                    for y in range(int(r[1] // zelle), int(r[3] // zelle) + 1)]
        gitter = {}
        for unter, r, a in inhalte:
            for z in zellen(r):
                for unter2, r2, a2 in gitter.get(z, []):
                    if unter2 != unter and ueberdeckt(r, r2):
                        anders(f'{a} und {a2} überdecken sich im Kanton, vielleicht steht ein Haus doppelt')
                gitter.setdefault(z, []).append((unter, r, a))

    # Felder von FELD_M Metern, gezählt ab der Südwestecke.
    m_lat = 6371000.0
    m_lon = m_lat * math.cos(rad(47.4))
    felder = {}
    for knoten, lon, lat in paare:
        i = int((lon - ZH_RAD[0]) * m_lon // FELD_M)
        j = int((lat - ZH_RAD[1]) * m_lat // FELD_M)
        felder.setdefault((i, j), []).append(knoten)

    if os.path.isdir(ziel):
        shutil.rmtree(ziel)
    os.makedirs(os.path.join(ziel, 'f'))
    kinder = []
    groesse = 0
    for (i, j), knoten in sorted(felder.items()):
        reg = vereinige([k['boundingVolume']['region'] for k in knoten])
        ge = max(k['geometricError'] for k in knoten)
        name = f'f/{i}_{j}.json'
        text = json.dumps({
            'asset': {'version': '1.0'}, 'geometricError': ge,
            'root': {'boundingVolume': {'region': reg}, 'geometricError': ge, 'refine': 'ADD', 'children': knoten},
        }, separators=(',', ':'))
        with open(os.path.join(ziel, name), 'w') as f:
            f.write(text)
        groesse += len(text)
        kinder.append({'boundingVolume': {'region': reg}, 'geometricError': ge, 'content': {'uri': name}})

    alle = vereinige([k['boundingVolume']['region'] for k in kinder])
    with open(os.path.join(ziel, 'tileset.json'), 'w') as f:
        json.dump({
            'asset': {'version': '1.0', 'extras': {'quelle': BUND, 'fassung': fassung, 'unterverzeichnisse': je_unter}},
            'geometricError': 5000,
            'root': {'boundingVolume': {'region': alle}, 'geometricError': 5000, 'refine': 'ADD', 'children': kinder},
        }, f, separators=(',', ':'))

    wurzel_kb = os.path.getsize(os.path.join(ziel, 'tileset.json')) // 1024
    print(f'Fassung des Bundes: {fassung}')
    print(f'Unterverzeichnisse mit Hauskacheln im Kanton: {je_unter}')
    print(f'Verzeichnisse des Bundes gelesen: {len(gelesen)}, Paare im Kanton: {len(paare)}, Hauskacheln: {len(adressen)}')
    print(f'Felder: {len(felder)}, Wurzel {wurzel_kb} kB, Felder zusammen {groesse // 1024} kB, '
          f'grösstes {max(len(json.dumps(v)) for v in felder.values()) // 1024} kB')


if __name__ == '__main__':
    main()
