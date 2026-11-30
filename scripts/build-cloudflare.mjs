import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { buildContent } from './build-content.mjs';
import { prepareCloudflareAssets } from './prepare-cloudflare-assets.mjs';
import { renderSeoSite } from './render-seo.mjs';
import { publicOrigins } from '../shared/seo.mjs';

await buildContent();
const code = await new Promise((resolve, reject) => {
  const child = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', 'dist-cloudflare'], { stdio: 'inherit', env: { ...process.env, VITE_GALLERY_PLATFORM: 'cloudflare' } });
  child.once('error', reject); child.once('exit', resolve);
});
if (code !== 0) process.exit(code || 1);
await renderSeoSite({ directory: 'dist-cloudflare', origins: publicOrigins(process.env) });
await prepareCloudflareAssets({ directory: new URL('../dist-cloudflare', import.meta.url).pathname });
await writeFile('dist-cloudflare/_headers', `/admin\n  Cache-Control: no-store\n  X-Robots-Tag: noindex, nofollow\n/admin/*\n  Cache-Control: no-store\n  X-Robots-Tag: noindex, nofollow\n/content/*\n  Cache-Control: public, max-age=0, must-revalidate\n/content-version.json\n  Cache-Control: public, max-age=0, must-revalidate\n`);
console.log('Cloudflare build with bilingual public pages ready in dist-cloudflare.');
