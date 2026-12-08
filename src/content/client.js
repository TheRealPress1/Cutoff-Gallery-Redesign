async function fetchJson(path, options = {}) {
  const headers = new Headers(options.headers);
  // Access returns 401 for expired AJAX sessions instead of redirecting fetch
  // to its cross-origin login page. Navigation handles sign-in separately.
  headers.set('X-Requested-With', 'XMLHttpRequest');
  const response = await fetch(path, { credentials: 'same-origin', cache: 'no-store', ...options, headers });
  let data;
  let validJson = true;
  try { data = await response.json(); } catch { data = null; validJson = false; }
  if (!response.ok) {
    const error = new Error(data?.message || (typeof data?.error === 'string' ? data.error : '') || 'Le serveur ne répond pas. Réessayez.');
    error.status = response.status;
    error.data = data;
    throw error;
  }
  if (!validJson) {
    const error = new Error('Le serveur a renvoyé une réponse inattendue. Réessayez ou reconnectez-vous.');
    error.status = response.redirected ? 401 : 502;
    throw error;
  }
  return data;
}

async function authAction(path, values = {}) {
  const csrf = await fetchJson('/api/auth/csrf');
  if (!csrf?.csrfToken) throw new Error('La connexion du propriétaire n’est pas configurée.');
  return fetchJson('/api/auth/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'X-Auth-Return-Redirect': '1' },
    body: new URLSearchParams({ csrfToken: csrf.csrfToken, callbackUrl: new URL('/admin', window.location.origin).href, ...values }),
  });
}

export const getAuthOptions = () => fetchJson('/api/gallery/config');
let localSessionPromise;
export async function refreshSession() {
  const session = await fetchJson('/api/auth/session');
  if (session?.user) return session.user;
  const options = await getAuthOptions();
  if (!options.configured || !options.autoLogin) return null;
  // The local server explicitly enables this path. Production never advertises
  // or accepts it; normal Auth.js CSRF checks and HttpOnly cookies still apply.
  localSessionPromise ||= (async () => {
    await authAction('callback/credentials', { localPreview: '1' });
    const localSession = await fetchJson('/api/auth/session');
    if (!localSession?.user) throw new Error('L’ouverture de l’éditeur local a échoué. Réessayez.');
    return localSession.user;
  })().finally(() => { localSessionPromise = null; });
  return localSessionPromise;
}
export async function login(email, password) {
  const result = await authAction('callback/credentials', { email, password });
  const errorCode = result?.url ? new URL(result.url, window.location.origin).searchParams.get('error') : result?.error;
  if (errorCode) {
    const error = new Error('Adresse e-mail ou mot de passe incorrect.');
    error.status = 401;
    throw error;
  }
  const owner = await refreshSession();
  if (!owner) { const error = new Error('La connexion n’a pas abouti.'); error.status = 401; throw error; }
  return owner;
}
export async function signInGithub() {
  const result = await authAction('signin/github');
  if (!result?.url) throw new Error('La connexion GitHub n’est pas disponible.');
  const target = new URL(result.url, window.location.origin);
  if (target.searchParams.has('error')) throw new Error('La connexion GitHub n’a pas abouti. Vérifiez la configuration de l’espace propriétaire.');
  if (target.protocol !== 'https:' || target.hostname !== 'github.com') throw new Error('La connexion GitHub a renvoyé une adresse inattendue.');
  window.location.assign(target.href);
}
export async function logout(provider) {
  if (provider !== 'cloudflare-access') return authAction('signout');
  const result = await fetchJson('/api/auth/signout', {
    method: 'POST', headers: { 'X-Gallery-Editor': '1' },
  });
  if (!result?.url) throw new Error('La déconnexion n’a pas abouti. Réessayez.');
  const target = new URL(result.url, window.location.origin);
  if (target.origin !== window.location.origin || target.pathname !== '/cdn-cgi/access/logout' || target.username || target.password) {
    throw new Error('La déconnexion a renvoyé une adresse inattendue.');
  }
  // Always return to this public gallery, never a URL supplied by the response.
  target.search = ''; target.hash = '';
  target.searchParams.set('returnTo', window.location.origin);
  window.location.assign(target.href);
  return result;
}

async function request(path, options = {}) {
  const headers = { ...options.headers };
  let body = options.body;
  if (body && !(body instanceof FormData)) { body = JSON.stringify(body); headers['Content-Type'] = 'application/json'; }
  if (options.method && options.method !== 'GET') headers['X-Gallery-Editor'] = '1';
  const perform = () => fetchJson('/api/gallery' + path, { ...options, body, headers });
  try { return await perform(); }
  catch (error) {
    // A local demo may be left open overnight. Renew only a denied session,
    // never retry an accepted write or enable automatic production login.
    if (error.status !== 401) throw error;
    const config = await getAuthOptions().catch(() => null);
    if (!config?.autoLogin) throw error;
    const owner = await refreshSession();
    if (!owner?.localPreview) throw error;
    return perform();
  }
}
export const getPublished = () => fetchJson('/content/published.json');
export const getDraft = () => request('/draft');
export const saveDraft = (revision, document) => request('/draft', { method: 'PUT', body: { revision, document } });
export const publish = (revision) => request('/publish', { method: 'POST', body: { revision } });
export const getDeployment = () => request('/deployment');
export const retryDeployment = (revision) => request('/deployment', { method: 'POST', body: { revision } });
export const listVersions = async () => (await request('/versions')).versions;
export const restoreVersion = (version, revision) => request('/restore', { method: 'POST', body: { version, revision } });
export async function uploadAsset(file, revision) {
  const body = new FormData();
  body.append('file', file);
  body.append('revision', String(revision));
  return request('/assets', { method: 'POST', body });
}
// Authenticated same-origin image requests carry the HttpOnly session cookie.
// Published builds copy these exact files to public /media URLs.
export async function resolveAssetUrl(url) { return url; }
export async function resolvePreviewImages(document) { return document; }
