# Werkzeuge für den Auitekt

Geprüft am 18. Dezember 2026 (Lizenzfeld bei npm oder PyPI bzw. LICENSE-Datei
nachgesehen). Regel: ins Browserbündel nur MIT, ISC, BSD, Apache-2.0 und
Boost; MPL-2.0 nur unverändert; AGPL, «nur Forschung» und Repositories ohne
Lizenz nie. Regeln zur Methode in `docs/architekt-wissen.md`, Abschnitt
«Werkzeuge und Methode».

| Werkzeug | Lizenz | Was übernommen wird |
|---|---|---|
| polygon-clipping (mfogel) | MIT, 0.15.7 | schon im Repository: Baufeld minus Abstandsstreifen, Streifen einzeln abziehen |
| martinez-polygon-clipping | MIT, 0.9.1 | Gegenprobe zu polygon-clipping |
| clipper2-js (clipper2-ts) | Boost, 1.2.4 | Offset mit runden Ecken in Ganzzahlen: Abstandsstreifen, Wanddicke, Attika-Rücksprung |
| straight-skeleton | MIT, 3.0.0 | Walm- und Satteldächer, Mittelachsen |
| earcut | ISC, 3.2.5 | Triangulierung mit Löchern für glTF und 3D-Karte |
| manifold-3d | Apache-2.0, 4.0.0 | Fenster und Türen als 3D-Boolean aus der Wand |
| three.js | MIT, 0.187.0 | GLTFExporter, Prüfansicht |
| web-ifc | MPL-2.0, 0.0.81 | IFC schreiben; Dateien unverändert lassen, Änderungen offenlegen |
| @thatopen/components | MIT, 3.6.1 | IFC-Prüfansicht mit Schnitt und Bemassung |
| Hypar Elements | MIT (LICENSE.md vorhanden, Inhalt nicht gelesen) | nur Vorbild: Grid2d, Wand aus Mittellinie, in TypeScript nachbauen |
| IfcOpenShell | LGPL-3.0+ | nur auf dem Runner: erzeugte IFC prüfen |
| COMPAS | MIT | Vorbild Netze und Graphen |
| TopologicPy | LGPL-3.0+ | nur Idee: Zellkomplex, Raumnachbarschaft |
| ladybug-geometry | AGPL-3.0 | nie kopieren; nur Methode Besonnung |
| SunCalc | BSD-2-Clause (LICENSE) | Sonnenstand im Browser für Schatten und Besonnung |
| pvlib | BSD-3-Clause | Gegenprobe Sonnenstand auf dem Runner |
| Turf.js | MIT, 7.5.1 | Fläche, Puffer, Abstand auf GeoJSON |
| d3-delaunay | ISC, 6.0.6 | Voronoi als Startpunkt für Teilungen |
| cityjson-threejs-loader / cjio | MIT, 0.4.0 | Nachbargebäude als CityJSON |
| House-GAN++ | «only for research purposes» | nicht verwendbar; nur Idee Raumgraph |
| Graph2Plan | keine LICENSE (404) | nichts übernehmen; Methode zitierbar |

## Frei lesbare Quellen für Zahlen

| Quelle | Inhalt |
|---|---|
| VKF Brandschutzrichtlinien 2015, Lexfind 24616, 24620, 24621, 24622, 24626 | Begriffe, Abstände, Feuerwiderstand, Flucht, Entrauchung |
| FKS-Richtlinie Feuerwehrzufahrten (<https://www.walenstadt.ch/_doc/5841922>) | Zufahrt, Bewegungs- und Stellflächen |
| Richtlinie WHA (hindernisfreie-architektur.ch) | hindernisfreie Masse |
| WDV ZH, BBV I ZH Fassung 133 | Energie, Küche, hindernisfrei |
| Baukultur Lärm, Merkblatt SIA 181 | Schallschutz-Grundsätze |
| VErV ZH (RRB 393/2019) | Ausfahrten, Sicht, Zufahrtsarten |
| ÖREB-Dokumente 5484, 6576, 7860, 6721 | BZO Kloten, Bülach, Maur, Parkierung Embrach |
| BFU 2.003 Geländer und Brüstungen | Zahlen aus SIA 358 |
| Skriptum Vordimensionierung (Schulz) | Faustformeln Tragwerk (deutscher Hintergrund, nur Praxis) |
| Jurybericht PWG Schürgistrasse 60/62 | Programm und Jury; nur zitieren, nicht ins Repository |
