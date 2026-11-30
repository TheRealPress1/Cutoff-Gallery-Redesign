import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createEditorHandler } from '../server/editor-server.mjs';

function editor({ overrides = {}, kind = 'local-git' } = {}) {
  const config = {
    GALLERY_SITE_ORIGIN: 'http://127.0.0.1:5187',
    GALLERY_LOCAL_AUTH: '1', GALLERY_LOCAL_AUTO_LOGIN: '1',
    AUTH_SECRET: randomBytes(32).toString('base64url'),
    GALLERY_OWNER_EMAIL: 'owner@local-proof.invalid',
    GALLERY_OWNER_PASSWORD: randomBytes(24).toString('base64url'),
    ...overrides,
  };
  const snapshot = { revision: 'a'.repeat(40), state: { draft: { proof: 'Private owner draft' } } };
  // These tests isolate authentication, not persistence; the Git integration
  // suite separately exercises the real repository and complete document.
  const handler = createEditorHandler({ store: { kind, async read() { return snapshot; } }, config });
  const jar = new Map();
  async function request(route, { method = 'GET', form, headers = {} } = {}) {
    const response = await handler(new Request(`${config.GALLERY_SITE_ORIGIN}${route}`, {
      method,
      headers: {
        Cookie: [...jar].map(([name, value]) => `${name}=${value}`).join('; '),
        ...(method === 'POST' ? { Origin: config.GALLERY_SITE_ORIGIN, 'X-Auth-Return-Redirect': '1' } : {}),
        ...headers,
      },
      ...(form ? { body: new URLSearchParams(form) } : {}),
    }));
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(';', 1)[0];
      const separator = pair.indexOf('=');
      jar.set(pair.slice(0, separator), pair.slice(separator + 1));
    }
    return response;
  }
  async function csrf() {
    const response = await request('/api/auth/csrf');
    assert.equal(response.status, 200);
    return (await response.json()).csrfToken;
  }
  async function signIn({ includeCsrf = true, headers } = {}) {
    const csrfToken = await csrf();
    return request('/api/auth/callback/credentials', {
      method: 'POST', headers,
      form: { localPreview: '1', ...(includeCsrf ? { csrfToken } : {}) },
    });
  }
  return { request, signIn, snapshot };
}

test('local automatic access creates an Auth.js owner session without exposing credentials', async () => {
  const app = editor();
  const options = await (await app.request('/api/gallery/config')).json();
  assert.equal(options.autoLogin, true);
  assert.equal(options.configured, true);
  assert.equal('password' in options, false);
  assert.equal((await app.request('/api/gallery/draft')).status, 401);

  const signedIn = await app.signIn();
  assert.equal(signedIn.status, 200);
  const cookie = signedIn.headers.getSetCookie().find((value) => value.startsWith('authjs.session-token='));
  assert.ok(cookie);
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Lax/i);
  const session = await (await app.request('/api/auth/session')).json();
  assert.equal(session.user.id, 'local-owner');
  assert.equal(session.user.localPreview, true);
  const draft = await app.request('/api/gallery/draft');
  assert.equal(draft.status, 200);
  assert.deepEqual(await draft.json(), { revision: app.snapshot.revision, document: app.snapshot.state.draft });
});

test('the local preview credential grants nothing when automatic access is disabled', async () => {
  const app = editor({ overrides: { GALLERY_LOCAL_AUTO_LOGIN: undefined } });
  assert.equal((await (await app.request('/api/gallery/config')).json()).autoLogin, false);
  await app.signIn();
  assert.equal((await (await app.request('/api/auth/session')).json())?.user, undefined);
  assert.equal((await app.request('/api/gallery/draft')).status, 401);
});

test('automatic local access still rejects missing CSRF and foreign-origin callbacks', async () => {
  const missingCsrf = editor();
  await missingCsrf.signIn({ includeCsrf: false });
  assert.equal((await missingCsrf.request('/api/gallery/draft')).status, 401);

  const foreignOrigin = editor();
  const denied = await foreignOrigin.signIn({ headers: { Origin: 'https://other.example' } });
  assert.equal(denied.status, 403);
  assert.equal((await foreignOrigin.request('/api/gallery/draft')).status, 401);
});

test('automatic access fails closed outside local development and local content storage', async () => {
  const forbidden = [
    { overrides: { NODE_ENV: 'production' } },
    { overrides: { VERCEL: '1' } },
    { overrides: { GALLERY_SITE_ORIGIN: 'https://gallery.example' } },
    { overrides: { GALLERY_LOCAL_AUTH: '0' } },
    { kind: 'github' },
  ];
  for (const setup of forbidden) {
    const app = editor(setup);
    const options = await (await app.request('/api/gallery/config')).json();
    assert.equal(options.configured, false, JSON.stringify(setup));
    assert.equal(options.autoLogin, false, JSON.stringify(setup));
    assert.equal((await app.request('/api/auth/csrf')).status, 503, JSON.stringify(setup));
    assert.equal((await app.request('/api/gallery/draft')).status, 503, JSON.stringify(setup));
  }
});
