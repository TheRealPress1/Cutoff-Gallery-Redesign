import { useEffect, useRef, useState } from 'react';
import { Languages, LoaderCircle, Check, X } from 'lucide-react';
import { translateTexts, cancelTranslation } from './translate.js';
import './translation-tools.css';

const fields = ['title', 'location', 'description', 'medium', 'availability', 'formats'];
const labels = ['Titre', 'Lieu', 'Description', 'Technique', 'Disponibilité', 'Formats'];
export default function TranslationTools({ artwork, onApply, onBusy }) {
  const [source, setSource] = useState('fr');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [proposal, setProposal] = useState(null);
  const [applied, setApplied] = useState(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const target = source === 'fr' ? 'en' : 'fr';
  const translate = async () => {
    const copy = structuredClone(artwork.translations[source]);
    copy.availability ??= source === 'fr' ? 'Sur demande' : 'On inquiry';
    const inputs = fields.map(field => Array.isArray(copy[field]) ? copy[field].join('\n') : copy[field]);
    if (inputs.some(value => !value?.trim())) { setError('Renseignez les textes et les informations du tirage à traduire.'); return; }
    setBusy(true); onBusy?.(true); setError(''); setProposal(null); setApplied(false);
    setStatus('Préparation du moteur de traduction…');
    try {
      const texts = await translateTexts(source, inputs, value => alive.current && setStatus(value), [artwork.photographer, copy.artist]);
      if (!alive.current) return;
      const limits = [200, 200, 6000, 500, 200, 1009];
      if (texts.some((text, index) => text.length > limits[index])) throw new Error('La traduction dépasse la longueur autorisée. Raccourcissez le texte source avant de réessayer.');
      const formats = texts[5].split('\n').map(text => text.trim()).filter(Boolean);
      if (!formats.length || formats.length > 10 || formats.some(format => format.length > 100)) throw new Error('Vérifiez les formats du tirage avant de relancer la traduction.');
      setProposal({ source, target, sourceCopy: JSON.stringify(artwork.translations[source]), targetCopy: JSON.stringify(artwork.translations[target]),
        copy: { ...artwork.translations[target], artist: copy.artist, ...Object.fromEntries(fields.map((field, index) => [field, texts[index]])), formats } });
    } catch (failure) { if (alive.current && failure.name !== 'AbortError') setError(failure.message); }
    finally { if (alive.current) { setBusy(false); setStatus(''); } onBusy?.(false); }
  };
  const apply = () => {
    if (proposal.sourceCopy !== JSON.stringify(artwork.translations[proposal.source]) || proposal.targetCopy !== JSON.stringify(artwork.translations[proposal.target])) {
      setError('Le texte a changé depuis la traduction. Relancez-la pour conserver vos dernières modifications.'); setProposal(null); return;
    }
    onApply(proposal.target, proposal.copy); setProposal(null); setApplied(true);
  };
  return <section className="translation-tools" aria-label="Traduction automatique">
    <div className="translation-toolbar">
      <div className="translation-actions"><select aria-label="Sens de traduction" disabled={busy} value={source} onChange={event => { setSource(event.target.value); setProposal(null); setApplied(false); }}><option value="fr" aria-label="Français vers English">FR → EN</option><option value="en" aria-label="English vers Français">EN → FR</option></select>
        <button className="admin-button small" type="button" aria-label={busy ? 'Traduction en cours' : 'Traduire automatiquement'} disabled={busy} onClick={translate}>{busy ? <LoaderCircle className="admin-spinner" size={15} /> : <Languages size={15} />}{busy ? 'Traduction…' : 'Traduire'}</button>
        {busy && <button className="admin-button quiet small" type="button" onClick={() => cancelTranslation()}>Annuler</button>}
      </div>
    </div>
    <p className="translation-note" role="status">{status || (applied ? 'Appliquée au brouillon · modifiable et annulable.' : 'Sur l’appareil · téléchargement au premier usage.')}</p>
    {error && <p className="translation-error" role="alert">{error}</p>}
    {proposal && <div className="translation-proposal"><div className="translation-proposal-heading"><strong>Proposition en {proposal.target === 'en' ? 'anglais' : 'français'}</strong><span>Vos textes actuels sont conservés jusqu’à validation.</span></div>
      {fields.map((field, index) => <div className="translation-result" key={field}><span>{labels[index]}</span><p>{Array.isArray(proposal.copy[field]) ? proposal.copy[field].join(' / ') : proposal.copy[field]}</p></div>)}
      <div className="translation-actions"><button className="admin-button primary small" type="button" onClick={apply}><Check size={15} />Appliquer la traduction</button><button className="admin-button quiet small" type="button" onClick={() => setProposal(null)}><X size={15} />Ignorer</button></div>
    </div>}
  </section>;
}
