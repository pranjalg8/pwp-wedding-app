import { useHinglish } from '../hooks/useLanguage';
import { useState } from 'react';
import { Alert, Anchor, Badge, Button, Group, Paper, SimpleGrid, Stack, Switch, Text, Title } from '@mantine/core';
import { Link } from 'react-router-dom';
import { parseWeek } from '../lib/weekDraft';
import { clockLabel, whenLabel } from '../lib/schedule';
import { supabase } from '../lib/supabase';
import { useRealtime } from '../hooks/useRealtime';

type Timing = {
  name: string;
  event_date: string;
  start_time: string | null;
  end_time: string | null;
  slot: 'first_half' | 'second_half';
};
const days = [12, 13, 14, 15, 16, 17];
export function WeekSchedule() {
  const h = useHinglish();
  const [day, setDay] = useState(12);
  const [flags, setFlags] = useState(false);
  const [draft, setDraft] = useState<{
    rows: ReturnType<typeof parseWeek>;
    url: string;
    functions: Timing[];
  }>();
  const [error, setError] = useState(false);
  async function load(active: () => boolean) {
    try {
      const [doc, fns] = await Promise.all([
        supabase.from('kb_entries').select('body').eq('slug', 'week-draft-2027').single(),
        supabase.from('wedding_functions').select('name,event_date,start_time,end_time,slot').order('sort_order'),
      ]);
      if (doc.error || fns.error) throw Error();
      const body = doc.data.body as string;
      const rows = parseWeek(body);
      if (active()) {
        setDraft({
          rows,
          url: body.split('\n')[1],
          functions: fns.data as Timing[],
        });
        setError(false);
      }
    } catch {
      if (active()) setError(true);
    }
  }
  useRealtime(['kb_entries', 'wedding_functions'], load, { immediate: true });
  if (error)
    return (
      <Alert role="alert" color="red">
        {h('Schedule unavailable.', 'Schedule nahi khula.')}{' '}
        <Anchor c="inherit" underline="always" component={Link} to="/knowledge?page=week-draft-2027">
          {h('Open source notes', 'Asli notes dekhein')}
        </Anchor>
        <Button ml="sm" size="md" variant="light" onClick={() => void load(() => true)}>
          {h('Retry', 'Phir koshish karein')}
        </Button>
      </Alert>
    );
  if (!draft) return <Text>{h('Loading schedule…', 'Schedule khul raha hai…')}</Text>;
  const items = draft.rows.filter((x) => x.day === day);
  const visible = items.filter((x) => !flags || x.flag || x.start === 'TBD');
  const functions = draft.functions.filter((x) => x.event_date === '2027-02-' + day);
  return (
    <Stack gap="sm" style={{ overflowWrap: 'anywhere' }}>
      <Group justify="space-between">
        <Title order={2} size="h3">
          12–17 February 2027
        </Title>
        <Badge variant="light" color="orange">
          {h('Tentative · IST', 'Abhi tay nahi · IST')}
        </Badge>
      </Group>
      <Text size="sm">
        {h('Based on the', 'Jaankari ka srot')}{' '}
        {draft.url?.startsWith('https://docs.google.com/spreadsheets/') ? (
          <Anchor href={draft.url} target="_blank" rel="noopener noreferrer">
            {h('1 Dec workbook', '1 Dec ki sheet')}
          </Anchor>
        ) : (
          h('1 Dec workbook', '1 Dec ki sheet')
        )}
        {h(
          '. AM and PM follow the sequence of events. Notes checked 29 Dec 2026.',
          '. Subah aur shaam ka andaaza kram se lagaaya hai. Notes 29 Dec 2026 ko jaanche the.',
        )}
      </Text>
      <SimpleGrid cols={{ base: 3, sm: 6 }} spacing={6}>
        {days.map((d, i) => (
          <Button key={d} px={4} h={48} aria-pressed={day === d} variant={d === day ? 'filled' : 'light'} onClick={() => setDay(d)}>
            {['Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed'][i]} {d}
          </Button>
        ))}
      </SimpleGrid>
      <Paper withBorder p="sm" radius="md">
        <Stack gap="xs">
          <Text fw={700}>
            {day} Feb ·{' '}
            {
              [
                h('Arrival & setup', 'Aana aur tayyaari'),
                h('Family rituals', 'Ghar ki rasmein'),
                h('Tilak & Sangeet', 'Tilak aur Sangeet'),
                h('Holi & wedding', 'Holi aur shaadi'),
                h('Pheras & Vidai', 'Phere aur Vidaai'),
                h('Onward plans', 'Aage ka plan'),
              ][day - 12]
            }
          </Text>
          {day === 14 && (
            <Text size="sm">
              {h(
                'Invitation · Noon Tilak & Mehndi · 6 pm Ring ceremony & Sangeet',
                'Nyota · Dopahar 12 baje Tilak aur Mehndi · Shaam 6 baje Sagai aur Sangeet',
              )}
            </Text>
          )}
          {day === 15 && (
            <Text size="sm">
              {h(
                'Invitation · 10 am Phoolon ki Holi · 5 pm Baraat · 7 pm Varmala',
                'Nyota · Subah 10 baje Phoolon ki Holi · Shaam 5 baje Baraat · 7 baje Varmala',
              )}
            </Text>
          )}
          {!!functions.length && (
            <details>
              <summary style={{ cursor: 'pointer', paddingBlock: 12 }}>
                {h('Compare planner timings (', 'Planner ke samay se milaayein (')}
                {functions.length})
              </summary>
              {functions.map((f) => (
                <Text key={f.name} size="sm" my={6}>
                  {f.name} ·{' '}
                  {h(
                    whenLabel(f),
                    f.start_time
                      ? whenLabel(f).replace(' to ', ' – ')
                      : f.slot === 'first_half'
                        ? 'Din ka pehla hissa'
                        : 'Din ka doosra hissa',
                  )}
                </Text>
              ))}
            </details>
          )}
          {day === 16 && (
            <Text size="sm">
              {h(
                'After midnight on the wedding night. Untimed rituals are grouped here without assuming their order.',
                'Shaadi ki raat 12 baje ke baad. Jin rasmon ka samay nahi likha hai, unka kram tay nahi maana hai.',
              )}
            </Text>
          )}
        </Stack>
      </Paper>
      {!!items.length && (
        <Group justify="space-between">
          <Text size="sm" c="dimmed">
            {h(visible.length + ' of ' + items.length + ' entries', items.length + ' mein se ' + visible.length + ' dikhe')}
          </Text>
          <Switch
            size="md"
            label={h('Needs confirmation', 'Pushti baaki hai')}
            checked={flags}
            onChange={(e) => setFlags(e.currentTarget.checked)}
          />
        </Group>
      )}
      {!items.length ? (
        <Text>{h('No activities listed for this date in the workbook.', 'Is din ke liye sheet mein kuch nahi likha hai.')}</Text>
      ) : !visible.length ? (
        <Text>{h('No flagged items on this date.', 'Is din kisi baat ki pushti baaki nahi hai.')}</Text>
      ) : (
        visible.map((x) => (
          <Paper
            key={x.source + x.title}
            withBorder
            p="sm"
            radius="md"
            style={{
              borderInlineStart: '4px solid var(--mantine-color-' + (x.flag || !x.end ? 'orange' : 'teal') + '-5)',
            }}
          >
            <Stack gap={4}>
              <Group justify="space-between" gap={6}>
                <Text fw={600} size="sm">
                  {x.end
                    ? clockLabel(x.start) + ' – ' + clockLabel(x.end) + (x.end < x.start ? h(' · next day', ' · agle din') : '')
                    : h('Time TBD', 'Samay tay nahi')}
                </Text>
                <Text size="xs" c="dimmed">
                  {x.source}
                </Text>
              </Group>
              <Text fw={700}>{x.title}</Text>
              <Text c="dimmed" size="sm">
                {x.venue}
              </Text>
              {x.flag && (
                <Alert mt={4} p="xs" color="orange" title={x.flag}>
                  {x.note}
                </Alert>
              )}
            </Stack>
          </Paper>
        ))
      )}
    </Stack>
  );
}
