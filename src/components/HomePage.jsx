import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import Instagram from "./InstagramIcon.jsx";
import { useLanguage } from "../i18n.jsx";
import { localizeArtwork } from "../data/translations.js";
import { artworkImageStyle } from '../content/artwork-presentation.js';
import "./home-page.css";
import { artworkPath, internalHref, interceptNavigation } from "../seo/navigation.js";
import "../content/content.css";

function HomeImage({ editing, src, ...props }) {
  const [resolved, setResolved] = useState(src.startsWith('/api/gallery/assets/') && editing ? undefined : src);
  useEffect(() => {
    let active = true;
    if (editing && src.startsWith('/api/gallery/assets/')) {
      import('../content/client.js').then((client) => client.resolveAssetUrl(src)).then((url) => { if (active) setResolved(url); }).catch(() => { if (active) setResolved(undefined); });
    } else setResolved(src);
    return () => { active = false; };
  }, [src, editing]);
  return <img {...props} src={resolved} />;
}

function HomeHero({ artworks, artworkIds, onOpenArtwork, reducedMotion, editing }) {
  const { language, t } = useLanguage();
  const slideOrder = artworkIds.map((id) => id === 'justice-home' ? null : artworks.findIndex((work) => work.id === id)).filter((index) => index === null || index >= 0);
  const [slide, setSlide] = useState(0);
  const [previousSlide, setPreviousSlide] = useState(null);
  const [direction, setDirection] = useState(1);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const changing = useRef(false);
  const transitionTimer = useRef(null);
  const slides = slideOrder.map((artworkIndex) => artworkIndex === null
    ? { image: "/home/justice.jpg", title: "Justice, Paris Paris, 2006 — Marco Dos Santos", artworkIndex }
    : { ...artworks[artworkIndex], artworkIndex });
  const moveSlide = useCallback((step) => {
    if (changing.current) return;
    setDirection(step);
    setPreviousSlide(reducedMotion ? null : slide);
    setSlide((slide + step + slideOrder.length) % slideOrder.length);
    if (!reducedMotion) {
      changing.current = true;
      transitionTimer.current = setTimeout(() => {
        changing.current = false;
        setPreviousSlide(null);
      }, 650);
    }
  }, [slide, reducedMotion, slideOrder.length]);

  useEffect(() => () => clearTimeout(transitionTimer.current), []);
  useEffect(() => {
    if (paused || hovered || focusWithin || reducedMotion) return;
    const timer = setInterval(() => {
      if (!document.hidden) moveSlide(1);
    }, 5500);
    return () => clearInterval(timer);
  }, [slide, paused, hovered, focusWithin, reducedMotion, moveSlide]);

  const touchStart = useRef(null);
  const suppressClickUntil = useRef(0);



  useEffect(() => { setSlide(0); setPreviousSlide(null); changing.current = false; clearTimeout(transitionTimer.current); }, [artworkIds.join(',')]);
  return (
      <section
        className={`home-hero${direction < 0 ? " is-reversing" : ""}`}
        aria-roledescription={t("diaporama", "carousel")}
        aria-label={t("Photographies à la une", "Featured photographs")}
        tabIndex={0}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocusCapture={() => setFocusWithin(true)}
        onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocusWithin(false); }}
        onTouchStart={(event) => {
          suppressClickUntil.current = 0;
          touchStart.current = event.touches.length === 1
            ? { x: event.touches[0].clientX, y: event.touches[0].clientY }
            : null;
        }}
        onTouchMove={(event) => {
          if (event.touches.length !== 1) touchStart.current = null;
        }}
        onTouchCancel={() => { touchStart.current = null; }}
        onTouchEnd={(event) => {
          if (!touchStart.current || !event.changedTouches[0]) return;
          const dx = event.changedTouches[0].clientX - touchStart.current.x;
          const dy = event.changedTouches[0].clientY - touchStart.current.y;
          touchStart.current = null;
          if (Math.abs(dx) > 10 || Math.abs(dy) > 10) suppressClickUntil.current = Date.now() + 700;
          if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) moveSlide(dx < 0 ? 1 : -1);
        }}
        onClickCapture={(event) => {
          if (event.detail && Date.now() < suppressClickUntil.current) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
            event.preventDefault();
            event.currentTarget.focus({ preventScroll: true });
            moveSlide(event.key === "ArrowRight" ? 1 : -1);
          }
        }}
      >
        {slides.map((photo, index) => {
          const active = index === slide;
          const previous = index === previousSlide;
          return (
            <div
              key={photo.image}
              className={`home-slide${active ? " is-active" : ""}${previous ? " is-previous" : ""}${previousSlide !== null ? " is-moving" : ""}`}
              aria-hidden={!active}
              role="group"
              aria-roledescription={t("diapositive", "slide")}
              aria-label={`${index + 1} / ${slides.length}`}
            >
              {photo.artworkIndex !== null ? (
                <a
                  href={internalHref(artworkPath(photo))}
                  tabIndex={active ? 0 : -1}
                  aria-label={t(`Découvrir ${photo.artist}`, `Discover ${photo.artist}`)}
                  onClick={event => interceptNavigation(event, () => { if (!changing.current) onOpenArtwork(photo.artworkIndex); })}
                >
                  <HomeImage editing={editing} src={photo.image} alt={photo.seo?.[language]?.imageAlt || photo.title} fetchPriority={index === 0 ? "high" : "low"} decoding="async" draggable="false" style={{ ...artworkImageStyle(photo), objectPosition: `${photo.crop?.x ?? 50}% ${photo.crop?.y ?? 50}%` }} />
                </a>
              ) : <HomeImage editing={editing} src={photo.image} alt={photo.seo?.[language]?.imageAlt || photo.title} decoding="async" fetchPriority="low" draggable="false" style={{ ...artworkImageStyle(photo), objectPosition: `${photo.crop?.x ?? 50}% ${photo.crop?.y ?? 50}%` }} />}
            </div>
          );
        })}
        <button className="home-slide-arrow home-slide-previous" type="button" onClick={() => moveSlide(-1)} aria-label={t("Photographie précédente", "Previous photograph")}><ChevronLeft size={24} strokeWidth={1.25} /></button>
        <button className="home-slide-arrow home-slide-next" type="button" onClick={() => moveSlide(1)} aria-label={t("Photographie suivante", "Next photograph")}><ChevronRight size={24} strokeWidth={1.25} /></button>
        {!reducedMotion && <button className="home-slide-pause" type="button" onClick={() => setPaused((value) => !value)} aria-label={paused ? t("Reprendre le diaporama", "Play slideshow") : t("Mettre le diaporama en pause", "Pause slideshow")}>{paused ? <Play size={14} /> : <Pause size={14} />}</button>}
      </section>
  );
}

