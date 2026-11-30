import { useState } from 'react';
import { Eye, Search } from 'lucide-react';
import { textEntities, updateEntity } from './editor-content.js';
import { useValidationFocus } from './useValidationFocus.js';
import './seo-editor.css';

export default function EditorialEditor({ document, selectedKey, onSelect, onChange, onPreview, onSeo, focusRequest }) {
  const [language, setLanguage] = useState('fr');
  useValidationFocus(focusRequest, setLanguage);
  const entities = textEntities(document);
  const entity = entities.find(item => item.key === selectedKey) || entities[0];
  if (!entity) return <div className="admin-panel"><h2>Textes</h2><p>Les textes éditoriaux sont disponibles dans les versions récentes de la galerie.</p></div>;
  const copy = entity.value.translations[language];
  const update = (field, value) => onChange(current => updateEntity(current, entity, record => ({ ...record, translations: { ...record.translations, [language]: { ...record.translations[language], [field]: value } } })));
  const fields = entity.kind === 'photographer' ? [['headline', 'Phrase d’introduction', 200, 2], ['intro', 'Introduction', 10000, 5], ['bio', 'Biographie', 300000, 14], ['portraitAlt', 'Description du portrait', 500, 2]] : entity.kind === 'interview' ? [['title', 'Titre de l’entretien', 250, 2], ['quote', 'Citation d’ouverture', 1500, 3], ['body', 'Entretien complet', 60000, 22]] : [['heading', 'Titre de la page', 250, 2], ['body', 'Texte de la page', 60000, 20]];
  return <div className="admin-editorial-page">
    <div className="admin-section-heading"><div><span className="admin-eyebrow">Contenu éditorial</span><h2>Textes et photographes</h2><p>Les biographies et témoignages restent liés à leurs auteurs et à leurs œuvres.</p></div><div className="admin-actions">{entity.kind !== 'interview' && <button className="admin-button small" type="button" onClick={() => onSeo(entity.key)}><Search size={15} />SEO</button>}<button className="admin-button small" type="button" onClick={() => onPreview(entity.path)}><Eye size={15} />Voir la page</button></div></div>
    <div className="admin-content-selector"><label className="admin-field"><span>Texte à modifier</span><select aria-label="Texte à modifier" value={entity.key} onChange={event => onSelect(event.target.value)}>{[['page', 'Pages'], ['photographer', 'Photographes'], ['interview', 'Entretiens']].map(([kind, label]) => <optgroup key={kind} label={label}>{entities.filter(item => item.kind === kind).map(item => <option value={item.key} key={item.key}>{item.name}</option>)}</optgroup>)}</select></label><div className="admin-segment" aria-label="Langue du texte">{[['fr', 'Français'], ['en', 'English']].map(([code, label]) => <button type="button" key={code} aria-pressed={language === code} onClick={() => setLanguage(code)}>{label}</button>)}</div></div>
    <section className="admin-panel admin-editorial-fields"><h3>{entity.name}</h3>{entity.kind === 'interview' && <p className="admin-note">L’entretien reste accessible dans la page, même lorsque son accordéon est fermé. Un entretien partagé est modifié sur toutes ses œuvres.</p>}{fields.map(([field, label, max, rows]) => <label className="admin-field" key={field}><span>{label}</span><textarea aria-label={`${label} — ${language === 'fr' ? 'Français' : 'English'}`} rows={rows} maxLength={max} value={field === 'bio' ? (copy.bio || []).join('\n\n') : copy[field] || ''} onChange={event => update(field, field === 'bio' ? event.target.value.split(/\n\s*\n/) : event.target.value)} />{['body', 'bio'].includes(field) && <small>Séparez les paragraphes par une ligne vide. Le texte est conservé sans code HTML.</small>}</label>)}</section>
  </div>;
}
