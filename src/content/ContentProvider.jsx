import { createContext, useContext, useEffect, useState } from 'react';
import { createSeedDocument } from './seed.js';

const ContentContext = createContext(null);
const seed = createSeedDocument();
const preview = new URLSearchParams(window.location.search).get('preview') === 'draft';
const serverContent = import.meta.env.PROD || import.meta.env.VITE_GALLERY_CONTENT === 'server';
function initialPublication() {
  if (preview) return null;
  try {
    const embedded = JSON.parse(document.getElementById('gallery-published')?.textContent || 'null');
    return embedded?.document?.artworks?.length ? embedded : null;
  } catch { return null; }
}
const embeddedPublication = initialPublication();
export function ContentProvider({ children }) {
  const [content, setContent] = useState(embeddedPublication || (serverContent || preview ? null : { document: seed, version: 0 }));
  const [error, setError] = useState('');
  useEffect(() => {
    if (!preview && (!serverContent || embeddedPublication)) return;
    let alive = true;
    let robots;
    if (preview) {
      robots = document.createElement('meta'); robots.name = 'robots'; robots.content = 'noindex, nofollow'; document.head.appendChild(robots);
    }
    const load = async () => {
      const client = await import('./client.js');
      if (preview) {
        if (!await client.refreshSession()) throw new Error('Connectez-vous à l’espace propriétaire pour afficher le brouillon.');
        const saved = await client.getDraft();
        if (alive) setContent({ ...saved, preview: true });
      } else {
        const published = await client.getPublished();
        if (!published?.document?.artworks?.length) throw new Error('Le contenu publié est indisponible.');
        if (alive) setContent(published);
      }
    };
    load().catch((failure) => { if (alive) setError(preview ? failure.message : 'La galerie est momentanément indisponible. Veuillez réessayer.'); });
    return () => { alive = false; robots?.remove(); };
  }, []);
  if (error) return <main className="content-status" role="alert"><p>{error}</p>{preview && <a href="/admin" target="_top">Ouvrir l’espace propriétaire</a>}<button onClick={() => window.location.reload()}>Réessayer</button></main>;
  if (!content) return <main className="content-status" role="status">{preview ? 'Ouverture du brouillon privé…' : 'Ouverture de Cut Off Gallery…'}</main>;
  return <ContentContext.Provider value={content}>{children}</ContentContext.Provider>;
}
export function useContent() { return useContext(ContentContext); }
