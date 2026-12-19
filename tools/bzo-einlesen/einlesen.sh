#!/usr/bin/env bash
# Rohfassung einer Bauordnung anlegen: PDF über die Dokument-ID des ÖREB-Katasters holen, Text mit Seiten machen,
# JSON-Gerüst in src/data/bauordnungen/zh/<BFS>.json schreiben (stufe «roh», keine Zahl darin). Ausfüllen tut
# ein Leser, prüfen ein zweiter mit pruefen.py. Nichts wird geraten: das Gerüst hat leere Zonen.
#   tools/bzo-einlesen/einlesen.sh <BFS> <Gemeinde> <Dokument-ID>
set -euo pipefail
bfs="$1"; gemeinde="$2"; doc="$3"
[[ "$bfs" =~ ^[0-9]+$ && "$doc" =~ ^[0-9]+$ ]] || { echo "BFS und Dokument-ID sind Zahlen" >&2; exit 2; }
wurzel="$(cd "$(dirname "$0")/../.." && pwd)"
arbeit="${BZO_ARBEIT:-$wurzel/.bzo-text}"; mkdir -p "$arbeit"
pdf="$arbeit/$doc.pdf"; txt="$arbeit/$doc.txt"
[ -s "$pdf" ] || curl -fsSL --max-time 120 -o "$pdf" "https://oerebdocs.zh.ch/getDoc?docid=$doc"
head -c 4 "$pdf" | grep -q '%PDF' || { echo "Dokument $doc ist kein PDF" >&2; exit 1; }
# -layout hält Tabellen der Grundmasse in Spalten; Seitenwechsel (\f) bleiben drin, pruefen.py zählt daran die Seite.
pdftotext -layout "$pdf" "$txt"
seiten=$(tr -cd '\f' < "$txt" | wc -c)
ziel="$wurzel/src/data/bauordnungen/zh/$bfs.json"
[ -e "$ziel" ] && { echo "$ziel gibt es schon; nicht überschrieben" >&2; exit 1; }
python3 -I - "$ziel" "$bfs" "$gemeinde" "$doc" "$seiten" <<'PY'
import json, sys, datetime
ziel, bfs, gemeinde, doc, seiten = sys.argv[1:]
roh = {
  "bfs": int(bfs), "kanton": "ZH", "gemeinde": gemeinde, "dokumentId": int(doc),
  "pbgFassung": "alt",
  "status": {"stufe": "roh", "angaben": 0, "geltung": "", "quelle": f"tools/bzo-einlesen, {seiten} Seiten Text"},
  "titel": "", "stand": "", "url": f"https://oerebdocs.zh.ch/getDoc?docid={doc}",
  "gelesen": datetime.date.today().isoformat(),
  "artikel": {"grundmasse": ""}, "hinweise": [
    "Rohfassung: pbgFassung erst nach Auskunft des Kantons (Dienst AreIVHBZH) setzen.",
    "Jede Zahl mit Fundstelle «Art. N (S. P)» in fund/artikel; pruefen.py sucht sie im Text."],
  "zonen": {},
}
json.dump(roh, open(ziel, "w"), ensure_ascii=False, indent=2); open(ziel, "a").write("\n")
print(ziel)
PY
echo "Text: $txt ($seiten Seiten)"
