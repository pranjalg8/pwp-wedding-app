import { useLayoutEffect, useRef } from 'react';
import { Link, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { Button } from '@mantine/core';
import { Icon } from './Icon';
import { useLanguage } from '../hooks/useLanguage';

// Keep scroll offsets in memory only. Wait for the incoming lazy page to reach the saved height.
export function RouteTools() {
  const { t } = useLanguage(),
    location = useLocation(),
    navigate = useNavigate(),
    action = useNavigationType();
  const last = useRef('');
  const offsets = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const cache = offsets.current;
    const key = location.key;
    const prev = last.current;
    // Ignore search/filter replacements without resetting focus on every keystroke.
    const samePage = prev === location.pathname;
    last.current = location.pathname;
    if (samePage)
      return () => {
        cache.set(key, window.scrollY);
      };
    const y = action === 'POP' ? (cache.get(key) ?? 0) : 0;
    const main = document.getElementById('main');
    main?.focus({ preventScroll: true });
    window.scrollTo(0, y);
    const observer = new ResizeObserver(() => {
      if (document.documentElement.scrollHeight >= y + innerHeight) {
        window.scrollTo(0, y);
        observer.disconnect();
      }
    });
    if (main && y > 0 && scrollY < y) observer.observe(main);
    const cancel = () => observer.disconnect();
    const timer = setTimeout(cancel, 2500);
    window.addEventListener('pointerdown', cancel, { once: true });
    window.addEventListener('wheel', cancel, { once: true });
    return () => {
      cache.set(key, window.scrollY);
      clearTimeout(timer);
      cancel();
      window.removeEventListener('pointerdown', cancel);
      window.removeEventListener('wheel', cancel);
    };
  }, [location.pathname, location.key, action]);
  if (location.pathname === '/') return null;
  return (
    <div className="quick-back">
      <Button
        variant="subtle"
        leftSection={<Icon name="undo" />}
        onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/', { replace: true }))}
      >
        {t('Back', 'Wapas', 'वापस')}
      </Button>
      {location.pathname !== '/find' && (
        <Button variant="subtle" leftSection={<Icon name="search" />} component={Link} to="/find">
          {t('Find a guest', 'Mehmaan dhoondhein', 'मेहमान खोजें')}
        </Button>
      )}
    </div>
  );
}
