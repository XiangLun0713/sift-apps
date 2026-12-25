import { useEffect } from 'react';
import { api } from '../api';

/** Links inside descriptions open in the browser, never in this window. */
export function useLinks(say: (m: unknown) => void) {
  useEffect(() => {
    const click = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest('a') : null;
      if (a) {
        e.preventDefault();
        if (a.protocol === 'https:') api.browse(a.href).catch(say);
      }
      // A clicked button must not swallow the next space or enter.
      if (e.detail && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
    };
    addEventListener('click', click);
    return () => removeEventListener('click', click);
  }, [say]);
}
