import { pipeline, env } from '@huggingface/transformers';
import { translationChunks, joinTranslationChunks } from './translation-text.js';
import { translateProtectedText } from './translation-glossary.js';

env.allowLocalModels = false;
env.backends.onnx.wasm.numThreads = 1;
if (import.meta.env.VITE_GALLERY_PLATFORM === 'cloudflare') {
  // Cloudflare assets are capped at 25 MiB. Fetch the same pinned ORT runtime
  // already used by Transformers.js from its CDN; draft text stays in this worker.
  // Keep the library's Safari compatibility choice rather than forcing asyncify.
  const prefix = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.0-dev.20260914-8d85527a0/dist/';
  const factory = env.backends.onnx.wasm.wasmPaths?.mjs || '';
  const stem = factory.includes('.asyncify.') ? 'ort-wasm-simd-threaded.asyncify' : 'ort-wasm-simd-threaded';
  env.backends.onnx.wasm.wasmPaths = { mjs: `${prefix}${stem}.mjs`, wasm: `${prefix}${stem}.wasm` };
}
const models = {
  fr: { model: 'Xenova/opus-mt-fr-en', revision: '6b166a182780e118c997879d0ad5be4b53671644' },
  en: { model: 'Xenova/opus-mt-en-fr', revision: '28726206f80896b90035bd99cccd5cc1e151f916' },
};
let translator, language;
self.onmessage = async ({ data }) => {
  const { id, source, texts, protectedTerms = [] } = data;
  if (!models[source] || !Array.isArray(texts) || !texts.length || texts.length > 6 || texts.some(t => typeof t !== 'string' || t.length > 6000) || !Array.isArray(protectedTerms) || protectedTerms.length > 100 || protectedTerms.some(term => term !== undefined && (typeof term !== 'string' || term.length > 200))) {
    self.postMessage({ id, type: 'error', message: 'Choisissez un texte français ou anglais valide.' }); return;
  }
  try {
    if (!translator || language !== source) {
      if (translator) { await translator.dispose(); translator = null; }
      self.postMessage({ id, type: 'progress', message: 'Préparation du moteur de traduction…' });
      const files = new Map();
      translator = await pipeline('translation', models[source].model, {
        revision: models[source].revision, device: 'wasm', dtype: 'q8',
        progress_callback(progress) {
          if (progress.status === 'progress') {
            files.set(progress.file, progress.loaded || 0);
            const mb = Math.round([...files.values()].reduce((sum, value) => sum + value, 0) / 1048576);
            self.postMessage({ id, type: 'progress', message: `Téléchargement du moteur · ${mb} Mo reçus` });
          }
        },
      });
      language = source;
    }
    const result = [];
    for (const [index, text] of texts.entries()) {
      self.postMessage({ id, type: 'progress', message: `Traduction dans votre navigateur · ${index + 1}/${texts.length}` });
      result.push(await translateProtectedText(text, async (unprotected) => {
        const translated = [];
        for (const chunk of translationChunks(unprotected, source)) {
          if (!chunk.translate) { translated.push(chunk.text); continue; }
          const output = await translator(chunk.text, { max_new_tokens: 256, num_beams: 2 });
          const value = output[0]?.translation_text;
          if (typeof value !== 'string' || !value.trim()) throw new Error('Empty translation');
          translated.push(value.trim());
        }
        return joinTranslationChunks(translated);
      }, protectedTerms));
    }
    self.postMessage({ id, type: 'result', texts: result });
  } catch (failure) {
    translator = null; language = null;
    self.postMessage({ id, type: 'error', message: failure.code === 'PROTECTED_TERM_CHANGED' ? 'Un nom protégé a été modifié. La traduction n’a pas été appliquée ; relancez la proposition.' : 'Le moteur de traduction n’a pas pu terminer. Vérifiez votre connexion pour le premier téléchargement, puis réessayez.' });
  }
};
