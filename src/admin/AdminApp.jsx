import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowDown, ArrowUp, Check, Eye, History, Images, LayoutTemplate, LoaderCircle, LockKeyhole, LogOut, RotateCcw, Save, Upload, X, Undo2, Redo2, ChevronRight, ExternalLink, Search } from "lucide-react";
import GalleryLogo from "../components/GalleryLogo.jsx";
import { getAuthOptions, getDeployment, getDraft, listVersions, login, logout, publish, refreshSession, resolveAssetUrl, restoreVersion, retryDeployment, saveDraft, signInGithub, uploadAsset } from "../content/client.js";
import LayoutEditor from "./LayoutEditor.jsx";
import TranslationTools from "./TranslationTools.jsx";
import DraftPreview from "./DraftPreview.jsx";
import EditorNavigation, { editorPage, PageEditingNote } from "./EditorNavigation.jsx";
import { draftIssue, prepareEditorDraft } from "./draft-validation.js";
import { ArtworkSpecsControls, ImageAdjustmentsControls } from './ArtworkPresentationControls.jsx';
import { artworkImageStyle } from '../content/artwork-presentation.js';
import SeoEditor from './SeoEditor.jsx';
import EditorialEditor from './EditorialEditor.jsx';
import { seoEntities, seoKeyForRoute, textEntities } from './editor-content.js';
import { migrateDraft } from '../content/migrate-draft.js';
import "./admin.css";
import "./preview-workspace.css";
import "./select-controls.css";

const serialize = (value) => JSON.stringify(value);
const dateLabel = (date) => date && Number.isFinite(new Date(date).getTime()) ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(date)) : "";
const versionLabel = (version) => String(version || "").length > 12 ? String(version).slice(0, 8) : String(version || "");
const deploymentLabels = { pending: "Déploiement en cours", live: "Version en ligne", failed: "Déploiement interrompu", unconfigured: "Publication à connecter" };
function releaseMessage(result, restored = false, local = false) {
  if (local) return restored ? "La version choisie a été restaurée dans votre aperçu local." : "Votre aperçu local affiche cette publication.";
  const prefix = restored ? "La version choisie a été restaurée dans une nouvelle publication." : "La publication a été enregistrée.";
  if (result.deployment?.status === "live") return `${prefix} Cette version est maintenant en ligne.`;
  if (result.deployment?.status === "pending") return `${prefix} Le déploiement est en cours ; le site public conserve sa version actuelle jusqu’à la fin.`;
  return `${prefix} Elle n’est pas encore en ligne. Consultez l’état de publication ci-dessous.`;
}

function errorMessage(error) {
  if (error?.status === 409) return "Le brouillon a été modifié dans une autre session. Vos changements sont conservés ici. Rechargez le brouillon avant de reprendre.";
  if (error?.status === 401 || error?.status === 403) return "Votre session a expiré ou cet accès n’est pas autorisé. Reconnectez-vous pour poursuivre.";
  return error?.message || "La demande n’a pas abouti. Vérifiez la connexion et réessayez.";
}

const authDenied = (error) => error?.status === 401 || error?.status === 403;
const failureNotice = (error) => ({ error: true, auth: authDenied(error), text: typeof error === 'string' ? error : errorMessage(error) });

function AdminImage({ src, ...props }) {
  const [resolved, setResolved] = useState(src?.startsWith("/api/") ? "" : src);
  useEffect(() => {
    let active = true;
    setResolved(src?.startsWith("/api/") ? "" : src);
    resolveAssetUrl(src).then((url) => {
      if (!active) return;
      setResolved(url);
    }).catch(() => { if (active) setResolved(""); });
    return () => {
      active = false;
    };
  }, [src]);
  return resolved ? <img src={resolved} {...props} /> : <span className="admin-image-placeholder" role="img" aria-label={props.alt || "Chargement de la photographie"} />;
}

function Confirmation({ title, children, actionLabel, onConfirm, onCancel, busy }) {
  const dialog = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    dialog.current?.querySelector("button")?.focus();
    const key = (event) => {
      if (event.key === "Escape" && !busy) onCancel();
      if (event.key !== "Tab") return;
      const buttons = [...dialog.current.querySelectorAll("button:not(:disabled)")];
      if (!buttons.length) { event.preventDefault(); return; }
      if (event.shiftKey && document.activeElement === buttons[0]) { event.preventDefault(); buttons.at(-1).focus(); }
      else if (!event.shiftKey && document.activeElement === buttons.at(-1)) { event.preventDefault(); buttons[0].focus(); }
    };
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("keydown", key); previous?.focus(); };
  }, [busy, onCancel]);
  return <div className="admin-dialog-backdrop" onClick={(event) => { if (event.target === event.currentTarget && !busy) onCancel(); }}>
    <section className="admin-dialog" ref={dialog} role="alertdialog" aria-modal="true" aria-labelledby="admin-confirm-title" aria-describedby="admin-confirm-copy">
      <h2 id="admin-confirm-title">{title}</h2><p id="admin-confirm-copy">{children}</p>
      <div className="admin-actions"><button className="admin-button" type="button" disabled={busy} onClick={onCancel}>Annuler</button><button className="admin-button primary" type="button" disabled={busy} onClick={onConfirm}>{busy ? "En cours…" : actionLabel}</button></div>
    </section>
  </div>;
}

