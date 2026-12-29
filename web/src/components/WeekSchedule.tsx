import { useState } from 'react';
import {
  Alert,
  Anchor,
  Badge,
  Button,
  Group,
  Paper,
  SimpleGrid,
  Stack,
  Switch,
  Text,
  Title,
} from '@mantine/core';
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
        supabase
          .from('kb_entries')
          .select('body')
          .eq('slug', 'week-draft-2027')
          .single(),
        supabase
          .from('wedding_functions')
          .select('name,event_date,start_time,end_time,slot')
          .order('sort_order'),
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
      <Alert color="red">
        Schedule unavailable.{' '}
        <Anchor component={Link} to="/knowledge?page=week-draft-2027">
          Open source notes
        </Anchor>
      </Alert>
    );
  if (!draft) return <Text>Loading schedule…</Text>;
  const items = draft.rows.filter((x) => x.day === day);
  const visible = items.filter((x) => !flags || x.flag || x.start === 'TBD');
  const functions = draft.functions.filter(
    (x) => x.event_date === '2027-02-' + day,
  );
  return (
    <Stack gap="sm">
      <Group justify="space-between">
        <Title order={3}>12–17 February 2027</Title>
        <Badge variant="light" color="orange">
          Tentative · IST
        </Badge>
      </Group>
      <Text size="sm">
        Based on the{' '}
        {draft.url?.startsWith('https://docs.google.com/spreadsheets/') ? (
          <Anchor href={draft.url} target="_blank" rel="noopener noreferrer">
            1 Dec workbook
          </Anchor>
        ) : (
          '1 Dec workbook'
        )}
        . AM and PM follow the sequence of events. Notes checked 29 Dec 2026.
      </Text>
      <SimpleGrid cols={{ base: 3, sm: 6 }} spacing={6}>
        {days.map((d, i) => (
          <Button
            key={d}
            px={4}
            h={48}
            aria-pressed={day === d}
            variant={d === day ? 'filled' : 'light'}
            onClick={() => setDay(d)}
          >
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
                'Arrival & setup',
                'Family rituals',
                'Tilak & Sangeet',
                'Holi & wedding',
                'Pheras & Vidai',
                'Onward plans',
              ][day - 12]
            }
          </Text>
          {day === 14 && (
            <Text size="sm">
              Invitation · Noon Tilak & Mehndi · 6 pm Ring ceremony & Sangeet
            </Text>
          )}
          {day === 15 && (
            <Text size="sm">
              Invitation · 10 am Phoolon ki Holi · 5 pm Baraat · 7 pm Varmala
            </Text>
          )}
          {!!functions.length && (
            <details>
              <summary style={{ cursor: 'pointer', paddingBlock: 6 }}>
                Compare planner timings ({functions.length})
              </summary>
              {functions.map((f) => (
                <Text key={f.name} size="sm" my={6}>
                  {f.name} · {whenLabel(f)}
                </Text>
              ))}
            </details>
          )}
          {day === 16 && (
            <Text size="sm">
              After midnight on the wedding night. Untimed rituals are grouped
              here without assuming their order.
            </Text>
          )}
        </Stack>
      </Paper>
      {!!items.length && (
        <Group justify="space-between">
          <Text size="sm" c="dimmed">
            {visible.length} of {items.length} entries
          </Text>
          <Switch
            label="Needs confirmation"
            checked={flags}
            onChange={(e) => setFlags(e.currentTarget.checked)}
          />
        </Group>
      )}
      {!items.length ? (
        <Text>No activities listed for this date in the workbook.</Text>
      ) : !visible.length ? (
        <Text>No flagged items on this date.</Text>
      ) : (
        visible.map((x) => (
          <Paper
            key={x.source + x.title}
            withBorder
            p="sm"
            radius="md"
            style={{
              borderInlineStart:
                '4px solid var(--mantine-color-' +
                (x.flag || !x.end ? 'orange' : 'teal') +
                '-5)',
            }}
          >
            <Stack gap={4}>
              <Group justify="space-between" gap={6}>
                <Text fw={600} size="sm">
                  {x.end
                    ? clockLabel(x.start) +
                      ' – ' +
                      clockLabel(x.end) +
                      (x.end < x.start ? ' · next day' : '')
                    : 'Time TBD'}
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
