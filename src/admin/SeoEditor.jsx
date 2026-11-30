import { useEffect, useRef, useState } from 'react';
import { Check, Eye, Languages, LoaderCircle, Search, X } from 'lucide-react';
import { cancelTranslation, translateTexts } from './translate.js';
import { seoEntities, updateEntity } from './editor-content.js';
import { pageMetadata } from '../../shared/seo.mjs';
import { useValidationFocus } from './useValidationFocus.js';
import './seo-editor.css';

const languages = [['fr', 'Français'], ['en', 'English']];
const labels = { title: 'Titre SEO', description: 'Description SEO', imageAlt: 'Description de l’image' };
const limits = { title: 200, description: 500, imageAlt: 500 };

function MetadataTranslation({ entity, source, onApply, onBusy }) {
  const [busy, setBusy] = useState(false), [proposal, setProposal] = useState(null), [error, setError] = useState(''), [status, setStatus] = useState('');
  const active = useRef(false);
  useEffect(() => () => { if (active.current) cancelTranslation(); }, []);
  const target = source === 'fr' ? 'en' : 'fr';
  const fields = entity.kind === 'artwork' ? ['title', 'description', 'imageAlt'] : ['title', 'description'];
  const translate = async () => {
    const copy = entity.value.seo[source];
    if (fields.some(field => !copy[field]?.trim())) { setError('Complétez les champs de cette langue avant de traduire.'); return; }
    const original = JSON.stringify(entity.value.seo);
    active.current = true; setBusy(true); onBusy(true); setProposal(null); setError('');
    try {
      const output = await translateTexts(source, fields.map(field => copy[field]), setStatus, [entity.value.photographer, entity.value.name, entity.value.translations?.[source]?.artist]);
      if (output.some((text, index) => text.length > limits[fields[index]])) throw new Error('La proposition dépasse la longueur autorisée. Raccourcissez le texte source et réessayez.');
      setProposal({ original, target, fields, copy: { ...entity.value.seo[target], ...Object.fromEntries(fields.map((field, index) => [field, output[index]])) } });
    } catch (failure) { if (failure.name !== 'AbortError') setError(failure.message); }
    finally { active.current = false; setBusy(false); onBusy(false); setStatus(''); }
  };
  const apply = () => {
    if (JSON.stringify(entity.value.seo) !== proposal.original) { setError('Les textes ont changé. Relancez la traduction pour conserver vos modifications.'); setProposal(null); return; }
    onApply(proposal.target, proposal.copy); setProposal(null);
  };
  return <div className="admin-seo-translation">
    <div className="admin-seo-translation-actions"><span>Sur l’appareil · noms propres préservés</span><button type="button" className="admin-button small" disabled={busy} onClick={translate}>{busy ? <LoaderCircle size={15} className="admin-spinner" /> : <Languages size={15} />}{busy ? 'Traduction…' : `Proposer une traduction ${source.toUpperCase()} → ${target.toUpperCase()}`}</button>{busy && <button type="button" className="admin-button quiet small" onClick={() => cancelTranslation()}>Annuler</button>}</div>
    {status && <p className="admin-note" role="status">{status}</p>}{error && <p className="translation-error" role="alert">{error}</p>}
    {proposal && <div className="translation-proposal"><div className="translation-proposal-heading"><strong>Proposition en {proposal.target === 'fr' ? 'français' : 'anglais'}</strong><span>Relisez les termes artistiques. Les textes existants sont conservés jusqu’à validation.</span></div>{proposal.fields.map(field => <div key={field} className="translation-result"><span>{labels[field]}</span><p>{proposal.copy[field]}</p></div>)}<div className="translation-actions"><button type="button" className="admin-button primary small" onClick={apply}><Check size={15} />Appliquer au brouillon</button><button type="button" className="admin-button quiet small" onClick={() => setProposal(null)}><X size={15} />Ignorer</button></div></div>}
  </div>;
}

