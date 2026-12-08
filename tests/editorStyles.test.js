import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { editorFonts } from '../scripts/editor-fonts.mjs';

test('production Puck CSS keeps editor styles without a blocking font CDN dependency', async () => {
  const source = fileURLToPath(import.meta.resolve('@puckeditor/core/puck.css'));
  const original = await readFile(source, 'utf8');
  const result = await build({
    configFile: false, publicDir: false, logLevel: 'silent',
    plugins: [editorFonts()],
    build: { write: false, rollupOptions: { input: source } },
  });
  const css = result.output.filter(file => file.type === 'asset' && file.fileName.endsWith('.css')).map(file => String(file.source)).join('\n');
  assert.ok(css.length > 10000, 'The actual Puck component styles must remain in the bundle');
  assert.match(css, /--puck-font-family/);
  assert.match(css, /--puck-color/);
  assert.doesNotMatch(css, /cdn\.puck\.run/);
  assert.doesNotMatch(css, /@import\s+(?:url\()?\s*["']?https?:/);
  assert.equal(await readFile(source, 'utf8'), original, 'Dependencies must not be modified on disk');
});
