import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, NativeSelect, Paper, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { useLanguage } from '../hooks/useLanguage';
import { useRealtime } from '../hooks/useRealtime';
import { supabase } from '../lib/supabase';
import { fetchAll } from '../lib/fetchAll';
import { FOOD_ORDER } from '../lib/food';
import { type Invite, WEDDING_DAY } from '../lib/rsvp';
import { mealForecast, type MealEvent, type MealHousehold } from '../lib/mealForecast';
import { LoadError, PageSkeleton } from './PageSkeleton';

export function MealLink() {
  const { t } = useLanguage();
  return (
    <Button component={Link} to="/functions?view=meals" size="md" variant="light">
      {t('Meal estimates', 'Khaane ka andaaza', 'खाने का अनुमान')}
    </Button>
  );
}

type Row = Invite & { guests: MealHousehold | null };
export function MealForecast({ events }: { events: MealEvent[] }) {
  const { t, lang } = useLanguage();
  const [rows, setRows] = useState<Row[]>();
  const [failed, setFailed] = useState(false);
  const [params, setParams] = useSearchParams();
  const day = params.get('day') ?? '';
  const choice = params.get('event') ?? '';
  function select(day: string, event = '') {
    const next = new URLSearchParams(params);
    next.set('day', day);
    if (event) next.set('event', event);
    else next.delete('event');
    setParams(next, { replace: true });
  }
  async function load(active: () => boolean) {
    const { data, error } = await fetchAll((from, to) =>
      supabase
        .from('guest_rsvps')
        .select('id,guest_id,event_date,coming,maybe,declined,part,guests(id,persons,kind,food,kids)')
        .order('id')
        .range(from, to),
    );
    if (!active()) return;
    setFailed(!!error);
    if (data) setRows(data as unknown as Row[]);
  }
  useRealtime(['guest_rsvps', 'guests'], load, { immediate: true });
  if (failed)
    return (
      <LoadError
        message={t('Could not load replies.', 'Jawaab nahi mile.', 'जवाब लोड नहीं हुए।')}
        onRetry={() => void load(() => true)}
      />
    );
  if (!rows) return <PageSkeleton />;
  const dates = [...new Set([...events, ...rows].map((e) => e.event_date))].sort();
  const date = dates.includes(day) ? day : (dates.find((d) => rows.some((r) => r.event_date === d)) ?? dates[0]);
  const options = events.filter((e) => e.event_date === date);
  const event = options.find((e) => e.id === choice);
  const { people, staff, missing, food, kidsMin, beforeBaraat, maximum } = mealForecast(
    date,
    events,
    rows.flatMap((r) => (r.guests ? [r.guests] : [])),
    rows,
    event,
  );
  const labels = {
    veg: t('Vegetarian', 'Veg', 'शाकाहारी'),
    jain: t('Jain', 'Jain', 'जैन'),
    no_onion_garlic: t('No onion or garlic', 'Bina pyaaz aur lehsun', 'बिना प्याज़ और लहसुन'),
    mixed: t('Mixed households', 'Veg aur non-veg dono', 'शाकाहारी और मांसाहारी दोनों'),
    non_veg: t('Non-vegetarian', 'Non-veg', 'मांसाहारी'),
  };
  const stats = (counts: typeof people) => (
    <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="xs">
      {[
        [t('Confirmed for the day', 'Din ke liye haan', 'दिन के लिए हाँ'), counts.yes],
        [t('Maybe', 'Shayad', 'शायद'), counts.maybe],
        [t('No reply', 'Jawaab baaki', 'जवाब बाकी'), counts.waiting],
        [t('Declined', 'Nahi aayenge', 'नहीं आएँगे'), counts.no],
      ].map(([label, count], i) => (
        <Paper withBorder p="sm" key={label} bg={i === 0 ? 'rose.0' : undefined}>
          <Text fw={600}>{label}</Text>
          <Text size="xl" fw={700}>
            {count}
          </Text>
        </Paper>
      ))}
    </SimpleGrid>
  );
  return (
    <Stack>
      <Title>{t('Meal estimates', 'Khaane ka andaaza', 'खाने का अनुमान')}</Title>
      <Button component={Link} variant="light" to="/functions">
        {t('Function schedule', 'Kab kya hoga?', 'कब क्या होगा?')}
      </Button>
      {!dates.length ? (
        <Text>{t('No dates yet.', 'Abhi dates nahi hain.', 'अभी तारीखें नहीं हैं।')}</Text>
      ) : (
        <>
          <SimpleGrid cols={{ base: 1, sm: 2 }}>
            <NativeSelect
              size="md"
              label={t('Day', 'Din', 'दिन')}
              value={date}
              onChange={(e) => {
                select(e.currentTarget.value);
              }}
              data={dates.map((value) => ({
                value,
                label: new Date(value + 'T00:00:00').toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'long',
                }),
              }))}
            />
            <NativeSelect
              size="md"
              label={t('Function', 'Function', 'कार्यक्रम')}
              value={event?.id ?? ''}
              onChange={(e) => select(date, e.currentTarget.value)}
              data={[
                { value: '', label: t('Whole day', 'Poora din', 'पूरा दिन') },
                ...options.map((e) => ({ value: e.id, label: e.name })),
              ]}
            />
          </SimpleGrid>
          <Stack aria-live="polite">
            <Title order={2}>{event?.name ?? t('Guests and family', 'Mehmaan aur parivaar', 'मेहमान और परिवार')}</Title>
            <Text>
              {t(
                'Replies cover the day. Attendance at each function is an estimate. Do not add functions together.',
                'Jawaab poore din ke hain. Har function ka count andaaza hai. Inhe jodein nahi.',
                'जवाब पूरे दिन के हैं। हर कार्यक्रम की संख्या अनुमान है। इन्हें आपस में न जोड़ें।',
              )}
            </Text>
            {event?.family_only && (
              <Text fw={600}>
                {t(
                  'Only replies from households marked Family count here.',
                  'Sirf Family mark kiye gharon ke jawaab gine hain.',
                  'सिर्फ़ परिवार के रूप में दर्ज घरों के जवाब गिने हैं।',
                )}
              </Text>
            )}
            {date === WEDDING_DAY && (
              <Text>
                {beforeBaraat
                  ? t(
                      'Excludes guests invited from the Baraat onwards.',
                      'Baraat se aane waale shaamil nahi hain.',
                      'बारात से आने वाले शामिल नहीं हैं।',
                    )
                  : t(
                      'Includes guests invited from the Baraat onwards.',
                      'Baraat se aane waale bhi shaamil hain.',
                      'बारात से आने वाले भी शामिल हैं।',
                    )}
              </Text>
            )}
            {missing ? (
              <Text role="alert">
                {t(
                  'Some households are unavailable. Counts hidden.',
                  'Kuch gharon ki details nahi mili. Count nahi dikha sakte.',
                  'कुछ घरों की जानकारी नहीं मिली। संख्या नहीं दिखा सकते।',
                )}
              </Text>
            ) : (
              <>
                {!people.households ? (
                  <Text fw={600}>
                    {t(
                      'No matching invitations. Guest count unknown.',
                      'Koi nyota nahi mila. Ginti pata nahi hai.',
                      'कोई न्योता नहीं मिला। संख्या पता नहीं है।',
                    )}
                  </Text>
                ) : (
                  <>
                    {stats(people)}
                    <Text fw={600}>
                      {t(
                        'Including “maybe” and “no reply”, up to',
                        '“Shayad” aur “jawaab baaki” milaakar zyaada se zyaada',
                        '“शायद” और “जवाब बाकी” मिलाकर अधिकतम',
                      )}{' '}
                      {maximum} {t('people, excluding staff.', 'log, staff alag.', 'लोग, स्टाफ़ अलग।')}
                    </Text>
                    <Paper withBorder p="md">
                      <Title order={3}>
                        {t('Food preferences · yes only', 'Kya khaayenge? Sirf haan waale', 'खाने की पसंद · सिर्फ़ हाँ वाले')}
                      </Title>
                      <Text mb="sm">
                        {t(
                          'Based on household preferences. Mixed meals need checking.',
                          'Har ghar ki pasand ke hisaab se. Mixed waalon se poochhein.',
                          'हर घर की पसंद के अनुसार। दोनों पसंद वाले घरों से पूछें।',
                        )}
                      </Text>
                      {FOOD_ORDER.map((f) => (
                        <Text key={f}>
                          <b>{food.byFood[f]}</b> · {labels[f]}
                        </Text>
                      ))}
                      <Text>
                        <b>{food.notSaid}</b> · {t('Unknown', 'Pata nahi', 'पता नहीं')}
                      </Text>
                      <Text mt="sm">
                        {t('Recorded children included', 'List ke bachche bhi shaamil', 'सूची में दर्ज बच्चे भी शामिल')} ·{' '}
                        {kidsMin === food.kids ? kidsMin : kidsMin + '–' + food.kids}
                      </Text>
                    </Paper>
                  </>
                )}
                {staff.households > 0 && (
                  <>
                    <Title order={3}>{t('Staff replies · separate', 'Staff ke jawaab alag', 'स्टाफ़ के जवाब अलग')}</Title>
                    {stats(staff)}
                  </>
                )}
              </>
            )}
          </Stack>
        </>
      )}
    </Stack>
  );
}
