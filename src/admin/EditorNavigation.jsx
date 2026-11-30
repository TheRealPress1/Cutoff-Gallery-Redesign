import { useEffect } from 'react';
import { ChevronRight, ExternalLink, Eye, History, Images, LayoutTemplate, LogOut, Home, Search, FileText, Settings2 } from 'lucide-react';
import GalleryLogo from '../components/GalleryLogo.jsx';
import { photographers as legacyPhotographers } from '../data/photographers.js';
import { pageLabels, seoEntities, seoKeyForRoute } from './editor-content.js';
import './page-navigation.css';

export const editorPages = [
  { route: '/', name: 'Accueil' }, { route: '/collection', name: 'Collection' },
  { route: '/gallery', name: 'Galerie' }, { route: '/about', name: 'About' },
];
export function editorPage(route, document) {
  const normalized = route.replace(/^\/photographers\//, '/photographes/');
  if (document?.schemaVersion >= 2) {
    const entry = seoEntities(document).find(entity => entity.path === normalized);
    if (entry) return { route: entry.path, name: entry.name };
  }
  const profile = legacyPhotographers[normalized.replace('/photographes/', '')];
  return editorPages.find(page => page.route === route) || (profile ? { route, name: profile.name } : { route, name: 'Aperçu du site' });
}

export default function EditorNavigation({ document, selectedSeo, onSeo, tab, pagesOpen, pageRoute, busy, local, onTogglePages, onPage, onTab, onLogout }) {
  useEffect(() => {
    if (!pagesOpen) return;
    const close = event => {
      if (event.key === 'Escape' && !event.defaultPrevented) { onTogglePages(); window.document.getElementById('admin-tab-layout')?.focus(); }
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [pagesOpen, onTogglePages]);
  const hasSeo = document?.schemaVersion >= 2;
  const pages = hasSeo ? Object.entries(document.pages).map(([id, page]) => ({ route: page.path, name: pageLabels[id] || page.translations.fr.heading, key: `page:${id}` })) : editorPages;
  const profiles = Object.values(document?.photographers || legacyPhotographers);
  const pageRow = (page, profile = false) => <div className="admin-page-row" key={page.route}>
    <button type="button" aria-label={`Ouvrir la page ${page.name}`} aria-current={['layout', 'preview'].includes(tab) && pageRoute === page.route ? 'page' : undefined} disabled={busy} onClick={() => onPage(page.route)}><span>{page.name}</span>{page.route === '/' && <Home size={12} />}</button>
    {hasSeo && <button className="admin-page-seo" type="button" title={`SEO · ${page.name}`} aria-label={`Réglages SEO de ${page.name}`} aria-pressed={tab === 'seo' && selectedSeo === page.key} disabled={busy} onClick={() => onSeo(page.key)}><Settings2 size={13} /></button>}
  </div>;
  return <nav id="admin-site-navigation" className={`admin-editor-rail${pagesOpen ? ' has-pages-open' : ''}`} role="tablist" aria-label="Outils de la galerie" aria-orientation="vertical">
    <div className="admin-rail-heading" role="presentation"><a className="admin-sidebar-brand" href="/" target="_blank" rel="noreferrer" aria-label="Ouvrir le site public"><GalleryLogo /></a><strong>Site internet</strong></div>
    <span className="admin-rail-group-label" role="presentation">Contenu</span>
    <button id="admin-tab-layout" type="button" role="tab" aria-label="Pages" aria-selected={tab === 'layout' || (tab === 'preview' && pagesOpen)} aria-expanded={pagesOpen} aria-controls="admin-pages-list" disabled={busy} onClick={onTogglePages}><LayoutTemplate size={19} strokeWidth={1.5} /><span>Pages</span><ChevronRight className="admin-rail-chevron" size={15} /></button>
    <div id="admin-pages-list" className="admin-pages-list" hidden={!pagesOpen} role="group" aria-label="Pages du site"><span className="admin-pages-mobile-title">Pages du site</span>{pages.map(page => pageRow(page))}<details className="admin-photographer-pages"><summary>Photographes</summary>{profiles.map(profile => pageRow({ route: `/photographes/${profile.id}`, name: profile.name, key: `photographer:${profile.id}` }, true))}</details></div>
    {[
      ['artworks', 'Œuvres', Images], ...(hasSeo ? [['texts', 'Textes', FileText], ['seo', 'Référencement', Search]] : []),
      ['preview', 'Aperçu', Eye], ['versions', 'Historique', History],
    ].map(([id, label, Icon]) => <button key={id} id={`admin-tab-${id}`} type="button" role="tab" aria-label={label} aria-selected={tab === id && !(id === 'preview' && pagesOpen)} aria-controls="admin-tab-panel" disabled={busy} onClick={() => onTab(id)}><Icon size={19} strokeWidth={1.5} /><span>{label}</span><ChevronRight className="admin-rail-chevron" size={15} strokeWidth={1.5} /></button>)}
    <a className="admin-rail-public" href="/" target="_blank" rel="noreferrer" aria-label={local ? 'Voir le site local' : 'Voir le site public'}><ExternalLink size={19} /><span>{local ? 'Voir le site local' : 'Voir le site'}</span></a>
    {!local && <button className="admin-rail-logout" type="button" title="Déconnexion" aria-label="Déconnexion" disabled={busy} onClick={onLogout}><LogOut size={19} /><span>Déconnexion</span></button>}
  </nav>;
}

export function PageEditingNote({ document, route, onArtworks, onSeo, onText }) {
  if (route === '/') return null;
  const shared = route === '/collection' || route === '/gallery' || route.startsWith('/collection/');
  const entityKey = document?.schemaVersion >= 2 ? seoKeyForRoute(document, route) : null;
  const editorial = entityKey && !shared && !['page:home', 'page:collection', 'page:gallery'].includes(entityKey);
  return <div className="admin-page-editing-note"><span><strong>{editorPage(route, document).name}</strong>{shared ? 'Les photographies et leurs informations se modifient dans Œuvres.' : editorial ? 'Le texte se modifie dans Textes. Cette page conserve sa mise en page.' : 'Cette page conserve sa mise en page.'}</span>{shared && <button className="admin-button small" type="button" onClick={onArtworks}><Images size={14} />Modifier les œuvres</button>}{editorial && <button className="admin-button small" type="button" onClick={() => onText(entityKey)}><FileText size={14} />Modifier le texte</button>}{entityKey && <button className="admin-button small" type="button" onClick={onSeo}><Search size={14} />SEO</button>}</div>;
}
