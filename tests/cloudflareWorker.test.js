import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { encode } from '@auth/core/jwt';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { createInitialState } from '../server/content-store-state.mjs';

const run = promisify(execFile);
const origin = 'https://gallery-worker-proof.invalid';
const cookieName = '__Secure-authjs.session-token';
const hook = 'https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/12345678-1234-1234-1234-123456789abc';
const accessIssuer = 'https://gallery-worker-proof.cloudflareaccess.com';
const accessAudience = 'a'.repeat(64);
const accessOwnerEmail = 'owner@gallery-worker-proof.invalid';

// Only external services are simulated. The bundled production entry point,
// Auth.js / Access JWT verification, Git store, upload validator, and API all
// execute inside real workerd.
// No request can leave this fixture for a real GitHub or Cloudflare account.
function gitHubFixture(Response) {
  const blobs = new Map(), trees = new Map(), commits = new Map();
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  let sequence = 0;
  const insert = (map, value) => {
    const sha = createHash('sha1').update(JSON.stringify(value) + ++sequence).digest('hex');
    map.set(sha, structuredClone(value));
    return sha;
  };
  const initial = createInitialState();
  const initialBlob = insert(blobs, { content: Buffer.from(JSON.stringify(initial)).toString('base64'), encoding: 'base64' });
  const initialTree = insert(trees, [{ path: 'state.json', mode: '100644', type: 'blob', sha: initialBlob }]);
  let head = insert(commits, { tree: { sha: initialTree }, parents: [] });
  const fixture = {
    private: true, redirectGit: false, redirectHook: false, accessJWKS: null, accessKeyRequests: 0,
    hooks: [], unexpected: [], live: { version: initial.publishedVersion, document: initial.draft },
    state() {
      const entry = trees.get(commits.get(head).tree.sha).find((file) => file.path === 'state.json');
      return JSON.parse(Buffer.from(blobs.get(entry.sha).content, 'base64').toString());
    },
    async fetch(request) {
      const url = new URL(request.url);
      if (url.href === `${accessIssuer}/cdn-cgi/access/certs` && request.method === 'GET' && fixture.accessJWKS) {
        fixture.accessKeyRequests += 1;
        return json(fixture.accessJWKS);
      }
      if (url.href === hook && request.method === 'POST') {
        if (fixture.redirectHook) return new Response(null, { status: 302, headers: { Location: 'https://foreign.invalid/capture' } });
        fixture.hooks.push({ version: fixture.state().publishedVersion, revision: head });
        return json({ success: true, result: { build_uuid: `proof-build-${fixture.hooks.length}` } });
      }
      const base = '/repos/gallery-proof/private-content';
      if (url.origin !== 'https://api.github.com' || !url.pathname.startsWith(base)
        || request.headers.get('authorization') !== 'Bearer fixture-token') {
        fixture.unexpected.push(`${request.method} ${url.origin}${url.pathname}`);
        return json({ error: 'Unexpected outbound request' }, 502);
      }
      const path = url.pathname.slice(base.length);
      if (fixture.redirectGit) return new Response(null, { status: 302, headers: { Location: 'https://foreign.invalid/capture' } });
      const body = request.method === 'GET' ? null : await request.json();
      if (request.method === 'GET') {
        if (!path) return json({ private: fixture.private });
        if (path === '/git/ref/heads/main') return json({ ref: 'refs/heads/main', object: { type: 'commit', sha: head } });
        const [, kind, sha] = path.match(/^\/git\/(commits|trees|blobs)\/([a-f0-9]{40})$/) || [];
        const value = ({ commits, trees, blobs })[kind]?.get(sha);
        if (value) return json(kind === 'trees' ? { truncated: false, tree: value } : value);
      }
      if (request.method === 'POST') {
        if (path === '/git/blobs') return json({ sha: insert(blobs, body) }, 201);
        if (path === '/git/trees') {
          const entries = new Map(trees.get(body.base_tree).map((entry) => [entry.path, entry]));
          for (const entry of body.tree) entries.set(entry.path, entry);
          return json({ sha: insert(trees, [...entries.values()]) }, 201);
        }
        if (path === '/git/commits') return json({ sha: insert(commits, { tree: { sha: body.tree }, parents: body.parents }) }, 201);
      }
      if (request.method === 'PATCH' && path === '/git/refs/heads/main') {
        assert.equal(body.force, false, 'Content writes must never force the Git branch');
        if (commits.get(body.sha)?.parents[0] !== head) return json({ error: 'Not a fast-forward' }, 422);
        head = body.sha;
        return json({ object: { sha: head } });
      }
      fixture.unexpected.push(`${request.method} ${path}`);
      return json({ error: 'Unexpected Git request' }, 502);
    },
    async assets(request) {
      const path = new URL(request.url).pathname;
      if (path === '/content-version.json') return json({ version: fixture.live.version });
      if (path === '/content/published.json') return json(fixture.live);
      return new Response('<!doctype html><title>Gallery shell fixture</title>', { headers: { 'Content-Type': 'text/html' } });
    },
  };
  return fixture;
}

