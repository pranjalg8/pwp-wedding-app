import { plannerTerm } from '../lib/plannerTerms';
import { useHinglish } from '../hooks/useLanguage';
import { Icon } from '../components/Icon';
import { useState } from 'react';
import { getTopics } from '../lib/topics';
import { fetchAll } from '../lib/fetchAll';
import { firstError } from '../lib/loadState';
import { LoadError } from '../components/PageSkeleton';
import { useRealtime } from '../hooks/useRealtime';
import { Link } from 'react-router-dom';
import { usePendingSuggestions } from '../hooks/usePendingSuggestions';
import { Badge, Card, Group, Paper, RingProgress, SimpleGrid, Stack, Text } from '@mantine/core';
import { PageHeader } from '../components/PageHeader';
import { supabase, type PlanningItem, type Topic } from '../lib/supabase';
import { budgetTotals, topicIcon, formatInr, formatInrCompact, summarizeMoney } from '../lib/topicMeta';

type MoneyRow = Pick<PlanningItem, 'id' | 'title' | 'topic_id' | 'status' | 'amount' | 'amount_kind' | 'owner' | 'due_date'>;

const OWNER_LABEL = { both: 'Both of us', pranjal: 'Pranjal', paridhi: 'Paridhi' } as const;

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Paper withBorder p="md">
      <Text size="xs" fw={600} c="dimmed">
        {label}
      </Text>
      <Text fz={26} fw={600} mt={2}>
        {value}
      </Text>
      {hint && (
        <Text size="xs" c="dimmed">
          {hint}
        </Text>
      )}
    </Paper>
  );
}

function timeAgo(iso: string, h: ReturnType<typeof useHinglish>) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return h('just now', 'abhi');
  if (mins < 60) return h(`${mins} min ago`, `${mins} minute pehle`);
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return h(`${hrs} h ago`, `${hrs} ghante pehle`);
  return h(`${Math.round(hrs / 24)} d ago`, `${Math.round(hrs / 24)} din pehle`);
}