function LoginScreen({ onLogin, initialError = "" }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  const [authOptions, setAuthOptions] = useState(null);
  useEffect(() => {
    let active = true;
    getAuthOptions().then((options) => { if (active) setAuthOptions(options); }).catch((failure) => {
      if (active) { setAuthOptions({ configured: false, reconnect: authDenied(failure) }); setError(errorMessage(failure)); }
    });
    const authError = new URLSearchParams(location.search).get("error");
    if (authError) setError("Ce compte n’a pas pu accéder à l’espace propriétaire. Utilisez le compte autorisé pour la galerie.");
    return () => { active = false; };
  }, []);
  return <div className="gallery-admin admin-login">
    <div className="admin-login-image"><img src="/artworks/daft-punk.jpg" alt="Daft Punk à L’An-Fer, photographiés par Cyril Villemain" /><div className="admin-login-caption"><p>Votre regard.<br />Votre galerie.</p><span>Daft Punk, 1996 · Cyril Villemain</span></div></div>
    <div className="admin-login-side"><div className="admin-login-card">
      <a className="admin-brand" href="/" aria-label="Cut Off Gallery — site public"><GalleryLogo /></a>
      <h1>L’espace de la galerie</h1><p>Préparez vos photographies et vos pages, puis publiez quand tout est prêt.</p>
      {error && <div className="admin-status error" role="alert"><AlertCircle size={18} /><span>{error}</span></div>}
      {!authOptions && <p role="status">Vérification de la connexion…</p>}
      {authOptions && !authOptions.configured && !authOptions.reconnect && <div className="admin-status error" role="status"><AlertCircle size={18} /><span>L’accès propriétaire n’est pas encore configuré sur ce site.</span></div>}
      {(authOptions?.provider === "cloudflare-access" || authOptions?.reconnect) && <a className="admin-button primary admin-github-login" href="/admin/login"><LockKeyhole size={18} />{authOptions.reconnect ? "Se reconnecter" : "Se connecter par e-mail"}</a>}
      {authOptions?.configured && authOptions.provider === "github" && <button className="admin-button primary admin-github-login" type="button" disabled={busy} onClick={async () => {
        setBusy(true); setError("");
        try { await signInGithub(); }
        catch (failure) { setError(errorMessage(failure)); setBusy(false); }
      }}><LockKeyhole size={18} />{busy ? "Ouverture de GitHub…" : "Se connecter avec GitHub"}</button>}
      {authOptions?.configured && authOptions.provider === "credentials" && <form onSubmit={async (event) => {
        event.preventDefault(); setBusy(true); setError("");
        try { await onLogin(email.trim(), password); setPassword(""); }
        catch (failure) { setError(failure?.status === 400 || failure?.status === 401 ? "Adresse e-mail ou mot de passe incorrect." : errorMessage(failure)); }
        finally { setBusy(false); }
      }}>
        <label className="admin-field"><span>Adresse e-mail</span><input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required autoFocus /></label>
        <label className="admin-field"><span>Mot de passe</span><input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
        <button className="admin-button primary" type="submit" disabled={busy}><LockKeyhole size={16} />{busy ? "Connexion…" : "Se connecter"}</button>
      </form>}
      <div className="admin-login-footer">{authOptions?.provider === "credentials" ? "Démonstration locale. Cet accès de test reste désactivé sur le site de production." : authOptions?.provider === "github" ? "Accès réservé au compte GitHub autorisé du propriétaire. Aucun mot de passe GitHub n’est saisi sur ce site." : "Un code de connexion est envoyé à votre adresse e-mail autorisée. Aucun compte GitHub ni mot de passe à créer."}</div>
    </div></div>
  </div>;
}

function OrderList({ ids, artworks, label, onChange }) {
  const names = Object.fromEntries(artworks.map((artwork) => [artwork.id, artwork.translations?.fr?.artist || artwork.artist]));
  names["justice-home"] = "Justice";
  return <ol className="admin-order-list" aria-label={label}>{ids.map((id, index) => <li className="admin-order-row" key={id}>
    <span>{names[id] || id}{id === "daft-punk-untitled" ? " — Sans titre" : ""}</span>
    <button type="button" aria-label={`Monter ${names[id] || id} dans ${label}`} disabled={index === 0} onClick={() => { const next = [...ids]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; onChange(next); }}><ArrowUp size={14} /></button>
    <button type="button" aria-label={`Descendre ${names[id] || id} dans ${label}`} disabled={index === ids.length - 1} onClick={() => { const next = [...ids]; [next[index + 1], next[index]] = [next[index], next[index + 1]]; onChange(next); }}><ArrowDown size={14} /></button>
  </li>)}</ol>;
}

