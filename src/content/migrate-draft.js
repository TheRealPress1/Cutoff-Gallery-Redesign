import { createSeedDocument, createLegacySeedDocument } from './seed.js';

const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const clone = (value) => structuredClone(value);

/** Explicit upgrade only. Never call this while reading publication history. */
export function migrateDraft(input) {
  if (!input || ![1, 2].includes(input.schemaVersion)) throw new Error('Unsupported document version.');
  const previous = clone(input);
  if (previous.schemaVersion === 2) return previous;
  const baseline = createLegacySeedDocument();
  const next = createSeedDocument();
  next.artworks = previous.artworks.map((oldWork) => {
    const original = baseline.artworks.find((work) => work.id === oldWork.id);
    const imported = next.artworks.find((work) => work.id === oldWork.id);
    const work = clone(imported);
    // Preserve the owner's actual edits. Replace prototype defaults only.
    for (const key of ['image', 'width', 'height', 'aspectRatio', 'crop', 'imageAdjustments', 'detailsFont']) work[key] = clone(oldWork[key]);
    if (oldWork.year !== original.year) work.year = oldWork.year;
    for (const language of ['fr', 'en']) {
      for (const [key, value] of Object.entries(oldWork.translations[language])) {
        if (!equal(value, original.translations[language][key])) work.translations[language][key] = clone(value);
      }
    }
    return work;
  }).concat(next.artworks.filter((work) => !previous.artworks.some((oldWork) => oldWork.id === work.id)));
  next.home = clone(previous.home);
  for (const section of next.home.content) {
    if (section.type === 'Hero') section.props.artworkIds = section.props.artworkIds.map((id) => id === 'justice-home' ? 'justice' : id);
    if (section.type === 'Collection') section.props.artworkIds.push(...next.artworks.map((work) => work.id).filter((id) => !section.props.artworkIds.includes(id)));
  }
  next.museum.artworkIds = [...previous.museum.artworkIds, ...next.artworks.map((work) => work.id).filter((id) => !previous.museum.artworkIds.includes(id))];
  return next;
}
