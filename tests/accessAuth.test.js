import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { accessAuthConfiguration } from '../server/access-auth.mjs';
import { authConfiguration } from '../server/editor-auth.mjs';
import { createEditorHandler } from '../server/editor-server.mjs';

const origin = 'https://gallery.example';
const issuer = 'https://gallery-proof.cloudflareaccess.com';
const audience = 'a'.repeat(64);
const ownerEmail = 'owner@gallery.example';
const keys = await generateKeyPair('RS256');
const otherKeys = await generateKeyPair('RS256');
const publicKey = { ...await exportJWK(keys.publicKey), kid: 'gallery-proof', alg: 'RS256', use: 'sig' };
const localKeys = createLocalJWKSet({ keys: [publicKey] });
const configuration = () => ({
  GALLERY_SITE_ORIGIN: origin, GALLERY_AUTH_PROVIDER: 'cloudflare-access',
  GALLERY_ACCESS_TEAM_DOMAIN: 'gallery-proof.cloudflareaccess.com', GALLERY_ACCESS_AUD: audience,
  GALLERY_OWNER_EMAILS: `${ownerEmail}, collaborator@gallery.example`,
});
const adapter = (env = configuration(), options = {}) => accessAuthConfiguration(env, { jwks: localKeys, ...options });

async function signed(overrides = {}, { key = keys.privateKey, alg = 'RS256', omit = [] } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const claims = { iss: issuer, aud: [audience], sub: 'stable-owner-subject', email: ownerEmail, type: 'app', iat: now - 10, exp: now + 600, ...overrides };
  for (const claim of omit) delete claims[claim];
  return new SignJWT(claims).setProtectedHeader({ alg, kid: 'gallery-proof' }).sign(key);
}
function request(path = '/api/auth/session', { token, cookie, method = 'GET', headers = {}, requestOrigin = origin } = {}) {
  return new Request(`${requestOrigin}${path}`, { method, headers: {
    ...(token ? { 'Cf-Access-Jwt-Assertion': token } : {}),
    ...(cookie ? { Cookie: cookie } : {}), ...headers,
  } });
}
const mutationHeaders = { Origin: origin, 'X-Gallery-Editor': '1' };

test('Access configuration enables email auth without GitHub or Auth.js secrets and fails closed on bad settings', () => {
  const auth = authConfiguration(configuration());
  assert.equal(auth.provider, 'cloudflare-access');
  assert.equal(auth.autoLogin, false);
  for (const overrides of [
    { GALLERY_SITE_ORIGIN: 'http://gallery.example' },
    { GALLERY_SITE_ORIGIN: 'https://user@ gallery.example' },
    { GALLERY_SITE_ORIGIN: 'https://gallery.example/other' },
    { GALLERY_SITE_ORIGIN: 'https://gallery.example?redirect=example.com' },
    { GALLERY_ACCESS_TEAM_DOMAIN: 'https://gallery-proof.cloudflareaccess.com' },
    { GALLERY_ACCESS_TEAM_DOMAIN: 'gallery-proof.cloudflareaccess.com.attacker.example' },
    { GALLERY_ACCESS_AUD: '' },
    { GALLERY_OWNER_EMAILS: '' },
    { GALLERY_OWNER_EMAILS: '*' },
    { GALLERY_OWNER_EMAILS: '*@gallery.example' },
    { GALLERY_OWNER_EMAILS: `${ownerEmail},` },
    { GALLERY_OWNER_EMAILS: `${ownerEmail},not-an-email` },
  ]) assert.throws(() => authConfiguration({ ...configuration(), ...overrides }), JSON.stringify(overrides));
  assert.throws(() => authConfiguration({ ...configuration(), GALLERY_AUTH_PROVIDER: 'unknown' }), /supported/);
  assert.throws(() => authConfiguration({ ...configuration(), GALLERY_LOCAL_AUTH: '1' }), /loopback/);
});

test('valid Access signatures authorize exact allowed emails and return a private session', async () => {
  const auth = adapter();
  for (const email of [ownerEmail, 'collaborator@gallery.example', 'OWNER@GALLERY.EXAMPLE']) {
    const token = await signed({ email });
    const owner = await auth.owner(request('/api/gallery/draft', { token }));
    assert.equal(owner.email, email.toLowerCase());
    assert.equal(owner.id, 'access:stable-owner-subject');
    assert.equal(owner.authProvider, 'cloudflare-access');
    assert.equal(owner.localPreview, false);
    const response = await auth.handle(request('/api/auth/session', { token }));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    const session = await response.json();
    assert.deepEqual(session.user, owner);
    assert.ok(Date.parse(session.expires) > Date.now());
    assert.equal(response.headers.has('set-cookie'), false, 'Access remains the only session authority');
  }
});

test('authentication rejects altered, expired, wrong-app, wrong-team and non-user tokens', async () => {
  const auth = adapter();
  const now = Math.floor(Date.now() / 1000);
  const invalidTokens = [
    ['signature', await signed({}, { key: otherKeys.privateKey })],
    ['issuer', await signed({ iss: 'https://other.cloudflareaccess.com' })],
    ['audience', await signed({ aud: 'b'.repeat(64) })],
    ['expired', await signed({ iat: now - 60, exp: now - 1 })],
    ['future nbf', await signed({ nbf: now + 600 })],
    ['future iat', await signed({ iat: now + 60 })],
    ['global token', await signed({ type: 'global' })],
    ['empty subject', await signed({ sub: '' })],
    ['missing email', await signed({}, { omit: ['email'] })],
    ['missing expiry', await signed({}, { omit: ['exp'] })],
    ['missing issued-at', await signed({}, { omit: ['iat'] })],
    ['missing type', await signed({}, { omit: ['type'] })],
    ['outsider', await signed({ email: 'outsider@gallery.example' })],
    ['subdomain impersonation', await signed({ email: 'owner@gallery.example.attacker.example' })],
    ['wrong algorithm', await signed({}, { alg: 'HS256', key: new Uint8Array(32).fill(7) })],
    ['malformed', 'not.a.valid-signed-token'],
  ];
  for (const [label, token] of invalidTokens) {
    assert.equal(await auth.owner(request('/api/gallery/draft', { token })), null, label);
    assert.deepEqual(await (await auth.handle(request('/api/auth/session', { token }))).json(), {}, label);
  }
});

