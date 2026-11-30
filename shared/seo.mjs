/** Shared, runtime-neutral public routes and metadata. No draft or network reads. */
export const languages = ['fr', 'en'];
const defaultPages = {
  home: '/', collection: '/collection', gallery: '/gallery', about: '/about', contact: '/contact',
  terms: '/conditions-generales', legal: '/mentions-legales',
};
const cleanPath = (value = '/') => {
  const path = String(value).split(/[?#]/, 1)[0];
  return path === '/' ? '/' : path.replace(/\/+$/, '') || '/';
};
export function publicOrigins(env = {}) {
  const origin = (value, fallback) => {
    const url = new URL(value || fallback);
    if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw new Error('Public gallery origins must be HTTPS origins without paths or credentials.');
    return url.origin;
  };
  return {
    originFr: origin(env.GALLERY_PUBLIC_ORIGIN_FR, 'https://cutoffgallery.art'),
    originEn: origin(env.GALLERY_PUBLIC_ORIGIN_EN, 'https://en.cutoffgallery.art'),
  };
}
export function artworkPath(artwork) {
  try { return cleanPath(new URL(artwork.originalUrl).pathname); }
  catch { return `/collection/${artwork.id}`; }
}
export const photographerPath = (id) => `/photographes/${id}`;
export function routeEntries(document) {
  const entries = Object.entries(defaultPages).map(([id, fallback]) => ({ type: 'page', id, path: cleanPath(document.pages?.[id]?.path || fallback) }));
  entries.push({ type: 'photographers', id: 'photographers', path: '/photographes' });
  for (const artwork of document.artworks || []) entries.push({ type: 'artwork', id: artwork.id, path: artworkPath(artwork) });
  for (const photographer of Object.values(document.photographers || {})) entries.push({ type: 'photographer', id: photographer.id, path: photographerPath(photographer.id) });
  const seen = new Set();
  return entries.filter(({ path }) => { if (seen.has(path)) throw new Error(`Duplicate public page path: ${path}`); seen.add(path); return true; });
}
export function redirects(document) {
  const entries = {
    '/collection/justitia-et-vis-divina-paris-2005': '/collection/justice-paris-2006',
    '/collection/justice-paris-2005': '/collection/justice-paris-2006',
  };
  const mehdi = document.artworks?.find((work) => work.id === 'mehdi-and-friends');
  if (mehdi) entries['/collection/mehdi-pedro-thomas-friends-paris-2011'] = artworkPath(mehdi);
  for (const photographer of Object.values(document.photographers || {})) entries[`/photographers/${photographer.id}`] = photographerPath(photographer.id);
  return Object.fromEntries(Object.entries(entries).filter(([from, to]) => from !== to && routeEntries(document).some(({ path }) => path === to)));
}
export function resolveRoute(document, input = '/') {
  const path = cleanPath(input);
  const target = redirects(document)[path];
  if (target) return { type: 'redirect', path, to: target, status: 301 };
  return routeEntries(document).find((route) => route.path === path) || { type: 'not-found', path };
}
export function localizedArtwork(artwork, language = 'fr') {
  return { ...artwork, ...(artwork.translations?.[language] || {}) };
}
export function localizedPhotographer(photographer, language = 'fr') {
  return { ...photographer, ...(photographer?.translations?.[language] || {}) };
}
export function pageMetadata(document, input = '/', language = 'fr', options = {}) {
  language = language === 'en' ? 'en' : 'fr';
  const origins = { ...publicOrigins(), ...options };
  let route = resolveRoute(document, input);
  if (route.type === 'redirect') route = resolveRoute(document, route.to);
  const origin = language === 'en' ? origins.originEn : origins.originFr;
  const canonical = new URL(route.path, origin).href;
  const galleryId = `${origins.originFr}/#organization`;
  const websiteId = `${origin}/#website`;
  const isEnglish = language === 'en';
  const fallbackTitle = isEnglish ? 'Cut Off Gallery | Fine Art Photography – Electronic Music & Hip-Hop' : 'Cut Off Gallery | Photographie d’art – Electro & Hip-Hop';
  const fallbackDescription = isEnglish ? 'Fine art photography gallery dedicated to rare photographs of the French Touch, electronic music and hip-hop. Signed, numbered, limited-edition prints.' : 'Galerie d’art dédiée aux photographies rares de la French Touch, des cultures électro et hip-hop. Tirages Fine Art signés, numérotés et en édition limitée.';
  let title = fallbackTitle, description = fallbackDescription, image = document.artworks?.[0]?.image, imageAlt = '';
  const graph = [
    { '@type': 'Organization', '@id': galleryId, name: 'Cut Off Gallery', url: origins.originFr, sameAs: ['https://www.instagram.com/cutoff.gallery.art/'] },
    { '@type': 'WebSite', '@id': websiteId, url: origin, name: 'Cut Off Gallery', inLanguage: language, publisher: { '@id': galleryId } },
  ];
  if (route.type === 'artwork') {
    const work = document.artworks.find(({ id }) => id === route.id);
    const copy = localizedArtwork(work, language);
    const seo = work.seo?.[language] || {};
    title = seo.title || `${copy.title} – ${isEnglish ? 'Fine Art Photography' : 'Photographie d’art'}`;
    description = seo.description || copy.description || fallbackDescription;
    image = work.image; imageAlt = seo.imageAlt || copy.title;
    const author = document.photographers?.[work.photographerId];
    const authorId = new URL(photographerPath(work.photographerId), origins.originFr).href + '#person';
    graph.push({ '@type': 'VisualArtwork', '@id': canonical + '#artwork', url: canonical, name: copy.title,
      description: copy.description, dateCreated: String(work.year), artform: 'Photography', artMedium: copy.medium,
      ...(work.editionSize ? { artworkSurface: copy.medium, artEdition: String(work.editionSize) } : {}),
      ...(image && !image.startsWith('/api/') ? { image: new URL(image, origin).href } : {}),
      creator: { '@type': 'Person', '@id': authorId, name: author?.name || work.photographer,
        ...(author ? { url: new URL(photographerPath(author.id), origin).href } : {}) },
      inLanguage: language, publisher: { '@id': galleryId },
    });
  } else if (route.type === 'photographer') {
    const source = document.photographers[route.id];
    const profile = localizedPhotographer(source, language);
    const seo = source.seo?.[language] || {};
    title = seo.title || `${profile.name} – ${isEnglish ? 'Photographer' : 'Photographe'}`;
    description = seo.description || profile.intro || fallbackDescription;
    const related = document.artworks?.find(({ photographerId }) => photographerId === route.id);
    image = profile.portrait || related?.image; imageAlt = profile.portraitAlt || profile.name;
    graph.push({ '@type': 'Person', '@id': new URL(route.path, origins.originFr).href + '#person', name: profile.name,
      description: [profile.intro, ...(profile.bio || [])].filter(Boolean).join('\n\n'), url: canonical,
      ...(image ? { image: new URL(image, origin).href } : {}), jobTitle: isEnglish ? 'Photographer' : 'Photographe' });
  } else if (route.type === 'photographers') {
    title = isEnglish ? 'Photographers – Cut Off Gallery' : 'Les photographes – Cut Off Gallery';
    description = isEnglish ? 'Meet the photographers behind the gallery’s fine art photographs and discover their work.' : 'Découvrez les photographes, leurs parcours et les œuvres présentées par Cut Off Gallery.';
  } else if (route.type === 'page') {
    const page = document.pages?.[route.id];
    const seo = page?.seo?.[language] || {};
    title = seo.title || (route.id === 'home' ? fallbackTitle : `${page?.translations?.[language]?.heading || route.id} – Cut Off Gallery`);
    description = seo.description || fallbackDescription;
    if (page?.socialArtworkId) image = document.artworks.find(({ id }) => id === page.socialArtworkId)?.image || image;
    imageAlt = document.artworks.find((work) => work.image === image)?.seo?.[language]?.imageAlt || '';
  } else {
    title = isEnglish ? 'Page not found – Cut Off Gallery' : 'Page introuvable – Cut Off Gallery';
    description = isEnglish ? 'This page is unavailable. Explore the Cut Off Gallery collection.' : 'Cette page est indisponible. Découvrez la collection de Cut Off Gallery.';
  }
  if (!/cut\s*off\s*gallery/i.test(title)) title += ' — Cut Off Gallery';
  return { title, description, canonical, language, path: route.path, noindex: route.type === 'not-found',
    alternates: [
      { language: 'fr', url: new URL(route.path, origins.originFr).href },
      { language: 'en', url: new URL(route.path, origins.originEn).href },
      { language: 'x-default', url: new URL(route.path, origins.originFr).href },
    ],
    image: image && !image.startsWith('/api/') ? new URL(image, origin).href : null, imageAlt,
    jsonLd: { '@context': 'https://schema.org', '@graph': graph },
  };
}
