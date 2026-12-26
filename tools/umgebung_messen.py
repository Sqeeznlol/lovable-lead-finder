#!/usr/bin/env python3
"""Misst die Gebäudehüllen im Umkreis einer Parzelle, nur aus freien amtlichen Daten.

Warum ein Werkzeug auf dem Runner: die Dachflächen von swissBUILDINGS3D stehen
nur Draco-gepackt in den 3D-Kacheln des Bundes; entpackt wird hier, die Seite
bekommt nur die gemessenen Zahlen (Muster «Nachbarschaft»).

Quellen:
  * 3D-Kacheln swissBUILDINGS3D 3.0 (https://3d.geo.admin.ch/ch.swisstopo.swissbuildings3d.3d/v1/<fassung>/sb3_0/):
    Batch-Tabelle je Gebäude mit EGID, DACH_MIN (Traufe), DACH_MAX (First),
    GELAENDEPUNKT, GESAMTHOEHE, OBJEKTART; Dreiecke der Hülle (Draco).
  * GWR (api3.geo.admin.ch identify, ch.bfs.gebaeude_wohnungs_register):
    Geschosse (gastw), Baujahr, Kategorie, Wohnungen.
  * Gelände swissALTI3D (api3.geo.admin.ch/rest/services/height): Hangfall.
  * Strassen swissTLM3D (ch.swisstopo.swisstlm3d-strassen): Strassenrichtung.

Aufruf: umgebung_messen.py NAME E N [RADIUS] > fixture.json
Ausgabe ohne Eigentümer: nur EGID, Masse und Register-Angaben.
"""
import json, math, struct, sys, urllib.request
import DracoPy
import numpy as np
from pyproj import Transformer
from shapely.geometry import MultiPoint, Point, Polygon
from shapely.ops import unary_union

WURZEL = 'https://3d.geo.admin.ch/ch.swisstopo.swissbuildings3d.3d/v1/20261116/sb3_0/tileset.json'
API = 'https://api3.geo.admin.ch/rest/services'
ZU_LV95 = Transformer.from_crs('EPSG:4978', 'EPSG:2056', always_xy=True)
ZU_WGS = Transformer.from_crs('EPSG:2056', 'EPSG:4326', always_xy=True)


def holen(url, roh=False):
    with urllib.request.urlopen(url, timeout=60) as r:
        d = r.read()
    return d if roh else json.loads(d)


def kacheln(url, lon0, lat0, lon1, lat1, aus):
    """Folgt jedem Verweis (auch auf Unter-Tilesets) und sammelt b3dm, deren Region den Umkreis schneidet."""
    ts = holen(url)
    basis = url.rsplit('/', 1)[0] + '/'

    def gehe(k):
        r = k.get('boundingVolume', {}).get('region')
        if r and (r[2] < lon0 or r[0] > lon1 or r[3] < lat0 or r[1] > lat1):
            return
        c = k.get('content', {}).get('uri') or k.get('content', {}).get('url')
        if c:
            u = c if c.startswith('http') else basis + c
            if u.endswith('.json'):
                kacheln(u, lon0, lat0, lon1, lat1, aus)
            elif u.endswith('.b3dm'):
                aus.append(u)
        for ch in k.get('children', []):
            gehe(ch)
    gehe(ts['root'])


