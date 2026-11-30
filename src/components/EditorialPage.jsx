import { useLanguage } from '../i18n.jsx';
import { Paragraphs } from './ArtworkPage.jsx';
import { internalHref, interceptNavigation } from '../seo/navigation.js';
import './editorial-pages.css';

export default function EditorialPage({ page, onInquire, onCollection }) {
  const { language, t } = useLanguage();
  const copy = page?.translations?.[language];
  return <article className="editorial-page"><p className="editorial-eyebrow">Cut Off Gallery</p><h1>{copy?.heading || t('Contact', 'Contact')}</h1><Paragraphs text={copy?.body} />{page?.path === '/contact' && <div className="editorial-page-actions"><button className="editorial-primary" onClick={() => onInquire(null)}>{t('Écrire à la galerie', 'Write to the gallery')}</button><a href={internalHref('/collection')} onClick={event => interceptNavigation(event, onCollection)}>{t('Découvrir les œuvres', 'Explore the artworks')}</a></div>}</article>;
}

export function PhotographerIndex({ photographers, onOpen }) {
  const { language, t } = useLanguage();
  return <section className="editorial-page photographer-index"><p className="editorial-eyebrow">Cut Off Gallery</p><h1>{t('Les photographes', 'The photographers')}</h1><div className="photographer-index-grid">{Object.values(photographers).map(profile => <a key={profile.id} href={internalHref(`/photographes/${profile.id}`)} onClick={event => interceptNavigation(event, () => onOpen(profile))}>{profile.portrait ? <img src={profile.portrait} alt={profile.translations?.[language]?.portraitAlt || profile.portraitAlt || profile.name} loading="lazy" /> : <span className="photographer-index-initials">{profile.name.split(' ').map(word => word[0]).join('')}</span>}<h2>{profile.name}</h2><p>{profile.translations?.[language]?.headline || profile.headline}</p></a>)}</div></section>;
}

export function NotFoundPage({ onHome }) {
  const { t } = useLanguage();
  return <section className="editorial-page"><p className="editorial-eyebrow">404</p><h1>{t('Cette page est introuvable.', 'This page could not be found.')}</h1><a href={internalHref('/')} onClick={event => interceptNavigation(event, onHome)}>{t('Retour à l’accueil', 'Return home')}</a></section>;
}
