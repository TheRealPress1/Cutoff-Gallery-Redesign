import { pageOptions } from './editor-content.js';

export function normalizePreviewRoute(value, document) {
  const path = String(value || '/').replace(/^#/, '').replace(/^\/photographers\//, '/photographes/') || '/';
  return pageOptions(document).some(page => page.route === path) || path === '/photographes' ? path : '/';
}
export function frameRoute(location) {
  return location.hash?.startsWith('#/') ? location.hash.slice(1) : location.pathname;
}
export function draftPreviewUrl(route, language = 'fr') {
  const query = new URLSearchParams({ preview: 'draft' });
  if (language === 'en') query.set('lang', 'en');
  return `${route}?${query}`;
}