export default function SeoEditor({ document, selectedKey, onSelect, onChange, onPreview, onTranslating, busy, focusRequest }) {
  const [language, setLanguage] = useState('fr');
  useValidationFocus(focusRequest, setLanguage);
  const entities = seoEntities(document);
  const entity = entities.find(item => item.key === selectedKey) || entities[0];
  if (!entity?.value.seo) return <div className="admin-panel"><h2>Référencement</h2><p>Cette ancienne version précède les réglages SEO. Restaurez une publication récente pour retrouver ces réglages.</p></div>;
  const copy = entity.value.seo[language];
  const updateCopy = (lang, next) => onChange(current => updateEntity(current, entity, value => ({ ...value, seo: { ...value.seo, [lang]: next } })));
  const displayedTitle = pageMetadata(document, entity.path, language).title;
  const hostname = language === 'en' ? 'en.cutoffgallery.art' : 'cutoffgallery.art';
  return <div className="admin-seo-page">
    <div className="admin-section-heading"><div><span className="admin-eyebrow">Paramètres des pages</span><h2>Référencement</h2><p>Des titres et descriptions qui respectent chaque œuvre, dans les deux langues.</p></div><button className="admin-button small" type="button" disabled={busy} onClick={() => onPreview(entity.path)}><Eye size={16} />Voir la page</button></div>
    <div className="admin-content-selector"><label className="admin-field"><span>Page ou œuvre</span><select aria-label="Page à référencer" value={entity.key} disabled={busy} onChange={event => onSelect(event.target.value)}>{[['page', 'Pages'], ['artwork', 'Œuvres'], ['photographer', 'Photographes']].map(([kind, label]) => <optgroup key={kind} label={label}>{entities.filter(item => item.kind === kind).map(item => <option value={item.key} key={item.key}>{item.name}</option>)}</optgroup>)}</select></label><div className="admin-segment" aria-label="Langue des réglages SEO">{languages.map(([code, label]) => <button type="button" key={code} aria-pressed={language === code} disabled={busy} onClick={() => setLanguage(code)}>{label}</button>)}</div></div>
    <div className="admin-seo-grid">
      <section className="admin-panel admin-seo-fields" aria-label={`Référencement — ${language === 'fr' ? 'Français' : 'English'}`}>
        <div className="admin-field"><span>Adresse de la page</span><div className="admin-preserved-url">https://{hostname}{entity.path}</div><small>L’adresse est conservée pour les liens existants.</small></div>
        {['title', 'description', ...(entity.kind === 'artwork' ? ['imageAlt'] : [])].map(field => <label className="admin-field" key={field}><span>{labels[field]}<small>{(copy[field] || '').length} / {limits[field]}</small></span>{field === 'title' ? <input aria-label={`${labels[field]} — ${language === 'fr' ? 'Français' : 'English'}`} value={copy[field] || ''} maxLength={limits[field]} disabled={busy} onChange={event => updateCopy(language, { ...copy, [field]: event.target.value })} /> : <textarea aria-label={`${labels[field]} — ${language === 'fr' ? 'Français' : 'English'}`} value={copy[field] || ''} maxLength={limits[field]} rows={field === 'description' ? 4 : 3} disabled={busy} onChange={event => updateCopy(language, { ...copy, [field]: event.target.value })} />}</label>)}
        {entity.kind === 'page' && <label className="admin-field"><span>Photographie de partage</span><select aria-label="Photographie de partage" value={entity.value.socialArtworkId || ''} disabled={busy} onChange={event => onChange(current => updateEntity(current, entity, { socialArtworkId: event.target.value || undefined }))}><option value="">Automatique · première œuvre</option>{document.artworks.map(work => <option value={work.id} key={work.id}>{work.translations.fr.title}</option>)}</select><small>Utilisée lorsque cette page est partagée. Une fiche d’œuvre utilise sa propre photographie.</small></label>}
      </section>
      <aside className="admin-seo-preview-panel"><div className="admin-seo-preview-caption"><Search size={16} /><span>Aperçu du résultat de recherche</span></div><div className="admin-search-preview"><div className="admin-search-brand"><span>Cut Off Gallery</span><small>https://{hostname}{entity.path === '/' ? '' : entity.path}</small></div><p className="admin-search-title">{displayedTitle}</p><p className="admin-search-description">{copy.description}</p></div><p className="admin-note">Aperçu indicatif. Les moteurs peuvent adapter le titre et l’extrait affichés.</p><div className="admin-seo-publication-note"><h3>À la publication</h3><p>Les informations de la page, les liens entre langues et le plan du site sont mis à jour ensemble.</p></div></aside>
    </div>
    <MetadataTranslation key={`${entity.key}:${language}`} entity={entity} source={language} onApply={updateCopy} onBusy={onTranslating} />
  </div>;
}