function ArtworkEditor({ document, revision, onRevision, onChange, onError, onUploading, onTranslating, selectedId, onSelect, onSeo }) {
  const [uploading, setUploading] = useState(false);
  const [translating, setTranslating] = useState(false);
  const photo = document.artworks.find((work) => work.id === selectedId) || document.artworks[0];
  const updatePhoto = (changes, id = photo.id) => onChange((current) => ({ ...current, artworks: current.artworks.map((work) => work.id === id ? { ...work, ...changes } : work) }));
  const updateCopy = (language, field, value) => {
    onChange((current) => ({ ...current, artworks: current.artworks.map((work) => work.id === photo.id ? {
      ...work,
      ...(language === "en" ? { [field]: value } : {}),
      translations: { ...work.translations, [language]: { ...work.translations[language], [field]: value } },
    } : work) }));
  };
  const applyTranslation = (language, copy) => onChange((current) => ({ ...current, artworks: current.artworks.map((work) => work.id === photo.id ? { ...work, ...(language === "en" ? copy : {}), translations: { ...work.translations, [language]: { ...work.translations[language], ...copy } } } : work) }));
  const translationBusy = (value) => { setTranslating(value); onTranslating(value); };
  const upload = async (file) => {
    if (!file) return;
    const id = photo.id;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { onError("Choisissez une image JPEG, PNG ou WebP."); return; }
    if (file.size > 3 * 1024 * 1024) { onError("L’image doit peser moins de 3 Mo. Choisissez une version adaptée à l’importation."); return; }
    setUploading(true); onUploading(true);
    try {
      const asset = await uploadAsset(file, revision);
      onRevision(asset.revision);
      updatePhoto({ image: asset.url, width: asset.width, height: asset.height, aspectRatio: asset.aspectRatio, crop: { x: 50, y: 50 } }, id);
    } catch (failure) { onError(failure); }
    finally { setUploading(false); onUploading(false); }
  };
  return <div className="admin-artworks">
    <aside className="admin-artwork-list" aria-label="Choisir une œuvre"><h2>Les œuvres · {document.artworks.length}</h2>{document.artworks.map((work) => <button type="button" key={work.id} disabled={translating} aria-current={photo.id === work.id ? "true" : undefined} onClick={() => onSelect(work.id)}><AdminImage src={work.image} alt="" /><span><strong>{work.translations?.fr?.artist || work.artist}</strong><small>{work.year} · {work.photographer.split(" ").at(-1)}</small></span></button>)}</aside>
    <div className="admin-artwork-editor">
      <div className="admin-section-heading admin-artwork-heading"><AdminImage src={photo.image} alt="" /><div><span className="admin-eyebrow">Contenu de l’œuvre</span><h2>{photo.translations.fr.artist}</h2><p>{photo.photographer} · {photo.year} <span>Les modifications s’appliquent partout où cette œuvre apparaît.</span></p></div>{photo.seo && <button type="button" className="admin-button small admin-heading-seo" disabled={translating} onClick={() => onSeo(`artwork:${photo.id}`)}><Search size={14} />SEO</button>}</div>
      <TranslationTools key={photo.id} artwork={photo} onApply={applyTranslation} onBusy={translationBusy} />
      <fieldset className="admin-content-fields" disabled={translating}>
      <div className="admin-panel admin-language-fields">{[["fr", "Français"], ["en", "English"]].map(([language, label]) => <fieldset className="admin-fieldset" key={language}><legend>{label}</legend>{[["artist", "Artiste"], ["title", "Titre"], ["location", "Lieu"], ["description", "Description"]].map(([field, fieldLabel]) => <label className="admin-field" key={field}><span>{fieldLabel}</span>{field === "description" ? <textarea aria-label={`${fieldLabel} — ${label}`} value={photo.translations[language][field]} onChange={(event) => updateCopy(language, field, event.target.value)} rows={4} maxLength={6000} /> : <input aria-label={`${fieldLabel} — ${label}`} value={photo.translations[language][field]} onChange={(event) => updateCopy(language, field, event.target.value)} maxLength={field === "artist" ? 150 : 200} />}</label>)}</fieldset>)}</div>
      <ArtworkSpecsControls artwork={photo} onChange={updatePhoto} onCopy={updateCopy} editableEdition={document.schemaVersion >= 2} />
      <div className="admin-panel admin-media-panel">
        <div><div className="admin-crop-preview"><AdminImage src={photo.image} alt={`Recadrage de ${photo.translations.fr.artist}`} style={{ ...artworkImageStyle(photo), objectPosition: `${photo.crop.x}% ${photo.crop.y}%` }} /></div><div className="admin-image-dimensions">{photo.width} × {photo.height} px · Aperçu du recadrage à l’accueil</div></div>
        <div><h3>Photographie et cadrage</h3><p className="admin-note">Le remplacement de l’image s’applique partout. Le recadrage concerne les aperçus à l’accueil ; le tirage reste entier dans le musée.</p>
          <label className="admin-file-label" style={{ marginTop: 16 }}><Upload size={16} />{uploading ? "Importation…" : "Remplacer la photographie"}<input className="admin-file-input" type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={(event) => { upload(event.target.files?.[0]); event.target.value = ""; }} /></label>
          <p className="admin-note">JPEG, PNG ou WebP · 3 Mo maximum. Le fichier importé reste privé ; la publication crée une version d’affichage de 2 000 px maximum, sans métadonnées intégrées.</p>
          <div className="admin-crop-controls">{[["x", "Horizontal"], ["y", "Vertical"]].map(([axis, label]) => <label className="admin-field" key={axis}><span>{label} · {photo.crop[axis]} %</span><input type="range" aria-label={`Cadrage ${label.toLowerCase()}`} min="0" max="100" step="1" value={photo.crop[axis]} onChange={(event) => updatePhoto({ crop: { ...photo.crop, [axis]: Number(event.target.value) } })} /></label>)}</div>
          <button className="admin-button quiet small" type="button" onClick={() => updatePhoto({ crop: { x: 50, y: 50 } })}>Recentrer</button>
          <ImageAdjustmentsControls artwork={photo} onChange={updatePhoto} />
        </div>
      </div>
      <div className="admin-panel admin-order-panel"><h3>Deux parcours, deux ordres</h3><p className="admin-note">Réorganiser l’accueil ne change pas les murs du musée.</p><div className="admin-order-columns">
        <div><h4>Collection sur l’accueil</h4><OrderList label="la collection d’accueil" ids={document.home.content.find((section) => section.type === "Collection").props.artworkIds} artworks={document.artworks} onChange={(ids) => onChange((current) => ({ ...current, home: { ...current.home, content: current.home.content.map((section) => section.type === "Collection" ? { ...section, props: { ...section.props, artworkIds: ids } } : section) } }))} /></div>
        <div><h4>Parcours du musée</h4><OrderList label="le musée" ids={document.museum.artworkIds} artworks={document.artworks} onChange={(ids) => onChange((current) => ({ ...current, museum: { ...current.museum, artworkIds: ids } }))} /></div>
      </div></div>
      </fieldset>
    </div>
  </div>;
}