test('unsigned identity headers and former Auth.js cookies cannot grant editor access', async () => {
  const auth = adapter();
  const forged = request('/api/gallery/draft', { cookie: 'authjs.session-token=old-session; __Secure-authjs.session-token=old-session', headers: { 'Cf-Access-Authenticated-User-Email': ownerEmail } });
  assert.equal(await auth.owner(forged), null);
  const valid = await signed();
  assert.equal(await auth.owner(request('/api/gallery/draft', { token: valid, requestOrigin: 'https://attacker.example' })), null);
  assert.equal(await auth.owner(request('/api/gallery/draft', { cookie: `CF_Authorization=${valid}`, token: 'invalid.assertion.signature' })), null, 'invalid assertion cannot fall back to valid cookie');
});

test('cookie fallback still verifies the signature and rejects duplicate or malformed cookies', async () => {
  const auth = adapter();
  const token = await signed();
  const owner = await auth.owner(request('/api/gallery/draft', { cookie: `unrelated=yes; CF_Authorization=${token}; theme=light` }));
  assert.equal(owner.email, ownerEmail);
  for (const cookie of [
    'CF_Authorization=unsigned',
    `CF_Authorization=${token}; CF_Authorization=${token}`,
    `CF_Authorization=${await signed({}, { key: otherKeys.privateKey })}`,
  ]) assert.equal(await auth.owner(request('/api/gallery/draft', { cookie })), null);
});

test('removing an email denies its existing signed session on the next request; key outages fail closed', async () => {
  const env = configuration();
  const auth = adapter(env);
  const req = request('/api/gallery/draft', { token: await signed() });
  assert.ok(await auth.owner(req));
  env.GALLERY_OWNER_EMAILS = 'collaborator@gallery.example';
  assert.equal(await auth.owner(req), null);
  env.GALLERY_OWNER_EMAILS = '*';
  assert.equal(await auth.owner(req), null);
  const failed = adapter(configuration(), { jwks: async () => { throw new Error('Key service unavailable'); } });
  assert.equal(await failed.owner(req), null);
});

test('email login and logout have fixed destinations and reject unsafe mutations or unknown auth routes', async () => {
  const auth = adapter();
  const signIn = await auth.handle(request('/api/auth/signin/email?callbackUrl=https://attacker.example'));
  assert.equal(signIn.status, 302);
  assert.equal(signIn.headers.get('location'), `${origin}/admin/login`);
  const signInPost = await auth.handle(request('/api/auth/signin/email', { method: 'POST', headers: mutationHeaders }));
  assert.deepEqual(await signInPost.json(), { url: `${origin}/admin/login` });
  assert.equal((await auth.handle(request('/api/auth/signout'))).status, 405);
  for (const headers of [{}, { Origin: origin }, { Origin: 'https://attacker.example', 'X-Gallery-Editor': '1' }]) {
    assert.equal((await auth.handle(request('/api/auth/signout', { method: 'POST', headers }))).status, 403);
  }
  const signOut = await auth.handle(request('/api/auth/signout?callbackUrl=https://attacker.example', { method: 'POST', headers: mutationHeaders }));
  const target = new URL((await signOut.json()).url);
  assert.equal(target.origin, origin);
  assert.equal(target.pathname, '/cdn-cgi/access/logout');
  assert.equal(target.searchParams.get('returnTo'), origin);
  assert.equal((await auth.handle(request('/api/auth/session', { method: 'POST', headers: mutationHeaders }))).status, 405);
  for (const path of ['/api/auth/callback/github', '/api/auth/callback/credentials', '/api/auth/csrf', '/api/auth/unknown']) {
    assert.equal((await auth.handle(request(path))).status, 404, path);
  }
});

test('editor handler enforces Access identity before private drafts, history, assets and mutations', async () => {
  let reads = 0;
  const state = { draft: { proof: 'private' }, versions: [], assets: {} };
  const handler = createEditorHandler({ config: configuration(), auth: adapter(), store: { async read() { reads += 1; return { revision: 'revision', state }; } } });
  const options = await (await handler(request('/api/gallery/config'))).json();
  assert.deepEqual(options, { provider: 'cloudflare-access', configured: true, autoLogin: false });
  for (const path of ['/api/gallery/draft', '/api/gallery/versions', '/api/gallery/assets/0123456789abcde']) {
    assert.equal((await handler(request(path))).status, 401);
    assert.equal((await handler(request(path, { token: await signed({ email: 'outsider@gallery.example' }) }))).status, 401);
  }
  assert.equal(reads, 0, 'denied visitors must not read Git content');
  const token = await signed();
  const draft = await handler(request('/api/gallery/draft', { token }));
  assert.equal(draft.status, 200);
  assert.deepEqual(await draft.json(), { revision: 'revision', document: state.draft });
  for (const path of ['/api/gallery/publish', '/api/gallery/restore', '/api/gallery/assets']) {
    const denied = await handler(request(path, { token, method: 'POST', headers: { Origin: 'https://attacker.example', 'X-Gallery-Editor': '1' } }));
    assert.equal(denied.status, 403);
  }
  assert.equal(reads, 1);
});
