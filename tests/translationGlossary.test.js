import test from 'node:test';
import assert from 'node:assert/strict';
import { assertProtectedTerms, protectedSegments, translateProtectedText } from '../src/admin/translation-glossary.js';

test('photographer, artist and venue names never enter the translation model', async () => {
  const calls = [];
  const source = 'Photographie de Willy Vainqueur. Daft Punk à L’An-Fer, French Touch.';
  const result = await translateProtectedText(source, async text => { calls.push(text); return text.replace('Photographie de', 'Photograph by').replace('à', 'at'); });
  assert.equal(result, 'Photograph by Willy Vainqueur. Daft Punk at L’An-Fer, French Touch.');
  assert.ok(calls.every(text => !/Willy|Daft|An-Fer|French Touch/.test(text)));
});

test('protected spans retain repeated names, casing, paragraph breaks and literal punctuation', async () => {
  const source = 'Justice et DJ Mehdi.\n\nJustice avec Artist (A) et Untitled.';
  const result = await translateProtectedText(source, async text => text.replace('et', 'and').replace('avec', 'with'), ['Artist (A)']);
  assert.equal(result, 'Justice and DJ Mehdi.\n\nJustice with Artist (A) and Untitled.');
  assert.equal(protectedSegments('injustice et Justice').filter(part => part.protected).length, 1);
  assert.deepEqual(protectedSegments('Artist A', ['Artist (A)']), [{ text: 'Artist A', protected: false }]);
});

test('a changed or lost protected name fails the proposal integrity check', () => {
  assert.throws(() => assertProtectedTerms('Willy Vainqueur', 'Willy Winner'), /nom protégé/);
  assert.throws(() => assertProtectedTerms('Justice et Justice', 'Justice'), /nom protégé/);
  assert.doesNotThrow(() => assertProtectedTerms('Denis Rouvre', 'A photograph by Denis Rouvre'));
});

test('a model that drops separators cannot merge a protected name with the next word', async () => {
  const inputs = [];
  const result = await translateProtectedText('Daft Punk à L’An-Fer, photographiés par Cyril Villemain.', async text => {
    inputs.push(text);
    return text === 'à' ? 'at' : 'photographed by.';
  });
  assert.equal(result, 'Daft Punk at L’An-Fer, photographed by Cyril Villemain.');
  assert.deepEqual(inputs, ['à', 'photographiés par']);
});