function DeploymentStatus({ release, error, busy, dirty, onRetry, onRefresh }) {
  if (!release?.deployment && !error) return null;
  const status = release?.deployment?.status;
  return <section className={`admin-deployment ${status || "failed"}`} aria-label="État de publication" aria-live="polite">
    <div className="admin-deployment-icon">{status === "pending" ? <LoaderCircle size={19} className="admin-spinner" /> : status === "live" ? <Check size={19} /> : <AlertCircle size={19} />}</div>
    <div><strong>{deploymentLabels[status] || "État de publication indisponible"}{release?.version && <span> · {versionLabel(release.version)}</span>}</strong><p>{error || release?.deployment?.message || (status === "pending" ? "La publication est enregistrée. L’état du site est vérifié automatiquement." : status === "live" ? "Le site public affiche cette version." : "La publication reste enregistrée ; le site public conserve sa version actuelle.")}</p></div>
    <div className="admin-actions">{["pending", "failed", "unconfigured"].includes(status) && <button className="admin-button small" type="button" disabled={busy || dirty} title={dirty ? "Enregistrez vos modifications avant de relancer" : undefined} onClick={onRetry}>Relancer le déploiement</button>}<button className="admin-button quiet small" type="button" disabled={busy} onClick={onRefresh}><RotateCcw size={14} />Vérifier</button></div>
  </section>;
}

