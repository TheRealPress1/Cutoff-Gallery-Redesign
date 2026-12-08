import { createRemoteJWKSet, jwtVerify } from 'jose';

const TEAM_DOMAIN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.cloudflareaccess\.com$/;
const EMAIL = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/;
const json = (body, status = 200, extraHeaders = {}) => new Response(JSON.stringify(body), { status, headers: {
  'Content-Type': 'application/json', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', ...extraHeaders,
} });

function allowedEmails(value) {
  if (typeof value !== 'string') return new Set();
  const emails = value.split(',').map((email) => email.trim().toLowerCase());
  // A malformed or empty entry must never widen access or enable a wildcard.
  if (!emails.length || emails.some((email) => !EMAIL.test(email) || email.includes('*'))) return new Set();
  return new Set(emails);
}

function accessToken(request) {
  // Never fall back to a valid cookie when an invalid assertion was supplied.
  // No identity is accepted from the unsigned authenticated-user-email header.
  const assertion = request.headers.get('cf-access-jwt-assertion');
  if (assertion !== null) return assertion;
  const cookies = (request.headers.get('cookie') || '').split(';').map((part) => part.trim());
  const matches = cookies.filter((part) => part.startsWith('CF_Authorization='));
  return matches.length === 1 ? matches[0].slice('CF_Authorization='.length) : null;
}

/**
 * Cloudflare Access owns login, email delivery, cookies and session revocation.
 * The /admin and /api paths must also be protected by the same Access app:
 * signature verification alone cannot detect an otherwise unexpired revoked JWT.
 * A supplied key resolver is only a code-level test seam, never an env bypass.
 */
export function accessAuthConfiguration(env, { jwks } = {}) {
  let site;
  try { site = new URL(env.GALLERY_SITE_ORIGIN); } catch { throw new Error('Set the gallery HTTPS origin.'); }
  if (site.protocol !== 'https:' || site.username || site.password || site.search || site.hash || site.pathname !== '/') {
    throw new Error('Owner email login requires a fixed HTTPS origin.');
  }
  const domain = env.GALLERY_ACCESS_TEAM_DOMAIN;
  if (typeof domain !== 'string' || !TEAM_DOMAIN.test(domain)) throw new Error('Set the Cloudflare Access team domain.');
  const audience = env.GALLERY_ACCESS_AUD;
  if (typeof audience !== 'string' || !/^[a-zA-Z0-9_-]{16,256}$/.test(audience)) throw new Error('Set the Cloudflare Access application audience.');
  if (!allowedEmails(env.GALLERY_OWNER_EMAILS).size) throw new Error('Set the exact owner email addresses.');
  const issuer = `https://${domain}`;
  const origin = site.origin;
  const keys = jwks || createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`), { timeoutDuration: 5000, cooldownDuration: 30000, cacheMaxAge: 600000 });

  async function identity(request) {
    if (new URL(request.url).origin !== origin) return null;
    const token = accessToken(request);
    if (!token || token.length > 16384 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) return null;
    try {
      const { payload } = await jwtVerify(token, keys, {
        issuer, audience, algorithms: ['RS256'],
        requiredClaims: ['exp', 'iat', 'sub', 'email', 'type'],
      });
      const now = Math.floor(Date.now() / 1000);
      const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
      if (payload.type !== 'app' || typeof payload.sub !== 'string' || !payload.sub.trim() ||
        !Number.isFinite(payload.iat) || !Number.isFinite(payload.exp) || payload.iat > now || payload.exp <= payload.iat ||
        !EMAIL.test(email) || !allowedEmails(env.GALLERY_OWNER_EMAILS).has(email)) return null;
      return { user: { id: `access:${payload.sub}`, email, name: email, localPreview: false, authProvider: 'cloudflare-access' }, expires: new Date(payload.exp * 1000).toISOString() };
    } catch { return null; }
  }

  return {
    origin, provider: 'cloudflare-access', autoLogin: false,
    async owner(request) { return (await identity(request))?.user || null; },
    async handle(request) {
      const url = new URL(request.url);
      if (url.origin !== origin) return json({ error: 'Unexpected request origin.' }, 403);
      if (request.method === 'POST' && (request.headers.get('origin') !== origin || request.headers.get('x-gallery-editor') !== '1')) {
        return json({ error: 'The request did not come from the owner editor.' }, 403);
      }
      if (url.pathname === '/api/auth/session') {
        if (request.method !== 'GET') return json({ error: 'Method not allowed.' }, 405, { Allow: 'GET' });
        return json(await identity(request) || {});
      }
      if (url.pathname === '/api/auth/signin/email') {
        const target = new URL('/admin/login', origin).href;
        if (request.method === 'POST') return json({ url: target });
        if (request.method === 'GET') return new Response(null, { status: 302, headers: { Location: target, 'Cache-Control': 'private, no-store' } });
        return json({ error: 'Method not allowed.' }, 405, { Allow: 'GET, POST' });
      }
      if (url.pathname === '/api/auth/signout') {
        if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
        const target = new URL('/cdn-cgi/access/logout', origin);
        target.searchParams.set('returnTo', origin);
        return json({ url: target.href });
      }
      return json({ error: 'Not found.' }, 404);
    },
  };
}
