import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { routeEntries, resolveRoute, pageMetadata, localizedArtwork, localizedPhotographer, artworkPath, photographerPath, publicOrigins, redirects } from '../shared/seo.mjs';

export const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
export const safeJson = (value) => JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const paragraphs = (body = '') => String(body).split(/\n\s*\n/).filter((value) => value.trim()).map((value) => `<p>${escapeHtml(value).replace(/\n/g, '<br>')}</p>`).join('\n');
const localHref = (path, language, origins) => new URL(path, language === 'en' ? origins.originEn : origins.originFr).href;
const names = { fr: { collection: 'Collection', gallery: 'Galerie', about: 'About', contact: 'Contact', photographers: 'Photographes' }, en: { collection: 'Collection', gallery: 'Gallery', about: 'About', contact: 'Contact', photographers: 'Photographers' } };

const criticalStyle = `<style data-seo-prerender>body{margin:0;background:#fff;color:#23211d}.seo-prerender{font-family:'DM Sans',Arial,sans-serif;line-height:1.65}.seo-prerender a{color:inherit}.seo-header{display:flex;align-items:center;justify-content:space-between;gap:2rem;padding:1.5rem 5vw;border-bottom:1px solid #ddd}.seo-header img{width:min(280px,35vw);height:auto}.seo-header nav{display:flex;gap:1.5rem;flex-wrap:wrap}.seo-header a{text-decoration:none}.seo-main{max-width:1320px;margin:auto;padding:3rem 5vw}.seo-main h1{font-family:'Bodoni Moda',Georgia,serif;color:#a47a3d;font-size:clamp(1.8rem,4vw,3rem);font-weight:400;line-height:1.15}.seo-main h2{font-family:'Bodoni Moda',Georgia,serif;font-size:1.5rem;font-weight:400}.seo-artwork{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:4rem}.seo-main img{max-width:100%;height:auto}.seo-artwork>figure{margin:0}.seo-main p{white-space:normal}.seo-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2.5rem;list-style:none;padding:0}.seo-grid img{aspect-ratio:1.5;object-fit:contain}.seo-grid a{text-decoration:none}.seo-grid h2{margin:.8rem 0 .3rem}.seo-editorial{max-width:820px;margin:3rem auto}.seo-editorial summary{cursor:pointer;padding:1rem 0;border-top:1px solid #ccc;font-size:1.15rem}.seo-footer{padding:2rem 5vw;border-top:1px solid #ddd;display:flex;gap:2rem;flex-wrap:wrap}.seo-hero{margin:0}.seo-hero img{width:100%;max-height:75vh;object-fit:cover}.seo-kicker{color:#766541;letter-spacing:.05em}.seo-main dl{display:grid;grid-template-columns:1fr 2fr;gap:.8rem}.seo-main dd{margin:0}.seo-not-found{min-height:45vh}@media(max-width:700px){.seo-artwork{grid-template-columns:1fr;gap:1.5rem}.seo-header{align-items:flex-start;flex-direction:column}.seo-header img{width:240px}.seo-header nav{gap:1rem}.seo-grid{grid-template-columns:1fr}.seo-main{padding-top:1.5rem}}</style>`;

