// Die Ausschreibung eines Baugesuchs aus dem XML des Amtsblatts, so weit CALC
// sie zeigt (15. Dezember, Julian: «die Dokumente direkt da ... und füg die
// direkt ein»). Nur, was zum Bau gehört: Projekt, Ort, Kataster und Zone,
// Projektverfasser (nur Firmen), Auflage, Ausnahmen, Frist. Die
// Bauherrschaft nicht: dort stehen oft Privatpersonen.

const ENTITAETEN = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** Text ohne Auszeichnung: die Kantone schreiben HTML (als &lt;p&gt;) in die Felder. */
export function klar(s) {
  if (s == null) return null;
  const t = String(s)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(parseInt(e.slice(1).replace(/^x/i, ''), /^#x/i.test(e) ? 16 : 10)) : ENTITAETEN[e.toLowerCase()] ?? m))
    .replace(/<br\s*\/?>|<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
  return t || null;
}

/** Der Inhalt des ersten Elements mit diesem Namen (mit oder ohne Präfix), innerhalb von `in`. */
function teil(xml, name) {
  if (!xml) return null;
  const m = new RegExp(`<(?:[\\w-]+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${name}>`).exec(xml);
  return m ? m[1] : null;
}
const alle = (xml, name) => (xml ? [...xml.matchAll(new RegExp(`<(?:[\\w-]+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${name}>`, 'g'))].map(m => m[1]) : []);
const feld = (xml, ...pfad) => klar(pfad.reduce((x, n) => teil(x, n), xml));

function adresse(a) {
  if (!a) return null;
  const strasse = [feld(a, 'street'), feld(a, 'houseNumber')].filter(Boolean).join(' ');
  const ort = [feld(a, 'swissZipCode'), feld(a, 'town')].filter(Boolean).join(' ');
  return [strasse, ort].filter(Boolean).join(', ') || null;
}

export function ausschreibungAus(xml) {
  if (!xml || !/<(?:[\w-]+:)?publication[\s>]/.test(xml)) return null;
  const meta = teil(xml, 'meta'), inhalt = teil(xml, 'content') ?? '';
  const titel = teil(meta, 'title');
  const verfasser = teil(inhalt, 'projectFramer');
  const relation = teil(teil(inhalt, 'districtCadastre'), 'relation');
  return {
    nummer: feld(meta, 'publicationNumber'),
    datum: feld(meta, 'publicationDate'),
    titel: feld(titel, 'de') ?? klar(titel),
    projekt: feld(inhalt, 'projectDescription'),
    ort: adresse(teil(teil(inhalt, 'projectLocation'), 'address')),
    kataster: feld(relation, 'cadastre'),
    zone: feld(relation, 'buildingZone') ?? feld(inhalt, 'useZoneSuperstructureRegulations'),
    verfasser: alle(verfasser, 'company').map(c => feld(c, 'name')).filter(Boolean),
    auflage: feld(inhalt, 'locationCirculationOffice'),
    ausnahmen: feld(inhalt, 'exemptions'),
    frist: feld(inhalt, 'entryDeadline'),
    stelle: feld(meta, 'registrationOffice', 'displayName') ?? feld(inhalt, 'registrationOffice'),
  };
}
