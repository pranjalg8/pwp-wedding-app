import { Icon, type IconName } from '../components/Icon';
import { needsYou } from '../lib/needsYou';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Anchor, Box, Button, Grid, Group, Paper, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { useLanguage } from '../hooks/useLanguage';
import { supabase, type PlanningItem, type Task } from '../lib/supabase';
import { OWNER_LABEL, budgetTotals, topicIcon, daysToDue, formatInr, formatInrCompact, summarizeMoney } from '../lib/topicMeta';
import { usePendingSuggestions } from '../hooks/usePendingSuggestions';
import { useGuestInvites } from '../hooks/useGuestInvites';
import { splitOf } from '../lib/rsvp';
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

const COMPACT = 4;

function NeedRow({
  to,
  icon,
  title,
  detail,
  when,
  late,
}: {
  to: string;
  icon: IconName;
  title: string;
  detail?: string;
  when?: string;
  late?: boolean;
}) {
  return (
    <Link to={to} className="need-row">
      <Icon name={icon} />
      <div style={{ minWidth: 0 }}>
        <Text fw={500} style={{ overflowWrap: 'anywhere' }}>
          {title}
        </Text>
        {detail && (
          <Text size="sm" c="dimmed">
            {detail}
          </Text>
        )}
      </div>
      {when && (
        <Text className="need-when" size="sm" c={late ? 'red' : 'dimmed'} fw={late ? 600 : 400}>
          {when}
        </Text>
      )}
    </Link>
  );
}

type Notice = { key: string; icon: IconName; text: string; to: string };

