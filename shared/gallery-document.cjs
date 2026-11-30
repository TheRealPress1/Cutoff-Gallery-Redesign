// Server-side content validation shared by both Git adapters and verification.
var ids = ['daft-punk', 'kendrick-lamar', 'mehdi-and-friends', 'daft-punk-untitled', 'dee-nasty', 'phoenix'];
var photographers = ['cyril-villemain', 'denis-rouvre', 'romain-bourven', 'cyril-villemain', 'willy-vainqueur', 'david-dahan'];
var originals = ['/artworks/daft-punk.jpg', '/artworks/kendrick-lamar.jpg', '/artworks/mehdi-and-friends.png', '/artworks/daft-punk-untitled.jpg', '/artworks/dee-nasty.jpg', '/artworks/phoenix.jpg'];
function assert(ok, message) { if (!ok) throw new Error(message); }
function object(value) { return value && typeof value === 'object' && !Array.isArray(value); }
function text(value, max, label) { assert(typeof value === 'string' && value.trim().length > 0 && value.length <= max, label + ' is required (max ' + max + ' characters).'); }
function number(value, min, max, label) { assert(typeof value === 'number' && isFinite(value) && value >= min && value <= max, label + ' is out of range.'); }
function order(value, allowed, complete, label) {
  assert(Array.isArray(value) && value.length > 0 && value.length <= allowed.length, label + ' is empty or too long.');
  value.forEach(function(id, index) { assert(allowed.indexOf(id) !== -1 && value.indexOf(id) === index, label + ' contains an unknown or duplicate photograph.'); });
  if (complete) assert(value.length === allowed.length, label + ' must retain the existing photographs.');
}
function validateLegacyDocument(input) {
  assert(object(input) && input.schemaVersion === 1, 'Unsupported document version.');
  assert(JSON.stringify(input).length < 300000, 'Document is too large.');
  var doc = JSON.parse(JSON.stringify(input));
  assert(Array.isArray(doc.artworks) && doc.artworks.length === ids.length, 'Keep the six existing artwork records.');
  order(doc.artworks.map(function(work) { return work.id; }), ids, true, 'Catalogue');
  doc.artworks.forEach(function(work) {
    var index = ids.indexOf(work.id);
    assert(work.photographerId === photographers[index], 'Photographer relationships cannot change in this edition of the editor.');
    text(work.photographer, 150, 'Photographer');
    assert(typeof work.image === 'string' && (originals.indexOf(work.image) !== -1 || /^\/api\/gallery\/assets\/[a-z0-9]{15}$/.test(work.image)), 'Choose an uploaded image or a catalogue image.');
    number(work.width, 1, 30000, 'Image width'); number(work.height, 1, 30000, 'Image height');
    number(work.aspectRatio, 0.05, 20, 'Image aspect ratio');
    assert(Math.abs(work.aspectRatio - work.width / work.height) < 0.001, 'Image dimensions and aspect ratio disagree.');
    assert(object(work.crop), 'Image crop is required.');
    number(work.crop.x, 0, 100, 'Crop X'); number(work.crop.y, 0, 100, 'Crop Y');
    // Backward compatible defaults for drafts/publications saved before these controls.
    if (work.imageAdjustments === undefined) work.imageAdjustments = { brightness: 1, contrast: 1 };
    assert(object(work.imageAdjustments), 'Image adjustments are invalid.');
    number(work.imageAdjustments.brightness, 0.5, 1.5, 'Brightness');
    number(work.imageAdjustments.contrast, 0.5, 1.5, 'Contrast');
    if (work.detailsFont === undefined) work.detailsFont = 'sans';
    assert(['sans', 'serif'].indexOf(work.detailsFont) !== -1, 'Choose a supported artwork text style.');
    number(work.year, 1900, 2200, 'Photograph year');
    assert(work.editionSize === 30, 'The current gallery edition model is 30 prints.');
    assert(typeof work.originalUrl === 'string' && /^https:\/\/cutoffgallery\.art\/collection\/[a-z0-9-]+$/.test(work.originalUrl), 'Original catalogue link is invalid.');
    assert(object(work.translations), 'French and English copy are required.');
    ['fr', 'en'].forEach(function(language) {
      var copy = work.translations[language];
      assert(object(copy), language + ' translation is required.');
      text(copy.title, 200, language + ' title'); text(copy.artist, 150, language + ' artist');
      text(copy.description, 6000, language + ' description'); text(copy.location, 200, language + ' location');
      text(copy.medium, 500, language + ' medium');
      if (copy.availability === undefined) copy.availability = language === 'fr' ? 'Sur demande' : 'On inquiry';
      text(copy.availability, 200, language + ' availability');
      assert(Array.isArray(copy.formats) && copy.formats.length > 0 && copy.formats.length <= 10, 'Choose 1–10 print formats.');
      copy.formats.forEach(function(format) { text(format, 100, language + ' format'); });
    });
    // Legacy views consume the English base; keep it derived, never a second source.
    ['title', 'artist', 'description', 'location', 'medium', 'formats', 'availability'].forEach(function(key) { work[key] = work.translations.en[key]; });
  });
  assert(object(doc.home) && object(doc.home.root) && object(doc.home.root.props), 'Homepage root is required.');
  assert(Object.keys(doc.home.root.props).length === 0 && !doc.home.zones, 'Custom root properties and nested layouts are unsupported.');
  var types = ['Hero', 'Marquee', 'Collection', 'Introduction'];
  var blockIds = ['hero', 'marquee', 'collection', 'introduction'];
  assert(Array.isArray(doc.home.content) && doc.home.content.length === 4, 'Keep all four homepage sections.');
  order(doc.home.content.map(function(block) { return block.type; }), types, true, 'Homepage sections');
  doc.home.content.forEach(function(block) {
    assert(object(block.props) && block.props.id === blockIds[types.indexOf(block.type)], 'Homepage section identity is invalid.');
    if (block.type === 'Hero') order(block.props.artworkIds, ids.concat(['justice-home']), false, 'Slideshow order');
    if (block.type === 'Collection') {
      order(block.props.artworkIds, ids, true, 'Homepage collection order');
      assert([1, 2, 3].indexOf(block.props.columns) !== -1, 'Choose 1, 2 or 3 collection columns.');
    }
    if (block.type === 'Introduction') { text(block.props.fr, 4000, 'French introduction'); text(block.props.en, 4000, 'English introduction'); }
  });
  assert(object(doc.museum), 'Museum configuration is required.');
  order(doc.museum.artworkIds, ids, true, 'Museum order');
  return doc;
}


