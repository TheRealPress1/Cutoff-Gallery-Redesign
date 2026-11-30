import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, LoaderCircle, Maximize2, Monitor, PanelLeft, RotateCcw, Smartphone, X } from "lucide-react";
import { pageOptions } from './editor-content.js';
import { normalizePreviewRoute, frameRoute, draftPreviewUrl } from './preview-routes.js';
function navigateFrame(frameWindow, route) {
  frameWindow.dispatchEvent(new frameWindow.CustomEvent('gallery:navigate', { detail: { path: route } }));
}

export default function DraftPreview({ document, revision, dirty, expanded, onExpand, navigationOpen, onNavigationToggle, route: controlledRoute, onRouteChange }) {
  const normalizeRoute = value => normalizePreviewRoute(value, document);
  const pages = pageOptions(document);
  const [viewport, setViewport] = useState("desktop");
  const [localRoute, setLocalRoute] = useState("/");
  const route = normalizeRoute(controlledRoute ?? localRoute);
  const [refresh, setRefresh] = useState(0);
  const [loadState, setLoadState] = useState({ status: "loading", message: "" });
  const [size, setSize] = useState({ width: 1280, height: 800 });
  const stage = useRef(null);
  const iframe = useRef(null);
  const expandButton = useRef(null);
  const closeButton = useRef(null);
  const frameCleanup = useRef(() => {});
  const ready = useRef(false);
  const frameTimeout = useRef(null);
  const latest = useRef(null);
  const language = useRef('fr');
  const width = viewport === "mobile" ? 390 : Math.max(1280, size.width);
  const scale = Math.min(1, size.width / width);
  const height = size.height / scale;
  // Route changes stay within the existing document, preserving the gallery's
  // history and dialogs. Only a saved revision or explicit refresh reloads it.
  const source = useMemo(() => draftPreviewUrl(route, language.current), [revision, refresh]);

  const changeRoute = useCallback((next) => {
    const value = normalizeRoute(next);
    setLocalRoute(value);
    onRouteChange?.(value);
  }, [onRouteChange, document]);
  const exitExpanded = useCallback(() => {
    onExpand(false);
    requestAnimationFrame(() => expandButton.current?.focus());
  }, [onExpand]);
  latest.current = { route, changeRoute, expanded, exitExpanded, normalizeRoute };

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width && entry.contentRect.height) setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, []);

  const escape = useCallback((event) => {
    let dialogOpen = false;
    try { dialogOpen = Boolean(iframe.current?.contentDocument?.querySelector('[aria-modal="true"]')); } catch { /* A failed document can still be closed. */ }
    if (latest.current.expanded && event.key === "Escape" && !event.defaultPrevented && !dialogOpen) latest.current.exitExpanded();
  }, []);
  useEffect(() => {
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [escape]);
  useEffect(() => { if (expanded) closeButton.current?.focus(); }, [expanded]);

  useEffect(() => {
    ready.current = false;
    setLoadState({ status: "loading", message: "" });
    frameTimeout.current = setTimeout(() => {
      if (!ready.current) setLoadState({ status: "error", message: "L’aperçu ne répond pas. Vérifiez la connexion, puis réessayez." });
    }, 30000);
    return () => { clearTimeout(frameTimeout.current); frameCleanup.current(); };
  }, [revision, refresh]);

  const connectFrame = useCallback(() => {
    frameCleanup.current();
    const element = iframe.current;
    if (!element) return;
    try {
      const frameWindow = element.contentWindow;
      const frameDocument = element.contentDocument;
      if (!frameDocument?.documentElement || frameWindow.location.origin !== window.location.origin) throw new Error("Aperçu indisponible");
      const syncRoute = () => {
        if (!ready.current) return;
        language.current = new URLSearchParams(frameWindow.location.search).get('lang') === 'en' ? 'en' : 'fr';
        const next = latest.current.normalizeRoute(frameRoute(frameWindow.location));
        if (next !== latest.current.route) latest.current.changeRoute(next);
      };
      const inspect = () => {
        const failure = frameDocument.querySelector('.content-status[role="alert"]');
        if (failure) {
          clearTimeout(frameTimeout.current);
          setLoadState({ status: "error", message: failure.querySelector("p")?.textContent || "Le brouillon n’a pas pu être chargé." });
        } else if (frameDocument.querySelector('.site-shell[data-content-preview="draft"][data-navigation-ready="true"]')) {
          clearTimeout(frameTimeout.current);
          if (!ready.current) {
            ready.current = true;
            setLoadState({ status: "ready", message: "" });
            if (latest.current.normalizeRoute(frameRoute(frameWindow.location)) !== latest.current.route) navigateFrame(frameWindow, latest.current.route);
          } else syncRoute();
        }
      };
      // The gallery uses pushState internally, which does not emit hashchange.
      // Its title changes on every page/profile change; observe that as well.
      const titleObserver = new MutationObserver(syncRoute);
      titleObserver.observe(frameDocument.head, { childList: true, subtree: true, characterData: true });
      const contentObserver = new MutationObserver(inspect);
      contentObserver.observe(frameDocument.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-navigation-ready'] });
      frameWindow.addEventListener("hashchange", syncRoute);
      frameWindow.addEventListener("popstate", syncRoute);
      frameWindow.addEventListener('gallery:routechange', syncRoute);
      frameWindow.addEventListener("keydown", escape);
      frameCleanup.current = () => {
        titleObserver.disconnect(); contentObserver.disconnect();
        frameWindow.removeEventListener("hashchange", syncRoute);
        frameWindow.removeEventListener("popstate", syncRoute);
        frameWindow.removeEventListener('gallery:routechange', syncRoute);
        frameWindow.removeEventListener("keydown", escape);
      };
      inspect();
    } catch {
      clearTimeout(frameTimeout.current);
      setLoadState({ status: "error", message: "L’aperçu n’a pas pu être ouvert. Réessayez pour retrouver le brouillon enregistré." });
    }
  }, [escape]);

  useEffect(() => {
    if (!ready.current) return;
    try {
      const frameWindow = iframe.current?.contentWindow;
      if (frameWindow && latest.current.normalizeRoute(frameRoute(frameWindow.location)) !== route) navigateFrame(frameWindow, route);
    } catch { /* The visible retry action handles a failed frame. */ }
  }, [route]);
  const retry = () => setRefresh((value) => value + 1);
  const needsSignIn = /connect|session|auth|accès|autoris/i.test(loadState.message);

  return <div className="admin-draft-preview">
    <div className="admin-preview-controls">
      <div className="admin-preview-page-controls">
        <button type="button" className="admin-preview-icon" aria-label={navigationOpen ? "Masquer la navigation" : "Afficher la navigation"} title="Navigation du site" aria-expanded={navigationOpen} aria-controls="admin-site-navigation" onClick={onNavigationToggle}><PanelLeft size={18} /></button>
        <select aria-label="Page à prévisualiser" value={route} onChange={(event) => changeRoute(event.target.value)}>{pages.map((page) => <option key={page.route} value={page.route}>{page.label}</option>)}{route === '/photographes' && <option value="/photographes">Photographes</option>}</select>
      </div>
      <div className="admin-segment" aria-label="Format de l’aperçu">
        <button type="button" aria-label="Aperçu ordinateur" title="Ordinateur" aria-pressed={viewport === "desktop"} onClick={() => setViewport("desktop")}><Monitor size={18} /></button>
        <button type="button" aria-label="Aperçu mobile · 390 px" title="Mobile · 390 px" aria-pressed={viewport === "mobile"} onClick={() => setViewport("mobile")}><Smartphone size={17} /></button>
      </div>
      <div className="admin-preview-actions">
        <button type="button" className="admin-preview-icon" aria-label="Actualiser l’aperçu" title="Actualiser l’aperçu" onClick={retry}><RotateCcw size={17} /></button>
        <button ref={expandButton} type="button" className="admin-preview-icon" aria-label="Aperçu plein écran" title="Aperçu plein écran" onClick={() => onExpand(true)}><Maximize2 size={17} /></button>
      </div>
    </div>
    {dirty && !expanded && <p className="admin-preview-unsaved" role="status">L’aperçu affiche le dernier brouillon enregistré. Enregistrez vos changements pour les voir ici.</p>}
    <div ref={stage} className={`admin-preview-stage${viewport === "mobile" ? " is-mobile" : ""}`} aria-busy={loadState.status === "loading"}>
      <div className="admin-preview-frame" style={{ width: width * scale, height: size.height }}>
        <iframe ref={iframe} key={`${revision}-${refresh}`} title="Aperçu privé du brouillon" src={source} aria-hidden={loadState.status !== "ready" || undefined} onLoad={connectFrame} onError={() => setLoadState({ status: "error", message: "L’aperçu n’a pas pu être chargé. Réessayez." })} style={{ width, height, transform: `scale(${scale})`, visibility: loadState.status === "ready" ? "visible" : "hidden" }} />
      </div>
      {loadState.status !== "ready" && <div className={`admin-preview-feedback${loadState.status === "error" ? " is-error" : ""}`} role={loadState.status === "error" ? "alert" : "status"}>
        {loadState.status === "error" ? <AlertCircle size={24} /> : <LoaderCircle size={24} className="admin-spinner" />}
        <p>{loadState.status === "error" ? loadState.message : "Ouverture de l’aperçu…"}</p>
        {loadState.status === "error" && <button type="button" className="admin-button" onClick={retry}><RotateCcw size={15} />Réessayer</button>}
        {loadState.status === "error" && needsSignIn && <a href="/admin" target="_top" className="admin-preview-sign-in">Revenir à l’espace propriétaire</a>}
      </div>}
    </div>
    {expanded && <button ref={closeButton} type="button" className="admin-preview-exit" aria-label="Quitter le plein écran" title="Quitter le plein écran · Échap" onClick={exitExpanded}><X size={21} /></button>}
  </div>;
}
