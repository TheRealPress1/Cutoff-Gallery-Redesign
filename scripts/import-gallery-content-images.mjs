// Optional source refresh for the two newly imported public display images.
// Source URLs live only in the non-runtime provenance file, never browser data.
import { readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
const imported = JSON.parse(await readFile(new URL('../src/data/catalogue-import.json', import.meta.url), 'utf8'));
const provenance = JSON.parse(await readFile(new URL('../src/data/catalogue-import-sources.json', import.meta.url), 'utf8'));
for (const id of ['justice', 'david-guetta']) {
  const source = provenance.sourceImages.find((image) => image.artworkId === id);
  const url = new URL(source.url);
  if (url.protocol !== 'https:' || url.hostname !== 'images.squarespace-cdn.com') throw new Error('Unexpected gallery image source.');
  url.searchParams.set('format', '2000w');
  const response = await fetch(url, { redirect: 'error' });
  if (!response.ok) throw new Error(`Image import failed: ${id} (${response.status})`);
  const { data, info } = await sharp(Buffer.from(await response.arrayBuffer())).rotate()
    .resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 91 }).toBuffer({ resolveWithObject: true });
  await writeFile(new URL(`../public/artworks/${id}.jpg`, import.meta.url), data);
  Object.assign(imported.artworks.find((artwork) => artwork.id === id), { width: info.width, height: info.height, aspectRatio: info.width / info.height });
  console.log(`Imported ${id}: ${info.width} × ${info.height}`);
}
await writeFile(new URL('../src/data/catalogue-import.json', import.meta.url), JSON.stringify(imported, null, 2) + '\n');
