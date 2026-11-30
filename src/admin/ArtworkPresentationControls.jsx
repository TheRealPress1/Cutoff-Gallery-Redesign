import { artworkTextStyle } from '../content/artwork-presentation.js';
import '../content/artwork-presentation.css';
import './artwork-presentation-controls.css';

export function ArtworkSpecsControls({ artwork, onChange, onCopy, editableEdition = false }) {
  return <section className="admin-panel admin-print-settings" aria-label="Informations du tirage">
    <div className="admin-print-settings-heading"><div><h3>Informations du tirage</h3><p className="admin-note">Ces textes suivent l’œuvre dans le musée et sa fiche détaillée.</p></div>
      <label className="admin-field"><span>Typographie des textes</span><select aria-label="Typographie des textes" value={artwork.detailsFont || 'sans'} onChange={event => onChange({ detailsFont: event.target.value })}><option value="sans">Sans serif · DM Sans</option><option value="serif">Serif · Bodoni Moda</option></select></label>
    </div>
    {editableEdition && <div className="admin-edition-fields"><label className="admin-field"><span>Nombre d’exemplaires</span><input aria-label="Nombre d’exemplaires" type="number" min="1" max="1000" step="1" value={artwork.editionSize ?? ''} onChange={event => onChange({ editionSize: event.target.value === '' ? null : Number(event.target.value) })} /></label><label className="admin-field"><span>Épreuves d’artiste</span><input aria-label="Épreuves d’artiste" type="number" min="0" max="100" step="1" value={artwork.artistProofs ?? ''} onChange={event => onChange({ artistProofs: event.target.value === '' ? null : Number(event.target.value) })} /></label></div>}
    <div className="admin-print-settings-languages">{[['fr', 'Français'], ['en', 'English']].map(([language, label]) => {
      const copy = artwork.translations[language];
      return <fieldset className="admin-fieldset" key={language}><legend>{label}</legend>
        <label className="admin-field"><span>Technique et papier</span><textarea aria-label={`Technique — ${label}`} rows={2} maxLength={500} value={copy.medium} onChange={event => onCopy(language, 'medium', event.target.value)} /></label>
        {editableEdition && <label className="admin-field"><span>Signature et caractéristiques du tirage</span><textarea aria-label={`Caractéristiques du tirage — ${label}`} rows={4} maxLength={4000} value={copy.specifications || ''} onChange={event => onCopy(language, 'specifications', event.target.value)} /></label>}
        <label className="admin-field"><span>Formats · un par ligne</span><textarea aria-label={`Formats — ${label}`} rows={3} maxLength={1009} value={copy.formats.join('\n')} onChange={event => onCopy(language, 'formats', event.target.value.split('\n'))} /></label>
        <label className="admin-field"><span>Disponibilité et encadrement</span><input aria-label={`Disponibilité — ${label}`} maxLength={200} value={copy.availability ?? (language === 'fr' ? 'Sur demande' : 'On inquiry')} onChange={event => onCopy(language, 'availability', event.target.value)} /></label>
      </fieldset>;
    })}</div>
    <div className="admin-print-type-preview" style={artworkTextStyle(artwork)}><span className="admin-eyebrow">Aperçu de la typographie</span><p>{artwork.translations.fr.description}</p><span>{artwork.translations.fr.medium}</span></div>
    <p className="admin-note">Édition limitée à {artwork.editionSize} exemplaires. Les dimensions du tirage restent distinctes du cadrage d’aperçu.</p>
  </section>;
}

export function ImageAdjustmentsControls({ artwork, onChange }) {
  const adjustments = artwork.imageAdjustments || { brightness: 1, contrast: 1 };
  return <div className="admin-image-adjustments">
    <h4>Rendu de la photographie</h4><p className="admin-note">Ajustements réversibles, sans modifier le fichier original. Le rendu suit l’œuvre sur toutes les pages.</p>
    {[['brightness', 'Luminosité'], ['contrast', 'Contraste']].map(([key, label]) => <label className="admin-field" key={key}><span>{label}<output>{Math.round(adjustments[key] * 100)} %</output></span><input type="range" aria-label={label} min="50" max="150" step="1" value={Math.round(adjustments[key] * 100)} onChange={event => onChange({ imageAdjustments: { ...adjustments, [key]: Number(event.target.value) / 100 } })} /></label>)}
    <button type="button" className="admin-button quiet small" disabled={adjustments.brightness === 1 && adjustments.contrast === 1} onClick={() => onChange({ imageAdjustments: { brightness: 1, contrast: 1 } })}>Réinitialiser le rendu</button>
  </div>;
}
