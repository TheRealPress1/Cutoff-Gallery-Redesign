import { useEffect, useRef } from "react";
import { ArrowDown, ArrowRight, ArrowUpRight } from "lucide-react";
import { useLanguage } from "../i18n.jsx";
import { useContent } from "../content/ContentProvider.jsx";
import { artworkImageStyle } from '../content/artwork-presentation.js';
import { localizeArtwork } from "../data/translations.js";
import "./about-page.css";

export default function AboutPage({ onInquire, onCollection, onGallery }) {
  const { language, t } = useLanguage();
  const heading = useRef(null);
  const { document: content } = useContent();
  const copy = content.pages?.about?.translations?.[language];
  const paragraphs = copy?.body?.split(/\n\s*\n/).filter(Boolean) || [];
  const photograph = localizeArtwork(content.artworks.find((work) => work.id === "daft-punk"), language);

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);

  return (
    <article className="about-page" aria-labelledby="about-title">
      <section className="about-hero">
        <div className="about-hero-copy">
          <p className="about-eyebrow"><span aria-hidden="true" />About — Cut Off Gallery</p>
          <h1 id="about-title" ref={heading} tabIndex={-1}>
            {copy?.heading || t('Un autre regard sur la musique.', 'A different view of music.')}
          </h1>
          <p className="about-introduction">
            {paragraphs[0] || t('CutOff Gallery est une galerie de photographies d’art des cultures électroniques et hip-hop.', 'CutOff Gallery is a fine art photography gallery dedicated to electronic music and hip-hop culture.')}
          </p>
          <button className="about-story-link" onClick={() => {
            const section = document.getElementById("about-approach");
            section?.focus({ preventScroll: true });
            section?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" });
          }}>
            <span className="about-arrow-circle"><ArrowDown size={17} strokeWidth={1.4} aria-hidden="true" /></span>
            {t("Notre regard", "Our perspective")}
          </button>
        </div>
        <figure className="about-hero-photograph">
          <img src={photograph.image} alt={photograph.title} width={photograph.width} height={photograph.height} fetchPriority="high" decoding="async" style={artworkImageStyle(photograph)} />
          <figcaption>
            <span><strong>{photograph.artist}, {photograph.year}</strong><span>{photograph.location}</span></span>
            <span className="about-photo-credit">{photograph.photographer}</span>
          </figcaption>
        </figure>
      </section>

      <section className="about-approach about-section" id="about-approach" tabIndex={-1} aria-labelledby="about-approach-title">
        <div className="about-section-label"><span>01</span>{t("La démarche", "The approach")}</div>
        <div className="about-approach-content">
          <h2 id="about-approach-title">{t("Entre studio de création", "Part creative studio,")}<br />{t("et galerie photo.", "part photography gallery.")}</h2>
          {paragraphs.length > 0 ? paragraphs.slice(1).map((paragraph, index) => <p key={index} className={index === 0 ? 'about-lead' : 'about-imported-paragraph'}>{paragraph}</p>) : <p className="about-lead">{t('CutOff Gallery explore les archives photographiques de la French Touch, de la musique électronique et du hip-hop.', 'CutOff Gallery explores photographic archives of the French Touch, electronic music and hip-hop.')}</p>}
        </div>
      </section>

      <section className="about-editions about-section" aria-labelledby="about-editions-title">
        <div className="about-section-label"><span>02</span>{t("Les éditions", "The editions")}</div>
        <div className="about-edition-content">
          <div className="about-edition-number is-text" aria-hidden="true">{t('Éditions', 'Limited')}<span>{t('limitées', 'editions')}</span></div>
          <div className="about-edition-copy">
            <h2 id="about-editions-title">{t("Un instant.\nUne édition limitée.", "One moment.\nA limited edition.")}</h2>
            <p>{t(
              "Chaque œuvre possède sa propre édition, ses formats et sa technique de tirage. Les informations précises figurent sur sa page, aux côtés du photographe et de son histoire.",
              "Each artwork has its own edition, formats and printing process. Its page presents those details alongside the photographer and the story behind the image.",
            )}</p>
            <button className="about-text-link" onClick={onCollection}>{t("Découvrir la collection", "Explore the collection")}<ArrowUpRight size={20} strokeWidth={1.4} aria-hidden="true" /></button>
          </div>
        </div>
      </section>

      <footer className="about-footer">
        <div className="about-contact">
          <div><p className="about-eyebrow">{t("Une œuvre, une question, une envie", "A photograph, a question, an idea")}</p><h2>{t("Parlons photographie.", "Let’s talk photography.")}</h2></div>
          <button className="about-contact-button" onClick={() => onInquire(null)}>{t("Nous contacter", "Contact us")}<ArrowUpRight size={23} strokeWidth={1.4} aria-hidden="true" /></button>
        </div>
        <div className="about-colophon"><span>Cut Off Gallery</span><button onClick={onGallery}>{t("Entrer dans la galerie", "Enter the gallery")}<ArrowRight size={16} strokeWidth={1.4} aria-hidden="true" /></button></div>
      </footer>
    </article>
  );
}
