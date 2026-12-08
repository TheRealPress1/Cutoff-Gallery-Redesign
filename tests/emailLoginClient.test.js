import test from 'node:test';
import assert from 'node:assert/strict';
import { getAuthOptions, getDraft, getPublished, logout, publish, refreshSession, saveDraft } from '../src/content/client.js';

const origin = 'https://gallery.example';
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function browser(t, respond) {
  const calls = [], navigations = [];
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    calls.push({ path, options });
    return respond(path, options);
  });
  const previous = globalThis.window;
  globalThis.window = { location: { origin, assign: (url) => navigations.push(url) } };
  t.after(() => { if (previous === undefined) delete globalThis.window; else globalThis.window = previous; });
  return { calls, navigations };
}

test('email sessions use same-origin AJAX requests without a GitHub round trip', async (t) => {
  const user = { id: 'access-owner', email: 'owner@example.com', authProvider: 'cloudflare-access' };
  const { calls } = browser(t, (path) => {
    assert.equal(path, '/api/auth/session');
    return json({ user });
  });
  assert.deepEqual(await refreshSession(), user);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].options.headers.get('X-Requested-With'), 'XMLHttpRequest');
  assert.equal(calls[0].options.credentials, 'same-origin');
  assert.equal(calls[0].options.cache, 'no-store');
});

test('draft writes preserve revision, body and editor headers alongside Access AJAX header', async (t) => {
  const draft = { revision: 'current-revision', document: { title: 'Private unsaved copy' } };
  const { calls } = browser(t, (path, options) => {
    assert.equal(path, '/api/gallery/draft');
    assert.equal(options.method, 'PUT');
    assert.equal(options.headers.get('X-Gallery-Editor'), '1');
    assert.equal(options.headers.get('X-Requested-With'), 'XMLHttpRequest');
    assert.equal(options.headers.get('Content-Type'), 'application/json');
    assert.deepEqual(JSON.parse(options.body), draft);
    return json(draft);
  });
  assert.deepEqual(await saveDraft(draft.revision, draft.document), draft);
  assert.equal(calls.length, 1);
});

test('expired email session preserves the failed write and never republishes automatically', async (t) => {
  const { calls, navigations } = browser(t, () => new Response('Sign in required', { status: 401 }));
  await assert.rejects(publish('current-revision'), (error) => error.status === 401);
  assert.deepEqual(calls.map(({ path }) => path), ['/api/gallery/publish', '/api/gallery/config']);
  assert.equal(calls.filter(({ options }) => options.method === 'POST').length, 1);
  assert.deepEqual(navigations, []);
});

test('authenticated but unauthorized errors are returned without retry or redirect', async (t) => {
  const { calls, navigations } = browser(t, () => json({ error: 'Not an owner' }, 403));
  await assert.rejects(getDraft(), (error) => error.status === 403 && error.message === 'Not an owner');
  assert.equal(calls.length, 1);
  assert.deepEqual(navigations, []);
});

test('successful HTML responses are rejected instead of becoming null configuration or content', async (t) => {
  browser(t, () => new Response('<html>Login</html>', { headers: { 'Content-Type': 'text/html' } }));
  await assert.rejects(getAuthOptions(), (error) => error.status === 502 && /réponse inattendue/.test(error.message));
  await assert.rejects(getPublished(), (error) => error.status === 502);
});

test('email logout posts with editor protection then navigates to this gallery Access logout', async (t) => {
  const { calls, navigations } = browser(t, (path, options) => {
    assert.equal(path, '/api/auth/signout');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.get('X-Gallery-Editor'), '1');
    assert.equal(options.headers.get('X-Requested-With'), 'XMLHttpRequest');
    return json({ url: `${origin}/cdn-cgi/access/logout?returnTo=https://untrusted.example` });
  });
  await logout('cloudflare-access');
  assert.equal(calls.length, 1);
  const destination = new URL(navigations[0]);
  assert.equal(destination.origin, origin);
  assert.equal(destination.pathname, '/cdn-cgi/access/logout');
  assert.equal(destination.searchParams.get('returnTo'), origin);
});

test('email logout rejects an external or unexpected endpoint and does not navigate', async (t) => {
  let target;
  const { navigations } = browser(t, () => json({ url: target }));
  for (target of ['https://other.example/cdn-cgi/access/logout', `${origin}/admin`, `${origin}/cdn-cgi/access/logout/`, `https://user:password@gallery.example/cdn-cgi/access/logout`]) {
    await assert.rejects(logout('cloudflare-access'), /adresse inattendue/);
  }
  assert.deepEqual(navigations, []);
});

test('existing local and GitHub logout retain Auth.js CSRF handling', async (t) => {
  const { calls, navigations } = browser(t, (path, options) => {
    if (path === '/api/auth/csrf') return json({ csrfToken: 'fixture-csrf' });
    assert.equal(path, '/api/auth/signout');
    assert.equal(options.method, 'POST');
    assert.equal(options.body.get('csrfToken'), 'fixture-csrf');
    return json({ url: `${origin}/admin` });
  });
  await logout();
  assert.deepEqual(calls.map(({ path }) => path), ['/api/auth/csrf', '/api/auth/signout']);
  assert.deepEqual(navigations, []);
});
