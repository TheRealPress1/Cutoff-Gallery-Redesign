// Keep every paragraph and bounded input chunk; long descriptions must never
// be silently truncated to the model's maximum context length.
export function translationChunks(text, locale) {
  return String(text).split(/(\n+)/).flatMap(part => {
    if (!part || /^\n+$/.test(part)) return [{ text: part, translate: false }];
    const sentences = [...new Intl.Segmenter(locale, { granularity: 'sentence' }).segment(part)].map(s => s.segment);
    return sentences.flatMap(sentence => {
      const chunks = []; let remaining = sentence.trim();
      while (remaining.length > 420) {
        const split = remaining.lastIndexOf(' ', 420);
        const at = split > 0 ? split : 420;
        chunks.push({ text: remaining.slice(0, at), translate: true });
        remaining = remaining.slice(at).trimStart();
      }
      if (remaining) chunks.push({ text: remaining, translate: true });
      return chunks;
    });
  });
}

export function joinTranslationChunks(chunks) {
  return chunks.reduce((text, chunk) => text + (text && !text.endsWith('\n') && !chunk.startsWith('\n') ? ' ' : '') + chunk, '');
}
