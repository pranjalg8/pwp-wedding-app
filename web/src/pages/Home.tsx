import { Icon, type IconName } from '../components/Icon';
import { needsYou } from '../lib/needsYou';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Anchor, Box, Button, Grid, Group, Paper, SimpleGrid, Stack, Text, Title, VisuallyHidden } from '@mantine/core';
import { CountdownHero } from '../components/CountdownHero';
import { supabase, type PlanningItem, type Task } from '../lib/supabase';
import { OWNER_LABEL, budgetTotals, topicIcon, daysToDue, formatInr, formatInrCompact, summarizeMoney } from '../lib/topicMeta';
import { usePlanFacts } from '../hooks/usePlanFacts';
import { usePendingSuggestions } from '../hooks/usePendingSuggestions';
import { useGuestInvites } from '../hooks/useGuestInvites';
import { splitOf } from '../lib/rsvp';
import { daysUntil, formatRange } from '../lib/planFacts';
import { useRealtime } from '../hooks/useRealtime';
import { getTopics } from '../lib/topics';
import { firstError } from '../lib/loadState';
import { LoadError, PageSkeleton } from '../components/PageSkeleton';
import { FunctionCard, type OutfitOption, type WeddingFunction } from '../components/FunctionCard';
import { EmptyState } from '../components/EmptyState';
import { PlanTimeline } from '../components/PlanTimeline';
import { useTour } from '../hooks/useTour';
import { dueLabel, dueSoon, type DuePayment } from '../lib/duePayments';
import { tintFor } from '../lib/schedule';

type TaskRow = Pick<Task, 'id' | 'title' | 'topic_id' | 'owner' | 'priority' | 'due_date' | 'status' | 'sort_order'>;
type OptionRow = { task_id: string; name: string; status: string };
type MoneyRow = Pick<PlanningItem, 'status' | 'amount' | 'amount_kind'>;
type PaymentRow = { amount: number | string; verification: string };
type ScheduledRow = DuePayment & { in_budget: boolean };

const isDone = (t: TaskRow) => t.status === 'done' || t.status === 'decided';
const STALE_SYNC_DAYS = 3;

const COMPACT = 8;

function NeedRow({ to, icon, title, detail, when, late }: { to: string; icon: IconName; title: string; detail?: string; when?: string; late?: boolean }) {
  return (
    <Link to={to} className="need-row">
      <Icon name={icon} />
      <div style={{ minWidth: 0 }}>
        <Text fw={500} style={{ overflowWrap: 'anywhere' }}>{title}</Text>
        {detail && <Text size="sm" c="dimmed">{detail}</Text>}
      </div>
      {when && <Text className="need-when" size="sm" c={late ? 'red' : 'dimmed'} fw={late ? 600 : 400}>{when}</Text>}
    </Link>
  );
}

type Notice = { key: string; icon: IconName; text: string; to: string };

