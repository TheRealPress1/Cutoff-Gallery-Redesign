import { spawn } from 'node:child_process';
import { buildContent } from './build-content.mjs';
import { renderSeoSite } from './render-seo.mjs';
import { publicOrigins } from '../shared/seo.mjs';

await buildContent();
const code = await new Promise((resolve, reject) => {
  const child = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'build'], { stdio: 'inherit', env: process.env });
  child.once('error', reject); child.once('exit', resolve);
});
if (code !== 0) process.exit(code || 1);
const result = await renderSeoSite({ directory: 'dist', origins: publicOrigins(process.env) });
console.log(`Prepared ${result.routes} public pages in French and English.`);
