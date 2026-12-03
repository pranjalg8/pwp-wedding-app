import { Link, useSearchParams } from 'react-router-dom';
import { Icon, type IconName } from './Icon';

const TABS: { tab: string; label: string; icon: IconName }[] = [
  { tab: 'invites', label: 'Invites', icon: 'mail' },
  { tab: 'households', label: 'List', icon: 'guests' },
  { tab: 'replies', label: 'Replies', icon: 'mailbox' },
  { tab: 'rooms', label: 'Rooms', icon: 'stay' },
  { tab: 'overview', label: 'Summary', icon: 'history' },
];

// Papa and Puru's tab bar on a phone: the guest screens, in the same place as everyone else's tabs.
export function FamilyNav() {
  const [params] = useSearchParams();
  const tab = params.get('tab') ?? 'overview';
  return (
    <nav className="bottom-nav family-nav app-chrome" aria-label="Main">
      {TABS.map((t) => (
        <Link key={t.tab} to={t.tab === 'overview' ? '/guests' : `/guests?tab=${t.tab}`} className="bottom-nav-item" aria-current={tab === t.tab ? 'page' : undefined}>
          <span className="bottom-nav-icon" aria-hidden>
            <Icon name={t.icon} size={24} />
          </span>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
