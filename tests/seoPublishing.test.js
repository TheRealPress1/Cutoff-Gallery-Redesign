import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm, mkdir, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import sharp from 'sharp';
import { createSeedDocument } from '../src/content/seed.js';
import { publicOrigins, routeEntries, resolveRoute, pageMetadata } from '../shared/seo.mjs';
import { renderSeoHtml, renderSeoSite, renderSitemap } from '../scripts/render-seo.mjs';
import { writePublishedContent } from '../scripts/build-content.mjs';
import worker from '../cloudflare/worker.mjs';

const template = '<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Old title</title><meta name="description" content="Old description"><script type="module" src="/assets/app.js"></script></head><body><div id="root"></div></body></html>';
function fixture() {
  const document = createSeedDocument();
  document.photographers ||= {};
  document.photographers['cyril-villemain'] = {
    id: 'cyril-villemain', name: 'Cyril Villemain', portrait: '/photographers/cyril-villemain.jpg',
    translations: { fr: { intro: 'Biographie française de Cyril.', bio: ['Un témoignage conservé.'] }, en: { intro: 'Cyril’s English biography.', bio: ['A preserved first-hand account.'] } },
  };
  document.pages ||= {};
  document.pages.home = { path: '/', translations: { fr: { heading: 'Photographies d’art', body: '' }, en: { heading: 'Fine art photography', body: '' } }, seo: { fr: { title: 'Cut Off Gallery | Photographie d’art', description: 'Métadonnées françaises.' }, en: { title: 'Cut Off Gallery | Fine Art Photography', description: 'English metadata.' } } };
  document.pages.contact = { path: '/contact', translations: { fr: { heading: 'Contact', body: 'Acquisition et collection.' }, en: { heading: 'Contact', body: 'Acquisition and collecting.' } }, seo: { fr: { title: 'Contact', description: 'Contact français.' }, en: { title: 'Contact', description: 'English contact.' } } };
  const work = document.artworks[0];
  work.seo = { fr: { title: 'Daft Punk, Dijon 1996 – Photographie d’art', description: 'Un tirage signé de Cyril Villemain.', imageAlt: 'Daft Punk au club de Dijon.' }, en: { title: 'Daft Punk, Dijon 1996 – Fine Art Photography', description: 'A signed print by Cyril Villemain.', imageAlt: 'Daft Punk at the club in Dijon.' } };
  work.editionSize = 25; work.interviewId = 'cyril';
  work.translations.fr.specifications = 'Tirage argentique sur papier baryté.';
  work.translations.en.specifications = 'Silver gelatin print on baryta paper.';
  document.interviews = { cyril: { id: 'cyril', photographerId: 'cyril-villemain', audioUrl: 'https://soundcloud.com/cutoff-gallery/cyril-villemain', translations: {
    fr: { title: 'Cyril raconte sa photographie', quote: 'Lire son témoignage', body: 'Première réponse complète.\n\nDernière réponse conservée, même avant l’ouverture.' },
    en: { title: 'Cyril discusses his photograph', quote: 'Read his account', body: 'The complete first answer.\n\nThe last answer is present before opening.' },
  } } };
  if (!document.artworks.some(({ id }) => id === 'justice')) document.artworks.push({ ...structuredClone(work), id: 'justice', originalUrl: 'https://cutoffgallery.art/collection/justice-paris-2006', interviewId: undefined });
  const mehdi = document.artworks.find(({ id }) => id === 'mehdi-and-friends');
  mehdi.originalUrl = 'https://cutoffgallery.art/collection/dj-mehdi-pedro-thomas-friends-paris-2011';
  return document;
}

