import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [language, updateLanguage] = useState(() => new URLSearchParams(window.location.search).get('lang') === 'en' || window.location.hostname === 'en.cutoffgallery.art' || document.documentElement.lang === 'en' ? 'en' : 'fr');
  const setLanguage = useCallback((next) => {
    if (!['fr', 'en'].includes(next)) return;
    const url = new URL(window.location.href);
    if (['cutoffgallery.art', 'en.cutoffgallery.art'].includes(url.hostname) && url.searchParams.get('preview') !== 'draft') {
      url.hostname = next === 'en' ? 'en.cutoffgallery.art' : 'cutoffgallery.art';
      url.searchParams.delete('lang');
      window.location.assign(url.href);
      return;
    }
    url.searchParams.set('lang', next);
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    updateLanguage(next);
    window.dispatchEvent(new CustomEvent('gallery:routechange', { detail: { path: url.pathname } }));
  }, []);
  const t = useCallback((fr, en) => language === "fr" ? fr : en, [language]);
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language, t]);
  const value = useMemo(() => ({ language, setLanguage, t }), [language, t]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const value = useContext(LanguageContext);
  if (!value) throw new Error("LanguageProvider is required.");
  return value;
}
