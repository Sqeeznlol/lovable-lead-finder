# Adresse -> EGRID aus dem Gebäuderegister zum Herunterladen (public.madd.bfs.admin.ch, je Kanton eine Datei).
# Für ältere Baugesuche: der Bund verlangt für Mengen den Download statt des Dienstes (Nutzungsbedingungen der
# BGDI, Ziffer 2.3). Geschrieben wird nur, wo an der Adresse genau eine EGRID hängt: sonst wäre es geraten.
#
# Aufruf: python3 -I tools/baugesuche_register.py <Ordner mit den zwei CSV> <ausgabe.tsv>
# Ausgabe je Zeile: «strasse|hausnummer|plz <Tab> EGRID», geschrieben wie registerSchluessel in baugesuche_laden.ts.
import collections
import csv
import re
import sys

csv.field_size_limit(10**9)
ordner, aus = sys.argv[1], sys.argv[2]


def glatt(s):
    return re.sub(r'\s+', ' ', re.sub(r'str\.(?=\s|$)', 'strasse', s.lower().strip()))


egrid = {}
with open(ordner + '/gebaeude_batiment_edificio.csv', encoding='utf-8', newline='') as f:
    r = csv.reader(f, delimiter='\t')
    k = next(r)
    ie, ig = k.index('EGID'), k.index('EGRID')
    for z in r:
        if re.fullmatch(r'CH[0-9A-Z]{12}', z[ig]):
            egrid[z[ie]] = z[ig]

adressen = collections.defaultdict(set)
with open(ordner + '/eingang_entree_entrata.csv', encoding='utf-8', newline='') as f:
    r = csv.reader(f, delimiter='\t')
    k = next(r)
    ie, inr, istr, iplz = k.index('EGID'), k.index('DEINR'), k.index('STRNAME'), k.index('DPLZ4')
    for z in r:
        if z[ie] in egrid and z[inr] and z[istr]:
            adressen['|'.join((glatt(z[istr]), glatt(z[inr]).replace(' ', ''), z[iplz].strip()))].add(egrid[z[ie]])

eindeutig = 0
with open(aus, 'w', encoding='utf-8') as f:
    for schluessel, g in adressen.items():
        if len(g) == 1 and '\t' not in schluessel:
            f.write(schluessel + '\t' + next(iter(g)) + '\n')
            eindeutig += 1
print(f'Register: {eindeutig} Adressen mit genau einer EGRID, {len(adressen) - eindeutig} mit mehreren (ausgelassen)')
