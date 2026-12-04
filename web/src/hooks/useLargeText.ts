import { useEffect } from 'react';

// Bigger text for pages the family reads (Papa's view and shared links). Set on the page itself so dialogs and menus,
// which render outside the app, get it too.
export function useLargeText() {
  useEffect(() => {
    document.documentElement.dataset.large = '';
    return () => {
      delete document.documentElement.dataset.large;
    };
  }, []);
}
