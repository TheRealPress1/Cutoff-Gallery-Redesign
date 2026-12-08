import { Auth } from '@auth/core';
import Credentials from '@auth/core/providers/credentials';
import GitHub from '@auth/core/providers/github';
import { timingSafeEqual, createHash } from 'node:crypto';
import { accessAuthConfiguration } from './access-auth.mjs';

const equal = (a, b) => timingSafeEqual(createHash('sha256').update(String(a || '')).digest(), createHash('sha256').update(String(b || '')).digest());
const loopback = (url) => ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname);

export function ownerIdentity({ local, user, account }) {
  // Auth.js assigns OAuth users an internal UUID; providerAccountId is the
  // stable GitHub account ID that the gallery owner allowlist must check.
  return local ? String(user?.id || '') : account?.provider === 'github' ? String(account.providerAccountId || '') : '';
}

export function authConfiguration(env = process.env) {
  const origin = env.GALLERY_SITE_ORIGIN;
  if (!origin) throw new Error('GALLERY_SITE_ORIGIN is required.');
  const local = env.GALLERY_LOCAL_AUTH === '1';
  const autoLogin = env.GALLERY_LOCAL_AUTO_LOGIN === '1';
  if (autoLogin && !local) throw new Error('Automatic editor access is only available in local development.');
  if (local && (env.VERCEL || env.NODE_ENV === 'production' || !loopback(origin))) {
    throw new Error('Local demonstration login is only available on a loopback development server.');
  }
  if (!local && new URL(origin).protocol !== 'https:') throw new Error('Owner login requires HTTPS.');
  if (env.GALLERY_AUTH_PROVIDER === 'cloudflare-access') {
    if (local || autoLogin) throw new Error('Cloudflare Access cannot use local demonstration login.');
    return accessAuthConfiguration(env);
  }
  if (env.GALLERY_AUTH_PROVIDER && env.GALLERY_AUTH_PROVIDER !== 'github') throw new Error('Choose a supported owner login provider.');
  if (!env.AUTH_SECRET || env.AUTH_SECRET.length < 32) throw new Error('Set a random AUTH_SECRET of at least 32 characters.');
  const ownerId = local ? 'local-owner' : env.GALLERY_OWNER_GITHUB_ID;
  if (!ownerId || (!local && (!env.AUTH_GITHUB_ID || !env.AUTH_GITHUB_SECRET))) {
    throw new Error('Configure the owner GitHub ID and OAuth application.');
  }
  if (local && (!env.GALLERY_OWNER_EMAIL || env.GALLERY_OWNER_PASSWORD?.length < 16)) {
    throw new Error('Set local owner email and a random password of at least 16 characters.');
  }
  const providers = local ? [Credentials({
    credentials: { email: {}, password: {}, localPreview: {} },
    authorize(credentials) {
      if ((autoLogin && credentials?.localPreview === '1') ||
        (equal(credentials?.email, env.GALLERY_OWNER_EMAIL) && equal(credentials?.password, env.GALLERY_OWNER_PASSWORD))) {
        return { id: ownerId, email: env.GALLERY_OWNER_EMAIL, name: 'Gallery owner' };
      }
      return null;
    },
  })] : [GitHub({ clientId: env.AUTH_GITHUB_ID, clientSecret: env.AUTH_GITHUB_SECRET })];
  const auth = {
    basePath: '/api/auth', secret: env.AUTH_SECRET, trustHost: true,
    session: { strategy: 'jwt', maxAge: 8 * 60 * 60 },
    providers, pages: { signIn: '/admin', error: '/admin' },
    callbacks: {
      signIn({ user, account }) {
        return ownerIdentity({ local, user, account }) === String(ownerId);
      },
      jwt({ token, user, account }) {
        if (user) token.ownerId = ownerIdentity({ local, user, account });
        return token;
      },
      session({ session, token }) {
        if (token.ownerId !== String(ownerId)) return { expires: session.expires, user: null };
        return { expires: session.expires, user: { ...session.user, id: token.ownerId, localPreview: autoLogin } };
      },
      redirect({ url }) {
        try { const target = new URL(url, origin); return target.origin === new URL(origin).origin ? target.href : `${origin}/admin`; }
        catch { return `${origin}/admin`; }
      },
    },
    // Never log OAuth responses, session cookies or supplied credentials.
    logger: { error(error) { console.error('Owner authentication failed:', error.type || 'AuthenticationError'); }, warn() {}, debug() {} },
  };
  return {
    origin: new URL(origin).origin, ownerId: String(ownerId), provider: local ? 'credentials' : 'github', autoLogin,
    handle(request) { return Auth(request, auth); },
    async owner(request) {
      const response = await Auth(new Request(`${origin}/api/auth/session`, { headers: { cookie: request.headers.get('cookie') || '' } }), auth);
      const session = await response.json();
      return session?.user?.id === String(ownerId) ? session.user : null;
    },
  };
}
