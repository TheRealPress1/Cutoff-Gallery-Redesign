import test from 'node:test';
import assert from 'node:assert/strict';
import { createDeploymentProvider } from '../server/deployment-provider.mjs';

const hook = 'https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/12345678-1234-4234-8234-123456789abc';
const snapshot = { revision: 'a'.repeat(40), state: { publishedVersion: 'publication-2' } };

test('Cloudflare deploy hook accepts a queued build without claiming the publication is live', async () => {
  const requests = [];
  const provider = createDeploymentProvider({ GALLERY_DEPLOY_PROVIDER: 'cloudflare', GALLERY_DEPLOY_HOOK: hook }, { fetchImpl: async (url, options) => {
    requests.push({ url: String(url), options });
    return Response.json({ success: true, result: { build_uuid: 'queued-build-id', already_exists: true } });
  } });
  const result = await provider.trigger(snapshot);
  assert.equal(result.status, 'pending');
  assert.equal(result.requestedVersion, 'publication-2');
  assert.equal(result.buildId, 'queued-build-id');
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, hook);
  assert.equal(requests[0].options.method, 'POST');
  assert.equal(requests[0].options.redirect, 'manual');
  assert.equal(requests[0].options.headers, undefined);
  assert.ok(!JSON.stringify(result).includes(hook));
});

test('Cloudflare hook validates its host, endpoint and credential format before sending anything', async () => {
  const invalid = [
    hook.replace('https:', 'http:'), hook.replace('api.cloudflare.com', 'api.cloudflare.com.evil.example'),
    hook.replace('api.cloudflare.com', 'localhost'), hook.replace('/workers/builds/', '/pages/'),
    `${hook}?token=secret`, `${hook}#fragment`, hook.replace('https://', 'https://secret@'),
    hook.replace('api.cloudflare.com', 'api.cloudflare.com:8443'),
    hook.replace('12345678-1234-4234-8234-123456789abc', 'invalid'),
  ];
  for (const url of invalid) {
    let called = false;
    const provider = createDeploymentProvider({ GALLERY_DEPLOY_PROVIDER: 'cloudflare', GALLERY_DEPLOY_HOOK: url }, { fetchImpl: async () => { called = true; throw new Error('must not call'); } });
    await assert.rejects(provider.trigger(snapshot), /Invalid Cloudflare deploy hook configuration/);
    assert.equal(called, false);
  }
});

test('Cloudflare HTTP and application failures cannot be reported as a queued deployment', async () => {
  const responses = [
    () => Response.json({ success: false, errors: [{ message: 'private-provider-detail' }] }),
    () => Response.json({ success: true, result: {} }),
    () => new Response('private-provider-detail', { status: 403 }),
    () => new Response(null, { status: 302, headers: { Location: 'https://foreign.invalid/capture' } }),
    () => new Response('not json'),
  ];
  for (const response of responses) {
    const provider = createDeploymentProvider({ GALLERY_DEPLOY_PROVIDER: 'cloudflare', GALLERY_DEPLOY_HOOK: hook }, { fetchImpl: async () => response() });
    await assert.rejects(provider.trigger(snapshot), (error) => !error.message.includes('private-provider-detail') && /Cloudflare/.test(error.message));
  }
});

test('Vercel stays the default provider and unconfigured providers never make a request', async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; return Response.json({ job: { id: 'job-id' } }); };
  const unconfigured = createDeploymentProvider({}, { fetchImpl });
  assert.equal(unconfigured.id, 'vercel');
  assert.equal((await unconfigured.trigger(snapshot)).status, 'unconfigured');
  const vercel = createDeploymentProvider({ GALLERY_DEPLOY_HOOK: 'https://api.vercel.com/v1/integrations/deploy/prj_test/hook-secret' }, { fetchImpl });
  assert.equal((await vercel.trigger(snapshot)).status, 'pending');
  assert.equal(calls, 1);
  const unknown = createDeploymentProvider({ GALLERY_DEPLOY_PROVIDER: '__proto__', GALLERY_DEPLOY_HOOK: hook }, { fetchImpl });
  await assert.rejects(unknown.trigger(snapshot), /supported deployment provider/);
  assert.equal(calls, 1);
});
