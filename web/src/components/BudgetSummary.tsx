import { useHinglish } from '../hooks/useLanguage';
import { Box, Group, Paper, SimpleGrid, Stack, Text } from '@mantine/core';
import { daysBetween, monthLabel, shortDate, SIDE_LABEL, topUps, type BudgetSettings, type Plan, type Side } from '../lib/budgetPlan';
import { formatInr } from '../lib/topicMeta';
import { EditButton } from './EditButton';

const signed = (v: number) => (v < 0 ? `−${formatInr(-v)}` : formatInr(v));

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div>
      <Text size="sm" c="dimmed">
        {label}
      </Text>
      <Text fz={22} fw={600} lh={1.3}>
        {value}
      </Text>
      {hint && (
        <Text size="xs" c="dimmed">
          {hint}
        </Text>
      )}
    </div>
  );
}

// Where the money stands: what is left once everything is paid and a plain verdict, so the answer to "can we manage"
// is the first thing read, then the figures behind it on one bar.
export function BudgetSummary({
  side,
  plan,
  settings,
  notScheduled,
  outsideBudget = 0,
  today,
  onEditSettings,
}: {
  side: Side;
  plan: Plan;
  settings: BudgetSettings | null;
  notScheduled: number;
  outsideBudget?: number;
  today: string;
  onEditSettings: () => void;
}) {
  const hx = useHinglish();

  const total = settings?.total_budget ?? null;
  // Money kept outside the budget (the contingency buffer) is not counted against it.
  const committed = plan.paidTotal + plan.pendingTotal + notScheduled - outsideBudget;
  const scale = Math.max(total ?? 0, committed, 1);
  const free = total === null ? 0 : Math.max(0, total - committed);
  const over = total !== null && committed > total;

  const segments = [
    { key: 'paid', label: hx('Paid', 'De diya'), value: plan.paidTotal, color: 'var(--mantine-color-teal-6)' },
    {
      key: 'pending',
      label: hx('Still to pay', 'Dena baaki'),
      value: plan.pendingTotal - outsideBudget,
      color: 'var(--mantine-color-rose-6)',
    },
    {
      key: 'unscheduled',
      label: hx('Chosen, not scheduled yet', 'Tay hai, tareekh baaki'),
      value: notScheduled,
      color: 'var(--mantine-color-orange-5)',
    },
    { key: 'free', label: hx('Left in the budget', 'Budget mein bacha'), value: free, color: 'var(--mantine-color-gray-4)' },
  ].filter((s) => s.value > 0);

  const lastMonth = plan.months[plan.months.length - 1];
  const needs = plan.fundsNow === null ? [] : topUps(plan);
  const next = plan.next;

  return (
    <Paper p="lg">
      <Stack gap="md">
        {side !== 'both' && (
          <Text size="sm" fw={600} c="rose">
            {SIDE_LABEL[side]}
            {hx("'s share only", ' ka hissa hi')}
          </Text>
        )}
        <div className="money-head">
          <div>
            <Text size="sm" c="dimmed">
              {hx('Left after paying everything', 'Sab dene ke baad bacha')}
            </Text>
            <Text ff="heading" className="money-figure" c={plan.leftAfterAll !== null && plan.leftAfterAll < 0 ? 'red' : undefined}>
              {plan.leftAfterAll === null ? hx('Funds not set', 'Paise darj nahi') : signed(plan.leftAfterAll)}
            </Text>
            {plan.leftAfterAll !== null && (
              <Text size="sm" c="dimmed">
                {(settings?.monthly_addition ?? 0) > 0
                  ? hx(
                      `Funds plus ${formatInr(settings?.monthly_addition ?? 0)} a month, less all still to pay`,
                      `Maujooda rakam aur har mahine ${formatInr(settings?.monthly_addition ?? 0)}, baaki payments ghataakar`,
                    )
                  : hx('Funds less everything still to pay', 'Baaki payments ke baad bacha')}
                {side === 'both' &&
                  hx(
                    ", Paridhi's share included. Her repayments to you count from the day they are logged.",
                    ', Paridhi ka hissa bhi. Waapsi darj hone ke din se gini jaati hai.',
                  )}
                {side === 'pranjal' &&
                  hx(
                    '. You pay her share to vendors too, so it counts until her repayment is logged.',
                    '. Paridhi ka hissa bhi aap dete hain, isliye waapsi darj hone tak woh gina jaayega.',
                  )}
              </Text>
            )}
          </div>
          <Stack gap={2}>
            {plan.fundsNow === null ? (
              <Text size="sm" c="dimmed">
                {hx(
                  'Add the money you have ready to see whether every month is covered.',
                  'Har mahine ka hisaab jaanchne ke liye maujooda paise daalein.',
                )}
              </Text>
            ) : plan.firstShort ? (
              <Text c="red" fw={600}>
                {hx('Funds run short from', 'Is samay se paise kam padenge')} {plan.firstShort.label}:{' '}
                {formatInr(Math.abs(plan.firstShort.balance ?? 0))}{' '}
                {hx('short once everything due by then is paid.', 'ki kami, tab tak ki sab payments ke baad.')}
              </Text>
            ) : (
              <Text c="teal" fw={600}>
                {hx('Funds cover everything due through', 'Itne samay tak paise kaafi hain')}{' '}
                {lastMonth ? lastMonth.label : monthLabel(today.slice(0, 7))}.
              </Text>
            )}
            {needs.length > 0 && (
              <Text size="sm">
                {hx('Funds needed:', 'Paise chahiye')}{' '}
                {needs.map((n, i) => (
                  <span key={n.by}>
                    {i > 0 ? hx(', then ', ', phir ') : ''}
                    <b>{formatInr(n.amount)}</b> {hx('by', 'tak')} {shortDate(n.by)}
                  </span>
                ))}
                .
              </Text>
            )}
            {next && (
              <Text size="sm" c="dimmed">
                {hx('Next:', 'Agla')} {formatInr(next.amount)} {hx('to', 'ko')} {next.payee}
                {hx(', due', ', tareekh')} {shortDate(next.due_date)}
                {next.due_date < today
                  ? hx(` (${daysBetween(next.due_date, today)} days overdue)`, ` (${daysBetween(next.due_date, today)} din der)`)
                  : hx(` (in ${daysBetween(today, next.due_date)} days)`, ` (${daysBetween(today, next.due_date)} din mein)`)}
                .
              </Text>
            )}
          </Stack>
        </div>

        <SimpleGrid cols={{ base: 1, xs: 3 }} spacing="lg">
          <Stat
            label={hx('Paid so far', 'Ab tak diya')}
            value={formatInr(plan.paidTotal)}
            hint={hx('From the payments ledger', 'Payment ke record se')}
          />
          <Stat
            label={hx('Still to pay', 'Dena baaki')}
            value={formatInr(plan.pendingTotal)}
            hint={
              plan.pendingCount === 0
                ? hx('Nothing scheduled yet', 'Abhi koi payment tay nahi')
                : hx(
                    `${plan.pendingCount} payment${plan.pendingCount === 1 ? '' : 's'}${plan.estimateTotal > 0 ? `, ${formatInr(plan.estimateTotal)} estimated` : ''}`,
                    `${plan.pendingCount} payment${plan.estimateTotal > 0 ? ', ' + formatInr(plan.estimateTotal) + ' andaaza' : ''}`,
                  )
            }
          />
          <Stat
            label={hx('Funds available', 'Maujooda paise')}
            value={plan.fundsNow === null ? hx('Not set', 'Tay nahi') : formatInr(plan.fundsNow)}
            hint={
              plan.fundsNow === null
                ? hx('Add the funds to check each month', 'Mahine ka hisaab jaanchne ke liye paise daalein')
                : hx(
                    `as of ${shortDate(settings?.funds_as_of ?? today)}, less payments since`,
                    `${shortDate(settings?.funds_as_of ?? today)} tak, baad ki payments ghataakar`,
                  )
            }
          />
        </SimpleGrid>

        <Stack gap={6}>
          <Group gap={2} wrap="nowrap" role="img" aria-label={segments.map((s) => `${s.label} ${formatInr(s.value)}`).join(', ')}>
            {segments.length === 0 ? (
              <Box h={12} style={{ flex: 1, borderRadius: 4, background: 'var(--mantine-color-gray-3)', opacity: 0.5 }} />
            ) : (
              segments.map((s) => <Box key={s.key} h={16} style={{ flex: s.value / scale, borderRadius: 4, background: s.color }} />)
            )}
          </Group>
          <Group gap="md">
            {segments.map((s) => (
              <Group key={s.key} gap={6} wrap="nowrap">
                <Box w={10} h={10} style={{ borderRadius: '50%', background: s.color }} />
                <Text size="xs">
                  {s.label} <b>{formatInr(s.value)}</b>
                </Text>
              </Group>
            ))}
            {total !== null && (
              <Text size="xs" c={over ? 'red' : 'dimmed'}>
                {over
                  ? hx(`Over the ${formatInr(total)} budget`, `${formatInr(total)} ke budget se zyada`)
                  : hx(`of a ${formatInr(total)} budget`, `${formatInr(total)} ke budget mein se`)}
              </Text>
            )}
          </Group>
        </Stack>

        <Group justify="flex-end">
          <EditButton variant="light" size="compact-md" onClick={onEditSettings}>
            {hx('Budget and funds', 'Budget aur paise')}
          </EditButton>
        </Group>
      </Stack>
    </Paper>
  );
}
