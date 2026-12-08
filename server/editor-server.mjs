import { randomBytes, createHash } from 'node:crypto';
import validation from '../shared/gallery-document.cjs';
import { authConfiguration } from './editor-auth.mjs';
import { createDeploymentProvider } from './deployment-provider.mjs';

const MAX_IMAGE = 3 * 1024 * 1024;
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: {
  'Content-Type': 'application/json', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
} });
function fail(message, status = 400) { throw Object.assign(new Error(message), { status }); }
function current(expected, revision) { if (typeof expected !== 'string' || expected !== revision) fail('This draft changed in another session. Reload before saving.', 409); }
function validate(document, state) {
  let valid;
  try { valid = validation.validateDocument(document); }
  catch (error) { fail(error.message); }
  for (const artwork of valid.artworks) {
    const id = artwork.image.match(/^\/api\/gallery\/assets\/([a-z0-9]{15})$/)?.[1];
    if (id) {
      const asset = state.assets[id];
      if (!asset || asset.width !== artwork.width || asset.height !== artwork.height) fail('The photograph reference or dimensions are invalid.');
    }
  }
  return valid;
}

/** Shared handler for local, Vercel and Workers adapters. Persistence is exclusively in Git. */
export function createEditorHandler({ store, config = process.env, deploy, liveVersion, auth: suppliedAuth, validateImage }) {
  let auth, setupError;
  try {
    const configuredAuth = suppliedAuth || authConfiguration(config);
    if (configuredAuth.autoLogin && store?.kind !== 'local-git') throw new Error('Automatic access requires local content storage.');
    auth = configuredAuth;
  }
  catch (error) { setupError = error; }
  const origin = auth?.origin || config.GALLERY_SITE_ORIGIN;
  const connection = createDeploymentProvider(config);
  const trigger = deploy || connection.trigger;
  const getLiveVersion = liveVersion || (async () => {
    if (!origin) return null;
    const response = await fetch(`${origin}/content-version.json?t=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!response.ok) return null;
    return (await response.json()).version;
  });
  async function deployment(version) {
    let live = null;
    try { live = await getLiveVersion(); } catch { /* Old deployment remains authoritative. */ }
    if (live === version) return { status: 'live', message: 'This version is live.', liveVersion: live };
    if (!deploy && !connection.configured) return { status: 'unconfigured', message: connection.unconfiguredMessage, liveVersion: live };
    return { status: 'pending', message: connection.pendingMessage, liveVersion: live };
  }
  async function startDeploy(snapshot) {
    try { return await trigger(snapshot); }
    catch { return { status: 'failed', message: 'Content is saved in Git, but the deployment could not start. The existing site is unchanged. Retry deployment.' }; }
  }
  async function requireCurrentPublicationLive(version) {
    // Serialize owner publications through the existing Git revision check and
    // live marker. Draft saves and retrying the current build remain available.
    // Local demos and an editor not yet connected to hosting keep their behavior.
    if (auth.provider === 'credentials' || (!deploy && !connection.configured)) return;
    let live;
    try { live = await getLiveVersion(); } catch { /* Fail closed without changing Git. */ }
    if (!live) fail('Impossible de vérifier la publication en ligne. Réessayez dans un instant ; votre brouillon reste enregistré.', 503);
    if (live !== version) fail('La publication précédente n’est pas encore en ligne. Attendez la fin du déploiement ou relancez-le avant de publier ou de restaurer une autre version. Votre brouillon reste enregistré.', 409);
  }
  async function publish(snapshot, doc, restoredFrom) {
    const document = validate(doc, snapshot.state);
    await requireCurrentPublicationLive(snapshot.state.publishedVersion);
    const id = `${Date.now().toString(36)}-${createHash('sha256').update(JSON.stringify(document)).digest('hex').slice(0, 10)}`;
    const version = { id, createdAt: new Date().toISOString(), document, ...(restoredFrom ? { restoredFrom } : {}) };
    const state = { ...snapshot.state, draft: document, publishedVersion: id, versions: [...snapshot.state.versions, version] };
    const revision = await store.commit(snapshot.revision, state);
    const result = { revision, state };
    return json({ version: id, revision, document, deployment: await startDeploy(result) });
  }
  return async function handle(request) {
    try {
      const url = new URL(request.url);
      if (url.pathname === '/api/gallery/config' && request.method === 'GET') {
        return json({ provider: auth?.provider || (config.GALLERY_AUTH_PROVIDER === 'cloudflare-access' ? 'cloudflare-access' : 'github'), configured: Boolean(auth && store), autoLogin: Boolean(auth?.autoLogin), ...(setupError || !store ? { message: 'Owner editing is not configured for this deployment.' } : {}) });
      }
      if (!auth || !store) return json({ error: 'Owner editing is not configured for this deployment.' }, 503);
      // The fixed origin prevents Host-header redirects and cross-site credential use.
      if (url.origin !== origin) return json({ error: 'Unexpected request origin.' }, 403);
      if (url.pathname.startsWith('/api/auth/')) {
        if (request.method === 'POST' && request.headers.get('origin') !== origin) return json({ error: 'Unexpected request origin.' }, 403);
        const result = await auth.handle(request);
        // OAuth/error redirects may have immutable Headers. Preserve every cookie
        // while adding private caching to a mutable response.
        const response = new Response(result.body, { status: result.status, statusText: result.statusText, headers: new Headers(result.headers) });
        response.headers.set('Cache-Control', 'private, no-store');
        return response;
      }
      if (!await auth.owner(request)) return json({ error: 'Sign in as the gallery owner.' }, 401);
      if (request.method !== 'GET' && (request.headers.get('origin') !== origin || request.headers.get('x-gallery-editor') !== '1')) {
        return json({ error: 'The request did not come from the owner editor.' }, 403);
      }
      const snapshot = await store.read();
      const { revision, state } = snapshot;
      const path = url.pathname;
      if (path === '/api/gallery/draft' && request.method === 'GET') return json({ revision, document: state.draft });
      if (path === '/api/gallery/draft' && request.method === 'PUT') {
        const body = await request.json(); current(body.revision, revision);
        const document = validate(body.document, state);
        const next = await store.commit(revision, { ...state, draft: document });
        return json({ revision: next, document });
      }
      if (path === '/api/gallery/versions' && request.method === 'GET') {
        return json({ versions: [...state.versions].reverse().map(({ id, createdAt, restoredFrom }) => ({ id, version: id, created: createdAt, createdAt, restoredFrom })) });
      }
      if (path === '/api/gallery/publish' && request.method === 'POST') {
        const body = await request.json(); current(body.revision, revision);
        return await publish(snapshot, state.draft);
      }
      if (path === '/api/gallery/restore' && request.method === 'POST') {
        const body = await request.json(); current(body.revision, revision);
        const version = state.versions.find((item) => item.id === body.version);
        if (!version) fail('This publication does not exist.', 404);
        return await publish(snapshot, version.document, body.version);
      }
      if (path === '/api/gallery/deployment') {
        if (request.method === 'GET') return json({ version: state.publishedVersion, deployment: await deployment(state.publishedVersion) });
        if (request.method === 'POST') {
          const body = await request.json(); current(body.revision, revision);
          return json({ version: state.publishedVersion, deployment: await startDeploy(snapshot) });
        }
      }
      if (path === '/api/gallery/assets' && request.method === 'POST') {
        if (Number(request.headers.get('content-length')) > MAX_IMAGE + 65536) fail('Choose an image up to 3 MB.', 413);
        const form = await request.formData(); current(form.get('revision'), revision);
        const file = form.get('file');
        if (!file || typeof file.arrayBuffer !== 'function' || !file.size || file.size > MAX_IMAGE || form.getAll('file').length !== 1) fail('Choose one JPEG, PNG or WebP photograph up to 3 MB.', 413);
        const bytes = Buffer.from(await file.arrayBuffer());
        if (!validateImage) fail('Photograph uploads are not configured for this deployment.', 503);
        const metadata = await validateImage(bytes);
        const id = randomBytes(12).toString('hex').slice(0, 15);
        const ext = metadata.format === 'jpeg' ? 'jpg' : metadata.format;
        const asset = { path: `assets/${id}.${ext}`, mime: `image/${metadata.format}`, width: metadata.width, height: metadata.height, size: bytes.length };
        const next = await store.commit(revision, { ...state, assets: { ...state.assets, [id]: asset } }, [{ path: asset.path, bytes }]);
        return json({ id, url: `/api/gallery/assets/${id}`, width: asset.width, height: asset.height, aspectRatio: asset.width / asset.height, revision: next }, 201);
      }
      const assetId = path.match(/^\/api\/gallery\/assets\/([a-z0-9]{15})$/)?.[1];
      if (assetId && request.method === 'GET') {
        const asset = state.assets[assetId]; if (!asset) fail('Photograph not found.', 404);
        return new Response(await store.readAsset(asset.path, revision), { headers: {
          'Content-Type': asset.mime, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'inline',
        } });
      }
      return json({ error: 'Not found.' }, 404);
    } catch (error) {
      if (error.code === 'REVISION_CONFLICT') return json({ error: 'This draft changed in another session. Reload before saving.' }, 409);
      return json({ error: error.status ? error.message : 'The editor could not complete this request. Your existing publication is unchanged.' }, error.status || 500);
    }
  };
}
