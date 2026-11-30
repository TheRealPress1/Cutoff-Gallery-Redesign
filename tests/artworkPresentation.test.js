import test from 'node:test';
import assert from 'node:assert/strict';
import schema from '../shared/gallery-document.cjs';
import { createSeedDocument } from '../src/content/seed.js';
import { artworkImageStyle } from '../src/content/artwork-presentation.js';
import { localizeArtwork } from '../src/data/translations.js';

test('existing drafts migrate to a neutral presentation without changing their copy or original image', () => {
  const document = createSeedDocument();
  const image = document.artworks[0].image;
  delete document.artworks[0].imageAdjustments;
  delete document.artworks[0].detailsFont;
  delete document.artworks[0].translations.fr.availability;
  const migrated = schema.validateDocument(document).artworks[0];
  assert.deepEqual(migrated.imageAdjustments, { brightness: 1, contrast: 1 });
  assert.equal(migrated.detailsFont, 'sans');
  assert.equal(migrated.image, image);
  assert.equal(migrated.translations.fr.availability, 'Sur demande');
  assert.equal(migrated.translations.fr.description, document.artworks[0].translations.fr.description);
});

test('server validation rejects unsupported styles, unsafe adjustment values and invalid print formats', () => {
  const cases = [work => work.imageAdjustments.brightness = 5, work => work.imageAdjustments.contrast = '1', work => work.detailsFont = 'custom-css', work => work.translations.fr.formats = [''], work => work.translations.en.availability = ''];
  for (const mutate of cases) {
    const document = createSeedDocument(); mutate(document.artworks[0]);
    assert.throws(() => schema.validateDocument(document));
  }
});

test('both languages retain the same image treatment and independently edited print specifications', () => {
  const document = createSeedDocument();
  Object.assign(document.artworks[0], { imageAdjustments: { brightness: 1.12, contrast: 0.94 }, detailsFont: 'serif' });
  document.artworks[0].translations.fr.availability = 'Encadrement sur commande';
  document.artworks[0].translations.en.availability = 'Framing to order';
  const work = schema.validateDocument(document).artworks[0];
  const fr = localizeArtwork(work, 'fr'), en = localizeArtwork(work, 'en');
  assert.equal(fr.availability, 'Encadrement sur commande');
  assert.equal(en.availability, 'Framing to order');
  assert.deepEqual(artworkImageStyle(fr), artworkImageStyle(en));
  assert.equal(artworkImageStyle(fr).filter, 'brightness(1.12) contrast(0.94)');
  assert.equal(fr.detailsFont, en.detailsFont);
});