export function Home() {
  const tour = useTour();
  const { t: say } = useLanguage();
  const whenDue = (days: number) =>
    say(
      dueLabel(days),
      days < 0 ? -days + ' din late' : days === 0 ? 'Aaj' : days + ' din mein',
      days < 0 ? -days + ' दिन की देरी' : days === 0 ? 'आज' : days + ' दिन में',
    );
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

  const dueNow = dueSoon(scheduled, new Date(now).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }));

  const needs = needsYou(open, undecided, dueNow, daysToDue);
  const needsShown = showAllNeeds ? needs : needs.slice(0, COMPACT);

  const notices: Notice[] = [];
  if (unverified.length > 0) {
    notices.push({
      key: 'payments',
      icon: 'receipt',
      text: say('Check receipts', 'Raseed check karein', 'रसीदें जाँचें') + ' · ' + unverified.length + ' (' + formatInr(unverifiedTotal) + ')',
      to: '/budget',
    });
  }
  if (pendingSuggestions > 0) {
    notices.push({
      key: 'suggestions',
      icon: 'chat',
      text: say('Review suggestions from chats', 'Chat ke sujhaav dekhein', 'चैट से आए सुझाव देखें') + ' · ' + pendingSuggestions,
      to: '/activity/suggestions',
    });
  }
  const awaiting = new Set(invites.filter((i) => splitOf(i).noReply > 0).map((i) => i.guest_id)).size;
  if (awaiting > 0) {
    notices.push({
      key: 'rsvp',
      icon: 'guests',
      text: say('Families with replies pending', 'Jawaab baaki hain', 'परिवारों के जवाब बाकी हैं') + ' · ' + awaiting,
      to: '/guests?tab=replies',
    });
  }
  if (unsorted > 0) {
    notices.push({
      key: 'unsorted',
      icon: 'mailbox',
      text: say('Messages without a task', 'Bina task waale messages', 'बिना काम वाले संदेश') + ' · ' + unsorted,
      to: '/areas',
    });
  }
  if (lastSynced) {
    const days = Math.floor((now - new Date(lastSynced).getTime()) / 86_400_000);
    if (days >= STALE_SYNC_DAYS) {
      notices.push({
        key: 'sync',
        icon: 'flip',
        text: say('Chats last updated ' + days + ' days ago', 'Chats ' + days + ' din pehle update hui', 'चैट ' + days + ' दिन पहले अपडेट हुई'),
        to: '/activity',
      });
    }
  }

  const outfits: OutfitOption[] = options.filter((o) => tasks.find((t) => t.id === o.task_id)?.title.startsWith('Groom outfits'));

  return (
    <Stack gap="lg">
      {loadError && <LoadError message={loadError} onRetry={() => load()} />}

      {!loaded ? (
        <PageSkeleton cards={4} />
      ) : (
        <Grid gap="lg">
          <Grid.Col span={{ base: 12, md: 8 }}>
            <Paper style={{ overflow: 'hidden' }}>
              <Group justify="space-between" p="md" gap="xs">
                <Box>
                  <Title order={2} size="h3">
                    {say('Coming up', 'Ab kya karna hai?', 'अब क्या करना है?')}
                  </Title>
                  <Text size="sm">
                    {say(
                      open.length + ' open tasks · ' + undecided.size + ' decisions pending',
                      open.length + ' kaam baaki · ' + undecided.size + ' faisle baaki',
                      open.length + ' काम बाकी · ' + undecided.size + ' फ़ैसले बाकी',
                    )}
                  </Text>
                </Box>
                <Anchor component={Link} to="/tasks" size="md">
                  {say('All tasks', 'Saare kaam', 'सारे काम')}
                </Anchor>
              </Group>
              {needs.length === 0 ? (
                <Box px="md" pb="md">
                  <EmptyState
                    compact
                    icon="check"
                    title={say('Nothing urgent', 'Abhi koi zaroori kaam nahi', 'अभी कोई ज़रूरी काम नहीं')}
                    hint={say(
                      'Upcoming tasks, decisions and payments appear here.',
                      'Agale kaam, faisle aur payments yahaan dikhenge.',
                      'अगले काम, फ़ैसले और भुगतान यहाँ दिखेंगे।',
                    )}
                  />
                </Box>
              ) : (
                needsShown.map((n) =>
                  n.kind === 'payment' ? (
                    <NeedRow
                      key={n.id}
                      to="/budget"
                      icon="budget"
                      title={say('Pay ' + n.payment.payee, n.payment.payee + ' ko payment', n.payment.payee + ' को भुगतान')}
                      detail={formatInr(Number(n.payment.amount))}
                      when={whenDue(n.days)}
                      late={n.days < 0}
                    />
                  ) : (
                    <NeedRow
                      key={n.id}
                      to={`/tasks/${n.task.id}`}
                      icon={topicIcon(n.task.topic_id ? topicKeyById[n.task.topic_id] : null)}
                      title={n.task.title}
                      detail={[
                        n.task.owner
                          ? n.task.owner === 'both' ? say('Both of us', 'Hum dono', 'हम दोनों') : OWNER_LABEL[n.task.owner as keyof typeof OWNER_LABEL]
                          : say('Unassigned', 'Kisi ko nahi diya', 'किसी को नहीं सौंपा'),
                        n.openOptions > 0
                          ? say(
                              n.openOptions + ' choices pending',
                              n.openOptions + ' options mein se chunein',
                              n.openOptions + ' विकल्पों में से चुनें',
                            )
                          : null,
                        n.task.priority === 'high' ? say('high priority', 'zaroori', 'ज़रूरी') : null,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                      when={n.days === null ? undefined : whenDue(n.days)}
                      late={n.days !== null && n.days < 0}
                    />
                  ),
                )
              )}
              {needs.length > COMPACT && (
                <Box p="xs" style={{ borderTop: '1px solid var(--mantine-color-default-border)' }}>
                  <Button variant="subtle" fullWidth mih={48} aria-expanded={showAllNeeds} onClick={() => setShowAllNeeds((v) => !v)}>
                    {showAllNeeds
                      ? say('Show fewer', 'Kam dikhaayein', 'कम दिखाएँ')
                      : say('Show all', 'Sab dekhein', 'सभी देखें') + ' (' + needs.length + ')'}
                  </Button>
                </Box>
              )}
            </Paper>
          </Grid.Col>

          <Grid.Col span={{ base: 12, md: 4 }}>
            <Stack gap="lg">
              <Paper p="md">
                <Group justify="space-between" mb="sm" wrap="wrap">
                  <Title order={2} size="h3">
                    {say('Money', 'Paise', 'पैसे')}
                  </Title>
                  <Anchor component={Link} to="/budget" size="sm">
                    {say('Budget', 'Budget', 'बजट')}
                  </Anchor>
                </Group>
                <Text size="sm" c="dimmed">
                  {say('Paid so far', 'Ab tak diye', 'अब तक दिए')}
                </Text>
                <Text fz={32} fw={500} lh={1.2}>
                  {formatInr(spend.paid)}
                </Text>
                <Text size="sm" c="dimmed" mt="sm">
                  {say('Still to pay', 'Dene baaki hain', 'देने बाकी हैं')}
                </Text>
                <Text fz={20} fw={500}>
                  {formatInr(spend.toPay)}
                </Text>
                <Text size="sm" c="dimmed" mt="sm">
                  {money.openCount === 0
                    ? say('No open quotes being compared', 'Abhi koi quote baaki nahi', 'अभी कोई प्रस्ताव बाकी नहीं')
                    : say(
                        'Quotes under review, excluded from total',
                        'Quotes abhi total mein nahi hain',
                        'प्रस्ताव अभी कुल खर्च में शामिल नहीं हैं',
                      ) +
                      ' · ' +
                      money.openCount +
                      ' (' +
                      formatInrCompact(money.openLow) +
                      ' – ' +
                      formatInrCompact(money.openHigh) +
                      ')'}
                </Text>
              </Paper>
              <Paper style={{ overflow: 'hidden' }}>
                <Title order={2} size="h3" p="md">
                  {say('Follow up', 'Inhe check karein', 'इन्हें जाँचें')}
                </Title>
                {notices.length === 0 ? (
                  <Text size="sm" c="dimmed" px="md" pb="md">
                    {say('All clear', 'Sab theek hai', 'सब ठीक है')}
                  </Text>
                ) : (
                  notices.map((a) => <NeedRow key={a.key} to={a.to} icon={a.icon} title={a.text} />)
                )}
              </Paper>
            </Stack>
          </Grid.Col>
        </Grid>
      )}

      <Group justify="space-between">
        <Anchor component={Link} to="/guests" size="md">
          {say('Guest readiness', 'Mehmaanon ki taiyaari', 'मेहमानों की तैयारी')}
        </Anchor>
        <Anchor component="button" type="button" size="md" onClick={tour.start}>
          {say('Take the two-minute tour', '2 minute mein app samjhein', '2 मिनट में ऐप समझें')}
        </Anchor>
      </Group>
      <PlanTimeline />

      <Stack gap="sm">
        <Group justify="space-between">
          <Title order={2} size="h3">
            {say('Functions', 'Functions', 'कार्यक्रम')}
          </Title>
          <Anchor component={Link} to="/functions" size="sm" c="rose">
            {say('See all', 'Sab dekhein', 'सभी देखें')}
          </Anchor>
        </Group>
        <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">
          {functions.map((f, i) => (
            <FunctionCard
              key={f.id}
              fn={f}
              tint={tintFor(i)}
              outfits={outfits}
              showRsvp={!f.family_only}
              rsvp={totals[f.event_date]}
              to="/functions"
            />
          ))}
        </SimpleGrid>
      </Stack>
    </Stack>
  );
}