function artworkCards(document, artworks, language) {
  return `<ul class="seo-grid">${artworks.map((source) => {
    const work = localizedArtwork(source, language);
    return `<li><a href="${escapeHtml(artworkPath(source))}"><img src="${escapeHtml(work.image)}" alt="${escapeHtml(source.seo?.[language]?.imageAlt || work.title)}" width="${work.width}" height="${work.height}" loading="lazy"><h2>${escapeHtml(work.title)}</h2><p>${escapeHtml(work.photographer)} · ${work.year}</p></a></li>`;
  }).join('\n')}</ul>`;
}
function interviewMarkup(document, work, language) {
  const source = document.interviews?.[work.interviewId];
  const interview = source?.translations?.[language];
  if (!interview?.body) return '';
  return `<section class="seo-editorial"><h2>${escapeHtml(interview.title)}</h2><details><summary>${escapeHtml(interview.quote || (language === 'en' ? 'Read the interview' : 'Lire l’entretien'))}</summary>${paragraphs(interview.body)}</details>${source.audioUrl ? `<p><a href="${escapeHtml(source.audioUrl)}" target="_blank" rel="noopener noreferrer">${language === 'en' ? 'Listen to the interview on SoundCloud' : 'Écouter l’entretien sur SoundCloud'}</a></p>` : ''}</section>`;
}
export function renderRouteContent(document, path, language = 'fr') {
  const route = resolveRoute(document, path);
  const english = language === 'en';
  if (route.type === 'artwork') {
    const source = document.artworks.find(({ id }) => id === route.id);
    const work = localizedArtwork(source, language);
    const profile = localizedPhotographer(document.photographers?.[work.photographerId], language);
    const edition = english ? `Original edition limited to ${work.editionSize} prints` : `Édition originale limitée à ${work.editionSize} exemplaires`;
    return `<main class="seo-main"><article><div class="seo-artwork"><figure><img src="${escapeHtml(work.image)}" alt="${escapeHtml(source.seo?.[language]?.imageAlt || work.title)}" width="${work.width}" height="${work.height}" fetchpriority="high"><figcaption>© ${escapeHtml(work.photographer)}</figcaption></figure><div><h1>${escapeHtml(work.title)}</h1><p class="seo-kicker">${escapeHtml(edition)}${Number.isInteger(work.artistProofs) && work.artistProofs > 0 ? ` + ${work.artistProofs} ${english ? 'artist’s proofs' : 'épreuves d’artiste'}` : ''}.</p>${paragraphs(work.description)}${work.specifications ? `<div>${paragraphs(work.specifications)}</div>` : ''}<dl><dt>${english ? 'Medium' : 'Spécificités'}</dt><dd>${escapeHtml(work.medium)}</dd><dt>${english ? 'Print sizes' : 'Formats'}</dt><dd>${(work.formats || []).map(escapeHtml).join('<br>')}</dd><dt>${english ? 'Acquisition' : 'Prix'}</dt><dd><a href="/contact">${english ? 'Contact the gallery' : 'Contacter la galerie'}</a></dd></dl><a href="/gallery">${english ? 'Explore the museum' : 'Découvrir la galerie'}</a></div></div><section class="seo-editorial"><h2><a href="${photographerPath(work.photographerId)}">${escapeHtml(work.photographer)} – ${english ? 'Photographer' : 'Photographe'}</a></h2>${paragraphs([profile.intro, ...(profile.bio || [])].filter(Boolean).join('\n\n'))}</section>${interviewMarkup(document, source, language)}</article></main>`;
  }
  if (route.type === 'photographer') {
    const source = document.photographers[route.id];
    const profile = localizedPhotographer(source, language);
    const works = document.artworks.filter(({ photographerId }) => photographerId === route.id);
    return `<main class="seo-main"><article class="seo-editorial"><h1>${escapeHtml(profile.name)}</h1>${profile.portrait ? `<img src="${escapeHtml(profile.portrait)}" alt="${escapeHtml(profile.portraitAlt || profile.name)}" width="640" loading="eager">` : ''}${profile.headline ? `<h2>${escapeHtml(profile.headline)}</h2>` : ''}${paragraphs([profile.intro, ...(profile.bio || [])].filter(Boolean).join('\n\n'))}</article><section><h2>${english ? 'Works in the gallery' : 'Œuvres à la galerie'}</h2>${artworkCards(document, works, language)}</section>${[...new Set(works.map(({ interviewId }) => interviewId).filter(Boolean))].map((id) => interviewMarkup(document, { interviewId: id }, language)).join('')}</main>`;
  }
  if (route.type === 'photographers') {
    return `<main class="seo-main"><h1>${english ? 'The photographers' : 'Les photographes'}</h1><ul class="seo-grid">${Object.values(document.photographers || {}).map((source) => {
      const profile = localizedPhotographer(source, language);
      return `<li><a href="${photographerPath(profile.id)}">${profile.portrait ? `<img src="${escapeHtml(profile.portrait)}" alt="${escapeHtml(profile.portraitAlt || profile.name)}" loading="lazy">` : ''}<h2>${escapeHtml(profile.name)}</h2><p>${escapeHtml(profile.intro || '')}</p></a></li>`;
    }).join('')}</ul></main>`;
  }
  if (route.type === 'page') {
    const page = document.pages?.[route.id];
    const copy = page?.translations?.[language] || {};
    const title = copy.heading || ({ home: english ? 'Fine art photography – Electronic music & Hip-Hop' : 'Photographies d’art – Électro & Hip-Hop', ...names[language] }[route.id]) || route.id;
    if (route.id === 'home') {
      const sections = document.home?.content || [];
      const featured = document.artworks.find(({ id }) => id === sections.find(({ type }) => type === 'Hero')?.props?.artworkIds?.[0]) || document.artworks[0];
      const order = sections.find(({ type }) => type === 'Collection')?.props?.artworkIds || document.artworks.map(({ id }) => id);
      const introduction = sections.find(({ type }) => type === 'Introduction')?.props?.[language] || copy.body || '';
      return `<main>${featured ? `<figure class="seo-hero"><a href="${artworkPath(featured)}"><img src="${escapeHtml(featured.image)}" alt="${escapeHtml(featured.seo?.[language]?.imageAlt || localizedArtwork(featured, language).title)}" width="${featured.width}" height="${featured.height}" fetchpriority="high"></a></figure>` : ''}<div class="seo-main"><h1>${escapeHtml(title)}</h1>${artworkCards(document, order.map((id) => document.artworks.find((work) => work.id === id)).filter(Boolean), language)}<section class="seo-editorial">${paragraphs(introduction)}<a href="/about">${english ? 'About the gallery' : 'À propos de la galerie'}</a></section></div></main>`;
    }
    if (route.id === 'collection' || route.id === 'gallery') return `<main class="seo-main"><h1>${escapeHtml(title)}</h1>${paragraphs(copy.body)}${artworkCards(document, document.artworks, language)}</main>`;
    return `<main class="seo-main"><article class="seo-editorial"><h1>${escapeHtml(title)}</h1>${paragraphs(copy.body)}${route.id === 'contact' ? `<p><a href="mailto:martin.basdevant@icloud.com">${english ? 'Write to the gallery' : 'Écrire à la galerie'}</a></p>` : ''}</article></main>`;
  }
  return `<main class="seo-main seo-not-found"><h1>${english ? 'Page not found' : 'Page introuvable'}</h1><p>${english ? 'This page is unavailable.' : 'Cette page est indisponible.'}</p><a href="/collection">${english ? 'Explore the collection' : 'Découvrir la collection'}</a></main>`;
}
export function metadataHead(metadata) {
  return `<title>${escapeHtml(metadata.title)}</title>\n<meta name="description" content="${escapeHtml(metadata.description)}">\n<link rel="canonical" href="${escapeHtml(metadata.canonical)}">\n${metadata.alternates.map(({ language, url }) => `<link rel="alternate" hreflang="${language}" href="${escapeHtml(url)}">`).join('\n')}\n<meta property="og:type" content="website">\n<meta property="og:site_name" content="Cut Off Gallery">\n<meta property="og:title" content="${escapeHtml(metadata.title)}">\n<meta property="og:description" content="${escapeHtml(metadata.description)}">\n<meta property="og:url" content="${escapeHtml(metadata.canonical)}">\n<meta property="og:locale" content="${metadata.language === 'en' ? 'en_US' : 'fr_FR'}">\n<meta name="twitter:card" content="summary_large_image">\n${metadata.image ? `<meta property="og:image" content="${escapeHtml(metadata.image)}">\n<meta property="og:image:alt" content="${escapeHtml(metadata.imageAlt)}">\n<meta name="twitter:image" content="${escapeHtml(metadata.image)}">` : ''}\n${metadata.noindex ? '<meta name="robots" content="noindex, nofollow">' : ''}\n<script id="gallery-structured-data" data-gallery-schema="true" type="application/ld+json">${safeJson(metadata.jsonLd)}</script>`;
}
export function renderSeoHtml(template, payload, path, language = 'fr', origins = publicOrigins()) {
  const metadata = pageMetadata(payload.document, path, language, origins);
  const header = `<header class="seo-header"><a href="/"><img src="/brand/cutoff-gallery.png" alt="Cut Off Gallery"></a><nav aria-label="${language === 'en' ? 'Main navigation' : 'Navigation principale'}">${Object.entries(names[language]).map(([id, label]) => `<a href="${id === 'photographers' ? '/photographes' : '/' + id}">${label}</a>`).join('')}<a hreflang="${language === 'en' ? 'fr' : 'en'}" href="${escapeHtml(localHref(metadata.path, language === 'en' ? 'fr' : 'en', origins))}">${language === 'en' ? 'Français' : 'English'}</a></nav></header>`;
  const footer = `<footer class="seo-footer"><a href="/contact">Contact</a><a href="/conditions-generales">${language === 'en' ? 'Terms & Conditions' : 'Conditions générales'}</a><a href="/mentions-legales">${language === 'en' ? 'Legal notice' : 'Mentions légales'}</a></footer>`;
  let result = template.replace(/<html\b[^>]*>/i, `<html lang="${language}" data-theme="light">`)
    .replace(/<title>[\s\S]*?<\/title>/gi, '')
    .replace(/<meta\b[^>]*\bname=["']description["'][^>]*>/gi, '')
    .replace(/<meta\b[^>]*\bname=["']robots["'][^>]*>/gi, '');
  result = result.replace('</head>', `${metadataHead(metadata)}\n${criticalStyle}\n</head>`);
  result = result.replace(/<div id="root">[\s\S]*?<\/div>/, `<div id="root"><div class="seo-prerender">${header}${renderRouteContent(payload.document, path, language)}${footer}</div></div>`);
  result = result.replace('</body>', `<script id="gallery-published" type="application/json">${safeJson(payload)}</script>\n</body>`);
  return result;
}
export function renderSitemap(document, language = 'fr', origins = publicOrigins()) {
  const own = language === 'en' ? origins.originEn : origins.originFr;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${routeEntries(document).map(({ path }) => `  <url><loc>${escapeHtml(new URL(path, own).href)}</loc>${[['fr', origins.originFr], ['en', origins.originEn], ['x-default', origins.originFr]].map(([lang, origin]) => `<xhtml:link rel="alternate" hreflang="${lang}" href="${escapeHtml(new URL(path, origin).href)}"/>`).join('')}</url>`).join('\n')}\n</urlset>\n`;
}
export function renderLlms(document, origins = publicOrigins()) {
  const line = (text) => String(text || '').replace(/[\r\n]+/g, ' ').trim();
  return `# Cut Off Gallery\n\nGalerie de photographie d’art — French Touch, musiques électroniques et hip-hop.\nFine art photography gallery — French Touch, electronic music and hip-hop.\n\n## Sites officiels / Official websites\n\n- [Français](${origins.originFr}/)\n- [English](${origins.originEn}/)\n\nLes caractéristiques, éditions et disponibilités sont propres à chaque œuvre.\nPrint specifications, edition sizes and availability are specific to each artwork.\n\n${['fr', 'en'].map((language) => `## ${language === 'fr' ? 'Œuvres et photographes' : 'Artworks and photographers'}\n\n${document.artworks.map((source) => {
    const work = localizedArtwork(source, language);
    const label = line(work.title).replace(/[\[\]]/g, '');
    return `- [${label}](${localHref(artworkPath(work), language, origins)}) — ${line(work.photographer)}, ${work.year}. ${language === 'fr' ? 'Édition' : 'Edition'}: ${work.editionSize}.`;
  }).join('\n')}\n`).join('\n')}\n## Acquisition\n\n- [Contacter la galerie](${origins.originFr}/contact)\n- [Contact the gallery](${origins.originEn}/contact)\n\nLes pages des œuvres font foi pour les informations actuelles.\nThe individual artwork pages are the sources for current artwork information.\n`;
}
export async function renderSeoSite({ directory, origins = publicOrigins(), payload } = {}) {
  payload ||= JSON.parse(await readFile(join(directory, 'content/published.json'), 'utf8'));
  const template = await readFile(join(directory, 'index.html'), 'utf8');
  const entries = routeEntries(payload.document);
  const write = async (relative, contents) => { const filename = join(directory, relative); await mkdir(dirname(filename), { recursive: true }); await writeFile(filename, contents); };
  for (const language of ['fr', 'en']) {
    const prefix = language === 'en' ? '_en/' : '';
    for (const { path } of entries) await write(`${prefix}${path === '/' ? '' : path.slice(1) + '/'}index.html`, renderSeoHtml(template, payload, path, language, origins));
    await write(`${prefix}404.html`, renderSeoHtml(template, payload, '/__not-found__', language, origins));
    await write(`${prefix}sitemap.xml`, renderSitemap(payload.document, language, origins));
    await write(`${prefix}robots.txt`, `User-agent: *\nDisallow: /admin\nDisallow: /api/\nDisallow: /_en/\nDisallow: /*?preview=\n\nSitemap: ${language === 'en' ? origins.originEn : origins.originFr}/sitemap.xml\n`);
    await write(`${prefix}llms.txt`, renderLlms(payload.document, origins));
  }
  await write('admin/index.html', template.replace('</head>', '<meta name="robots" content="noindex, nofollow"></head>'));
  await write('site-routes.json', JSON.stringify({ paths: entries.map(({ path }) => path), redirects: redirects(payload.document), ...origins }));
  return { routes: entries.length, languages: 2 };
}
