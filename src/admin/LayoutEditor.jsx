import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ChevronRight, LockKeyhole, Monitor, MousePointer2, PanelLeftClose, PanelLeftOpen, Pencil, SlidersHorizontal, Smartphone, X } from "lucide-react";
import { Puck, usePuck } from "@puckeditor/core";
import HomePage, { HomeSection } from "../components/HomePage.jsx";
import SiteHeader from "../components/SiteHeader.jsx";
import { useLanguage } from "../i18n.jsx";
import "@puckeditor/core/puck.css";
import "./layout-editor.css";

const labels = { Hero: "Diaporama", Marquee: "Bandeau d’édition", Collection: "Collection", Introduction: "Présentation" };
const permissions = { insert: false, delete: false, duplicate: false, drag: true, edit: true };
const dictionary = {
  "action-drag": "Glisser pour déplacer", "action-selectparent": "Sélectionner la section parente",
  "label-page": "Page", "label-component": "Section", "outline-empty": "Aucune section",
  "outline-item-collapse": "Replier", "outline-item-expand": "Déplier", "outline-header-title": "Sections",
  "outline-header-collapseall": "Tout replier", "field-readonly": "Lecture seule", "loader-loading": "Chargement",
};
const cleanHome = (home) => ({ root: { props: {} }, content: home.content.map(({ type, props }) => ({ type, props })) });

function CanvasPage({ children, document }) {
  const footerDocument = useMemo(() => ({ ...document, home: { ...document.home, content: [] } }), [document]);
  return <div className="site-shell home-mode gallery-canvas-page">
    <div className="gallery-canvas-fixed" role="group" aria-label="En-tête partagé, non modifiable ici" title="En-tête partagé · non modifiable ici"><div inert><SiteHeader view="home" onNavigate={() => {}} onInquire={() => {}} /></div><span className="gallery-fixed-badge" aria-hidden="true"><LockKeyhole size={12} />En-tête partagé · non modifiable ici</span></div>
    <main className="home-page">{children}</main>
    <div className="gallery-canvas-fixed" role="group" aria-label="Pied de page partagé, non modifiable ici" title="Pied de page partagé · non modifiable ici"><div inert><HomePage document={footerDocument} reducedMotion /></div><span className="gallery-fixed-badge" aria-hidden="true"><LockKeyhole size={12} />Pied de page partagé · non modifiable ici</span></div>
  </div>;
}

function SectionActions({ dragHandle, onEdit }) {
  const { appState, selectedItem, dispatch } = usePuck();
  const blocks = appState.data.content;
  const index = blocks.findIndex((block) => block.props.id === selectedItem?.props.id);
  const move = (direction) => {
    const next = index + direction;
    if (index < 0 || next < 0 || next >= blocks.length) return;
    const content = [...blocks];
    [content[index], content[next]] = [content[next], content[index]];
    dispatch({ type: "setData", data: { ...appState.data, content } });
    dispatch({ type: "setUi", ui: { itemSelector: { index: next } } });
  };
  return <div className="gallery-section-actions" onClick={(event) => event.stopPropagation()}>
    <button className="gallery-section-edit" type="button" onClick={onEdit}><Pencil size={15} />Modifier la section</button>
    <button type="button" aria-label="Monter cette section" disabled={index <= 0} onClick={() => move(-1)}><ArrowUp size={17} /></button>
    <button type="button" aria-label="Descendre cette section" disabled={index === blocks.length - 1} onClick={() => move(1)}><ArrowDown size={17} /></button>
    <span className="gallery-section-drag">{dragHandle}</span>
  </div>;
}

