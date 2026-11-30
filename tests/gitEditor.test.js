import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import { randomBytes, createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const enabled = process.env.RUN_GIT_EDITOR_TESTS === '1';
const clone = (value) => structuredClone(value);
const hash = (value) => createHash('sha256').update(Buffer.from(value)).digest('hex');

test('OAuth authorization uses the stable GitHub account identity rather than Auth.js user UUID', async () => {
  const { ownerIdentity } = await import('../server/editor-auth.mjs');
  assert.equal(ownerIdentity({ local: false, user: { id: 'random-authjs-uuid' }, account: { provider: 'github', providerAccountId: '1234567' } }), '1234567');
  assert.equal(ownerIdentity({ local: false, user: { id: '1234567' }, account: { provider: 'github', providerAccountId: '9999999' } }), '9999999');
  assert.equal(ownerIdentity({ local: false, user: { id: '1234567' }, account: { provider: 'credentials', providerAccountId: '1234567' } }), '');
  assert.equal(ownerIdentity({ local: true, user: { id: 'local-owner' } }), 'local-owner');
});

async function run(command, args, { cwd = root, env = {}, input } = {}) {
  const child = spawn(command, args, { cwd, env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'pipe'] });
  const output = []; let errors = '';
  child.stdout.on('data', (chunk) => output.push(chunk));
  child.stderr.on('data', (chunk) => { errors += chunk; });
  child.stdin.end(input);
  const status = await new Promise((resolve, reject) => { child.once('exit', resolve); child.once('error', reject); });
  assert.equal(status, 0, `${command} failed: ${errors.slice(-2000)}`);
  return Buffer.concat(output).toString().trim();
}