export default function AdminApp() {
  const [owner, setOwner] = useState(null);
  const [initializing, setInitializing] = useState(true);
  const [document, setDocument] = useState(null);
  const [saved, setSaved] = useState("");
  const [revision, setRevision] = useState(0);
  const [versions, setVersions] = useState([]);
  const [release, setRelease] = useState(null);
  const [deploymentError, setDeploymentError] = useState("");
  const [tab, setTab] = useState("layout");
  const [pagesOpen, setPagesOpen] = useState(false);
  const [pageRoute, setPageRoute] = useState("/");
  const [previewRoute, setPreviewRoute] = useState("/");
  const [previewReturnTab, setPreviewReturnTab] = useState("layout");
  const [selectedArtwork, setSelectedArtwork] = useState("");
  const [selectedSeo, setSelectedSeo] = useState('page:home');
  const [selectedText, setSelectedText] = useState('page:about');
  const [focusRequest, setFocusRequest] = useState(null);
  const [busy, setBusy] = useState("");
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [loadedKey, setLoadedKey] = useState(0);
  const [translating, setTranslating] = useState(false);
  const [previewExpanded, setPreviewExpanded] = useState(false);
  const [previewNavigation, setPreviewNavigation] = useState(false);
  const [, setHistoryTick] = useState(0);
  const documentRef = useRef(document);
  documentRef.current = document;
  const past = useRef([]);
  const future = useRef([]);
  const confirmedExit = useRef(false);
  const editingBusy = Boolean(busy) || uploading || translating;
  const changeDocument = useCallback((update) => {
    const current = documentRef.current;
    const next = typeof update === "function" ? update(current) : update;
    if (serialize(next) === serialize(current)) return;
    past.current = [...past.current, current].slice(-60); future.current = [];
    documentRef.current = next; setDocument(next); setHistoryTick((tick) => tick + 1);
  }, []);
  const undo = useCallback(() => {
    if (!past.current.length) return;
    future.current = [documentRef.current, ...future.current];
    const previous = past.current.at(-1); past.current = past.current.slice(0, -1);
    documentRef.current = previous; setDocument(previous); setHistoryTick((tick) => tick + 1);
  }, []);
  const redo = useCallback(() => {
    if (!future.current.length) return;
    past.current = [...past.current, documentRef.current];
    const next = future.current[0]; future.current = future.current.slice(1);
    documentRef.current = next; setDocument(next); setHistoryTick((tick) => tick + 1);
  }, []);
  const dirty = document !== null && serialize(document) !== saved;
  const closeConfirm = useCallback(() => setConfirm(null), []);
  const openPage = (route) => {
    setFocusRequest(null);
    setPageRoute(route); setPreviewRoute(route); setPreviewExpanded(false);
    if (route === "/") setTab("layout");
    else { setPreviewReturnTab(null); setPreviewNavigation(true); setTab("preview"); }
    if (window.matchMedia("(max-width: 1000px)").matches) setPagesOpen(false);
  };
  const openPreview = () => { setPreviewReturnTab(tab); setPreviewRoute(tab === "layout" ? "/" : tab === 'seo' ? seoEntities(document).find(entity => entity.key === selectedSeo)?.path || '/' : tab === 'texts' ? textEntities(document).find(entity => entity.key === selectedText)?.path || '/' : tab === 'artworks' ? new URL((document.artworks.find(work => work.id === selectedArtwork) || document.artworks[0]).originalUrl).pathname : pageRoute); setTab("preview"); setPreviewNavigation(false); setPreviewExpanded(false); };
  const openTab = (next) => {
    setFocusRequest(null);
    if (next === "preview") { if (tab !== "preview") openPreview(); return; }
    setTab(next); setPreviewExpanded(false);
  };
  const openSeo = (key) => { setFocusRequest(null); setSelectedSeo(key); setTab('seo'); setPreviewExpanded(false); };
  const openText = (key) => { setFocusRequest(null); setSelectedText(key); setTab('texts'); setPreviewExpanded(false); };
  const previewEntity = (route) => { setPageRoute(route); setPreviewRoute(route); setPreviewReturnTab(tab); setTab('preview'); setPreviewExpanded(false); setPreviewNavigation(false); };

  const load = useCallback(async () => {
    const [draft, history, deployment] = await Promise.all([getDraft(), listVersions(), getDeployment()]);
    past.current = []; future.current = [];
    setDocument(draft.document); setSaved(serialize(draft.document)); setRevision(draft.revision); setVersions(history); setLoadedKey((key) => key + 1);
    setRelease(deployment); setDeploymentError("");
  }, []);

  useEffect(() => {
    let active = true;
    window.document.title = "Administration — Cut Off Gallery";
    refreshSession().then(async (record) => {
      if (!active || !record) return;
      await load(); if (active) setOwner(record);
    }).catch((failure) => { if (active) setNotice(failureNotice(failure)); }).finally(() => { if (active) setInitializing(false); });
    return () => { active = false; };
  }, [load]);

  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event) => { if (confirmedExit.current) return; event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [dirty]);

  useEffect(() => {
    if (!owner || release?.deployment?.status !== "pending") return;
    let active = true;
    let timer;
    const check = async () => {
      try {
        const result = await getDeployment();
        if (!active) return;
        setRelease(result); setDeploymentError("");
        if (result.deployment?.status !== "pending") return;
      } catch (failure) { if (active) { setDeploymentError(`La vérification n’a pas abouti. ${errorMessage(failure)}`); if (authDenied(failure)) { setNotice(failureNotice(failure)); return; } } }
      if (active) timer = setTimeout(check, 5000);
    };
    timer = setTimeout(check, 5000);
    return () => { active = false; clearTimeout(timer); };
  }, [owner, release?.deployment?.status]);

  const run = async (name, operation) => {
    setBusy(name); setNotice(null);
    try { await operation(); }
    catch (failure) { setNotice(failureNotice(failure)); }
    finally { setBusy(""); setConfirm(null); }
  };
  useEffect(() => {
    const keydown = (event) => {
      if (event.defaultPrevented || editingBusy || confirm || !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "z") return;
      if (event.target instanceof Element && event.target.closest("input,textarea,select,[contenteditable=true]")) return;
      event.preventDefault(); if (event.shiftKey) redo(); else undo();
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [editingBusy, confirm, undo, redo]);
  const save = () => {
    const prepared = prepareEditorDraft(document);
    const issue = draftIssue(prepared);
    if (issue) {
      setNotice({ error: true, validation: true, text: issue.message });
      if (issue.tab === 'seo' || issue.tab === 'texts') {
        if (issue.tab === 'seo') setSelectedSeo(issue.entityKey); else setSelectedText(issue.entityKey);
        setTab(issue.tab);
        setFocusRequest({ field: issue.field, at: Date.now() });
      } else if (issue.artworkId) {
        setSelectedArtwork(issue.artworkId); setTab("artworks");
        requestAnimationFrame(() => {
          const field = [...window.document.querySelectorAll("input,textarea")].find((input) => input.getAttribute("aria-label") === issue.field);
          field?.focus(); field?.scrollIntoView({ block: "center" });
        });
      }
      return;
    }
    return run("save", async () => {
    const result = await saveDraft(revision, prepared);
    setDocument(result.document); setSaved(serialize(result.document)); setRevision(result.revision);
    setNotice({ text: "Brouillon enregistré. Le site public n’a pas changé." });
    });
  };
  const doPublish = () => run("publish", async () => {
    const result = await publish(revision); await load();
    setRelease(result); setNotice({ text: releaseMessage(result, false, owner?.localPreview) });
  });
  const doRestore = (version) => run("restore", async () => {
    const result = await restoreVersion(version, revision); await load();
    setRelease(result); setNotice({ text: releaseMessage(result, true, owner?.localPreview) });
  });
  const doLogout = () => run("logout", async () => {
    // The editor already confirms discarding unsaved work before this action.
    confirmedExit.current = true;
    try { await logout(owner?.authProvider); }
    catch (failure) { confirmedExit.current = false; throw failure; }
    setOwner(null); setDocument(null); setSaved(""); setRelease(null); setConfirm(null); setNotice(null);
  });
  const checkDeployment = () => run("deployment", async () => { setRelease(await getDeployment()); setDeploymentError(""); });
  const retry = () => run("deployment", async () => { const result = await retryDeployment(revision); setRelease(result); setDeploymentError(""); if (result.revision !== undefined) setRevision(result.revision); setNotice({ text: releaseMessage(result, false, owner?.localPreview) }); });

  if (initializing) return <div className="gallery-admin admin-loading"><div className="admin-brand"><GalleryLogo /></div><p>Ouverture de votre espace…</p></div>;
  if (!owner || !document) return <LoginScreen initialError={notice?.error ? notice.text : ""} onLogin={async (email, password) => { const result = await login(email, password); await load(); confirmedExit.current = false; setOwner(result); setNotice(null); }} />;

  const currentVersion = release?.version;
  const orderedVersions = [...versions].sort((a, b) => new Date(b.createdAt || b.created || b.publishedAt).getTime() - new Date(a.createdAt || a.created || a.publishedAt).getTime());
  const versionName = (id) => `Version ${orderedVersions.length - orderedVersions.findIndex((version) => version.version === id)}`;
  const saveState = <span className={`admin-save-state${dirty ? " is-dirty" : ""}`} role="status">{busy === "save" ? <LoaderCircle size={14} className="admin-spinner" /> : dirty ? <span className="admin-unsaved-dot" /> : <Check size={14} />}{busy === "save" ? "Enregistrement…" : dirty ? "Non enregistré" : "Enregistré"}</span>;
  const historyActions = <div className="admin-history-actions"><button type="button" aria-label="Annuler la dernière modification" title="Annuler · ⌘Z" disabled={editingBusy || !past.current.length} onClick={undo}><Undo2 size={17} /></button><button type="button" aria-label="Rétablir la modification" title="Rétablir · ⇧⌘Z" disabled={editingBusy || !future.current.length} onClick={redo}><Redo2 size={17} /></button></div>;
  const saveAction = <button type="button" className="admin-button quiet admin-save-button" aria-label="Enregistrer le brouillon" disabled={editingBusy || !dirty} onClick={save}><Save size={15} /><span>Enregistrer</span></button>;
  const previewAction = <button type="button" className="admin-button admin-preview-button" aria-label={tab === "preview" ? previewReturnTab ? "Revenir à l’édition" : "Choisir une page" : "Aperçu"} disabled={editingBusy} onClick={() => { if (tab !== "preview") openPreview(); else if (previewReturnTab) setTab(previewReturnTab); else { setPreviewNavigation(true); setPagesOpen(true); } }}><Eye size={15} /><span>{tab === "preview" ? previewReturnTab ? "Retour" : "Pages" : "Aperçu"}</span></button>;
  const publishAction = <button type="button" className="admin-button primary" disabled={editingBusy || dirty} title={dirty ? "Enregistrez le brouillon avant de publier" : undefined} onClick={() => setConfirm({ type: "publish" })}>Publier</button>;
  return <div className={`gallery-admin admin-builder${tab === "preview" ? " is-previewing" : ""}${tab === "preview" && previewExpanded ? " is-preview-expanded" : ""}${tab === "preview" && !previewNavigation ? " is-preview-navigation-hidden" : ""}`}>
    <div className="admin-builder-shell" inert={Boolean(confirm)}>
      <header className={`admin-header${["layout", "preview"].includes(tab) ? " is-page-editor" : ""}`}>
        <h1 className="admin-sr-only">Éditeur Cut Off Gallery</h1>
        {["layout", "preview"].includes(tab) ? <>
          <div className="admin-page-header-left"><div className="admin-page-save-group">{saveAction}{saveState}</div>{previewAction}{historyActions}</div>
          <div className="admin-page-header-title"><strong>{tab === "preview" ? editorPage(previewRoute, document).name : "Accueil"}</strong></div>
          <div className="admin-header-actions">{publishAction}</div>
        </> : <>
          <div className="admin-header-identity"><a className="admin-brand admin-mobile-brand" href="/" target="_blank" rel="noreferrer" aria-label="Ouvrir le site public"><GalleryLogo /></a><span className="admin-project-label"><span>Site internet</span><ChevronRight size={13} /><strong>{{ artworks: 'Œuvres', seo: 'Référencement', texts: 'Textes', preview: 'Aperçu', versions: 'Historique' }[tab]}</strong></span></div>
          <div className="admin-header-center">{saveState}{historyActions}</div>
          <div className="admin-header-actions">{saveAction}{previewAction}{publishAction}</div>
        </>}
      </header>
      <div className="admin-editor-body">
        <EditorNavigation document={document} selectedSeo={selectedSeo} onSeo={openSeo} tab={tab} pagesOpen={pagesOpen} pageRoute={tab === "layout" ? "/" : previewRoute} busy={editingBusy} local={owner.localPreview} onTogglePages={() => setPagesOpen((open) => !open)} onPage={openPage} onTab={openTab} onLogout={() => dirty ? setConfirm({ type: "logout" }) : doLogout()} />
        <div className="admin-editor-content">
          {document.schemaVersion < 2 && <div className="admin-status" role="status"><span>Cette version utilise l’ancien catalogue. Mettez le brouillon à jour pour retrouver les huit œuvres, les entretiens et les réglages SEO. L’historique reste conservé.</span><button type="button" className="admin-button small" disabled={editingBusy} onClick={() => { changeDocument(migrateDraft(document)); setNotice({ text: 'Brouillon mis à jour. Relisez les contenus, puis enregistrez. Le site public ne change pas.' }); }}>Mettre à jour ce brouillon</button></div>}
          {(release?.deployment?.status !== "live" || deploymentError) && <DeploymentStatus release={release} error={deploymentError} busy={editingBusy} dirty={dirty} onRetry={retry} onRefresh={checkDeployment} />}
          {notice && <div className={`admin-status${notice.error ? " error" : ""}`} role={notice.error ? "alert" : "status"}>{notice.error ? <AlertCircle size={16} /> : <Check size={16} />}<span>{notice.text}{notice.auth && " Vos modifications restent dans cet onglet. Reconnectez-vous dans le nouvel onglet, puis revenez ici pour réessayer."}</span>{notice.auth ? <a className="admin-button small" href="/admin/login" target="_blank" rel="noopener noreferrer">Se reconnecter <ExternalLink size={13} /></a> : notice.error && !notice.validation && <button className="admin-button small" type="button" disabled={editingBusy} onClick={() => setConfirm({ type: "reload" })}>Recharger le brouillon</button>}<button type="button" aria-label="Fermer le message" onClick={() => setNotice(null)}><X size={16} /></button></div>}
          <main className={`admin-main is-${tab}`} id="admin-tab-panel" role="tabpanel" aria-labelledby={`admin-tab-${tab}`}>
            <fieldset className="admin-workspace-fieldset" disabled={Boolean(busy) || uploading} inert={Boolean(busy) || uploading}>
              {tab === "artworks" && <ArtworkEditor document={document} revision={revision} onRevision={setRevision} onChange={changeDocument} onError={(failure) => setNotice(failureNotice(failure))} onUploading={setUploading} onTranslating={setTranslating} selectedId={selectedArtwork} onSelect={setSelectedArtwork} onSeo={openSeo} />}
              {tab === 'seo' && <SeoEditor document={document} selectedKey={selectedSeo} onSelect={setSelectedSeo} onChange={changeDocument} onPreview={previewEntity} onTranslating={setTranslating} busy={editingBusy} focusRequest={focusRequest} />}
              {tab === 'texts' && <EditorialEditor document={document} selectedKey={selectedText} onSelect={setSelectedText} onChange={changeDocument} onPreview={previewEntity} onSeo={openSeo} focusRequest={focusRequest} />}
              {tab === "layout" && <LayoutEditor key={loadedKey} document={document} onChange={changeDocument} onEditArtworks={() => setTab("artworks")} onUndo={undo} onRedo={redo} historyDisabled={editingBusy || Boolean(confirm)} />}
              {tab === "preview" && <div className="admin-preview-workspace"><PageEditingNote document={document} route={previewRoute} onArtworks={() => setTab("artworks")} onSeo={() => openSeo(seoKeyForRoute(document, previewRoute))} onText={openText} /><DraftPreview document={document} revision={revision} dirty={dirty} route={previewRoute} onRouteChange={(route) => { setPreviewRoute(route); setPageRoute(route); }} expanded={previewExpanded} onExpand={setPreviewExpanded} navigationOpen={previewNavigation} onNavigationToggle={() => setPreviewNavigation((open) => !open)} /></div>}
              {tab === "versions" && <div className="admin-history-page"><div className="admin-section-heading"><div><span className="admin-eyebrow">Historique du site</span><h2>Vos publications</h2><p>Retrouvez vos textes, photographies et mises en page dans chaque version.</p></div><button type="button" className="admin-button" onClick={() => run("history", async () => setVersions(await listVersions()))}><RotateCcw size={15} />Actualiser</button></div><div className="admin-version-list">{orderedVersions.length ? orderedVersions.map((version, index) => <article className="admin-version-card" key={version.id || version.version}><div><h3>Version {orderedVersions.length - index}{version.version === currentVersion && <span className="admin-version-badge">{owner.localPreview ? "Aperçu local actuel" : release?.deployment?.status === "live" ? "En ligne" : "Dernière publication"}</span>}</h3><p>{dateLabel(version.createdAt || version.created || version.publishedAt)}{version.restoredFrom ? " · Version restaurée" : ""}</p></div><button type="button" className="admin-button" disabled={editingBusy || dirty || version.version === currentVersion} onClick={() => setConfirm({ type: "restore", version: version.version })}><RotateCcw size={15} />Restaurer cette version</button></article>) : <div className="admin-panel admin-empty">Vos publications apparaîtront ici.</div>}</div>{dirty && <p className="admin-note">Enregistrez ou annulez vos modifications avant de restaurer une version.</p>}</div>}
            </fieldset>
          </main>
          <footer className="admin-editor-statusbar"><span><span className="admin-status-dot" />{owner.localPreview ? "Aperçu local" : "Espace propriétaire"}</span><span>{tab === "layout" ? "Sélectionnez une section pour la modifier" : tab === "artworks" ? "Contenu partagé dans toute la galerie" : tab === 'seo' ? 'Réglages publiés avec les contenus de la page' : tab === 'texts' ? 'Textes en français et en anglais' : tab === "preview" ? "Aperçu du brouillon enregistré" : "Chaque publication reste disponible"}</span>{dirty && <button type="button" disabled={editingBusy} onClick={() => setConfirm({ type: "discard" })}>Annuler les modifications</button>}</footer>
        </div>
      </div>
    </div>
    {confirm?.type === "publish" && <Confirmation title={owner.localPreview ? "Publier dans le site local ?" : "Publier ce brouillon ?"} actionLabel={owner.localPreview ? "Publier localement" : "Publier maintenant"} onCancel={closeConfirm} busy={Boolean(busy)} onConfirm={doPublish}>{owner.localPreview ? "Cette version sera visible sur le site local et conservée dans l’historique. Le site en ligne ne change pas. Vous pourrez restaurer la version précédente." : "Cette révision sera enregistrée dans l’historique, puis envoyée au déploiement. Le site public changera uniquement lorsque le déploiement sera terminé. La version actuelle restera disponible."}</Confirmation>}
    {confirm?.type === "restore" && <Confirmation title={`Restaurer ${versionName(confirm.version).toLowerCase()} ?`} actionLabel={owner.localPreview ? "Restaurer localement" : "Restaurer et publier"} onCancel={closeConfirm} busy={Boolean(busy)} onConfirm={() => doRestore(confirm.version)}>{owner.localPreview ? "Cette version remplacera le brouillon et le site local. Les autres versions restent dans l’historique. Le site en ligne ne change pas." : "Cette version remplacera le brouillon et créera une nouvelle publication. Le site public changera à la fin du déploiement ; l’historique sera conservé."}</Confirmation>}
    {["discard", "reload"].includes(confirm?.type) && <Confirmation title="Recharger le brouillon enregistré ?" actionLabel="Recharger le brouillon" onCancel={closeConfirm} busy={Boolean(busy)} onConfirm={() => run("reload", load)}>Les modifications non enregistrées dans cette fenêtre seront abandonnées. Le site public restera inchangé.</Confirmation>}
    {confirm?.type === "logout" && <Confirmation title="Quitter sans enregistrer ?" actionLabel="Se déconnecter" onCancel={closeConfirm} busy={Boolean(busy)} onConfirm={doLogout}>Vos modifications non enregistrées seront perdues. Le dernier brouillon enregistré restera disponible à votre prochaine connexion.</Confirmation>}
  </div>;
}
