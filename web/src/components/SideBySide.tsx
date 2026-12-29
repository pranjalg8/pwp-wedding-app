import { useHinglish } from '../hooks/useLanguage';
import { Paper, Table, Text, UnstyledButton } from '@mantine/core';
import { SIDE_LABEL, shortDate, topUps, type Plan, type Side } from '../lib/budgetPlan';
import { formatInr } from '../lib/topicMeta';

const signed = (v: number) => (v < 0 ? `−${formatInr(-v)}` : formatInr(v));
const SIDES: Side[] = ['pranjal', 'paridhi', 'both'];

// The three views of the money on one table, so each person's share is visible without switching.
export function SideBySide({ plans, side, onPick }: { plans: Record<Side, Plan>; side: Side; onPick: (s: Side) => void }) {
  const hx = useHinglish();

  const rows: { label: string; cell: (p: Plan) => { text: string; red?: boolean } }[] = [
    { label: hx('Paid so far', 'Ab tak diya'), cell: (p) => ({ text: formatInr(p.paidTotal) }) },
    { label: hx('Still to pay', 'Dena baaki'), cell: (p) => ({ text: formatInr(p.pendingTotal) }) },
    {
      label: hx('Funds available', 'Maujooda paise'),
      cell: (p) => ({ text: p.fundsNow === null ? hx('Not set', 'Tay nahi') : formatInr(p.fundsNow) }),
    },
    {
      label: hx('Left after paying all', 'Sab dene ke baad bacha'),
      cell: (p) =>
        p.leftAfterAll === null ? { text: hx('Not set', 'Tay nahi') } : { text: signed(p.leftAfterAll), red: p.leftAfterAll < 0 },
    },
    {
      label: hx('First top-up needed', 'Pehli baar aur paise chahiye'),
      cell: (p) => {
        const t = topUps(p);
        return p.fundsNow === null
          ? { text: hx('Not set', 'Tay nahi') }
          : t.length
            ? {
                text: hx(`${formatInr(t[0].amount)} by ${shortDate(t[0].by)}`, `${shortDate(t[0].by)} tak ${formatInr(t[0].amount)}`),
                red: true,
              }
            : { text: hx('None', 'Koi nahi') };
      },
    },
    {
      label: hx('First short month', 'Pehla mahina jab paise kam hain'),
      cell: (p) =>
        p.fundsNow === null
          ? { text: hx('Not set', 'Tay nahi') }
          : p.firstShort
            ? { text: p.firstShort.label, red: true }
            : { text: hx('None', 'Koi nahi') },
    },
  ];
  return (
    <Paper p="sm">
      <div role="region" tabIndex={0} aria-label={hx('Budget comparison', 'Kharchon ki tulna')} style={{overflow:'auto'}}>
        <Table miw={380} verticalSpacing="xs" horizontalSpacing="sm" withRowBorders>
          <Table.Thead>
            <Table.Tr>
              <Table.Th />
              {SIDES.map((s) => (
                <Table.Th key={s} ta="right" style={{ fontWeight: side === s ? 600 : 400 }}>
                  <UnstyledButton py={6} px={4} fz="inherit" fw="inherit" aria-pressed={side === s} onClick={() => onPick(s)}>
                    {s === 'both' ? hx(SIDE_LABEL[s], 'Dono') : SIDE_LABEL[s]}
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
                    <Table.Td
                      key={s}
                      ta="right"
                      style={{
                        whiteSpace: 'nowrap',
                        cursor: 'pointer',
                        background: side === s ? 'var(--mantine-color-default-hover)' : undefined,
                      }}
                      onClick={() => onPick(s)}
                    >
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
      </div>
    </Paper>
  );
}
