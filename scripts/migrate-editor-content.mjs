import { randomBytes } from 'node:crypto';
import { stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createLocalGitStore } from '../server/git-store.mjs';
import { migrateDocument } from '../src/content/migrate.js';

// Explicit local upgrade, never an automatic rewrite of publication history.
const directory = resolve(process.argv.find(argument => argument.startsWith('--directory='))?.split('=').slice(1).join('=') || '.context/gallery-content.git');
await stat(directory);
const store = await createLocalGitStore({ directory });
const snapshot = await store.read();
const published = snapshot.state.versions.find(version => version.id === snapshot.state.publishedVersion);
if (snapshot.state.draft.schemaVersion === 2 && published.document.schemaVersion === 2) {
  console.log('The local catalogue already uses the current content format.');
} else {
  const state = structuredClone(snapshot.state);
  state.draft = migrateDocument(state.draft);
  if (published.document.schemaVersion !== 2) {
    const id = `catalogue-v2-${Date.now().toString(36)}-${randomBytes(4).toString('hex')}`;
    state.versions.unshift({ id, createdAt: new Date().toISOString(), document: migrateDocument(published.document) });
    state.publishedVersion = id;
  }
  if (!process.argv.includes('--apply')) {
    console.log(`Ready to upgrade the local draft and publication to ${state.draft.artworks.length} works. ${snapshot.state.versions.length} existing versions will be retained. Run with --apply after making a private content mirror.`);
  } else {
    const revision = await store.commit(snapshot.revision, state);
    console.log(`Local catalogue upgraded at ${revision}. ${snapshot.state.versions.length} existing versions retained unchanged. Restart the local editor API to refresh its public release.`);
  }
}
