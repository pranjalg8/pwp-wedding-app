import { VisuallyHidden } from '@mantine/core';
import { NavLink } from 'react-router-dom';
import { Icon, type IconName } from './Icon';
import { useLanguage } from '../hooks/useLanguage';
import './welcome.css';

type Tab = { to: string; label: string; icon: IconName };

export function BottomNav({
  onMore,
  moreActive,
  pending = 0,
  family = false,
}: {
  onMore?: () => void;
  moreActive?: boolean;
  pending?: number;
  showFeed?: boolean;
  family?: boolean;
}) {
  const { t } = useLanguage();
  // Keep core destinations in the same order even when a personal feed is enabled.
  const menu = t('Menu', 'Menu', 'मेन्यू');
  const tabs: Tab[] = [
    { to: '/', label: t('Home', 'Home', 'होम'), icon: 'home' },
    { to: '/guests', label: t('Guests', 'Mehmaan', 'मेहमान'), icon: 'guests' },
    { to: '/transport', label: t('Transport', 'Gaadi', 'गाड़ी'), icon: 'car' },
    family
      ? { to: '/rooms', label: t('Rooms', 'Kamre', 'कमरे'), icon: 'stay' }
      : { to: '/budget', label: t('Budget', 'Kharcha', 'खर्चा'), icon: 'budget' },
  ];
  if (family) tabs.push({ to: '/menu', label: menu, icon: 'more' });
  return (
    <nav
      className={'bottom-nav app-chrome wedding-nav ' + (family ? 'family-nav' : 'couple-nav')}
      aria-label={t('Main', 'Main menu', 'मुख्य मेन्यू')}
    >
      {tabs.map((item) => (
        <NavLink className="bottom-nav-item" key={item.to} to={item.to} end={item.to === '/'}>
          <Icon name={item.icon} size={24} />
          <span>{item.label}</span>
        </NavLink>
      ))}
      {!family && (
        <button type="button" className="bottom-nav-item" onClick={onMore} data-active={moreActive || undefined} aria-haspopup="dialog">
          <Icon name="more" size={24} />
          <span>
            {menu}
            {pending > 0 && (
              <span className="wedding-nav-count">
                {pending > 99 ? '99+' : pending} <VisuallyHidden>{t('new', 'naye', 'नए')}</VisuallyHidden>
              </span>
            )}
          </span>
        </button>
      )}
    </nav>
  );
}