test('public routes preserve original artwork paths, map legacy URLs, and reject unknown pages', () => {
  const document = fixture();
  assert.equal(resolveRoute(document, '/collection/daft-punk-lanfer-dijon-1996').id, 'daft-punk');
  assert.equal(resolveRoute(document, '/photographes/cyril-villemain').type, 'photographer');
  for (const path of ['/collection/justitia-et-vis-divina-paris-2005', '/collection/justice-paris-2005']) assert.deepEqual(resolveRoute(document, path), { type: 'redirect', path, to: '/collection/justice-paris-2006', status: 301 });
  assert.equal(resolveRoute(document, '/collection/mehdi-pedro-thomas-friends-paris-2011').to, '/collection/dj-mehdi-pedro-thomas-friends-paris-2011');
  assert.equal(resolveRoute(document, '/photographers/cyril-villemain').to, '/photographes/cyril-villemain');
  assert.equal(resolveRoute(document, '/does-not-exist').type, 'not-found');
  assert.equal(new Set(routeEntries(document).map(({ path }) => path)).size, routeEntries(document).length);
  assert.throws(() => publicOrigins({ GALLERY_PUBLIC_ORIGIN_FR: 'https://private:secret@example.com' }), /HTTPS origins/);
});

test('public raw HTML includes full closed interviews, biography, localized metadata and truthful structured data', () => {
  const document = fixture();
  const path = '/collection/daft-punk-lanfer-dijon-1996';
  for (const language of ['fr', 'en']) {
    const html = renderSeoHtml(template, { version: 'published-1', document }, path, language);
    const body = html.slice(html.indexOf('<div id="root">'), html.indexOf('<script id="gallery-published"'));
    assert.match(html, new RegExp(`<html lang="${language}"`));
    assert.match(body, /<h1>/); assert.match(body, /<h2><a href="\/photographes\/cyril-villemain"/);
    assert.ok(body.includes(language === 'fr' ? 'Tirage argentique sur papier baryté.' : 'Silver gelatin print on baryta paper.'));
    assert.ok(body.includes('href="https://soundcloud.com/cutoff-gallery/cyril-villemain"'));
    assert.ok(!body.includes('<iframe'));
    assert.match(body, /<details><summary>/); assert.doesNotMatch(body, /<details open/);
    assert.ok(body.includes(language === 'fr' ? 'Dernière réponse conservée' : 'The last answer is present'));
    assert.ok(body.includes(language === 'fr' ? 'Biographie française' : 'English biography'));
    assert.equal((html.match(/<title>/g) || []).length, 1);
    assert.equal((html.match(/name="description"/g) || []).length, 1);
    assert.ok(html.includes(`rel="canonical" href="https://${language === 'en' ? 'en.' : ''}cutoffgallery.art${path}"`));
    const graph = pageMetadata(document, path, language).jsonLd['@graph'];
    const art = graph.find(({ '@type': type }) => type === 'VisualArtwork');
    assert.equal(art.artEdition, '25'); assert.equal(art.creator.name, 'Cyril Villemain');
    assert.ok(!JSON.stringify(graph).includes('"Offer"')); assert.ok(!JSON.stringify(graph).includes('"price"'));
  }
  document.interviews.cyril.translations.fr.body = '</script><script>window.attack=true</script>\n\nA real paragraph & its ending.';
  const escaped = renderSeoHtml(template, { version: 'published-1', document }, path);
  assert.ok(escaped.includes('&lt;/script&gt;&lt;script&gt;window.attack=true&lt;/script&gt;'));
  assert.ok(!escaped.includes('<script>window.attack=true</script>'));
});

test('both locale sitemaps point reciprocally to the correct French and English hosts', () => {
  const document = fixture();
  for (const language of ['fr', 'en']) {
    const xml = renderSitemap(document, language);
    for (const { path } of routeEntries(document)) {
      assert.ok(xml.includes(`<loc>https://${language === 'en' ? 'en.' : ''}cutoffgallery.art${path}</loc>`));
      assert.ok(xml.includes(`hreflang="fr" href="https://cutoffgallery.art${path}"`));
      assert.ok(xml.includes(`hreflang="en" href="https://en.cutoffgallery.art${path}"`));
    }
    assert.ok(!xml.includes('/admin')); assert.ok(!xml.includes('preview='));
    assert.ok(!xml.includes('justice-paris-2005'));
  }
});

