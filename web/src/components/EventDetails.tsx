import { CheckinLink } from './CheckinLink';
import { Button, Group, Stack, Text } from '@mantine/core';
import { Link } from 'react-router-dom';
import { useLanguage } from '../hooks/useLanguage';
import { eventTime, venueMap, type ScheduleSite } from '../lib/schedule';
import type { WeddingFunction } from './FunctionCard';

type EventDetailsRow = Pick<
  WeddingFunction,
  'id' | 'event_date' | 'name' | 'show_time' | 'start_time' | 'end_time' | 'invite_part' | 'dress' | 'venue_text' | 'family_only'
>;

export function EventDetails({ event, site, family = false }: { event: EventDetailsRow; site?: ScheduleSite; family?: boolean }) {
  const { t } = useLanguage();
  const venue = site?.name || event.venue_text;
  const map = venueMap(site);
  const time = eventTime(event, family);
  const actions = '/family-actions?function=' + encodeURIComponent(event.id);
  const task = t('Tasks', 'Kaam', 'काम');
  const outfit = t('Outfits', 'Kapde', 'कपड़े');
  const mapLabel =
    site?.maps_url && map === site.maps_url
      ? t('Open map', 'Naksha dekhein', 'नक्शा देखें')
      : t('Search on map', 'Nakshe par dhoondhein', 'नक्शे पर खोजें');
  return (
    <Stack gap="xs" style={{ overflowWrap: 'anywhere' }}>
      {event.family_only && <Text fw={600}>{t('Family only', 'Sirf parivaar', 'केवल परिवार')}</Text>}
      <Text>
        <strong>{t('When', 'Kab', 'कब')}</strong> · {time || t('Time pending', 'Samay tay nahi hua', 'समय तय नहीं हुआ')}
      </Text>
      <Text>
        <strong>{t('Where', 'Kahaan', 'कहाँ')}</strong> · {venue || t('Venue pending', 'Jagah tay nahi hui', 'स्थान तय नहीं हुआ')}
      </Text>
      {map && (
        <Button
          component="a"
          variant="default"
          href={map}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={mapLabel + ' · ' + venue + ' · ' + t('New tab', 'Naya tab', 'नया टैब')}
          styles={{ root: { alignSelf: 'start', maxWidth: '100%', height: 'auto', minHeight: 44 }, label: { whiteSpace: 'normal' } }}
        >
          {mapLabel} ↗
        </Button>
      )}
      <Text>
        <strong>{t('Dress code', 'Kya pehnein', 'क्या पहनें')}</strong> ·{' '}
        {event.dress?.trim() || t('Not specified', 'Bataya nahi gaya', 'निर्देश नहीं दिए गए')}
      </Text>
      <Group gap="xs">
        {!event.family_only && <CheckinLink date={event.event_date} name={event.name} />}
        <Button variant="light" component={Link} to={actions + '&kind=task'} aria-label={task + ' · ' + event.name}>
          {task}
        </Button>
        <Button variant="light" component={Link} to={actions + '&kind=outfit'} aria-label={outfit + ' · ' + event.name}>
          {outfit}
        </Button>
      </Group>
    </Stack>
  );
}
