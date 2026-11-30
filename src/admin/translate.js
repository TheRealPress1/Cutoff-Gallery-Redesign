let worker;
let active;
let sequence = 0;

export function translateTexts(source, texts, onProgress, protectedTerms = []) {
  if (active) return Promise.reject(new Error('Une traduction est déjà en cours.'));
  worker ||= new Worker(new URL('./translation.worker.js', import.meta.url), { type: 'module' });
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      cancelTranslation(new Error('La traduction prend trop de temps. Vérifiez votre connexion, puis réessayez.'));
    }, 180000);
    active = { reject, timeout };
    const finish = () => { clearTimeout(timeout); active = null; };
    worker.onmessage = ({ data }) => {
      if (data.id !== id) return;
      if (data.type === 'progress') onProgress?.(data.message);
      if (data.type === 'result') { finish(); resolve(data.texts); }
      if (data.type === 'error') { finish(); reject(new Error(data.message)); }
    };
    worker.onerror = () => {
      finish(); worker.terminate(); worker = null;
      reject(new Error('Ce navigateur ne peut pas démarrer la traduction. Essayez une version récente de Chrome, Safari ou Firefox.'));
    };
    worker.postMessage({ id, source, texts, protectedTerms });
  });
}

export function cancelTranslation(reason = new DOMException('Traduction annulée.', 'AbortError')) {
  worker?.terminate(); worker = null;
  if (active) { clearTimeout(active.timeout); active.reject(reason); active = null; }
}