function BuilderWorkspace({ document, lastEmitted, onEditArtworks, rightOpen, setRightOpen, onUndo, onRedo, historyDisabled }) {
  const { appState, selectedItem, dispatch } = usePuck();
  const { language, setLanguage } = useLanguage();
  const [device, setDevice] = useState("desktop");
  const [zoomMode, setZoomMode] = useState("fit");
  const [leftOpen, setLeftOpen] = useState(false);
  const [size, setSize] = useState({ width: 800, height: 740 });
  const stage = useRef(null);
  const inspector = useRef(null);
  const width = device === "mobile" ? 390 : 1280;
  // ResizeObserver measures the stage's content box, with its padding already removed.
  const scale = zoomMode === "fit" ? Math.max(.2, Math.min(1, size.width / width)) : Number(zoomMode) / 100;
  const height = Math.max(550, size.height / scale);
  const selectedId = selectedItem?.props.id;
  const blocks = appState.data.content;
  const selectedIndex = blocks.findIndex((section) => section.props.id === selectedId);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
    if (stage.current) observer.observe(stage.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!onUndo || !onRedo) return;
    const historyKey = (event) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      // Puck has its own document-level history. Keep one app history for
      // section changes, and preserve native undo while typing in a field.
      event.stopImmediatePropagation();
      if (historyDisabled) { event.preventDefault(); return; }
      if (event.target?.closest?.('input,textarea,select,[contenteditable="true"]')) return;
      event.preventDefault();
      if (key === "y" || event.shiftKey) onRedo(); else onUndo();
    };
    let frame;
    let frameWindow;
    const bindFrame = () => {
      frameWindow = frame?.contentWindow;
      frameWindow?.addEventListener("keydown", historyKey, true);
    };
    const disconnectFrame = () => {
      frameWindow?.removeEventListener("keydown", historyKey, true);
      frame?.removeEventListener("load", bindFrame);
    };
    const connectFrame = () => {
      const next = stage.current?.querySelector("iframe");
      if (next === frame) return;
      disconnectFrame(); frame = next;
      bindFrame(); frame?.addEventListener("load", bindFrame);
    };
    const observer = new MutationObserver(connectFrame);
    observer.observe(stage.current, { childList: true, subtree: true });
    window.addEventListener("keydown", historyKey, true);
    connectFrame();
    return () => {
      observer.disconnect(); disconnectFrame();
      window.removeEventListener("keydown", historyKey, true);
    };
  }, [onUndo, onRedo, historyDisabled]);
  // Puck owns the canvas while editing. External undo/restore must also update it.
  useEffect(() => {
    const next = JSON.stringify(document.home);
    if (next !== lastEmitted.current) {
      lastEmitted.current = next;
      const nextIndex = document.home.content.findIndex((section) => section.props.id === selectedItem?.props.id);
      dispatch({ type: "setData", data: document.home, recordHistory: false });
      // Undoing a move should keep the same section selected at its new index.
      if (nextIndex >= 0) dispatch({ type: "setUi", ui: { itemSelector: { index: nextIndex } } });
    }
  }, [document.home, dispatch, lastEmitted, selectedItem?.props.id]);
  useEffect(() => {
    if (!selectedId) return;
    stage.current?.querySelector("iframe")?.contentDocument?.querySelector(`[data-gallery-section="${selectedId}"]`)?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [selectedId]);
  useEffect(() => {
    if (!rightOpen) return;
    const frame = stage.current?.querySelector("iframe");
    const frameWindow = frame?.contentWindow;
    const previousFocus = window.document.activeElement === frame ? frame.contentDocument?.activeElement : window.document.activeElement;
    const focus = requestAnimationFrame(() => inspector.current?.querySelector("button")?.focus());
    const close = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setRightOpen(false);
    };
    const bindFrame = () => frame?.contentWindow?.addEventListener("keydown", close, true);
    window.addEventListener("keydown", close, true);
    frameWindow?.addEventListener("keydown", close, true);
    frame?.addEventListener("load", bindFrame);
    return () => {
      cancelAnimationFrame(focus);
      window.removeEventListener("keydown", close, true);
      frameWindow?.removeEventListener("keydown", close, true);
      frame?.removeEventListener("load", bindFrame);
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [rightOpen, setRightOpen]);
  const updateProps = (changes) => dispatch({ type: "setData", data: (data) => ({ ...data, content: data.content.map((section) => section.props.id === selectedId ? { ...section, props: { ...section.props, ...changes } } : section) }) });
  const moveSection = (step) => {
    const nextIndex = selectedIndex + step;
    if (selectedIndex < 0 || nextIndex < 0 || nextIndex >= blocks.length) return;
    const content = [...blocks]; [content[selectedIndex], content[nextIndex]] = [content[nextIndex], content[selectedIndex]];
    dispatch({ type: "setData", data: { ...appState.data, content } });
    dispatch({ type: "setUi", ui: { itemSelector: { index: nextIndex } } });
  };
  const moveArtwork = (index, step) => {
    const artworkIds = [...selectedItem.props.artworkIds];
    [artworkIds[index], artworkIds[index + step]] = [artworkIds[index + step], artworkIds[index]];
    updateProps({ artworkIds });
  };
  const artworkNames = Object.fromEntries(document.artworks.map((work) => [work.id, work.translations[language].artist]));
  artworkNames["justice-home"] = "Justice";
  return <div className={`gallery-layout-builder${leftOpen ? "" : " hide-sections"}${rightOpen ? "" : " hide-inspector"}`}>
    <div className="gallery-layout-toolbar">
      <div className="gallery-layout-breadcrumb"><strong>Accueil</strong><span>Page principale</span></div>
      <div className="gallery-device-controls" aria-label="Format du canevas">
        <button type="button" aria-label="Modifier la version ordinateur" aria-pressed={device === "desktop"} onClick={() => setDevice("desktop")}><Monitor size={17} /></button>
        <button type="button" aria-label="Modifier la version mobile" aria-pressed={device === "mobile"} onClick={() => setDevice("mobile")}><Smartphone size={16} /></button>
      </div>
      <div className="gallery-layout-tools">
        <select aria-label="Langue du canevas" value={language} onChange={(event) => setLanguage(event.target.value)}><option value="fr">FR</option><option value="en">EN</option></select>
        <select aria-label="Zoom du canevas" value={zoomMode} onChange={(event) => setZoomMode(event.target.value)}><option value="fit">Ajuster · {Math.round(scale * 100)} %</option><option value="50">50 %</option><option value="75">75 %</option><option value="100">100 %</option></select>
        <button className="gallery-sections-toggle" type="button" aria-label={leftOpen ? "Masquer les sections" : "Afficher les sections"} aria-expanded={leftOpen} aria-controls="gallery-section-outline" onClick={() => setLeftOpen(!leftOpen)}>{leftOpen ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}<span>Sections</span></button>
        <button className="gallery-settings-toggle" type="button" aria-label={rightOpen ? "Fermer les réglages de la section" : "Modifier la section sélectionnée"} aria-expanded={rightOpen} disabled={!selectedItem} onClick={() => setRightOpen(!rightOpen)}><SlidersHorizontal size={16} /></button>
      </div>
    </div>
    <aside className="gallery-layout-sections" id="gallery-section-outline" hidden={!leftOpen}>
      <div className="gallery-panel-title"><h2>Accueil</h2><span>{blocks.length} sections</span></div>
      <p className="gallery-section-list-label">CONTENU DE LA PAGE</p>
      <div className="gallery-fixed-row"><LockKeyhole size={13} /><span>En-tête</span><small>Partagé</small></div>
      <div className="gallery-section-outline"><Puck.Outline /></div>
      <div className="gallery-fixed-row"><LockKeyhole size={13} /><span>Pied de page</span><small>Partagé</small></div>
      <div className="gallery-panel-help"><MousePointer2 size={16} /><p>Faites glisser les sections pour les réorganiser. Cliquez sur une section pour la modifier.</p></div>
    </aside>
    <div className="gallery-layout-stage" ref={stage}>
      <div className="gallery-canvas-frame" style={{ width: width * scale, height: height * scale }}>
        <div className="gallery-canvas-size" style={{ width, height, transform: `scale(${scale})` }}><Puck.Preview id="gallery-layout-preview" /></div>
      </div>
    </div>
    <aside ref={inspector} className="gallery-layout-inspector" aria-label="Réglages de la section" hidden={!rightOpen}>
      <div className="gallery-inspector-title"><div><small>MODIFIER LA SECTION</small><h2>{selectedItem ? labels[selectedItem.type] : "Réglages"}</h2></div><button type="button" aria-label="Fermer le panneau de section" onClick={() => setRightOpen(false)}><X size={19} /></button></div>
      {selectedItem ? <>
        {selectedItem.type === "Collection" && <div className="gallery-inspector-group"><h4>Disposition</h4><div className="gallery-grid-presets">{[1, 2, 3].map((columns) => <button type="button" key={columns} aria-label={`${columns} ${columns === 1 ? "colonne" : "colonnes"}`} aria-pressed={selectedItem.props.columns === columns} onClick={() => updateProps({ columns })}><span className="gallery-grid-example" style={{ gridTemplateColumns: `repeat(${columns},1fr)` }}>{Array.from({ length: columns * 2 }, (_, index) => <i key={index} />)}</span><span>{columns} {columns === 1 ? "colonne" : "colonnes"}</span></button>)}</div><p>La grille s’adapte automatiquement sur mobile.</p></div>}
        {selectedItem.type === "Introduction" && <div className="gallery-inspector-group gallery-intro-fields"><h4>Texte de présentation</h4><Puck.Fields /></div>}
        {selectedItem.props.artworkIds && <div className="gallery-inspector-group"><div className="gallery-group-heading"><h4>{selectedItem.type === "Hero" ? "Ordre du diaporama" : "Ordre des œuvres"}</h4><span>{selectedItem.props.artworkIds.length}</span></div><ol className="gallery-artwork-order">{selectedItem.props.artworkIds.map((id, index) => {
          const work = document.artworks.find((item) => item.id === id);
          return <li key={id}><img src={work?.image || "/home/justice.jpg"} alt="" /><span>{artworkNames[id]}{id === "daft-punk-untitled" ? " · Sans titre" : ""}</span><div><button type="button" aria-label={`Monter ${artworkNames[id]} dans cette section`} disabled={index === 0} onClick={() => moveArtwork(index, -1)}><ArrowUp size={12} /></button><button type="button" aria-label={`Descendre ${artworkNames[id]} dans cette section`} disabled={index === selectedItem.props.artworkIds.length - 1} onClick={() => moveArtwork(index, 1)}><ArrowDown size={12} /></button></div></li>;
        })}</ol>{onEditArtworks && <button className="gallery-content-link" type="button" onClick={onEditArtworks}>Modifier les textes et les images<ChevronRight size={14} /></button>}<p>Ce réglage concerne l’accueil. Le parcours du musée reste indépendant.</p></div>}
        {selectedItem.type === "Marquee" && <div className="gallery-inspector-group"><h4>Un repère de la galerie</h4><p>Le bandeau conserve son texte, sa typographie et son animation. Vous pouvez déplacer cette section dans la page.</p></div>}
        <div className="gallery-inspector-group"><div className="gallery-group-heading"><h4>Position sur la page</h4><span>{selectedIndex + 1} / {blocks.length}</span></div><div className="gallery-section-position"><button type="button" disabled={selectedIndex <= 0} aria-label={`Monter la section ${labels[selectedItem.type]}`} onClick={() => moveSection(-1)}><ArrowUp size={15} />Monter</button><button type="button" disabled={selectedIndex === blocks.length - 1} aria-label={`Descendre la section ${labels[selectedItem.type]}`} onClick={() => moveSection(1)}><ArrowDown size={15} />Descendre</button></div></div>
      </> : <div className="gallery-inspector-empty"><MousePointer2 size={30} strokeWidth={1.3} /><h3>Choisissez une section</h3><p>Cliquez dans la page ou dans la liste pour afficher ses réglages.</p></div>}
    </aside>
  </div>;
}

export default function LayoutEditor({ document, onChange, onEditArtworks, onUndo, onRedo, historyDisabled = false }) {
  const [rightOpen, setRightOpen] = useState(false);
  const lastEmitted = useRef(JSON.stringify(document.home));
  const overrides = useMemo(() => ({ actionBar: (props) => <SectionActions {...props} onEdit={() => setRightOpen(true)} /> }), []);
  const config = useMemo(() => ({
    root: { fields: {}, render: ({ children }) => <CanvasPage document={document}>{children}</CanvasPage> },
    components: Object.fromEntries(Object.entries(labels).map(([type, label]) => [type, {
      label, permissions,
      fields: type === "Introduction" ? { fr: { type: "textarea", label: "Français" }, en: { type: "textarea", label: "English" } } : {},
      render: (props) => <div data-gallery-section={props.id}><HomeSection type={type} sectionProps={props} document={document} editing /></div>,
    }])),
  }), [document]);
  const update = (home) => {
    const nextHome = cleanHome(home);
    const serialized = JSON.stringify(nextHome);
    lastEmitted.current = serialized;
    onChange((current) => JSON.stringify(current.home) === serialized ? current : { ...current, home: nextHome });
  };
  return <Puck config={config} data={document.home} onChange={update} permissions={permissions} dictionary={dictionary} overrides={overrides} iframe={{ enabled: true, waitForStyles: true, syncHostStyles: true }} dnd={{ enableDragHandle: true }} ui={{ itemSelector: { index: 0 } }}>
    <BuilderWorkspace document={document} lastEmitted={lastEmitted} onEditArtworks={onEditArtworks} rightOpen={rightOpen} setRightOpen={setRightOpen} onUndo={onUndo} onRedo={onRedo} historyDisabled={historyDisabled} />
  </Puck>;
}
