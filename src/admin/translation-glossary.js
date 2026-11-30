// Names and established titles are immutable spans. They never enter the model,
// so a translated placeholder cannot silently turn a photographer into a surname.
export const protectedVocabulary = [
  'CutOff Gallery', 'Cut Off Gallery', 'French Touch', 'Cyril Villemain', 'Romain Bourven',
  'Marco Dos Santos', 'Willy Vainqueur', 'Foc Kan', 'David Dahan', 'Denis Rouvre',
  'Daft Punk', 'Justice', 'DJ Mehdi', 'DJ Medhi', 'Dee Nasty', 'Phoenix', 'Kendrick Lamar',
  'David Guetta', 'Pedro Winter', 'Thomas Bangalter', 'Guy-Manuel de Homem-Christo',
  'L’An-Fer', "L'An-Fer", 'l’An-Fer', "l'An-Fer", 'Paris Paris', 'Social Club',
  'Justitia Et Vis Divina', 'Untitled', 'Wild Rave Party', 'Homework', 'To Pimp a Butterfly',
  'Ed Banger', 'Musilac', 'Ilford', 'Hahnemühle',
];
const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function expression(extra = []) {
  const terms = [...new Set([...protectedVocabulary, ...extra].filter(value => typeof value === 'string' && value.trim() && value.length <= 200))].sort((a, b) => b.length - a.length);
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${terms.map(escape).join('|')})(?![\\p{L}\\p{N}])`, 'giu');
}
export function protectedSegments(text, extra = []) {
  const segments = []; let start = 0;
  for (const match of text.matchAll(expression(extra))) {
    if (match.index > start) segments.push({ text: text.slice(start, match.index), protected: false });
    segments.push({ text: match[0], protected: true }); start = match.index + match[0].length;
  }
  if (start < text.length) segments.push({ text: text.slice(start), protected: false });
  return segments;
}
export function assertProtectedTerms(source, result, extra = []) {
  const counts = value => {
    const result = new Map();
    for (const segment of protectedSegments(value, extra).filter(segment => segment.protected)) result.set(segment.text, (result.get(segment.text) || 0) + 1);
    return result;
  };
  const actual = counts(result);
  for (const [term, count] of counts(source)) if ((actual.get(term) || 0) < count) throw Object.assign(new Error('Un nom protégé a été modifié. La traduction n’a pas été appliquée.'), { code: 'PROTECTED_TERM_CHANGED' });
}

export async function translateProtectedText(text, translate, extra = []) {
  let result = '';
  for (const segment of protectedSegments(text, extra)) {
    if (segment.protected || !segment.text.trim() || !/[\p{L}\p{N}]/u.test(segment.text)) { result += segment.text; continue; }
    // Models often omit a leading comma or dash on a fragment. Keep those
    // separators outside the model too, otherwise "L’An-Fer, photographié"
    // can become "L’An-Ferphotographed" despite copying the name verbatim.
    const leading = segment.text.match(/^[^\p{L}\p{N}]*/u)[0], trailing = segment.text.match(/[^\p{L}\p{N}]*$/u)[0];
    const middle = segment.text.slice(leading.length, segment.text.length - trailing.length);
    const translated = await translate(middle);
    if (typeof translated !== 'string' || !translated.trim()) throw new Error('Empty translation');
    const core = translated.trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    if (!core) throw new Error('Empty translation');
    result += leading + core + trailing;
  }
  assertProtectedTerms(text, result, extra);
  return result;
}
