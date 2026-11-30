export const pageLabels = { home: 'Accueil', collection: 'Collection', gallery: 'Galerie', about: 'About', contact: 'Contact', terms: 'Conditions générales', legal: 'Mentions légales' };

export function seoEntities(document) {
  return [
    ...Object.entries(document.pages || {}).map(([id, value]) => ({ key: `page:${id}`, id, kind: 'page', name: pageLabels[id] || value.translations.fr.heading, path: value.path, value })),
    ...document.artworks.map(value => ({ key: `artwork:${value.id}`, id: value.id, kind: 'artwork', name: value.translations.fr.title, path: new URL(value.originalUrl).pathname, value })),
    ...Object.entries(document.photographers || {}).map(([id, value]) => ({ key: `photographer:${id}`, id, kind: 'photographer', name: value.name, path: `/photographes/${id}`, value })),
  ];
}

export function textEntities(document) {
  return [
    ...seoEntities(document).filter(entity => entity.kind === 'photographer' || (entity.kind === 'page' && !['home', 'gallery', 'collection'].includes(entity.id))),
    ...Object.entries(document.interviews || {}).map(([id, value]) => {
      const artwork = document.artworks.find(work => work.interviewId === id);
      return { key: `interview:${id}`, id, kind: 'interview', name: value.translations.fr.title, path: artwork ? new URL(artwork.originalUrl).pathname : '/collection', value };
    }),
  ];
}

export function seoKeyForRoute(document, route) {
  const path = route.replace(/^\/photographers\//, '/photographes/');
  return seoEntities(document).find(entity => entity.path === path)?.key || null;
}

export function updateEntity(document, entity, update) {
  const apply = value => typeof update === 'function' ? update(value) : { ...value, ...update };
  if (entity.kind === 'artwork') return { ...document, artworks: document.artworks.map(work => work.id === entity.id ? apply(work) : work) };
  const collection = { page: 'pages', photographer: 'photographers', interview: 'interviews' }[entity.kind];
  if (!collection || !document[collection]?.[entity.id]) return document;
  return { ...document, [collection]: { ...document[collection], [entity.id]: apply(document[collection][entity.id]) } };
}

export function pageOptions(document) {
  const entries = seoEntities(document).map(({ path, name }) => ({ route: path, label: name }));
  if (!document.pages) entries.unshift(...[['/', 'Accueil'], ['/collection', 'Collection'], ['/gallery', 'Galerie'], ['/about', 'About']].map(([route, label]) => ({ route, label })));
  return entries;
}