// Uses actual Git objects, Auth.js sessions and HTTP requests. No remote resources.
test('Git editor: owner workflow, private builds, conflict safety and recoverable publication', { skip: !enabled, timeout: 180000 }, async (t) => {
  const { createLocalGitStore } = await import('../server/git-store.mjs');
  const { createEditorHandler } = await import('../server/editor-server.mjs');
  const { validateImageWithSharp } = await import('../server/image-validation-node.mjs');
  const { createLocalServer } = await import('../server/local-server.mjs');
  const { authConfiguration } = await import('../server/editor-auth.mjs');
  const { buildContent } = await import('../scripts/build-content.mjs');
  const { encode } = await import('@auth/core/jwt');
  await mkdir(path.join(root, '.context'), { recursive: true });
  const workspace = await mkdtemp(path.join(root, '.context', 'git-editor-proof-'));
  let repository = path.join(workspace, 'content.git');
  let store = await createLocalGitStore({ directory: repository });
  let publicDirectory = path.join(workspace, 'release-seed');
  await buildContent({ env: { GALLERY_LOCAL_CONTENT_DIR: repository }, outputDirectory: publicDirectory });
  let deployMode = 'success';
  let releaseNumber = 0;
  let handler;
  let server;
  let origin;
  let failures = 0;
  const scenario = (name, runScenario) => t.test(name, async () => {
    try { await runScenario(); } catch (error) { failures += 1; throw error; }
  });
  const config = {
    GALLERY_LOCAL_AUTH: '1', AUTH_SECRET: randomBytes(32).toString('base64url'),
    GALLERY_OWNER_EMAIL: 'owner@git-editor-proof.example', GALLERY_OWNER_PASSWORD: randomBytes(24).toString('base64url'),
  };
  const loadPublic = async () => JSON.parse(await readFile(path.join(publicDirectory, 'content/published.json')));
  async function deploy(snapshot) {
    if (deployMode === 'pending') return { status: 'pending', message: 'Local test deployment held for verification.' };
    if (deployMode === 'failure') throw new Error('Deliberate isolated deployment failure.');
    const next = path.join(workspace, `release-${++releaseNumber}`);
    await buildContent({ env: { GALLERY_LOCAL_CONTENT_DIR: repository, GALLERY_BUILD_REVISION: snapshot.revision }, outputDirectory: next });
    publicDirectory = next;
    return { status: 'live', liveVersion: (await loadPublic()).version };
  }
  async function start(port = 0) {
    const reserve = createServer();
    await new Promise((resolve) => reserve.listen(port, '127.0.0.1', resolve));
    const assignedPort = reserve.address().port;
    await new Promise((resolve) => reserve.close(resolve));
    origin = `http://127.0.0.1:${assignedPort}`;
    config.GALLERY_SITE_ORIGIN = origin;
    const options = { store, config, deploy, liveVersion: async () => (await loadPublic()).version, validateImage: validateImageWithSharp };
    handler = createEditorHandler(options);
    server = createLocalServer({ ...options, publicDirectory: () => publicDirectory });
    await new Promise((resolve) => server.listen(assignedPort, '127.0.0.1', resolve));
  }
  async function stop() {
    if (server) { await new Promise((resolve) => server.close(resolve)); server = null; }
  }
  t.after(stop);
  await start();

  function cookieHeader(jar) { return [...(jar || new Map())].map(([key, value]) => `${key}=${value}`).join('; '); }
  async function request(route, { jar, body, headers = {}, ...options } = {}) {
    const isForm = body instanceof FormData || body instanceof URLSearchParams;
    const method = options.method || 'GET';
    const response = await fetch(`${origin}${route}`, {
      ...options, method, redirect: 'manual',
      headers: { ...(jar ? { Cookie: cookieHeader(jar) } : {}),
        ...(method === 'GET' ? {} : { Origin: origin, 'X-Gallery-Editor': '1' }),
        ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: isForm ? body : body === undefined ? undefined : JSON.stringify(body),
    });
    for (const value of response.headers.getSetCookie()) {
      const pair = value.split(';', 1)[0]; const index = pair.indexOf('=');
      if (jar) jar.set(pair.slice(0, index), pair.slice(index + 1));
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    let data; try { data = JSON.parse(bytes.toString()); } catch { data = bytes.toString(); }
    return { response, data, bytes };
  }
  async function json(route, options) {
    const result = await request(route, options);
    assert.ok(result.response.ok, `${route}: ${result.response.status} ${JSON.stringify(result.data).slice(0, 300)}`);
    return result.data;
  }
  async function reject(route, options, statuses = [401, 403, 404]) {
    const result = await request(route, options);
    assert.ok(statuses.includes(result.response.status), `${route}: expected denial, received ${result.response.status}`);
    return result;
  }
  async function signIn(email = config.GALLERY_OWNER_EMAIL, password = config.GALLERY_OWNER_PASSWORD) {
    const jar = new Map();
    const { csrfToken } = await json('/api/auth/csrf', { jar });
    const result = await request('/api/auth/callback/credentials', { jar, method: 'POST',
      body: new URLSearchParams({ csrfToken, email, password, callbackUrl: `${origin}/admin` }),
    });
    assert.ok([200, 302, 303, 401, 403].includes(result.response.status), `Login returned ${result.response.status}`);
    return { jar, result };
  }
  const initial = await json('/content/published.json');
  const { jar: owner, result: loginResult } = await signIn();
  let draft = await json('/api/gallery/draft', { jar: owner });
  const original = clone(draft.document);
  const { default: sharp } = await import('sharp');
  let publicImageHash;
  const bytes = await readFile(path.join(root, 'public/artworks/dee-nasty.jpg'));
  let asset;
  let privateAsset;
  let firstPublication;
  let secondPublication;
  let restoredPublication;
  const expectedPublic = (document, publishedAsset = asset) => {
    const result = clone(document);
    for (const artwork of result.artworks) {
      delete artwork.imageSourceUrl;
      if (artwork.image === publishedAsset?.url) artwork.image = `/media/${publishedAsset.id}.jpg`;
    }
    return result;
  };
  async function upload(revision = draft.revision) {
    const form = new FormData();
    form.append('revision', revision);
    form.append('file', new Blob([bytes], { type: 'image/jpeg' }), 'proof.jpg');
    return json('/api/gallery/assets', { jar: owner, method: 'POST', body: form });
  }
  async function addUnrelatedRepositoryFile() {
    const parent = (await store.read()).revision;
    const env = { GIT_INDEX_FILE: path.join(workspace, 'unrelated-file.index'),
      GIT_AUTHOR_NAME: 'Independent proof', GIT_AUTHOR_EMAIL: 'proof@example.invalid',
      GIT_COMMITTER_NAME: 'Independent proof', GIT_COMMITTER_EMAIL: 'proof@example.invalid' };
    const git = (args, input) => run('git', ['--git-dir', repository, '-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgSign=false', ...args], { env, input });
    await git(['read-tree', parent]);
    const blob = await git(['hash-object', '-w', '--stdin'], 'Preserve this unrelated repository file.\n');
    await git(['update-index', '--add', '--cacheinfo', `100644,${blob},unrelated-release-note.txt`]);
    const tree = await git(['write-tree']);
    const commit = await git(['commit-tree', tree, '-p', parent, '-m', 'Independent unrelated change']);
    await git(['update-ref', 'refs/heads/main', commit, parent]);
  }

  await scenario('owner login uses protected cookies; anonymous, invalid and non-owner sessions are denied', async () => {
    const authCookie = loginResult.response.headers.getSetCookie().find((cookie) => cookie.startsWith('authjs.session-token='));
    assert.ok(authCookie); assert.match(authCookie, /HttpOnly/i); assert.match(authCookie, /SameSite=Lax/i);
    const { jar: wrong } = await signIn('outsider@example.com');
    await reject('/api/gallery/draft', { jar: wrong });
    const outsiders = new Map([['authjs.session-token', await encode({ secret: config.AUTH_SECRET, salt: 'authjs.session-token',
      token: { sub: 'outsider', ownerId: 'outsider', email: config.GALLERY_OWNER_EMAIL }, maxAge: 3600 })]]);
    for (const jar of [undefined, wrong, outsiders, new Map([['authjs.session-token', 'not-a-valid-token']])]) {
      await reject('/api/gallery/draft', { jar });
      await reject('/api/gallery/versions', { jar });
      await reject('/api/gallery/draft', { jar, method: 'PUT', body: { revision: draft.revision, document: original } });
      await reject('/api/gallery/publish', { jar, method: 'POST', body: { revision: draft.revision } });
      await reject('/api/gallery/restore', { jar, method: 'POST', body: { revision: draft.revision, version: 'seed' } });
      await reject('/api/gallery/assets', { jar, method: 'POST', body: new FormData() });
    }
    assert.match((await request('/api/gallery/draft', { jar: owner })).response.headers.get('cache-control'), /no-store/);
    assert.deepEqual(await json('/content/published.json'), initial);
  });

  await scenario('local login cannot be configured for production or remote origins; cross-origin writes are rejected', async () => {
    for (const overrides of [{ NODE_ENV: 'production' }, { VERCEL: '1' }, { GALLERY_SITE_ORIGIN: 'https://example.com' }]) {
      assert.throws(() => authConfiguration({ ...config, ...overrides }), /loopback development server/);
    }
    await reject('/api/gallery/publish', { jar: owner, method: 'POST', body: { revision: draft.revision }, headers: { Origin: 'https://evil.example' } }, [403]);
    await reject('/api/gallery/publish', { jar: owner, method: 'POST', body: { revision: draft.revision }, headers: { 'X-Gallery-Editor': '' } }, [403]);
    const direct = await handler(new Request('https://evil.example/api/gallery/draft', { headers: { Cookie: cookieHeader(owner) } }));
    assert.equal(direct.status, 403);
    const productionConfig = { ...config, GALLERY_LOCAL_AUTH: '0', GALLERY_SITE_ORIGIN: 'https://gallery.example',
      NODE_ENV: 'production', GALLERY_OWNER_GITHUB_ID: '1234567', AUTH_GITHUB_ID: 'test-oauth-id', AUTH_GITHUB_SECRET: 'test-oauth-secret' };
    const productionAuth = authConfiguration(productionConfig);
    assert.equal(productionAuth.provider, 'github');
    const productionHandler = createEditorHandler({ store, config: productionConfig, deploy, liveVersion: async () => 'seed' });
    const foreignToken = await encode({ secret: config.AUTH_SECRET, salt: '__Secure-authjs.session-token',
      token: { sub: '9999999', ownerId: '9999999', email: config.GALLERY_OWNER_EMAIL }, maxAge: 3600 });
    const denied = await productionHandler(new Request('https://gallery.example/api/gallery/draft', {
      headers: { Cookie: `__Secure-authjs.session-token=${foreignToken}` },
    }));
    assert.equal(denied.status, 401);
    assert.deepEqual(await json('/api/gallery/draft', { jar: owner }), draft);
  });

  await scenario('private uploads are authenticated, preserve bytes, and never enter a production build before publication', async () => {
    const previousRevision = draft.revision;
    asset = await upload();
    assert.match(asset.id, /^[a-z0-9]{15}$/); assert.notEqual(asset.revision, previousRevision);
    draft = await json('/api/gallery/draft', { jar: owner });
    await reject(asset.url);
    await reject(`/media/${asset.id}.jpg`);
    const privateRead = await request(asset.url, { jar: owner });
    assert.equal(privateRead.response.status, 200); assert.match(privateRead.response.headers.get('cache-control'), /no-store/);
    assert.equal(hash(privateRead.bytes), hash(bytes));
    const invalid = new FormData(); invalid.append('revision', draft.revision);
    invalid.append('file', new Blob(['<html>not an image</html>'], { type: 'image/jpeg' }), 'fake.jpg');
    await reject('/api/gallery/assets', { jar: owner, method: 'POST', body: invalid }, [400]);
    const oversized = new FormData(); oversized.append('revision', draft.revision);
    oversized.append('file', new Blob([Buffer.alloc(3 * 1024 * 1024 + 1)], { type: 'image/jpeg' }), 'too-large.jpg');
    await reject('/api/gallery/assets', { jar: owner, method: 'POST', body: oversized }, [413]);
    const stale = new FormData(); stale.append('revision', previousRevision);
    stale.append('file', new Blob([bytes], { type: 'image/jpeg' }), 'stale.jpg');
    await reject('/api/gallery/assets', { jar: owner, method: 'POST', body: stale }, [409]);
    const build = path.join(workspace, 'private-draft-build');
    await buildContent({ env: { GALLERY_LOCAL_CONTENT_DIR: repository }, outputDirectory: build });
    assert.deepEqual(JSON.parse(await readFile(path.join(build, 'content/published.json'))), initial);
    assert.deepEqual(await readdir(path.join(build, 'media')), []);
  });

  await scenario('FR/EN, crop, section order and grid variants persist in fresh sessions without changing museum identity', async () => {
    const changed = clone(draft.document);
    const artwork = changed.artworks.find((work) => work.id === 'daft-punk');
    Object.assign(artwork.translations.fr, { title: 'Épreuve privée française', description: 'Texte français conservé dans Git.', medium: 'Tirage argentique de démonstration', formats: ['50 × 60 cm'], availability: 'Encadrement sur commande' });
    Object.assign(artwork.translations.en, { title: 'Private English proof', description: 'English text retained in Git.', medium: 'Proof silver gelatin print', formats: ['50 × 60 cm'], availability: 'Framing to order' });
    Object.assign(artwork, { imageAdjustments: { brightness: 1.1, contrast: 0.9 }, detailsFont: 'serif' });
    Object.assign(artwork, { image: asset.url, width: asset.width, height: asset.height, aspectRatio: asset.width / asset.height, crop: { x: 28, y: 73 } });
    artwork.seo.fr = { title: 'Une photographie rare — épreuve SEO', description: 'Description SEO française enregistrée uniquement dans le brouillon.', imageAlt: 'Épreuve photographique, crédit conservé.' };
    artwork.seo.en = { title: 'A rare photograph — SEO proof', description: 'English SEO description retained privately until publication.', imageAlt: 'Photographic proof with its author credit.' };
    changed.pages.about.seo.en.description = 'Private page metadata must survive publication and exact restoration.';
    const interview = changed.interviews[artwork.interviewId];
    interview.translations.fr.body += '\n\nPhrase privée de vérification de l’entretien.';
    changed.home.content = [changed.home.content[2], changed.home.content[0], changed.home.content[1], changed.home.content[3]];
    changed.home.content.find((block) => block.type === 'Collection').props.columns = 3;
    changed.home.content.find((block) => block.type === 'Collection').props.artworkIds.reverse();
    const old = draft;
    draft = await json('/api/gallery/draft', { jar: owner, method: 'PUT', body: { revision: draft.revision, document: changed } });
    const fresh = await signIn();
    assert.deepEqual(await json('/api/gallery/draft', { jar: fresh.jar }), draft);
    assert.deepEqual(draft.document.museum, original.museum);
    assert.deepEqual(draft.document.artworks.filter((work) => work.id !== 'daft-punk'), original.artworks.filter((work) => work.id !== 'daft-punk'));
    assert.equal(draft.document.artworks.find((work) => work.id === 'daft-punk').photographerId, 'cyril-villemain');
    await reject('/api/gallery/draft', { jar: owner, method: 'PUT', body: { revision: old.revision, document: original } }, [409]);
    assert.deepEqual(await json('/content/published.json'), initial);
    const unpublishedBuild = path.join(workspace, 'private-text-build');
    await buildContent({ env: { GALLERY_LOCAL_CONTENT_DIR: repository }, outputDirectory: unpublishedBuild });
    assert.deepEqual(JSON.parse(await readFile(path.join(unpublishedBuild, 'content/published.json'))), initial);
    assert.deepEqual(await readdir(path.join(unpublishedBuild, 'media')), []);
  });

  await scenario('invalid documents and concurrent stale commits cannot overwrite valid work', async () => {
    const invalids = [];
    const duplicate = clone(draft.document); duplicate.museum.artworkIds[1] = duplicate.museum.artworkIds[0]; invalids.push(duplicate);
    const missing = clone(draft.document); delete missing.artworks[0].translations.fr; invalids.push(missing);
    const columns = clone(draft.document); columns.home.content.find((block) => block.type === 'Collection').props.columns = 17; invalids.push(columns);
    const unknown = clone(draft.document); unknown.artworks[0].image = '/api/gallery/assets/zzzzzzzzzzzzzzz'; invalids.push(unknown);
    for (const document of invalids) await reject('/api/gallery/draft', { jar: owner, method: 'PUT', body: { revision: draft.revision, document } }, [400]);
    assert.deepEqual(await json('/api/gallery/draft', { jar: owner }), draft);
    const options = ['First competing edit', 'Second competing edit'].map((title) => {
      const document = clone(draft.document); document.artworks[0].translations.en.title = title;
      return { jar: owner, method: 'PUT', body: { revision: draft.revision, document } };
    });
    const results = await Promise.all(options.map((option) => request('/api/gallery/draft', option)));
    assert.deepEqual(results.map((result) => result.response.status).sort(), [200, 409]);
    draft = await json('/api/gallery/draft', { jar: owner });
    assert.deepEqual(draft, results.find((result) => result.response.status === 200).data);
  });

  await scenario('pending and failed deployment responses retain the prior live publication until a successful retry', async () => {
    deployMode = 'pending';
    firstPublication = await json('/api/gallery/publish', { jar: owner, method: 'POST', body: { revision: draft.revision } });
    assert.equal(firstPublication.deployment.status, 'pending');
    assert.deepEqual(await json('/content/published.json'), initial);
    assert.equal((await json('/api/gallery/deployment', { jar: owner })).deployment.status, 'pending');
    draft = await json('/api/gallery/draft', { jar: owner });
    deployMode = 'failure';
    const failed = await json('/api/gallery/deployment', { jar: owner, method: 'POST', body: { revision: draft.revision } });
    assert.equal(failed.deployment.status, 'failed');
    assert.deepEqual(await json('/content/published.json'), initial);
    deployMode = 'success';
    const retry = await json('/api/gallery/deployment', { jar: owner, method: 'POST', body: { revision: draft.revision } });
    assert.equal(retry.deployment.status, 'live');
    assert.equal((await json('/api/gallery/deployment', { jar: owner })).deployment.status, 'live');
    const published = await json('/content/published.json');
    assert.equal(published.version, firstPublication.version);
    assert.deepEqual(published.document, expectedPublic(firstPublication.document));
    const displayImage = (await request(`/media/${asset.id}.jpg`)).bytes;
    const displayMetadata = await sharp(displayImage).metadata();
    assert.ok(Math.max(displayMetadata.width, displayMetadata.height) <= 2000);
    assert.equal(displayMetadata.exif, undefined);
    assert.equal(displayMetadata.iptc, undefined);
    publicImageHash = hash(displayImage);
    await reject(asset.url); // The editor's private route stays private even after publication.
    assert.ok(!JSON.stringify(published).includes(config.GALLERY_OWNER_EMAIL));
  });

  await scenario('a second publication and restore preserve history, all content, crops and image bytes', async () => {
    const next = clone(draft.document);
    next.artworks[0] = clone(original.artworks[0]);
    next.artworks[0].translations.en.title = 'Second publication';
    next.artworks[0].translations.fr.title = 'Deuxième publication';
    next.home = clone(original.home);
    draft = await json('/api/gallery/draft', { jar: owner, method: 'PUT', body: { revision: draft.revision, document: next } });
    secondPublication = await json('/api/gallery/publish', { jar: owner, method: 'POST', body: { revision: draft.revision } });
    await addUnrelatedRepositoryFile();
    draft = await json('/api/gallery/draft', { jar: owner });
    const previousRevision = draft.revision;
    restoredPublication = await json('/api/gallery/restore', { jar: owner, method: 'POST', body: { revision: draft.revision, version: firstPublication.version } });
    assert.notEqual(restoredPublication.version, firstPublication.version);
    assert.deepEqual(restoredPublication.document, firstPublication.document);
    assert.deepEqual((await json('/content/published.json')).document, expectedPublic(firstPublication.document));
    assert.equal(hash((await request(`/media/${asset.id}.jpg`)).bytes), publicImageHash);
    const { versions } = await json('/api/gallery/versions', { jar: owner });
    for (const id of ['seed', firstPublication.version, secondPublication.version, restoredPublication.version]) assert.ok(versions.some((version) => version.id === id));
    assert.equal(versions.find((version) => version.id === restoredPublication.version).restoredFrom, firstPublication.version);
    assert.equal(await run('git', ['--git-dir', repository, 'show', 'main:unrelated-release-note.txt']), 'Preserve this unrelated repository file.');
    await reject('/api/gallery/restore', { jar: owner, method: 'POST', body: { revision: previousRevision, version: secondPublication.version } }, [409]);
    draft = await json('/api/gallery/draft', { jar: owner });
  });

  await scenario('fresh Git readers and a rebuilt frontend retain publication while excluding a newer private upload', async () => {
    privateAsset = await upload();
    draft = await json('/api/gallery/draft', { jar: owner });
    const publicFiles = path.join(workspace, 'rebuilt-public');
    // A separate Node process proves persistence without the original store instance.
    const script = `import {buildContent} from ${JSON.stringify(new URL('../scripts/build-content.mjs', import.meta.url).href)}; await buildContent({env:{GALLERY_LOCAL_CONTENT_DIR:process.argv[1]},outputDirectory:process.argv[2]});`;
    await run(process.execPath, ['--input-type=module', '-e', script, repository, publicFiles]);
    const outDir = path.join(workspace, 'rebuilt-site');
    const { build } = await import('vite');
    await build({ root, publicDir: publicFiles, build: { outDir, emptyOutDir: true }, logLevel: 'silent' });
    publicDirectory = outDir;
    assert.ok((await readFile(path.join(outDir, 'index.html'), 'utf8')).includes('<script'));
    assert.deepEqual((await json('/content/published.json')).document, expectedPublic(firstPublication.document));
    assert.equal((await json('/content-version.json')).version, restoredPublication.version);
    assert.equal(hash((await request(`/media/${asset.id}.jpg`)).bytes), publicImageHash);
    await reject(`/media/${privateAsset.id}.jpg`);
    assert.deepEqual(await readdir(path.join(outDir, 'media')), [`${asset.id}.jpg`]);
    await reject('/state.json');
    const savedPort = Number(new URL(origin).port);
    await stop();
    store = await createLocalGitStore({ directory: repository });
    await start(savedPort);
    const fresh = await signIn();
    assert.deepEqual(await json('/api/gallery/draft', { jar: fresh.jar }), draft);
  });

  await scenario('a repository mirror recovers drafts, complete publication history and original uploaded images without runtime data', async () => {
    const recovered = path.join(workspace, 'recovered.git');
    await run('git', ['clone', '--mirror', repository, recovered]);
    const before = await store.read();
    const oldPort = Number(new URL(origin).port);
    await stop();
    repository = recovered;
    store = await createLocalGitStore({ directory: repository });
    assert.deepEqual(await store.read(), before);
    config.AUTH_SECRET = randomBytes(32).toString('base64url');
    await deploy(before);
    await start(oldPort);
    await reject('/api/gallery/draft', { jar: owner });
    const recoveredOwner = await signIn();
    assert.deepEqual(await json('/api/gallery/draft', { jar: recoveredOwner.jar }), draft);
    assert.deepEqual((await json('/content/published.json')).document, expectedPublic(firstPublication.document));
    assert.equal(hash((await request(`/media/${asset.id}.jpg`)).bytes), publicImageHash);
    assert.equal(hash((await request(privateAsset.url, { jar: recoveredOwner.jar })).bytes), hash(bytes));
    await reject(privateAsset.url);
    await reject(`/media/${privateAsset.id}.jpg`);
  });

  await stop();
  await writeFile(path.join(workspace, 'result.json'), JSON.stringify({
    status: failures ? 'failed' : 'passed', failures, version: restoredPublication.version,
    publicDocumentHash: hash(JSON.stringify(expectedPublic(firstPublication.document))), uploadedImageHash: hash(bytes),
    actualGitStorage: true, separateProcessBuild: true, rebuiltFrontend: true, isolatedMirrorRecovery: true,
    productionOAuth: false, remoteVercelDeployment: false, clientUsabilityObservation: false,
  }, null, 2));
  t.diagnostic(`Verification artifacts: ${path.relative(root, workspace)}`);
});
