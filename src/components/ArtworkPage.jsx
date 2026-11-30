import { Maximize2, ArrowUpRight } from 'lucide-react';
import { useLanguage } from '../i18n.jsx';
import { artworkImageStyle, artworkTextStyle } from '../content/artwork-presentation.js';
import { internalHref, interceptNavigation } from '../seo/navigation.js';
import PhotographerCredit from './PhotographerCredit.jsx';
import './editorial-pages.css';

export function Paragraphs({ text, className = '' }) {
  return <div className={`editorial-paragraphs ${className}`}>{String(text || '').split(/\n\s*\n/).filter(part => part.trim()).map((part, index) => <p key={index}>{part}</p>)}</div>;
}

export default function ArtworkPage({ artwork, photographer, interview, onExplore, onInquire, onPhotographer, onGallery, onCollection }) {
  const { language, t } = useLanguage();
  const author = photographer?.translations?.[language] || photographer;
  const testimony = interview?.translations?.[language];
  const alt = artwork.seo?.[language]?.imageAlt || artwork.title;
  return <article className="artwork-page" style={artworkTextStyle(artwork)}>
    <nav className="editorial-breadcrumb" aria-label={t('Fil d’Ariane', 'Breadcrumb')}><a href={internalHref('/collection')} onClick={event => interceptNavigation(event, onCollection)}>{t('La collection', 'The collection')}</a><span aria-hidden="true">/</span><span>{artwork.artist}</span></nav>
    <div className="artwork-page-hero">
      <figure className="artwork-page-figure"><button className="artwork-page-image" onClick={onExplore} aria-label={t('Examiner la photographie', 'Inspect the photograph')}>
        <img src={artwork.image} alt={alt} width={artwork.width} height={artwork.height} fetchPriority="high" decoding="async" style={artworkImageStyle(artwork)} />
        <span className="artwork-page-magnifier"><Maximize2 size={19} /></span>
      </button><figcaption>© {artwork.photographer} · {artwork.year}</figcaption></figure>
      <div className="artwork-page-copy">
        <p className="editorial-eyebrow">{t('Photographie d’art', 'Fine art photography')}</p>
        <h1>{artwork.title}</h1>
        <p className="artwork-page-place">{artwork.location} · {artwork.year}</p>
        <p className="artwork-page-edition"><strong>{t(`Édition originale, limitée à ${artwork.editionSize} exemplaires`, `Original edition, limited to ${artwork.editionSize} prints`)}</strong>{artwork.artistProofs > 0 && <span>{t(` + ${artwork.artistProofs} épreuves d’artiste.`, ` + ${artwork.artistProofs} artist’s proofs.`)}</span>}</p>
        <Paragraphs text={artwork.description} />
        <dl className="artwork-page-specs"><div><dt>{t('Spécificités', 'Print specifications')}</dt><dd style={{ whiteSpace: 'pre-line' }}>{artwork.specifications || artwork.medium}</dd></div><div><dt>{t('Formats', 'Print sizes')}</dt><dd>{artwork.formats.join(' · ')}</dd></div><div><dt>{t('Disponibilité', 'Availability')}</dt><dd>{artwork.availability || t('Sur demande', 'On inquiry')}</dd></div><div><dt>{t('Prix', 'Price')}</dt><dd>{t('Contacter la galerie', 'Contact the gallery')}</dd></div></dl>
        <button className="editorial-primary" onClick={() => onInquire(artwork)}>{t('Se renseigner sur cette œuvre', 'Inquire about this work')}<ArrowUpRight size={17} /></button>
        {onGallery && <button className="editorial-secondary" onClick={onGallery}>{t('Voir dans le musée', 'View in the museum')}</button>}
      </div>
    </div>
    {photographer && <section className="artwork-author" aria-labelledby="artwork-author-title"><div><p className="editorial-eyebrow">{t('L’auteur', 'The photographer')}</p><h2 id="artwork-author-title">{photographer.name} — {photographer.id === 'david-dahan' ? t('Photographe et tireur', 'Photographer and photographic printer') : t('Photographe', 'Photographer')}</h2><PhotographerCredit name={photographer.name} onOpen={onPhotographer} /></div><div>{author?.intro && <p>{author.intro}</p>}{(author?.bio || []).map((part, index) => <p key={index}>{part}</p>)}</div></section>}
    {testimony?.body && <section className="artwork-interview" aria-labelledby="artwork-interview-title"><p className="editorial-eyebrow">{t('Entretien', 'Interview')}</p><h2 id="artwork-interview-title">{testimony.title || t(`${artwork.photographer} raconte sa photo…`, `${artwork.photographer} tells the story…`)}</h2>{interview.audioUrl && <a href={interview.audioUrl} target="_blank" rel="noreferrer">{t('Écouter l’entretien sur SoundCloud', 'Listen to the interview on SoundCloud')}</a>}<details><summary><span>{testimony.quote || t('Lire l’entretien', 'Read the interview')}</span><span aria-hidden="true" className="interview-plus">+</span></summary><Paragraphs text={testimony.body} /></details></section>}
  </article>;
}