export function Dashboard() {
  const h = useHinglish();
  const pendingSuggestions = usePendingSuggestions();
  const [topics, setTopics] = useState<Topic[]>([]);
  const [items, setItems] = useState<MoneyRow[]>([]);
  const [payments, setPayments] = useState<{ topic_id: string | null; amount: number | string }[]>([]);
  const [schedule, setSchedule] = useState<{ topic_id: string | null; amount: number | string; status: string; in_budget: boolean }[]>(
    [],
  );
  const [lastSynced, setLastSynced] = useState<string | null>(null);
  const [lastMessage, setLastMessage] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  async function load() {
    const [topicsResult, itemsResult, paidResult, dueResult, { data: synced }, { data: latest }] = await Promise.all([
      getTopics(),
      // Every planner item is counted here, and sync keeps adding them: page past the 1000-row cap.
      fetchAll((from, to) =>
        supabase
          .from('planning_items')
          .select('id, title, topic_id, status, amount, amount_kind, owner, due_date')
          .order('id')
          .range(from, to),
      ),
      supabase.from('payments').select('topic_id, amount'),
      supabase.from('payment_schedule').select('topic_id, amount, status, in_budget').eq('status', 'pending'),
      supabase.from('sync_status').select('last_run_at').limit(1),
      supabase.from('messages').select('timestamp').order('timestamp', { ascending: false }).limit(1),
    ]);
    // A failed load must not read as "nothing open": keep what is on screen and say so.
    const failed = firstError(topicsResult, itemsResult, paidResult, dueResult);
    setLoadError(failed);
    if (!failed) {
      setTopics((topicsResult.data ?? []) as Topic[]);
      setItems((itemsResult.data ?? []) as MoneyRow[]);
      setPayments(paidResult.data ?? []);
      setSchedule(dueResult.data ?? []);
    }
    setLastSynced(synced?.[0]?.last_run_at ?? null);
    setLastMessage(latest?.[0]?.timestamp ?? null);
  }

  useRealtime(['planning_items', 'payments', 'payment_schedule'], load, { immediate: true });

  const total = items.length;
  const settled = items.filter((i) => i.status === 'decided' || i.status === 'done').length;
  const open = total - settled;
  const money = summarizeMoney(items);
  const totals = budgetTotals(payments, schedule);
  const openAreas = new Set(items.filter((i) => i.status === 'open' || i.status === 'in_progress').map((i) => i.topic_id)).size;

  const [today] = useState(() => new Date().toLocaleDateString('en-CA')); // local YYYY-MM-DD, not UTC
  const topicLabel = (id: string) => topics.find((t) => t.id === id)?.label ?? '';
  const dueItems = items
    .filter((i) => i.due_date && i.status !== 'done' && i.status !== 'decided')
    .sort((a, b) => (a.due_date as string).localeCompare(b.due_date as string))
    .slice(0, 8);

  return (
    <Stack gap="lg">
      {loadError && <LoadError message={loadError} onRetry={() => void load()} />}
      <PageHeader
        title={h('Areas', 'Hisse')}
        subtitle={
          open === 0
            ? h('Everything is decided', 'Sab tay ho gaya')
            : h(
                `${open} thing${open === 1 ? '' : 's'} still open across ${openAreas} area${openAreas === 1 ? '' : 's'}`,
                `${openAreas} hisson mein ${open} kaam baaki`,
              )
        }
      />

      {pendingSuggestions > 0 && (
        <Paper
          withBorder
          p="md"
          component={Link}
          to="/activity/suggestions"
          style={{ textDecoration: 'none', color: 'inherit', borderLeft: '4px solid var(--mantine-color-rose-5)' }}
        >
          <Group justify="space-between" wrap="nowrap">
            <div>
              <Text fw={600}>
                {pendingSuggestions} {h('suggestion', 'sujhaav')}
                {pendingSuggestions === 1 ? '' : h('s', '')} {h('to review', 'dekhne hain')}
              </Text>
              <Text size="sm" c="dimmed">
                {h(
                  'New chat activity was turned into proposed changes. Nothing is applied until you accept it.',
                  'Chat se naye sujhaav mile hain. Aapki haan ke baad hi badlaav hoga.',
                )}
              </Text>
            </div>
            <Text c="rose" fw={600}>
              {h('Review →', 'Dekhein →')}
            </Text>
          </Group>
        </Paper>
      )}

      {dueItems.length > 0 && (
        <Paper withBorder p="md">
          <Text fw={600} mb="xs">
            {h('Our due items', 'Hamaare baaki kaam')}
          </Text>
          <Stack gap="xs">
            {dueItems.map((i) => {
              const overdue = (i.due_date as string) < today;
              const d = Math.round((new Date(i.due_date as string).getTime() - new Date(today).getTime()) / 86_400_000);
              return (
                <Group key={i.id} justify="space-between" wrap="nowrap" align="flex-start">
                  <div>
                    <Text size="sm" fw={500}>
                      {i.title}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {topicLabel(i.topic_id)}
                      {i.owner ? `, ${plannerTerm(h, OWNER_LABEL[i.owner])}` : ''}
                    </Text>
                  </div>
                  <Badge color={overdue ? 'red' : d <= 7 ? 'orange' : 'gray'} variant="light" style={{ flexShrink: 0 }}>
                    {overdue
                      ? h(`${Math.abs(d)} d overdue`, `${Math.abs(d)} din ki deri`)
                      : d === 0
                        ? h('Today', 'Aaj')
                        : h(`in ${d} d`, `${d} din mein`)}
                  </Badge>
                </Group>
              );
            })}
          </Stack>
        </Paper>
      )}

      <SimpleGrid cols={{ base: 1, xs: 2, md: 4 }} spacing="md">
        <Stat
          label={h('Progress', 'Tayyaari')}
          value={total ? `${Math.round((settled / total) * 100)}%` : h('None', 'Koi nahi')}
          hint={h(`${settled} of ${total} items settled`, `${total} mein se ${settled} tay`)}
        />
        <Stat
          label={h('Paid so far', 'Ab tak diya')}
          value={formatInr(totals.paid)}
          hint={h('From the payments ledger', 'Payment list se')}
        />
        <Stat
          label={h('Still to pay', 'Dena baaki')}
          value={formatInr(totals.toPay)}
          hint={h('Scheduled payments, some estimated', 'Tay payments, kuch andaaze hain')}
        />
        <Stat
          label={h('Open quotes', 'Daam ki tulna')}
          value={
            money.openCount === 0
              ? h('None', 'Koi nahi')
              : money.openLow === money.openHigh
                ? formatInrCompact(money.openLow)
                : `${formatInrCompact(money.openLow)}–${formatInrCompact(money.openHigh)}`
          }
          hint={
            money.openCount === 0
              ? h('None being compared', 'Abhi koi tulna nahi')
              : h(
                  `${money.openCount} alternative${money.openCount === 1 ? '' : 's'}, not added up`,
                  `${money.openCount} vikalp, kul mein shaamil nahi`,
                )
          }
        />
      </SimpleGrid>

      <SimpleGrid cols={{ base: 1, xs: 2, md: 3 }} spacing="md">
        {topics.map((t) => {
          const mine = items.filter((i) => i.topic_id === t.id);
          const done = mine.filter((i) => i.status === 'decided' || i.status === 'done').length;
          const openN = mine.length - done;
          const pct = mine.length ? Math.round((done / mine.length) * 100) : 0;
          const m = budgetTotals(
            payments.filter((p) => p.topic_id === t.id),
            schedule.filter((p) => p.topic_id === t.id),
          );
          return (
            <Card
              key={t.id}
              component={Link}
              to={`/topics/${t.key}`}
              withBorder
              p="lg"
              className="topic-card"
              style={{ textDecoration: 'none', color: 'inherit' }}
            >
              <Group justify="space-between" wrap="nowrap" align="flex-start">
                <Stack gap={4}>
                  <Text fz={28} lh={1}>
                    <Icon name={topicIcon(t.key)} />
                  </Text>
                  <Text fw={600} mt={6}>
                    {t.label}
                  </Text>
                  <Text size="sm" c="dimmed">
                    {mine.length === 0
                      ? h('Nothing yet', 'Abhi kuch nahi')
                      : h(`${done} of ${mine.length} settled`, `${mine.length} mein se ${done} tay`)}
                  </Text>
                </Stack>
                <RingProgress
                  size={64}
                  thickness={6}
                  roundCaps
                  sections={[{ value: pct, color: pct === 100 ? 'teal' : 'rose' }]}
                  label={
                    <Text size="xs" ta="center" fw={600}>
                      {pct}%
                    </Text>
                  }
                />
              </Group>
              <Group justify="space-between" mt="sm" wrap="nowrap">
                {openN > 0 ? (
                  <Badge color="orange" variant="light">
                    {openN} {h('open', 'baaki')}
                  </Badge>
                ) : (
                  <Badge color="teal" variant="light">
                    {h('All settled', 'Sab ho gaya')}
                  </Badge>
                )}
                {m.paid + m.toPay > 0 && (
                  <Text size="sm" fw={600}>
                    {m.toPay > 0
                      ? h(`${formatInr(m.toPay)} to pay`, `${formatInr(m.toPay)} dena hai`)
                      : h(`${formatInr(m.paid)} paid`, `${formatInr(m.paid)} de diya`)}
                  </Text>
                )}
              </Group>
            </Card>
          );
        })}
      </SimpleGrid>

      <Text size="xs" c="dimmed" ta="center">
        {lastSynced
          ? `${h('Chat data synced', 'Chat update hui')} ${timeAgo(lastSynced, h)}${lastMessage ? `, ${h('latest message', 'aakhri message')} ${new Date(lastMessage).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : ''}`
          : h('No chat data synced yet', 'Chat abhi sync nahi hui')}
      </Text>
    </Stack>
  );
}