export function HomeSection({ type, sectionProps, document, editing = false, onOpenArtwork = () => {}, onAbout = () => {}, reducedMotion = false }) {
  const { language, t } = useLanguage();
  const artworks = useMemo(() => document.artworks.map((work) => localizeArtwork(work, language)), [document.artworks, language]);
  if (type === 'Hero') return <HomeHero artworks={artworks} artworkIds={sectionProps.artworkIds || []} onOpenArtwork={editing ? () => {} : onOpenArtwork} reducedMotion={editing || reducedMotion} editing={editing} />;
  if (type === 'Marquee') {
    const marquee = t('PHOTOGRAPHIES D’ART ｜ ÉLECTRO & HIP-HOP', 'FINE ART PHOTOGRAPHY ｜ ELECTRONIC MUSIC & HIP-HOP');
    const edition = t('ÉDITIONS LIMITÉES', 'LIMITED EDITIONS');
    return <div className="home-marquee" aria-label={`${marquee} — ${edition}`}>
      <div className="home-marquee-track" aria-hidden="true" style={editing ? { animationPlayState: 'paused' } : undefined}>
        {[0, 1].map((copy) => <div className="home-marquee-group" key={copy}>{[0, 1, 2].map((item) => <span className="home-marquee-phrase" key={item}>{marquee}<span>｜</span>{edition}<span>｜</span></span>)}</div>)}
      </div>
    </div>;
  }
  if (type === 'Collection') return <section className="home-collection" data-columns={sectionProps.columns || 2} aria-label={t('La collection', 'The collection')}>
    {(sectionProps.artworkIds || []).map((id) => {
      const index = artworks.findIndex((work) => work.id === id);
      const photo = artworks[index];
      if (!photo) return null;
      return <a href={internalHref(artworkPath(photo))} className="home-collection-item" onClick={event => { if (editing) event.preventDefault(); else interceptNavigation(event, () => onOpenArtwork(index)); }} key={id}>
        <span className="home-collection-image"><HomeImage editing={editing} src={photo.image} alt={photo.seo?.[language]?.imageAlt || photo.title} width={photo.width} height={photo.height} loading="lazy" decoding="async" style={{ ...artworkImageStyle(photo), objectPosition: `${photo.crop?.x ?? 50}% ${photo.crop?.y ?? 50}%` }} /></span>
        <span className="home-collection-caption">{photo.id === 'mehdi-and-friends' ? photo.artist : photo.title}, {photo.year}</span>
      </a>;
    })}
  </section>;
  if (type === 'Introduction') return <section className="home-introduction" aria-label={t('À propos de Cut Off Gallery', 'About Cut Off Gallery')}>
    <p>{sectionProps[language]}</p><button type="button" onClick={() => !editing && onAbout()}>{t('en savoir plus…', 'find out more…')}</button>
  </section>;
  return null;
}

