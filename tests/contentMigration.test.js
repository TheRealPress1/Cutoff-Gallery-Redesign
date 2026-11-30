import test from 'node:test';
import assert from 'node:assert/strict';
import { createLegacySeedDocument, createSeedDocument } from '../src/content/seed.js';
import { migrateDocument } from '../src/content/migrate.js';
import provenance from '../src/data/catalogue-import-sources.json' with { type: 'json' };
import schema from '../shared/gallery-document.cjs';
import { createInitialState, prepareCommit, validateStoreState } from '../server/content-store-state.mjs';

const headings = (doc) => doc.home.content.map((section) => section.type);

test('source catalogue contains eight works, truthful editions and all published bilingual interviews', () => {
  const document = schema.validateDocument(createSeedDocument());
  assert.equal(document.schemaVersion, 2);
  assert.equal(document.artworks.length, 8);
  assert.equal(Object.keys(document.photographers).length, 7);
  assert.deepEqual(Object.fromEntries(document.artworks.map((work) => [work.id, work.editionSize])), {
    'daft-punk': 25, 'kendrick-lamar': 10, 'mehdi-and-friends': 25, 'daft-punk-untitled': 25,
    'dee-nasty': 15, phoenix: 12, justice: 23, 'david-guetta': 10,
  });
  assert.equal(document.artworks.find(({ id }) => id === 'kendrick-lamar').year, 2014);
  assert.equal(document.artworks.find(({ id }) => id === 'justice').year, 2006);
  assert.equal(Object.keys(document.interviews).length, 6);
  assert.equal(document.artworks.find(({ id }) => id === 'david-guetta').interviewId, undefined);
  assert.equal(document.artworks.find(({ id }) => id === 'phoenix').interviewId, undefined);
  for (const interview of Object.values(document.interviews)) {
    for (const [language, copy] of Object.entries(interview.translations)) {
      const source = provenance.sources.find((entry) => entry.entity + '-interview' === interview.id && entry.language === language);
      assert.ok(copy.body.split(/\s+/).length > 500);
      assert.equal(copy.body.split(/\s+/).length, source.interviewWords, 'Every imported interview word remains present');
    }
  }
  assert.match(document.photographers['david-dahan'].translations.fr.intro, /2014/);
  assert.match(document.photographers['david-dahan'].translations.fr.bio.join('\n'), /Emulsion|argentique/);
  assert.match(document.pages.legal.translations.fr.body, /Squarespace/);
  assert.match(document.artworks[0].translations.fr.specifications, /hologramme/);
  assert.equal(document.interviews['daft-punk-interview'].audioUrl, 'https://soundcloud.com/cutoff-gallery/daft-punk-dj-set-1996-by-cyril');
});

test('explicit migration retains owner changes, original image references and independent ordering', () => {
  const old = createLegacySeedDocument();
  old.artworks[0].translations.fr.title = 'Titre modifié par le propriétaire';
  old.artworks[0].translations.en.description = 'A deliberately edited owner description.';
  Object.assign(old.artworks[0], { image: '/api/gallery/assets/123456789abcdef', width: 800, height: 600, aspectRatio: 4 / 3, crop: { x: 24, y: 71 }, imageAdjustments: { brightness: 1.12, contrast: 0.9 }, detailsFont: 'serif' });
  old.artworks[1].year = 2013;
  old.home.content.reverse();
  old.home.content.find((section) => section.type === 'Collection').props.artworkIds.reverse();
  old.home.content.find((section) => section.type === 'Introduction').props.fr = 'Introduction sauvegardée.';
  old.museum.artworkIds = ['phoenix', 'daft-punk', 'dee-nasty', 'kendrick-lamar', 'mehdi-and-friends', 'daft-punk-untitled'];
  const original = structuredClone(old);
  const migrated = migrateDocument(old);
  assert.deepEqual(old, original, 'Input/history must not be mutated');
  const work = migrated.artworks.find(({ id }) => id === 'daft-punk');
  assert.equal(work.translations.fr.title, old.artworks[0].translations.fr.title);
  assert.equal(work.translations.en.description, old.artworks[0].translations.en.description);
  assert.equal(work.image, old.artworks[0].image);
  assert.deepEqual(work.crop, old.artworks[0].crop);
  assert.deepEqual(work.imageAdjustments, old.artworks[0].imageAdjustments);
  assert.equal(work.detailsFont, 'serif');
  assert.equal(migrated.artworks[1].year, 2013);
  assert.deepEqual(headings(migrated), headings(old));
  assert.deepEqual(migrated.museum.artworkIds, [...old.museum.artworkIds, 'justice', 'david-guetta']);
  assert.deepEqual(migrated.home.content.find((section) => section.type === 'Collection').props.artworkIds, [...old.home.content.find((section) => section.type === 'Collection').props.artworkIds, 'justice', 'david-guetta']);
  assert.deepEqual(migrateDocument(migrated), migrated, 'Migration must be idempotent');
});

test('historical v1 publication is unchanged when a migrated v2 draft is committed', () => {
  const previous = createInitialState(createLegacySeedDocument());
  const original = structuredClone(previous.versions[0]);
  const next = structuredClone(previous);
  next.draft = migrateDocument(previous.draft);
  const prepared = prepareCommit(previous, next).state;
  assert.equal(prepared.draft.schemaVersion, 2);
  assert.deepEqual(prepared.versions[0], original);
  assert.deepEqual(validateStoreState(prepared).versions[0], original);
});

test('server rejects unsafe public paths, broken relationships and invalid SEO values', () => {
  const cases = [
    (doc) => doc.pages.contact.path = '/api/gallery/draft',
    (doc) => doc.artworks[0].image = 'javascript:alert(1)',
    (doc) => doc.photographers['cyril-villemain'].portrait = '//external.invalid/image.jpg',
    (doc) => doc.photographers['cyril-villemain'].sources[0].url = 'javascript:alert(1)',
    (doc) => doc.artworks[0].seo.fr.title = '',
    (doc) => doc.artworks[0].seo.en.imageAlt = ' ',
    (doc) => doc.pages.home.socialArtworkId = '../../private',
    (doc) => doc.artworks[0].interviewId = 'justice-interview',
    (doc) => doc.artworks[0].editionSize = 0,
    (doc) => doc.interviews['daft-punk-interview'].audioUrl = 'https://evil.invalid/tracking',
    (doc) => doc.artworks[0].originalUrl = 'https://cutoffgallery.art/collection/new-unknown-slug',
    (doc) => doc.artworks[0].originalUrl = doc.artworks[1].originalUrl,
  ];
  for (const mutate of cases) { const document = createSeedDocument(); mutate(document); assert.throws(() => schema.validateDocument(document)); }
});