for (const provider of ['github', 'cloudflare-access']) test(`Cloudflare production Worker (${provider}): private owner editing, uploads, publication and recovery`, {
  skip: process.env.RUN_CLOUDFLARE_WORKER_TESTS !== '1' && 'Set RUN_CLOUDFLARE_WORKER_TESTS=1 to build and run workerd integration.',
  timeout: 180000,
}, async (t) => {
  const { Miniflare, Response, FormData, Log, LogLevel, convertV4MiniflareOptions } = await import('miniflare');
  const directory = await mkdtemp(join(tmpdir(), 'gallery-worker-proof-'));
  let worker;
  t.after(async () => { await worker?.dispose(); await rm(directory, { recursive: true, force: true }); });
  await run(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'deploy', '--dry-run', '--outdir', directory], {
    cwd: process.cwd(), timeout: 60000, maxBuffer: 2 * 1024 * 1024,
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
  });
  const fixture = gitHubFixture(Response);
  const bindings = {
    GALLERY_SITE_ORIGIN: origin, GALLERY_CONTENT_REPO: 'gallery-proof/private-content', GALLERY_GITHUB_TOKEN: 'fixture-token',
    AUTH_SECRET: randomBytes(48).toString('base64url'), GALLERY_OWNER_GITHUB_ID: '10001',
    AUTH_GITHUB_ID: 'fixture-oauth-id', AUTH_GITHUB_SECRET: 'fixture-oauth-secret', GALLERY_DEPLOY_HOOK: hook,
  };
  let accessKeys;
  if (provider === 'cloudflare-access') {
    accessKeys = await generateKeyPair('RS256');
    fixture.accessJWKS = { keys: [{ ...await exportJWK(accessKeys.publicKey), kid: 'worker-fixture', alg: 'RS256', use: 'sig' }] };
    Object.assign(bindings, {
      GALLERY_AUTH_PROVIDER: provider, GALLERY_ACCESS_TEAM_DOMAIN: new URL(accessIssuer).hostname,
      GALLERY_ACCESS_AUD: accessAudience, GALLERY_OWNER_EMAILS: accessOwnerEmail,
    });
  }
  const options = {
    modules: true, modulesRoot: directory, scriptPath: join(directory, 'worker.js'), compatibilityDate: '2026-11-29',
    compatibilityFlags: ['nodejs_compat'], bindings, images: { binding: 'IMAGES' },
    outboundService: fixture.fetch, serviceBindings: { ASSETS: fixture.assets },
    log: new Log(LogLevel.ERROR),
  };
  worker = new Miniflare(convertV4MiniflareOptions(options));
  const githubCookieFor = async (id) => `${cookieName}=${await encode({ secret: bindings.AUTH_SECRET, salt: cookieName,
    token: { sub: id, ownerId: id, name: 'Fixture owner' }, maxAge: 3600 })}`;
  async function accessTokenFor(id, claims = {}, key = accessKeys.privateKey) {
    const now = Math.floor(Date.now() / 1000);
    return new SignJWT({
      iss: accessIssuer, aud: [accessAudience], sub: id, type: 'app',
      email: id === bindings.GALLERY_OWNER_GITHUB_ID ? accessOwnerEmail : 'outsider@gallery-worker-proof.invalid',
      iat: now - 10, exp: now + 3600, ...claims,
    }).setProtectedHeader({ alg: 'RS256', kid: 'worker-fixture' }).sign(key);
  }
  const tokenFor = async (id) => provider === 'cloudflare-access' ? `CF_Authorization=${await accessTokenFor(id)}` : githubCookieFor(id);
  const owner = await tokenFor(bindings.GALLERY_OWNER_GITHUB_ID);
  const outsider = await tokenFor('90009');
  async function request(path, { method = 'GET', cookie = owner, body, form, headers = {}, requestOrigin = origin } = {}) {
    return worker.dispatchFetch(`${requestOrigin}${path}`, { method, headers: {
      ...(cookie ? { Cookie: cookie } : {}),
      ...(method !== 'GET' ? { Origin: origin, 'X-Gallery-Editor': '1' } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers,
    }, ...(body ? { body: JSON.stringify(body) } : form ? { body: form } : {}) });
  }
  async function success(path, options) {
    const response = await request(path, options);
    const body = await response.json();
    assert.ok(response.ok, `${path}: ${response.status} ${JSON.stringify(body)}`);
    return body;
  }
  let draft, uploaded, publication;

  await t.test('private routes deny anonymous, invalid and non-owner sessions; public site stays readable', async () => {
    const config = await success('/api/gallery/config', { cookie: null });
    assert.deepEqual(config, { provider, configured: true, autoLogin: false });
    for (const cookie of [null, outsider, `${cookieName}=not-a-token`, 'CF_Authorization=not-a-token']) {
      for (const path of ['/api/gallery/draft', '/api/gallery/versions', '/api/gallery/assets/123456789abcdef']) {
        const denied = await request(path, { cookie });
        assert.equal(denied.status, 401);
        assert.match(denied.headers.get('cache-control'), /no-store/);
      }
    }
    assert.equal((await success('/content/published.json', { cookie: null })).version, 'seed');
    assert.equal((await request('/admin', { cookie: null })).status, 200);
    const session = await success('/api/auth/session');
    assert.equal(session.user.id, `${provider === 'cloudflare-access' ? 'access:' : ''}${bindings.GALLERY_OWNER_GITHUB_ID}`);
    draft = await success('/api/gallery/draft');
    assert.equal(draft.document.schemaVersion, 2);
  });

  if (provider === 'cloudflare-access') await t.test('Access JWT signatures, issuer, audience and email are verified inside workerd; old login cookies grant nothing', async () => {
    const wrongKeys = await generateKeyPair('RS256');
    const now = Math.floor(Date.now() / 1000);
    const rejected = [
      await accessTokenFor(bindings.GALLERY_OWNER_GITHUB_ID, {}, wrongKeys.privateKey),
      await accessTokenFor(bindings.GALLERY_OWNER_GITHUB_ID, { iss: 'https://foreign.cloudflareaccess.com' }),
      await accessTokenFor(bindings.GALLERY_OWNER_GITHUB_ID, { aud: ['b'.repeat(64)] }),
      await accessTokenFor(bindings.GALLERY_OWNER_GITHUB_ID, { iat: now - 60, exp: now - 1 }),
      await accessTokenFor(bindings.GALLERY_OWNER_GITHUB_ID, { type: 'global' }),
      await accessTokenFor(bindings.GALLERY_OWNER_GITHUB_ID, { email: 'outsider@gallery-worker-proof.invalid' }),
    ];
    for (const token of rejected) {
      assert.equal((await request('/api/gallery/draft', { cookie: null, headers: { 'Cf-Access-Jwt-Assertion': token } })).status, 401);
    }
    assert.equal((await request('/api/gallery/draft', { cookie: await githubCookieFor(bindings.GALLERY_OWNER_GITHUB_ID) })).status, 401);
    assert.equal((await request('/api/gallery/draft', { cookie: null, headers: { 'Cf-Access-Authenticated-User-Email': accessOwnerEmail } })).status, 401);
    assert.equal((await request('/api/gallery/draft', { headers: { 'Cf-Access-Jwt-Assertion': 'invalid.assertion.signature' } })).status, 401,
      'an invalid supplied assertion cannot fall back to a valid cookie');
    const asserted = await success('/api/auth/session', { cookie: null, headers: { 'Cf-Access-Jwt-Assertion': await accessTokenFor(bindings.GALLERY_OWNER_GITHUB_ID) } });
    assert.equal(asserted.user.email, accessOwnerEmail);
    assert.equal(asserted.user.authProvider, 'cloudflare-access');
    assert.ok(fixture.accessKeyRequests > 0, 'the deployed verifier must obtain public keys from the fixed team JWKS endpoint');
    assert.ok(fixture.accessKeyRequests < rejected.length, 'remote keys should be cached between requests');
    assert.deepEqual(fixture.unexpected, []);
  });

  await t.test('origin and editor headers are enforced; French/English and layout save with revision checks', async () => {
    for (const headers of [{ Origin: 'https://foreign.invalid' }, { 'X-Gallery-Editor': '' }]) {
      assert.equal((await request('/api/gallery/draft', { method: 'PUT', body: draft, headers })).status, 403);
    }
    assert.equal((await request('/api/gallery/draft', { requestOrigin: 'https://foreign.invalid' })).status, 403);
    const stale = structuredClone(draft);
    draft.document.artworks[0].translations.fr.title = 'Épreuve privée française';
    draft.document.artworks[0].translations.en.title = 'Private English proof';
    draft.document.home.content.find((section) => section.type === 'Collection').props.columns = 3;
    draft.document.home.content.reverse();
    draft = await success('/api/gallery/draft', { method: 'PUT', body: draft });
    assert.notEqual(draft.revision, stale.revision);
    assert.equal((await request('/api/gallery/draft', { method: 'PUT', body: stale })).status, 409);
    assert.deepEqual(await success('/api/gallery/draft'), draft);
    assert.equal((await success('/content/published.json', { cookie: null })).version, 'seed');
    assert.notEqual(fixture.live.document.artworks[0].translations.fr.title, draft.document.artworks[0].translations.fr.title);
  });

  await t.test('actual Images binding validates upload and private asset access preserves original bytes', async () => {
    // A separate process avoids loading this project's libvips alongside the
    // distinct version bundled with Miniflare's local Images implementation.
    const { stdout } = await run(process.execPath, ['--input-type=module', '-e',
      "import sharp from 'sharp'; process.stdout.write((await sharp({ create: { width: 160, height: 120, channels: 3, background: '#b95730' } }).jpeg().toBuffer()).toString('base64'));",
    ]);
    const bytes = Buffer.from(stdout, 'base64');
    const form = new FormData();
    form.append('revision', draft.revision);
    form.append('file', new Blob([bytes], { type: 'image/jpeg' }), 'gallery-proof.jpg');
    uploaded = await success('/api/gallery/assets', { method: 'POST', form });
    assert.equal(uploaded.width, 160); assert.equal(uploaded.height, 120);
    assert.equal((await request(uploaded.url, { cookie: null })).status, 401);
    const image = await request(uploaded.url);
    assert.equal(image.headers.get('content-type'), 'image/jpeg');
    assert.match(image.headers.get('cache-control'), /no-store/);
    assert.deepEqual(Buffer.from(await image.arrayBuffer()), bytes);
    draft = await success('/api/gallery/draft');
    Object.assign(draft.document.artworks[0], { image: uploaded.url, width: uploaded.width, height: uploaded.height, aspectRatio: uploaded.aspectRatio });
    draft = await success('/api/gallery/draft', { method: 'PUT', body: draft });
  });

  await t.test('fresh workerd instance and new owner session recover persisted draft and private upload', async () => {
    await worker.dispose();
    worker = new Miniflare(convertV4MiniflareOptions(options));
    assert.deepEqual(await success('/api/gallery/draft', { cookie: await tokenFor(bindings.GALLERY_OWNER_GITHUB_ID) }), draft);
    assert.equal((await request(uploaded.url)).status, 200);
    fixture.private = false;
    assert.equal((await request('/api/gallery/draft')).status, 503, 'A public content repository must fail closed');
    fixture.private = true;
  });

  await t.test('publish only queues build; deployed asset marker alone confirms live; later drafts stay private', async () => {
    publication = await success('/api/gallery/publish', { method: 'POST', body: { revision: draft.revision } });
    assert.equal(publication.deployment.status, 'pending');
    assert.equal(publication.deployment.requestedVersion, publication.version);
    assert.equal(fixture.hooks.at(-1).version, publication.version);
    assert.equal((await success('/api/gallery/deployment')).deployment.status, 'pending');
    assert.equal((await success('/content/published.json', { cookie: null })).version, 'seed');
    const pending = await success('/api/gallery/draft');
    for (const [path, body] of [
      ['/api/gallery/publish', { revision: pending.revision }],
      ['/api/gallery/restore', { revision: pending.revision, version: 'seed' }],
    ]) {
      const denied = await request(path, { method: 'POST', body });
      assert.equal(denied.status, 409);
      assert.match((await denied.json()).error, /publication précédente n’est pas encore en ligne/);
    }
    assert.deepEqual(await success('/api/gallery/draft'), pending);
    assert.equal(fixture.hooks.length, 1);
    fixture.live = { version: publication.version, document: publication.document };
    assert.equal((await success('/api/gallery/deployment')).deployment.status, 'live');
    draft = await success('/api/gallery/draft');
    draft.document.artworks[0].translations.en.title = 'Unpublished change after publication';
    draft = await success('/api/gallery/draft', { method: 'PUT', body: draft });
    assert.equal((await success('/content/published.json', { cookie: null })).document.artworks[0].translations.en.title, 'Private English proof');
  });

  await t.test('restore keeps immutable publications and starts a distinct deployment', async () => {
    const restored = await success('/api/gallery/restore', { method: 'POST', body: { revision: draft.revision, version: 'seed' } });
    assert.notEqual(restored.version, 'seed');
    assert.notEqual(restored.version, publication.version);
    assert.equal(restored.deployment.status, 'pending');
    const history = await success('/api/gallery/versions');
    assert.equal(history.versions.length, 3);
    assert.equal(history.versions[0].restoredFrom, 'seed');
    assert.ok(history.versions.some(({ id }) => id === publication.version));
    fixture.live = { version: restored.version, document: restored.document };
    assert.equal((await success('/api/gallery/deployment')).deployment.status, 'live');
    assert.equal(fixture.hooks.length, 2);
    assert.deepEqual(fixture.unexpected, []);
  });

  await t.test('GitHub and build-hook redirects are rejected without following another destination', async () => {
    fixture.redirectGit = true;
    assert.equal((await request('/api/gallery/draft')).status, 503);
    fixture.redirectGit = false;
    fixture.redirectHook = true;
    const latest = await success('/api/gallery/draft');
    const retry = await success('/api/gallery/deployment', { method: 'POST', body: { revision: latest.revision } });
    assert.equal(retry.deployment.status, 'failed');
    fixture.redirectHook = false;
    assert.deepEqual(fixture.unexpected, []);
    assert.equal(fixture.hooks.length, 2);
  });

  await t.test('deployed Worker rejects accidentally copied local demonstration configuration', async () => {
    await worker.setOptions(convertV4MiniflareOptions({ ...options, bindings: { ...bindings, GALLERY_LOCAL_AUTH: '1', GALLERY_LOCAL_AUTO_LOGIN: '1' } }));
    assert.equal((await request('/api/gallery/config', { cookie: null })).status, 503);
    assert.equal((await request('/api/gallery/draft')).status, 503);
    assert.equal((await request('/', { cookie: null })).status, 200);
  });

  if (provider === 'cloudflare-access') await t.test('owner removal and unknown auth providers fail closed after configuration changes', async () => {
    await worker.setOptions(convertV4MiniflareOptions({ ...options, bindings: { ...bindings, GALLERY_OWNER_EMAILS: 'replacement@gallery-worker-proof.invalid' } }));
    assert.equal((await request('/api/gallery/draft')).status, 401, 'previously issued valid tokens must lose access when their email is removed');
    await worker.setOptions(convertV4MiniflareOptions({ ...options, bindings: { ...bindings, GALLERY_AUTH_PROVIDER: 'unknown' } }));
    assert.equal((await request('/api/gallery/config', { cookie: null })).status, 200);
    assert.equal((await success('/api/gallery/config', { cookie: null })).configured, false);
    assert.equal((await request('/api/gallery/draft')).status, 503);
    assert.equal((await request('/', { cookie: null })).status, 200);
  });
});