export default function HomePage({ document, onOpenArtwork, onAbout, onInquire, onGallery, reducedMotion }) {
  const { language, t } = useLanguage();
  return <div className="home-page">
    <h1 className="home-sr-only">{document.pages?.home?.translations?.[language]?.heading || t('Photographies d’art — Électro & Hip-Hop — Éditions limitées', 'Fine art photography — Electronic music & Hip-Hop — Limited editions')}</h1>
    {document.home.content.map((section) => <HomeSection key={section.props.id} type={section.type} sectionProps={section.props} document={document} onOpenArtwork={onOpenArtwork} onAbout={onAbout} reducedMotion={reducedMotion} />)}
      <footer className="home-footer">
        <div className="home-footer-main">
          <div className="home-footer-identity">
            <p>Cut Off Gallery</p>
            <div className="home-footer-links">
              <a href={internalHref('/contact')} onClick={event => interceptNavigation(event, onInquire)}>Contact</a>
              <a href={internalHref('/gallery')} onClick={event => interceptNavigation(event, onGallery)}>{t("Visiter la galerie", "Visit the gallery")}<ArrowUpRight size={15} strokeWidth={1.25} /></a><a href={internalHref('/photographes')}>{t('Les photographes', 'Photographers')}</a>
              <a href="https://www.instagram.com/cutoff.gallery.art" target="_blank" rel="noreferrer" aria-label="Cut Off Gallery — Instagram"><Instagram size={23} strokeWidth={1.4} /></a>
            </div>
          </div>
          <div className="home-newsletter">
            <h2>{t("Newsletter — nos futures photos en avant-première", "Newsletter — a first look at our upcoming photographs")}</h2>
            <a href="https://cutoffgallery.art/#block-yui_3_17_2_1_1749551713236_1546" target="_blank" rel="noreferrer">{t("S’inscrire à la newsletter", "Subscribe to the newsletter")}<ArrowUpRight size={19} strokeWidth={1.25} /></a>
          </div>
        </div>
        <div className="home-footer-legal">
          <a href={internalHref('/conditions-generales')}>{t("Conditions Générales", "Terms & Conditions")}</a>
          <a href={internalHref('/mentions-legales')}>{t("Mentions Légales", "Legal Notice")}</a>
        </div>
      </footer>
  </div>;
}
