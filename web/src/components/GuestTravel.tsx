import { Button, Group, Paper, Stack, Text } from '@mantine/core';
import { Link } from 'react-router-dom';
import { useLanguage } from '../hooks/useLanguage';
import { driverTelephone, travelLink, type LookupJourney } from '../lib/lookup';
import { timeLabel } from '../lib/transport';

export function GuestTravel({ guestId, trips }: { guestId: string; trips: LookupJourney[] }) {
  const { t, lang } = useLanguage();
  const date = new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  return (
    <Stack gap="xs">
      {trips.map((trip) => {
        const arrival = trip.direction === 'arrival';
        const heading = arrival ? t('Arrival', 'Aana', 'आना') : t('Departure', 'Jaana', 'जाना');
        const phone = driverTelephone(trip.driver_phone);
        return (
          <Paper key={trip.id ?? trip.direction} p="sm" withBorder component="section" style={{ overflowWrap: 'anywhere' }}>
            <Stack gap={5}>
              <Text fw={700}>
                {heading}
                {trip.group_name ? ' · ' + trip.group_name : ''}
              </Text>
              <Text>
                {trip.journey_date
                  ? date.format(new Date(trip.journey_date + 'T12:00:00'))
                  : t('Date pending', 'Tareekh baaki', 'तारीख बाकी')}
                {trip.journey_time ? ' · ' + timeLabel(trip.journey_time) : ''}
                {trip.passengers != null
                  ? ' · ' + trip.passengers + ' ' + t(trip.passengers === 1 ? 'passenger' : 'passengers', 'log', 'यात्री')
                  : ''}
              </Text>
              {trip.place && <Text>{trip.place}</Text>}
              {trip.needs_ride ? (
                <Text>
                  {[
                    trip.done ? t('Ride completed', 'Safar poora', 'यात्रा पूरी') : t('Driver', 'Driver', 'ड्राइवर'),
                    trip.driver?.trim() || (!trip.done && t('Unassigned', 'Tay nahi', 'तय नहीं')),
                    trip.vehicle,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              ) : (
                <Text>
                  {trip.needs_ride === false
                    ? t('No ride requested', 'Gaadi nahi maangi', 'गाड़ी नहीं माँगी')
                    : t('Ride details pending', 'Gaadi ki jaankari baaki', 'गाड़ी की जानकारी बाकी')}
                </Text>
              )}
              <Group gap="xs">
                {trip.needs_ride && phone && (
                  <Button
                    component="a"
                    size="md"
                    styles={{
                      root: { maxWidth: '100%', height: 'auto', minHeight: 44 },
                      label: { whiteSpace: 'normal', overflowWrap: 'anywhere' },
                    }}
                    href={phone}
                  >
                    {t('Call driver', 'Driver ko phone', 'ड्राइवर को फ़ोन')} · {trip.driver_phone}
                  </Button>
                )}
                <Button component={Link} size="md" variant="light" to={travelLink(guestId, trip)}>
                  {arrival ? t('Arrivals', 'Aane waale', 'आने वाले') : t('Departures', 'Jaane waale', 'जाने वाले')}
                </Button>
              </Group>
            </Stack>
          </Paper>
        );
      })}
    </Stack>
  );
}
