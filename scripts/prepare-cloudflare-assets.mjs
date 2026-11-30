import { createHash } from 'node:crypto';
import { readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('..', import.meta.url));
const ORT_VERSION = '1.31.0-dev.20260914-8d85527a0';
const CDN = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`;
const MAX_ASSET = 25 * 1024 * 1024;
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');

async function filesWithin(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await filesWithin(path));
    else if (entry.isFile()) files.push(path);
    else throw new Error('Cloudflare output must contain only regular files and directories.');
  }
  return files;
}

export async function prepareCloudflareAssets({ directory = join(project, 'dist') } = {}) {
  directory = resolve(directory);
  const runtime = JSON.parse(await readFile(join(project, 'node_modules/onnxruntime-web/package.json'), 'utf8'));
  if (runtime.version !== ORT_VERSION) throw new Error('Update and verify the pinned Cloudflare translation runtime after changing ONNX Runtime.');
  const files = await filesWithin(directory);
  const scripts = new Map(await Promise.all(files.filter((file) => /\.(?:m?js|json|map|html|css)$/.test(file)).map(async (file) => [file, await readFile(file, 'utf8')])));
  if (![...scripts.values()].some((source) => source.includes(CDN))) throw new Error('Build with VITE_GALLERY_PLATFORM=cloudflare before preparing Cloudflare assets.');
  let removed = 0;
  for (const file of files) {
    if ((await stat(file)).size <= MAX_ASSET) continue;
    const filename = file.split('/').at(-1);
    const match = filename.match(/^(ort-wasm-simd-threaded(?:\.asyncify)?)-[\w-]+\.wasm$/);
    if (!match) throw new Error(`Cloudflare static asset exceeds 25 MiB: ${filename}`);
    const originalName = `${match[1]}.wasm`;
    const [generated, installed] = await Promise.all([readFile(file), readFile(join(project, 'node_modules/onnxruntime-web/dist', originalName))]);
    if (digest(generated) !== digest(installed)) throw new Error('Generated translation runtime does not match the verified installed runtime.');
    // Rewrite ORT's bundled fallback URL too, so alternate initialization paths
    // cannot fetch a deleted local binary. This affects only the Cloudflare build.
    const relativeUrl = `/${file.slice(resolve(directory).length + 1).replaceAll('\\', '/')}`;
    for (const [script, source] of scripts) {
      const rewritten = source.replaceAll(relativeUrl, `${CDN}${originalName}`);
      if (rewritten !== source) { await writeFile(script, rewritten); scripts.set(script, rewritten); }
    }
    if ([...scripts.values()].some((source) => source.includes(filename))) throw new Error('An unsupported translation asset reference remains; refusing to remove the runtime.');
    await rm(file);
    removed++;
  }
  for (const file of await filesWithin(directory)) {
    if ((await stat(file)).size > MAX_ASSET) throw new Error('Cloudflare output still contains an oversized asset.');
  }
  return { removedOversizedRuntimeAssets: removed, runtimeVersion: ORT_VERSION };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await prepareCloudflareAssets({ directory: process.argv[2] ? resolve(process.argv[2]) : undefined });
  console.log(`Cloudflare assets ready (${result.removedOversizedRuntimeAssets} oversized runtime asset replaced by pinned CDN).`);
}
