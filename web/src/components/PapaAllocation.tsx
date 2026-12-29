import { useMemo } from 'react';
import { Button, Group, Paper, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { Link, useSearchParams } from 'react-router-dom';
import { useLanguage } from '../hooks/useLanguage';
import { papaByNight, type PapaGuest, type PapaSiteKey } from '../lib/papaAlloc';
import type { StayNight, StaySite } from '../lib/stay';

// Read-only reference. A proposed hotel is not an assignment.
export function PapaAllocation({ guests, sites, nights }: { guests: PapaGuest[]; sites: StaySite[]; nights: StayNight[] }) {
  const { lang, t } = useLanguage();
  const [params, setParams] = useSearchParams();
  const byNight = useMemo(() => papaByNight(guests, sites, nights), [guests, sites, nights]);
  const places: Record<PapaSiteKey, string> = {
    shri_kanth: t('Shri Kanth', 'Shri Kanth', 'श्री कंठ'),
    hotel_sai: t('Hotel Sai', 'Hotel Sai', 'होटल साई'),
    royal_pepper: t('Royal Pepper', 'Royal Pepper', 'रॉयल पेपर'),
  };
  const nightLabel = (d: string) =>
    new Date(d + 'T12:00:00').toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  const shown =
    byNight.find((n) => n.night === params.get('date')) ?? byNight.find((n) => n.sites.some((s) => s.over > 0)) ?? byNight[0];
  const count = (n: number) => String(Math.round(n * 10) / 10);
  if (!shown)
    return (
      <Text role="status">
        {t(
          'No family names recorded in Papa’s room plan yet.',
          'Papa ke plan mein abhi koi naam nahi hai.',
          'पापा की योजना में अभी कोई नाम नहीं है।',
        )}
      </Text>
    );
  return (
    <Stack gap="md" style={{ overflowWrap: 'anywhere' }}>
      <Title order={2}>{t('Papa’s plan', 'Papa ka plan', 'पापा की योजना')}</Title>
      <Text>
        {t(
          'Family proposal from 24 November 2026. Check Rooms for actual assignments. Half a room means sharing.',
          '24 November 2026 ka sujhaav. Tay kamre dekhne ke liye Kamre kholein. Aadha kamra matlab sharing.',
          '24 नवंबर 2026 का सुझाव। तय कमरे देखने के लिए कमरे खोलें। आधा कमरा यानी साझा कमरा।',
        )}
      </Text>
      <SimpleGrid
        cols={{ base: 1, sm: 2, md: 3 }}
        spacing="xs"
        role="group"
        aria-label={t('Choose a night', 'Raat chunein', 'रात चुनें')}
      >
        {byNight.map((n) => (
          <Button
            key={n.night}
            size="md"
            mih={52}
            variant={n === shown ? 'filled' : 'light'}
            aria-pressed={n === shown}
            onClick={() => {
              const next = new URLSearchParams(params);
              next.set('date', n.night);
              setParams(next, { replace: true });
            }}
          >
            {nightLabel(n.night)} {n.sites.some((s) => s.over > 0) && t('· Shortfall', '· Kami', '· कमी')}
          </Button>
        ))}
      </SimpleGrid>
      <Text role="status" fw={700}>
        {nightLabel(shown.night)} · {shown.households.length} {t('families', 'parivaar', 'परिवार')} ·{' '}
        {shown.households.reduce((n, h) => n + h.people, 0)} {t('people', 'log', 'लोग')}
      </Text>
      <Button component={Link} variant="default" size="md" to={'/rooms?date=' + shown.night}>
        {t('See assigned rooms', 'Tay kamre dekhein', 'तय कमरे देखें')}
      </Button>
      {shown.sites.map((site) => {
        const there = shown.households.filter((h) => h.at[site.key] > 0);
        return (
          <Paper component="section" withBorder p="md" key={site.key}>
            <Stack gap="xs">
              <Title order={3}>{places[site.key]}</Title>
              <Text>
                {t('Planned rooms', 'Plan mein kamre', 'योजना में कमरे')} · {count(site.used)}
              </Text>
              <Text>
                {t('Booked rooms', 'Book kiye kamre', 'बुक किए कमरे')} · {site.available ?? t('Unknown', 'Pata nahi', 'पता नहीं')}
              </Text>
              {site.over > 0 && (
                <Text fw={700}>
                  {t('Extra rooms needed', 'Aur kamre chahiye', 'अतिरिक्त कमरे चाहिए')} · {count(site.over)}
                </Text>
              )}
              {there.map((h) => (
                <Group
                  key={h.id}
                  justify="space-between"
                  py="xs"
                  style={{ borderTop: '1px solid var(--mantine-color-default-border)' }}
                >
                  <Stack gap={2}>
                    <Text fw={600}>{h.name}</Text>
                    <Text>
                      {h.people} {t(h.people === 1 ? 'person' : 'people', 'log', 'लोग')} · {count(h.at[site.key])}{' '}
                      {t(
                        h.at[site.key] === 1 ? 'room' : 'rooms',
                        h.at[site.key] === 1 ? 'kamra' : 'kamre',
                        h.at[site.key] === 1 ? 'कमरा' : 'कमरे',
                      )}
                    </Text>
                  </Stack>
                  <Button
                    component={Link}
                    variant="light"
                    size="md"
                    aria-label={t('See assigned room', 'Tay kamra dekhein', 'तय कमरा देखें') + ' · ' + h.name}
                    to={'/rooms?guest=' + h.id + '&date=' + shown.night}
                  >
                    {t('See room', 'Kamra dekhein', 'कमरा देखें')}
                  </Button>
                </Group>
              ))}
            </Stack>
          </Paper>
        );
      })}
    </Stack>
  );
}
