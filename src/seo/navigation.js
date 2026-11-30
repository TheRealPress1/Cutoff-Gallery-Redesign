export function locationPath(location = window.location) {
  const path = location.hash.startsWith('#/') ? location.hash.slice(1) : location.pathname;
  return (path.replace(/^\/photographers(?=\/|$)/, '/photographes').replace(/\/$/, '') || '/');
}

export function artworkPath(work) {
  try { return new URL(work.originalUrl).pathname; } catch { return '/collection'; }
}

export function internalHref(path) {
  const params = new URLSearchParams(window.location.search);
  const query = new URLSearchParams();
  for (const name of ['preview', 'lang']) if (params.has(name)) query.set(name, params.get(name));
  return path + (query.size ? `?${query}` : '');
}

export function interceptNavigation(event, action) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  action();
}
