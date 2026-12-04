import { Paper, Table, Text, UnstyledButton } from '@mantine/core';
import { SIDE_LABEL, shortDate, topUps, type Plan, type Side } from '../lib/budgetPlan';
import { formatInr } from '../lib/topicMeta';

const signed = (v: number) => (v < 0 ? `−${formatInr(-v)}` : formatInr(v));
const SIDES: Side[] = ['pranjal', 'paridhi', 'both'];

// The three views of the money on one table, so each person's share is visible without switching.
export function SideBySide({ plans, side, onPick }: { plans: Record<Side, Plan>; side: Side; onPick: (s: Side) => void }) {
  const rows: { label: string; cell: (p: Plan) => { text: string; red?: boolean } }[] = [
    { label: 'Paid so far', cell: (p) => ({ text: formatInr(p.paidTotal) }) },
    { label: 'Still to pay', cell: (p) => ({ text: formatInr(p.pendingTotal) }) },
    { label: 'Funds available', cell: (p) => ({ text: p.fundsNow === null ? 'Not set' : formatInr(p.fundsNow) }) },
    { label: 'Left after paying all', cell: (p) => (p.leftAfterAll === null ? { text: 'Not set' } : { text: signed(p.leftAfterAll), red: p.leftAfterAll < 0 }) },
    {
      label: 'First top-up needed',
      cell: (p) => {
        const t = topUps(p);
        return p.fundsNow === null ? { text: 'Not set' } : t.length ? { text: `${formatInr(t[0].amount)} by ${shortDate(t[0].by)}`, red: true } : { text: 'None' };
      },
    },
    { label: 'First short month', cell: (p) => (p.fundsNow === null ? { text: 'Not set' } : p.firstShort ? { text: p.firstShort.label, red: true } : { text: 'None' }) },
  ];
  return (
    <Paper p="sm">
      <Table.ScrollContainer minWidth={380}>
        <Table verticalSpacing="xs" horizontalSpacing="sm" withRowBorders>
          <Table.Thead>
            <Table.Tr>
              <Table.Th />
              {SIDES.map((s) => (
                <Table.Th key={s} ta="right" style={{ fontWeight: side === s ? 600 : 400 }}>
                  <UnstyledButton py={6} px={4} fz="inherit" fw="inherit" aria-pressed={side === s} onClick={() => onPick(s)}>
                    {SIDE_LABEL[s]}
                  </UnstyledButton>
                </Table.Th>
              ))}
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {rows.map((r) => (
              <Table.Tr key={r.label}>
                <Table.Td>
                  <Text size="sm">{r.label}</Text>
                </Table.Td>
                {SIDES.map((s) => {
                  const c = r.cell(plans[s]);
                  return (
                    <Table.Td key={s} ta="right" style={{ whiteSpace: 'nowrap', cursor: 'pointer', background: side === s ? 'var(--mantine-color-default-hover)' : undefined }} onClick={() => onPick(s)}>
                      <Text size="sm" fw={side === s ? 600 : 400} c={c.red ? 'red' : c.text === 'Not set' ? 'dimmed' : undefined}>
                        {c.text}
                      </Text>
                    </Table.Td>
                  );
                })}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
    </Paper>
  );
}
