import { mkdir, readFile, writeFile, mkdtemp } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { resolve, join } from 'node:path';
import { parseEnv } from 'node:util';
import { createLocalGitStore } from '../server/git-store.mjs';
import { createLocalServer } from '../server/local-server.mjs';
import { writePublishedContent } from './build-content.mjs';

const root = resolve(new URL('..', import.meta.url).pathname);
const context = join(root, '.context');
await mkdir(context, { recursive: true });
const credentialsFile = join(context, 'editor-local.env');
let credentials;
try { credentials = parseEnv(await readFile(credentialsFile, 'utf8')); }
catch (error) {
  if (error.code !== 'ENOENT') throw error;
  credentials = { AUTH_SECRET: randomBytes(36).toString('base64url'), GALLERY_OWNER_EMAIL: 'owner@cutoff.local', GALLERY_OWNER_PASSWORD: randomBytes(24).toString('base64url') };
  await writeFile(credentialsFile, Object.entries(credentials).map(([key, value]) => `${key}=${value}`).join('\n') + '\n', { mode: 0o600, flag: 'wx' });
}
const port = Number(process.env.GALLERY_LOCAL_PORT || 8098);
const config = { ...credentials, NODE_ENV: process.env.NODE_ENV, VERCEL: process.env.VERCEL,
  GALLERY_LOCAL_AUTH: '1', GALLERY_LOCAL_AUTO_LOGIN: process.env.GALLERY_LOCAL_AUTO_LOGIN ?? '1',
  GALLERY_SITE_ORIGIN: process.env.GALLERY_SITE_ORIGIN || 'http://127.0.0.1:5187' };
const store = await createLocalGitStore({ directory: join(context, 'gallery-content.git') });
let release, version;
async function deploy({ revision }) {
  const directory = await mkdtemp(join(context, 'editor-release-'));
  const result = await writePublishedContent({ store, revision, outputDirectory: directory });
  release = directory; version = result.version;
  return { status: 'live', message: 'Publication visible sur la démonstration locale uniquement.' };
}
await deploy(await store.read());
const server = createLocalServer({ store, config, publicDirectory: () => release, siteDirectory: join(root, 'dist'), deploy, liveVersion: async () => version });
server.listen(port, '127.0.0.1', () => {
  console.log(`Local editor API: http://127.0.0.1:${port}`);
  console.log(`Open ${config.GALLERY_SITE_ORIGIN}/admin after starting npm run dev:editor.`);
  console.log(config.GALLERY_LOCAL_AUTO_LOGIN === '1' ? 'Local preview opens directly; no sign-in required.' : 'Local owner credentials are in .context/editor-local.env (private, gitignored).');
});
