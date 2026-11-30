import { seoEntities, textEntities } from './editor-content.js';

// Catch common editing mistakes before the server validates the complete snapshot.
export function prepareEditorDraft(document) {
  const result = { ...document, artworks: document.artworks.map((work) => ({ ...work, translations: Object.fromEntries(Object.entries(work.translations).map(([language, copy]) => [language, { ...copy, formats: copy.formats.filter((line) => line.trim()) }])) })) };
  if (document.photographers) result.photographers = Object.fromEntries(Object.entries(document.photographers).map(([id, profile]) => [id, { ...profile, translations: Object.fromEntries(Object.entries(profile.translations).map(([language, copy]) => [language, { ...copy, bio: copy.bio.filter(paragraph => paragraph.trim()) }])) }]));
  return result;
}

export function draftIssue(document) {
  const fields = [["artist", "Artiste", 150], ["title", "Titre", 200], ["location", "Lieu", 200], ["description", "Description", 6000], ["medium", "Technique", 500], ["availability", "Disponibilité", 200]];
  for (const work of document.artworks) {
    if (document.schemaVersion >= 2 && (!Number.isInteger(work.editionSize) || work.editionSize < 1 || work.editionSize > 1000)) return { artworkId: work.id, field: 'Nombre d’exemplaires', message: `${work.translations.fr.artist} : indiquez un nombre entier d’exemplaires entre 1 et 1 000.` };
    if (document.schemaVersion >= 2 && (!Number.isInteger(work.artistProofs) || work.artistProofs < 0 || work.artistProofs > 100)) return { artworkId: work.id, field: 'Épreuves d’artiste', message: `${work.translations.fr.artist} : indiquez un nombre entier d’épreuves d’artiste entre 0 et 100.` };
    for (const [language, label] of [["fr", "Français"], ["en", "English"]]) {
      const copy = work.translations[language];
      for (const [key, field, max] of fields) {
        if (!copy[key]?.trim() || copy[key].length > max) return { artworkId: work.id, field: `${field} — ${label}`, message: `${work.translations.fr.artist || "Cette œuvre"} : le champ « ${field} — ${label} » est obligatoire et doit contenir au maximum ${max} caractères.` };
      }
      if (copy.specifications?.length > 4000) return { artworkId: work.id, field: `Caractéristiques du tirage — ${label}`, message: `${work.translations.fr.artist} : les caractéristiques du tirage acceptent 4 000 caractères maximum en ${label}.` };
      if (!copy.formats.length || copy.formats.length > 10 || copy.formats.some((line) => line.length > 100)) return { artworkId: work.id, field: `Formats — ${label}`, message: `${work.translations.fr.artist} : indiquez entre 1 et 10 formats en ${label}, avec 100 caractères maximum par ligne.` };
    }
  }
  if (document.schemaVersion >= 2) {
    for (const entity of seoEntities(document)) for (const [language, label] of [['fr', 'Français'], ['en', 'English']]) {
      for (const [field, title, max] of [['title', 'Titre SEO', 200], ['description', 'Description SEO', 500], ...(entity.kind === 'artwork' ? [['imageAlt', 'Description de l’image', 500]] : [])]) {
        const value = entity.value.seo?.[language]?.[field];
        if (!value?.trim() || value.length > max) return { tab: 'seo', entityKey: entity.key, field: `${title} — ${label}`, language, message: `${entity.name} : le champ « ${title} — ${label} » est obligatoire et doit contenir au maximum ${max} caractères.` };
      }
    }
    for (const entity of textEntities(document)) for (const [language, label] of [['fr', 'Français'], ['en', 'English']]) {
      const copy = entity.value.translations[language];
      const fields = entity.kind === 'photographer' ? [['headline', 'Phrase d’introduction', 200, false], ['intro', 'Introduction', 10000, true], ['portraitAlt', 'Description du portrait', 500, false]] : entity.kind === 'interview' ? [['title', 'Titre de l’entretien', 250, true], ['quote', 'Citation d’ouverture', 1500, false], ['body', 'Entretien complet', 60000, true]] : [['heading', 'Titre de la page', 250, true], ['body', 'Texte de la page', 60000, false]];
      for (const [field, title, max, required] of fields) {
        const value = copy[field] || '';
        if ((required && !value.trim()) || value.length > max) return { tab: 'texts', entityKey: entity.key, field: `${title} — ${label}`, language, message: `${entity.name} : vérifiez « ${title} — ${label} » (${required ? 'obligatoire, ' : ''}${max} caractères maximum).` };
      }
      if (entity.kind === 'photographer' && (copy.bio.length > 30 || copy.bio.some(paragraph => paragraph.length > 10000))) return { tab: 'texts', entityKey: entity.key, field: `Biographie — ${label}`, language, message: `${entity.name} : la biographie accepte 30 paragraphes de 10 000 caractères maximum.` };
    }
  }
  const intro = document.home.content.find((section) => section.type === "Introduction");
  for (const language of ["fr", "en"]) {
    if (!intro.props[language]?.trim() || intro.props[language].length > 4000) return { message: `Accueil · Présentation : le texte ${language === "fr" ? "français" : "anglais"} est obligatoire et doit contenir au maximum 4 000 caractères.` };
  }
  return null;
}
