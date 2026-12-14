import { Paper, SimpleGrid, Stack, Text } from '@mantine/core';
import { shortDate, type ParidhiShareSummary } from '../lib/budgetPlan';
import { formatInr } from '../lib/topicMeta';

const signed = (v: number) => (v < 0 ? `−${formatInr(-v)}` : formatInr(v));

function Row({ label, value, hint, red }: { label: string; value: string; hint?: string; red?: boolean }) {
  return (
    <div>
      <Text size="sm" c="dimmed">
        {label}
      </Text>
      <Text fz={20} fw={600} lh={1.3} c={red ? 'red' : undefined}>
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

// Pranjal pays every vendor and collects Paridhi's share from her. This card says what her share is, and how far his
// own gap closes once she pays him back. The app does not record her repayments yet, so it shows the gap before any.
export function ParidhiShare({ summary, fundsAsOf }: { summary: ParidhiShareSummary; fundsAsOf: string | null }) {
  const s = summary;
  if (s.totalShare < 0.005) return null;
  const asOf = fundsAsOf ? shortDate(fundsAsOf) : null;
  return (
    <Paper p="lg">
      <Stack gap="md">
        <div>
          <Text fw={600}>Paridhi's share, while you pay everything</Text>
          <Text size="sm" c="dimmed">
            You pay each vendor in full and collect her share from her. Her repayments to you are not recorded here yet, so
            these figures assume she has paid you back nothing.
          </Text>
        </div>
        <SimpleGrid cols={{ base: 1, xs: 3 }} spacing="lg">
          <Row label="Her share, total" value={formatInr(s.totalShare)} />
          <Row label="Her share of payments made" value={formatInr(s.paidShare)} hint={asOf ? `${formatInr(s.paidShareSinceFunds)} of it paid since ${asOf}` : undefined} />
          <Row label="Her share still to pay" value={formatInr(s.pendingShare)} hint="You pay it to the vendor, she pays you back" />
        </SimpleGrid>
        {s.gapBeforeSettling !== null && (
          <SimpleGrid cols={{ base: 1, xs: 3 }} spacing="lg">
            <Row label="Your gap, nothing back from her" value={signed(s.gapBeforeSettling)} red={s.gapBeforeSettling < 0} hint="The figure above" />
            <Row label="If she pays her share still to pay" value={signed(s.gapIfPendingSettled ?? 0)} red={(s.gapIfPendingSettled ?? 0) < 0} />
            <Row
              label={asOf ? `And her share of what you paid since ${asOf}` : 'And her share of what you paid'}
              value={signed(s.gapIfAllSinceFundsSettled ?? 0)}
              red={(s.gapIfAllSinceFundsSettled ?? 0) < 0}
              hint={s.paidShareBeforeFunds > 0.005 && asOf ? `Her ${formatInr(s.paidShareBeforeFunds)} from before ${asOf} counts only if your funds figure left it out` : undefined}
            />
          </SimpleGrid>
        )}
      </Stack>
    </Paper>
  );
}