test('publication keeps originals private, emits bounded derivatives and excludes unpublished text/media', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'gallery-public-proof-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const document = fixture();
  const id = 'abcdefghijklmn1', unused = 'abcdefghijklmn2';
  const original = await sharp({ create: { width: 3000, height: 2400, channels: 3, background: '#ae4f32' } }).jpeg().withMetadata({ exif: { IFD0: { Artist: 'Private master metadata' } } }).toBuffer();
  Object.assign(document.artworks[0], { image: `/api/gallery/assets/${id}`, width: 3000, height: 2400, aspectRatio: 1.25, imageSourceUrl: 'https://master.example/private-master.jpg' });
  const state = { publishedVersion: 'public-v1', draft: { secret: 'UNPUBLISHED TEXT MUST STAY PRIVATE' }, versions: [{ id: 'public-v1', document }], assets: { [id]: { path: `assets/${id}.jpg` }, [unused]: { path: `assets/${unused}.jpg` } } };
  const reads = [];
  const store = { read: async () => ({ revision: 'a'.repeat(40), state }), readAsset: async (path) => { reads.push(path); return original; } };
  const published = await writePublishedContent({ store, outputDirectory: directory });
  assert.equal(published.document.artworks[0].width, 2000);
  assert.equal(published.document.artworks[0].height, 1600);
  assert.equal(document.artworks[0].width, 3000, 'Original private document remains unchanged');
  assert.equal(reads.length, 1);
  const filename = join(directory, `media/${id}.jpg`);
  const image = await readFile(filename); const meta = await sharp(image).metadata();
  assert.equal(meta.width, 2000); assert.equal(meta.height, 1600); assert.equal(meta.exif, undefined);
  assert.notDeepEqual(image, original);
  assert.equal((await sharp(original).metadata()).width, 3000);
  assert.deepEqual(await readdir(join(directory, 'media')), [`${id}.jpg`]);
  const json = await readFile(join(directory, 'content/published.json'), 'utf8');
  assert.ok(!json.includes('UNPUBLISHED')); assert.ok(!json.includes('private-master')); assert.ok(!json.includes('/api/gallery/assets/'));
});

test('built Cloudflare routing serves locale HTML, durable redirects, noindex previews and actual 404 responses', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'gallery-routes-proof-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await writeFile(join(directory, 'index.html'), template);
  const payload = { version: 'public-v1', document: fixture() };
  await mkdir(join(directory, 'content'));
  await writeFile(join(directory, 'content/published.json'), JSON.stringify(payload));
  await renderSeoSite({ directory, payload });
  const env = { ASSETS: { fetch: async (request) => {
    const file = join(directory, new URL(request.url).pathname);
    try { return new Response(await readFile(file), { headers: { 'Content-Type': file.endsWith('.html') ? 'text/html' : 'application/json' } }); }
    catch { return new Response('missing asset', { status: 404 }); }
  } } };
  const get = (url) => worker.fetch(new Request(url), env);
  const path = '/collection/daft-punk-lanfer-dijon-1996';
  const french = await get(`https://cutoffgallery.art${path}`);
  assert.equal(french.status, 200); assert.equal(french.headers.get('x-robots-tag'), null);
  assert.ok((await french.text()).includes('lang="fr"'));
  const english = await get(`https://en.cutoffgallery.art${path}`);
  assert.equal(english.status, 200); assert.ok((await english.text()).includes('lang="en"'));
  const old = await get('https://en.cutoffgallery.art/collection/justice-paris-2005');
  assert.equal(old.status, 301); assert.equal(old.headers.get('location'), 'https://en.cutoffgallery.art/collection/justice-paris-2006');
  const unknown = await get('https://cutoffgallery.art/not-a-real-page');
  assert.equal(unknown.status, 404); assert.match(unknown.headers.get('x-robots-tag'), /noindex/);
  for (const url of ['https://preview.workers.dev' + path, 'https://cutoffgallery.art' + path + '?preview=draft', 'https://cutoffgallery.art/admin']) {
    const response = await get(url); assert.equal(response.status, 200); assert.match(response.headers.get('x-robots-tag'), /noindex/);
  }
  const sitemap = await get('https://en.cutoffgallery.art/sitemap.xml');
  assert.ok((await sitemap.text()).includes('hreflang="fr" href="https://cutoffgallery.art/about"'));
  const publishedPage = await readFile(join(directory, 'collection/daft-punk-lanfer-dijon-1996/index.html'), 'utf8');
  assert.ok(publishedPage.includes('gallery-published'));
  assert.ok(!(await readFile(join(directory, 'admin/index.html'), 'utf8')).includes('gallery-published'));
});
