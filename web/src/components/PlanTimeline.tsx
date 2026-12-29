import { useHinglish } from '../hooks/useLanguage';
import { Icon } from './Icon';
import { Fragment, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Box, Button, Group, Paper, SegmentedControl, Stack, Switch, Text, Title } from '@mantine/core';
import { supabase } from '../lib/supabase';
import { useRealtime } from '../hooks/useRealtime';
import { usePlanFacts } from '../hooks/usePlanFacts';
import { firstError } from '../lib/loadState';
import { LoadError } from './PageSkeleton';
import {
  SECTION_META,
  buildTimeline,
  groupByMonth,
  visibleEntries,
  type TimelineEntry,
  type TimelineFunction,
  type TimelinePayment,
  type TimelineTask,
  type TimelineView,
} from '../lib/timeline';

// How many lines show before "Show all", so Home stays short.
const FIRST_SHOWN = 12;

const isoIst = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const todayIst = () => isoIst(new Date());

function dayLabel(iso: string) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}

function EntryLine({ e }: { e: TimelineEntry }) {
  const h = useHinglish();
  const title =
    e.section === 'budget'
      ? h(e.title, e.title.replace(/^Pay: (.+)$/, '$1 ko dein').replace(/^(\d+) payments due$/, '$1 payment baaki'))
      : e.section === 'honeymoon'
        ? h(e.title, 'Honeymoon shuru')
        : e.title;
  const meta = SECTION_META[e.section];
  const note = [
    e.section === 'honeymoon' && e.detail ? h(e.detail, e.detail.replace(/^Until (.*)$/, '$1 tak')) : e.detail,
    e.state === 'done' ? h('Done', 'Ho gaya') : null,
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <Link to={e.to} className="time-row" data-milestone={e.milestone || undefined}>
      <Text span size="sm" c={e.state === 'overdue' ? 'red' : 'dimmed'} fw={e.state === 'overdue' ? 600 : 400}>
        {dayLabel(e.date)}
      </Text>
      <Icon name={meta.icon} />
      <div style={{ minWidth: 0 }}>
        <Text
          fw={e.milestone ? 600 : 400}
          td={e.state === 'done' ? 'line-through' : undefined}
          c={e.state === 'done' ? 'dimmed' : undefined}
          style={{ overflowWrap: 'anywhere' }}
        >
          {title}
        </Text>
        {note && (
          <Text size="sm" c="dimmed" style={{ overflowWrap: 'anywhere' }}>
            {note}
          </Text>
        )}
      </div>
      <Text span className="time-section" size="sm" c="dimmed">
        {e.section === 'tasks' ? h(meta.label, 'Kaam') : meta.label}
      </Text>
    </Link>
  );
}

