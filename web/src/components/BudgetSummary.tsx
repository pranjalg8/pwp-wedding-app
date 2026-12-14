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
  const total = settings?.total_budget ?? null;
  // Money kept outside the budget (the contingency buffer) is not counted against it.
  const committed = plan.paidTotal + plan.pendingTotal + notScheduled - outsideBudget;
  const scale = Math.max(total ?? 0, committed, 1);
  const free = total === null ? 0 : Math.max(0, total - committed);
  const over = total !== null && committed > total;

  const segments = [
    { key: 'paid', label: 'Paid', value: plan.paidTotal, color: 'var(--mantine-color-teal-6)' },
    { key: 'pending', label: 'Still to pay', value: plan.pendingTotal - outsideBudget, color: 'var(--mantine-color-rose-6)' },
    { key: 'unscheduled', label: 'Chosen, not scheduled yet', value: notScheduled, color: 'var(--mantine-color-orange-5)' },
    { key: 'free', label: 'Left in the budget', value: free, color: 'var(--mantine-color-gray-4)' },
  ].filter((s) => s.value > 0);

  const lastMonth = plan.months[plan.months.length - 1];
  const needs = plan.fundsNow === null ? [] : topUps(plan);
  const next = plan.next;

  return (
    <Paper p="lg">
      <Stack gap="md">
        {side !== 'both' && (
          <Text size="sm" fw={600} c="rose">
            {SIDE_LABEL[side]}'s share only
          </Text>
        )}
        <div className="money-head">
          <div>
            <Text size="sm" c="dimmed">
              Left after paying everything
            </Text>
            <Text ff="heading" className="money-figure" c={plan.leftAfterAll !== null && plan.leftAfterAll < 0 ? 'red' : undefined}>
              {plan.leftAfterAll === null ? 'Funds not set' : signed(plan.leftAfterAll)}
            </Text>
            {plan.leftAfterAll !== null && (
              <Text size="sm" c="dimmed">
                {(settings?.monthly_addition ?? 0) > 0 ? `Funds plus ${formatInr(settings?.monthly_addition ?? 0)} a month, less all still to pay` : 'Funds less everything still to pay'}
                {side === 'both' && ", Paridhi's share included. Her repayments to you count from the day they are logged."}
                {side === 'pranjal' && ". You pay her share to vendors too, so it counts until her repayment is logged."}
              </Text>
            )}
          </div>
          <Stack gap={2}>
            {plan.fundsNow === null ? (
              <Text size="sm" c="dimmed">
                Add the money you have ready to see whether every month is covered.
              </Text>
            ) : plan.firstShort ? (
              <Text c="red" fw={600}>
                Funds run short from {plan.firstShort.label}: {formatInr(Math.abs(plan.firstShort.balance ?? 0))} short once everything due by then is paid.
              </Text>
            ) : (
              <Text c="teal" fw={600}>
                Funds cover everything due through {lastMonth ? lastMonth.label : monthLabel(today.slice(0, 7))}.
              </Text>
            )}
            {needs.length > 0 && (
              <Text size="sm">
                Funds needed:{' '}
                {needs.map((n, i) => (
                  <span key={n.by}>
                    {i > 0 ? ', then ' : ''}
                    <b>{formatInr(n.amount)}</b> by {shortDate(n.by)}
                  </span>
                ))}
                .
              </Text>
            )}
            {next && (
              <Text size="sm" c="dimmed">
                Next: {formatInr(next.amount)} to {next.payee}, due {shortDate(next.due_date)}
                {next.due_date < today ? ` (${daysBetween(next.due_date, today)} days overdue)` : ` (in ${daysBetween(today, next.due_date)} days)`}.
              </Text>
            )}
          </Stack>
        </div>

        <SimpleGrid cols={{ base: 1, xs: 3 }} spacing="lg">
          <Stat label="Paid so far" value={formatInr(plan.paidTotal)} hint="From the payments ledger" />
          <Stat
            label="Still to pay"
            value={formatInr(plan.pendingTotal)}
            hint={
              plan.pendingCount === 0
                ? 'Nothing scheduled yet'
                : `${plan.pendingCount} payment${plan.pendingCount === 1 ? '' : 's'}${plan.estimateTotal > 0 ? `, ${formatInr(plan.estimateTotal)} estimated` : ''}`
            }
          />
          <Stat
            label="Funds available"
            value={plan.fundsNow === null ? 'Not set' : formatInr(plan.fundsNow)}
            hint={plan.fundsNow === null ? 'Add the funds to check each month' : `as of ${shortDate(settings?.funds_as_of ?? today)}, less payments since`}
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
                {over ? `Over the ${formatInr(total)} budget` : `of a ${formatInr(total)} budget`}
              </Text>
            )}
          </Group>
        </Stack>

        <Group justify="flex-end">
          <EditButton variant="light" size="compact-md" onClick={onEditSettings}>
            Budget and funds
          </EditButton>
        </Group>
      </Stack>
    </Paper>
  );
}
