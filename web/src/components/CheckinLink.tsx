import { Button } from '@mantine/core';
import { Link } from 'react-router-dom';
import { useLanguage } from '../hooks/useLanguage';
import { checkinLink } from '../lib/checkin';

export function CheckinLink({ date, guestId, name }: { date: string; guestId?: string; name: string }) {
  const { lang, t } = useLanguage();
  const label =
    t('Check-in', 'Kaun aa gaya?', 'कौन आ गया?') +
    ' · ' +
    new Date(date + 'T12:00:00').toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short' });
  return (
    <Button
      component={Link}
      variant="light"
      to={checkinLink(date, guestId)}
      aria-label={label + ' · ' + name}
      styles={{ root: { maxWidth: '100%', height: 'auto', minHeight: 44, alignSelf: 'start' }, label: { whiteSpace: 'normal' } }}
    >
      {label}
    </Button>
  );
}
