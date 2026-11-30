import imported from '../data/catalogue-import.json' with { type: 'json' };
import { photographers as legacyPhotographers } from '../data/photographers.js';
import { artworks } from '../data/artworks.js';
import { localizePhotographer, localizeArtwork } from '../data/translations.js';

const copyFields = ['title', 'artist', 'description', 'location', 'medium', 'formats'];
const copy = (work) => Object.fromEntries(copyFields.map((key) => [key, work[key]]));
export function createLegacySeedDocument() {
  return JSON.parse(JSON.stringify({
    schemaVersion: 1,
    artworks: artworks.map((work) => ({
      ...work,
      photographerId: work.photographerId || 'willy-vainqueur',
      translations: { fr: { ...copy(localizeArtwork(work, 'fr')), availability: 'Sur demande' }, en: { ...copy(work), availability: 'On inquiry' } },
      crop: { x: 50, y: 50 },
      imageAdjustments: { brightness: 1, contrast: 1 },
      detailsFont: 'sans',
    })),
    home: {
      root: { props: {} },
      content: [
        { type: 'Hero', props: { id: 'hero', artworkIds: ['daft-punk', 'mehdi-and-friends', 'justice-home', 'kendrick-lamar', 'dee-nasty'] } },
        { type: 'Marquee', props: { id: 'marquee' } },
        { type: 'Collection', props: { id: 'collection', artworkIds: ['daft-punk', 'mehdi-and-friends', 'daft-punk-untitled', 'phoenix', 'kendrick-lamar', 'dee-nasty'], columns: 2 } },
        { type: 'Introduction', props: { id: 'introduction',
          fr: 'Espace dédié à la photographie des scènes rap et électronique,\nCutOff Gallery digge dans les archives des auteurs-photographes pour dénicher des clichés rares et puissants, ceux qui méritent d’être figés sur papier pour leur valeur artistique et historique.',
          en: 'A space dedicated to photography from the rap and electronic music scenes,\nCutOff Gallery digs through photographers’ archives to uncover rare and powerful images, those that deserve to be preserved on paper for their artistic and historical value.',
        } },
      ],
    },
    museum: { artworkIds: artworks.map((work) => work.id) },
  }));
}


export function createSeedDocument() {
  const legacy = createLegacySeedDocument();
  const catalogue = imported.artworks.map((source) => {
    const previous = legacy.artworks.find((work) => work.id === source.id);
    const work = {
      ...previous, ...source,
      crop: { x: 50, y: 50 }, imageAdjustments: { brightness: 1, contrast: 1 }, detailsFont: 'sans',
    };
    Object.assign(work, work.translations.en);
    return work;
  });
  const photographers = Object.fromEntries(Object.values(imported.photographers).map((source) => {
    const previous = legacyPhotographers[source.id];
    const profile = { ...previous, ...source, portrait: previous?.portrait || '', facts: previous?.facts || [] };
    profile.translations = Object.fromEntries(['fr', 'en'].map((language) => [language, {
      ...source.translations[language],
      portraitAlt: localizePhotographer(previous, language)?.portraitAlt || '',
    }]));
    Object.assign(profile, profile.translations.en);
    profile.sources = [{ label: 'Cut Off Gallery', url: catalogue.find((work) => work.photographerId === source.id).originalUrl }];
    return [source.id, profile];
  }));
  const document = {
    ...legacy, schemaVersion: 2, artworks: catalogue, photographers,
    interviews: imported.interviews, pages: imported.pages,
    museum: { artworkIds: catalogue.map((work) => work.id) },
  };
  for (const section of document.home.content) {
    if (section.type === 'Hero') section.props.artworkIds = section.props.artworkIds.map((id) => id === 'justice-home' ? 'justice' : id);
    if (section.type === 'Collection') section.props.artworkIds.push('justice', 'david-guetta');
  }
  return structuredClone(document);
}
