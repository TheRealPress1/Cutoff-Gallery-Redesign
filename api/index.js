import { createContentStore } from '../server/git-store.mjs';
import { createEditorHandler } from '../server/editor-server.mjs';
import { validateImageWithSharp } from '../server/image-validation-node.mjs';

let application;
export default {
  async fetch(request) {
    const url = new URL(request.url);
    // Vercel rewrites preserve the original URL in its Web handler; the
    // generated route also provides `path` when a local adapter uses the target.
    if (url.pathname === '/api/index' && url.searchParams.has('path')) {
      url.pathname = `/api/${url.searchParams.get('path')}`;
      url.searchParams.delete('path');
      request = new Request(url, request);
    }
    // An unconfigured deployment keeps the public site available and the editor closed.
    application ||= (async () => {
      let store;
      try { store = await createContentStore(process.env); } catch { /* The configuration route explains the closed editor. */ }
      return createEditorHandler({ store, validateImage: validateImageWithSharp });
    })();
    return (await application)(request);
  },
};