// Version 2 keeps the complete source catalogue and SEO/editorial content.
// Legacy publications remain version 1: validating history never migrates it.
var currentIds = ids.concat(['justice', 'david-guetta']);
var currentPhotographers = photographers.concat(['marco-dos-santos', 'foc-kan']);
var currentOriginals = originals.concat(['/artworks/justice.jpg', '/artworks/david-guetta.jpg']);
var currentSlugs = ['daft-punk-lanfer-dijon-1996', 'kendrick-lamar-los-angeles-2014', 'dj-mehdi-pedro-thomas-friends-paris-2011', 'untitled-1996-daft-punk-lan-fer-dijon-1996', 'dee-nasty-aubervilliers-1985', 'phoenix-aix-les-bains-2023', 'justice-paris-2006', 'david-guetta-tunnel-de-la-defense-paris-1991'];
var pagePaths = { home: '/', collection: '/collection', gallery: '/gallery', about: '/about', contact: '/contact', terms: '/conditions-generales', legal: '/mentions-legales' };
var profileIds = ['cyril-villemain', 'denis-rouvre', 'romain-bourven', 'willy-vainqueur', 'david-dahan', 'marco-dos-santos', 'foc-kan'];
function optionalText(value, max, label) { assert(typeof value === 'string' && value.length <= max && !/\u0000/.test(value), label + ' is invalid.'); }
function safeHttps(value) { try { var u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password; } catch (_) { return false; } }
function seo(value, artwork) {
  assert(object(value), 'SEO settings are required.');
  ['fr', 'en'].forEach(function(language) {
    assert(object(value[language]), language + ' SEO settings are required.');
    text(value[language].title, 200, language + ' SEO title');
    text(value[language].description, 500, language + ' SEO description');
    if (artwork) text(value[language].imageAlt, 500, language + ' image description');
  });
}
function validateCurrentDocument(input) {
  assert(object(input) && input.schemaVersion === 2, 'Unsupported document version.');
  assert(JSON.stringify(input).length < 1000000, 'Document is too large.');
  var doc = JSON.parse(JSON.stringify(input));
  assert(Array.isArray(doc.artworks) && doc.artworks.length === currentIds.length, 'Keep the eight existing artwork records.');
  order(doc.artworks.map(function(work) { return work.id; }), currentIds, true, 'Catalogue');
  doc.artworks.forEach(function(work) {
    var index = currentIds.indexOf(work.id);
    assert(work.photographerId === currentPhotographers[index], 'Photographer relationships cannot change in this edition of the editor.');
    text(work.photographer, 150, 'Photographer');
    assert(typeof work.image === 'string' && (currentOriginals.indexOf(work.image) !== -1 || /^\/api\/gallery\/assets\/[a-z0-9]{15}$/.test(work.image)), 'Choose an uploaded image or a catalogue image.');
    number(work.width, 1, 30000, 'Image width'); number(work.height, 1, 30000, 'Image height');
    number(work.aspectRatio, 0.05, 20, 'Image aspect ratio');
    assert(Math.abs(work.aspectRatio - work.width / work.height) < 0.001, 'Image dimensions and aspect ratio disagree.');
    assert(object(work.crop), 'Image crop is required.');
    number(work.crop.x, 0, 100, 'Crop X'); number(work.crop.y, 0, 100, 'Crop Y');
    if (work.imageAdjustments === undefined) work.imageAdjustments = { brightness: 1, contrast: 1 };
    assert(object(work.imageAdjustments), 'Image adjustments are invalid.');
    number(work.imageAdjustments.brightness, 0.5, 1.5, 'Brightness'); number(work.imageAdjustments.contrast, 0.5, 1.5, 'Contrast');
    if (work.detailsFont === undefined) work.detailsFont = 'sans';
    assert(['sans', 'serif'].indexOf(work.detailsFont) !== -1, 'Choose a supported artwork text style.');
    number(work.year, 1900, 2200, 'Photograph year');
    assert(Number.isInteger(work.editionSize) && work.editionSize >= 1 && work.editionSize <= 1000, 'Choose a valid edition size.');
    assert(Number.isInteger(work.artistProofs) && work.artistProofs >= 0 && work.artistProofs <= 100, 'Choose a valid artist proof count.');
    assert(work.originalUrl === 'https://cutoffgallery.art/collection/' + currentSlugs[index], 'Preserve the existing artwork URL.');
    assert(object(work.translations), 'French and English copy are required.');
    ['fr', 'en'].forEach(function(language) {
      var copy = work.translations[language]; assert(object(copy), language + ' translation is required.');
      text(copy.title, 200, language + ' title'); text(copy.artist, 150, language + ' artist');
      text(copy.description, 6000, language + ' description'); text(copy.location, 200, language + ' location'); text(copy.medium, 500, language + ' medium');
      if (copy.specifications !== undefined) optionalText(copy.specifications, 4000, language + ' specifications');
      if (copy.availability === undefined) copy.availability = language === 'fr' ? 'Sur demande' : 'On inquiry';
      text(copy.availability, 200, language + ' availability');
      assert(Array.isArray(copy.formats) && copy.formats.length > 0 && copy.formats.length <= 10, 'Choose 1–10 print formats.');
      copy.formats.forEach(function(format) { text(format, 100, language + ' format'); });
    });
    seo(work.seo, true);
    ['title', 'artist', 'description', 'location', 'medium', 'formats', 'availability'].forEach(function(key) { work[key] = work.translations.en[key]; });
  });
  assert(new Set(doc.artworks.map(function(work) { return work.originalUrl; })).size === currentIds.length, 'Artwork URLs must be unique.');
  assert(object(doc.photographers) && Object.keys(doc.photographers).length === profileIds.length, 'Keep the seven photographer records.');
  profileIds.forEach(function(id) {
    var profile = doc.photographers[id]; assert(object(profile) && profile.id === id, 'Photographer identity is invalid.');
    text(profile.name, 150, 'Photographer name');
    if (profile.portrait) assert(/^\/photographers\/[a-z0-9-]+\.(?:jpg|jpeg|png|webp|avif)$/.test(profile.portrait), 'Portrait path is invalid.');
    if (profile.portraitSourceUrl) assert(safeHttps(profile.portraitSourceUrl), 'Portrait source is invalid.');
    if (profile.sources) {
      assert(Array.isArray(profile.sources) && profile.sources.length <= 20, 'Too many biography sources.');
      profile.sources.forEach(function(source) { text(source.label, 250, 'Source label'); assert(safeHttps(source.url), 'Biography source URL is invalid.'); });
    }
    assert(object(profile.translations), 'Photographer translations are required.');
    ['fr', 'en'].forEach(function(language) {
      var copy = profile.translations[language]; assert(object(copy), language + ' photographer translation is required.');
      optionalText(copy.headline, 200, language + ' headline'); text(copy.intro, 10000, language + ' biography introduction');
      optionalText(copy.portraitAlt, 500, language + ' portrait description');
      assert(Array.isArray(copy.bio) && copy.bio.length <= 30, 'Biography has too many paragraphs.');
      copy.bio.forEach(function(paragraph) { text(paragraph, 10000, language + ' biography paragraph'); });
    });
    seo(profile.seo, false);
  });
  assert(object(doc.interviews) && Object.keys(doc.interviews).length <= 20, 'Interviews are invalid.');
  Object.keys(doc.interviews).forEach(function(id) {
    var interview = doc.interviews[id];
    assert(/^[a-z0-9-]{1,100}$/.test(id) && object(interview) && interview.id === id && profileIds.indexOf(interview.photographerId) !== -1, 'Interview identity is invalid.');
    if (interview.audioUrl !== undefined) assert(typeof interview.audioUrl === 'string' && /^https:\/\/soundcloud\.com\/cutoff-gallery\/[a-z0-9-]+$/.test(interview.audioUrl), 'Interview audio URL is invalid.');
    assert(object(interview.translations), 'Interview translations are required.');
    ['fr', 'en'].forEach(function(language) {
      var copy = interview.translations[language]; assert(object(copy), language + ' interview translation is required.');
      text(copy.title, 250, language + ' interview title'); optionalText(copy.quote, 1500, language + ' interview quote'); text(copy.body, 60000, language + ' interview');
    });
  });
  doc.artworks.forEach(function(work) { if (work.interviewId) assert(doc.interviews[work.interviewId] && doc.interviews[work.interviewId].photographerId === work.photographerId, 'Artwork interview relationship is invalid.'); });
  assert(object(doc.pages) && Object.keys(doc.pages).length === Object.keys(pagePaths).length, 'Keep the existing site pages.');
  Object.keys(pagePaths).forEach(function(id) {
    var page = doc.pages[id]; assert(object(page) && page.path === pagePaths[id], 'Page URL is invalid.');
    if (page.socialArtworkId !== undefined) assert(currentIds.indexOf(page.socialArtworkId) !== -1, 'Choose a catalogue photograph for the sharing image.');
    assert(object(page.translations), 'Page translations are required.');
    ['fr', 'en'].forEach(function(language) { var copy = page.translations[language]; assert(object(copy), language + ' page translation is required.'); text(copy.heading, 250, language + ' page heading'); optionalText(copy.body, 60000, language + ' page body'); });
    seo(page.seo, false);
  });
  assert(object(doc.home) && object(doc.home.root) && object(doc.home.root.props), 'Homepage root is required.');
  assert(Object.keys(doc.home.root.props).length === 0 && !doc.home.zones, 'Custom root properties and nested layouts are unsupported.');
  var types = ['Hero', 'Marquee', 'Collection', 'Introduction']; var blockIds = ['hero', 'marquee', 'collection', 'introduction'];
  assert(Array.isArray(doc.home.content) && doc.home.content.length === 4, 'Keep all four homepage sections.');
  order(doc.home.content.map(function(block) { return block.type; }), types, true, 'Homepage sections');
  doc.home.content.forEach(function(block) {
    assert(object(block.props) && block.props.id === blockIds[types.indexOf(block.type)], 'Homepage section identity is invalid.');
    if (block.type === 'Hero') order(block.props.artworkIds, currentIds, false, 'Slideshow order');
    if (block.type === 'Collection') { order(block.props.artworkIds, currentIds, true, 'Homepage collection order'); assert([1, 2, 3].indexOf(block.props.columns) !== -1, 'Choose 1, 2 or 3 collection columns.'); }
    if (block.type === 'Introduction') { text(block.props.fr, 4000, 'French introduction'); text(block.props.en, 4000, 'English introduction'); }
  });
  assert(object(doc.museum), 'Museum configuration is required.');
  order(doc.museum.artworkIds, currentIds, false, 'Museum order');
  assert(doc.museum.artworkIds.length >= 4, 'Choose at least four museum photographs.');
  return doc;
}
function validateDocument(input) { return input && input.schemaVersion === 2 ? validateCurrentDocument(input) : validateLegacyDocument(input); }
module.exports = { validateDocument: validateDocument, artworkIds: currentIds, legacyArtworkIds: ids };
