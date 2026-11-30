import { useEffect } from 'react';

export function useValidationFocus(request, setLanguage) {
  useEffect(() => {
    if (!request?.field) return;
    setLanguage(request.field.endsWith('English') ? 'en' : 'fr');
    let second;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        const field = [...document.querySelectorAll('input,textarea')].find(element => element.getAttribute('aria-label') === request.field);
        field?.focus(); field?.scrollIntoView({ block: 'center' });
      });
    });
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); };
  }, [request, setLanguage]);
}