def quat_matrix(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def b3dm_lesen(u):
    b = holen(u, roh=True)
    _, _, _, ftj, ftb, btj, btb = struct.unpack('<4sIIIIII', b[:28])
    ft = json.loads(b[28:28 + ftj])
    o = 28 + ftj + ftb
    bt = json.loads(b[o:o + btj])
    g = b[o + btj + btb:]
    jl, = struct.unpack('<I', g[12:16])
    gl = json.loads(g[20:20 + jl])
    bin_o = 20 + jl
    bl, = struct.unpack('<I', g[bin_o:bin_o + 4])
    binb = g[bin_o + 8:bin_o + 8 + bl]
    rtc = np.array(ft.get('RTC_CENTER', [0, 0, 0]))
    yup = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]])  # glTF y oben -> 3D Tiles z oben
    dreiecke = []  # (batch, 3x3 ECEF)
    for node in gl['nodes']:
        if 'mesh' not in node:
            continue
        R = quat_matrix(node.get('rotation', [0, 0, 0, 1]))
        T = np.array(node.get('translation', [0, 0, 0]))
        for p in gl['meshes'][node['mesh']]['primitives']:
            ext = p['extensions']['KHR_draco_mesh_compression']
            bv = gl['bufferViews'][ext['bufferView']]
            m = DracoPy.decode(binb[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']])
            pos = np.asarray(m.points, dtype=float).reshape(-1, 3)
            # _BATCHID steht als generisches Attribut mit der Draco-Kennung aus ext.attributes
            bid_id = ext['attributes']['_BATCHID']
            bid = None
            for a in m.attributes:
                if a.get('unique_id') == bid_id:
                    bid = np.asarray(a['data']).reshape(-1)
            welt = (yup @ (pos @ R.T + T).T).T + rtc
            f = np.asarray(m.faces).reshape(-1, 3)
            for tri in f:
                dreiecke.append((int(round(bid[tri[0]])) if bid is not None else 0, welt[tri]))
    return bt, dreiecke


def gwr(e, n, r):
    aus, off = {}, 0
    while True:
        d = holen(f'{API}/api/MapServer/identify?geometryType=esriGeometryEnvelope&geometry={e-r},{n-r},{e+r},{n+r}'
                  f'&sr=2056&layers=all:ch.bfs.gebaeude_wohnungs_register&returnGeometry=false&tolerance=0&offset={off}')
        res = d.get('results', [])
        for x in res:
            a = x['attributes']
            aus[int(a['egid'])] = {k: a.get(k) for k in ('gastw', 'gbauj', 'gkat', 'gklas', 'ganzwhg', 'garea', 'gstat')}
        if len(res) < 50:
            return aus
        off += len(res)


def hoehe(e, n):
    return float(holen(f'{API}/height?easting={e}&northing={n}&sr=2056')['height'])


def hangfall(e, n, d=20.0):
    """Richtung des steilsten Gefälles (Grad, 0 = Ost, gegen den Uhrzeiger) und Neigung in %, aus vier Punkten."""
    he, hw, hn, hs = hoehe(e + d, n), hoehe(e - d, n), hoehe(e, n + d), hoehe(e, n - d)
    gx, gy = (he - hw) / (2 * d), (hn - hs) / (2 * d)
    neig = math.hypot(gx, gy)
    return {'richtung': round(math.degrees(math.atan2(-gy, -gx)) % 360, 1), 'neigungProzent': round(neig * 100, 1),
            'quelle': 'swissALTI3D über api3.geo.admin.ch/rest/services/height, je 20 m um den Mittelpunkt'}


def strasse(e, n, r=60):
    d = holen(f'{API}/api/MapServer/identify?geometryType=esriGeometryEnvelope&geometry={e-r},{n-r},{e+r},{n+r}'
              f'&sr=2056&layers=all:ch.swisstopo.swisstlm3d-strassen&returnGeometry=true&geometryFormat=geojson&tolerance=0')
    best = None
    for x in d.get('results', []):
        g = x['geometry']
        linien = g['coordinates'] if g['type'] == 'MultiLineString' else [g['coordinates']]
        for li in linien:
            for a, b in zip(li, li[1:]):
                ax, ay, bx, by = a[0], a[1], b[0], b[1]
                vx, vy = bx - ax, by - ay
                L2 = vx * vx + vy * vy or 1e-9
                t = max(0, min(1, ((e - ax) * vx + (n - ay) * vy) / L2))
                dist = math.hypot(ax + t * vx - e, ay + t * vy - n)
                if best is None or dist < best[0]:
                    best = (dist, math.degrees(math.atan2(vy, vx)) % 180, (x.get('properties') or x.get('attributes') or {}).get('objektart'))
    if not best:
        return None
    return {'abstand': round(best[0], 1), 'richtung': round(best[1], 1), 'objektart': best[2],
            'quelle': 'swissTLM3D Strassen (ch.swisstopo.swisstlm3d-strassen), nächste Strecke'}


def messen(name, e, n, r):
    lo0, la0 = ZU_WGS.transform(e - r - 30, n - r - 30)
    lo1, la1 = ZU_WGS.transform(e + r + 30, n + r + 30)
    urls = []
    kacheln(WURZEL, math.radians(lo0), math.radians(la0), math.radians(lo1), math.radians(la1), urls)
    gebaeude = {}
    for u in urls:
        bt, dr = b3dm_lesen(u)
        nb = len(bt['UUID'])  # nicht jede Kachel führt EGID (Lachen SZ)
        for i in range(nb):
            key = bt['UUID'][i]
            gebaeude.setdefault(key, {'attr': {k: bt[k][i] for k in bt if isinstance(bt[k], list) and len(bt[k]) == nb}, 'dr': []})
        neu = {}
        for bid, tri in dr:
            if bid < nb:
                neu.setdefault(bt['UUID'][bid], []).append(tri)
        # Dasselbe Gebäude steht in mehreren Kacheln (Ebenen, Ränder): nur eine Fassung zählen, sonst doppelte Dachfläche
        for key, tris in neu.items():
            if not gebaeude[key]['dr']:
                gebaeude[key]['dr'] = tris
    zentrum = Point(e, n)
    gw = gwr(e, n, r + 20)
    aus = []
    for key, g in gebaeude.items():
        if not g['dr']:
            continue
        pts = np.array([p for t in g['dr'] for p in t])
        x, y, z = ZU_LV95.transform(pts[:, 0], pts[:, 1], pts[:, 2])
        lv = np.stack([x, y, z], 1).reshape(-1, 3, 3)
        hull = MultiPoint(list(zip(x, y))).convex_hull
        if hull.distance(zentrum) > r:
            continue
        # Die Kacheln führen jedes Dreieck doppelt (beide Seiten) und das Dach als Platte (oben, unten, dazu
        # Abschlussflächen über den Wänden). Dach ist nur, was zuoberst liegt: kein anderes Dreieck über seiner Mitte.
        zmin = float(lv[:, :, 2].min())
        kand, seen = [], set()
        for t in lv:
            k = tuple(np.round(np.sort(t.reshape(-1)), 1))
            if k in seen:
                continue
            seen.add(k)
            nrm = np.cross(t[1] - t[0], t[2] - t[0])
            a = np.linalg.norm(nrm) / 2
            if a < 0.05:
                continue
            if nrm[2] < 0:
                nrm = -nrm  # Wicklung ist bei den doppelten Dreiecken verkehrt: Normale nach oben drehen
            if nrm[2] / (2 * a) < 0.17 or t[:, 2].max() < zmin + 0.5:  # Wand oder Boden
                continue
            kand.append((t, nrm, a))
        flaechen, dach_polys = [], []
        for t, nrm, a in kand:
            c = t.mean(0)
            oben = False
            for t2, n2, _ in kand:
                if t2 is t:
                    continue
                # Höhe der Ebene von t2 an der Mitte von t, falls die Mitte im Grundriss von t2 liegt
                (x1, y1, _), (x2, y2, _), (x3, y3, _) = t2
                d = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3)
                if abs(d) < 1e-9:
                    continue
                l1 = ((y2 - y3) * (c[0] - x3) + (x3 - x2) * (c[1] - y3)) / d
                l2 = ((y3 - y1) * (c[0] - x3) + (x1 - x3) * (c[1] - y3)) / d
                l3 = 1 - l1 - l2
                if min(l1, l2, l3) < -1e-6:
                    continue
                if l1 * t2[0][2] + l2 * t2[1][2] + l3 * t2[2][2] > c[2] + 0.05:
                    oben = True
                    break
            if oben:
                continue
            nz = nrm[2] / (2 * a)
            neig = math.degrees(math.acos(min(1, nz)))
            azi = math.degrees(math.atan2(nrm[1], nrm[0])) % 360 if neig > 5 else None
            flaechen.append((a, neig, azi))
            dach_polys.append(Polygon(t[:, :2]).buffer(0.01))
        # Dachflächen gebündelt nach Neigung (5°) und Ausrichtung (15°), damit die Fixture klein bleibt
        b = {}
        for a, ng, az in flaechen:
            k = (round(ng / 5) * 5, None if az is None else round(az / 15) * 15 % 360)
            b[k] = b.get(k, 0) + a
        dach = [{'flaeche': round(v, 1), 'neigung': k[0], 'azimut': k[1]} for k, v in sorted(b.items(), key=lambda kv: -kv[1]) if v >= 0.5]
        fuss = unary_union(dach_polys) if dach_polys else hull
        mrr = fuss.minimum_rotated_rectangle
        at = g['attr']
        egid = int(at.get('EGID') or 0)
        aus.append({
            'egid': egid or None,
            'objektart': at.get('OBJEKTART'),
            'mitte': [round(fuss.centroid.x, 1), round(fuss.centroid.y, 1)],
            'abstandZurMitte': round(fuss.distance(zentrum), 1),
            'umriss': [[round(px, 2), round(py, 2)] for px, py in list(mrr.exterior.coords)[:4]],
            'dachaufsicht': round(fuss.area, 1),
            'gelaende': at.get('GELAENDEPUNKT'), 'traufe': round(at['DACH_MIN'], 2) if at.get('DACH_MIN') else None,
            'first': round(at['DACH_MAX'], 2) if at.get('DACH_MAX') else None, 'gesamthoehe': at.get('GESAMTHOEHE'),
            'dach': dach,
            'gwr': gw.get(egid),
        })
    aus.sort(key=lambda a: a['abstandZurMitte'])
    return {
        'name': name, 'mitte': [e, n], 'radius': r,
        'stand': 'swissBUILDINGS3D 3.0, Fassung 20261116 (3d.geo.admin.ch), GWR über api3.geo.admin.ch',
        'kacheln': len(urls),
        'hang': hangfall(e, n), 'strasse': strasse(e, n),
        'gebaeude': aus,
    }


if __name__ == '__main__':
    name, e, n = sys.argv[1], float(sys.argv[2]), float(sys.argv[3])
    r = float(sys.argv[4]) if len(sys.argv) > 4 else 80.0
    json.dump(messen(name, e, n, r), sys.stdout, ensure_ascii=False, indent=1)
