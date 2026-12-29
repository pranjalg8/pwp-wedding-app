import { EventDetails } from './EventDetails';
import type { ScheduleSite } from '../lib/schedule';
import { useState } from 'react';
import { MealForecast, MealLink } from './MealForecast';
import type { MealEvent } from '../lib/mealForecast';
import { Link, useSearchParams } from 'react-router-dom';
import { Anchor, Button, Paper, Stack, Title, Text } from '@mantine/core';
import { useLanguage } from '../hooks/useLanguage';
import { supabase } from '../lib/supabase';
import { useRealtime } from '../hooks/useRealtime';
import { LoadError, PageSkeleton } from './PageSkeleton';
import { PinGateButton } from './PinGate';

export function FamilyMenu() {
  const { t } = useLanguage();
  return (
    <Stack>
      <Title>{t('Menu', 'Menu', 'मेन्यू')}</Title>
      {[
        ['/check-in', t('Check-in', 'Kaun aa gaya?', 'कौन आ गया?')],
        ['/find', t('Find a guest', 'Mehmaan dhoondhein', 'मेहमान खोजें')],
        ['/guests?tab=invites', t('Invitations', 'Nyota bhejein', 'न्योता भेजें')],
        ['/guests?tab=replies', t('Guest replies', 'Mehmaanon ke jawaab', 'मेहमानों के जवाब')],
        ['/functions?view=meals', t('Meal estimates', 'Khaane ka andaaza', 'खाने का अनुमान')],
        ['/family-actions', t('Tasks and outfits', 'Kaam aur kapde', 'काम और कपड़े')],
        ['/functions', t('Function schedule', 'Kab kya hoga?', 'कब क्या होगा?')],
        ['/guests?tab=households', t('Guest list', 'Mehmaanon ki list', 'मेहमानों की सूची')],
        ['/rooms', t('Rooms', 'Kamre', 'कमरे')],
        ['/transport', t('Transport', 'Gaadi', 'गाड़ी')],
      ].map(([to, label]) => (
        <Button key={to} variant="light" component={Link} to={to}>
          {label}
        </Button>
      ))}
      <Button component="a" variant="light" href="../">
        {t('Classic planner · v1', 'Purana planner · v1', 'पुराना प्लानर · v1')}
      </Button>
      <PinGateButton />
      <Button color="red" variant="subtle" onClick={() => supabase.auth.signOut()}>
        {t('Sign out', 'Sign out karein', 'साइन आउट करें')}
      </Button>
    </Stack>
  );
}
type EventRow = MealEvent & {
  end_time: string | null;
  invite_part: string | null;
  start_time: string | null;
  show_time: boolean;
  venue_text: string | null;
  venue_site_id: string | null;
  dress: string | null;
};
export function FamilySchedule() {
  const { t, lang } = useLanguage();
  const [params] = useSearchParams();
  const [events, setEvents] = useState<EventRow[]>();
  const [venues, setVenues] = useState<Record<string, ScheduleSite>>({});
  const [failed, setFailed] = useState(false);
  async function load(active: () => boolean) {
    const [e, v] = await Promise.all([
      supabase
        .from('wedding_functions')
        .select(
          'id,name,event_date,key,family_only,sort_order,start_time,end_time,invite_part,show_time,venue_text,venue_site_id,dress',
        )
        .order('sort_order'),
      supabase.from('family_stay_sites').select('id,name,maps_query,maps_url'),
    ]);
    if (!active()) return;
    setFailed(!!e.error || !!v.error);
    if (e.data) setEvents(e.data);
    if (v.data) setVenues(Object.fromEntries(v.data.map((x) => [x.id, x])));
  }
  useRealtime(['wedding_functions', 'stay_sites'], load, { immediate: true });
  if (params.get('view') === 'meals' && !failed) return events ? <MealForecast events={events} /> : <PageSkeleton />;
  return (
    <Stack>
      <Title>{t('Function schedule', 'Kab kya hoga?', 'कब क्या होगा?')}</Title>
      <MealLink />
      {failed ? (
        <LoadError
          message={t('Check your connection.', 'Internet check karein.', 'इंटरनेट जाँचें।')}
          onRetry={() => void load(() => true)}
        />
      ) : !events ? (
        <PageSkeleton />
      ) : !events.length ? (
        <Text>{t('No functions listed yet.', 'Abhi koi function nahi hai.', 'अभी कोई कार्यक्रम नहीं है।')}</Text>
      ) : (
        events.map((e) => (
          <Paper key={e.id} withBorder p="md" style={{ overflowWrap: 'anywhere' }}>
            <Stack gap="xs">
              <Text c="rose" fw={600}>
                {new Date(e.event_date + 'T12:00:00').toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                })}
              </Text>
              <Title order={2}>{e.name}</Title>
              <EventDetails family event={e} site={venues[e.venue_site_id ?? '']} />
            </Stack>
          </Paper>
        ))
      )}
    </Stack>
  );
}
export function FamilyUnavailable() {
  const { t } = useLanguage();
  return (
    <Stack>
      <Title>{t('Page unavailable', 'Yeh page nahi khul sakta', 'यह पेज उपलब्ध नहीं है')}</Title>
      <Text>
        {t(
          'This link is missing or unavailable for this account.',
          'Link galat hai ya aapke account ko access nahi hai.',
          'लिंक गलत है या आपके खाते को अनुमति नहीं है।',
        )}
      </Text>
      <Anchor component={Link} to="/">
        {t('Go home', 'Home par jaayein', 'होम पर जाएँ')}
      </Anchor>
    </Stack>
  );
}
