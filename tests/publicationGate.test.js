import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLocalGitStore } from '../server/git-store.mjs';
import { createEditorHandler } from '../server/editor-server.mjs';

async function fixture(t, { local = false, configured = true } = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'gallery-publication-gate-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  // Exercise the actual Git compare-and-swap, not a sequential in-memory mock.
  const store = await createLocalGitStore({ directory: join(directory, 'content.git') });
  const initial = await store.read();
  const origin = local ? 'http://127.0.0.1:5187' : 'https://gallery-proof.invalid';
  const state = { live: initial.state.publishedVersion, readError: false, liveReads: 0, deployments: [] };
  const handler = createEditorHandler({
    store, config: { GALLERY_SITE_ORIGIN: origin, GALLERY_DEPLOY_PROVIDER: 'cloudflare' },
    auth: { origin, provider: local ? 'credentials' : 'github', async owner() { return { id: 'fixture-owner' }; } },
    ...(configured ? { deploy: async snapshot => {
      state.deployments.push(snapshot.state.publishedVersion);
      return { status: 'pending' };
    } } : {}),
    liveVersion: async () => {
      state.liveReads++;
      if (state.readError) throw new Error('Fixture live-marker failure');
      return state.live;
    },
  });
  async function request(path, body, method = 'POST') {
    const response = await handler(new Request(origin + '/api/gallery/' + path, {
      method, headers: { Origin: origin, 'X-Gallery-Editor': '1', 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    }));
    return { status: response.status, data: await response.json() };
  }
  return { store, initial, state, request };
}

test('hosted pending publication blocks publish/restore without blocking draft save or deployment retry', async t => {
  const { store, initial, state, request } = await fixture(t);
  const first = await request('publish', { revision: initial.revision });
  assert.equal(first.status, 200);
  assert.equal(first.data.deployment.status, 'pending');
  const pending = await store.read();
  for (const [path, body] of [
    ['publish', { revision: pending.revision }],
    ['restore', { revision: pending.revision, version: initial.state.publishedVersion }],
  ]) {
    const denied = await request(path, body);
    assert.equal(denied.status, 409);
    assert.match(denied.data.error, /publication précédente n’est pas encore en ligne/);
    assert.deepEqual(await store.read(), pending);
    assert.equal(state.deployments.length, 1);
  }
  const document = structuredClone(pending.state.draft);
  document.artworks[0].translations.fr.title = 'Brouillon pendant le déploiement';
  const saved = await request('draft', { revision: pending.revision, document }, 'PUT');
  assert.equal(saved.status, 200);
  assert.equal((await store.read()).state.publishedVersion, first.data.version);
  const retry = await request('deployment', { revision: saved.data.revision });
  assert.equal(retry.status, 200);
  assert.deepEqual(state.deployments, [first.data.version, first.data.version]);
  state.live = first.data.version;
  const restored = await request('restore', { revision: saved.data.revision, version: initial.state.publishedVersion });
  assert.equal(restored.status, 200);
  assert.deepEqual(restored.data.document, initial.state.draft);
  assert.equal((await store.read()).state.versions.at(-1).restoredFrom, initial.state.publishedVersion);
});

test('two hosted requests with the same live revision cannot commit competing publish/restore operations', async t => {
  const { store, initial, state, request } = await fixture(t);
  const changed = structuredClone(initial.state.draft);
  changed.artworks[0].translations.en.title = 'Competing publication';
  const saved = await request('draft', { revision: initial.revision, document: changed }, 'PUT');
  assert.equal(saved.status, 200);
  const results = await Promise.all([
    request('publish', { revision: saved.data.revision }),
    request('restore', { revision: saved.data.revision, version: initial.state.publishedVersion }),
  ]);
  assert.deepEqual(results.map(result => result.status).sort(), [200, 409]);
  const accepted = results.find(result => result.status === 200).data;
  const snapshot = await store.read();
  assert.equal(snapshot.state.versions.length, initial.state.versions.length + 1);
  assert.equal(snapshot.state.publishedVersion, accepted.version);
  assert.deepEqual(snapshot.state.draft, accepted.document);
  assert.deepEqual(state.deployments, [accepted.version]);
});

test('missing or unreadable hosted live marker cannot advance content history', async t => {
  const { store, initial, state, request } = await fixture(t);
  for (const unreadable of [false, true]) {
    state.live = null;
    state.readError = unreadable;
    for (const path of ['publish', 'restore']) {
      const denied = await request(path, { revision: initial.revision, version: initial.state.publishedVersion });
      assert.equal(denied.status, 503);
      assert.match(denied.data.error, /Impossible de vérifier la publication en ligne/);
      assert.deepEqual(await store.read(), initial);
    }
  }
  assert.deepEqual(state.deployments, []);
});

test('local demonstrations still publish and restore without a hosted live marker', async t => {
  const { store, initial, state, request } = await fixture(t, { local: true });
  state.readError = true;
  const document = structuredClone(initial.state.draft);
  document.artworks[0].translations.fr.title = 'Démonstration locale';
  const saved = await request('draft', { revision: initial.revision, document }, 'PUT');
  const published = await request('publish', { revision: saved.data.revision });
  assert.equal(published.status, 200);
  const restored = await request('restore', { revision: published.data.revision, version: initial.state.publishedVersion });
  assert.equal(restored.status, 200);
  assert.deepEqual((await store.read()).state.draft, initial.state.draft);
  assert.equal(state.liveReads, 0);
  assert.equal(state.deployments.length, 2);
});

test('an editor without a deployment connection retains its explicit unconfigured publication state', async t => {
  const { initial, state, request } = await fixture(t, { configured: false });
  state.readError = true;
  const publication = await request('publish', { revision: initial.revision });
  assert.equal(publication.status, 200);
  assert.equal(publication.data.deployment.status, 'unconfigured');
  assert.equal(state.liveReads, 0);
});
