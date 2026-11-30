import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { createEditorHandler } from './editor-server.mjs';
import { validateImageWithSharp } from './image-validation-node.mjs';

const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.avif': 'image/avif' };

/** Development/test bridge only. Production uses Vercel's Web Request handler. */
export function createLocalServer({ store, config, publicDirectory, siteDirectory, deploy, liveVersion }) {
  const handler = createEditorHandler({ store, config, deploy, liveVersion, validateImage: validateImageWithSharp });
  return http.createServer(async (incoming, outgoing) => {
    try {
      const url = new URL(incoming.url, config.GALLERY_SITE_ORIGIN);
      if (url.pathname.startsWith('/api/')) {
        const chunks = []; let size = 0;
        for await (const chunk of incoming) {
          size += chunk.length;
          if (size > 3 * 1024 * 1024 + 65536) { outgoing.writeHead(413); outgoing.end('Request is too large.'); return; }
          chunks.push(chunk);
        }
        const request = new Request(url, {
          method: incoming.method, headers: incoming.headers,
          ...(!['GET', 'HEAD'].includes(incoming.method) ? { body: Buffer.concat(chunks) } : {}),
        });
        const response = await handler(request);
        const headers = Object.fromEntries(response.headers);
        const cookies = response.headers.getSetCookie(); if (cookies.length) headers['set-cookie'] = cookies;
        outgoing.writeHead(response.status, headers);
        outgoing.end(Buffer.from(await response.arrayBuffer()));
        return;
      }
      if (!['GET', 'HEAD'].includes(incoming.method)) { outgoing.writeHead(405); outgoing.end(); return; }
      const relative = decodeURIComponent(url.pathname).replace(/^\/+/, '');
      for (const directory of [typeof publicDirectory === 'function' ? publicDirectory() : publicDirectory, siteDirectory].filter(Boolean)) {
        const candidate = path.resolve(directory, relative || 'index.html');
        if (!candidate.startsWith(`${path.resolve(directory)}${path.sep}`)) continue;
        try {
          if (!(await stat(candidate)).isFile()) continue;
          outgoing.writeHead(200, { 'Content-Type': types[path.extname(candidate)] || 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
          outgoing.end(incoming.method === 'HEAD' ? undefined : await readFile(candidate)); return;
        } catch { /* Try the next public directory. */ }
      }
      if (siteDirectory && ['/', '/admin', '/admin/'].includes(url.pathname)) {
        outgoing.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' });
        outgoing.end(await readFile(path.join(siteDirectory, 'index.html'))); return;
      }
      outgoing.writeHead(404); outgoing.end('Not found.');
    } catch { outgoing.writeHead(500); outgoing.end('Local server could not complete the request.'); }
  });
}