// Every dated thing in the planner on one line, from what is overdue to the honeymoon. Planning is deciding (tasks);
// executing is doing (payments, the functions, the honeymoon). Each line opens the page where it is handled.
export function PlanTimeline() {
  const h = useHinglish();
  const { dates } = usePlanFacts();
  const [tasks, setTasks] = useState<TimelineTask[]>([]);
  const [payments, setPayments] = useState<TimelinePayment[]>([]);
  const [functions, setFunctions] = useState<TimelineFunction[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [view, setView] = useState<TimelineView>('all');
  const [showDone, setShowDone] = useState(false);
  const [showAll, setShowAll] = useState(false);

  async function load(isActive: () => boolean = () => true) {
    const [t, p, f] = await Promise.all([
      supabase.from('tasks').select('id, title, due_date, status').not('due_date', 'is', null),
      supabase.from('payment_schedule').select('id, payee, amount, due_date, status').not('due_date', 'is', null),
      supabase.from('wedding_functions').select('id, name, event_date'),
    ]);
    if (!isActive()) return;
    const failed = firstError(t, p, f);
    setLoadError(failed);
    if (failed) return;
    setTasks((t.data ?? []) as TimelineTask[]);
    setPayments((p.data ?? []) as TimelinePayment[]);
    setFunctions((f.data ?? []) as TimelineFunction[]);
    setLoaded(true);
  }

  useRealtime(['tasks', 'payment_schedule', 'wedding_functions'], load, { immediate: true });

  const today = todayIst();
  const honeymoonStart = isoIst(dates.honeymoon.start);
  const honeymoonEnd = isoIst(dates.honeymoon.end);
  const all = useMemo(
    () => buildTimeline({ tasks, payments, functions, honeymoon: { start: honeymoonStart, end: honeymoonEnd } }, today),
    [tasks, payments, functions, honeymoonStart, honeymoonEnd, today],
  );
  const shown = visibleEntries(all, view, showDone);
  const overdue = shown.filter((e) => e.state === 'overdue');
  const rest = shown.filter((e) => e.state !== 'overdue');
  const restShown = showAll ? rest : rest.slice(0, FIRST_SHOWN);
  const months = groupByMonth(restShown);
  // The "Today" line goes before the first entry dated today or later.
  const firstFutureId = restShown.find((e) => e.date >= today)?.id;

  return (
    <Paper p="md" withBorder>
      <Group justify="space-between" align="flex-end" wrap="wrap" gap="sm" mb="sm">
        <Box style={{ minWidth: 0, flex: '1 1 260px' }}>
          <Title order={2} size="h3">
            {h('Timeline', 'Tareekh ke hisaab se')}
          </Title>
          <Text size="sm" c="dimmed">
            {h('Everything with a date, up to the honeymoon', 'Honeymoon tak ki saari tareekhein')}
          </Text>
        </Box>
        <Stack gap={6} align="flex-end">
          <SegmentedControl
            aria-label={h('Timeline shows', 'Kaun si tareekhein dekhein')}
            size="md"
            value={view}
            onChange={(v) => setView(v as TimelineView)}
            data={[
              { value: 'all', label: h('Everything', 'Sab') },
              { value: 'plan', label: h('Planning', 'Tayyaari') },
              { value: 'execute', label: h('Executing', 'Kaam') },
            ]}
          />
          <Switch
            size="md"
            label={h('Show done', 'Poore kaam dikhaayein')}
            checked={showDone}
            onChange={(e) => setShowDone(e.currentTarget.checked)}
          />
        </Stack>
      </Group>

      {loadError && <LoadError message={loadError} onRetry={() => load()} />}

      {!loaded && !loadError ? (
        <Text size="sm" c="dimmed">
          {h('Loading the timeline…', 'Tareekhein aa rahi hain…')}
        </Text>
      ) : !loaded ? null : shown.length === 0 ? (
        <Text size="sm" c="dimmed">
          {h(
            'Nothing dated here yet. Give a task or a payment a date and it shows up.',
            'Kisi kaam ya payment mein tareekh jodein. Woh yahaan dikhegi.',
          )}
        </Text>
      ) : (
        <Stack gap="md">
          {overdue.length > 0 && (
            <section>
              <Title order={3} size="h4" mb={4} c="red">
                {h('Overdue (', 'Der hui (')}
                {overdue.length})
              </Title>
              {overdue.map((e) => (
                <EntryLine key={e.id} e={e} />
              ))}
            </section>
          )}

          {months.map((m) => (
            <section key={m.key}>
              <Title order={3} size="h4" mb={4}>
                {m.label}
              </Title>
              {m.entries.map((e) => (
                <Fragment key={e.id}>
                  {e.id === firstFutureId && (
                    <div className="time-today">
                      {h('Today, ', 'Aaj, ')}
                      {dayLabel(today)}
                    </div>
                  )}
                  <EntryLine e={e} />
                </Fragment>
              ))}
            </section>
          ))}

          {rest.length > FIRST_SHOWN && (
            <Button variant="subtle" color="rose" size="md" onClick={() => setShowAll((v) => !v)}>
              {showAll ? h('Show less', 'Kam dikhaayein') : h('Show all ', 'Sab dikhaayein ') + rest.length}
            </Button>
          )}
        </Stack>
      )}
    </Paper>
  );
}
