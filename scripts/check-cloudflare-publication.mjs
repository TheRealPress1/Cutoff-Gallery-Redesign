import { readFile } from 'node:fs/promises';
import { createContentStore } from '../server/git-store.mjs';

// A delayed build must not deploy content superseded before upload begins.
// This is an additional guard, not a replacement for hosted build ordering.
const built = JSON.parse(await readFile('dist-cloudflare/content-version.json', 'utf8'));
if (process.env.GALLERY_CONTENT_REPO || process.env.GALLERY_GITHUB_TOKEN || process.env.GALLERY_LOCAL_CONTENT_DIR) {
  const store = await createContentStore(process.env);
  const latest = await store.read();
  if (latest.state.publishedVersion !== built.version) throw new Error('A newer gallery publication exists. Rebuild before deploying.');
}
console.log('Cloudflare publication check passed.');
