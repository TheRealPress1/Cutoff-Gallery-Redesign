import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedDocument, createLegacySeedDocument } from '../src/content/seed.js';
import { seoEntities, textEntities, updateEntity, seoKeyForRoute } from '../src/admin/editor-content.js';
import { draftIssue, prepareEditorDraft } from '../src/admin/draft-validation.js';
import { draftPreviewUrl, normalizePreviewRoute } from '../src/admin/preview-routes.js';

test('SEO edits use the shared document and preserve unrelated artwork, language and page content', () => {
  const original = createSeedDocument();
  const entity = seoEntities(original).find(item => item.key === 'artwork:daft-punk');
  const next = updateEntity(original, entity, work => ({ ...work, seo: { ...work.seo, en: { ...work.seo.en, title: 'Reviewed English title' } } }));
  assert.equal(next.artworks.find(work => work.id === 'daft-punk').seo.en.title, 'Reviewed English title');
  assert.deepEqual(next.artworks.find(work => work.id === 'daft-punk').seo.fr, entity.value.seo.fr);
  assert.deepEqual(next.pages, original.pages);
  assert.deepEqual(next.interviews, original.interviews);
  assert.deepEqual(next.museum, original.museum);
  assert.deepEqual(next.artworks.filter(work => work.id !== 'daft-punk'), original.artworks.filter(work => work.id !== 'daft-punk'));
  assert.notEqual(entity.value.seo.en.title, 'Reviewed English title');
  assert.equal(draftIssue(next), null);
});

test('missing English SEO and invalid edition counts point to the correct editor fields', () => {
  const document = createSeedDocument();
  document.pages.about.seo.en.description = ' ';
  assert.deepEqual({ ...draftIssue(document), message: '' }, { tab: 'seo', entityKey: 'page:about', field: 'Description SEO — English', language: 'en', message: '' });
  document.artworks[0].editionSize = 0;
  assert.equal(draftIssue(document).field, 'Nombre d’exemplaires');
  document.artworks[0].editionSize = 25;
  document.artworks[0].artistProofs = 1.5;
  assert.equal(draftIssue(document).field, 'Épreuves d’artiste');
});

test('shared interview editing retains every paragraph and identifies incomplete body text', () => {
  const document = createSeedDocument();
  const entity = textEntities(document).find(item => item.kind === 'interview');
  const body = `${entity.value.translations.en.body}\n\nA final reviewed sentence.`;
  const next = updateEntity(document, entity, record => ({ ...record, translations: { ...record.translations, en: { ...record.translations.en, body } } }));
  assert.equal(prepareEditorDraft(next).interviews[entity.id].translations.en.body, body);
  assert.equal(draftIssue(next), null);
  next.interviews[entity.id].translations.en.body = '';
  assert.equal(draftIssue(next).entityKey, entity.key);
  assert.equal(draftIssue(next).field, 'Entretien complet — English');
});

test('preview targets remain local approved routes and preserve private English mode', () => {
  const document = createSeedDocument();
  const path = new URL(document.artworks[0].originalUrl).pathname;
  assert.equal(normalizePreviewRoute(path, document), path);
  assert.equal(normalizePreviewRoute('/photographers/willy-vainqueur', document), '/photographes/willy-vainqueur');
  assert.equal(seoKeyForRoute(document, '/photographers/willy-vainqueur'), 'photographer:willy-vainqueur');
  assert.equal(seoKeyForRoute(document, '/missing-page'), null);
  assert.equal(normalizePreviewRoute('https://foreign.example/admin', document), '/');
  assert.equal(draftPreviewUrl(path, 'en'), `${path}?preview=draft&lang=en`);
  assert.equal(normalizePreviewRoute('/collection', createLegacySeedDocument()), '/collection');
});
