import test from 'node:test';
import assert from 'node:assert/strict';
import { translationChunks, joinTranslationChunks } from '../src/admin/translation-text.js';

test('long descriptions retain their last sentence and paragraph breaks', () => {
  const text = `${'Cette photographie raconte un concert mémorable. '.repeat(90).trim()}\n\nDernier paragraphe à conserver.`;
  const chunks = translationChunks(text, 'fr');
  assert.ok(chunks.filter(chunk => chunk.translate).every(chunk => chunk.text.length <= 420));
  assert.equal(joinTranslationChunks(chunks.map(chunk => chunk.text)), text);
});

test('a long sentence without punctuation retains all its words', () => {
  const text = Array.from({ length: 700 }, (_, index) => `mot${index}`).join(' ');
  const chunks = translationChunks(text, 'fr');
  assert.ok(chunks.length > 1);
  assert.ok(chunks.every(chunk => chunk.text.length <= 420));
  assert.equal(joinTranslationChunks(chunks.map(chunk => chunk.text)), text);
});

test('reassembled translated sentences retain paragraph boundaries', () => {
  assert.equal(joinTranslationChunks(['First sentence.', 'Second sentence.', '\n\n', 'Last paragraph.']), 'First sentence. Second sentence.\n\nLast paragraph.');
  assert.equal(joinTranslationChunks(translationChunks('', 'en').map(chunk => chunk.text)), '');
});
