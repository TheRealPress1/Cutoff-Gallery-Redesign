import { useEffect } from 'react';
import { pageMetadata } from '../../shared/seo.mjs';

export default function SeoHead({ document: content, path, language, preview }) {
  useEffect(() => {
    const metadata = pageMetadata(content, path, language);
    document.title = metadata.title;
    document.documentElement.lang = language;
    const setMeta = (name, value, property = false) => {
      const attribute = property ? 'property' : 'name';
      let element = document.head.querySelector(`meta[${attribute}="${name}"]`);
      if (!element) { element = document.createElement('meta'); element.setAttribute(attribute, name); document.head.append(element); }
      element.content = value || '';
    };
    setMeta('description', metadata.description);
    setMeta('og:title', metadata.title, true);
    setMeta('og:description', metadata.description, true);
    setMeta('og:url', metadata.canonical, true);
    setMeta('og:image', metadata.image || '', true);
    setMeta('og:image:alt', metadata.imageAlt || '', true);
    setMeta('og:locale', language === 'en' ? 'en_US' : 'fr_FR', true);
    setMeta('twitter:card', 'summary_large_image');
    setMeta('twitter:title', metadata.title);
    setMeta('twitter:description', metadata.description);
    setMeta('twitter:image', metadata.image || '');
    document.head.querySelectorAll('link[rel="canonical"],link[hreflang],script[data-gallery-schema]').forEach(element => element.remove());
    const canonical = document.createElement('link'); canonical.rel = 'canonical'; canonical.href = metadata.canonical; document.head.append(canonical);
    for (const alternate of metadata.alternates || []) {
      const link = document.createElement('link'); link.rel = 'alternate'; link.hreflang = alternate.language; link.href = alternate.url; document.head.append(link);
    }
    const schema = document.createElement('script'); schema.type = 'application/ld+json'; schema.dataset.gallerySchema = 'true'; schema.textContent = JSON.stringify(metadata.jsonLd); document.head.append(schema);
    const previewHost = !['cutoffgallery.art', 'en.cutoffgallery.art'].includes(window.location.hostname);
    setMeta('robots', preview || previewHost || metadata.noindex ? 'noindex, nofollow' : 'index, follow');
  }, [content, path, language, preview]);
  return null;
}
