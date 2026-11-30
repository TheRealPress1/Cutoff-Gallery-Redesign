import { mkdir, rm, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContentStore, createInitialState } from '../server/git-store.mjs';
import sharp from 'sharp';

const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));

export async function writePublishedContent({ store, revision, outputDirectory = join(projectRoot, 'public') } = {}) {
  const snapshot = store ? await store.read(revision) : { revision: 'seed', state: createInitialState() };
  const state = snapshot.state;
  revision = snapshot.revision;
  const version = state.versions.find((candidate) => candidate.id === state.publishedVersion);
  const document = structuredClone(version.document);
  const mediaDirectory = join(outputDirectory, 'media');
  const contentDirectory = join(outputDirectory, 'content');
  const copied = new Set();
  const files = [];
  for (const artwork of document.artworks) {
    // Acquisition/source-CDN links are internal source provenance, not public masters.
    delete artwork.imageSourceUrl;
    if (!artwork.image.startsWith('/api/gallery/assets/')) continue;
    const id = artwork.image.split('/').pop();
    const asset = state.assets[id];
    if (!asset || !store) throw new Error('A published image is missing from content storage.');
    const filename = asset.path.slice('assets/'.length);
    if (!copied.has(id)) {
      const bytes = await store.readAsset(asset.path, revision);
      // Original uploads remain only in private Git. Publish a metadata-free
      // display derivative; the 3D viewer receives this same public rendition.
      const pipeline = sharp(bytes, { failOn: 'warning', limitInputPixels: 40000000 })
        .rotate().resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true });
      if (/\.jpe?g$/i.test(filename)) pipeline.jpeg({ quality: 92, mozjpeg: true });
      else if (/\.webp$/i.test(filename)) pipeline.webp({ quality: 92 });
      else pipeline.png({ compressionLevel: 9 });
      const image = await pipeline.toBuffer({ resolveWithObject: true });
      files.push({ filename, bytes: image.data, width: image.info.width, height: image.info.height });
      copied.add(id);
    }
    artwork.image = `/media/${filename}`;
    const rendered = files.find((file) => file.filename === filename);
    artwork.width = rendered.width; artwork.height = rendered.height; artwork.aspectRatio = rendered.width / rendered.height;
  }
  // Fetch and validate every asset before modifying generated output. Callers deploying
  // a running site should materialize into a new release directory, then switch releases.
  // public/media is reserved generated output; other public/content files are preserved.
  await rm(mediaDirectory, { recursive: true, force: true });
  await mkdir(mediaDirectory, { recursive: true });
  await mkdir(contentDirectory, { recursive: true });
  for (const file of files) await writeFile(join(mediaDirectory, file.filename), file.bytes);
  const payload = { version: version.id, document };
  await writeFile(join(contentDirectory, 'published.json'), `${JSON.stringify(payload)}\n`);
  await writeFile(join(outputDirectory, 'content-version.json'), `${JSON.stringify({ version: version.id, revision })}\n`);
  return { ...payload, revision, assets: copied.size };
}

export async function buildContent({ env = process.env, outputDirectory = join(projectRoot, 'public') } = {}) {
  const configured = Boolean(env.GALLERY_CONTENT_REPO || env.GALLERY_GITHUB_TOKEN || env.GALLERY_LOCAL_CONTENT_DIR);
  if (!configured && env.GALLERY_BUILD_REVISION) throw new Error('A pinned content revision requires configured content storage.');
  const store = configured ? await createContentStore(env) : undefined;
  const { version, revision, assets } = await writePublishedContent({ store, revision: env.GALLERY_BUILD_REVISION || undefined, outputDirectory });
  return { version, revision, assets };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await buildContent();
  console.log(`Prepared published gallery content (${result.version}; ${result.assets} uploaded images).`);
}
