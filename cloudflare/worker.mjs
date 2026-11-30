import { createGitHubStore } from '../server/github-store.mjs';
import { createEditorHandler } from '../server/editor-server.mjs';
import { createCloudflareImageValidator } from '../server/image-validation-cloudflare.mjs';
import { routeEntries, redirects, publicOrigins } from '../shared/seo.mjs';

const applications = new WeakMap();
const closed = () => new Response(JSON.stringify({ error: 'Owner editing is not configured for this deployment.' }), { status: 503, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });

export function cloudflareApplication(env) {
  // The loopback demo's credentials and automatic sign-in must never be usable
  // in a deployed Worker, including accidentally copied development bindings.
  if (env.GALLERY_LOCAL_AUTH || env.GALLERY_LOCAL_AUTO_LOGIN || env.GALLERY_LOCAL_CONTENT_DIR) return closed;
  const config = { ...env, NODE_ENV: 'production', GALLERY_DEPLOY_PROVIDER: 'cloudflare' };
  let store;
  try { store = createGitHubStore({ repository: env.GALLERY_CONTENT_REPO, token: env.GALLERY_GITHUB_TOKEN }); }
  catch { /* Keep the static public site available and the editor closed. */ }
  return createEditorHandler({
    store, config, validateImage: createCloudflareImageValidator(env.IMAGES),
    // Inspect this exact deployed asset version, rather than following a public
    // redirect or reporting a newly saved Git snapshot as already live.
    liveVersion: async () => {
      const response = await env.ASSETS.fetch(new Request('https://gallery-assets.invalid/content-version.json'));
      return response.ok ? (await response.json()).version : null;
    },
  });
}

const manifests = new WeakMap();
async function publicManifest(env) {
  if (!manifests.has(env)) manifests.set(env, (async () => {
    const response = await env.ASSETS.fetch(new Request('https://gallery-assets.invalid/site-routes.json'));
    try {
      const manifest = await response.json();
      if (Array.isArray(manifest.paths) && manifest.redirects) return manifest;
    } catch { /* Older deployments and isolated API fixtures use the public document. */ }
    const published = await env.ASSETS.fetch(new Request('https://gallery-assets.invalid/content/published.json'));
    const { document } = await published.json();
    return { paths: routeEntries(document).map(({ path }) => path), redirects: redirects(document), ...publicOrigins(env) };
  })().catch((error) => { manifests.delete(env); throw error; }));
  return manifests.get(env);
}

function responseHeaders(response, { noindex = false, privatePreview = false, status = response.status } = {}) {
  const headers = new Headers(response.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  if (noindex) headers.set('X-Robots-Tag', 'noindex, nofollow');
  if (privatePreview) headers.set('Cache-Control', 'private, no-store');
  return new Response(response.body, { status, statusText: status === response.status ? response.statusText : undefined, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path === '/api' || path.startsWith('/api/')) {
      let application = applications.get(env);
      if (!application) { application = cloudflareApplication(env); applications.set(env, application); }
      return application(request);
    }
    if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed.', { status: 405, headers: { Allow: 'GET, HEAD' } });
    // Media and script requests normally bypass this Worker through negative
    // run_worker_first rules. Keep direct service-binding tests equivalent.
    if (/^\/(?:assets|artworks|photographers|media|fonts|brand|home)\//.test(path) && /\.[a-z0-9]{2,6}$/i.test(path)) return env.ASSETS.fetch(request);
    let manifest;
    try { manifest = await publicManifest(env); }
    catch { return new Response('The gallery is temporarily unavailable.', { status: 503, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } }); }
    const origins = { ...publicOrigins(env), originFr: manifest.originFr, originEn: manifest.originEn };
    const isCanonical = [origins.originFr, origins.originEn].includes(url.origin);
    const requestedLanguage = url.searchParams.get('lang');
    const language = url.origin === origins.originEn || (!isCanonical && requestedLanguage === 'en') ? 'en' : 'fr';
    const isPreview = url.searchParams.has('preview');
    const noindex = !isCanonical || isPreview;
    if (path === '/admin' || path.startsWith('/admin/')) {
      if (url.origin === origins.originEn) return Response.redirect(new URL('/admin', origins.originFr), 302);
      const asset = new URL('/admin/index.html', url);
      return responseHeaders(await env.ASSETS.fetch(new Request(asset, request)), { noindex: true, privatePreview: true });
    }
    if (path.startsWith('/_en/') || path === '/_en') {
      return new Response('Not found.', { status: 404, headers: { 'X-Robots-Tag': 'noindex' } });
    }
    const normalized = path === '/' ? '/' : path.replace(/\/+$/, '');
    const target = manifest.redirects[normalized];
    if (target) { const location = new URL(target, url); return responseHeaders(Response.redirect(location, 301), { noindex }); }
    if (manifest.paths.includes(normalized)) {
      if (path !== normalized) { const location = new URL(url); location.pathname = normalized; return responseHeaders(Response.redirect(location, 301), { noindex }); }
      const asset = new URL(`${language === 'en' ? '/_en' : ''}${normalized === '/' ? '' : normalized}/index.html`, url);
      const response = await env.ASSETS.fetch(new Request(asset, request));
      return responseHeaders(response, { noindex, privatePreview: isPreview });
    }
    if (['/sitemap.xml', '/robots.txt', '/llms.txt'].includes(path)) {
      const asset = new URL(`${language === 'en' ? '/_en' : ''}${path}`, url);
      return responseHeaders(await env.ASSETS.fetch(new Request(asset, request)), { noindex });
    }
    if (path === '/index.html') return responseHeaders(Response.redirect(new URL('/', url), 301), { noindex });
    if (/^\/(?:content\/published\.json|content-version\.json|site-routes\.json|favicon\.svg)$/.test(path)) return responseHeaders(await env.ASSETS.fetch(request), { noindex: true });
    const missing = new URL(`${language === 'en' ? '/_en' : ''}/404.html`, url);
    return responseHeaders(await env.ASSETS.fetch(new Request(missing, request)), { noindex: true, status: 404 });
  },
};