export function Home() {
  const tour = useTour();
  const { dates } = usePlanFacts();
  const pendingSuggestions = usePendingSuggestions();
  const { invites, totals } = useGuestInvites();
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [topicKeyById, setTopicKeyById] = useState<Record<string, string>>({});
  const [options, setOptions] = useState<OptionRow[]>([]);
  const [items, setItems] = useState<MoneyRow[]>([]);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [scheduled, setScheduled] = useState<ScheduledRow[]>([]);
  const [functions, setFunctions] = useState<WeddingFunction[]>([]);
  const [unsorted, setUnsorted] = useState(0);
  const [lastSynced, setLastSynced] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  const [showAllNeeds, setShowAllNeeds] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  async function load(isActive: () => boolean = () => true) {
    const [t, tp, o, i, p, f, u, s, sc] = await Promise.all([
      supabase.from('tasks').select('id, title, topic_id, owner, priority, due_date, status, sort_order'),
      getTopics(),
      supabase.from('task_options').select('task_id, name, status'),
      // Only rows with an amount count towards money; skipping the rest keeps this well under the 1000-row cap.
      supabase.from('planning_items').select('status, amount, amount_kind').not('amount', 'is', null),
      supabase.from('payments').select('amount, verification'),
      supabase.from('wedding_functions').select('*').order('sort_order'),
      supabase.from('unmapped_messages').select('msg_id', { count: 'exact', head: true }),
      supabase.from('sync_status').select('last_run_at').limit(1),
      supabase.from('payment_schedule').select('id, payee, amount, due_date, status, in_budget').eq('status', 'pending'),
    ]);
    if (!isActive()) return;
    // A failed reload keeps what is on screen rather than showing an empty home page. A failed first load stays
    // "not loaded", so it does not claim everything is decided.
    const failed = firstError(t, tp, o, i, p, f, sc);
    setLoadError(failed);
    if (failed) return;
    setLoaded(true);
    setTasks((t.data ?? []) as TaskRow[]);
    setTopicKeyById(Object.fromEntries(((tp.data ?? []) as { id: string; key: string }[]).map((x) => [x.id, x.key])));
    setOptions((o.data ?? []) as OptionRow[]);
    setItems((i.data ?? []) as MoneyRow[]);
    setPayments((p.data ?? []) as PaymentRow[]);
    setScheduled((sc.data ?? []) as ScheduledRow[]);
    setFunctions((f.data ?? []) as WeddingFunction[]);
    setUnsorted(u.count ?? 0);
    setLastSynced(s.data?.[0]?.last_run_at ?? null);
  }

  useRealtime(['tasks', 'task_options', 'planning_items', 'wedding_functions', 'payments', 'payment_schedule'], load, { immediate: true });

  const open = tasks.filter((t) => !isDone(t));

  const optionsOf = (id: string) => options.filter((o) => o.task_id === id);
  // Tasks with live options and nothing chosen yet, with how many options are still open.
  const undecided = new Map<string, number>();
  for (const t of open) {
    const mine = optionsOf(t.id);
    const live = mine.filter((o) => o.status !== 'on_hold' && o.status !== 'rejected').length;
    if (live > 0 && !mine.some((o) => o.status === 'chosen')) undecided.set(t.id, live);
  }

  const money = summarizeMoney(items);
  const spend = budgetTotals(payments, scheduled);
  const unverified = payments.filter((p) => p.verification !== 'receipt_checked');
  const unverifiedTotal = unverified.reduce((s, p) => s + Math.round(Number(p.amount) * 100), 0) / 100;

  const dueNow = dueSoon(scheduled, new Date(now).toLocaleDateString('en-CA'));

  const needs = needsYou(open, undecided, dueNow, daysToDue);
  const needsShown = showAllNeeds ? needs : needs.slice(0, COMPACT);

  const notices: Notice[] = [];
  if (unverified.length > 0) {
    notices.push({
      key: 'payments', icon: 'receipt',
      text: `${unverified.length} payment${unverified.length === 1 ? '' : 's'} (${formatInr(unverifiedTotal)}) not checked against a receipt`,
      to: '/budget',
    });
  }
  if (pendingSuggestions > 0) {
    notices.push({
      key: 'suggestions', icon: 'chat',
      text: `${pendingSuggestions} suggestion${pendingSuggestions === 1 ? '' : 's'} from the chats to review`,
      to: '/activity/suggestions',
    });
  }
  const awaiting = new Set(invites.filter((i) => splitOf(i).noReply > 0).map((i) => i.guest_id)).size;
  if (awaiting > 0) {
    notices.push({
      key: 'rsvp', icon: 'guests',
      text: `${awaiting} invited household${awaiting === 1 ? '' : 's'} with people who have not replied`,
      to: '/guests',
    });
  }
  if (unsorted > 0) {
    notices.push({ key: 'unsorted', icon: 'mailbox', text: `${unsorted} chat messages not filed under a task yet`, to: '/areas' });
  }
  if (lastSynced) {
    const days = Math.floor((now - new Date(lastSynced).getTime()) / 86_400_000);
    if (days >= STALE_SYNC_DAYS) {
      notices.push({ key: 'sync', icon: 'flip', text: `Chat data was last synced ${days} days ago`, to: '/activity' });
    }
  }

  const days = daysUntil(dates.wedding.start);
  const outfits: OutfitOption[] = options.filter((o) => tasks.find((t) => t.id === o.task_id)?.title.startsWith('Groom outfits'));

  return (
    <Stack gap="lg">
      <VisuallyHidden component="h1">Home</VisuallyHidden>
      <CountdownHero
        eyebrow={formatRange(dates.wedding, { full: true })}
        days={days}
        note={
          !loaded
            ? '\u00a0'
            : open.length === 0
            ? 'Everything is decided'
            : `${open.length} task${open.length === 1 ? '' : 's'} to finish, ${undecided.size} waiting on a decision`
        }
      />

      <Button component={Link} to="/guests/invitations" size="md" mih={44} leftSection={<Icon name="mail" />}>Pranjal’s invitations</Button>
      <Text size="sm" c="dimmed" >
        New to the planner?{' '}
        <Anchor component="button" type="button" size="sm" c="rose" onClick={tour.start}>
          Take the two-minute tour
        </Anchor>
      </Text>

      {loadError && <LoadError message={loadError} onRetry={() => load()} />}

      {!loaded ? (
        <PageSkeleton cards={4} />
      ) : (
      <Grid gap="lg">
        <Grid.Col span={{ base: 12, md: 8 }}>
          <Paper style={{ overflow: 'hidden' }}>
            <Group justify="space-between" p="md" wrap="nowrap">
              <Title order={2} size="h3">What needs you</Title>
              <Anchor component={Link} to="/tasks" size="sm">All tasks</Anchor>
            </Group>
            {needs.length === 0 ? (
              <Box px="md" pb="md">
                <EmptyState compact icon="check" title="Nothing needs you right now" hint="Dated tasks, open decisions and payments due in two weeks show here." />
              </Box>
            ) : (
              needsShown.map((n) =>
                n.kind === 'payment' ? (
                  <NeedRow key={n.id} to="/budget" icon="budget" title={`Pay ${n.payment.payee}`} detail={formatInr(Number(n.payment.amount))} when={dueLabel(n.days)} late={n.days < 0} />
                ) : (
                  <NeedRow
                    key={n.id}
                    to={`/tasks/${n.task.id}`}
                    icon={topicIcon(n.task.topic_id ? topicKeyById[n.task.topic_id] : null)}
                    title={n.task.title}
                    detail={[
                      n.task.owner ? OWNER_LABEL[n.task.owner as keyof typeof OWNER_LABEL] : 'Unassigned',
                      n.openOptions > 0 ? `${n.openOptions} option${n.openOptions === 1 ? '' : 's'}, none chosen` : null,
                      n.task.priority === 'high' ? 'high priority' : null,
                    ].filter(Boolean).join(', ')}
                    when={n.days === null ? undefined : dueLabel(n.days)}
                    late={n.days !== null && n.days < 0}
                  />
                )
              )
            )}
            {needs.length > COMPACT && (
              <Box p="xs" style={{ borderTop: '1px solid var(--mantine-color-default-border)' }}>
                <Button variant="subtle" fullWidth onClick={() => setShowAllNeeds((v) => !v)}>
                  {showAllNeeds ? 'Show fewer' : `Show all ${needs.length}`}
                </Button>
              </Box>
            )}
          </Paper>
        </Grid.Col>

        <Grid.Col span={{ base: 12, md: 4 }}>
          <Stack gap="lg">
            <Paper p="md">
              <Group justify="space-between" mb="sm" wrap="nowrap">
                <Title order={2} size="h3">Money</Title>
                <Anchor component={Link} to="/budget" size="sm">Budget</Anchor>
              </Group>
              <Text size="sm" c="dimmed">Paid so far</Text>
              <Text fz={32} fw={500} lh={1.2}>{formatInr(spend.paid)}</Text>
              <Text size="sm" c="dimmed" mt="sm">Still to pay</Text>
              <Text fz={20} fw={500}>{formatInr(spend.toPay)}</Text>
              <Text size="sm" c="dimmed" mt="sm">
                {money.openCount === 0
                  ? 'No open quotes being compared'
                  : `${money.openCount} open quote${money.openCount === 1 ? '' : 's'} from ${formatInrCompact(money.openLow)} to ${formatInrCompact(money.openHigh)}, not added up`}
              </Text>
            </Paper>
            <Paper style={{ overflow: 'hidden' }}>
              <Title order={2} size="h3" p="md">To tidy up</Title>
              {notices.length === 0 ? (
                <Text size="sm" c="dimmed" px="md" pb="md">All clear</Text>
              ) : (
                notices.map((a) => <NeedRow key={a.key} to={a.to} icon={a.icon} title={a.text} />)
              )}
            </Paper>
          </Stack>
        </Grid.Col>
      </Grid>
      )}

      <PlanTimeline />

      <Stack gap="sm">
        <Group justify="space-between">
          <Title order={2} size="h3">Functions</Title>
          <Anchor component={Link} to="/functions" size="sm" c="rose">
            See all
          </Anchor>
        </Group>
        <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">
          {functions.map((f, i) => (
            <FunctionCard key={f.id} fn={f} tint={tintFor(i)} outfits={outfits} showRsvp={!f.family_only} rsvp={totals[f.event_date]} to="/functions" />
          ))}
        </SimpleGrid>
      </Stack>
    </Stack>
  );
}
