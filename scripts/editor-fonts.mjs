// Puck imports an optional Inter stylesheet from its CDN. Vite waits for lazy
// CSS imports before mounting the editor, so a slow/blocked font CDN can hold
// the entire owner area on its loading screen. The gallery already supplies
// its editor font and fallback stack; keep Puck's component styles only.
export function editorFonts() {
  return {
    name: 'gallery-editor-fonts',
    enforce: 'pre',
    transform(code, id) {
      const path = id.replaceAll('\\', '/').split('?')[0];
      if (!/\/@puckeditor\/core\/.*\.css$/.test(path)) return;
      return {
        code: code.replace(/@import\s+(?:url\(\s*)?(["'])https:\/\/cdn\.puck\.run\/editor\/inter\.css\1\s*\)?\s*;/g, ''),
        map: null,
      };
    },
  };
}
